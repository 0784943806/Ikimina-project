import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { config } from '../src/config/env.js';
import {
  generateAiDraft,
  resetAiProviderForTests,
  resetGeminiClientForTests,
  setGeminiClientForTests
} from '../src/services/aiService.js';

const originalConfig = {
  aiProvider: config.aiProvider,
  geminiApiKey: config.geminiApiKey,
  aiApiKey: config.aiApiKey,
  aiBaseUrl: config.aiBaseUrl,
  aiModel: config.aiModel,
  aiTimeoutMs: config.aiTimeoutMs
};

const TEST_API_KEY = 'AIzaTestGeminiKey1234567890';

function metricsFixture(language = 'en') {
  return {
    groupId: 'group-1',
    groupName: 'Umoja Test Group',
    reportingMonth: '2026-01',
    monthLabel: language === 'rw' ? 'Mutarama 2026' : 'January 2026',
    periodStart: '2026-01-01T00:00:00.000Z',
    periodEndExclusive: '2026-02-01T00:00:00.000Z',
    timezone: 'Africa/Kigali',
    currency: 'RWF',
    totalContributions: 20000,
    contributionCount: 2,
    currentPoolBalance: 68000,
    membersWhoPaid: 2,
    totalMembers: 4,
    membersBehind: 2,
    newLoansCount: 1,
    newLoansTotal: 40000,
    repaymentsCount: 2,
    repaymentsTotal: 15000,
    overdueLoansCount: 1,
    totalOutstandingLoanBalance: 84000,
    includeMemberNames: true,
    membersBehindNames: ['Alice Secret', 'Bob Secret']
  };
}

function novemberMetrics(language = 'en') {
  return {
    ...metricsFixture(language),
    reportingMonth: '2026-11',
    monthLabel: language === 'rw' ? 'Ugushyingo 2026' : 'November 2026',
    totalContributions: 50000,
    contributionCount: 5,
    currentPoolBalance: 125000,
    membersWhoPaid: 5,
    totalMembers: 6,
    membersBehind: 1
  };
}

function reportNumbers(metrics) {
  return [
    metrics.totalContributions,
    metrics.contributionCount,
    metrics.currentPoolBalance,
    metrics.membersWhoPaid,
    metrics.totalMembers,
    metrics.membersBehind,
    metrics.newLoansCount,
    metrics.newLoansTotal,
    metrics.repaymentsCount,
    metrics.repaymentsTotal,
    metrics.overdueLoansCount,
    metrics.totalOutstandingLoanBalance
  ];
}

function validContent(metrics, language) {
  const report =
    language === 'rw'
      ? `Muri ${metrics.monthLabel}, abanyamuryango batanze ${metrics.totalContributions} RWF mu minsi ${metrics.contributionCount}. Abanyamuryango ${metrics.membersWhoPaid} kuri ${metrics.totalMembers} batanze umusanzu, ${metrics.membersBehind} basigaye inyuma. Ikigega gifite ${metrics.currentPoolBalance} RWF. Inguzanyo nshya: ${metrics.newLoansCount} ingana na ${metrics.newLoansTotal} RWF; ubwishyu: ${metrics.repaymentsCount} bwose hamwe ${metrics.repaymentsTotal} RWF. Inguzanyo zarenze igihe: ${metrics.overdueLoansCount}; hasigaye ${metrics.totalOutstandingLoanBalance} RWF.`
      : `In ${metrics.monthLabel}, members contributed ${metrics.totalContributions} RWF through ${metrics.contributionCount} payments. ${metrics.membersWhoPaid} of ${metrics.totalMembers} members paid and ${metrics.membersBehind} were behind. The pool holds ${metrics.currentPoolBalance} RWF. New loans: ${metrics.newLoansCount} worth ${metrics.newLoansTotal} RWF; repayments: ${metrics.repaymentsCount} totaling ${metrics.repaymentsTotal} RWF. Overdue loans: ${metrics.overdueLoansCount}; outstanding: ${metrics.totalOutstandingLoanBalance} RWF.`;
  return JSON.stringify({
    title: `Group report for ${metrics.monthLabel}`,
    report,
    numbers_used: reportNumbers(metrics)
  });
}

