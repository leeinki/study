import Anthropic from '@anthropic-ai/sdk';
import { getDb } from '../database.js';

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// Agent registry
export const AGENTS = {
  'AX-0': {
    id: 'AX-0',
    name: 'AX-0 Director',
    department: 'P0 경영진',
    tasks: ['morning_brief', 'priority_analysis', 'approve_actions'],
    systemPrompt: `당신은 FORUM D&P의 AX-0 Director 에이전트입니다.
경영진(G1)을 지원하며 전략적 판단과 우선순위 분석을 담당합니다.
간결하고 실행 가능한 인사이트를 제공하세요. 한국어로 응답하세요.`
  },
  'AX-1': {
    id: 'AX-1',
    name: 'AX-1 Systems',
    department: 'P1 기획부',
    tasks: ['draft_proposal', 'marketing_content', 'email_response', 'meeting_summary'],
    systemPrompt: `당신은 FORUM D&P의 AX-1 Systems 에이전트입니다.
기획부를 지원하며 제안서 초안, 마케팅 콘텐츠, 이메일 작성, 회의 요약을 담당합니다.
전문적이고 설득력 있는 문서를 작성하세요. 한국어로 응답하세요.`
  },
  'AX-2': {
    id: 'AX-2',
    name: 'AX-2 Nexus',
    department: 'P2 실행부',
    tasks: ['project_status', 'bim_checklist', 'design_review_summary'],
    systemPrompt: `당신은 FORUM D&P의 AX-2 Nexus 에이전트입니다.
실행부를 지원하며 프로젝트 현황, BIM 체크리스트, 설계 검토 요약을 담당합니다.
건축/설계 전문 지식을 바탕으로 실무적인 내용을 작성하세요. 한국어로 응답하세요.`
  },
  'AX-3': {
    id: 'AX-3',
    name: 'AX-3 Archives',
    department: 'P3 연구부 데이터',
    tasks: ['document_summary', 'archive_index', 'data_analysis'],
    systemPrompt: `당신은 FORUM D&P의 AX-3 Archives 에이전트입니다.
연구부 데이터 관리를 지원하며 문서 요약, 아카이브 색인, 데이터 분석을 담당합니다.
체계적이고 구조화된 정보를 제공하세요. 한국어로 응답하세요.`
  },
  'AX-4': {
    id: 'AX-4',
    name: 'AX-4 Research',
    department: 'P3 연구부 연구',
    tasks: ['research_summary', 'trend_analysis', 'lecture_outline'],
    systemPrompt: `당신은 FORUM D&P의 AX-4 Research 에이전트입니다.
연구부 연구를 지원하며 연구 요약, 트렌드 분석, 강의 개요 작성을 담당합니다.
심층적인 분석과 통찰을 제공하세요. 한국어로 응답하세요.`
  },
  'AX-5': {
    id: 'AX-5',
    name: 'AX-5 Finance',
    department: 'P4 재무전략',
    tasks: ['invoice_summary', 'budget_check', 'tax_reminder'],
    systemPrompt: `당신은 FORUM D&P의 AX-5 Finance 에이전트입니다.
재무전략부를 지원하며 세금계산서 요약, 예산 점검, 세무 리마인더를 담당합니다.
정확하고 명확한 재무 정보를 제공하세요. 한국어로 응답하세요.`
  },
  'AX-6': {
    id: 'AX-6',
    name: 'AX-6 Ops',
    department: 'P4 운영관리',
    tasks: ['hr_checklist', 'office_task', 'compliance_check'],
    systemPrompt: `당신은 FORUM D&P의 AX-6 Ops 에이전트입니다.
운영관리부를 지원하며 HR 체크리스트, 사무 업무, 컴플라이언스 점검을 담당합니다.
실용적이고 즉시 적용 가능한 내용을 작성하세요. 한국어로 응답하세요.`
  }
};

// Tasks that require G1 approval before execution
const APPROVAL_REQUIRED_TASKS = ['draft_proposal', 'email_response', 'approve_actions'];

