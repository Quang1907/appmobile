import { executeSql, queryOne, queryRows } from '../../db/pool.js';

export async function findExistingSyncMutation(userId: number, clientMutationId: string) {
  return queryOne(
    'SELECT status, resolution_note FROM sync_queue WHERE user_id = ? AND client_mutation_id = ?',
    [userId, clientMutationId]
  );
}

export async function findUserSettingsUpdatedAt(userId: number) {
  return queryOne('SELECT updated_at FROM user_settings WHERE user_id = ?', [userId]);
}

export async function updateUserSettingsColumns(userId: number, sets: string[], vals: unknown[]) {
  if (sets.length === 0) return;
  await executeSql(`UPDATE user_settings SET ${sets.join(', ')} WHERE user_id = ?`, [
    ...vals,
    userId,
  ]);
}

export async function insertSyncQueueRecord(params: {
  userId: number;
  deviceUid: string;
  clientMutationId: string;
  entityType: string;
  entityId: string;
  operation: string;
  payloadJson: string;
  clientTimestamp: Date;
  status: string;
  resolutionNote: string;
}) {
  await executeSql(
    `INSERT INTO sync_queue (user_id, device_uid, client_mutation_id, entity_type, entity_id, operation, payload_json, client_timestamp, status, resolution_note)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      params.userId,
      params.deviceUid,
      params.clientMutationId,
      params.entityType,
      params.entityId,
      params.operation,
      params.payloadJson,
      params.clientTimestamp,
      params.status,
      params.resolutionNote,
    ]
  );
}

export async function touchDeviceLastSync(userId: number, deviceUid: string) {
  await executeSql(
    'UPDATE user_devices SET last_sync_at = NOW() WHERE user_id = ? AND device_uid = ?',
    [userId, deviceUid]
  );
}

export async function pullUserSyncState(userId: number, sinceDate: Date) {
  const [
    user,
    settings,
    reviewQueue,
    vocabProgress,
    kanjiProgress,
    grammarProgress,
    knowledgeStates,
    errorClusters,
    notificationPreferences,
  ] = await Promise.all([
    queryOne(
      'SELECT id, display_name, plan, target_jlpt, xp, streak_days, chibi_character, chibi_outfit, chibi_accessory FROM users WHERE id = ?',
      [userId]
    ),
    queryOne('SELECT * FROM user_settings WHERE user_id = ?', [userId]),
    queryRows('SELECT * FROM review_queue WHERE user_id = ? AND updated_at >= ?', [
      userId,
      sinceDate,
    ]),
    queryRows('SELECT * FROM vocabulary_progress WHERE user_id = ? AND updated_at >= ?', [
      userId,
      sinceDate,
    ]),
    queryRows('SELECT * FROM kanji_progress WHERE user_id = ? AND updated_at >= ?', [
      userId,
      sinceDate,
    ]),
    queryRows('SELECT * FROM grammar_progress WHERE user_id = ? AND updated_at >= ?', [
      userId,
      sinceDate,
    ]),
    queryRows('SELECT * FROM user_knowledge_states WHERE user_id = ? AND updated_at >= ?', [
      userId,
      sinceDate,
    ]),
    queryRows('SELECT * FROM error_clusters WHERE user_id = ? AND updated_at >= ?', [
      userId,
      sinceDate,
    ]),
    queryOne('SELECT * FROM notification_preferences WHERE user_id = ?', [userId]),
  ]);

  return {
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
  };
}
