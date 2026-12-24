import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { executeSql, pool, queryOne, queryRows } from '../../db/pool.js';
import type { GrammarUpsertInput, SentenceUpsertInput } from './grammar.types.js';

export async function findGrammarById(id: number) {
  return queryOne(
    `SELECT g.*, jl.code AS jlpt_code, ls.lesson_number, ls.title_vi AS lesson_title_vi
     FROM grammar g
     JOIN jlpt_levels jl ON jl.id = g.jlpt_level_id
     LEFT JOIN lessons ls ON ls.id = g.lesson_id
     WHERE g.id = ?`,
    [id]
  );
}

export async function findGrammarChildren(id: number) {
  return Promise.all([
    queryRows(
      'SELECT id, pattern_order, formula_ja, formula_vi, connector_ja, connector_kana, notes_vi FROM grammar_patterns WHERE grammar_id = ? ORDER BY pattern_order ASC',
      [id]
    ),
    queryRows(
      `SELECT gc.*, gp.pattern_order, wt.code AS word_type_code, wt.name_vi AS word_type_name_vi,
              vg.code AS verb_group_code, vg.name_vi AS verb_group_name_vi
       FROM grammar_compatibility gc
       LEFT JOIN grammar_patterns gp ON gp.id = gc.pattern_id
       JOIN word_types wt ON wt.id = gc.word_type_id
       LEFT JOIN verb_groups vg ON vg.id = gc.verb_group_id
       WHERE gc.grammar_id = ? ORDER BY gc.id ASC`,
      [id]
    ),
    queryRows(
      `SELECT ge.id, ge.pattern_id, gp.pattern_order, ge.sentence_id, ge.target_vocabulary_id,
              ge.conjugated_segment_ja, ge.explanation_vi, ge.sort_order,
              s.text_ja, s.meaning_vi
       FROM grammar_examples ge
       LEFT JOIN grammar_patterns gp ON gp.id = ge.pattern_id
       JOIN sentences s ON s.id = ge.sentence_id
       WHERE ge.grammar_id = ? ORDER BY ge.sort_order ASC`,
      [id]
    ),
  ]);
}

export async function findGrammarPaginated(
  whereClause: string,
  params: unknown[],
  limit: number,
  offset: number
) {
  return Promise.all([
    queryOne(
      `SELECT COUNT(*) AS total FROM grammar g JOIN jlpt_levels jl ON jl.id = g.jlpt_level_id ${whereClause}`,
      params
    ),
    queryRows(
      `SELECT g.id, g.slug, g.title_ja, g.title_romaji, g.meaning_vi, g.jlpt_level_id, jl.code AS jlpt_code,
              g.lesson_id, ls.lesson_number, g.sort_order, g.is_official,
              (SELECT COUNT(*) FROM grammar_patterns gp WHERE gp.grammar_id = g.id) AS pattern_count,
              (SELECT COUNT(*) FROM grammar_compatibility gc WHERE gc.grammar_id = g.id) AS rule_count,
              (SELECT COUNT(*) FROM grammar_examples ge WHERE ge.grammar_id = g.id) AS example_count
       FROM grammar g
       JOIN jlpt_levels jl ON jl.id = g.jlpt_level_id
       LEFT JOIN lessons ls ON ls.id = g.lesson_id
       ${whereClause}
       ORDER BY jl.sort_order ASC, g.sort_order ASC, g.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    ),
  ]);
}

export async function grammarExists(id: number): Promise<boolean> {
  const row = await queryOne('SELECT id FROM grammar WHERE id = ?', [id]);
  return Boolean(row);
}

async function syncGrammarChildren(
  conn: PoolConnection,
  grammarId: number,
  data: GrammarUpsertInput
) {
  const patternIdByOrder = new Map<number, number>();
  let firstPatternId: number | null = null;

  if (data.patterns !== undefined) {
    await conn.execute('DELETE FROM grammar_patterns WHERE grammar_id = ?', [grammarId]);
    for (let i = 0; i < data.patterns.length; i++) {
      const p = data.patterns[i]!;
      const ord = p.patternOrder ?? i + 1;
      const [pRes] = await conn.execute<ResultSetHeader>(
        `INSERT INTO grammar_patterns (grammar_id, pattern_order, formula_ja, formula_vi, connector_ja, connector_kana, notes_vi)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [grammarId, ord, p.formulaJa, p.formulaVi, p.connectorJa, p.connectorKana, p.notesVi ?? null]
      );
      const pid = Number(pRes.insertId);
      patternIdByOrder.set(ord, pid);
      if (i === 0) firstPatternId = pid;
    }
  } else {
    const [existingPatterns] = await conn.query<RowDataPacket[]>(
      'SELECT id, pattern_order FROM grammar_patterns WHERE grammar_id = ? ORDER BY pattern_order ASC',
      [grammarId]
    );
    for (let i = 0; i < existingPatterns.length; i++) {
      const ep = existingPatterns[i]!;
      const pid = Number(ep.id);
      patternIdByOrder.set(Number(ep.pattern_order), pid);
      if (i === 0) firstPatternId = pid;
    }
  }

  if (data.compatibilityRules !== undefined) {
    await conn.execute('DELETE FROM grammar_compatibility WHERE grammar_id = ?', [grammarId]);
    for (const r of data.compatibilityRules) {
      const linkedPatternId =
        (r.patternOrder ? patternIdByOrder.get(r.patternOrder) : null) ?? firstPatternId;
      await conn.execute(
        `INSERT INTO grammar_compatibility (
           grammar_id, pattern_id, word_type_id, verb_group_id, required_conjugation,
           prefix_ja, suffix_ja, suffix_kana, required_tag, excluded_tag, transitivity_filter,
           following_clause_type, following_clause_hint_vi, transformation_rule_vi,
           exception_notes_vi, example_base_ja, example_transformed_ja
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          grammarId,
          linkedPatternId,
          r.wordTypeId,
          r.verbGroupId ?? null,
          r.requiredConjugation,
          r.prefixJa || '',
          r.suffixJa || '',
          r.suffixKana || r.suffixJa || '',
          r.requiredTag || null,
          r.excludedTag || null,
          r.transitivityFilter,
          r.followingClauseType || 'action_clause',
          r.followingClauseHintVi,
          r.transformationRuleVi,
          r.exceptionNotesVi || null,
          r.exampleBaseJa || null,
          r.exampleTransformedJa || null,
        ]
      );
    }
  }

  if (data.examples !== undefined) {
    await conn.execute('DELETE FROM grammar_examples WHERE grammar_id = ?', [grammarId]);
    for (let i = 0; i < data.examples.length; i++) {
      const ex = data.examples[i]!;
      const linkedPatternId =
        (ex.patternOrder ? patternIdByOrder.get(ex.patternOrder) : null) ?? firstPatternId;
      await conn.execute(
        `INSERT IGNORE INTO grammar_examples (grammar_id, pattern_id, sentence_id, target_vocabulary_id, conjugated_segment_ja, explanation_vi, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          grammarId,
          linkedPatternId,
          ex.sentenceId,
          ex.targetVocabularyId ?? null,
          ex.conjugatedSegmentJa,
          ex.explanationVi,
          ex.sortOrder ?? i + 1,
        ]
      );
    }
  }
}

