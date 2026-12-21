import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import dotenv from 'dotenv';
import mysql, { type ResultSetHeader, type RowDataPacket } from 'mysql2/promise';
import {
  conjugateWord,
  kanaToRomaji,
  type ConjugationFormCode,
  type VerbGroupCode,
  type WordTypeCode,
} from '@sakura/shared';
import { FULL_EXPANSION_LESSONS } from './datasets/fullCurriculumLessons.js';
import { cleanConnector, sanitizeCompatibilityAffixes } from './compatSanitizer.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../../apps/backend/.env') });

const OPENJLPT_ARCHIVE_PATH = path.resolve(__dirname, '../data/openjlpt-grammar-vi.json.gz');
const MIT_ARCHIVE_PATH = path.resolve(__dirname, '../data/mit-grammar-vi.json.gz');
const LESSON_GUIDES_ARCHIVE_PATH = path.resolve(__dirname, '../data/lesson-study-guides-vi.json.gz');
const WAVE2_ARCHIVE_PATH = path.resolve(__dirname, '../data/expanded-grammar-wave2-86.json.gz');

const DB_CONFIG = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3307),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'sakura_japanese',
  charset: 'utf8mb4',
};

const VALID_FORMS = new Set<ConjugationFormCode>([
  'dictionary', 'masu', 'masu_stem', 'masu_negative', 'masu_past', 'masu_past_negative',
  'te', 'ta', 'nai', 'nai_stem', 'nakatta', 'naide', 'nakute', 'potential', 'volitional',
  'polite_volitional', 'imperative', 'prohibitive', 'conditional_ba', 'conditional_tara',
  'passive', 'causative', 'causative_passive', 'noun_no', 'noun_da', 'noun_dewa_nai',
  'noun_datta', 'adj_adverb', 'adj_na_modifier', 'plain_present', 'plain_past', 'plain_negative',
]);

function normalizeForm(f: string): ConjugationFormCode {
  if (VALID_FORMS.has(f as ConjugationFormCode)) return f as ConjugationFormCode;
  if (f === 'adverbial') return 'adj_adverb';
  if (f === 'noun_modifier') return 'adj_na_modifier';
  return 'dictionary';
}

interface CompiledOpenJlptExample {
  ja: string;
  furigana?: string;
  readingKana: string;
  en?: string;
  meaningVi: string;
  conjugatedSegmentJa: string;
  explanationVi: string;
}

interface CompiledOpenJlptGrammar {
  slug: string;
  openJlptId: string;
  jlptCode: 'N5' | 'N4' | 'N3' | 'N2' | 'N1';
  lessonCode: string;
  titleJa: string;
  reading?: string | null;
  titleRomaji: string;
  meaningVi: string;
  meaningEn: string;
  formation: string;
  tags: string[];
  summaryVi: string;
  detailedExplanationVi: string;
  nuanceVi: string;
  followingClauseRuleVi: string;
  exceptionsVi: string;
  formulaVi: string;
  patternNotesVi: string;
  examples: CompiledOpenJlptExample[];
}

interface ExistingGrammarEnrichment {
  slug: string;
  detailedExplanationVi: string;
  nuanceVi: string;
  followingClauseRuleVi: string;
  exceptionsVi: string;
}

interface OpenJlptArchive {
  version: string;
  source: string;
  license: string;
  generatedAt: string;
  items: CompiledOpenJlptGrammar[];
  enrichments: ExistingGrammarEnrichment[];
}

interface LessonStudyGuide {
  lessonCode: string;
  studyNotesVi: string;
  objectives: string[];
  grammarComparisons: Array<{ pair: string; differenceVi: string }>;
  commonMistakes: Array<{ wrongVi: string; rightVi: string; reasonVi: string }>;
  studyTips: string[];
}

interface LessonGuidesArchive {
  version: string;
  generatedAt: string;
  lessons: LessonStudyGuide[];
}

interface DerivedCompatRule {
  wordTypeCode: WordTypeCode;
  verbGroupCode: VerbGroupCode | null;
  requiredConjugation: ConjugationFormCode;
  prefixJa: string;
  suffixJa: string;
  suffixKana: string;
  followingClauseType: string;
  followingClauseHintVi: string;
  transformationRuleVi: string;
  exceptionNotesVi: string | null;
  exampleBaseJa: string | null;
  exampleTransformedJa: string | null;
}

const SAMPLE_WORDS: Record<
  string,
  { kanji: string | null; hiragana: string; wordTypeCode: WordTypeCode; verbGroupCode: VerbGroupCode | null }
> = {
  verb_group1: { kanji: '行く', hiragana: 'いく', wordTypeCode: 'verb_group1', verbGroupCode: 'group1' },
  verb_group2: { kanji: '食べる', hiragana: 'たべる', wordTypeCode: 'verb_group2', verbGroupCode: 'group2' },
  verb_group3: { kanji: '勉強する', hiragana: 'べんきょうする', wordTypeCode: 'verb_group3', verbGroupCode: 'group3' },
  adj_i: { kanji: '高い', hiragana: 'たかい', wordTypeCode: 'adj_i', verbGroupCode: null },
  adj_na: { kanji: '静か', hiragana: 'しずか', wordTypeCode: 'adj_na', verbGroupCode: null },
  noun_common: { kanji: '仕事', hiragana: 'しごと', wordTypeCode: 'noun_common', verbGroupCode: null },
  noun_suru: { kanji: '勉強', hiragana: 'べんきょう', wordTypeCode: 'noun_suru', verbGroupCode: null },
};

const FORM_LABEL_VI: Record<string, string> = {
  dictionary: 'thể từ điển (dạng nguyên thể)',
  plain_present: 'thể thông thường',
  masu_stem: 'gốc thể ます (bỏ ます)',
  te: 'thể て',
  ta: 'thể た (quá khứ ngắn)',
  nai: 'thể ない (phủ định ngắn)',
  nai_stem: 'gốc thể ない (bỏ ない)',
  volitional: 'thể ý chí (～よう／～おう)',
  conditional_ba: 'thể điều kiện ば',
  adj_adverb: 'dạng trạng từ (～く／～に)',
  adj_na_modifier: 'dạng bổ nghĩa danh từ (～な)',
  noun_no: 'Danh từ + の',
  noun_da: 'Danh từ + だ',
};

// cleanConnector and sanitizeCompatibilityAffixes are imported from ./compatSanitizer.js

function extractMainSuffix(g: CompiledOpenJlptGrammar): { suffixJa: string; suffixKana: string } {
  // Prefer clean Japanese portion of the pattern
  const cleanedJa = g.titleJa
    .replace(/（[^）]*）/g, '')
    .replace(/\([^)]*\)/g, '')
    .split(/[／/]/)[0]!
    .replace(/^[〜～~N12AVv]+/, '')
    .replace(/[〜～~]+/g, '')
    .trim();
  const cleanedKana = (g.reading || cleanedJa)
    .replace(/（[^）]*）/g, '')
    .replace(/\([^)]*\)/g, '')
    .split(/[／/]/)[0]!
    .replace(/^[〜～~N12AVv]+/, '')
    .replace(/[〜～~]+/g, '')
    .trim();
  return {
    suffixJa: cleanedJa.slice(0, 60),
    suffixKana: (cleanedKana || cleanedJa).slice(0, 60),
  };
}

