import { GoogleGenAI, Type } from '@google/genai';
import { config } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { collectAllowedNumbers, metricsTable, reportingPeriodInfo } from './reportMetricsService.js';

let providerOverride = null;
let geminiClientOverride = null;

const GEMINI_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    report: { type: Type.STRING },
    numbers_used: {
      type: Type.ARRAY,
      items: { type: Type.NUMBER }
    }
  },
  required: ['title', 'report', 'numbers_used']
};

const GEMINI_BLOCKED_FINISH_REASONS = new Set([
  'SAFETY',
  'RECITATION',
  'BLOCKLIST',
  'PROHIBITED_CONTENT',
  'SPII',
  'IMAGE_SAFETY'
]);

export function setAiProviderForTests(provider) {
  providerOverride = provider;
}

export function resetAiProviderForTests() {
  providerOverride = null;
}

export function setGeminiClientForTests(client) {
  geminiClientOverride = client;
}

export function resetGeminiClientForTests() {
  geminiClientOverride = null;
}

function promptFor(metrics, language) {
  const table = metricsTable(metrics)
    .map((row) => `- ${row.label}: ${row.value}`)
    .join('\n');
  const languageName = language === 'rw' ? 'Kinyarwanda' : 'English';
  return [
    `You are a friendly secretary writing a monthly savings group report in ${languageName}.`,
    'Use ONLY the aggregated facts in the table below. Do not invent, calculate, estimate, or infer any number.',
    'Every numeric value you write in the report and title MUST appear verbatim in the table as a financial metric or member/loan count.',
    'The reporting month is metadata, not a financial metric.',
    `Use the supplied human-readable month label "${metrics.monthLabel}" for the reporting period.`,
    'Never convert a YYYY-MM reporting month into YYYYMM.',
    'Never put the reporting year, reporting month, or YYYYMM date representation in numbers_used.',
    'numbers_used must contain only numerical values of financial or member-count metrics supplied by the backend.',
    'Do not mention or invent member names, emails, wallets, individual histories, or ledger records.',
    'Keep the report language consistent with the selected language.',
    'Keep the report short (120-220 words), warm, clear, and useful to group members.',
    'Distinguish period figures from the current pool balance.',
    'Output STRICT JSON only, with this exact shape:',
    '{"title":"Group report for <month>","report":"<text>","numbers_used":[<numbers you used>]}',
    '',
    `Reporting month: ${metrics.reportingMonth}`,
    `Human-readable month: ${metrics.monthLabel}`,
    `Language: ${languageName}`,
    '',
    'Example:',
    'Reporting month: 2026-11',
    'Human-readable month: November 2026',
    'Title: "Group report for November 2026"',
    'numbers_used must contain only actual financial or member-count metrics, for example: [50000, 5, 6, 2]',
    'Do not use these illustrative values in the real report; use the authoritative values below.',
    '',
    'Authoritative aggregated metrics:',
    table
  ].join('\n');
}

function headerValue(response, name) {
  try {
    return response?.headers?.get?.(name) || '';
  } catch {
    return '';
  }
}

function asString(value) {
  return typeof value === 'string' ? value : '';
}

function redactSensitive(value) {
  let text = asString(value);
  if (!text) return '';
  for (const secret of [config.aiApiKey, config.geminiApiKey]) {
    if (secret) text = text.split(secret).join('[redacted]');
  }
  text = text.replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [redacted]');
  text = text.replace(/(https?:\/\/)[^/@\s]+@/gi, '$1[redacted]@');
  text = text.replace(/\bsk-[A-Za-z0-9_-]{8,}\b/g, '[redacted]');
  text = text.replace(/\bAIza[0-9A-Za-z_-]{10,}\b/g, '[redacted]');
  text = text.replace(/((?:api[_-]?key|authorization|secret)\s*[:=]\s*)[^\s,;]+/gi, '$1[redacted]');
  return text.replace(/\s+/g, ' ').slice(0, 300);
}

function logAiDiagnostic(event, details = {}) {
  const safe = { event, provider: config.aiProvider, model: config.aiModel };
  for (const [key, value] of Object.entries(details)) {
    if (value === undefined || value === null || value === '') continue;
    const normalized = key.toLowerCase();
    if (normalized.includes('key') || normalized.includes('authorization') || normalized.includes('secret')) continue;
    safe[key] = typeof value === 'string' ? redactSensitive(value) : value;
  }
  console.warn('[ai]', JSON.stringify(safe));
}

