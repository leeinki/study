import { Router } from 'express';
import { requireAuth } from '../middleware/authMiddleware.js';
import { getAuthClient } from './auth.js';
import { autoMapItem, getItemDocuments, linkDocument, upsertItem } from '../services/mappingService.js';
import { getDb } from '../database.js';

const router = Router();

// GET /api/items — list all items
router.get('/', requireAuth, (req, res) => {
  const db = getDb();
  const items = db.prepare('SELECT * FROM items ORDER BY layer, name').all();
  res.json({ items, count: items.length });
});

// POST /api/items — upsert ITEM (sync from FORUM OS)
router.post('/', requireAuth, (req, res) => {
  const { id, name, description, layer, parentId } = req.body;
  if (!id || !name) return res.status(400).json({ error: 'id and name are required' });

  upsertItem({ id, name, description, layer, parentId });
  res.json({ success: true, item: { id, name } });
});

// POST /api/items/bulk — bulk upsert ITEMs
router.post('/bulk', requireAuth, (req, res) => {
  const { items } = req.body;
  if (!Array.isArray(items)) return res.status(400).json({ error: 'items must be an array' });

  for (const item of items) {
    if (item.id && item.name) upsertItem(item);
  }
  res.json({ success: true, count: items.length });
});

// GET /api/items/:id/documents — get linked + suggested documents
router.get('/:id/documents', requireAuth, (req, res) => {
  const { id } = req.params;
  const docs = getItemDocuments(id);
  res.json(docs);
});

// POST /api/items/:id/documents/automap — trigger auto-mapping
router.post('/:id/documents/automap', requireAuth, async (req, res) => {
  const { id } = req.params;
  const db = getDb();

  const item = db.prepare('SELECT * FROM items WHERE id = ?').get(id);
  if (!item) return res.status(404).json({ error: 'Item not found' });

  try {
    const authClient = getAuthClient();
    const result = await autoMapItem(authClient, item);
    res.json(result);
  } catch (err) {
    console.error('[Items] Auto-map error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/items/:id/documents — manually link a document
router.post('/:id/documents', requireAuth, (req, res) => {
  const { id } = req.params;
  const { documentId } = req.body;
  if (!documentId) return res.status(400).json({ error: 'documentId is required' });

  try {
    linkDocument(id, documentId);
    res.json({ success: true, itemId: id, documentId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
