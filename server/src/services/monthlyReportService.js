import { MonthlyReport, REPORT_DISCLAIMER_AI, REPORT_DISCLAIMER_MANUAL } from '../models/MonthlyReport.js';
import { Membership } from '../models/Membership.js';
import { Group } from '../models/Group.js';
import { ApiError } from '../utils/ApiError.js';
import { parseReportingMonth } from '../utils/dates.js';
import { calculateMonthlyMetrics, metricsTable } from './reportMetricsService.js';
import { generateAiDraft, validateAiOutput } from './aiService.js';
import { withTransaction } from './ledgerService.js';
import { createReportPublishedNotifications } from './notificationService.js';

async function assertGroupAdmin(userId, groupId) {
  const membership = await Membership.findOne({ user: userId, group: groupId, status: 'active', role: 'admin' });
  if (!membership) throw new ApiError(403, 'Only a group administrator can manage monthly reports.', 'GROUP_ADMIN_REQUIRED');
  const group = await Group.findById(groupId);
  if (!group) throw ApiError.notFound('Group not found.');
  return { membership, group };
}

export async function generateReportDraft(user, { groupId, reportingMonth, language }) {
  const { group } = await assertGroupAdmin(user._id, groupId);
  const parsed = parseReportingMonth(reportingMonth);
  if (!parsed) throw ApiError.badRequest('Reporting month must use the YYYY-MM format.', 'INVALID_REPORTING_MONTH');
  const metrics = await calculateMonthlyMetrics({ groupId: group._id, reportingMonth, language });
  try {
    const draft = await generateAiDraft({ metrics, language });
    return {
      aiAvailable: true,
      source: 'ai',
      draft,
      metrics,
      table: metricsTable(metrics),
      disclaimer: REPORT_DISCLAIMER_AI
    };
  } catch (error) {
    const friendly = error instanceof ApiError ? error.message : 'AI report generation failed.';
    return {
      aiAvailable: false,
      fallback: true,
      source: 'manual',
      draft: null,
      metrics,
      table: metricsTable(metrics),
      disclaimer: REPORT_DISCLAIMER_MANUAL,
      error: { message: friendly, code: error.code || 'AI_UNAVAILABLE' }
    };
  }
}

function validateSavedText({ title, report, metrics }) {
  if (typeof title !== 'string' || title.trim().length < 3 || title.length > 200) {
    throw ApiError.badRequest('Report title must be between 3 and 200 characters.', 'INVALID_REPORT_TITLE');
  }
  try {
    return validateAiOutput(JSON.stringify({ title, report, numbers_used: [] }), metrics);
  } catch (error) {
    if (String(error.code || '').startsWith('AI_')) {
      throw ApiError.badRequest(`Report rejected: ${error.message}`, 'REPORT_VALIDATION_FAILED');
    }
    throw error;
  }
}

export async function saveReport(user, { groupId, reportingMonth, language, title, report, source = 'manual' }) {
  const { group } = await assertGroupAdmin(user._id, groupId);
  const parsed = parseReportingMonth(reportingMonth);
  if (!parsed) throw ApiError.badRequest('Reporting month must use the YYYY-MM format.', 'INVALID_REPORTING_MONTH');
  const metrics = await calculateMonthlyMetrics({ groupId: group._id, reportingMonth, language });
  const validated = validateSavedText({ title, report, metrics });
  const existing = await MonthlyReport.findOne({ group: group._id, reportingMonth, language });
  if (existing) {
    throw new ApiError(409, 'A saved report already exists for this group, month, and language. Edit the existing report instead.', 'REPORT_ALREADY_SAVED', { reportId: existing._id });
  }
  const reportSource = source === 'ai' ? 'ai' : 'manual';
  const saved = await MonthlyReport.create({
    group: group._id,
    reportingMonth,
    language,
    title: validated.title,
    report: validated.report,
    metrics,
    author: user._id,
    status: 'draft',
    source: reportSource,
    disclaimer: reportSource === 'ai' ? REPORT_DISCLAIMER_AI : REPORT_DISCLAIMER_MANUAL,
    aiProvider: reportSource === 'ai' ? 'ai-assisted' : 'manual',
    aiModel: ''
  });
  return saved;
}

export async function updateReport(user, reportId, { title, report }) {
  const existing = await MonthlyReport.findById(reportId);
  if (!existing) throw ApiError.notFound('Report not found.');
  await assertGroupAdmin(user._id, existing.group);
  if (existing.status !== 'draft') {
    throw new ApiError(409, 'Published reports cannot be edited.', 'REPORT_ALREADY_PUBLISHED');
  }
  const validated = validateSavedText({ title, report, metrics: existing.metrics });
  existing.title = validated.title;
  existing.report = validated.report;
  await existing.save();
  return existing;
}

function reportQuery(query) {
  return query.populate('author', 'name').populate('publishedBy', 'name');
}

export async function listGroupReports(groupId, { includeDrafts = false } = {}) {
  const filter = includeDrafts ? { group: groupId } : { group: groupId, status: { $ne: 'draft' } };
  return reportQuery(MonthlyReport.find(filter)).sort({ reportingMonth: -1, language: 1 });
}

export async function getReport(user, reportId) {
  const report = await reportQuery(MonthlyReport.findById(reportId));
  if (!report) throw ApiError.notFound('Report not found.');
  const membership = await Membership.findOne({ user: user._id, group: report.group, status: 'active' });
  if (!membership) throw ApiError.forbidden('You do not have access to this report.');
  if (report.status === 'draft' && membership.role !== 'admin') {
    throw ApiError.notFound('Report not found.');
  }
  return report;
}

export async function publishReport(user, reportId) {
  const existing = await MonthlyReport.findById(reportId);
  if (!existing) throw ApiError.notFound('Report not found.');
  const { group } = await assertGroupAdmin(user._id, existing.group);
  if (existing.group.toString() !== group._id.toString()) {
    throw ApiError.forbidden('You cannot publish a report for another group.', 'REPORT_GROUP_MISMATCH');
  }
  if (existing.status !== 'draft') {
    throw ApiError.conflict('This report has already been published.', 'REPORT_ALREADY_PUBLISHED');
  }

  const validated = validateSavedText({ title: existing.title, report: existing.report, metrics: existing.metrics });

  const publishedId = await withTransaction(async (session) => {
    const publishedAt = new Date();
    const report = await MonthlyReport.findOneAndUpdate(
      { _id: reportId, group: group._id, status: 'draft' },
      {
        $set: {
          status: 'published',
          publishedBy: user._id,
          publishedAt,
          title: validated.title,
          report: validated.report,
          metrics: existing.metrics
        }
      },
      { new: true, session }
    );
    if (!report) {
      throw ApiError.conflict('This report has already been published or is no longer available.', 'REPORT_ALREADY_PUBLISHED');
    }
    await createReportPublishedNotifications({ report, group, session });
    return report._id;
  });

  return reportQuery(MonthlyReport.findById(publishedId));
}