function normalizeProviderError(parsed) {
  const providerError =
    parsed && typeof parsed === 'object' && parsed.error && typeof parsed.error === 'object' ? parsed.error : parsed;
  return {
    message: redactSensitive(providerError?.message),
    code: asString(providerError?.code),
    type: asString(providerError?.type),
    param: asString(providerError?.param),
    requestId: asString(parsed?.request_id)
  };
}

async function parseProviderError(response) {
  const contentType = headerValue(response, 'content-type');
  const requestId = headerValue(response, 'x-request-id');
  let bodyText = '';
  try {
    bodyText = await response.text();
  } catch {
    return { message: '', code: '', type: '', param: '', requestId, bodyLength: 0, contentType };
  }
  let parsed = null;
  if (bodyText.trim()) {
    try {
      parsed = JSON.parse(bodyText);
    } catch {
      parsed = null;
    }
  }
  const normalized = normalizeProviderError(parsed);
  return {
    ...normalized,
    requestId: requestId || normalized.requestId,
    bodyLength: bodyText.length,
    contentType
  };
}

function classifyProviderError(status, info) {
  const code = asString(info.code).toLowerCase();
  const type = asString(info.type).toLowerCase();
  const message = asString(info.message).toLowerCase();
  const quotaProblem =
    status === 402 ||
    code.includes('insufficient_quota') ||
    type.includes('insufficient_quota') ||
    message.includes('insufficient quota') ||
    message.includes('exceeded your current quota') ||
    message.includes('billing') ||
    message.includes('payment required');

  const invalidKeyProblem =
    status === 401 ||
    code.includes('invalid_api_key') ||
    type.includes('invalid_api_key') ||
    message.includes('incorrect api key') ||
    message.includes('invalid api key');
  const permissionProblem =
    status === 403 ||
    code.includes('permission') ||
    type.includes('permission') ||
    message.includes('permission');
  const rateLimitProblem = status === 429 || code.includes('rate_limit') || type.includes('rate_limit');

  if (quotaProblem) {
    return new ApiError(503, 'The AI provider account has insufficient quota. Check billing or try again later.', 'AI_INSUFFICIENT_QUOTA');
  }
  if (invalidKeyProblem) {
    return new ApiError(503, 'The AI provider rejected the API key. Please check the server configuration.', 'AI_INVALID_API_KEY');
  }
  if (permissionProblem) {
    return new ApiError(503, 'The AI provider denied permission for this request. Check the API key permissions.', 'AI_PERMISSION_DENIED');
  }
  if (rateLimitProblem) {
    return new ApiError(503, 'The AI provider is rate limiting requests. Please retry in a moment.', 'AI_RATE_LIMITED');
  }
  if (status === 404 || code === 'model_not_found' || /model.*(not found|does not exist|unsupported|not available|invalid)/.test(message)) {
    return new ApiError(503, 'The configured AI model or endpoint is not available. Check AI_MODEL and AI_BASE_URL.', 'AI_MODEL_NOT_SUPPORTED');
  }
  if (status === 400 || status === 422 || code === 'invalid_request_error' || type === 'invalid_request_error') {
    return new ApiError(503, 'The AI provider rejected the request as invalid. Check the AI configuration.', 'AI_INVALID_REQUEST');
  }
  if (status === 408 || status === 504) {
    return new ApiError(504, 'The AI provider timed out. Please try again later.', 'AI_TIMEOUT');
  }
  if (status >= 500) {
    return new ApiError(503, 'The AI provider is temporarily unavailable. Please try again later.', 'AI_PROVIDER_OUTAGE');
  }
  return new ApiError(503, 'The AI provider could not generate the report. Please try again later.', 'AI_PROVIDER_ERROR');
}

