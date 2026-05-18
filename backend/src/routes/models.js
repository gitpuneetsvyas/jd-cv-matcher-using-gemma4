import { Router } from 'express';
import {
  getAvailableModels,
  switchModel,
  verifyModelAvailable,
} from '../services/modelManager.js';

const router = Router();

router.get('/', async (_req, res) => {
  try {
    const models = await getAvailableModels();
    res.json(models);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/switch', async (req, res) => {
  try {
    const { model_name } = req.body;
    if (!model_name) {
      return res.status(400).json({ error: 'model_name is required' });
    }
    await verifyModelAvailable(model_name);
    const result = switchModel(model_name);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

export default router;
