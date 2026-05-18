import config from '../config.js';
import { healthCheck } from './ollamaClient.js';

const CATALOG = [
  {
    name: 'gemma4:26b',
    display_name: 'Gemma 4 26B',
    size: 'large',
    performance_score: 8.5,
    context_length: 8192,
  },
  {
    name: 'gemma4:31b',
    display_name: 'Gemma 4 31B',
    size: 'large',
    performance_score: 9.0,
    context_length: 8192,
  },
  {
    name: 'gemma4:e4b',
    display_name: 'Gemma 4 E4B',
    size: 'medium',
    performance_score: 7.8,
    context_length: 8192,
  },
  {
    name: 'gemma4:e2b',
    display_name: 'Gemma 4 E2B',
    size: 'small',
    performance_score: 7.2,
    context_length: 8192,
  },
  {
    name: 'gemma4:latest',
    display_name: 'Gemma 4 Latest',
    size: 'medium',
    performance_score: 7.8,
    context_length: 8192,
  },
  {
    name: 'gemma2:2b',
    display_name: 'Gemma 2 2B',
    size: 'small',
    performance_score: 6.5,
    context_length: 4096,
  },
];

let serverDefaultModel = config.ollamaModel;

function modelMatchesCatalog(ollamaName, catalogName) {
  const base = catalogName.split(':')[0];
  return ollamaName === catalogName || ollamaName.startsWith(`${base}:`);
}

export async function getAvailableModels() {
  const { online, models: ollamaModels } = await healthCheck();
  if (!online) return [];

  return CATALOG.filter((entry) =>
    ollamaModels.some((om) => modelMatchesCatalog(om, entry.name))
  ).map((entry) => ({
    ...entry,
    available: true,
  }));
}

export async function verifyModelAvailable(modelName) {
  const available = await getAvailableModels();
  const found = available.find((m) => m.name === modelName);
  if (!found) {
    const names = available.map((m) => m.name).join(', ') || 'none';
    throw new Error(
      `Model "${modelName}" is not installed. Available: ${names}. Run: ollama pull ${modelName}`
    );
  }
  return found;
}

export function switchModel(modelName) {
  serverDefaultModel = modelName;
  return { success: true, model_name: modelName };
}

export function getServerDefaultModel() {
  return serverDefaultModel;
}
