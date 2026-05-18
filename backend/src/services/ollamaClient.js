import config from '../config.js';

const MODEL_TOKEN_CONFIG = {
  'gemma4:26b': { chat: 1536, match: 2048, interview: 1536 },
  'gemma4:31b': { chat: 1536, match: 2048, interview: 1536 },
  'gemma4:latest': { chat: 1536, match: 2048, interview: 1536 },
  'gemma4:e4b': { chat: 1024, match: 1536, interview: 1024 },
  'gemma4:e2b': { chat: 768, match: 1024, interview: 768 },
  'gemma2:2b': { chat: 768, match: 1024, interview: 768 },
};

function getAdaptiveTokens(model, operationType) {
  const cfg = MODEL_TOKEN_CONFIG[model];
  if (cfg) return cfg[operationType] || cfg.chat;
  const name = model.toLowerCase();
  if (['26b', '30b', '31b', '70b', 'latest'].some((s) => name.includes(s))) return 1536;
  if (['13b', '14b', '15b'].some((s) => name.includes(s))) return 1024;
  return 768;
}

function getOperationTimeout(operationType, prompt, model) {
  let base =
    operationType === 'match'
      ? config.modelTimeout
      : operationType === 'interview'
        ? config.chatTimeout
        : config.chatTimeout;

  const name = model.toLowerCase();
  let mult = 1.5;
  if (['26b', '30b', '31b', '70b', 'latest'].some((s) => name.includes(s))) mult = 3;
  else if (['13b', '14b', '15b'].some((s) => name.includes(s))) mult = 2;

  if (prompt.length > 2000) mult *= 1.3;
  else if (prompt.length > 1000) mult *= 1.15;

  return Math.min(Math.max(Math.round(base * mult), 60), 300);
}

function buildPrompt(userPrompt, systemPrompt) {
  const system =
    systemPrompt ||
    'You are a helpful AI assistant for job matching and technical interviews.';
  return `${system}\n\nHuman: ${userPrompt}\n\nAssistant:`;
}

export function buildModelVerification(requested, actual) {
  const verified =
    actual === requested ||
    actual.startsWith(requested.split(':')[0]) ||
    requested.startsWith(actual.split(':')[0]);
  return {
    verified,
    requested_model: requested,
    actual_model: actual,
    status: verified ? 'verified' : 'mismatch',
    message: verified
      ? `Model VERIFIED: ${actual}`
      : `Model mismatch: requested ${requested}, got ${actual}`,
  };
}

export async function generate({
  prompt,
  systemPrompt,
  model,
  operationType = 'chat',
  jsonMode = false,
}) {
  const start = Date.now();
  const timeoutSec = getOperationTimeout(operationType, prompt, model);
  const maxTokens = getAdaptiveTokens(model, operationType);

  // JSON tasks: direct prompt (no Human/Assistant wrapper) + Ollama format:json
  const fullPrompt = jsonMode
    ? `${systemPrompt || ''}\n\n${prompt}`.trim()
    : buildPrompt(prompt, systemPrompt);

  const payload = {
    model,
    prompt: fullPrompt,
    stream: false,
    ...(jsonMode ? { format: 'json' } : {}),
    options: {
      temperature: jsonMode ? 0 : config.temperature,
      top_p: 0.9,
      num_predict: maxTokens,
      stop: jsonMode ? [] : ['Human:', 'User:', '##END##'],
    },
  };

  try {
    const res = await fetch(`${config.ollamaBaseUrl}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutSec * 1000),
    });

    if (!res.ok) {
      throw new Error(`Ollama API error: ${res.status}`);
    }

    const data = await res.json();
    const actualModel = data.model || model;
    const responseText = data.response || '';

    return {
      success: true,
      response: responseText,
      execution_time: (Date.now() - start) / 1000,
      model: actualModel,
      model_verification: buildModelVerification(model, actualModel),
    };
  } catch (err) {
    const isTimeout = err.name === 'TimeoutError' || err.name === 'AbortError';
    return {
      success: false,
      response: isTimeout
        ? `Request timed out after ${timeoutSec}s. Try a smaller model or simpler prompt.`
        : `Cannot reach Ollama: ${err.message}`,
      execution_time: (Date.now() - start) / 1000,
      model,
      error_type: isTimeout ? 'timeout' : 'connection_error',
      model_verification: buildModelVerification(model, model),
    };
  }
}

export async function healthCheck() {
  try {
    const res = await fetch(`${config.ollamaBaseUrl}/api/tags`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return { online: false, models: [] };
    const data = await res.json();
    const models = (data.models || []).map((m) => m.name);
    return { online: true, models };
  } catch {
    return { online: false, models: [] };
  }
}
