import { Router } from 'express';
import { requireAuth } from '../middleware/authMiddleware.js';
import { runAgent, getPendingApprovals, approveLog, getAgentLogs, AGENTS } from '../services/agentService.js';
import { getDb } from '../database.js';

const router = Router();

// GET /api/agents — list all agents with their capabilities
router.get('/', (req, res) => {
  const agents = Object.values(AGENTS).map(a => ({
    id: a.id,
    name: a.name,
    department: a.department,
    tasks: a.tasks
  }));
  res.json({ agents });
});

// POST /api/agents/run — execute an AX agent task
router.post('/run', requireAuth, async (req, res) => {
  const { agentId, taskType, input = {} } = req.body;

  if (!agentId || !taskType) {
    return res.status(400).json({ error: 'agentId and taskType are required' });
  }

  try {
    const result = await runAgent(agentId, taskType, input);
    res.json(result);
  } catch (err) {
    console.error('[Agents] Run error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/agents/pending — G1 approval queue
router.get('/pending', requireAuth, (req, res) => {
  const pending = getPendingApprovals();
  res.json({ pending, count: pending.length });
});

// POST /api/agents/log/:id/approve — G1 approve action
router.post('/log/:id/approve', requireAuth, (req, res) => {
  const { id } = req.params;
  const { approvedBy = 'G1' } = req.body;

  try {
    const result = approveLog(parseInt(id), approvedBy);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// GET /api/agents/logs — execution history
router.get('/logs', requireAuth, (req, res) => {
  const { agentId, status, limit = 50 } = req.query;
  const logs = getAgentLogs({ agentId, status, limit: parseInt(limit) });
  res.json({ logs, count: logs.length });
});

// GET /api/agents/logs/:id — single log detail
router.get('/logs/:id', requireAuth, (req, res) => {
  const db = getDb();
  const log = db.prepare('SELECT * FROM agent_logs WHERE id = ?').get(parseInt(req.params.id));
  if (!log) return res.status(404).json({ error: 'Log not found' });

  try { log.input = JSON.parse(log.input); } catch { /* keep as string */ }
  res.json(log);
});

export default router;
