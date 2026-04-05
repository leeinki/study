import Anthropic from '@anthropic-ai/sdk';
import { google } from 'googleapis';
import { getDb } from '../database.js';

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const BRIEF_CACHE_HOURS = 6;

export async function getMorningBrief(authClient, forceRefresh = false) {
  const db = getDb();
  const today = new Date().toISOString().split('T')[0];

  // Return cached brief if fresh enough
  if (!forceRefresh) {
    const cached = db.prepare('SELECT * FROM brief_cache WHERE date = ?').get(today);
    if (cached) {
      const ageHours = (Date.now() - new Date(cached.created_at).getTime()) / 3600000;
      if (ageHours < BRIEF_CACHE_HOURS) {
        return { content: cached.content, cached: true, date: today };
      }
    }
  }

  // Gather context from Gmail + Calendar
  const context = await gatherContext(authClient);

  // Generate brief with Claude
  const content = await generateBrief(context);

  // Cache result
  db.prepare('INSERT OR REPLACE INTO brief_cache (date, content) VALUES (?, ?)').run(today, content);

  return { content, cached: false, date: today };
}

async function gatherContext(authClient) {
  const context = { emails: [], events: [], agentPending: 0, driveStats: {} };

  // Gmail: recent important emails
  try {
    const gmail = google.gmail({ version: 'v1', auth: authClient });
    const messages = await gmail.users.messages.list({
      userId: 'me',
      q: 'is:unread newer_than:1d',
      maxResults: 10
    });

    if (messages.data.messages?.length) {
      const details = await Promise.all(
        messages.data.messages.slice(0, 5).map(m =>
          gmail.users.messages.get({
            userId: 'me',
            id: m.id,
            format: 'metadata',
            metadataHeaders: ['Subject', 'From', 'Date']
          })
        )
      );

      context.emails = details.map(d => {
        const headers = d.data.payload?.headers || [];
        const get = (name) => headers.find(h => h.name === name)?.value || '';
        return { subject: get('Subject'), from: get('From'), date: get('Date') };
      });
    }
  } catch (err) {
    console.warn('[Brief] Gmail fetch failed:', err.message);
  }

  // Calendar: today's events
  try {
    const calendar = google.calendar({ version: 'v3', auth: authClient });
    const now = new Date();
    const endOfDay = new Date(now);
    endOfDay.setHours(23, 59, 59, 999);

    const events = await calendar.events.list({
      calendarId: 'primary',
      timeMin: now.toISOString(),
      timeMax: endOfDay.toISOString(),
      singleEvents: true,
      orderBy: 'startTime',
      maxResults: 10
    });

    context.events = (events.data.items || []).map(e => ({
      title: e.summary || '(제목 없음)',
      start: e.start?.dateTime || e.start?.date,
      end: e.end?.dateTime || e.end?.date,
      attendees: e.attendees?.length || 0
    }));
  } catch (err) {
    console.warn('[Brief] Calendar fetch failed:', err.message);
  }

  // Agent pending approvals
  try {
    const db = getDb();
    const pending = db.prepare("SELECT COUNT(*) as count FROM agent_logs WHERE status = 'pending_approval'").get();
    context.agentPending = pending?.count || 0;

    const totalDocs = db.prepare('SELECT COUNT(*) as count FROM documents').get();
    context.driveStats.totalDocuments = totalDocs?.count || 0;
  } catch (err) {
    console.warn('[Brief] DB stats failed:', err.message);
  }

  return context;
}

async function generateBrief(context) {
  const now = new Date();
  const dateStr = now.toLocaleDateString('ko-KR', {
    year: 'numeric', month: 'long', day: 'numeric', weekday: 'long'
  });

  const emailSummary = context.emails.length
    ? context.emails.map(e => `- ${e.subject} (from: ${e.from})`).join('\n')
    : '읽지 않은 중요 이메일 없음';

  const calendarSummary = context.events.length
    ? context.events.map(e => `- ${e.title} @ ${e.start}`).join('\n')
    : '오늘 예정된 일정 없음';

  const prompt = `오늘(${dateStr})의 FORUM D&P Morning Brief를 작성하세요.

## 수집된 데이터

### 읽지 않은 이메일 (상위 5개):
${emailSummary}

### 오늘 캘린더 일정:
${calendarSummary}

### 시스템 현황:
- AX 에이전트 승인 대기: ${context.agentPending}건
- Drive 색인 문서: ${context.driveStats.totalDocuments || 0}개

## 작성 형식
다음 섹션을 포함한 Morning Brief를 작성하세요:

1. **📅 오늘의 핵심 3가지** — G1이 반드시 확인해야 할 최우선 사항
2. **📬 이메일 액션 필요** — 즉시 응답이 필요한 이메일
3. **🗓️ 오늘 일정** — 준비가 필요한 미팅/일정
4. **🤖 AX 에이전트 대기** — 승인 대기 중인 에이전트 작업
5. **💡 오늘의 포커스** — G1이 집중해야 할 한 가지 전략적 방향

간결하고 실행 가능한 내용으로 작성하세요. 총 500자 이내.`;

  const message = await anthropic.messages.create({
    model: 'claude-sonnet-4-20250514',
    max_tokens: 1024,
    system: 'FORUM D&P의 AX-0 Director로서 G1(경영진)을 위한 Morning Brief를 작성합니다. 핵심만 담은 간결하고 실행 가능한 브리핑을 제공하세요.',
    messages: [{ role: 'user', content: prompt }]
  });

  return message.content[0].text;
}
