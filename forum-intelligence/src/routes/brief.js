import { Router } from 'express';
import { requireAuth } from '../middleware/authMiddleware.js';
import { getAuthClient } from './auth.js';
import { getMorningBrief } from '../services/briefService.js';

const router = Router();

// GET /api/brief — get today's Morning Brief (cached or fresh)
router.get('/', requireAuth, async (req, res) => {
  const { refresh } = req.query;

  try {
    const authClient = getAuthClient();
    const brief = await getMorningBrief(authClient, refresh === 'true');
    res.json(brief);
  } catch (err) {
    console.error('[Brief] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

export default router;