function buildExamplePair(
  wordKey: keyof typeof SAMPLE_WORDS,
  form: ConjugationFormCode,
  prefixJa: string,
  suffixJa: string
): { base: string; transformed: string } | null {
  const sample = SAMPLE_WORDS[wordKey];
  if (!sample) return null;
  try {
    const conj = conjugateWord(
      {
        id: 1,
        kanji: sample.kanji,
        hiragana: sample.hiragana,
        wordTypeCode: sample.wordTypeCode,
        verbGroupCode: sample.verbGroupCode,
      },
      form
    );
    const base = sample.kanji || sample.hiragana;
    return {
      base,
      transformed: `${prefixJa}${conj.conjugatedKanji}${suffixJa}`,
    };
  } catch {
    return null;
  }
}

function inferFollowingClauseType(followingRuleVi: string, tags: string[]): string {
  const lower = `${followingRuleVi} ${tags.join(' ')}`.toLowerCase();
  if (/cuối câu|kết thúc câu|sentence_end/.test(lower)) return 'sentence_end';
  if (/ngược lại|tương phản|contrast|nhượng bộ/.test(lower)) return 'contrast_clause';
  if (/nguyên nhân|lý do|reason|kết quả/.test(lower)) return 'result_clause';
  if (/điều kiện|condition/.test(lower)) return 'conditional_result';
  if (/thời gian|sau khi|trước khi|time/.test(lower)) return 'after_action';
  return 'general_clause';
}

/**
 * Deterministically converts OpenJLPT's standardized `formation` string into
 * validated `grammar_compatibility` rules compatible with @sakura/shared!
 */
function deriveCompatibilityRules(g: CompiledOpenJlptGrammar): DerivedCompatRule[] {
  const rules: DerivedCompatRule[] = [];
  const seen = new Set<string>();
  const defaultSuffix = extractMainSuffix(g);
  const clauseType = inferFollowingClauseType(g.followingClauseRuleVi, g.tags);

  const addRule = (
    wordTypeCode: WordTypeCode,
    verbGroupCode: VerbGroupCode | null,
    form: ConjugationFormCode,
    suffixJaRaw: string,
    suffixKanaRaw: string,
    prefixJa = ''
  ) => {
    const dedupKey = `${wordTypeCode}:${verbGroupCode ?? ''}:${form}`;
    if (seen.has(dedupKey)) return;
    seen.add(dedupKey);

    const sanitized = sanitizeCompatibilityAffixes(form, prefixJa, suffixJaRaw, suffixKanaRaw);
    const cleanPrefixJa = sanitized.prefixJa;
    const suffixJa = sanitized.suffixJa;
    const suffixKana = sanitized.suffixKana;
    const exPair = buildExamplePair(wordTypeCode, form, cleanPrefixJa, suffixJa);
    const formDesc = FORM_LABEL_VI[form] ?? form;
    const wtLabel =
      wordTypeCode === 'verb_group1'
        ? 'Động từ nhóm 1 (五段)'
        : wordTypeCode === 'verb_group2'
          ? 'Động từ nhóm 2 (一段)'
          : wordTypeCode === 'verb_group3'
            ? 'Động từ nhóm 3 (する/来る)'
            : wordTypeCode === 'adj_i'
              ? 'Tính từ đuôi い'
              : wordTypeCode === 'adj_na'
                ? 'Tính từ đuôi な'
                : 'Danh từ';

    const prefixText = cleanPrefixJa ? `Đặt 「${cleanPrefixJa}」 phía trước, chia ` : 'Chia ';
    const suffixText = suffixJa ? ` rồi ghép với 「${suffixJa}」` : '';
    rules.push({
      wordTypeCode,
      verbGroupCode,
      requiredConjugation: form,
      prefixJa: cleanPrefixJa,
      suffixJa,
      suffixKana,
      followingClauseType: clauseType,
      followingClauseHintVi: g.followingClauseRuleVi.slice(0, 290),
      transformationRuleVi: `${prefixText}${wtLabel} sang ${formDesc}${suffixText}.`,
      exceptionNotesVi: g.exceptionsVi ? g.exceptionsVi.slice(0, 290) : null,
      exampleBaseJa: exPair?.base ?? null,
      exampleTransformedJa: exPair?.transformed ?? null,
    });
  };

  const branches = String(g.formation || '')
    .split(/\s*\/\s*/)
    .map((s) => s.trim())
    .filter(Boolean);

  for (const branch of branches) {
    const parts = branch.split(/\s*\+\s*/).map((p) => p.trim()).filter(Boolean);
    if (parts.length === 0) continue;

    // Identify the primary word-class token and the Japanese connector following it
    let tokenIdx = parts.findIndex((p) =>
      /^(Verb|i-Adj|na-Adj|Noun|Sentence|Question)/i.test(p)
    );
    if (tokenIdx === -1) tokenIdx = 0;

    const token = parts[tokenIdx]!;
    const prefixParts = parts.slice(0, tokenIdx).filter((p) => !/^(Noun|Verb|i-Adj|na-Adj|Sentence|Question)/i.test(p));
    const prefixJa = cleanConnector(prefixParts.join(''));

    const afterParts = parts.slice(tokenIdx + 1).filter((p) => !/^(Noun|Verb|i-Adj|na-Adj|Sentence|Clause|Phrase)/i.test(p));
    let connectorJa = cleanConnector(afterParts.join(''));
    let connectorKana = connectorJa;

    if (!connectorJa && !prefixJa) {
      connectorJa = defaultSuffix.suffixJa;
      connectorKana = defaultSuffix.suffixKana;
    } else if (defaultSuffix.suffixJa && connectorJa === defaultSuffix.suffixJa) {
      connectorKana = defaultSuffix.suffixKana;
    }

    // Verb forms
    if (/^Verb/i.test(token)) {
      let form: ConjugationFormCode = 'dictionary';
      if (/Verb-nai\s*stem/i.test(token)) form = 'nai_stem';
      else if (/Verb-nai/i.test(token)) form = 'nai';
      else if (/Verb-te/i.test(token)) form = 'te';
      else if (/Verb-ta/i.test(token)) form = 'ta';
      else if (/Verb-stem/i.test(token)) form = 'masu_stem';
      else if (/Verb-volitional/i.test(token)) form = 'volitional';
      else if (/Verb-ba/i.test(token)) form = 'conditional_ba';
      else if (/Verb-plain/i.test(token)) form = 'plain_present';
      else form = 'dictionary';

      // If pattern itself is purely a conjugation form (like conditional_ba / potential) with empty connector
      addRule('verb_group1', 'group1', form, connectorJa, connectorKana, prefixJa);
      addRule('verb_group2', 'group2', form, connectorJa, connectorKana, prefixJa);
      addRule('verb_group3', 'group3', form, connectorJa, connectorKana, prefixJa);
      continue;
    }

    // i-Adjective
    if (/^i-Adj/i.test(token)) {
      let form: ConjugationFormCode = 'dictionary';
      if (/i-Adj-ku/i.test(token)) form = 'adj_adverb';
      else if (/i-Adj\s*stem/i.test(token)) form = 'dictionary';
      addRule('adj_i', null, form, connectorJa, connectorKana, prefixJa);
      continue;
    }

    // na-Adjective
    if (/^na-Adj/i.test(token)) {
      if (connectorJa.startsWith('な') && connectorJa.length > 1) {
        const restJa = connectorJa.slice(1);
        const restKana = connectorKana.startsWith('な') ? connectorKana.slice(1) : restJa;
        addRule('adj_na', null, 'adj_na_modifier', restJa, restKana, prefixJa);
      } else if (connectorJa.startsWith('に') && connectorJa.length > 1) {
        const restJa = connectorJa.slice(1);
        const restKana = connectorKana.startsWith('に') ? connectorKana.slice(1) : restJa;
        addRule('adj_na', null, 'adj_adverb', restJa, restKana, prefixJa);
      } else if (connectorJa.startsWith('で') && connectorJa.length > 1) {
        const restJa = connectorJa.slice(1);
        const restKana = connectorKana.startsWith('で') ? connectorKana.slice(1) : restJa;
        addRule('adj_na', null, 'te', restJa, restKana, prefixJa);
      } else {
        addRule('adj_na', null, 'dictionary', connectorJa, connectorKana, prefixJa);
      }
      continue;
    }

    // Noun
    if (/^Noun/i.test(token)) {
      if (connectorJa.startsWith('の') && connectorJa.length > 1) {
        const restJa = connectorJa.slice(1);
        const restKana = connectorKana.startsWith('の') ? connectorKana.slice(1) : restJa;
        addRule('noun_common', null, 'noun_no', restJa, restKana, prefixJa);
        addRule('noun_suru', null, 'noun_no', restJa, restKana, prefixJa);
      } else if (connectorJa.startsWith('だ') && connectorJa.length > 1) {
        const restJa = connectorJa.slice(1);
        const restKana = connectorKana.startsWith('だ') ? connectorKana.slice(1) : restJa;
        addRule('noun_common', null, 'noun_da', restJa, restKana, prefixJa);
      } else {
        addRule('noun_common', null, 'dictionary', connectorJa, connectorKana, prefixJa);
        addRule('noun_suru', null, 'dictionary', connectorJa, connectorKana, prefixJa);
      }
      continue;
    }

    // Sentence / plain clause fallback -> allow Verbs (plain_present) + Nouns
    if (/^Sentence/i.test(token)) {
      addRule('verb_group1', 'group1', 'plain_present', connectorJa, connectorKana, prefixJa);
      addRule('verb_group2', 'group2', 'plain_present', connectorJa, connectorKana, prefixJa);
      addRule('verb_group3', 'group3', 'plain_present', connectorJa, connectorKana, prefixJa);
      addRule('adj_i', null, 'plain_present', connectorJa, connectorKana, prefixJa);
      continue;
    }
  }

  // Fallback guarantee: every grammar must have at least 1 valid rule so Grammar+Vocab works
  if (rules.length === 0) {
    addRule('verb_group1', 'group1', 'dictionary', defaultSuffix.suffixJa, defaultSuffix.suffixKana);
    addRule('verb_group2', 'group2', 'dictionary', defaultSuffix.suffixJa, defaultSuffix.suffixKana);
    addRule('noun_common', null, 'dictionary', defaultSuffix.suffixJa, defaultSuffix.suffixKana);
  }

  return rules;
}

