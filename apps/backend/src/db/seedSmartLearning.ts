import { BUILTIN_ERROR_PATTERNS } from '@sakura/shared';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { executeSql, pool } from './pool.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

const ERROR_CATEGORIES = [
  { code: 'particle', name_vi: 'Trợ từ (は・が・に・で・を)', desc: 'Lỗi lựa chọn hoặc nhầm lẫn trợ từ chức năng trong câu.', icon: 'git-compare', color: '#E85D88', sort: 1 },
  { code: 'grammar', name_vi: 'Ngữ pháp & Cấu trúc', desc: 'Nhầm cấu trúc, sắc thái hoặc quy tắc nối mẫu ngữ pháp.', icon: 'git-merge', color: '#8B6CE8', sort: 2 },
  { code: 'conjugation', name_vi: 'Chia thể động từ & tính từ', desc: 'Nhầm nhóm động từ 1–2–3 hoặc sai biến âm thể た/て/ない.', icon: 'swap-horizontal', color: '#DB2777', sort: 3 },
  { code: 'vocabulary', name_vi: 'Từ vựng & Cách đọc', desc: 'Quên nghĩa, nhầm từ gần nghĩa hoặc sai trường âm/xúc âm.', icon: 'book', color: '#0EA5E9', sort: 4 },
  { code: 'kanji', name_vi: 'Chữ Hán (Kanji & Nét viết)', desc: 'Nhầm chữ, sai âm On/Kun, nhầm bộ thủ hoặc sai thứ tự nét.', icon: 'brush', color: '#F59E0B', sort: 5 },
  { code: 'sentence', name_vi: 'Đặt câu & Ngữ nghĩa', desc: 'Bất thường ngữ nghĩa, sai trật tự câu hoặc dịch sát từ tiếng Việt.', icon: 'extension-puzzle', color: '#6366F1', sort: 6 },
  { code: 'listening', name_vi: 'Nghe hiểu', desc: 'Chưa nghe kịp từ khóa hoặc nhầm âm tương tự.', icon: 'headset', color: '#14B8A6', sort: 7 },
  { code: 'reading', name_vi: 'Đọc hiểu', desc: 'Bỏ sót ý chính, từ nối chuyển ý hoặc phủ định cuối câu.', icon: 'reader', color: '#EA580C', sort: 8 },
  { code: 'writing', name_vi: 'Viết câu', desc: 'Lỗi diễn đạt, thiếu tự nhiên hoặc dùng sai văn phong.', icon: 'create', color: '#EC4899', sort: 9 },
  { code: 'speaking', name_vi: 'Phát âm & Nói', desc: 'Lỗi trường âm, xúc âm hoặc ngữ điệu tiếng Nhật.', icon: 'mic', color: '#10B981', sort: 10 },
  { code: 'conversation', name_vi: 'Hội thoại & Ngữ cảnh', desc: 'Trả lời chưa đúng mức độ lịch sự hoặc ngữ cảnh giao tiếp.', icon: 'chatbubbles', color: '#7C3AED', sort: 11 },
];

export async function runSmartLearningMigrationAndSeed() {
  const schemaPath = join(__dirname, 'schema.sql');
  const fullSql = readFileSync(schemaPath, 'utf8');
  const marker = '-- 16. SAKURA SMART LEARNING CENTER';
  const sectionIdx = fullSql.indexOf(marker);
  const sectionSql = sectionIdx >= 0 ? fullSql.slice(sectionIdx) : fullSql;

  const statements = sectionSql
    .split(/;\s*\n/)
    .map((s) => s.replace(/^\s*--.*$/gm, '').trim())
    .filter((s) => s.length > 0 && !s.toUpperCase().startsWith('SET '));

  for (const stmt of statements) {
    await pool.query(stmt);
  }

  for (const cat of ERROR_CATEGORIES) {
    await executeSql(
      `INSERT INTO error_categories (code, name_vi, description_vi, icon_name, color_hex, sort_order)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         name_vi = VALUES(name_vi),
         description_vi = VALUES(description_vi),
         icon_name = VALUES(icon_name),
         color_hex = VALUES(color_hex),
         sort_order = VALUES(sort_order)`,
      [cat.code, cat.name_vi, cat.desc, cat.icon, cat.color, cat.sort]
    );
  }

  for (const pat of Object.values(BUILTIN_ERROR_PATTERNS)) {
    await executeSql(
      `INSERT INTO error_patterns (code, category_code, title_vi, root_cause_vi, recommended_lesson_vi, related_patterns_json, severity)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         category_code = VALUES(category_code),
         title_vi = VALUES(title_vi),
         root_cause_vi = VALUES(root_cause_vi),
         recommended_lesson_vi = VALUES(recommended_lesson_vi),
         related_patterns_json = VALUES(related_patterns_json),
         severity = VALUES(severity)`,
      [
        pat.code,
        pat.categoryCode,
        pat.clusterTitleVi,
        pat.rootCauseVi,
        pat.recommendedLessonVi,
        JSON.stringify(pat.relatedPatterns),
        pat.severity,
      ]
    );
  }

  return {
    categoriesSeeded: ERROR_CATEGORIES.length,
    patternsSeeded: Object.keys(BUILTIN_ERROR_PATTERNS).length,
  };
}

if (process.argv[1] && process.argv[1].endsWith('seedSmartLearning.ts')) {
  runSmartLearningMigrationAndSeed()
    .then((res) => {
      console.log('🌸 Smart Learning Center schema & taxonomy seeded:', res);
      process.exit(0);
    })
    .catch((err) => {
      console.error('❌ Smart Learning seed failed:', err);
      process.exit(1);
    });
}