async function callOpenAi(messages) {
  if (!config.aiApiKey) {
    logAiDiagnostic('provider_not_configured', { reason: 'missing_api_key' });
    throw new ApiError(503, 'AI reporting is not configured. Set AI_API_KEY on the server.', 'AI_NOT_CONFIGURED');
  }

  const timeoutMs = Number.isFinite(config.aiTimeoutMs) && config.aiTimeoutMs > 0 ? config.aiTimeoutMs : 45000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = Date.now();

  try {
    const response = await fetch(`${config.aiBaseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.aiApiKey}`
      },
      body: JSON.stringify({
        model: config.aiModel,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages
      }),
      signal: controller.signal
    });

    const status = response.status;
    const requestId = headerValue(response, 'x-request-id');

    if (!response.ok) {
      const info = await parseProviderError(response);
      logAiDiagnostic('provider_error', {
        status,
        requestId: info.requestId || requestId,
        providerCode: info.code,
        providerType: info.type,
        providerParam: info.param,
        providerMessage: info.message,
        bodyLength: info.bodyLength,
        contentType: info.contentType,
        durationMs: Date.now() - startedAt
      });
      throw classifyProviderError(status, info);
    }

    let bodyText = '';
    try {
      bodyText = await response.text();
    } catch {
      logAiDiagnostic('unreadable_provider_response', { status, requestId, durationMs: Date.now() - startedAt });
      throw new ApiError(502, 'The AI provider returned an unreadable response. Please try again later.', 'AI_INVALID_PROVIDER_RESPONSE');
    }
    if (!bodyText || !bodyText.trim()) {
      logAiDiagnostic('empty_provider_response', { status, requestId, bodyLength: bodyText.length });
      throw new ApiError(502, 'The AI returned an empty response.', 'AI_INVALID_RESPONSE');
    }

    let payload = null;
    try {
      payload = JSON.parse(bodyText);
    } catch {
      logAiDiagnostic('invalid_provider_json', {
        status,
        requestId,
        bodyLength: bodyText.length,
        contentType: headerValue(response, 'content-type')
      });
      throw new ApiError(502, 'The AI provider returned an invalid response. Please try again later.', 'AI_INVALID_PROVIDER_RESPONSE');
    }

    if (payload?.error) {
      const info = normalizeProviderError(payload);
      logAiDiagnostic('provider_error', {
        status,
        requestId: requestId || info.requestId,
        providerCode: info.code,
        providerType: info.type,
        providerParam: info.param,
        providerMessage: info.message,
        durationMs: Date.now() - startedAt
      });
      throw classifyProviderError(status >= 400 ? status : 502, info);
    }

    const choice = Array.isArray(payload?.choices) ? payload.choices[0] : null;
    const choiceMessage = choice?.message || {};
    const finishReason = asString(choice?.finish_reason);
    const content = choiceMessage.content;
    const contentLength = typeof content === 'string' ? content.length : 0;

    if (choiceMessage.refusal) {
      logAiDiagnostic('provider_refusal', { status, requestId, finishReason, contentLength });
      throw new ApiError(502, 'The AI declined to generate this report. Please try again or write it manually.', 'AI_REFUSAL');
    }
    if (finishReason === 'length') {
      logAiDiagnostic('incomplete_provider_response', { status, requestId, finishReason, contentLength });
      throw new ApiError(502, 'The AI response was cut off before it finished. Please try again.', 'AI_INCOMPLETE_RESPONSE');
    }
    if (finishReason === 'content_filter') {
      logAiDiagnostic('filtered_provider_response', { status, requestId, finishReason, contentLength });
      throw new ApiError(502, 'The AI response was blocked by a content filter. Please try again.', 'AI_CONTENT_FILTERED');
    }
    if (!choice || typeof content !== 'string' || !content.trim()) {
      logAiDiagnostic('empty_provider_response', { status, requestId, finishReason, contentLength });
      throw new ApiError(502, 'The AI returned an empty response.', 'AI_INVALID_RESPONSE');
    }

    return content;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error.name === 'AbortError' || error.name === 'TimeoutError') {
      logAiDiagnostic('provider_timeout', { timeoutMs, durationMs: Date.now() - startedAt });
      throw new ApiError(504, 'The AI provider timed out. Please try again later.', 'AI_TIMEOUT');
    }
    logAiDiagnostic('provider_network_error', {
      errorName: error?.name,
      errorCode: error?.cause?.code || error?.code,
      providerMessage: error?.message,
      durationMs: Date.now() - startedAt
    });
    throw new ApiError(503, 'The AI provider is unavailable. Please try again later.', 'AI_UNAVAILABLE');
  } finally {
    clearTimeout(timer);
  }
}

