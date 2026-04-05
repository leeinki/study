import 'dotenv/config';
import { initDb, getDb } from '../src/database.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

console.log('🔧 FORUM Intelligence — DB Setup\n');

// 1. Initialize schema
initDb();
console.log('✅ Database schema initialized');

// 2. Seed default ITEMs from FORUM OS structure
const defaultItems = [
  { id: 'G1', name: 'G1 경영진', description: 'FORUM D&P 최고 경영진', layer: 'P0' },
  { id: 'P0', name: 'P0 경영 지원', description: '전략, 의사결정, 방향 설정', layer: 'P0' },
  { id: 'P1', name: 'P1 기획부', description: '제안서, 마케팅, 커뮤니케이션', layer: 'P1' },
  { id: 'P1-PROPOSAL', name: '제안서 관리', description: '건축/설계 프로젝트 제안서 작성 및 관리', layer: 'P1', parentId: 'P1' },
  { id: 'P1-MARKETING', name: '마케팅 콘텐츠', description: '브랜드 마케팅 및 홍보 자료', layer: 'P1', parentId: 'P1' },
  { id: 'P2', name: 'P2 실행부', description: '프로젝트 실행, BIM, 설계', layer: 'P2' },
  { id: 'P2-PROJECT', name: '프로젝트 관리', description: '진행 중인 건축/설계 프로젝트', layer: 'P2', parentId: 'P2' },
  { id: 'P2-BIM', name: 'BIM 관리', description: 'BIM 모델링 및 체크리스트', layer: 'P2', parentId: 'P2' },
  { id: 'P3', name: 'P3 연구부', description: '연구, 아카이브, 데이터 분석', layer: 'P3' },
  { id: 'P3-ARCHIVE', name: '아카이브', description: '연구 자료 및 문서 아카이브', layer: 'P3', parentId: 'P3' },
  { id: 'P3-RESEARCH', name: '연구', description: '진행 중인 연구 프로젝트', layer: 'P3', parentId: 'P3' },
  { id: 'P4', name: 'P4 운영', description: '재무, HR, 운영 관리', layer: 'P4' },
  { id: 'P4-FINANCE', name: '재무 전략', description: '예산, 세금계산서, 재무 계획', layer: 'P4', parentId: 'P4' },
  { id: 'P4-OPS', name: '운영 관리', description: 'HR, 사무, 컴플라이언스', layer: 'P4', parentId: 'P4' }
];

const db = getDb();
const upsert = db.prepare(`
  INSERT OR REPLACE INTO items (id, name, description, layer, parent_id, updated_at)
  VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
`);

const seed = db.transaction((items) => {
  for (const item of items) {
    upsert.run(item.id, item.name, item.description || null, item.layer || null, item.parentId || null);
  }
});

seed(defaultItems);
console.log(`✅ Seeded ${defaultItems.length} default ITEMs`);

// 3. Check environment variables
const required = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'ANTHROPIC_API_KEY'];
const missing = required.filter(k => !process.env[k] || process.env[k].includes('입력'));

if (missing.length) {
  console.log(`\n⚠️  .env 파일에 다음 항목을 설정하세요:`);
  missing.forEach(k => console.log(`   ${k}=your_value`));
} else {
  console.log('✅ 환경변수 확인 완료');
}

console.log('\n✨ 설정 완료! 다음 명령으로 서버를 시작하세요:');
console.log('   npm run dev\n');
