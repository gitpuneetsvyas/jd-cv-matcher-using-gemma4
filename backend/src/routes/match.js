import { Router } from 'express';
import {
  runMatch,
  getLatestMatch,
  getMatchHistory,
} from '../services/matchingService.js';
import config from '../config.js';

const router = Router();

router.post('/:pairId', async (req, res) => {
  try {
    const { model_name } = req.body;
    if (!model_name) {
      return res.status(400).json({ error: 'model_name is required' });
    }
    const result = await runMatch(req.params.pairId, model_name);
    if (!result.success) {
      return res.status(502).json(result);
    }
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.get('/:pairId', async (req, res) => {
  try {
    const history = req.query.history === 'true';
    if (history) {
      const rows = await getMatchHistory(req.params.pairId);
      return res.json({ history: rows });
    }
    const latest = await getLatestMatch(req.params.pairId);
    if (!latest) {
      return res.status(404).json({ error: 'No match results found' });
    }
    res.json(latest);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/config/threshold', (_req, res) => {
  res.json({ threshold: config.matchThreshold });
});

export default router;
