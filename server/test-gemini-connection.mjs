import { GoogleGenAI, Type } from '@google/genai';
import { config } from './src/config/env.js';

function redact(text) {
  let value = String(text || '');
  if (config.geminiApiKey) value = value.split(config.geminiApiKey).join('[redacted]');
  return value.replace(/\bAIza[0-9A-Za-z_-]{10,}\b/g, '[redacted]').slice(0, 500);
}

async function testGemini() {
  console.log('Provider:', config.aiProvider);
  console.log('Model:', config.aiModel);
  console.log('GEMINI_API_KEY configured:', Boolean(config.geminiApiKey));

  if (!config.geminiApiKey) {
    console.error('GEMINI_API_KEY is missing. Add it to server/.env before running this test.');
    process.exitCode = 1;
    return;
  }

  const ai = new GoogleGenAI({ apiKey: config.geminiApiKey });

  try {
    const response = await ai.models.generateContent({
      model: config.aiModel,
      contents: 'Return exactly this JSON: {"success":true}',
      config: {
        temperature: 0,
        maxOutputTokens: 40,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: { success: { type: Type.BOOLEAN } },
          required: ['success']
        },
        httpOptions: { timeout: config.aiTimeoutMs }
      }
    });

    const status = response?.sdkHttpResponse?.status;
    if (status) console.log('HTTP status:', status);
    console.log('Gemini connection successful.');
    console.log('Response:', redact(response.text || '(empty)'));
  } catch (error) {
    console.error('Gemini connection failed:', redact(error?.message));
    console.error('Error status:', redact(error?.status || error?.error?.status || 'UNKNOWN'));
    console.error('Error code:', redact(error?.code || error?.error?.code || 'UNKNOWN'));
    process.exitCode = 1;
  }
}

await testGemini();
