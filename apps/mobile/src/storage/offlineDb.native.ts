import * as SQLite from 'expo-sqlite';
import type {
  DownloadedPackageRecord,
  OfflineBundleData,
  OfflineStorageAdapter,
  PendingSyncMutation,
} from './offlineTypes';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync('sakura_japanese_offline.db');
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS offline_packages (
          jlpt_code TEXT PRIMARY KEY,
          package_code TEXT NOT NULL,
          title_vi TEXT NOT NULL,
          version TEXT NOT NULL,
          size_bytes INTEGER NOT NULL,
          checksum_sha256 TEXT NOT NULL,
          vocab_count INTEGER NOT NULL,
          kanji_count INTEGER NOT NULL,
          grammar_count INTEGER NOT NULL,
          downloaded_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS offline_bundles (
          jlpt_code TEXT PRIMARY KEY,
          bundle_json TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS sync_mutations (
          client_mutation_id TEXT PRIMARY KEY,
          entity_type TEXT NOT NULL,
          entity_id TEXT NOT NULL,
          operation TEXT NOT NULL,
          payload_json TEXT NOT NULL,
          client_timestamp TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS api_cache (
          cache_key TEXT PRIMARY KEY,
          response_json TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `);
      return db;
    })();
  }
  return dbPromise;
}

export const offlineDb: OfflineStorageAdapter = {
  async savePackageBundle(meta: DownloadedPackageRecord, bundle: OfflineBundleData) {
    const db = await getDb();
    await db.runAsync(
      `INSERT OR REPLACE INTO offline_packages
       (jlpt_code, package_code, title_vi, version, size_bytes, checksum_sha256, vocab_count, kanji_count, grammar_count, downloaded_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        meta.jlptCode,
        meta.packageCode,
        meta.titleVi,
        meta.version,
        meta.sizeBytes,
        meta.checksumSha256,
        meta.vocabCount,
        meta.kanjiCount,
        meta.grammarCount,
        meta.downloadedAt,
      ]
    );
    await db.runAsync(
      'INSERT OR REPLACE INTO offline_bundles (jlpt_code, bundle_json) VALUES (?, ?)',
      [meta.jlptCode, JSON.stringify(bundle)]
    );
  },

  async listDownloadedPackages(): Promise<DownloadedPackageRecord[]> {
    const db = await getDb();
    const rows = await db.getAllAsync<{
      jlpt_code: string;
      package_code: string;
      title_vi: string;
      version: string;
      size_bytes: number;
      checksum_sha256: string;
      vocab_count: number;
      kanji_count: number;
      grammar_count: number;
      downloaded_at: string;
    }>('SELECT * FROM offline_packages ORDER BY jlpt_code DESC');

    return rows.map((r) => ({
      jlptCode: r.jlpt_code,
      packageCode: r.package_code,
      titleVi: r.title_vi,
      version: r.version,
      sizeBytes: r.size_bytes,
      checksumSha256: r.checksum_sha256,
      vocabCount: r.vocab_count,
      kanjiCount: r.kanji_count,
      grammarCount: r.grammar_count,
      downloadedAt: r.downloaded_at,
    }));
  },

  async getPackageBundle(jlptCode: string): Promise<OfflineBundleData | null> {
    const db = await getDb();
    const row = await db.getFirstAsync<{ bundle_json: string }>(
      'SELECT bundle_json FROM offline_bundles WHERE jlpt_code = ?',
      [jlptCode]
    );
    return row ? (JSON.parse(row.bundle_json) as OfflineBundleData) : null;
  },

  async deletePackage(jlptCode: string) {
    const db = await getDb();
    await db.runAsync('DELETE FROM offline_packages WHERE jlpt_code = ?', [jlptCode]);
    await db.runAsync('DELETE FROM offline_bundles WHERE jlpt_code = ?', [jlptCode]);
  },

  async getTotalStorageBytes(): Promise<number> {
    const db = await getDb();
    const row = await db.getFirstAsync<{ total: number }>(
      'SELECT COALESCE(SUM(size_bytes), 0) AS total FROM offline_packages'
    );
    return Number(row?.total ?? 0);
  },

  async getAllOfflineVocabulary() {
    const db = await getDb();
    const rows = await db.getAllAsync<{ bundle_json: string }>('SELECT bundle_json FROM offline_bundles');
    return rows.flatMap((r) => (JSON.parse(r.bundle_json) as OfflineBundleData).vocabulary || []);
  },

  async getAllOfflineKanji() {
    const db = await getDb();
    const rows = await db.getAllAsync<{ bundle_json: string }>('SELECT bundle_json FROM offline_bundles');
    return rows.flatMap((r) => (JSON.parse(r.bundle_json) as OfflineBundleData).kanji || []);
  },

  async getAllOfflineGrammar() {
    const db = await getDb();
    const rows = await db.getAllAsync<{ bundle_json: string }>('SELECT bundle_json FROM offline_bundles');
    return rows.flatMap((r) => (JSON.parse(r.bundle_json) as OfflineBundleData).grammar || []);
  },

  async getAllOfflineBundles(): Promise<OfflineBundleData[]> {
    const db = await getDb();
    const rows = await db.getAllAsync<{ bundle_json: string }>('SELECT bundle_json FROM offline_bundles');
    return rows.map((r) => JSON.parse(r.bundle_json) as OfflineBundleData);
  },

  async getCachedResponse<T = unknown>(cacheKey: string): Promise<T | null> {
    try {
      const db = await getDb();
      const row = await db.getFirstAsync<{ response_json: string }>(
        'SELECT response_json FROM api_cache WHERE cache_key = ?',
        [cacheKey]
      );
      return row ? (JSON.parse(row.response_json) as T) : null;
    } catch {
      return null;
    }
  },

  async setCachedResponse(cacheKey: string, data: unknown): Promise<void> {
    try {
      const db = await getDb();
      await db.runAsync(
        'INSERT OR REPLACE INTO api_cache (cache_key, response_json, updated_at) VALUES (?, ?, ?)',
        [cacheKey, JSON.stringify(data), new Date().toISOString()]
      );
    } catch {
      // ignore storage errors
    }
  },

  async enqueueSyncMutation(mutation: PendingSyncMutation) {
    const db = await getDb();
    await db.runAsync(
      `INSERT OR REPLACE INTO sync_mutations
       (client_mutation_id, entity_type, entity_id, operation, payload_json, client_timestamp)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        mutation.clientMutationId,
        mutation.entityType,
        mutation.entityId,
        mutation.operation,
        JSON.stringify(mutation.payload),
        mutation.clientTimestamp,
      ]
    );
  },

  async listPendingSyncMutations(): Promise<PendingSyncMutation[]> {
    const db = await getDb();
    const rows = await db.getAllAsync<{
      client_mutation_id: string;
      entity_type: PendingSyncMutation['entityType'];
      entity_id: string;
      operation: PendingSyncMutation['operation'];
      payload_json: string;
      client_timestamp: string;
    }>('SELECT * FROM sync_mutations ORDER BY client_timestamp ASC');

    return rows.map((r) => ({
      clientMutationId: r.client_mutation_id,
      entityType: r.entity_type,
      entityId: r.entity_id,
      operation: r.operation,
      payload: JSON.parse(r.payload_json),
      clientTimestamp: r.client_timestamp,
    }));
  },

  async clearSyncedMutations(ids: string[]) {
    const db = await getDb();
    for (const id of ids) {
      await db.runAsync('DELETE FROM sync_mutations WHERE client_mutation_id = ?', [id]);
    }
  },
};
