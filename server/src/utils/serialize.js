export function serializeGroup(group, { includeInviteCode = false } = {}) {
  return {
    id: group._id,
    name: group.name,
    description: group.description,
    status: group.status,
    frozenReason: group.frozenReason || '',
    invitationCode: includeInviteCode ? group.invitationCode : undefined,
    poolBalance: group.poolBalance,
    contributionAmount: group.contributionAmount,
    contributionFrequency: group.contributionFrequency,
    interestRatePct: group.interestRatePct,
    maxLoanMultiplier: group.maxLoanMultiplier,
    loanTermDays: group.loanTermDays,
    includeMemberNamesInReports: group.includeMemberNamesInReports,
    createdAt: group.createdAt
  };
}

export function serializeProblemReport(report) {
  return {
    id: report._id,
    reference: report.reference,
    group: report.group,
    category: report.category,
    description: report.description,
    status: report.status,
    resolutionNotes: report.resolutionNotes,
    resolvedAt: report.resolvedAt,
    createdAt: report.createdAt,
    updatedAt: report.updatedAt,
    reporter: report.reporter
  };
}

export function serializeMonthlyReport(report) {
  return {
    id: report._id,
    group: report.group,
    reportingMonth: report.reportingMonth,
    language: report.language,
    title: report.title,
    report: report.report,
    metrics: report.metrics,
    author: report.author,
    status: report.status || 'published',
    source: report.source || 'manual',
    publishedBy: report.publishedBy || null,
    publishedAt: report.publishedAt || null,
    disclaimer: report.disclaimer,
    createdAt: report.createdAt,
    updatedAt: report.updatedAt
  };
}

export function serializeNotification(notification) {
  const report = notification.report;
  const group = notification.group;
  return {
    id: notification._id,
    recipient: notification.recipient,
    group: group?._id
      ? { id: group._id, name: group.name }
      : { id: group },
    report: report?._id
      ? {
          id: report._id,
          title: report.title,
          reportingMonth: report.reportingMonth,
          language: report.language,
          status: report.status
        }
      : { id: report },
    type: notification.type,
    title: notification.title,
    message: notification.message,
    link: notification.link,
    readAt: notification.readAt,
    isRead: Boolean(notification.readAt),
    createdAt: notification.createdAt
  };
}