function geminiErrorInfo(error) {
  const providerError = error?.error && typeof error.error === 'object' ? error.error : {};
  const message = asString(error?.message) || asString(providerError.message);
  const code = asString(error?.code) || asString(providerError.code);
  const providerStatus = asString(providerError.status);
  const rawStatus = [error?.status, error?.code, providerError.status, providerError.code]
    .filter((value) => value !== undefined && value !== null && value !== '')
    .join(' ');
  const numericStatus = [error?.status, error?.response?.status, error?.code, providerError.code]
    .map((value) => Number(value))
    .find((value) => Number.isFinite(value) && value >= 100 && value < 600);
  return {
    message,
    code,
    providerStatus,
    rawStatus,
    numericStatus: numericStatus || 0
  };
}

function classifyGeminiError(error, startedAt) {
  const info = geminiErrorInfo(error);
  const haystack = `${info.rawStatus} ${info.message}`.toLowerCase();
  const message = info.message.toLowerCase();
  const status = info.numericStatus;

  const invalidKeyProblem =
    message.includes('api key not valid') ||
    message.includes('api_key_invalid') ||
    message.includes('invalid api key') ||
    message.includes('incorrect api key') ||
    status === 401;
  const quotaProblem =
    haystack.includes('quota') ||
    haystack.includes('billing') ||
    haystack.includes('insufficient credits');
  const rateLimitProblem =
    status === 429 ||
    haystack.includes('rate limit') ||
    haystack.includes('too many requests') ||
    haystack.includes('resource_exhausted');
  const permissionProblem =
    status === 403 ||
    haystack.includes('permission_denied') ||
    haystack.includes('permission denied') ||
    haystack.includes('forbidden');
  const modelProblem =
    status === 404 ||
    haystack.includes('model not found') ||
    haystack.includes('model_not_found') ||
    haystack.includes('not supported for') ||
    (message.includes('model') && (message.includes('not found') || message.includes('not supported') || message.includes('does not exist')));
  const timeoutProblem =
    status === 408 ||
    status === 504 ||
    haystack.includes('timeout') ||
    haystack.includes('timed out') ||
    haystack.includes('deadline exceeded') ||
    error?.name === 'AbortError' ||
    error?.name === 'TimeoutError';

  logAiDiagnostic('provider_error', {
    status: status || undefined,
    providerCode: info.code || info.providerStatus,
    providerMessage: info.message,
    errorName: error?.name,
    durationMs: Date.now() - startedAt
  });

  if (invalidKeyProblem) {
    return new ApiError(503, 'Gemini rejected the API key. Please check GEMINI_API_KEY on the server.', 'AI_INVALID_API_KEY');
  }
  if (permissionProblem) {
    return new ApiError(503, 'Gemini denied permission for this request. Check the API key permissions.', 'AI_PERMISSION_DENIED');
  }
  if (quotaProblem) {
    return new ApiError(503, 'The Gemini API quota has been reached. Check your Free Tier usage or try again later.', 'AI_INSUFFICIENT_QUOTA');
  }
  if (rateLimitProblem) {
    return new ApiError(503, 'The Gemini API is rate limiting requests. Please retry in a moment.', 'AI_RATE_LIMITED');
  }
  if (modelProblem) {
    return new ApiError(503, 'The configured Gemini model is not available. Check AI_MODEL.', 'AI_MODEL_NOT_SUPPORTED');
  }
  if (timeoutProblem) {
    return new ApiError(504, 'The Gemini API timed out. Please try again later.', 'AI_TIMEOUT');
  }
  if (status === 400 || haystack.includes('invalid_argument') || haystack.includes('invalid argument')) {
    return new ApiError(503, 'Gemini rejected the request as invalid. Check the AI configuration.', 'AI_INVALID_REQUEST');
  }
  if (status >= 500) {
    return new ApiError(503, 'The Gemini API is temporarily unavailable. Please try again later.', 'AI_PROVIDER_OUTAGE');
  }
  return new ApiError(503, 'Gemini could not generate the report. Please try again later.', 'AI_PROVIDER_ERROR');
}

function geminiResponseText(response) {
  try {
    const value = response?.text;
    return asString(typeof value === 'function' ? value() : value);
  } catch {
    return '';
  }
}

function geminiFinishReason(response) {
  return asString(response?.candidates?.[0]?.finishReason).toUpperCase();
}

