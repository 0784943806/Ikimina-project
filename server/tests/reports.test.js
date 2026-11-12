import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import request from 'supertest';
import { startTestDb, stopTestDb, resetTestDb, makeApp, register, auth, createGroup } from './helpers.js';
import { seedReportingScenario, EXPECTED_MONTHS } from './reportFixtures.js';
import { calculateMonthlyMetrics } from '../src/services/reportMetricsService.js';
import { setAiProviderForTests, resetAiProviderForTests } from '../src/services/aiService.js';
import { poolBalanceFromLedger } from '../src/services/ledgerService.js';
import { LedgerTransaction } from '../src/models/LedgerTransaction.js';
import { Contribution } from '../src/models/Contribution.js';
import { Loan } from '../src/models/Loan.js';
import { Group } from '../src/models/Group.js';
import { Membership } from '../src/models/Membership.js';
import { MonthlyReport } from '../src/models/MonthlyReport.js';
import { Notification } from '../src/models/Notification.js';
import { parseReportingMonth } from '../src/utils/dates.js';

let app;
let scenario;

function validProvider(capturedMessages = null) {
  return async (messages, metrics, language) => {
    if (capturedMessages) capturedMessages.push(...messages);
    const text =
      language === 'rw'
        ? `Muri ${metrics.monthLabel}, abanyamuryango batanze ${metrics.totalContributions} RWF. Abanyamuryango ${metrics.membersWhoPaid} kuri ${metrics.totalMembers} batanze umusanzu, ${metrics.membersBehind} basigaye inyuma. Ikigega gifite ${metrics.currentPoolBalance} RWF. Inguzanyo nshya: ${metrics.newLoansTotal} RWF; ubwishyu: ${metrics.repaymentsTotal} RWF. Inguzanyo zarenze igihe: ${metrics.overdueLoansCount}; hasigaye ${metrics.totalOutstandingLoanBalance} RWF.`
        : `In ${metrics.monthLabel}, members contributed ${metrics.totalContributions} RWF. ${metrics.membersWhoPaid} of ${metrics.totalMembers} members paid and ${metrics.membersBehind} were behind. The pool holds ${metrics.currentPoolBalance} RWF. New loans: ${metrics.newLoansTotal} RWF; repayments: ${metrics.repaymentsTotal} RWF. Overdue loans: ${metrics.overdueLoansCount}; outstanding: ${metrics.totalOutstandingLoanBalance} RWF.`;
    return JSON.stringify({
      title: `Group report for ${metrics.monthLabel}`,
      report: text,
      numbers_used: [
        metrics.totalContributions,
        metrics.membersWhoPaid,
        metrics.totalMembers,
        metrics.membersBehind,
        metrics.currentPoolBalance,
        metrics.newLoansTotal,
        metrics.repaymentsTotal,
        metrics.overdueLoansCount,
        metrics.totalOutstandingLoanBalance
      ]
    });
  };
}

function savedText(metrics) {
  return {
    title: 'Monthly members summary',
    report: `Members contributed ${metrics.totalContributions} RWF this month. ${metrics.membersWhoPaid} of ${metrics.totalMembers} members paid, and ${metrics.membersBehind} were behind. The pool currently holds ${metrics.currentPoolBalance} RWF. New loans were ${metrics.newLoansTotal} RWF and repayments were ${metrics.repaymentsTotal} RWF. Outstanding balances are ${metrics.totalOutstandingLoanBalance} RWF.`
  };
}

async function saveDraft(reportingMonth, language = 'en', token = scenario.tokens.alice) {
  const metrics = await calculateMonthlyMetrics({ groupId: scenario.group._id, reportingMonth, language });
  const body = savedText(metrics);
  const res = await request(app)
    .post(`/api/v1/groups/${scenario.group.id}/monthly-reports`)
    .set(auth(token))
    .send({ reportingMonth, language, ...body })
    .expect(201);
  return { saved: res.body.data, body, metrics };
}

async function createOutsiderToken() {
  const outsider = await register(app, { name: 'Outsider', email: `outsider.${Date.now()}.${Math.random().toString(36).slice(2, 6)}@test.com` });
  await createGroup(app, outsider.token, { name: `Outsider Group ${Date.now()}-${Math.random().toString(36).slice(2, 6)}` });
  return outsider.token;
}

