import { Router } from 'express';
import config from '../config.js';
import { healthCheck } from '../services/ollamaClient.js';
import { getServerDefaultModel, getAvailableModels } from '../services/modelManager.js';

const router = Router();

router.get('/', async (_req, res) => {
  const ollama = await healthCheck();
  const models = await getAvailableModels();
  res.json({
    status: 'ok',
    ollama_online: ollama.online,
    ollama_models_count: ollama.models.length,
    available_gemma_models: models.map((m) => m.name),
    default_model: getServerDefaultModel(),
    match_threshold: config.matchThreshold,
    interview_duration_minutes: config.interviewDurationMinutes,
  });
});

export default router;