export async function insertGrammarWithChildren(data: GrammarUpsertInput): Promise<number> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [result] = await conn.execute<ResultSetHeader>(
      `INSERT INTO grammar (
         slug, title_ja, title_romaji, meaning_vi, meaning_en, jlpt_level_id, lesson_id, audio_asset_id,
         summary_vi, detailed_explanation_vi, nuance_vi, following_clause_rule_vi, exceptions_vi, sort_order, is_official
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.slug,
        data.titleJa,
        data.titleRomaji,
        data.meaningVi,
        data.meaningEn || data.meaningVi,
        data.jlptLevelId,
        data.lessonId ?? null,
        data.audioAssetId ?? null,
        data.summaryVi,
        data.detailedExplanationVi,
        data.nuanceVi ?? null,
        data.followingClauseRuleVi,
        data.exceptionsVi ?? null,
        data.sortOrder,
        data.isOfficial ? 1 : 0,
      ]
    );
    const newId = Number(result.insertId);
    await syncGrammarChildren(conn, newId, data);
    await conn.commit();
    return newId;
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export async function updateGrammarWithChildren(
  id: number,
  data: GrammarUpsertInput
): Promise<void> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute(
      `UPDATE grammar
       SET slug = ?, title_ja = ?, title_romaji = ?, meaning_vi = ?, meaning_en = ?,
           jlpt_level_id = ?, lesson_id = ?, audio_asset_id = ?, summary_vi = ?, detailed_explanation_vi = ?,
           nuance_vi = ?, following_clause_rule_vi = ?, exceptions_vi = ?, sort_order = ?, is_official = ?
       WHERE id = ?`,
      [
        data.slug,
        data.titleJa,
        data.titleRomaji,
        data.meaningVi,
        data.meaningEn || data.meaningVi,
        data.jlptLevelId,
        data.lessonId ?? null,
        data.audioAssetId ?? null,
        data.summaryVi,
        data.detailedExplanationVi,
        data.nuanceVi ?? null,
        data.followingClauseRuleVi,
        data.exceptionsVi ?? null,
        data.sortOrder,
        data.isOfficial ? 1 : 0,
        id,
      ]
    );
    await syncGrammarChildren(conn, id, data);
    await conn.commit();
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export async function deleteGrammarById(id: number): Promise<number> {
  const result = await executeSql('DELETE FROM grammar WHERE id = ?', [id]);
  return result.affectedRows;
}

// Sentences CRUD
export async function findSentenceById(id: number) {
  return queryOne(
    `SELECT s.*, jl.code AS jlpt_code, g.title_ja AS grammar_title_ja, ls.lesson_number
     FROM sentences s
     JOIN jlpt_levels jl ON jl.id = s.jlpt_level_id
     LEFT JOIN grammar g ON g.id = s.grammar_id
     LEFT JOIN lessons ls ON ls.id = s.lesson_id
     WHERE s.id = ?`,
    [id]
  );
}

export async function findSentenceTokens(id: number) {
  return queryRows(
    'SELECT id, token_order, surface_ja, reading_kana, vocabulary_id, word_type_code, grammatical_role_vi, is_grammar_target FROM sentence_words WHERE sentence_id = ? ORDER BY token_order ASC',
    [id]
  );
}

export async function findSentencesPaginated(
  whereClause: string,
  params: unknown[],
  limit: number,
  offset: number
) {
  return Promise.all([
    queryOne(
      `SELECT COUNT(*) AS total FROM sentences s JOIN jlpt_levels jl ON jl.id = s.jlpt_level_id ${whereClause}`,
      params
    ),
    queryRows(
      `SELECT s.id, s.text_ja, s.reading_kana, s.romaji, s.meaning_vi, s.meaning_en,
              s.jlpt_level_id, jl.code AS jlpt_code, s.lesson_id, s.grammar_id, g.title_ja AS grammar_title_ja,
              s.is_official, (SELECT COUNT(*) FROM sentence_words sw WHERE sw.sentence_id = s.id) AS token_count
       FROM sentences s
       JOIN jlpt_levels jl ON jl.id = s.jlpt_level_id
       LEFT JOIN grammar g ON g.id = s.grammar_id
       ${whereClause}
       ORDER BY s.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    ),
  ]);
}

