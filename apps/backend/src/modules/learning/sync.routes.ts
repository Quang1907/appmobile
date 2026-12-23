import type { CompetencyDimension, JlptCode, LearningModuleType, ReviewQuality, SkillDomain } from '@sakura/shared';
import { Router } from 'express';
import { z } from 'zod';
import { executeSql, queryOne, queryRows } from '../../db/pool.js';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { recordSkillAttempt } from './progress.service.js';
import { recordSmartLearningEvent, updateNotificationPreferences } from './smartLearning.service.js';
import { socketHub } from '../../shared/ws/socketServer.js';

export const syncRouter = Router();

const MutationSchema = z.object({
  clientMutationId: z.string().min(4).max(128),
  entityType: z.enum(['review', 'settings', 'progress', 'learning_event', 'notification_pref']),
  entityId: z.string().max(64),
  operation: z.enum(['upsert', 'delete', 'review_submit', 'settings_update']),
  payload: z.record(z.unknown()),
  clientTimestamp: z.string().datetime(),
});

const PushSchema = z.object({
  deviceUid: z.string().min(2).max(128),
  mutations: z.array(MutationSchema).max(200),
});

/**
 * Bidirectional Sync Push with Idempotency & Conflict Resolution:
 * - Duplicate clientMutationId → safely skipped (never double-counts XP/progress)
 * - Progress/Review mutations → merged additively via SRS engine (`max_progress_merge`)
 * - Settings mutations → `last_write_wins` comparing clientTimestamp vs server updated_at
 */