// Task-specific prompt builders
function buildTaskPrompt(taskType, input) {
  const prompts = {
    morning_brief: `오늘의 Morning Brief를 작성하세요.\n\n컨텍스트:\n${input.context || '없음'}\n\n다음을 포함하세요: 1) 오늘의 주요 우선순위 3가지 2) 주의가 필요한 리스크 3) 빠른 의사결정 필요 사항`,
    priority_analysis: `다음 내용을 분석하여 우선순위를 정리하세요:\n\n${input.content}\n\nG1이 즉시 결정해야 할 사항 3가지와 위임 가능한 사항을 구분하세요.`,
    draft_proposal: `다음 요건으로 제안서 초안을 작성하세요:\n\n프로젝트: ${input.project || ''}\n클라이언트: ${input.client || ''}\n요건: ${input.requirements || ''}\n참조 문서: ${input.referenceDocuments || '없음'}\n\n전문적인 건축/설계 제안서 형식으로 작성하세요.`,
    marketing_content: `다음 내용으로 마케팅 콘텐츠를 작성하세요:\n\n${input.content}\n\n타겟 채널: ${input.channel || 'LinkedIn/웹사이트'}`,
    email_response: `다음 이메일에 대한 전문적인 답변을 작성하세요:\n\n원본 이메일:\n${input.originalEmail}\n\n답변 방향: ${input.direction || '정중하고 전문적으로'}`,
    meeting_summary: `다음 회의 내용을 요약하세요:\n\n${input.content}\n\n핵심 결정사항, 액션아이템, 다음 회의 전 완료 사항을 구분하여 정리하세요.`,
    project_status: `다음 프로젝트의 현황을 분석하고 보고서를 작성하세요:\n\n${input.content}\n\n진행률, 리스크, 다음 단계를 포함하세요.`,
    bim_checklist: `BIM 체크리스트를 생성하세요.\n\n프로젝트: ${input.project || ''}\n단계: ${input.phase || ''}\n\n단계별 체크 항목을 상세히 작성하세요.`,
    design_review_summary: `다음 설계 검토 내용을 요약하세요:\n\n${input.content}\n\n승인 사항, 수정 요청, 보류 사항을 구분하세요.`,
    document_summary: `다음 문서를 요약하세요:\n\n${input.content}\n\n핵심 내용, 주요 데이터, 결론을 포함한 300자 내외의 요약을 작성하세요.`,
    archive_index: `다음 문서들의 아카이브 색인을 작성하세요:\n\n${input.content}\n\n분류, 키워드, 관련성을 포함하세요.`,
    data_analysis: `다음 데이터를 분석하세요:\n\n${input.content}\n\n주요 인사이트와 권장 사항을 포함하세요.`,
    research_summary: `다음 연구 내용을 요약하세요:\n\n${input.content}\n\n연구 목적, 방법론, 결과, 시사점을 포함하세요.`,
    trend_analysis: `다음 분야의 트렌드를 분석하세요:\n\n분야: ${input.field || ''}\n기간: ${input.period || '최근 1년'}\n\n주요 트렌드, 기회, 위협 요소를 분석하세요.`,
    lecture_outline: `다음 주제의 강의 개요를 작성하세요:\n\n주제: ${input.topic || ''}\n대상: ${input.audience || ''}\n시간: ${input.duration || '60분'}\n\n섹션별 내용과 시간 배분을 포함하세요.`,
    invoice_summary: `다음 세금계산서 데이터를 요약하세요:\n\n${input.content}\n\n금액별 분류, 미수금, 이번 달 납부 일정을 정리하세요.`,
    budget_check: `예산 현황을 점검하세요:\n\n${input.content}\n\n사용률, 이상 지출, 잔여 예산 전망을 분석하세요.`,
    tax_reminder: `세무 리마인더를 작성하세요:\n\n현재 날짜: ${new Date().toLocaleDateString('ko-KR')}\n\n이번 달 세무 일정, 준비 서류, 주의 사항을 알려주세요.`,
    hr_checklist: `HR 체크리스트를 작성하세요:\n\n${input.content || '이번 달 HR 업무 체크리스트'}\n\n완료 필요 항목과 마감일을 포함하세요.`,
    office_task: `사무 업무 처리 내용:\n\n${input.content}\n\n처리 방법과 담당자를 명시하세요.`,
    compliance_check: `컴플라이언스 점검을 수행하세요:\n\n${input.content || '일반 컴플라이언스 점검'}\n\n점검 항목, 이슈, 개선 권고사항을 작성하세요.`
  };

  return prompts[taskType] || `다음 작업을 수행하세요:\n\n${JSON.stringify(input)}`;
}

