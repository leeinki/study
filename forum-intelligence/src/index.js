import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { initDb } from './database.js';

// Routes
import authRouter from './routes/auth.js';
import driveRouter from './routes/drive.js';
import itemsRouter from './routes/items.js';
import agentsRouter from './routes/agents.js';
import briefRouter from './routes/brief.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;

// Initialize database
initDb();

const app = express();

app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Static files
app.use(express.static(path.join(__dirname, '../public')));

// Auth routes
app.use('/auth', authRouter);

// API routes (all require auth except /api/agents which lists agent info)
app.use('/api/drive', driveRouter);
app.use('/api/items', itemsRouter);
app.use('/api/agents', agentsRouter);
app.use('/api/brief', briefRouter);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', version: '1.0.0', timestamp: new Date().toISOString() });
});

// Fallback to index.html for SPA
app.use((req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('[Server] Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error', message: err.message });
});

app.listen(PORT, () => {
  console.log(`\n🚀 FORUM Intelligence Server`);
  console.log(`   http://localhost:${PORT}`);
  console.log(`   Login: http://localhost:${PORT}/auth/google\n`);
});