/** Splits an example sentence cleanly into 1–3 pedagogical tokens highlighting the grammar target */
function buildExampleTokens(
  textJa: string,
  readingKana: string,
  segmentJa: string,
  titleJa: string
): Array<{
  surfaceJa: string;
  readingKana: string;
  wordTypeCode: string;
  grammaticalRoleVi: string;
  isGrammarTarget: boolean;
}> {
  const seg = (segmentJa || '').trim();
  const idx = seg ? textJa.indexOf(seg) : -1;
  if (idx === -1 || !seg) {
    return [
      {
        surfaceJa: textJa.slice(0, 120),
        readingKana: readingKana.slice(0, 160),
        wordTypeCode: 'other',
        grammaticalRoleVi: `Câu mẫu áp dụng cấu trúc 「${titleJa}」`,
        isGrammarTarget: true,
      },
    ];
  }

  const tokens: Array<{
    surfaceJa: string;
    readingKana: string;
    wordTypeCode: string;
    grammaticalRoleVi: string;
    isGrammarTarget: boolean;
  }> = [];

  const before = textJa.slice(0, idx).trim();
  const after = textJa.slice(idx + seg.length).trim();

  if (before) {
    tokens.push({
      surfaceJa: before.slice(0, 120),
      readingKana: before.slice(0, 160),
      wordTypeCode: 'noun_common',
      grammaticalRoleVi: 'Thành phần mở đầu / bối cảnh câu',
      isGrammarTarget: false,
    });
  }
  tokens.push({
    surfaceJa: seg.slice(0, 120),
    readingKana: seg.slice(0, 160),
    wordTypeCode: 'grammar_target',
    grammaticalRoleVi: `Trọng tâm ngữ pháp 「${titleJa}」`,
    isGrammarTarget: true,
  });
  if (after) {
    tokens.push({
      surfaceJa: after.slice(0, 120),
      readingKana: after.slice(0, 160),
      wordTypeCode: 'other',
      grammaticalRoleVi: 'Vế sau hoàn chỉnh ý câu',
      isGrammarTarget: false,
    });
  }
  return tokens;
}

function readGzJson<T>(filePath: string): T | null {
  if (!fs.existsSync(filePath)) return null;
  return JSON.parse(zlib.gunzipSync(fs.readFileSync(filePath)).toString('utf8')) as T;
}

async function ensureLessonColumns(conn: mysql.Connection) {
  const [cols] = await conn.query<RowDataPacket[]>('SHOW COLUMNS FROM lessons');
  const names = new Set(cols.map((c) => String(c.Field)));
  if (!names.has('study_notes_vi')) {
    await conn.query('ALTER TABLE lessons ADD COLUMN study_notes_vi TEXT NULL AFTER summary_vi');
  }
  if (!names.has('key_caveats_json')) {
    await conn.query('ALTER TABLE lessons ADD COLUMN key_caveats_json JSON NULL AFTER study_notes_vi');
  }
}

