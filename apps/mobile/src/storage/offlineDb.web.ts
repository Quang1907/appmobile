import type {
  DownloadedPackageRecord,
  OfflineBundleData,
  OfflineStorageAdapter,
  PendingSyncMutation,
} from './offlineTypes';

const DB_NAME = 'SakuraJapaneseOfflineDB';
const DB_VERSION = 2;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this environment'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('packages')) {
        db.createObjectStore('packages', { keyPath: 'jlptCode' });
      }
      if (!db.objectStoreNames.contains('bundles')) {
        db.createObjectStore('bundles', { keyPath: 'jlptCode' });
      }
      if (!db.objectStoreNames.contains('sync_mutations')) {
        db.createObjectStore('sync_mutations', { keyPath: 'clientMutationId' });
      }
      if (!db.objectStoreNames.contains('api_cache')) {
        db.createObjectStore('api_cache', { keyPath: 'cacheKey' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function runTx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const req = fn(store);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export const offlineDb: OfflineStorageAdapter = {
  async savePackageBundle(meta: DownloadedPackageRecord, bundle: OfflineBundleData) {
    await runTx('packages', 'readwrite', (s) => s.put(meta));
    await runTx('bundles', 'readwrite', (s) => s.put(bundle));
  },

  async listDownloadedPackages(): Promise<DownloadedPackageRecord[]> {
    try {
      return await runTx<DownloadedPackageRecord[]>('packages', 'readonly', (s) => s.getAll());
    } catch {
      return [];
    }
  },

  async getPackageBundle(jlptCode: string): Promise<OfflineBundleData | null> {
    try {
      const res = await runTx<OfflineBundleData | undefined>('bundles', 'readonly', (s) => s.get(jlptCode));
      return res ?? null;
    } catch {
      return null;
    }
  },

  async deletePackage(jlptCode: string) {
    await runTx('packages', 'readwrite', (s) => s.delete(jlptCode));
    await runTx('bundles', 'readwrite', (s) => s.delete(jlptCode));
  },

  async getTotalStorageBytes(): Promise<number> {
    const pkgs = await this.listDownloadedPackages();
    return pkgs.reduce((acc, p) => acc + (p.sizeBytes || 0), 0);
  },

  async getAllOfflineVocabulary() {
    try {
      const bundles = await runTx<OfflineBundleData[]>('bundles', 'readonly', (s) => s.getAll());
      return bundles.flatMap((b) => b.vocabulary || []);
    } catch {
      return [];
    }
  },

  async getAllOfflineKanji() {
    try {
      const bundles = await runTx<OfflineBundleData[]>('bundles', 'readonly', (s) => s.getAll());
      return bundles.flatMap((b) => b.kanji || []);
    } catch {
      return [];
    }
  },

  async getAllOfflineGrammar() {
    try {
      const bundles = await runTx<OfflineBundleData[]>('bundles', 'readonly', (s) => s.getAll());
      return bundles.flatMap((b) => b.grammar || []);
    } catch {
      return [];
    }
  },

  async getAllOfflineBundles(): Promise<OfflineBundleData[]> {
    try {
      return await runTx<OfflineBundleData[]>('bundles', 'readonly', (s) => s.getAll());
    } catch {
      return [];
    }
  },

  async getCachedResponse<T = unknown>(cacheKey: string): Promise<T | null> {
    try {
      const rec = await runTx<{ cacheKey: string; data: T; updatedAt: string } | undefined>(
        'api_cache',
        'readonly',
        (s) => s.get(cacheKey)
      );
      return rec ? rec.data : null;
    } catch {
      return null;
    }
  },

  async setCachedResponse(cacheKey: string, data: unknown): Promise<void> {
    try {
      await runTx('api_cache', 'readwrite', (s) =>
        s.put({ cacheKey, data, updatedAt: new Date().toISOString() })
      );
    } catch {
      // Ignore quota / private browsing errors
    }
  },

  async enqueueSyncMutation(mutation: PendingSyncMutation) {
    await runTx('sync_mutations', 'readwrite', (s) => s.put(mutation));
  },

  async listPendingSyncMutations(): Promise<PendingSyncMutation[]> {
    try {
      return await runTx<PendingSyncMutation[]>('sync_mutations', 'readonly', (s) => s.getAll());
    } catch {
      return [];
    }
  },

  async clearSyncedMutations(ids: string[]) {
    for (const id of ids) {
      await runTx('sync_mutations', 'readwrite', (s) => s.delete(id));
    }
  },
};
