import { CHIBI_ACCESSORIES, CHIBI_CHARACTERS, CHIBI_OUTFITS, type SkillDomain } from '@sakura/shared';
import type { NextFunction, Request, Response } from 'express';
import { progressRepository } from './progress.repository.js';
import { recordSkillAttempt } from './progress.service.js';
import { RecordProgressSchema } from './progress.types.js';

const ALL_DOMAINS: SkillDomain[] = [
  'vocabulary', 'kanji', 'grammar', 'conjugation', 'sentence',
  'listening', 'speaking', 'reading', 'writing',
];

export const progressController = {
  async summary(req: Request, res: Response, next: NextFunction) {
    try {
      const { user, skillRows, weakVocab, weakKanji, weakGrammar, dueReviewRow, recentHistory, chibiRows } =
        await progressRepository.findSummaryData(req.user!.id);

      const xp = Number(user?.xp ?? 0);
      const dbChars = chibiRows
        .filter((r) => r.category === 'character')
        .map((r) => ({
          id: String(r.item_code),
          nameVi: String(r.name_vi),
          roleVi: String(r.role_vi ?? r.description_vi ?? ''),
          unlockXp: Number(r.unlock_xp ?? 0),
        }));
      const dbOutfits = chibiRows
        .filter((r) => r.category === 'outfit')
        .map((r) => ({
          id: String(r.item_code),
          nameVi: String(r.name_vi),
          descriptionVi: String(r.description_vi ?? ''),
          unlockXp: Number(r.unlock_xp ?? 0),
          badgeColor: String(r.badge_color ?? '#FF8FAB'),
        }));
      const dbAccessories = chibiRows
        .filter((r) => r.category === 'accessory')
        .map((r) => ({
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
          overallAccuracy:
            totalCorrect + totalWrong > 0 ? Math.round((totalCorrect / (totalCorrect + totalWrong)) * 100) : 100,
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
  },

  async record(req: Request, res: Response, next: NextFunction) {
    try {
      const body = RecordProgressSchema.parse(req.body);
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
  },
};
