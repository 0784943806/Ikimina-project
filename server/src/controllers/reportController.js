import {
  generateReportDraft,
  saveReport,
  updateReport,
  listGroupReports,
  getReport,
  publishReport
} from '../services/monthlyReportService.js';
import { serializeMonthlyReport } from '../utils/serialize.js';
import { asyncHandler } from '../middleware/validate.js';

export const generate = asyncHandler(async (req, res) => {
  const result = await generateReportDraft(req.user, {
    groupId: req.group._id,
    reportingMonth: req.body.reportingMonth,
    language: req.body.language
  });
  res.json({ success: true, data: result });
});

export const save = asyncHandler(async (req, res) => {
  const report = await saveReport(req.user, {
    groupId: req.group._id,
    reportingMonth: req.body.reportingMonth,
    language: req.body.language,
    title: req.body.title,
    report: req.body.report,
    source: req.body.source
  });
  res.status(201).json({ success: true, data: serializeMonthlyReport(report) });
});

export const list = asyncHandler(async (req, res) => {
  const reports = await listGroupReports(req.group._id, { includeDrafts: req.membership.role === 'admin' });
  res.json({ success: true, data: reports.map(serializeMonthlyReport) });
});

export const update = asyncHandler(async (req, res) => {
  const report = await updateReport(req.user, req.params.reportId, req.body);
  res.json({ success: true, data: serializeMonthlyReport(report) });
});

export const detail = asyncHandler(async (req, res) => {
  const report = await getReport(req.user, req.params.reportId);
  res.json({ success: true, data: serializeMonthlyReport(report) });
});

export const publish = asyncHandler(async (req, res) => {
  const report = await publishReport(req.user, req.params.reportId);
  res.json({ success: true, data: serializeMonthlyReport(report) });
});
