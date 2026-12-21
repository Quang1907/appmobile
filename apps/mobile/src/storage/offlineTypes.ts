export interface DownloadedPackageRecord {
  jlptCode: string;
  packageCode: string;
  titleVi: string;
  version: string;
  sizeBytes: number;
  checksumSha256: string;
  vocabCount: number;
  kanjiCount: number;
  grammarCount: number;
  downloadedAt: string;
}

export interface OfflineBundleData {
  packageCode: string;
  jlptCode: string;
  version: string;
  checksumSha256: string;
  downloadedAt: string;
  lessons: Array<Record<string, unknown>>;
  vocabulary: Array<Record<string, unknown>>;
  kanji: Array<Record<string, unknown>>;
  radicals: Array<Record<string, unknown>>;
  grammar: Array<Record<string, unknown>>;
  sentences: Array<Record<string, unknown>>;
  readingPassages?: Array<Record<string, unknown>>;
}

export interface PendingSyncMutation {
  clientMutationId: string;
  entityType: 'review' | 'settings' | 'progress' | 'learning_event' | 'notification_pref';
  entityId: string;
  operation: 'upsert' | 'delete' | 'review_submit' | 'settings_update';
  payload: Record<string, unknown>;
  clientTimestamp: string;
}

export interface OfflineStorageAdapter {
  savePackageBundle(meta: DownloadedPackageRecord, bundle: OfflineBundleData): Promise<void>;
  listDownloadedPackages(): Promise<DownloadedPackageRecord[]>;
  getPackageBundle(jlptCode: string): Promise<OfflineBundleData | null>;
  deletePackage(jlptCode: string): Promise<void>;
  getTotalStorageBytes(): Promise<number>;
  getAllOfflineVocabulary(): Promise<Array<Record<string, unknown>>>;
  getAllOfflineKanji(): Promise<Array<Record<string, unknown>>>;
  getAllOfflineGrammar(): Promise<Array<Record<string, unknown>>>;
  getAllOfflineBundles(): Promise<OfflineBundleData[]>;
  getCachedResponse<T = unknown>(cacheKey: string): Promise<T | null>;
  setCachedResponse(cacheKey: string, data: unknown): Promise<void>;
  enqueueSyncMutation(mutation: PendingSyncMutation): Promise<void>;
  listPendingSyncMutations(): Promise<PendingSyncMutation[]>;
  clearSyncedMutations(ids: string[]): Promise<void>;
}