async function ensureOpenJlptSource(conn: mysql.Connection): Promise<{ openJlptSourceId: number; mitSourceId: number }> {
  await conn.execute(
    `INSERT INTO data_sources (code, name, source_type, license_name, license_url, source_url, version, attribution_text, is_official)
     VALUES (?, ?, 'grammar', ?, ?, ?, ?, ?, 1)
     ON DUPLICATE KEY UPDATE
       name = VALUES(name),
       license_name = VALUES(license_name),
       source_url = VALUES(source_url),
       version = VALUES(version)`,
    [
      'openjlpt_cc',
      'OpenJLPT Grammar Dataset (N5–N1, Vietnamese Compiled)',
      'CC BY-SA 4.0',
      'https://creativecommons.org/licenses/by-sa/4.0/',
      'https://github.com/evanclan/OpenJLPT',
      '2026-vi-compiled',
      'OpenJLPT hand-written JLPT N5–N1 grammar dataset (CC BY-SA 4.0), biên dịch và biên soạn sư phạm tiếng Việt đầy đủ cho Sakura Japanese.',
    ]
  );
  await conn.execute(
    `INSERT INTO data_sources (code, name, source_type, license_name, license_url, source_url, version, attribution_text, is_official)
     VALUES (?, ?, 'grammar', ?, ?, ?, ?, ?, 1)
     ON DUPLICATE KEY UPDATE
       name = VALUES(name),
       license_name = VALUES(license_name),
       source_url = VALUES(source_url),
       version = VALUES(version)`,
    [
      'jlpt_grammar_cards_mit',
      'JLPT Grammar Cards N5–N1 Corpus (Vietnamese Compiled)',
      'MIT License',
      'https://opensource.org/licenses/MIT',
      'https://github.com/panda-pig/jlpt-grammar-cards',
      '2026-vi-compiled',
      'JLPT Grammar Cards open-source N5–N1 dataset (MIT License), biên dịch chi tiết tiếng Việt, bổ sung lưu ý, ngoại lệ và quy tắc tương thích cho Sakura Japanese.',
    ]
  );
  const [[r1]] = await conn.query<RowDataPacket[]>('SELECT id FROM data_sources WHERE code = ?', ['openjlpt_cc']);
  const [[r2]] = await conn.query<RowDataPacket[]>('SELECT id FROM data_sources WHERE code = ?', ['jlpt_grammar_cards_mit']);
  return { openJlptSourceId: Number(r1.id), mitSourceId: Number(r2.id) };
}

async function ensureAll110Lessons(conn: mysql.Connection, jlptIdByCode: Map<string, number>): Promise<number> {
  const [tbRows] = await conn.query<RowDataPacket[]>('SELECT id, code FROM textbooks');
  const tbIdByCode = new Map(tbRows.map((r) => [String(r.code), Number(r.id)]));
  let count = 0;
  for (const ls of FULL_EXPANSION_LESSONS) {
    const tbId = tbIdByCode.get(ls.textbookCode);
    const jlptId = jlptIdByCode.get(ls.jlptCode);
    if (!tbId || !jlptId) continue;
    await conn.execute(
      `INSERT INTO lessons (textbook_id, jlpt_level_id, lesson_number, code, title_vi, title_ja, summary_vi, estimated_minutes, is_free, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         title_vi = VALUES(title_vi),
         title_ja = VALUES(title_ja),
         summary_vi = VALUES(summary_vi),
         estimated_minutes = VALUES(estimated_minutes)`,
      [
        tbId,
        jlptId,
        ls.lessonNumber,
        ls.code,
        ls.titleVi,
        ls.titleJa,
        ls.summaryVi,
        ls.estimatedMinutes,
        ls.isFree ? 1 : 0,
        ls.lessonNumber,
      ]
    );
    count++;
  }
  await conn.execute(`
    UPDATE textbooks t
    SET total_lessons = (SELECT COUNT(*) FROM lessons l WHERE l.textbook_id = t.id)
  `);
  return count;
}