describe('monthly reporting, AI validation, and statistics', () => {
  beforeAll(async () => {
    await startTestDb();
    app = makeApp();
    await resetTestDb();
    scenario = await seedReportingScenario(app);
  });
  afterAll(async () => {
    await stopTestDb();
  });
  afterEach(() => {
    resetAiProviderForTests();
  });

  it('calculates accurate metrics for five months and matches the ledger', async () => {
    const labels = { m5: 'm5', m4: 'm4', m3: 'm3', m2: 'm2', m1: 'm1' };
    for (const [label, monthKey] of Object.entries(scenario.months)) {
      const metrics = await calculateMonthlyMetrics({ groupId: scenario.group._id, reportingMonth: monthKey, language: 'en' });
      const expected = EXPECTED_MONTHS[label];
      for (const [key, value] of Object.entries(expected)) {
        expect(metrics[key], `${label}.${key}`).toBe(value);
      }
      expect(metrics.totalMembers).toBe(4);

      const bounds = parseReportingMonth(monthKey);
      const contributionLedger = await LedgerTransaction.aggregate([
        { $match: { group: scenario.group._id, type: 'contribution', createdAt: { $gte: bounds.start, $lt: bounds.end } } },
        { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } }
      ]);
      expect(metrics.totalContributions).toBe(contributionLedger[0]?.total || 0);
      expect(metrics.contributionCount).toBe(contributionLedger[0]?.count || 0);

      const paidMembers = await Contribution.distinct('member', { group: scenario.group._id, paidAt: { $gte: bounds.start, $lt: bounds.end } });
      expect(metrics.membersWhoPaid).toBe(paidMembers.length);

      const newLoans = await Loan.find({ group: scenario.group._id, paidOutAt: { $gte: bounds.start, $lt: bounds.end } });
      expect(metrics.newLoansCount).toBe(newLoans.length);
      expect(metrics.newLoansTotal).toBe(newLoans.reduce((sum, loan) => sum + loan.principal, 0));

      const repaymentLedger = await LedgerTransaction.aggregate([
        { $match: { group: scenario.group._id, type: 'loan_repayment', createdAt: { $gte: bounds.start, $lt: bounds.end } } },
        { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } }
      ]);
      expect(metrics.repaymentsTotal).toBe(repaymentLedger[0]?.total || 0);
      expect(metrics.repaymentsCount).toBe(repaymentLedger[0]?.count || 0);
    }

    const currentPool = await poolBalanceFromLedger(scenario.group._id);
    const group = await Group.findById(scenario.group._id);
    expect(currentPool).toBe(68000);
    expect(group.poolBalance).toBe(currentPool);
    const latest = await calculateMonthlyMetrics({ groupId: scenario.group._id, reportingMonth: scenario.months.m1, language: 'en' });
    expect(latest.currentPoolBalance).toBe(currentPool);
  });

  it('generates valid AI reports in English and Kinyarwanda for all five months', async () => {
    setAiProviderForTests(validProvider());
    for (const monthKey of Object.values(scenario.months)) {
      for (const language of ['en', 'rw']) {
        const res = await request(app)
          .post(`/api/v1/groups/${scenario.group.id}/monthly-reports/generate`)
          .set(auth(scenario.tokens.alice))
          .send({ reportingMonth: monthKey, language })
          .expect(200);
        expect(res.body.data.aiAvailable).toBe(true);
        expect(res.body.data.draft.title.length).toBeGreaterThan(3);
        expect(res.body.data.draft.report.length).toBeGreaterThan(40);
        expect(Array.isArray(res.body.data.draft.numbersUsed)).toBe(true);
        expect(res.body.data.table).toHaveLength(13);
        expect(res.body.data.disclaimer).toBe("Written with AI from the group's ledger. Check the transaction history for exact figures.");
      }
    }
  });

  it('exposes a fallback table when the AI returns malformed JSON', async () => {
    setAiProviderForTests(async () => 'this is not json');
    const res = await request(app)
      .post(`/api/v1/groups/${scenario.group.id}/monthly-reports/generate`)
      .set(auth(scenario.tokens.alice))
      .send({ reportingMonth: scenario.months.m2, language: 'en' })
      .expect(200);
    expect(res.body.data.aiAvailable).toBe(false);
    expect(res.body.data.fallback).toBe(true);
    expect(res.body.data.table).toHaveLength(13);
    expect(res.body.data.metrics.totalContributions).toBe(0);
    expect(res.body.data.error.code).toBe('AI_INVALID_JSON');
  });

  it('rejects numbers_used values that were not supplied by the backend', async () => {
    setAiProviderForTests(async (messages, metrics) =>
      JSON.stringify({
        title: `Group report for ${metrics.monthLabel}`,
        report: `Members contributed ${metrics.totalContributions} RWF during this month and the group kept saving together.`,
        numbers_used: [999999]
      })
    );
    const res = await request(app)
      .post(`/api/v1/groups/${scenario.group.id}/monthly-reports/generate`)
      .set(auth(scenario.tokens.alice))
      .send({ reportingMonth: scenario.months.m1, language: 'en' })
      .expect(200);
    expect(res.body.data.aiAvailable).toBe(false);
    expect(res.body.data.error.code).toBe('AI_UNSUPPORTED_NUMBERS');
  });

  it('rejects invented numeric claims in the report text', async () => {
    setAiProviderForTests(async (messages, metrics) =>
      JSON.stringify({
        title: `Group report for ${metrics.monthLabel}`,
        report: `Members contributed ${metrics.totalContributions} RWF and the group secretly holds 777777 RWF in the pool.`,
        numbers_used: [metrics.totalContributions]
      })
    );
    const res = await request(app)
      .post(`/api/v1/groups/${scenario.group.id}/monthly-reports/generate`)
      .set(auth(scenario.tokens.alice))
      .send({ reportingMonth: scenario.months.m1, language: 'en' })
      .expect(200);
    expect(res.body.data.aiAvailable).toBe(false);
    expect(res.body.data.error.code).toBe('AI_UNSUPPORTED_CLAIMS');
  });

  it('falls back safely when the AI provider fails or times out', async () => {
    setAiProviderForTests(async () => {
      throw new Error('provider exploded with secret details');
    });
    const res = await request(app)
      .post(`/api/v1/groups/${scenario.group.id}/monthly-reports/generate`)
      .set(auth(scenario.tokens.alice))
      .send({ reportingMonth: scenario.months.m3, language: 'rw' })
      .expect(200);
    expect(res.body.data.aiAvailable).toBe(false);
    expect(res.body.data.table).toHaveLength(13);
    expect(JSON.stringify(res.body)).not.toContain('secret details');
  });

  it('enforces privacy: member names are never sent to the AI provider', async () => {
    const captured = [];
    setAiProviderForTests(validProvider(captured));
    const hidden = await request(app)
      .post(`/api/v1/groups/${scenario.group.id}/monthly-reports/generate`)
      .set(auth(scenario.tokens.alice))
      .send({ reportingMonth: scenario.months.m1, language: 'en' })
      .expect(200);
    expect(hidden.body.data.metrics.membersBehindNames).toEqual([]);
    expect(captured.map((m) => m.content).join(' ')).not.toContain('Claudia Test');
    expect(captured.map((m) => m.content).join(' ')).not.toContain('David Test');

    await request(app)
      .patch(`/api/v1/groups/${scenario.group.id}/rules`)
      .set(auth(scenario.tokens.alice))
      .send({ includeMemberNamesInReports: true })
      .expect(200);
    const capturedWithNames = [];
    setAiProviderForTests(validProvider(capturedWithNames));
    const shown = await request(app)
      .post(`/api/v1/groups/${scenario.group.id}/monthly-reports/generate`)
      .set(auth(scenario.tokens.alice))
      .send({ reportingMonth: scenario.months.m1, language: 'en' })
      .expect(200);
    expect(shown.body.data.metrics.membersBehindNames.sort()).toEqual(['Claudia Test', 'David Test']);
    expect(capturedWithNames.map((m) => m.content).join(' ')).not.toContain('Claudia Test');
    expect(capturedWithNames.map((m) => m.content).join(' ')).not.toContain('David Test');
    expect(capturedWithNames.map((m) => m.content).join(' ')).not.toContain(scenario.group.name);

    await request(app)
      .patch(`/api/v1/groups/${scenario.group.id}/rules`)
      .set(auth(scenario.tokens.alice))
      .send({ includeMemberNamesInReports: false })
      .expect(200);
  });

  it('prevents non-admins from generating or editing reports', async () => {
    setAiProviderForTests(validProvider());
    await request(app)
      .post(`/api/v1/groups/${scenario.group.id}/monthly-reports/generate`)
      .set(auth(scenario.tokens.claudia))
      .send({ reportingMonth: scenario.months.m1, language: 'en' })
      .expect(403);
  });

  it('saves drafts, hides them from members, and protects report access', async () => {
    const { saved, body } = await saveDraft(scenario.months.m1, 'en');
    const reportId = saved.id;
    expect(saved.source).toBe('manual');
    expect(saved.disclaimer).toBe("Written manually by a group administrator from the group's ledger. Check the transaction history for exact figures.");
    expect(saved.metrics.totalContributions).toBe(20000);
    expect(saved.status).toBe('draft');
    expect(saved.publishedAt).toBeNull();

    await request(app)
      .post(`/api/v1/groups/${scenario.group.id}/monthly-reports`)
      .set(auth(scenario.tokens.alice))
      .send({ reportingMonth: scenario.months.m1, language: 'en', ...body })
      .expect(409);

    const memberList = await request(app).get(`/api/v1/groups/${scenario.group.id}/monthly-reports`).set(auth(scenario.tokens.claudia)).expect(200);
    expect(memberList.body.data.some((report) => report.id === reportId)).toBe(false);

    const adminList = await request(app).get(`/api/v1/groups/${scenario.group.id}/monthly-reports`).set(auth(scenario.tokens.alice)).expect(200);
    expect(adminList.body.data.some((report) => report.id === reportId)).toBe(true);

    await request(app).get(`/api/v1/monthly-reports/${reportId}`).set(auth(scenario.tokens.claudia)).expect(404);

    await request(app)
      .put(`/api/v1/monthly-reports/${reportId}`)
      .set(auth(scenario.tokens.claudia))
      .send(body)
      .expect(403);

    const updated = await request(app)
      .put(`/api/v1/monthly-reports/${reportId}`)
      .set(auth(scenario.tokens.alice))
      .send({ title: 'Updated members summary', report: body.report })
      .expect(200);
    expect(updated.body.data.title).toBe('Updated members summary');
    expect(updated.body.data.status).toBe('draft');

    const outsiderToken = await createOutsiderToken();
    await request(app).get(`/api/v1/monthly-reports/${reportId}`).set(auth(outsiderToken)).expect(403);
    await request(app).get(`/api/v1/groups/${scenario.group.id}/monthly-reports`).set(auth(outsiderToken)).expect(403);
  });

  it('records truthful AI provenance when an AI draft is saved', async () => {
    const metrics = await calculateMonthlyMetrics({
      groupId: scenario.group._id,
      reportingMonth: scenario.months.m4,
      language: 'en'
    });
    const saved = await request(app)
      .post(`/api/v1/groups/${scenario.group.id}/monthly-reports`)
      .set(auth(scenario.tokens.alice))
      .send({ reportingMonth: scenario.months.m4, language: 'en', source: 'ai', ...savedText(metrics) })
      .expect(201);
    expect(saved.body.data.source).toBe('ai');
    expect(saved.body.data.disclaimer).toBe("Written with AI from the group's ledger. Check the transaction history for exact figures.");
    const stored = await MonthlyReport.findById(saved.body.data.id);
    expect(stored.source).toBe('ai');
    expect(stored.aiProvider).toBe('ai-assisted');
  });

  it('publishes a draft once, preserves metrics, and notifies every active member', async () => {
    const { saved, body, metrics } = await saveDraft(scenario.months.m3, 'en');
    const reportId = saved.id;
    const poolBefore = await poolBalanceFromLedger(scenario.group._id);

    await request(app)
      .put(`/api/v1/monthly-reports/${reportId}`)
      .set(auth(scenario.tokens.alice))
      .send({ title: 'Reviewed monthly summary', report: body.report })
      .expect(200);

    await request(app).post(`/api/v1/monthly-reports/${reportId}/publish`).set(auth(scenario.tokens.claudia)).expect(403);
    const outsiderToken = await createOutsiderToken();
    await request(app).post(`/api/v1/monthly-reports/${reportId}/publish`).set(auth(outsiderToken)).expect(403);

    const published = await request(app)
      .post(`/api/v1/monthly-reports/${reportId}/publish`)
      .set(auth(scenario.tokens.alice))
      .expect(200);
    expect(published.body.data.status).toBe('published');
    expect(published.body.data.title).toBe('Reviewed monthly summary');
    expect(published.body.data.publishedBy.name).toBe('Alice Test');
    expect(published.body.data.publishedAt).toBeTruthy();
    expect(published.body.data.metrics).toEqual(metrics);

    const stored = await MonthlyReport.findById(reportId).lean();
    expect(stored.metrics.totalContributions).toBe(metrics.totalContributions);
    expect(await poolBalanceFromLedger(scenario.group._id)).toBe(poolBefore);

    for (const token of [scenario.tokens.alice, scenario.tokens.bob, scenario.tokens.claudia]) {
      const list = await request(app).get(`/api/v1/groups/${scenario.group.id}/monthly-reports`).set(auth(token)).expect(200);
      expect(list.body.data.some((report) => report.id === reportId)).toBe(true);
      await request(app).get(`/api/v1/monthly-reports/${reportId}`).set(auth(token)).expect(200);
    }
    await request(app).get(`/api/v1/monthly-reports/${reportId}`).set(auth(outsiderToken)).expect(403);

    const removed = await register(app, { name: 'Removed Test', email: `removed.${Date.now()}@test.com` });
    await Membership.create({ user: removed.user.id, group: scenario.group._id, role: 'member', status: 'removed' });
    await request(app).get(`/api/v1/monthly-reports/${reportId}`).set(auth(removed.token)).expect(403);
    await request(app).get(`/api/v1/groups/${scenario.group.id}/monthly-reports`).set(auth(removed.token)).expect(403);

    const notifications = await Notification.find({ report: reportId }).lean();
    const recipients = notifications.map((notification) => notification.recipient.toString()).sort();
    const activeMembers = (await Membership.find({ group: scenario.group._id, status: 'active' }).lean())
      .map((membership) => membership.user.toString())
      .sort();
    expect(recipients).toEqual(activeMembers);
    expect(new Set(recipients).size).toBe(4);
    expect(notifications.every((notification) => notification.link === `/reports/${reportId}`)).toBe(true);
    expect(notifications.every((notification) => notification.type === 'monthly_report_published')).toBe(true);
    expect(await Notification.countDocuments({ recipient: removed.user.id, report: reportId })).toBe(0);

    await request(app).post(`/api/v1/monthly-reports/${reportId}/publish`).set(auth(scenario.tokens.alice)).expect(409);
    expect(await Notification.countDocuments({ report: reportId })).toBe(4);

    const claudiaNotifications = await request(app).get('/api/v1/notifications').set(auth(scenario.tokens.claudia)).expect(200);
    const claudiaNotification = claudiaNotifications.body.data.notifications.find((notification) => notification.report.id === reportId);
    expect(claudiaNotification).toBeTruthy();
    expect(claudiaNotification.isRead).toBe(false);
    expect(claudiaNotification.link).toBe(`/reports/${reportId}`);
    await request(app).get(`/api/v1/monthly-reports/${reportId}`).set(auth(scenario.tokens.claudia)).expect(200);

    const unreadBefore = claudiaNotifications.body.data.unreadCount;
    const marked = await request(app).patch(`/api/v1/notifications/${claudiaNotification.id}/read`).set(auth(scenario.tokens.claudia)).expect(200);
    expect(marked.body.data.isRead).toBe(true);
    const claudiaAfter = await request(app).get('/api/v1/notifications').set(auth(scenario.tokens.claudia)).expect(200);
    expect(claudiaAfter.body.data.unreadCount).toBe(unreadBefore - 1);
    await request(app).patch(`/api/v1/notifications/${claudiaNotification.id}/read`).set(auth(scenario.tokens.alice)).expect(404);

    await request(app).patch('/api/v1/notifications/read-all').set(auth(scenario.tokens.bob)).expect(200);
    const bobAfter = await request(app).get('/api/v1/notifications').set(auth(scenario.tokens.bob)).expect(200);
    expect(bobAfter.body.data.unreadCount).toBe(0);
  });

  it('publishes concurrently only once without duplicate notifications', async () => {
    const { saved } = await saveDraft(scenario.months.m5, 'en');
    const results = await Promise.all([
      request(app).post(`/api/v1/monthly-reports/${saved.id}/publish`).set(auth(scenario.tokens.alice)),
      request(app).post(`/api/v1/monthly-reports/${saved.id}/publish`).set(auth(scenario.tokens.bob))
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await Notification.countDocuments({ report: saved.id })).toBe(4);
  });

  it('publishes both English and Kinyarwanda reports', async () => {
    const { saved } = await saveDraft(scenario.months.m5, 'rw');
    const published = await request(app)
      .post(`/api/v1/monthly-reports/${saved.id}/publish`)
      .set(auth(scenario.tokens.bob))
      .expect(200);
    expect(published.body.data.language).toBe('rw');
    expect(published.body.data.status).toBe('published');
    expect(published.body.data.publishedBy.name).toBe('Bob Test');
    expect(await Notification.countDocuments({ report: saved.id })).toBe(4);

    const memberView = await request(app).get(`/api/v1/monthly-reports/${saved.id}`).set(auth(scenario.tokens.claudia)).expect(200);
    expect(memberView.body.data.language).toBe('rw');
    expect(memberView.body.data.publishedBy.name).toBe('Bob Test');
  });

  it('revalidates final content before publishing and freezes published reports', async () => {
    const { saved, body, metrics } = await saveDraft(scenario.months.m2, 'en');

    await MonthlyReport.updateOne(
      { _id: saved.id },
      { $set: { report: `${body.report} The group also collected 777777 RWF.` } }
    );
    const rejected = await request(app)
      .post(`/api/v1/monthly-reports/${saved.id}/publish`)
      .set(auth(scenario.tokens.alice))
      .expect(400);
    expect(rejected.body.error.code).toBe('REPORT_VALIDATION_FAILED');
    expect((await MonthlyReport.findById(saved.id).lean()).status).toBe('draft');
    expect(await Notification.countDocuments({ report: saved.id })).toBe(0);

    await MonthlyReport.updateOne({ _id: saved.id }, { $set: { report: body.report } });
    const published = await request(app)
      .post(`/api/v1/monthly-reports/${saved.id}/publish`)
      .set(auth(scenario.tokens.alice))
      .expect(200);
    expect(published.body.data.metrics).toEqual(metrics);

    const editRejected = await request(app)
      .put(`/api/v1/monthly-reports/${saved.id}`)
      .set(auth(scenario.tokens.alice))
      .send({ title: 'Late change', report: body.report })
      .expect(409);
    expect(editRejected.body.error.code).toBe('REPORT_ALREADY_PUBLISHED');
    expect((await MonthlyReport.findById(saved.id).lean()).metrics).toEqual(metrics);
  });

  it('rejects saving a report with unsupported financial figures', async () => {
    const metrics = await calculateMonthlyMetrics({ groupId: scenario.group._id, reportingMonth: scenario.months.m4, language: 'en' });
    const res = await request(app)
      .post(`/api/v1/groups/${scenario.group.id}/monthly-reports`)
      .set(auth(scenario.tokens.alice))
      .send({
        reportingMonth: scenario.months.m4,
        language: 'en',
        title: 'Bad report',
        report: `Members contributed ${metrics.totalContributions} RWF but the group actually collected 888888 RWF according to this claim.`
      })
      .expect(400);
    expect(res.body.error.code).toBe('REPORT_VALIDATION_FAILED');
  });
});
