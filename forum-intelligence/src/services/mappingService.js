import Anthropic from '@anthropic-ai/sdk';
import { getDb } from '../database.js';
import { searchDrive } from './driveService.js';

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// MIME type priority scores
const MIME_SCORES = {
  'application/vnd.google-apps.document': 1.0,
  'application/vnd.google-apps.presentation': 0.9,
  'application/pdf': 0.8,
  'application/vnd.google-apps.spreadsheet': 0.7,
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 0.8,
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 0.9
};

/**
 * Step 1 — Extract search keywords from ITEM using Claude
 */
async function extractKeywords(item) {
  // Check for cached keywords
  const db = getDb();
  const cached = db.prepare('SELECT keywords FROM items WHERE id = ?').get(item.id);
  if (cached?.keywords) {
    try {
      return JSON.parse(cached.keywords);
    } catch { /* fall through */ }
  }

  const prompt = `다음 ITEM의 이름과 설명을 분석하여 Google Drive 문서 검색에 최적화된 한국어/영어 키워드 5~10개를 추출하세요.

ITEM 이름: ${item.name}
ITEM 설명: ${item.description || '없음'}
계층: ${item.layer || '없음'}

응답 형식 (JSON 배열만):
["키워드1", "키워드2", "키워드3", ...]

검색에 실제로 도움이 되는 구체적인 업무/프로젝트 관련 키워드를 추출하세요.`;

  const message = await anthropic.messages.create({
    model: 'claude-sonnet-4-20250514',
    max_tokens: 256,
    messages: [{ role: 'user', content: prompt }]
  });

  const text = message.content[0].text.trim();
  let keywords;
  try {
    const match = text.match(/\[[\s\S]*\]/);
    keywords = match ? JSON.parse(match[0]) : [item.name];
  } catch {
    keywords = [item.name];
  }

  // Cache keywords
  db.prepare('UPDATE items SET keywords = ? WHERE id = ?')
    .run(JSON.stringify(keywords), item.id);

  return keywords;
}

/**
 * Step 2+3 — Search Drive and score results
 */
async function searchAndScore(authClient, keywords, item) {
  const query = keywords.slice(0, 5).join(' OR ');
  const files = await searchDrive(authClient, query, 30);

  if (!files.length) return [];

  const now = Date.now();
  const scored = files.map(file => {
    // Keyword match score (0~1)
    const lowerName = (file.name || '').toLowerCase();
    const lowerDesc = (file.description || '').toLowerCase();
    const keywordHits = keywords.filter(kw =>
      lowerName.includes(kw.toLowerCase()) || lowerDesc.includes(kw.toLowerCase())
    ).length;
    const keywordScore = Math.min(keywordHits / Math.max(keywords.length, 1), 1.0);

    // Recency score (0~1) — files modified within 1 year score highest
    let recencyScore = 0;
    if (file.modifiedTime) {
      const ageMs = now - new Date(file.modifiedTime).getTime();
      const ageDays = ageMs / (1000 * 60 * 60 * 24);
      recencyScore = Math.max(0, 1 - ageDays / 365);
    }

    // MIME type score (0~1)
    const mimeScore = MIME_SCORES[file.mimeType] || 0.5;

    // Weighted sum: keyword(0.7) + recency(0.2) + mime(0.1)
    const totalScore = keywordScore * 0.7 + recencyScore * 0.2 + mimeScore * 0.1;

    return { ...file, score: Math.round(totalScore * 100) / 100 };
  });

  return scored.sort((a, b) => b.score - a.score).slice(0, 10);
}

/**
 * Full ITEM auto-mapping pipeline
 */
export async function autoMapItem(authClient, item) {
  const db = getDb();

  // Step 1: Extract keywords
  const keywords = await extractKeywords(item);
  console.log(`[Mapping] Item "${item.name}" → keywords: ${keywords.join(', ')}`);

  // Step 2+3: Search and score
  const scored = await searchAndScore(authClient, keywords, item);

  // Step 4: Save top 5 as 'suggested'
  const topFive = scored.slice(0, 5);

  const upsert = db.prepare(`
    INSERT OR REPLACE INTO item_documents (item_id, document_id, score, status, linked_at)
    VALUES (?, ?, ?, 'suggested', CURRENT_TIMESTAMP)
  `);

  const upsertMany = db.transaction((docs) => {
    for (const doc of docs) {
      // Also upsert document into documents table if not present
      db.prepare(`
        INSERT OR IGNORE INTO documents (id, name, mime_type, web_view_link, modified_time)
        VALUES (?, ?, ?, ?, ?)
      `).run(doc.id, doc.name, doc.mimeType, doc.webViewLink, doc.modifiedTime);

      upsert.run(item.id, doc.id, doc.score);
    }
  });

  upsertMany(topFive);

  return {
    itemId: item.id,
    keywords,
    suggested: topFive.map(f => ({
      id: f.id,
      name: f.name,
      mimeType: f.mimeType,
      webViewLink: f.webViewLink,
      modifiedTime: f.modifiedTime,
      score: f.score
    }))
  };
}

/**
 * Get documents for an ITEM (linked + suggested)
 */
export function getItemDocuments(itemId) {
  const db = getDb();
  const rows = db.prepare(`
    SELECT d.*, id.score, id.status, id.linked_at
    FROM item_documents id
    JOIN documents d ON d.id = id.document_id
    WHERE id.item_id = ?
    ORDER BY id.status DESC, id.score DESC
  `).all(itemId);

  return {
    linked: rows.filter(r => r.status === 'linked'),
    suggested: rows.filter(r => r.status === 'suggested')
  };
}

/**
 * Confirm a suggested mapping as 'linked'
 */
export function linkDocument(itemId, documentId) {
  const db = getDb();
  const result = db.prepare(`
    UPDATE item_documents SET status = 'linked', linked_at = CURRENT_TIMESTAMP
    WHERE item_id = ? AND document_id = ?
  `).run(itemId, documentId);

  if (result.changes === 0) {
    // Insert as linked if not exists
    db.prepare(`
      INSERT INTO item_documents (item_id, document_id, score, status)
      VALUES (?, ?, 1.0, 'linked')
    `).run(itemId, documentId);
  }
}

/**
 * Sync/upsert ITEM from FORUM OS payload
 */
export function upsertItem(item) {
  const db = getDb();
  db.prepare(`
    INSERT OR REPLACE INTO items (id, name, description, layer, parent_id, updated_at)
    VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
  `).run(item.id, item.name, item.description || null, item.layer || null, item.parentId || null);
}
