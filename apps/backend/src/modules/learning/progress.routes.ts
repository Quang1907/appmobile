import { CHIBI_ACCESSORIES, CHIBI_CHARACTERS, CHIBI_OUTFITS, type SkillDomain } from '@sakura/shared';
import { Router } from 'express';
import { z } from 'zod';
import { queryOne, queryRows } from '../../db/pool.js';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { recordSkillAttempt } from './progress.service.js';

export const progressRouter = Router();

const ALL_DOMAINS: SkillDomain[] = [
  'vocabulary', 'kanji', 'grammar', 'conjugation', 'sentence',
  'listening', 'speaking', 'reading', 'writing',
];

progressRouter.get('/summary', requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const [user, skillRows, weakVocab, weakKanji, weakGrammar, dueReviewRow, recentHistory, chibiRows] = await Promise.all([
      queryOne('SELECT xp, streak_days, target_jlpt, plan, chibi_character, chibi_outfit, chibi_accessory FROM users WHERE id = ?', [userId]),
      queryRows(
        `SELECT skill_domain, SUM(total_studied) AS studied, SUM(total_mastered) AS mastered,
                SUM(correct_count) AS correct_cnt, SUM(wrong_count) AS wrong_cnt, SUM(study_minutes) AS minutes
         FROM learning_progress WHERE user_id = ? GROUP BY skill_domain`,
        [userId]
      ),
      queryRows(
        `SELECT v.id, v.kanji, v.hiragana, v.primary_meaning_vi, vp.wrong_count, vp.correct_count, vp.status
         FROM vocabulary_progress vp JOIN vocabulary v ON v.id = vp.vocabulary_id
         WHERE vp.user_id = ? AND (vp.wrong_count > 0 OR vp.status != 'mastered')
         ORDER BY vp.wrong_count DESC, vp.updated_at DESC LIMIT 10`,
        [userId]
      ),
      queryRows(
        `SELECT k.id, k.character_ja, k.han_viet, k.meaning_vi, kp.wrong_count, kp.best_writing_score, kp.status
         FROM kanji_progress kp JOIN kanji k ON k.id = kp.kanji_id
         WHERE kp.user_id = ? AND (kp.wrong_count > 0 OR kp.status != 'mastered')
         ORDER BY kp.wrong_count DESC LIMIT 10`,
        [userId]
      ),
      queryRows(
        `SELECT g.id, g.title_ja, g.meaning_vi, gp.wrong_count, gp.sentences_built, gp.status
         FROM grammar_progress gp JOIN grammar g ON g.id = gp.grammar_id
         WHERE gp.user_id = ? AND (gp.wrong_count > 0 OR gp.status != 'mastered')
         ORDER BY gp.wrong_count DESC LIMIT 10`,
        [userId]
      ),
      queryOne('SELECT COUNT(*) AS due_count FROM review_queue WHERE user_id = ? AND next_review_at <= NOW()', [userId]),
      queryRows(
        'SELECT id, activity_type, skill_domain, xp_earned, is_success, created_at FROM learning_history WHERE user_id = ? ORDER BY created_at DESC LIMIT 15',
        [userId]
      ),
      queryRows(
        'SELECT item_code, category, name_vi, role_vi, description_vi, unlock_xp, badge_color FROM chibi_items WHERE is_active = 1 ORDER BY sort_order ASC, id ASC'
      ).catch(() => []),
    ]);

    const xp = Number(user?.xp ?? 0);
    const dbChars = chibiRows.filter((r) => r.category === 'character').map((r) => ({
      id: String(r.item_code),
      nameVi: String(r.name_vi),
      roleVi: String(r.role_vi ?? r.description_vi ?? ''),
      unlockXp: Number(r.unlock_xp ?? 0),
    }));
    const dbOutfits = chibiRows.filter((r) => r.category === 'outfit').map((r) => ({
      id: String(r.item_code),
      nameVi: String(r.name_vi),
      descriptionVi: String(r.description_vi ?? ''),
      unlockXp: Number(r.unlock_xp ?? 0),
      badgeColor: String(r.badge_color ?? '#FF8FAB'),
    }));
    const dbAccessories = chibiRows.filter((r) => r.category === 'accessory').map((r) => ({
      id: String(r.item_code),
      nameVi: String(r.name_vi),
      descriptionVi: String(r.description_vi ?? ''),
      unlockXp: Number(r.unlock_xp ?? 0),
      badgeColor: String(r.badge_color ?? '#F472B6'),
    }));

    const charsSource = dbChars.length > 0 ? dbChars : CHIBI_CHARACTERS;
    const outfitsSource = dbOutfits.length > 0 ? dbOutfits : CHIBI_OUTFITS;
    const accessoriesSource = dbAccessories.length > 0 ? dbAccessories : CHIBI_ACCESSORIES;

    const byDomain = new Map(skillRows.map((r) => [String(r.skill_domain), r]));
    const skills = ALL_DOMAINS.map((domain) => {
      const r = byDomain.get(domain);
      const c = Number(r?.correct_cnt ?? 0);
      const w = Number(r?.wrong_cnt ?? 0);
      return {
        domain,
        studied: Number(r?.studied ?? 0),
        mastered: Number(r?.mastered ?? 0),
        correctCount: c,
        wrongCount: w,
        accuracy: c + w > 0 ? Math.round((c / (c + w)) * 100) : 0,
        studyMinutes: Number(r?.minutes ?? 0),
      };
    });

    const totalCorrect = skills.reduce((a, s) => a + s.correctCount, 0);
    const totalWrong = skills.reduce((a, s) => a + s.wrongCount, 0);

    res.json({
      overview: {
        xp,
        streakDays: Number(user?.streak_days ?? 0),
        targetJlpt: user?.target_jlpt ?? 'N5',
        plan: user?.plan ?? 'FREE',
        overallAccuracy: totalCorrect + totalWrong > 0 ? Math.round((totalCorrect / (totalCorrect + totalWrong)) * 100) : 100,
        totalAttempts: totalCorrect + totalWrong,
        dueReviewCount: Number(dueReviewRow?.due_count ?? 0),
      },
      skills,
      weakItems: {
        vocabulary: weakVocab,
        kanji: weakKanji,
        grammar: weakGrammar,
      },
      chibiWardrobe: {
        selectedCharacter: user?.chibi_character ?? 'sakura_guide',
        selectedOutfit: user?.chibi_outfit ?? 'sakura_kimono',
        selectedAccessory: user?.chibi_accessory ?? 'sakura_hairpin',
        characters: charsSource.map((c) => ({ ...c, unlocked: xp >= c.unlockXp })),
        outfits: outfitsSource.map((o) => ({ ...o, unlocked: xp >= o.unlockXp })),
        accessories: accessoriesSource.map((a) => ({ ...a, unlocked: xp >= a.unlockXp })),
      },
      recentHistory,
    });
  } catch (err) {
    next(err);
  }
});

progressRouter.post('/record', requireAuth, async (req, res, next) => {
  try {
    const body = z
      .object({
        skillDomain: z.enum(['kanji', 'vocabulary', 'grammar', 'conjugation', 'sentence', 'listening', 'speaking', 'reading', 'writing']),
        itemId: z.number().int().positive().nullable().optional(),
        isCorrect: z.boolean(),
        quality: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]).optional(),
        durationSeconds: z.number().int().min(1).max(3600).optional().default(20),
        activityType: z.string().min(2).max(64).default('practice'),
        metadata: z.record(z.unknown()).optional(),
      })
      .parse(req.body);

    const outcome = await recordSkillAttempt({
      userId: req.user!.id,
      skillDomain: body.skillDomain,
      itemId: body.itemId ?? null,
      isCorrect: body.isCorrect,
      quality: body.quality,
      durationSeconds: body.durationSeconds,
      activityType: body.activityType,
      metadata: body.metadata,
    });

    res.json({ recorded: true, ...outcome });
  } catch (err) {
    next(err);
  }
});
