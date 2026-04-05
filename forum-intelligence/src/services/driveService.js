import { google } from 'googleapis';
import { getDb } from '../database.js';

const INDEXABLE_MIME_TYPES = [
  'application/vnd.google-apps.document',
  'application/vnd.google-apps.spreadsheet',
  'application/vnd.google-apps.presentation',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/msword',
  'text/plain'
];

export async function searchDrive(authClient, query, maxResults = 20) {
  const drive = google.drive({ version: 'v3', auth: authClient });

  const mimeFilter = INDEXABLE_MIME_TYPES.map(m => `mimeType='${m}'`).join(' or ');
  const q = `(${mimeFilter}) and fullText contains '${query.replace(/'/g, "\\'")}' and trashed=false`;

  try {
    const response = await drive.files.list({
      q,
      fields: 'files(id,name,mimeType,webViewLink,modifiedTime,size,owners,parents,description)',
      pageSize: maxResults,
      orderBy: 'modifiedTime desc'
    });
    return response.data.files || [];
  } catch (err) {
    console.error('[Drive] Search error:', err.message);
    throw err;
  }
}

export async function syncDrive(authClient, onProgress) {
  const drive = google.drive({ version: 'v3', auth: authClient });
  const db = getDb();

  const mimeFilter = INDEXABLE_MIME_TYPES.map(m => `mimeType='${m}'`).join(' or ');
  const q = `(${mimeFilter}) and trashed=false`;

  let pageToken = null;
  let totalIndexed = 0;
  let totalFiles = 0;

  const insertDoc = db.prepare(`
    INSERT OR REPLACE INTO documents
      (id, name, mime_type, web_view_link, modified_time, size, owners, parents, description, indexed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
  `);

  const insertMany = db.transaction((files) => {
    for (const file of files) {
      insertDoc.run(
        file.id,
        file.name,
        file.mimeType,
        file.webViewLink || null,
        file.modifiedTime || null,
        file.size ? parseInt(file.size) : null,
        file.owners ? JSON.stringify(file.owners.map(o => o.emailAddress)) : null,
        file.parents ? JSON.stringify(file.parents) : null,
        file.description || null
      );
    }
  });

  do {
    const response = await drive.files.list({
      q,
      fields: 'nextPageToken,files(id,name,mimeType,webViewLink,modifiedTime,size,owners,parents,description)',
      pageSize: 100,
      pageToken: pageToken || undefined
    });

    const files = response.data.files || [];
    insertMany(files);

    totalFiles += files.length;
    totalIndexed += files.length;
    pageToken = response.data.nextPageToken || null;

    if (onProgress) {
      onProgress({ indexed: totalIndexed, hasMore: !!pageToken });
    }

    // Small delay to avoid rate limiting
    if (pageToken) await new Promise(r => setTimeout(r, 200));

  } while (pageToken);

  // Update sync state
  db.prepare("INSERT OR REPLACE INTO sync_state (key, value, updated_at) VALUES ('last_sync', ?, CURRENT_TIMESTAMP)")
    .run(new Date().toISOString());

  console.log(`[Drive] Sync complete: ${totalIndexed} files indexed`);
  return { totalIndexed };
}

export function getIndexedDocuments(filters = {}) {
  const db = getDb();
  let query = 'SELECT * FROM documents';
  const conditions = [];
  const params = [];

  if (filters.search) {
    conditions.push("(name LIKE ? OR description LIKE ?)");
    params.push(`%${filters.search}%`, `%${filters.search}%`);
  }
  if (filters.mimeType) {
    conditions.push("mime_type = ?");
    params.push(filters.mimeType);
  }

  if (conditions.length) query += ' WHERE ' + conditions.join(' AND ');
  query += ' ORDER BY modified_time DESC';

  if (filters.limit) {
    query += ` LIMIT ${parseInt(filters.limit)}`;
  }

  return db.prepare(query).all(...params);
}

export function getSyncState() {
  const db = getDb();
  const lastSync = db.prepare("SELECT value FROM sync_state WHERE key = 'last_sync'").get();
  const count = db.prepare("SELECT COUNT(*) as count FROM documents").get();
  return {
    lastSync: lastSync?.value || null,
    totalDocuments: count?.count || 0
  };
}
