import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '../data/forum.db');

// Ensure data directory exists
const dataDir = path.dirname(DB_PATH);
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

let db;

export function getDb() {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
  }
  return db;
}

export function initDb() {
  const db = getDb();

  // OAuth tokens
  db.exec(`
    CREATE TABLE IF NOT EXISTS oauth_tokens (
      id INTEGER PRIMARY KEY,
      access_token TEXT NOT NULL,
      refresh_token TEXT,
      expiry_date INTEGER,
      email TEXT,
      name TEXT,
      picture TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Drive documents index
  db.exec(`
    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      mime_type TEXT,
      web_view_link TEXT,
      modified_time TEXT,
      size INTEGER,
      owners TEXT,
      parents TEXT,
      description TEXT,
      keywords TEXT,
      indexed_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_documents_name ON documents(name);
    CREATE INDEX IF NOT EXISTS idx_documents_modified ON documents(modified_time);
  `);

  // ITEM definitions (synced from FORUM OS)
  db.exec(`
    CREATE TABLE IF NOT EXISTS items (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      layer TEXT,
      parent_id TEXT,
      keywords TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // ITEM <-> Document mapping
  db.exec(`
    CREATE TABLE IF NOT EXISTS item_documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id TEXT NOT NULL,
      document_id TEXT NOT NULL,
      score REAL DEFAULT 0,
      status TEXT DEFAULT 'suggested',
      linked_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(item_id, document_id)
    );

    CREATE INDEX IF NOT EXISTS idx_item_documents_item ON item_documents(item_id);
    CREATE INDEX IF NOT EXISTS idx_item_documents_status ON item_documents(status);
  `);

  // AX Agent execution logs
  db.exec(`
    CREATE TABLE IF NOT EXISTS agent_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      agent_id TEXT NOT NULL,
      agent_name TEXT NOT NULL,
      task_type TEXT NOT NULL,
      input TEXT,
      output TEXT,
      status TEXT DEFAULT 'pending',
      requires_approval INTEGER DEFAULT 0,
      approved_by TEXT,
      approved_at DATETIME,
      error_message TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      completed_at DATETIME
    );

    CREATE INDEX IF NOT EXISTS idx_agent_logs_status ON agent_logs(status);
    CREATE INDEX IF NOT EXISTS idx_agent_logs_agent ON agent_logs(agent_id);
    CREATE INDEX IF NOT EXISTS idx_agent_logs_created ON agent_logs(created_at);
  `);

  // Morning Brief cache
  db.exec(`
    CREATE TABLE IF NOT EXISTS brief_cache (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL UNIQUE,
      content TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Drive sync state
  db.exec(`
    CREATE TABLE IF NOT EXISTS sync_state (
      key TEXT PRIMARY KEY,
      value TEXT,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  console.log('[DB] Schema initialized at', DB_PATH);
  return db;
}

// Token helpers
export const tokenStore = {
  save(tokenData) {
    const db = getDb();
    const existing = db.prepare('SELECT id FROM oauth_tokens WHERE id = 1').get();
    if (existing) {
      db.prepare(`
        UPDATE oauth_tokens SET
          access_token = ?, refresh_token = ?, expiry_date = ?,
          email = ?, name = ?, picture = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = 1
      `).run(
        tokenData.access_token, tokenData.refresh_token, tokenData.expiry_date,
        tokenData.email, tokenData.name, tokenData.picture
      );
    } else {
      db.prepare(`
        INSERT INTO oauth_tokens (id, access_token, refresh_token, expiry_date, email, name, picture)
        VALUES (1, ?, ?, ?, ?, ?, ?)
      `).run(
        tokenData.access_token, tokenData.refresh_token, tokenData.expiry_date,
        tokenData.email, tokenData.name, tokenData.picture
      );
    }
  },

  get() {
    return getDb().prepare('SELECT * FROM oauth_tokens WHERE id = 1').get() || null;
  },

  clear() {
    getDb().prepare('DELETE FROM oauth_tokens WHERE id = 1').run();
  }
};
