import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import { ADMIN_RESOURCES, kanaToRomaji } from '@sakura/shared';
import { executeSql, queryOne, queryRows } from '../../db/pool.js';
import { requireAdmin, requireAuth } from '../../middlewares/auth.middleware.js';
import { adminGenericRouter, getResourceCatalog } from './generic.routes.js';
import { adminGrammarRouter, adminSentencesRouter } from './grammar.routes.js';
import { adminKanjiRouter, adminRadicalsRouter } from './kanji.routes.js';
import { adminReadingPassagesRouter } from './reading.routes.js';
import { adminSentenceValidationRouter } from './sentenceValidation.routes.js';
import { adminVocabularyRouter } from './vocabulary.routes.js';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireAdmin);

// ============================================================================
// 1. OVERVIEW & FULL RESOURCE CATALOG
// ============================================================================
adminRouter.get('/overview', async (_req, res, next) => {
  try {
    const [users, vocab, kanji, grammar, sentences, reading, aiLogs, provenance, resources] = await Promise.all([
      queryOne('SELECT COUNT(*) AS c FROM users'),
      queryOne('SELECT COUNT(*) AS c FROM vocabulary'),
      queryOne('SELECT COUNT(*) AS c FROM kanji'),
      queryOne('SELECT COUNT(*) AS c FROM grammar'),
      queryOne('SELECT COUNT(*) AS c FROM sentences'),
      queryOne('SELECT COUNT(*) AS c FROM reading_passages'),
      queryOne('SELECT COUNT(*) AS c, COALESCE(SUM(estimated_cost_usd), 0) AS total_cost FROM ai_generations'),
      queryOne('SELECT COUNT(*) AS c FROM data_provenance'),
      getResourceCatalog(),
    ]);

    res.json({
      stats: {
        users: Number(users?.c ?? 0),
        vocabulary: Number(vocab?.c ?? 0),
        kanji: Number(kanji?.c ?? 0),
        grammar: Number(grammar?.c ?? 0),
        sentences: Number(sentences?.c ?? 0),
        readingPassages: Number(reading?.c ?? 0),
        aiGenerations: Number(aiLogs?.c ?? 0),
        aiEstimatedCostUsd: Number(aiLogs?.total_cost ?? 0),
        provenanceRecords: Number(provenance?.c ?? 0),
        totalResources: ADMIN_RESOURCES.length,
      },
      resources,
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 2. LOOKUPS FOR ALL FK SELECTORS IN ADMIN FORMS
// ============================================================================
adminRouter.get('/lookups', async (_req, res, next) => {
  try {
    const [jlptLevels, wordTypes, verbGroups, textbooks, lessons, topics, radicals, grammar, dataSources] =
      await Promise.all([
        queryRows('SELECT id, code, name_vi FROM jlpt_levels ORDER BY sort_order ASC'),
        queryRows('SELECT id, code, name_vi, parent_category, color_hex FROM word_types ORDER BY id ASC'),
        queryRows('SELECT id, code, group_number, name_vi FROM verb_groups ORDER BY group_number ASC'),
        queryRows('SELECT id, code, title, jlpt_level_id FROM textbooks ORDER BY sort_order ASC'),
        queryRows(
          `SELECT ls.id, ls.code, ls.lesson_number, ls.title_vi, ls.jlpt_level_id, jl.code AS jlpt_code
           FROM lessons ls JOIN jlpt_levels jl ON jl.id = ls.jlpt_level_id
           ORDER BY jl.sort_order ASC, ls.lesson_number ASC`
        ),
        queryRows('SELECT id, slug, name_vi FROM topics ORDER BY sort_order ASC'),
        queryRows('SELECT id, radical_number, character_ja, name_vi FROM radicals ORDER BY radical_number ASC'),
        queryRows(
          `SELECT g.id, g.slug, g.title_ja, g.meaning_vi, jl.code AS jlpt_code
           FROM grammar g JOIN jlpt_levels jl ON jl.id = g.jlpt_level_id
           ORDER BY jl.sort_order ASC, g.sort_order ASC`
        ),
        queryRows('SELECT id, code, name, license_name FROM data_sources ORDER BY id ASC'),
      ]);

    res.json({
      lookups: {
        jlptLevels: jlptLevels.map((r) => ({ id: Number(r.id), label: `${r.code} – ${r.name_vi}`, code: String(r.code) })),
        wordTypes: wordTypes.map((r) => ({
          id: Number(r.id),
          label: `${r.name_vi} (${r.code})`,
          code: String(r.code),
          colorHex: String(r.color_hex),
        })),
        verbGroups: verbGroups.map((r) => ({ id: Number(r.id), label: `${r.name_vi}`, code: String(r.code) })),
        textbooks: textbooks.map((r) => ({ id: Number(r.id), label: `${r.title} (${r.code})` })),
        lessons: lessons.map((r) => ({
          id: Number(r.id),
          label: `${r.jlpt_code} · Bài ${r.lesson_number}: ${r.title_vi}`,
          jlptCode: String(r.jlpt_code),
        })),
        topics: topics.map((r) => ({ id: Number(r.id), label: String(r.name_vi) })),
        radicals: radicals.map((r) => ({
          id: Number(r.id),
          label: `#${r.radical_number} ${r.character_ja} (${r.name_vi})`,
        })),
        grammar: grammar.map((r) => ({
          id: Number(r.id),
          label: `[${r.jlpt_code}] ${r.title_ja} – ${r.meaning_vi}`,
        })),
        dataSources: dataSources.map((r) => ({
          id: Number(r.id),
          label: `${r.name} (${r.license_name})`,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 2b. LIVE ENTITY SEARCH PICKER FOR HIGH-CARDINALITY FOREIGN KEYS
// ============================================================================
adminRouter.get('/entity-search', async (req, res, next) => {
  try {
    const entity = String(req.query.entity ?? '');
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const exactId = typeof req.query.id === 'string' && /^\d+$/.test(req.query.id) ? Number(req.query.id) : null;
    const limit = Math.min(50, Math.max(1, parseInt(String(req.query.limit ?? '30'), 10) || 30));

    const like = `%${q}%`;
    const isNum = /^\d+$/.test(q);
    let items: Array<{ id: number; label: string; sublabel?: string }> = [];

    switch (entity) {
      case 'users': {
        const rows = exactId
          ? await queryRows('SELECT id, email, display_name, role, plan FROM users WHERE id = ? LIMIT 1', [exactId])
          : q
            ? await queryRows(
                `SELECT id, email, display_name, role, plan FROM users
                 WHERE ${isNum ? 'id = ? OR ' : ''}email LIKE ? OR display_name LIKE ?
                 ORDER BY id DESC LIMIT ?`,
                isNum ? [Number(q), like, like, limit] : [like, like, limit]
              )
            : await queryRows('SELECT id, email, display_name, role, plan FROM users ORDER BY id DESC LIMIT ?', [limit]);
        items = rows.map((r) => ({
          id: Number(r.id),
          label: `#${r.id} · ${r.display_name} (${String(r.role).toUpperCase()}/${r.plan})`,
          sublabel: String(r.email),
        }));
        break;
      }
      case 'vocabulary': {
        const rows = exactId
          ? await queryRows('SELECT id, kanji, hiragana, primary_meaning_vi FROM vocabulary WHERE id = ? LIMIT 1', [exactId])
          : q
            ? await queryRows(
                `SELECT id, kanji, hiragana, primary_meaning_vi FROM vocabulary
                 WHERE ${isNum ? 'id = ? OR ' : ''}kanji LIKE ? OR hiragana LIKE ? OR primary_meaning_vi LIKE ?
                 ORDER BY id ASC LIMIT ?`,
                isNum ? [Number(q), like, like, like, limit] : [like, like, like, limit]
              )
            : await queryRows('SELECT id, kanji, hiragana, primary_meaning_vi FROM vocabulary ORDER BY id DESC LIMIT ?', [limit]);
        items = rows.map((r) => ({
          id: Number(r.id),
          label: `#${r.id} · ${r.kanji ? `${r.kanji} (${r.hiragana})` : r.hiragana}`,
          sublabel: String(r.primary_meaning_vi),
        }));
        break;
      }
      case 'kanji': {
        const rows = exactId
          ? await queryRows('SELECT id, character_ja, han_viet, meaning_vi FROM kanji WHERE id = ? LIMIT 1', [exactId])
          : q
            ? await queryRows(
                `SELECT id, character_ja, han_viet, meaning_vi FROM kanji
                 WHERE ${isNum ? 'id = ? OR ' : ''}character_ja LIKE ? OR han_viet LIKE ? OR meaning_vi LIKE ?
                 ORDER BY id ASC LIMIT ?`,
                isNum ? [Number(q), like, like, like, limit] : [like, like, like, limit]
              )
            : await queryRows('SELECT id, character_ja, han_viet, meaning_vi FROM kanji ORDER BY id DESC LIMIT ?', [limit]);
        items = rows.map((r) => ({
          id: Number(r.id),
          label: `#${r.id} · ${r.character_ja} (${r.han_viet})`,
          sublabel: String(r.meaning_vi),
        }));
        break;
      }
      case 'sentences': {
        const rows = exactId
          ? await queryRows('SELECT id, text_ja, meaning_vi FROM sentences WHERE id = ? LIMIT 1', [exactId])
          : q
            ? await queryRows(
                `SELECT id, text_ja, meaning_vi FROM sentences
                 WHERE ${isNum ? 'id = ? OR ' : ''}text_ja LIKE ? OR meaning_vi LIKE ?
                 ORDER BY id DESC LIMIT ?`,
                isNum ? [Number(q), like, like, limit] : [like, like, limit]
              )
            : await queryRows('SELECT id, text_ja, meaning_vi FROM sentences ORDER BY id DESC LIMIT ?', [limit]);
        items = rows.map((r) => ({
          id: Number(r.id),
          label: `#${r.id} · ${String(r.text_ja).slice(0, 50)}`,
          sublabel: String(r.meaning_vi).slice(0, 70),
        }));
        break;
      }
      case 'audioAssets': {
        const rows = exactId
          ? await queryRows('SELECT id, asset_key, entity_type, text_ja FROM audio_assets WHERE id = ? LIMIT 1', [exactId])
          : q
            ? await queryRows(
                `SELECT id, asset_key, entity_type, text_ja FROM audio_assets
                 WHERE ${isNum ? 'id = ? OR ' : ''}asset_key LIKE ? OR text_ja LIKE ?
                 ORDER BY id DESC LIMIT ?`,
                isNum ? [Number(q), like, like, limit] : [like, like, limit]
              )
            : await queryRows('SELECT id, asset_key, entity_type, text_ja FROM audio_assets ORDER BY id DESC LIMIT ?', [limit]);
        items = rows.map((r) => ({
          id: Number(r.id),
          label: `#${r.id} · ${r.asset_key} (${r.entity_type})`,
          sublabel: String(r.text_ja).slice(0, 60),
        }));
        break;
      }
      case 'imageAssets': {
        const rows = exactId
          ? await queryRows('SELECT id, asset_key, category, title FROM image_assets WHERE id = ? LIMIT 1', [exactId])
          : q
            ? await queryRows(
                `SELECT id, asset_key, category, title FROM image_assets
                 WHERE ${isNum ? 'id = ? OR ' : ''}asset_key LIKE ? OR title LIKE ?
                 ORDER BY id DESC LIMIT ?`,
                isNum ? [Number(q), like, like, limit] : [like, like, limit]
              )
            : await queryRows('SELECT id, asset_key, category, title FROM image_assets ORDER BY id DESC LIMIT ?', [limit]);
        items = rows.map((r) => ({
          id: Number(r.id),
          label: `#${r.id} · ${r.title} (${r.category})`,
          sublabel: String(r.asset_key),
        }));
        break;
      }
      case 'quizQuestions': {
        const rows = exactId
          ? await queryRows('SELECT id, question_type, prompt_ja, correct_answer FROM quiz_questions WHERE id = ? LIMIT 1', [exactId])
          : q
            ? await queryRows(
                `SELECT id, question_type, prompt_ja, correct_answer FROM quiz_questions
                 WHERE ${isNum ? 'id = ? OR ' : ''}prompt_ja LIKE ? OR correct_answer LIKE ?
                 ORDER BY id DESC LIMIT ?`,
                isNum ? [Number(q), like, like, limit] : [like, like, limit]
              )
            : await queryRows('SELECT id, question_type, prompt_ja, correct_answer FROM quiz_questions ORDER BY id DESC LIMIT ?', [limit]);
        items = rows.map((r) => ({
          id: Number(r.id),
          label: `#${r.id} · [${r.question_type}] ${String(r.prompt_ja).slice(0, 45)}`,
          sublabel: `Đáp án: ${r.correct_answer}`,
        }));
        break;
      }
      default:
        res.status(400).json({ error: 'INVALID_ENTITY', message: `Loại thực thể tìm kiếm "${entity}" không hợp lệ.` });
        return;
    }

    res.json({ entity, items });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 3. BACKWARDS-COMPATIBLE USER SHORTCUTS (preserved for existing clients/tests)
// ============================================================================
adminRouter.get('/users', async (_req, res, next) => {
  try {
    const rows = await queryRows(
      'SELECT id, email, display_name, role, plan, target_jlpt, xp, streak_days, is_active, created_at FROM users ORDER BY id DESC LIMIT 100'
    );
    res.json({ users: rows });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/users/:id/plan', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const { plan } = z.object({ plan: z.enum(['FREE', 'PRO']) }).parse(req.body);
    await executeSql('UPDATE users SET plan = ? WHERE id = ?', [plan, id]);
    res.json({ updated: true, userId: id, plan });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 4. SPECIALIZED ADMIN ACTIONS (Rebuild Offline Package & Promote AI Example)
// ============================================================================
adminRouter.post('/offline-packages/:id/rebuild', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const pkg = await queryOne('SELECT * FROM offline_packages WHERE id = ?', [id]);
    if (!pkg) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy gói Offline.' });
      return;
    }
    const jlptCode = String(pkg.jlpt_code);
    const lv = await queryOne('SELECT id FROM jlpt_levels WHERE code = ?', [jlptCode]);
    if (!lv) {
      res.status(400).json({ error: 'INVALID_JLPT', message: `Không tìm thấy cấp độ ${jlptCode}.` });
      return;
    }
    const levelId = Number(lv.id);
    const [vRow, kRow, gRow, sRow] = await Promise.all([
      queryOne('SELECT COUNT(*) AS cnt FROM vocabulary WHERE jlpt_level_id = ? AND is_official = 1', [levelId]),
      queryOne('SELECT COUNT(*) AS cnt FROM kanji WHERE jlpt_level_id = ? AND is_official = 1', [levelId]),
      queryOne('SELECT COUNT(*) AS cnt FROM grammar WHERE jlpt_level_id = ? AND is_official = 1', [levelId]),
      queryOne('SELECT COUNT(*) AS cnt FROM sentences WHERE jlpt_level_id = ? AND is_official = 1', [levelId]),
    ]);
    const vCount = Number(vRow?.cnt ?? 0);
    const kCount = Number(kRow?.cnt ?? 0);
    const gCount = Number(gRow?.cnt ?? 0);
    const sCount = Number(sRow?.cnt ?? 0);
    const sizeBytes = vCount * 380 + kCount * 2200 + gCount * 1600 + sCount * 280;

    // Bump patch version automatically (e.g. 2.1.0 -> 2.1.1)
    const parts = String(pkg.version || '2.1.0').split('.').map((x) => parseInt(x, 10) || 0);
    const nextVersion = `${parts[0] ?? 2}.${parts[1] ?? 1}.${(parts[2] ?? 0) + 1}`;
    const checksum = crypto
      .createHash('sha256')
      .update(`sakura-offline-${nextVersion}:${jlptCode}:${vCount}:${kCount}:${gCount}:${sCount}:${Date.now()}`)
      .digest('hex');

    await executeSql(
      `UPDATE offline_packages
       SET version = ?, vocab_count = ?, kanji_count = ?, grammar_count = ?, sentence_count = ?,
           size_bytes = ?, checksum_sha256 = ?, updated_at = NOW()
       WHERE id = ?`,
      [nextVersion, vCount, kCount, gCount, sCount, sizeBytes, checksum, id]
    );
    const updated = await queryOne('SELECT * FROM offline_packages WHERE id = ?', [id]);
    res.json({ rebuilt: true, item: updated });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/ai-generations/:id/promote', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const log = await queryOne('SELECT * FROM ai_generations WHERE id = ?', [id]);
    if (!log) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Không tìm thấy bản ghi AI.' });
      return;
    }

    let parsed: Record<string, unknown> = {};
    try {
      parsed =
        typeof log.response_json === 'string'
          ? JSON.parse(log.response_json)
          : ((log.response_json as Record<string, unknown>) ?? {});
    } catch {
      parsed = {};
    }

    const examples = Array.isArray(parsed.examples) ? (parsed.examples as Array<Record<string, unknown>>) : [];
    const first = examples[0];
    const body = z
      .object({
        textJa: z.string().trim().min(1).optional(),
        readingKana: z.string().trim().min(1).optional(),
        meaningVi: z.string().trim().min(1).optional(),
      })
      .parse(req.body ?? {});

    const textJa = body.textJa || (first?.sentenceJa ? String(first.sentenceJa) : '');
    const readingKana = body.readingKana || (first?.readingKana ? String(first.readingKana) : textJa);
    const meaningVi = body.meaningVi || (first?.meaningVi ? String(first.meaningVi) : '');

    if (!textJa || !meaningVi) {
      res.status(400).json({
        error: 'NO_PROMOTABLE_SENTENCE',
        message: 'Bản ghi AI này không có câu ví dụ hợp lệ để duyệt lên kho câu chính thức.',
      });
      return;
    }

    const lv = await queryOne('SELECT id FROM jlpt_levels WHERE code = ?', [String(log.jlpt_code || 'N5')]);
    const jlptLevelId = Number(lv?.id ?? 1);
    const hash = crypto.createHash('sha256').update(textJa).digest('hex');
    const romaji = kanaToRomaji(readingKana);

    const insertRes = await executeSql(
      `INSERT INTO sentences (canonical_hash, text_ja, reading_kana, romaji, meaning_vi, jlpt_level_id, grammar_id, is_official)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)
       ON DUPLICATE KEY UPDATE meaning_vi = VALUES(meaning_vi), is_official = 1`,
      [hash, textJa, readingKana, romaji, meaningVi, jlptLevelId, log.grammar_id ?? null]
    );
    await executeSql('UPDATE ai_generations SET is_official = 1 WHERE id = ?', [id]);

    res.json({
      promoted: true,
      aiGenerationId: id,
      sentenceId: Number(insertRes.insertId) || null,
      textJa,
      meaningVi,
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 5. BESPOKE FULL-DETAIL CRUD ROUTERS (with nested children)
// ============================================================================
adminRouter.use('/vocabulary', adminVocabularyRouter);
adminRouter.use('/kanji', adminKanjiRouter);
adminRouter.use('/radicals', adminRadicalsRouter);
adminRouter.use('/grammar', adminGrammarRouter);
adminRouter.use('/sentences', adminSentencesRouter);
adminRouter.use('/reading-passages', adminReadingPassagesRouter);
adminRouter.use('/sentence-validation', adminSentenceValidationRouter);

// ============================================================================
// 6. REGISTRY-DRIVEN FULL CRUD FOR ALL OTHER 28 SYSTEM RESOURCES
// ============================================================================
adminRouter.use('/r', adminGenericRouter);