async function callGemini(messages) {
  if (!config.geminiApiKey) {
    logAiDiagnostic('provider_not_configured', { reason: 'missing_gemini_api_key' });
    throw new ApiError(503, 'AI reporting is not configured. Set GEMINI_API_KEY on the server.', 'AI_NOT_CONFIGURED');
  }

  const timeoutMs = Number.isFinite(config.aiTimeoutMs) && config.aiTimeoutMs > 0 ? config.aiTimeoutMs : 45000;
  const systemInstruction = messages.find((message) => message.role === 'system')?.content;
  const userContent = messages
    .filter((message) => message.role !== 'system')
    .map((message) => message.content)
    .join('\n\n');
  const startedAt = Date.now();
  const controller = new AbortController();
  let timer;
  const timeoutPromise = new Promise((resolve, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new ApiError(504, 'The Gemini API timed out. Please try again later.', 'AI_TIMEOUT'));
    }, timeoutMs);
  });

  try {
    const client = geminiClientOverride || new GoogleGenAI({ apiKey: config.geminiApiKey });
    const request = client.models.generateContent({
      model: config.aiModel,
      contents: userContent,
      config: {
        systemInstruction,
        temperature: 0.2,
        maxOutputTokens: 1600,
        responseMimeType: 'application/json',
        responseSchema: GEMINI_RESPONSE_SCHEMA,
        abortSignal: controller.signal,
        httpOptions: { timeout: timeoutMs }
      }
    });

    const response = await Promise.race([Promise.resolve(request), timeoutPromise]);

    if (response?.promptFeedback?.blockReason) {
      logAiDiagnostic('filtered_provider_response', {
        blockReason: asString(response.promptFeedback.blockReason),
        durationMs: Date.now() - startedAt
      });
      throw new ApiError(502, 'The AI response was blocked by a content filter. Please try again.', 'AI_CONTENT_FILTERED');
    }

    const finishReason = geminiFinishReason(response);
    if (GEMINI_BLOCKED_FINISH_REASONS.has(finishReason)) {
      logAiDiagnostic('filtered_provider_response', { finishReason, durationMs: Date.now() - startedAt });
      throw new ApiError(502, 'The AI response was blocked by a content filter. Please try again.', 'AI_CONTENT_FILTERED');
    }
    if (finishReason === 'MAX_TOKENS') {
      logAiDiagnostic('incomplete_provider_response', { finishReason, durationMs: Date.now() - startedAt });
      throw new ApiError(502, 'The AI response was cut off before it finished. Please try again.', 'AI_INCOMPLETE_RESPONSE');
    }

    const text = geminiResponseText(response);
    if (!text.trim()) {
      logAiDiagnostic('empty_provider_response', { finishReason, durationMs: Date.now() - startedAt });
      throw new ApiError(502, 'The AI returned an empty response.', 'AI_INVALID_RESPONSE');
    }
    return text;
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.code === 'AI_TIMEOUT') {
        logAiDiagnostic('provider_timeout', { timeoutMs, durationMs: Date.now() - startedAt });
      }
      throw error;
    }
    if (error?.name === 'AbortError' || error?.name === 'TimeoutError') {
      logAiDiagnostic('provider_timeout', { timeoutMs, durationMs: Date.now() - startedAt });
      throw new ApiError(504, 'The Gemini API timed out. Please try again later.', 'AI_TIMEOUT');
    }
    throw classifyGeminiError(error, startedAt);
  } finally {
    clearTimeout(timer);
  }
}

async function callProvider(messages) {
  if (config.aiProvider === 'mock') {
    logAiDiagnostic('provider_mock_mode');
    throw new ApiError(503, 'AI reporting is not available because the provider is in mock mode.', 'AI_UNAVAILABLE');
  }
  if (config.aiProvider === 'gemini') return callGemini(messages);
  if (config.aiProvider === 'openai') return callOpenAi(messages);
  logAiDiagnostic('provider_unsupported', { provider: config.aiProvider });
  throw new ApiError(503, 'The configured AI provider is not supported. Use gemini or openai.', 'AI_PROVIDER_UNSUPPORTED');
}

function extractJson(raw) {
  if (typeof raw !== 'string' || !raw.trim()) throw new ApiError(502, 'The AI returned an empty response.', 'AI_INVALID_RESPONSE');
  const trimmed = raw.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    throw new ApiError(502, 'The AI returned malformed JSON.', 'AI_INVALID_JSON');
  }
}