syncRouter.post('/push', requireAuth, async (req, res, next) => {
  try {
    const body = PushSchema.parse(req.body);
    const userId = req.user!.id;
    const results: Array<{ clientMutationId: string; status: string; note?: string }> = [];

    for (const m of body.mutations) {
      // Idempotency guard
      const already = await queryOne(
        'SELECT status, resolution_note FROM sync_queue WHERE user_id = ? AND client_mutation_id = ?',
        [userId, m.clientMutationId]
      );
      if (already) {
        results.push({ clientMutationId: m.clientMutationId, status: 'duplicate_ignored' });
        continue;
      }

      let status: 'applied' | 'conflict_resolved' | 'rejected' = 'applied';
      let note = 'Applied cleanly';

      if (m.entityType === 'learning_event') {
        const p = m.payload;
        await recordSmartLearningEvent({
          userId,
          clientEventId: m.clientMutationId,
          moduleType: String(p.moduleType ?? 'vocabulary') as LearningModuleType,
          skillDomain: String(p.skillDomain ?? 'vocabulary') as SkillDomain,
          competency: p.competency ? (String(p.competency) as CompetencyDimension) : null,
          knowledgeId: p.knowledgeId ? Number(p.knowledgeId) : null,
          jlptCode: p.jlptCode ? (String(p.jlptCode) as JlptCode) : null,
          activityType: String(p.activityType ?? 'offline_practice'),
          eventKind: (p.eventKind as 'view' | 'practice' | 'review' | 'test') ?? 'practice',
          completedAt: m.clientTimestamp,
          durationMs: Number(p.durationMs ?? 15000),
          userAnswer: typeof p.userAnswer === 'string' ? p.userAnswer : null,
          expectedAnswer: typeof p.expectedAnswer === 'string' ? p.expectedAnswer : null,
          promptJa: typeof p.promptJa === 'string' ? p.promptJa : null,
          isCorrect: Boolean(p.isCorrect),
          hintsUsed: Number(p.hintsUsed ?? 0),
          metadata: { syncedFromDevice: body.deviceUid },
        });
        status = 'applied';
        note = 'Merged offline learning_event idempotently';
      } else if (m.entityType === 'notification_pref') {
        await updateNotificationPreferences(userId, m.payload as Record<string, never>);
        status = 'applied';
        note = 'Updated notification preferences from offline queue';
      } else if (m.operation === 'review_submit' || m.entityType === 'review' || m.entityType === 'progress') {
        const domain = String(m.payload.skillDomain ?? 'vocabulary') as SkillDomain;
        const itemId = m.payload.itemId ? Number(m.payload.itemId) : null;
        const isCorrect = Boolean(m.payload.isCorrect ?? Number(m.payload.quality ?? 4) >= 3);
        const quality = (Number(m.payload.quality ?? (isCorrect ? 4 : 1)) as ReviewQuality);

        await recordSkillAttempt({
          userId,
          skillDomain: domain,
          itemId,
          isCorrect,
          quality,
          hintsUsed: Number(m.payload.hintsUsed ?? 0),
          responseTimeMs: m.payload.responseTimeMs ? Number(m.payload.responseTimeMs) : undefined,
          clientEventId: m.clientMutationId,
          activityType: 'offline_sync_review',
          metadata: { syncedFromDevice: body.deviceUid, clientTimestamp: m.clientTimestamp },
        });
        status = 'applied';
        note = 'Merged progress offline via max_progress_merge';
      } else if (m.operation === 'settings_update' || m.entityType === 'settings') {
        const current = await queryOne('SELECT updated_at FROM user_settings WHERE user_id = ?', [userId]);
        const serverTs = current?.updated_at ? new Date(current.updated_at).getTime() : 0;
        const clientTs = new Date(m.clientTimestamp).getTime();

        if (clientTs >= serverTs) {
          const allowed: Record<string, string> = {
            themeMode: 'theme_mode',
            enableSakuraAnimation: 'enable_sakura_animation',
            showKanji: 'show_kanji',
            showHiragana: 'show_hiragana',
            showKatakana: 'show_katakana',
            showRomaji: 'show_romaji',
            showHanViet: 'show_han_viet',
            showMeaningVi: 'show_meaning_vi',
            showAudio: 'show_audio',
            showExample: 'show_example',
            audioSpeed: 'audio_speed',
          };
          const sets: string[] = [];
          const vals: unknown[] = [];
          for (const [k, col] of Object.entries(allowed)) {
            if (m.payload[k] !== undefined) {
              sets.push(`${col} = ?`);
              vals.push(typeof m.payload[k] === 'boolean' ? (m.payload[k] ? 1 : 0) : m.payload[k]);
            }
          }
          if (sets.length > 0) {
            vals.push(userId);
            await executeSql(`UPDATE user_settings SET ${sets.join(', ')} WHERE user_id = ?`, vals);
          }
          status = 'applied';
          note = 'Settings updated (client newer)';
        } else {
          status = 'conflict_resolved';
          note = 'Server settings were newer (last_write_wins kept server state)';
        }
      }

      await executeSql(
        `INSERT INTO sync_queue (user_id, device_uid, client_mutation_id, entity_type, entity_id, operation, payload_json, client_timestamp, status, resolution_note)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          userId,
          body.deviceUid,
          m.clientMutationId,
          m.entityType,
          m.entityId,
          m.operation,
          JSON.stringify(m.payload),
          new Date(m.clientTimestamp),
          status,
          note,
        ]
      );
      results.push({ clientMutationId: m.clientMutationId, status, note });
    }

    await executeSql(
      'UPDATE user_devices SET last_sync_at = NOW() WHERE user_id = ? AND device_uid = ?',
      [userId, body.deviceUid]
    );

    socketHub.emitToUser(userId, 'sync_completed', {
      deviceUid: body.deviceUid,
      processedCount: results.length,
    });

    res.json({
      serverTime: new Date().toISOString(),
      processed: results.length,
      results,
    });
  } catch (err) {
    next(err);
  }
});

syncRouter.get('/pull', requireAuth, async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const sinceParam = typeof req.query.since === 'string' ? req.query.since : null;
    const sinceDate = sinceParam ? new Date(sinceParam) : new Date(0);

    const [user, settings, reviewQueue, vocabProgress, kanjiProgress, grammarProgress, knowledgeStates, errorClusters, notificationPreferences] = await Promise.all([
      queryOne('SELECT id, display_name, plan, target_jlpt, xp, streak_days, chibi_character, chibi_outfit, chibi_accessory FROM users WHERE id = ?', [userId]),
      queryOne('SELECT * FROM user_settings WHERE user_id = ?', [userId]),
      queryRows('SELECT * FROM review_queue WHERE user_id = ? AND updated_at >= ?', [userId, sinceDate]),
      queryRows('SELECT * FROM vocabulary_progress WHERE user_id = ? AND updated_at >= ?', [userId, sinceDate]),
      queryRows('SELECT * FROM kanji_progress WHERE user_id = ? AND updated_at >= ?', [userId, sinceDate]),
      queryRows('SELECT * FROM grammar_progress WHERE user_id = ? AND updated_at >= ?', [userId, sinceDate]),
      queryRows('SELECT * FROM user_knowledge_states WHERE user_id = ? AND updated_at >= ?', [userId, sinceDate]),
      queryRows('SELECT * FROM error_clusters WHERE user_id = ? AND updated_at >= ?', [userId, sinceDate]),
      queryOne('SELECT * FROM notification_preferences WHERE user_id = ?', [userId]),
    ]);

    res.json({
      serverTime: new Date().toISOString(),
      user,
      settings,
      deltas: {
        reviewQueue,
        vocabProgress,
        kanjiProgress,
        grammarProgress,
        knowledgeStates,
        errorClusters,
        notificationPreferences,
      },
    });
  } catch (err) {
    next(err);
  }
});