function geminiResponse(content, { finishReason = 'STOP', blockReason = undefined } = {}) {
  return {
    text: content,
    candidates: [{ finishReason }],
    ...(blockReason ? { promptFeedback: { blockReason } } : {})
  };
}

function geminiClient(handler) {
  return {
    models: {
      generateContent: vi.fn(handler)
    }
  };
}

async function expectAiError(promise, expected) {
  try {
    await promise;
    throw new Error('Expected AI generation to fail.');
  } catch (error) {
    expect(error).toMatchObject(expected);
    expect(error.message).not.toContain(TEST_API_KEY);
    return error;
  }
}

describe('Gemini AI provider integration', () => {
  let warnSpy;

  beforeEach(() => {
    resetAiProviderForTests();
    resetGeminiClientForTests();
    Object.assign(config, {
      aiProvider: 'gemini',
      geminiApiKey: TEST_API_KEY,
      aiApiKey: '',
      aiBaseUrl: 'https://ai.test/v1',
      aiModel: 'gemini-3.5-flash-lite',
      aiTimeoutMs: 1000
    });
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetAiProviderForTests();
    resetGeminiClientForTests();
    Object.assign(config, originalConfig);
  });

  it('uses the configured Gemini model and requests structured JSON output', async () => {
    const metrics = metricsFixture('en');
    const client = geminiClient(async () => geminiResponse(validContent(metrics, 'en')));
    setGeminiClientForTests(client);

    const result = await generateAiDraft({ metrics, language: 'en' });

    expect(result.title).toBe('Group report for January 2026');
    expect(result.report).toContain('20000 RWF');
    expect(result.numbersUsed).toEqual(reportNumbers(metrics));
    expect(result.provider).toBe('gemini');
    expect(result.model).toBe('gemini-3.5-flash-lite');

    expect(client.models.generateContent).toHaveBeenCalledTimes(1);
    const request = client.models.generateContent.mock.calls[0][0];
    expect(request.model).toBe('gemini-3.5-flash-lite');
    expect(request.contents).toContain('English');
    expect(request.contents).toContain('Reporting month: 2026-01');
    expect(request.config.temperature).toBe(0.2);
    expect(request.config.maxOutputTokens).toBe(1600);
    expect(request.config.responseMimeType).toBe('application/json');
    expect(request.config.responseSchema.required).toEqual(['title', 'report', 'numbers_used']);
    expect(request.config.systemInstruction).toContain('output only valid JSON');
  });

  it('generates a valid English report from authoritative metrics', async () => {
    const metrics = metricsFixture('en');
    setGeminiClientForTests(geminiClient(async () => geminiResponse(validContent(metrics, 'en'))));

    const result = await generateAiDraft({ metrics, language: 'en' });

    expect(result.report).toContain('January 2026');
    expect(result.report).toContain('68000 RWF');
  });

  it('generates a valid Kinyarwanda report from authoritative metrics', async () => {
    const metrics = metricsFixture('rw');
    const client = geminiClient(async () => geminiResponse(validContent(metrics, 'rw')));
    setGeminiClientForTests(client);

    const result = await generateAiDraft({ metrics, language: 'rw' });

    expect(result.title).toBe('Group report for Mutarama 2026');
    expect(result.report).toContain('20000 RWF');
    expect(result.numbersUsed).toEqual(reportNumbers(metrics));
    expect(client.models.generateContent.mock.calls[0][0].contents).toContain('Kinyarwanda');
  });

  it('sends only aggregated metrics and never member names', async () => {
    const metrics = metricsFixture('en');
    const client = geminiClient(async () => geminiResponse(validContent(metrics, 'en')));
    setGeminiClientForTests(client);

    await generateAiDraft({ metrics, language: 'en' });

    const prompt = client.models.generateContent.mock.calls[0][0].contents;
    expect(prompt).not.toContain(metrics.groupName);
    expect(prompt).not.toContain('Alice Secret');
    expect(prompt).not.toContain('Bob Secret');
    expect(prompt).not.toContain('membersBehindNames');
  });

  it('returns a safe configuration error when GEMINI_API_KEY is missing', async () => {
    const client = geminiClient(async () => geminiResponse('{}'));
    setGeminiClientForTests(client);
    config.geminiApiKey = '';

    await expectAiError(generateAiDraft({ metrics: metricsFixture(), language: 'en' }), {
      statusCode: 503,
      code: 'AI_NOT_CONFIGURED'
    });
    expect(client.models.generateContent).not.toHaveBeenCalled();
  });

  it('returns a safe configuration error in mock provider mode', async () => {
    config.aiProvider = 'mock';
    const client = geminiClient(async () => geminiResponse('{}'));
    setGeminiClientForTests(client);

    await expectAiError(generateAiDraft({ metrics: metricsFixture(), language: 'en' }), {
      statusCode: 503,
      code: 'AI_UNAVAILABLE'
    });
    expect(client.models.generateContent).not.toHaveBeenCalled();
  });

  it('times out and aborts the Gemini request', async () => {
    config.aiTimeoutMs = 25;
    const client = geminiClient(
      () =>
        new Promise(() => {
          /* never resolves or rejects */
        })
    );
    setGeminiClientForTests(client);

    await expectAiError(generateAiDraft({ metrics: metricsFixture(), language: 'en' }), {
      statusCode: 504,
      code: 'AI_TIMEOUT'
    });
    expect(client.models.generateContent).toHaveBeenCalledTimes(1);
  });

  it('maps an invalid Gemini API key to a safe error', async () => {
    const client = geminiClient(async () => {
      throw Object.assign(new Error('API key not valid. Please pass a valid API key.'), {
        status: 400,
        code: 'API_KEY_INVALID'
      });
    });
    setGeminiClientForTests(client);

    await expectAiError(generateAiDraft({ metrics: metricsFixture(), language: 'en' }), {
      statusCode: 503,
      code: 'AI_INVALID_API_KEY'
    });
    const diagnostics = warnSpy.mock.calls.flat().join(' ');
    expect(diagnostics).not.toContain(TEST_API_KEY);
  });

  it('maps Gemini rate-limit errors to a retryable error', async () => {
    const client = geminiClient(async () => {
      throw Object.assign(new Error('Too many requests. Rate limit exceeded.'), { status: 429 });
    });
    setGeminiClientForTests(client);

    await expectAiError(generateAiDraft({ metrics: metricsFixture(), language: 'en' }), {
      statusCode: 503,
      code: 'AI_RATE_LIMITED'
    });
  });

  it('maps Gemini quota errors to an insufficient quota error', async () => {
    const client = geminiClient(async () => {
      throw Object.assign(new Error('You exceeded your current quota. Check your billing details.'), {
        status: 429,
        error: { status: 'RESOURCE_EXHAUSTED', message: 'You exceeded your current quota.' }
      });
    });
    setGeminiClientForTests(client);

    await expectAiError(generateAiDraft({ metrics: metricsFixture(), language: 'en' }), {
      statusCode: 503,
      code: 'AI_INSUFFICIENT_QUOTA'
    });
  });

  it('maps Gemini permission errors safely', async () => {
    const client = geminiClient(async () => {
      throw Object.assign(new Error('Permission denied for this model.'), { status: 403 });
    });
    setGeminiClientForTests(client);

    await expectAiError(generateAiDraft({ metrics: metricsFixture(), language: 'en' }), {
      statusCode: 503,
      code: 'AI_PERMISSION_DENIED'
    });
  });

  it('maps unsupported Gemini models safely', async () => {
    const client = geminiClient(async () => {
      throw Object.assign(new Error('The model gemini-missing is not found.'), { status: 404 });
    });
    setGeminiClientForTests(client);

    await expectAiError(generateAiDraft({ metrics: metricsFixture(), language: 'en' }), {
      statusCode: 503,
      code: 'AI_MODEL_NOT_SUPPORTED'
    });
  });

  it('maps Gemini provider outages safely', async () => {
    const client = geminiClient(async () => {
      throw Object.assign(new Error('The service is unavailable.'), { status: 503 });
    });
    setGeminiClientForTests(client);

    await expectAiError(generateAiDraft({ metrics: metricsFixture(), language: 'en' }), {
      statusCode: 503,
      code: 'AI_PROVIDER_OUTAGE'
    });
  });

  it('maps network timeouts safely', async () => {
    const client = geminiClient(async () => {
      throw Object.assign(new Error('socket hang up'), { name: 'TimeoutError' });
    });
    setGeminiClientForTests(client);

    await expectAiError(generateAiDraft({ metrics: metricsFixture(), language: 'en' }), {
      statusCode: 504,
      code: 'AI_TIMEOUT'
    });
  });

  it('rejects malformed JSON from Gemini', async () => {
    setGeminiClientForTests(geminiClient(async () => geminiResponse('this is not json')));

    await expectAiError(generateAiDraft({ metrics: metricsFixture(), language: 'en' }), {
      statusCode: 502,
      code: 'AI_INVALID_JSON'
    });
  });

  it('rejects an empty Gemini response', async () => {
    setGeminiClientForTests(geminiClient(async () => geminiResponse('')));

    await expectAiError(generateAiDraft({ metrics: metricsFixture(), language: 'en' }), {
      statusCode: 502,
      code: 'AI_INVALID_RESPONSE'
    });
  });

  it('rejects invalid titles and report bodies', async () => {
    const metrics = metricsFixture('en');
    setGeminiClientForTests(
      geminiClient(async () =>
        geminiResponse(JSON.stringify({ title: 'x', report: 'too short', numbers_used: [] }))
      )
    );

    await expectAiError(generateAiDraft({ metrics, language: 'en' }), {
      statusCode: 502,
      code: 'AI_INVALID_TITLE'
    });
  });

  it('rejects numbers_used values that were not supplied by the backend', async () => {
    const metrics = metricsFixture('en');
    setGeminiClientForTests(
      geminiClient(async () =>
        geminiResponse(
          JSON.stringify({
            title: `Group report for ${metrics.monthLabel}`,
            report: `Members contributed ${metrics.totalContributions} RWF during this month and the group kept saving together.`,
            numbers_used: [999999]
          })
        )
      )
    );

    await expectAiError(generateAiDraft({ metrics, language: 'en' }), {
      statusCode: 502,
      code: 'AI_UNSUPPORTED_NUMBERS'
    });
  });

  it('rejects invented financial figures in the report text', async () => {
    const metrics = metricsFixture('en');
    setGeminiClientForTests(
      geminiClient(async () =>
        geminiResponse(
          JSON.stringify({
            title: `Group report for ${metrics.monthLabel}`,
            report: `Members contributed ${metrics.totalContributions} RWF and the group secretly holds 777777 RWF in the pool.`,
            numbers_used: [metrics.totalContributions]
          })
        )
      )
    );

    await expectAiError(generateAiDraft({ metrics, language: 'en' }), {
      statusCode: 502,
      code: 'AI_UNSUPPORTED_CLAIMS'
    });
  });

  it('accepts a valid report when the AI adds the YYYYMM reporting period to numbers_used', async () => {
    const metrics = novemberMetrics('en');
    const payload = JSON.parse(validContent(metrics, 'en'));
    payload.numbers_used = [...payload.numbers_used, 202611];
    setGeminiClientForTests(geminiClient(async () => geminiResponse(JSON.stringify(payload))));

    const result = await generateAiDraft({ metrics, language: 'en' });

    expect(result.title).toBe('Group report for November 2026');
    expect(result.report).toContain('50000 RWF');
    expect(result.numbersUsed).toContain(metrics.totalContributions);
    expect(result.numbersUsed).not.toContain(202611);
  });

  it('rejects a financial amount larger than the supplied metrics', async () => {
    const metrics = novemberMetrics('en');
    const payload = JSON.parse(validContent(metrics, 'en'));
    payload.report += ' The group also collected 500000 RWF.';
    setGeminiClientForTests(geminiClient(async () => geminiResponse(JSON.stringify(payload))));

    await expectAiError(generateAiDraft({ metrics, language: 'en' }), {
      statusCode: 502,
      code: 'AI_UNSUPPORTED_CLAIMS'
    });
  });

  it('rejects the YYYYMM serial when it is claimed as a monetary amount', async () => {
    const metrics = novemberMetrics('en');
    const payload = JSON.parse(validContent(metrics, 'en'));
    payload.report += ' The report also claims 202611 RWF in total.';
    setGeminiClientForTests(geminiClient(async () => geminiResponse(JSON.stringify(payload))));

    await expectAiError(generateAiDraft({ metrics, language: 'en' }), {
      statusCode: 502,
      code: 'AI_UNSUPPORTED_CLAIMS'
    });
  });

  it('rejects a genuinely invented number in numbers_used', async () => {
    const metrics = novemberMetrics('en');
    const payload = JSON.parse(validContent(metrics, 'en'));
    payload.numbers_used = [...payload.numbers_used, 999999];
    setGeminiClientForTests(geminiClient(async () => geminiResponse(JSON.stringify(payload))));

    await expectAiError(generateAiDraft({ metrics, language: 'en' }), {
      statusCode: 502,
      code: 'AI_UNSUPPORTED_NUMBERS'
    });
  });

  it('accepts a Kinyarwanda report containing the correct human-readable month label', async () => {
    const metrics = novemberMetrics('rw');
    setGeminiClientForTests(geminiClient(async () => geminiResponse(validContent(metrics, 'rw'))));

    const result = await generateAiDraft({ metrics, language: 'rw' });

    expect(result.title).toBe('Group report for Ugushyingo 2026');
    expect(result.report).toContain('Ugushyingo 2026');
  });

  it('accepts an English report containing the correct human-readable month label', async () => {
    const metrics = novemberMetrics('en');
    setGeminiClientForTests(geminiClient(async () => geminiResponse(validContent(metrics, 'en'))));

    const result = await generateAiDraft({ metrics, language: 'en' });

    expect(result.title).toBe('Group report for November 2026');
    expect(result.report).toContain('November 2026');
  });

  it('accepts a title that contains only the standalone calendar year', async () => {
    const metrics = novemberMetrics('en');
    const payload = JSON.parse(validContent(metrics, 'en'));
    payload.title = '2026 Group report';
    setGeminiClientForTests(geminiClient(async () => geminiResponse(JSON.stringify(payload))));

    const result = await generateAiDraft({ metrics, language: 'en' });

    expect(result.title).toBe('2026 Group report');
  });

  it('rejects a title that claims the reporting year as a monetary amount', async () => {
    const metrics = novemberMetrics('en');
    const payload = JSON.parse(validContent(metrics, 'en'));
    payload.title = 'Group report 2026 RWF';
    setGeminiClientForTests(geminiClient(async () => geminiResponse(JSON.stringify(payload))));

    await expectAiError(generateAiDraft({ metrics, language: 'en' }), {
      statusCode: 502,
      code: 'AI_UNSUPPORTED_CLAIMS'
    });
  });

  it('handles content-filtered Gemini responses', async () => {
    setGeminiClientForTests(
      geminiClient(async () => geminiResponse('', { finishReason: 'SAFETY', blockReason: 'SAFETY' }))
    );

    await expectAiError(generateAiDraft({ metrics: metricsFixture(), language: 'en' }), {
      statusCode: 502,
      code: 'AI_CONTENT_FILTERED'
    });
  });

  it('handles incomplete Gemini responses', async () => {
    const metrics = metricsFixture('en');
    setGeminiClientForTests(
      geminiClient(async () => geminiResponse(validContent(metrics, 'en'), { finishReason: 'MAX_TOKENS' }))
    );

    await expectAiError(generateAiDraft({ metrics, language: 'en' }), {
      statusCode: 502,
      code: 'AI_INCOMPLETE_RESPONSE'
    });
  });
});