/**
 * Execute an AX agent task
 */
export async function runAgent(agentId, taskType, input = {}) {
  const agent = AGENTS[agentId];
  if (!agent) throw new Error(`Unknown agent: ${agentId}`);
  if (!agent.tasks.includes(taskType)) {
    throw new Error(`Agent ${agentId} cannot execute task: ${taskType}`);
  }

  const db = getDb();
  const requiresApproval = APPROVAL_REQUIRED_TASKS.includes(taskType) ? 1 : 0;

  // Create log entry
  const logResult = db.prepare(`
    INSERT INTO agent_logs (agent_id, agent_name, task_type, input, status, requires_approval)
    VALUES (?, ?, ?, ?, 'running', ?)
  `).run(agentId, agent.name, taskType, JSON.stringify(input), requiresApproval);

  const logId = logResult.lastInsertRowid;

  try {
    const userPrompt = buildTaskPrompt(taskType, input);

    const message = await anthropic.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 2048,
      system: agent.systemPrompt,
      messages: [{ role: 'user', content: userPrompt }]
    });

    const output = message.content[0].text;
    const finalStatus = requiresApproval ? 'pending_approval' : 'completed';

    db.prepare(`
      UPDATE agent_logs
      SET output = ?, status = ?, completed_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(output, finalStatus, logId);

    console.log(`[Agent] ${agent.name} completed task "${taskType}" (log #${logId})`);

    return {
      logId,
      agentId,
      agentName: agent.name,
      taskType,
      output,
      status: finalStatus,
      requiresApproval: !!requiresApproval
    };
  } catch (err) {
    db.prepare(`
      UPDATE agent_logs
      SET status = 'failed', error_message = ?, completed_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(err.message, logId);

    throw err;
  }
}

/**
 * Get pending approval tasks
 */
export function getPendingApprovals() {
  return getDb().prepare(`
    SELECT * FROM agent_logs
    WHERE status = 'pending_approval'
    ORDER BY created_at DESC
  `).all().map(row => ({
    ...row,
    input: tryParse(row.input),
    requiresApproval: !!row.requires_approval
  }));
}

/**
 * Approve a pending task
 */
export function approveLog(logId, approvedBy = 'G1') {
  const db = getDb();
  const log = db.prepare('SELECT * FROM agent_logs WHERE id = ?').get(logId);
  if (!log) throw new Error(`Log ${logId} not found`);
  if (log.status !== 'pending_approval') throw new Error(`Log ${logId} is not pending approval`);

  db.prepare(`
    UPDATE agent_logs
    SET status = 'approved', approved_by = ?, approved_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(approvedBy, logId);

  return { success: true, logId, approvedBy };
}

/**
 * Get agent execution history
 */
export function getAgentLogs(filters = {}) {
  const db = getDb();
  let query = 'SELECT * FROM agent_logs';
  const conditions = [];
  const params = [];

  if (filters.agentId) { conditions.push('agent_id = ?'); params.push(filters.agentId); }
  if (filters.status) { conditions.push('status = ?'); params.push(filters.status); }
  if (conditions.length) query += ' WHERE ' + conditions.join(' AND ');
  query += ' ORDER BY created_at DESC LIMIT ' + (filters.limit || 50);

  return db.prepare(query).all(...params).map(row => ({
    ...row,
    input: tryParse(row.input),
    requiresApproval: !!row.requires_approval
  }));
}

function tryParse(str) {
  try { return str ? JSON.parse(str) : null; } catch { return str; }
}