function numericTokens(text) {
  const matches = String(text || '').match(/\d[\d,]*(?:\.\d+)?/g) || [];
  return matches.map((token) => Number(token.replace(/,/g, ''))).filter((n) => Number.isFinite(n));
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function maskNumberUnlessCurrency(text, value) {
  const numberText = String(value);
  const pattern = new RegExp(`(?<![\\d.,])${numberText}(?![\\d.,])`, 'g');
  return text.replace(pattern, (match, offset, whole) => {
    const before = whole.slice(Math.max(0, offset - 16), offset);
    const after = whole.slice(offset + match.length, offset + match.length + 16);
    const currencyAdjacent = /(?:RWF|FRW|USD|EUR)/i.test(after) || /(?:RWF|FRW|USD|EUR)\s*$/i.test(before);
    return currencyAdjacent ? match : ' ';
  });
}

function maskReportingPeriodText(text, period, { maskYear = false } = {}) {
  let masked = String(text || '');
  if (period.monthLabel) {
    masked = masked.replace(new RegExp(escapeRegExp(period.monthLabel), 'gi'), ' ');
  }
  if (period.monthKey) {
    masked = masked.replace(new RegExp(escapeRegExp(period.monthKey), 'g'), ' ');
  }
  if (period.serial !== null && period.serial !== undefined) {
    masked = maskNumberUnlessCurrency(masked, period.serial);
  }
  if (maskYear && period.year !== null && period.year !== undefined) {
    masked = maskNumberUnlessCurrency(masked, period.year);
  }
  return masked;
}

function normalizeNumbersUsed(numbers, allowed, period) {
  return numbers.filter((value) => {
    if (period.serial !== null && period.serial !== undefined && value === period.serial) return false;
    if ((value === period.year || value === period.month) && !allowed.has(value)) return false;
    return true;
  });
}

export function validateAiOutput(raw, metrics) {
  const data = extractJson(raw);
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new ApiError(502, 'The AI response must be a JSON object.', 'AI_INVALID_RESPONSE');
  }
  if (typeof data.title !== 'string' || data.title.trim().length < 3 || data.title.length > 200) {
    throw new ApiError(502, 'The AI response has an invalid title.', 'AI_INVALID_TITLE');
  }
  if (typeof data.report !== 'string' || data.report.trim().length < 40 || data.report.length > 8000) {
    throw new ApiError(502, 'The AI response has an invalid report body.', 'AI_INVALID_REPORT');
  }
  if (!Array.isArray(data.numbers_used) || data.numbers_used.some((n) => typeof n !== 'number' || !Number.isFinite(n))) {
    throw new ApiError(502, 'The AI response must include a numeric numbers_used array.', 'AI_INVALID_NUMBERS');
  }

  const allowed = collectAllowedNumbers(metrics);
  const period = reportingPeriodInfo(metrics);
  const numbersUsed = normalizeNumbersUsed(data.numbers_used, allowed, period);
  const unsupported = numbersUsed.filter((n) => !allowed.has(n));
  if (unsupported.length > 0) {
    throw new ApiError(502, `The AI used numbers that were not supplied: ${unsupported.join(', ')}.`, 'AI_UNSUPPORTED_NUMBERS');
  }

  const titleClaims = numericTokens(maskReportingPeriodText(data.title, period, { maskYear: true }));
  const reportClaims = numericTokens(maskReportingPeriodText(data.report, period));
  const invented = [...titleClaims, ...reportClaims].filter((n) => !allowed.has(n));
  if (invented.length > 0) {
    throw new ApiError(502, `The AI report contains unsupported financial figures: ${[...new Set(invented)].join(', ')}.`, 'AI_UNSUPPORTED_CLAIMS');
  }
  return {
    title: data.title.trim(),
    report: data.report.trim(),
    numbersUsed
  };
}

export async function generateAiDraft({ metrics, language }) {
  const messages = [
    { role: 'system', content: 'You write factual savings group reports and output only valid JSON.' },
    { role: 'user', content: promptFor(metrics, language) }
  ];
  const raw = providerOverride ? await providerOverride(messages, metrics, language) : await callProvider(messages);
  const validated = validateAiOutput(raw, metrics);
  return { ...validated, provider: config.aiProvider, model: config.aiModel };
}