async function ingestWave2IfAvailable(
  conn: mysql.Connection,
  lookups: {
    jlptIdByCode: Map<string, number>;
    lessonIdByCode: Map<string, number>;
    wtIdByCode: Map<string, number>;
    vgIdByCode: Map<string, number>;
    vocabIdByText: Map<string, number>;
    curatedSourceId: number;
  }
): Promise<number> {
  const w2 = readGzJson<{ bySlug?: Record<string, any> }>(WAVE2_ARCHIVE_PATH);
  if (!w2?.bySlug) return 0;

  let count = 0;
  const entries = Object.values(w2.bySlug);
  for (let i = 0; i < entries.length; i++) {
    const g = entries[i];
    if (!g?.slug || !g?.titleJa || !g?.meaningVi) continue;
    const jlptId = lookups.jlptIdByCode.get(String(g.jlptCode || 'N5').toUpperCase()) ?? 1;
    const lessonId = lookups.lessonIdByCode.get(String(g.lessonCode || '')) ?? null;
    const cleanSlug = String(g.slug).slice(0, 96);

    await conn.execute(
      `INSERT INTO grammar (
         slug, title_ja, title_romaji, meaning_vi, meaning_en, jlpt_level_id, lesson_id,
         summary_vi, detailed_explanation_vi, nuance_vi, following_clause_rule_vi, exceptions_vi, sort_order, is_official
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
       ON DUPLICATE KEY UPDATE
         title_ja = VALUES(title_ja),
         meaning_vi = VALUES(meaning_vi),
         lesson_id = COALESCE(VALUES(lesson_id), lesson_id),
         summary_vi = VALUES(summary_vi),
         detailed_explanation_vi = VALUES(detailed_explanation_vi),
         nuance_vi = COALESCE(NULLIF(VALUES(nuance_vi), ''), nuance_vi),
         following_clause_rule_vi = VALUES(following_clause_rule_vi),
         exceptions_vi = COALESCE(NULLIF(VALUES(exceptions_vi), ''), exceptions_vi)`,
      [
        cleanSlug,
        String(g.titleJa).slice(0, 200),
        String(g.titleRomaji || cleanSlug).slice(0, 200),
        String(g.meaningVi).slice(0, 300),
        String(g.meaningEn || g.meaningVi).slice(0, 300),
        jlptId,
        lessonId,
        String(g.summaryVi || g.meaningVi),
        String(g.detailedExplanationVi || g.summaryVi || g.meaningVi),
        g.nuanceVi ? String(g.nuanceVi) : null,
        String(g.followingClauseRuleVi || 'Kết hợp theo đúng cấu trúc vế sau của mẫu ngữ pháp.'),
        g.exceptionsVi ? String(g.exceptionsVi) : null,
        250 + i,
      ]
    );

    const [[gRow]] = await conn.query<RowDataPacket[]>('SELECT id FROM grammar WHERE slug = ?', [cleanSlug]);
    const grammarId = Number(gRow.id);
    count++;

    await conn.execute(
      'INSERT IGNORE INTO data_provenance (entity_type, entity_id, source_id, external_id) VALUES (?, ?, ?, ?)',
      ['grammar', grammarId, lookups.curatedSourceId, cleanSlug]
    );

    // Patterns
    let firstPatternId: number | null = null;
    if (Array.isArray(g.patterns) && g.patterns.length > 0) {
      await conn.execute('DELETE FROM grammar_patterns WHERE grammar_id = ?', [grammarId]);
      for (let pi = 0; pi < g.patterns.length; pi++) {
        const p = g.patterns[pi];
        const [pRes] = await conn.execute<ResultSetHeader>(
          `INSERT INTO grammar_patterns (grammar_id, pattern_order, formula_ja, formula_vi, connector_ja, connector_kana, notes_vi)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            grammarId,
            pi + 1,
            String(p.formulaJa || g.titleJa).slice(0, 250),
            String(p.formulaVi || g.meaningVi).slice(0, 300),
            String(p.connectorJa || '').slice(0, 100),
            String(p.connectorKana || p.connectorJa || '').slice(0, 100),
            p.notesVi ? String(p.notesVi).slice(0, 500) : null,
          ]
        );
        if (pi === 0) firstPatternId = Number(pRes.insertId);
      }
    }

    // Compatibility rules
    if (Array.isArray(g.compatibilityRules) && g.compatibilityRules.length > 0) {
      await conn.execute('DELETE FROM grammar_compatibility WHERE grammar_id = ?', [grammarId]);
      for (const r of g.compatibilityRules) {
        const wtId = lookups.wtIdByCode.get(String(r.wordTypeCode || ''));
        if (!wtId) continue;
        const vgId = r.verbGroupCode ? lookups.vgIdByCode.get(String(r.verbGroupCode)) ?? null : null;
        await conn.execute(
          `INSERT INTO grammar_compatibility (
             grammar_id, pattern_id, word_type_id, verb_group_id, required_conjugation,
             prefix_ja, suffix_ja, suffix_kana, required_tag, excluded_tag, transitivity_filter,
             following_clause_type, following_clause_hint_vi, transformation_rule_vi,
             exception_notes_vi, example_base_ja, example_transformed_ja
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            grammarId,
            firstPatternId,
            wtId,
            vgId,
            normalizeForm(String(r.requiredConjugation || 'dictionary')),
            String(r.prefixJa || '').slice(0, 60),
            String(r.suffixJa || '').slice(0, 60),
            String(r.suffixKana || r.suffixJa || '').slice(0, 60),
            r.requiredTag ? String(r.requiredTag).slice(0, 64) : null,
            r.excludedTag ? String(r.excludedTag).slice(0, 64) : null,
            r.transitivityFilter === 'transitive' || r.transitivityFilter === 'intransitive' ? r.transitivityFilter : 'any',
            String(r.followingClauseType || 'general_clause').slice(0, 64),
            String(r.followingClauseHintVi || g.followingClauseRuleVi || '').slice(0, 300),
            String(r.transformationRuleVi || '').slice(0, 500),
            r.exceptionNotesVi ? String(r.exceptionNotesVi).slice(0, 300) : null,
            r.exampleBaseJa ? String(r.exampleBaseJa).slice(0, 80) : null,
            r.exampleTransformedJa ? String(r.exampleTransformedJa).slice(0, 120) : null,
          ]
        );
      }
    }

    // Examples
    if (Array.isArray(g.examples) && g.examples.length > 0) {
      for (let ei = 0; ei < g.examples.length; ei++) {
        const ex = g.examples[ei];
        if (!ex?.textJa) continue;
        const hash = crypto.createHash('sha256').update(String(ex.textJa)).digest('hex');
        const readingKana = String(ex.readingKana || ex.textJa);
        const romaji = kanaToRomaji(readingKana);
        await conn.execute(
          `INSERT INTO sentences (canonical_hash, text_ja, reading_kana, romaji, meaning_vi, meaning_en, jlpt_level_id, lesson_id, grammar_id, is_official)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
           ON DUPLICATE KEY UPDATE lesson_id = COALESCE(VALUES(lesson_id), lesson_id), grammar_id = VALUES(grammar_id), meaning_vi = VALUES(meaning_vi)`,
          [hash, ex.textJa, readingKana, romaji, String(ex.meaningVi || ''), ex.meaningEn ?? null, jlptId, lessonId, grammarId]
        );
        const [[sRow]] = await conn.query<RowDataPacket[]>('SELECT id FROM sentences WHERE canonical_hash = ?', [hash]);
        const sentenceId = Number(sRow.id);
        const targetVocabId = ex.targetVocabKanjiOrKana ? lookups.vocabIdByText.get(String(ex.targetVocabKanjiOrKana)) ?? null : null;

        await conn.execute(
          `INSERT INTO grammar_examples (grammar_id, pattern_id, sentence_id, target_vocabulary_id, conjugated_segment_ja, explanation_vi, sort_order)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE conjugated_segment_ja = VALUES(conjugated_segment_ja), explanation_vi = VALUES(explanation_vi)`,
          [
            grammarId,
            firstPatternId,
            sentenceId,
            targetVocabId,
            String(ex.conjugatedSegmentJa || g.titleJa).slice(0, 160),
            String(ex.explanationVi || g.summaryVi || '').slice(0, 500),
            ei + 1,
          ]
        );

        if (Array.isArray(ex.tokens) && ex.tokens.length > 0) {
          await conn.execute('DELETE FROM sentence_words WHERE sentence_id = ?', [sentenceId]);
          for (let ti = 0; ti < ex.tokens.length; ti++) {
            const tok = ex.tokens[ti];
            const tokVocabId = lookups.vocabIdByText.get(String(tok.surfaceJa || '').replace(/[、。]/g, '')) ?? null;
            await conn.execute(
              `INSERT INTO sentence_words (sentence_id, token_order, surface_ja, reading_kana, vocabulary_id, word_type_code, grammatical_role_vi, is_grammar_target)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                sentenceId,
                ti + 1,
                String(tok.surfaceJa || '').slice(0, 120),
                String(tok.readingKana || tok.surfaceJa || '').slice(0, 160),
                tokVocabId,
                String(tok.wordTypeCode || 'other').slice(0, 48),
                String(tok.grammaticalRoleVi || '').slice(0, 200),
                tok.isGrammarTarget ? 1 : 0,
              ]
            );
          }
        }
      }
    }
  }
  return count;
}

async function ingestCompiledArchiveItems(
  conn: mysql.Connection,
  items: CompiledOpenJlptGrammar[],
  sourceId: number,
  sortOffset: number,
  lookups: {
    jlptIdByCode: Map<string, number>;
    lessonIdByCode: Map<string, number>;
    wtIdByCode: Map<string, number>;
    vgIdByCode: Map<string, number>;
  }
): Promise<{ upserted: number; rulesInserted: number; examplesInserted: number }> {
  let upserted = 0;
  let rulesInserted = 0;
  let examplesInserted = 0;

  for (let i = 0; i < items.length; i++) {
    const g = items[i]!;
    const jlptId = lookups.jlptIdByCode.get(g.jlptCode) ?? 1;
    const lessonId = lookups.lessonIdByCode.get(g.lessonCode) ?? lookups.lessonIdByCode.get(`${g.jlptCode}-L01`) ?? null;
    const cleanSlug = g.slug.slice(0, 96);

    await conn.execute(
      `INSERT INTO grammar (
         slug, title_ja, title_romaji, meaning_vi, meaning_en, jlpt_level_id, lesson_id,
         summary_vi, detailed_explanation_vi, nuance_vi, following_clause_rule_vi, exceptions_vi, sort_order, is_official
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
       ON DUPLICATE KEY UPDATE
         title_ja = VALUES(title_ja),
         title_romaji = VALUES(title_romaji),
         meaning_vi = VALUES(meaning_vi),
         meaning_en = VALUES(meaning_en),
         lesson_id = COALESCE(VALUES(lesson_id), lesson_id),
         summary_vi = VALUES(summary_vi),
         detailed_explanation_vi = VALUES(detailed_explanation_vi),
         nuance_vi = VALUES(nuance_vi),
         following_clause_rule_vi = VALUES(following_clause_rule_vi),
         exceptions_vi = VALUES(exceptions_vi)`,
      [
        cleanSlug,
        g.titleJa.slice(0, 200),
        (g.titleRomaji || cleanSlug).slice(0, 200),
        g.meaningVi.slice(0, 300),
        (g.meaningEn || g.meaningVi).slice(0, 300),
        jlptId,
        lessonId,
        g.summaryVi,
        g.detailedExplanationVi,
        g.nuanceVi,
        g.followingClauseRuleVi,
        g.exceptionsVi,
        sortOffset + i,
      ]
    );

    const [[gRow]] = await conn.query<RowDataPacket[]>('SELECT id FROM grammar WHERE slug = ?', [cleanSlug]);
    const grammarId = Number(gRow.id);
    upserted++;

    await conn.execute(
      'INSERT IGNORE INTO data_provenance (entity_type, entity_id, source_id, external_id) VALUES (?, ?, ?, ?)',
      ['grammar', grammarId, sourceId, (g.openJlptId || cleanSlug).slice(0, 128)]
    );

    const mainSuffix = extractMainSuffix(g);
    await conn.execute('DELETE FROM grammar_patterns WHERE grammar_id = ?', [grammarId]);
    const [pRes] = await conn.execute<ResultSetHeader>(
      `INSERT INTO grammar_patterns (grammar_id, pattern_order, formula_ja, formula_vi, connector_ja, connector_kana, notes_vi)
       VALUES (?, 1, ?, ?, ?, ?, ?)`,
      [
        grammarId,
        (g.formation || g.titleJa).slice(0, 250),
        (g.formulaVi || g.meaningVi).slice(0, 300),
        mainSuffix.suffixJa.slice(0, 100),
        mainSuffix.suffixKana.slice(0, 100),
        g.patternNotesVi ? g.patternNotesVi.slice(0, 500) : null,
      ]
    );
    const firstPatternId = Number(pRes.insertId);

    const compatRules = deriveCompatibilityRules(g);
    await conn.execute('DELETE FROM grammar_compatibility WHERE grammar_id = ?', [grammarId]);
    for (const r of compatRules) {
      const wtId = lookups.wtIdByCode.get(r.wordTypeCode);
      if (!wtId) continue;
      const vgId = r.verbGroupCode ? lookups.vgIdByCode.get(r.verbGroupCode) ?? null : null;
      await conn.execute(
        `INSERT INTO grammar_compatibility (
           grammar_id, pattern_id, word_type_id, verb_group_id, required_conjugation,
           prefix_ja, suffix_ja, suffix_kana, required_tag, excluded_tag, transitivity_filter,
           following_clause_type, following_clause_hint_vi, transformation_rule_vi,
           exception_notes_vi, example_base_ja, example_transformed_ja
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, 'any', ?, ?, ?, ?, ?, ?)`,
        [
          grammarId,
          firstPatternId,
          wtId,
          vgId,
          r.requiredConjugation,
          r.prefixJa,
          r.suffixJa,
          r.suffixKana,
          r.followingClauseType,
          r.followingClauseHintVi,
          r.transformationRuleVi,
          r.exceptionNotesVi,
          r.exampleBaseJa,
          r.exampleTransformedJa,
        ]
      );
      rulesInserted++;
    }

    for (let ei = 0; ei < g.examples.length; ei++) {
      const ex = g.examples[ei]!;
      if (!ex.ja) continue;
      const hash = crypto.createHash('sha256').update(ex.ja).digest('hex');
      const readingKana = ex.readingKana || ex.ja;
      const romaji = kanaToRomaji(readingKana);

      await conn.execute(
        `INSERT INTO sentences (canonical_hash, text_ja, reading_kana, romaji, meaning_vi, meaning_en, jlpt_level_id, lesson_id, grammar_id, is_official)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
         ON DUPLICATE KEY UPDATE lesson_id = COALESCE(VALUES(lesson_id), lesson_id), grammar_id = VALUES(grammar_id), meaning_vi = VALUES(meaning_vi)`,
        [hash, ex.ja, readingKana, romaji, ex.meaningVi, ex.en ?? null, jlptId, lessonId, grammarId]
      );
      const [[sRow]] = await conn.query<RowDataPacket[]>('SELECT id FROM sentences WHERE canonical_hash = ?', [hash]);
      const sentenceId = Number(sRow.id);

      await conn.execute(
        `INSERT INTO grammar_examples (grammar_id, pattern_id, sentence_id, target_vocabulary_id, conjugated_segment_ja, explanation_vi, sort_order)
         VALUES (?, ?, ?, NULL, ?, ?, ?)
         ON DUPLICATE KEY UPDATE conjugated_segment_ja = VALUES(conjugated_segment_ja), explanation_vi = VALUES(explanation_vi)`,
        [
          grammarId,
          firstPatternId,
          sentenceId,
          (ex.conjugatedSegmentJa || g.titleJa).slice(0, 160),
          (ex.explanationVi || g.summaryVi).slice(0, 500),
          ei + 1,
        ]
      );
      examplesInserted++;

      const tokens = buildExampleTokens(ex.ja, readingKana, ex.conjugatedSegmentJa, g.titleJa);
      await conn.execute('DELETE FROM sentence_words WHERE sentence_id = ?', [sentenceId]);
      for (let ti = 0; ti < tokens.length; ti++) {
        const tok = tokens[ti]!;
        await conn.execute(
          `INSERT INTO sentence_words (sentence_id, token_order, surface_ja, reading_kana, vocabulary_id, word_type_code, grammatical_role_vi, is_grammar_target)
           VALUES (?, ?, ?, ?, NULL, ?, ?, ?)`,
          [
            sentenceId,
            ti + 1,
            tok.surfaceJa,
            tok.readingKana,
            tok.wordTypeCode,
            tok.grammaticalRoleVi,
            tok.isGrammarTarget ? 1 : 0,
          ]
        );
      }
    }
  }

  return { upserted, rulesInserted, examplesInserted };
}

/** Smoothly rebalance any overcrowded lessons (>15 grammars) into under-populated lessons (<6 grammars) within the same JLPT level */
async function balanceGrammarAcrossAllLessons(conn: mysql.Connection): Promise<number> {
  let moved = 0;
  const [levels] = await conn.query<RowDataPacket[]>('SELECT id, code FROM jlpt_levels ORDER BY sort_order ASC');
  for (const lv of levels) {
    const levelId = Number(lv.id);
    const [lessons] = await conn.query<RowDataPacket[]>(
      `SELECT l.id, l.code, (SELECT COUNT(*) FROM grammar g WHERE g.lesson_id = l.id) AS cnt
       FROM lessons l
       WHERE l.jlpt_level_id = ?
       ORDER BY l.lesson_number ASC`,
      [levelId]
    );
    if (lessons.length === 0) continue;
    const totalG = lessons.reduce((s, l) => s + Number(l.cnt), 0);
    const minTarget = Math.max(4, Math.floor(totalG / lessons.length) - 2);
    const maxCap = Math.ceil(totalG / lessons.length) + 3;

    const counts = new Map(lessons.map((l) => [Number(l.id), Number(l.cnt)]));
    const needy = lessons.filter((l) => Number(l.cnt) < minTarget);
    if (needy.length === 0) continue;

    for (const target of needy) {
      const targetId = Number(target.id);
      while ((counts.get(targetId) ?? 0) < minTarget) {
        // Find the most crowded lesson in this same JLPT level
        let donorId: number | null = null;
        let donorMax = maxCap - 1;
        for (const [lid, c] of counts.entries()) {
          if (lid !== targetId && c > donorMax) {
            donorMax = c;
            donorId = lid;
          }
        }
        if (!donorId) break;
        // Move the highest-sort_order (least core-pinned) grammar item from donor -> target
        const [cand] = await conn.query<RowDataPacket[]>(
          'SELECT id FROM grammar WHERE lesson_id = ? ORDER BY sort_order DESC, id DESC LIMIT 1',
          [donorId]
        );
        if (cand.length === 0) break;
        await conn.execute('UPDATE grammar SET lesson_id = ? WHERE id = ?', [targetId, Number(cand[0]!.id)]);
        counts.set(donorId, (counts.get(donorId) ?? 1) - 1);
        counts.set(targetId, (counts.get(targetId) ?? 0) + 1);
        moved++;
      }
    }
  }
  return moved;
}

async function main() {
  const conn = await mysql.createConnection(DB_CONFIG);
  try {
    await ensureLessonColumns(conn);
    const { openJlptSourceId, mitSourceId } = await ensureOpenJlptSource(conn);

    const [jlptRows] = await conn.query<RowDataPacket[]>('SELECT id, code FROM jlpt_levels');
    const jlptIdByCode = new Map(jlptRows.map((r) => [String(r.code), Number(r.id)]));

    await ensureAll110Lessons(conn, jlptIdByCode);

    const [lessonRows] = await conn.query<RowDataPacket[]>('SELECT id, code, jlpt_level_id FROM lessons');
    const lessonIdByCode = new Map(lessonRows.map((r) => [String(r.code), Number(r.id)]));

    const [wtRows] = await conn.query<RowDataPacket[]>('SELECT id, code FROM word_types');
    const wtIdByCode = new Map(wtRows.map((r) => [String(r.code), Number(r.id)]));

    const [vgRows] = await conn.query<RowDataPacket[]>('SELECT id, code FROM verb_groups');
    const vgIdByCode = new Map(vgRows.map((r) => [String(r.code), Number(r.id)]));

    const [dsRows] = await conn.query<RowDataPacket[]>('SELECT id, code FROM data_sources');
    const dsIdByCode = new Map(dsRows.map((r) => [String(r.code), Number(r.id)]));
    const curatedSourceId = dsIdByCode.get('openjlpt_vnjp') ?? dsIdByCode.get('sakura_curated') ?? openJlptSourceId;

    const [vocabRows] = await conn.query<RowDataPacket[]>('SELECT id, kanji, hiragana FROM vocabulary');
    const vocabIdByText = new Map<string, number>();
    for (const v of vocabRows) {
      if (v.kanji && !vocabIdByText.has(String(v.kanji))) vocabIdByText.set(String(v.kanji), Number(v.id));
      if (!vocabIdByText.has(String(v.hiragana))) vocabIdByText.set(String(v.hiragana), Number(v.id));
    }

    // 1. Ingest Wave 2 curated Vietnamese grammar archive (86 items) if present
    const wave2Upserted = await ingestWave2IfAvailable(conn, {
      jlptIdByCode,
      lessonIdByCode,
      wtIdByCode,
      vgIdByCode,
      vocabIdByText,
      curatedSourceId,
    });

    // 2. Load & ingest compiled OpenJLPT archive (392 items)
    const openJlptArchive = readGzJson<OpenJlptArchive>(OPENJLPT_ARCHIVE_PATH);
    if (!openJlptArchive) {
      throw new Error(`Missing compiled OpenJLPT archive at ${OPENJLPT_ARCHIVE_PATH}`);
    }
    const ojStats = await ingestCompiledArchiveItems(conn, openJlptArchive.items, openJlptSourceId, 400, {
      jlptIdByCode,
      lessonIdByCode,
      wtIdByCode,
      vgIdByCode,
    });

    // 3. Load & ingest compiled MIT JLPT Grammar Cards archive (467 items) if present
    const mitArchive = readGzJson<OpenJlptArchive>(MIT_ARCHIVE_PATH);
    const mitStats = mitArchive?.items?.length
      ? await ingestCompiledArchiveItems(conn, mitArchive.items, mitSourceId, 1000, {
          jlptIdByCode,
          lessonIdByCode,
          wtIdByCode,
          vgIdByCode,
        })
      : { upserted: 0, rulesInserted: 0, examplesInserted: 0 };

    // 4. Smoothly balance grammar across ALL 110 lessons so zero lessons are empty or thin
    const grammarsRebalanced = await balanceGrammarAcrossAllLessons(conn);

    // 5. Apply enrichments to existing DB grammars that lacked nuance_vi / exceptions_vi / detailed_explanation_vi
    let existingEnriched = 0;
    for (const enr of openJlptArchive.enrichments ?? []) {
      const [res] = await conn.execute<ResultSetHeader>(
        `UPDATE grammar
         SET detailed_explanation_vi = ?,
             nuance_vi = ?,
             following_clause_rule_vi = CASE WHEN LENGTH(?) > 10 THEN ? ELSE following_clause_rule_vi END,
             exceptions_vi = ?
         WHERE slug = ?`,
        [
          enr.detailedExplanationVi,
          enr.nuanceVi,
          enr.followingClauseRuleVi,
          enr.followingClauseRuleVi,
          enr.exceptionsVi,
          enr.slug,
        ]
      );
      if (res.affectedRows > 0) existingEnriched++;
    }

    // 6. Apply comprehensive Lesson Study Guides & Key Caveats to ALL 110 lessons
    const lessonGuidesArchive = readGzJson<LessonGuidesArchive>(LESSON_GUIDES_ARCHIVE_PATH);
    let lessonsUpdated = 0;
    if (lessonGuidesArchive?.lessons) {
      for (const lg of lessonGuidesArchive.lessons) {
        const keyCaveatsJson = JSON.stringify({
          objectives: lg.objectives ?? [],
          grammarComparisons: lg.grammarComparisons ?? [],
          commonMistakes: lg.commonMistakes ?? [],
          studyTips: lg.studyTips ?? [],
        });
        const [res] = await conn.execute<ResultSetHeader>(
          `UPDATE lessons
           SET study_notes_vi = ?, key_caveats_json = ?
           WHERE code = ?`,
          [lg.studyNotesVi, keyCaveatsJson, lg.lessonCode]
        );
        if (res.affectedRows > 0) lessonsUpdated++;
      }
    }

    // 7. Sync sentences.lesson_id from grammar.lesson_id
    await conn.execute(`
      UPDATE sentences s
      JOIN grammar g ON g.id = s.grammar_id
      SET s.lesson_id = g.lesson_id
      WHERE g.lesson_id IS NOT NULL
    `);

    // 8. Sync jlpt_levels target counts & offline_packages metadata (v2.5.0)
    const [levels] = await conn.query<RowDataPacket[]>('SELECT id, code FROM jlpt_levels ORDER BY sort_order ASC');
    for (const lv of levels) {
      const levelId = Number(lv.id);
      const code = String(lv.code);
      const [[vRow]] = await conn.query<RowDataPacket[]>('SELECT COUNT(*) AS cnt FROM vocabulary WHERE jlpt_level_id = ? AND is_official = 1', [levelId]);
      const [[kRow]] = await conn.query<RowDataPacket[]>('SELECT COUNT(*) AS cnt FROM kanji WHERE jlpt_level_id = ? AND is_official = 1', [levelId]);
      const [[gRow]] = await conn.query<RowDataPacket[]>('SELECT COUNT(*) AS cnt FROM grammar WHERE jlpt_level_id = ? AND is_official = 1', [levelId]);
      const [[sRow]] = await conn.query<RowDataPacket[]>('SELECT COUNT(*) AS cnt FROM sentences WHERE jlpt_level_id = ? AND is_official = 1', [levelId]);

      const vCount = Number(vRow.cnt);
      const kCount = Number(kRow.cnt);
      const gCount = Number(gRow.cnt);
      const sCount = Number(sRow.cnt);

      await conn.execute(
        'UPDATE jlpt_levels SET target_vocab_count = ?, target_kanji_count = ?, target_grammar_count = ? WHERE id = ?',
        [vCount, kCount, gCount, levelId]
      );

      const sizeBytes = vCount * 380 + kCount * 2200 + gCount * 1900 + sCount * 300;
      const checksum = crypto
        .createHash('sha256')
        .update(`sakura-offline-v2.5.0-full-grammar:${code}:${vCount}:${kCount}:${gCount}:${sCount}`)
        .digest('hex');

      await conn.execute(
        `UPDATE offline_packages
         SET version = '2.5.0', vocab_count = ?, kanji_count = ?, grammar_count = ?, sentence_count = ?,
             size_bytes = ?, checksum_sha256 = ?, updated_at = NOW()
         WHERE jlpt_code = ?`,
        [vCount, kCount, gCount, sCount, sizeBytes, checksum, code]
      );
    }

    // 9. Verification summary
    const [levelSummary] = await conn.query<RowDataPacket[]>(`
      SELECT jl.code AS jlpt,
             COUNT(DISTINCT l.id) AS lessons,
             SUM(CASE WHEN l.study_notes_vi IS NOT NULL THEN 1 ELSE 0 END) AS lessons_with_notes,
             (SELECT COUNT(*) FROM grammar g WHERE g.jlpt_level_id = jl.id) AS total_grammar,
             MIN((SELECT COUNT(*) FROM grammar g WHERE g.lesson_id = l.id)) AS min_g_per_lesson,
             MAX((SELECT COUNT(*) FROM grammar g WHERE g.lesson_id = l.id)) AS max_g_per_lesson,
             MIN((SELECT COUNT(*) FROM vocabulary v WHERE v.lesson_id = l.id)) AS min_v_per_lesson
      FROM jlpt_levels jl
      JOIN lessons l ON l.jlpt_level_id = jl.id
      GROUP BY jl.id, jl.code, jl.sort_order
      ORDER BY jl.sort_order ASC
    `);

    const [[qualityCheck]] = await conn.query<RowDataPacket[]>(`
      SELECT COUNT(*) AS total_grammar,
             SUM(CASE WHEN lesson_id IS NULL THEN 1 ELSE 0 END) AS null_lesson,
             SUM(CASE WHEN nuance_vi IS NULL OR nuance_vi = '' THEN 1 ELSE 0 END) AS missing_nuance,
             SUM(CASE WHEN exceptions_vi IS NULL OR exceptions_vi = '' THEN 1 ELSE 0 END) AS missing_exceptions,
             (SELECT COUNT(DISTINCT grammar_id) FROM grammar_patterns) AS has_patterns,
             (SELECT COUNT(DISTINCT grammar_id) FROM grammar_compatibility) AS has_compat,
             (SELECT COUNT(DISTINCT grammar_id) FROM grammar_examples) AS has_examples
      FROM grammar
    `);

    console.log('✅ FULL GRAMMAR LIBRARIES & 110 LESSON GUIDES COMPILED SUCCESSFULLY:', {
      wave2Upserted,
      openJlptUpserted: ojStats.upserted,
      mitUpserted: mitStats.upserted,
      totalRulesInserted: ojStats.rulesInserted + mitStats.rulesInserted,
      totalExamplesInserted: ojStats.examplesInserted + mitStats.examplesInserted,
      grammarsRebalanced,
      existingEnriched,
      lessonsUpdated,
      qualityCheck,
    });
    console.table(levelSummary);
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error('❌ compileOpenJlptGrammar failed:', err);
  process.exit(1);
});
