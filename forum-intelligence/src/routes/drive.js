import { Router } from 'express';
import { requireAuth } from '../middleware/authMiddleware.js';
import { getAuthClient } from './auth.js';
import { searchDrive, syncDrive, getIndexedDocuments, getSyncState } from '../services/driveService.js';

const router = Router();

// GET /api/drive/search?q=건축
router.get('/search', requireAuth, async (req, res) => {
  const { q, limit = 20 } = req.query;
  if (!q) return res.status(400).json({ error: 'Query parameter "q" is required' });

  try {
    const authClient = getAuthClient();
    const files = await searchDrive(authClient, q, parseInt(limit));
    res.json({ query: q, results: files, count: files.length });
  } catch (err) {
    console.error('[Drive] Search failed:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/drive/sync — full index with SSE progress
router.post('/sync', requireAuth, async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  const send = (data) => res.write(`data: ${JSON.stringify(data)}\n\n`);

  try {
    send({ status: 'started', message: 'Drive 색인 시작...' });

    const authClient = getAuthClient();
    const result = await syncDrive(authClient, (progress) => {
      send({ status: 'progress', ...progress });
    });

    send({ status: 'complete', ...result, message: `색인 완료: ${result.totalIndexed}개 문서` });
  } catch (err) {
    console.error('[Drive] Sync failed:', err.message);
    send({ status: 'error', error: err.message });
  } finally {
    res.end();
  }
});

// GET /api/drive/documents — list indexed documents
router.get('/documents', requireAuth, (req, res) => {
  const { search, mimeType, limit = 50 } = req.query;
  const docs = getIndexedDocuments({ search, mimeType, limit: parseInt(limit) });
  res.json({ documents: docs, count: docs.length });
});

// GET /api/drive/status — sync state
router.get('/status', requireAuth, (req, res) => {
  const state = getSyncState();
  res.json(state);
});

export default router;