export async function sentenceExists(id: number): Promise<boolean> {
  const row = await queryOne('SELECT id FROM sentences WHERE id = ?', [id]);
  return Boolean(row);
}

export async function insertSentenceWithTokens(
  data: SentenceUpsertInput,
  hash: string,
  romaji: string
): Promise<number> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [result] = await conn.execute<ResultSetHeader>(
      `INSERT INTO sentences (canonical_hash, text_ja, reading_kana, romaji, meaning_vi, meaning_en, jlpt_level_id, lesson_id, grammar_id, audio_asset_id, is_official)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        hash,
        data.textJa,
        data.readingKana,
        romaji,
        data.meaningVi,
        data.meaningEn ?? null,
        data.jlptLevelId,
        data.lessonId ?? null,
        data.grammarId ?? null,
        data.audioAssetId ?? null,
        data.isOfficial ? 1 : 0,
      ]
    );
    const newId = Number(result.insertId);
    if (data.tokens && data.tokens.length > 0) {
      for (let i = 0; i < data.tokens.length; i++) {
        const t = data.tokens[i]!;
        await conn.execute(
          `INSERT INTO sentence_words (sentence_id, token_order, surface_ja, reading_kana, vocabulary_id, word_type_code, grammatical_role_vi, is_grammar_target)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            newId,
            t.tokenOrder ?? i + 1,
            t.surfaceJa,
            t.readingKana,
            t.vocabularyId ?? null,
            t.wordTypeCode || 'noun_common',
            t.grammaticalRoleVi,
            t.isGrammarTarget ? 1 : 0,
          ]
        );
      }
    }
    await conn.commit();
    return newId;
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export async function updateSentenceWithTokens(
  id: number,
  data: SentenceUpsertInput,
  hash: string,
  romaji: string
): Promise<void> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute(
      `UPDATE sentences
       SET canonical_hash = ?, text_ja = ?, reading_kana = ?, romaji = ?, meaning_vi = ?, meaning_en = ?,
           jlpt_level_id = ?, lesson_id = ?, grammar_id = ?, audio_asset_id = ?, is_official = ?
       WHERE id = ?`,
      [
        hash,
        data.textJa,
        data.readingKana,
        romaji,
        data.meaningVi,
        data.meaningEn ?? null,
        data.jlptLevelId,
        data.lessonId ?? null,
        data.grammarId ?? null,
        data.audioAssetId ?? null,
        data.isOfficial ? 1 : 0,
        id,
      ]
    );
    if (data.tokens !== undefined) {
      await conn.execute('DELETE FROM sentence_words WHERE sentence_id = ?', [id]);
      for (let i = 0; i < data.tokens.length; i++) {
        const t = data.tokens[i]!;
        await conn.execute(
          `INSERT INTO sentence_words (sentence_id, token_order, surface_ja, reading_kana, vocabulary_id, word_type_code, grammatical_role_vi, is_grammar_target)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            t.tokenOrder ?? i + 1,
            t.surfaceJa,
            t.readingKana,
            t.vocabularyId ?? null,
            t.wordTypeCode || 'noun_common',
            t.grammaticalRoleVi,
            t.isGrammarTarget ? 1 : 0,
          ]
        );
      }
    }
    await conn.commit();
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export async function deleteSentenceById(id: number): Promise<number> {
  const result = await executeSql('DELETE FROM sentences WHERE id = ?', [id]);
  return result.affectedRows;
}
