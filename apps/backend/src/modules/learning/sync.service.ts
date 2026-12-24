import type {
  CompetencyDimension,
  JlptCode,
  LearningModuleType,
  ReviewQuality,
  SkillDomain,
} from '@sakura/shared';
import { socketHub } from '../../shared/ws/socketServer.js';
import { recordSkillAttempt } from './progress.service.js';
import { recordSmartLearningEvent, updateNotificationPreferences } from './smartLearning.service.js';
import * as syncRepo from './sync.repository.js';
import type { SyncPushInput } from './sync.types.js';

const ALLOWED_SETTINGS_MAP: Record<string, string> = {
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

export async function pushSyncMutations(userId: number, body: SyncPushInput) {
  const results: Array<{ clientMutationId: string; status: string; note?: string }> = [];

  for (const m of body.mutations) {
    const already = await syncRepo.findExistingSyncMutation(userId, m.clientMutationId);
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
    } else if (
      m.operation === 'review_submit' ||
      m.entityType === 'review' ||
      m.entityType === 'progress'
    ) {
      const domain = String(m.payload.skillDomain ?? 'vocabulary') as SkillDomain;
      const itemId = m.payload.itemId ? Number(m.payload.itemId) : null;
      const isCorrect = Boolean(m.payload.isCorrect ?? Number(m.payload.quality ?? 4) >= 3);
      const quality = Number(m.payload.quality ?? (isCorrect ? 4 : 1)) as ReviewQuality;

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
      const current = await syncRepo.findUserSettingsUpdatedAt(userId);
      const serverTs = current?.updated_at ? new Date(current.updated_at).getTime() : 0;
      const clientTs = new Date(m.clientTimestamp).getTime();

      if (clientTs >= serverTs) {
        const sets: string[] = [];
        const vals: unknown[] = [];
        for (const [k, col] of Object.entries(ALLOWED_SETTINGS_MAP)) {
          if (m.payload[k] !== undefined) {
            sets.push(`${col} = ?`);
            vals.push(typeof m.payload[k] === 'boolean' ? (m.payload[k] ? 1 : 0) : m.payload[k]);
          }
        }
        await syncRepo.updateUserSettingsColumns(userId, sets, vals);
        status = 'applied';
        note = 'Settings updated (client newer)';
      } else {
        status = 'conflict_resolved';
        note = 'Server settings were newer (last_write_wins kept server state)';
      }
    }

    await syncRepo.insertSyncQueueRecord({
      userId,
      deviceUid: body.deviceUid,
      clientMutationId: m.clientMutationId,
      entityType: m.entityType,
      entityId: m.entityId,
      operation: m.operation,
      payloadJson: JSON.stringify(m.payload),
      clientTimestamp: new Date(m.clientTimestamp),
      status,
      resolutionNote: note,
    });
    results.push({ clientMutationId: m.clientMutationId, status, note });
  }

  await syncRepo.touchDeviceLastSync(userId, body.deviceUid);

  socketHub.emitToUser(userId, 'sync_completed', {
    deviceUid: body.deviceUid,
    processedCount: results.length,
  });

  return {
    serverTime: new Date().toISOString(),
    processed: results.length,
    results,
  };
}

export async function pullSyncState(userId: number, sinceParam: string | null) {
  const sinceDate = sinceParam ? new Date(sinceParam) : new Date(0);
  const pulled = await syncRepo.pullUserSyncState(userId, sinceDate);
  return {
    serverTime: new Date().toISOString(),
    ...pulled,
  };
}
