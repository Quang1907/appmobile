import { kanaToRomaji, katakanaToHiragana, normalizeJapaneseInput } from '@sakura/shared';
import { Router } from 'express';
import { z } from 'zod';
import { queryRows } from '../db/pool.js';
import { optionalAuth } from '../middleware/auth.js';
import { recordSkillAttempt } from '../services/progressService.js';

export const audioRouter = Router();

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i += 1) dp[i]![0] = i;
  for (let j = 0; j <= n; j += 1) dp[0]![j] = j;
  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i]![j] = Math.min(dp[i - 1]![j]! + 1, dp[i]![j - 1]! + 1, dp[i - 1]![j - 1]! + cost);
    }
  }
  return dp[m]![n]!;
}

audioRouter.get('/listening-drills', async (req, res, next) => {
  try {
    const jlpt = typeof req.query.jlpt === 'string' && ['N5', 'N4', 'N3', 'N2', 'N1'].includes(req.query.jlpt.toUpperCase())
      ? req.query.jlpt.toUpperCase()
      : null;

    const params: unknown[] = [];
    const where = jlpt ? 'WHERE jl.code = ?' : '';
    if (jlpt) params.push(jlpt);

    const sentences = await queryRows(
      `SELECT s.id, s.text_ja, s.reading_kana, s.romaji, s.meaning_vi, jl.code AS jlpt_code, g.title_ja AS grammar_title_ja
       FROM sentences s
       JOIN jlpt_levels jl ON jl.id = s.jlpt_level_id
       LEFT JOIN grammar g ON g.id = s.grammar_id
       ${where}
       ORDER BY jl.sort_order ASC, s.id ASC
       LIMIT 20`,
      params
    );

    const drills = await Promise.all(
      sentences.map(async (s) => {
        const tokens = await queryRows(
          'SELECT surface_ja, reading_kana, is_grammar_target FROM sentence_words WHERE sentence_id = ? ORDER BY token_order ASC',
          [s.id]
        );
        const blankToken = tokens.find((t) => t.is_grammar_target) ?? tokens[Math.floor(tokens.length / 2)] ?? null;
        return {
          id: Number(s.id),
          textJa: s.text_ja,
          readingKana: s.reading_kana,
          romaji: s.romaji,
          meaningVi: s.meaning_vi,
          jlptCode: s.jlpt_code,
          grammarTitleJa: s.grammar_title_ja,
          blankAnswer: blankToken ? String(blankToken.surface_ja).replace(/[、。]/g, '') : String(s.text_ja),
          blankAnswerKana: blankToken ? String(blankToken.reading_kana).replace(/[、。]/g, '') : String(s.reading_kana),
          maskedTextJa: blankToken
            ? String(s.text_ja).replace(String(blankToken.surface_ja).replace(/[、。]/g, ''), '（　　　）')
            : '（　　　）',
        };
      })
    );

    res.json({ drills });
  } catch (err) {
    next(err);
  }
});

audioRouter.post('/pronunciation-check', optionalAuth, async (req, res, next) => {
  try {
    const body = z
      .object({
        targetJa: z.string().min(1),
        targetKana: z.string().min(1),
        spokenText: z.string().min(1),
        sentenceId: z.number().int().positive().optional(),
      })
      .parse(req.body);

    const normTargetJa = normalizeJapaneseInput(katakanaToHiragana(body.targetJa));
    const normTargetKana = normalizeJapaneseInput(katakanaToHiragana(body.targetKana));
    const normSpoken = normalizeJapaneseInput(katakanaToHiragana(body.spokenText));

    const romTarget = kanaToRomaji(normTargetKana).replace(/\s+/g, '');
    const romSpoken = kanaToRomaji(normSpoken).replace(/\s+/g, '');

    const dJa = levenshtein(normTargetJa, normSpoken);
    const dKana = levenshtein(normTargetKana, normSpoken);
    const dRom = levenshtein(romTarget, romSpoken);

    const sJa = 1 - dJa / Math.max(1, normTargetJa.length, normSpoken.length);
    const sKana = 1 - dKana / Math.max(1, normTargetKana.length, normSpoken.length);
    const sRom = 1 - dRom / Math.max(1, romTarget.length, romSpoken.length);

    const score = Math.max(0, Math.min(100, Math.round(Math.max(sJa, sKana, sRom) * 100)));
    const passed = score >= 72;

    const feedbackVi =
      score >= 90
        ? `Phát âm chuẩn bản xứ (${score}/100)! Ngữ điệu rõ ràng và chính xác.`
        : passed
          ? `Phát âm tốt (${score}/100)! Chú ý kéo rõ trường âm và ngắt âm っ để tự nhiên hơn.`
          : `Độ khớp hiện đạt ${score}/100. Hãy nghe lại tốc độ 0.75x và đọc rõ từng âm tiết: "${body.targetKana}".`;

    let xpEarned = 0;
    if (req.user) {
      const outcome = await recordSkillAttempt({
        userId: req.user.id,
        skillDomain: 'speaking',
        itemId: body.sentenceId ?? null,
        isCorrect: passed,
        quality: score >= 90 ? 5 : passed ? 4 : 1,
        activityType: 'pronunciation_practice',
        metadata: { score, targetJa: body.targetJa, spokenText: body.spokenText },
      });
      xpEarned = outcome.xpEarned;
    }

    res.json({
      score,
      passed,
      targetJa: body.targetJa,
      targetKana: body.targetKana,
      spokenText: body.spokenText,
      feedbackVi,
      xpEarned,
    });
  } catch (err) {
    next(err);
  }
});
