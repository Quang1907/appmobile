import Constants from "expo-constants";
import { Platform } from "react-native";
import { offlineDb } from "../storage/offlineDb";
import { useAppStore } from "../store/useAppStore";
import { resolveFromOfflineBundles, resolveOfflinePost } from "./offlineResolver";

export function getApiBaseUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, "");

  // On Web, dynamically match the current browser host so localhost or any LAN IP always connects to port 4000!
  if (Platform.OS === "web" && typeof window !== "undefined" && window.location?.hostname) {
    const { protocol, hostname, origin } = window.location;
    if (protocol === "https:") {
      return `${origin}/api`;
    }
    return `http://${hostname}:4000/api`;
  }

  // On iOS/Android dev (Expo Go), extract the live dev machine IP from Expo's hostUri so Wi-Fi IP changes never break DB access!
  const hostUri =
    Constants.expoConfig?.hostUri ??
    (Constants as unknown as { manifest2?: { extra?: { expoClient?: { hostUri?: string } } } })
      .manifest2?.extra?.expoClient?.hostUri;
  if (hostUri) {
    const host = hostUri.split(":")[0];
    if (host && host !== "localhost" && host !== "127.0.0.1") {
      return `http://${host}:4000/api`;
    }
  }

  const fromExtra = (
    Constants.expoConfig?.extra as { apiBaseUrl?: string } | undefined
  )?.apiBaseUrl;
  if (fromExtra) {
    if (Platform.OS === "android" && fromExtra.includes("localhost")) {
      return fromExtra.replace("localhost", "10.0.2.2").replace(/\/$/, "");
    }
    return fromExtra.replace(/\/$/, "");
  }

  return Platform.OS === "android"
    ? "http://10.0.2.2:4000/api"
    : "http://localhost:4000/api";
}

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 6000,
): Promise<Response> {
  if (typeof AbortController === "undefined") {
    return fetch(url, init);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
    body?: unknown;
    auth?: boolean;
  } = {},
): Promise<T> {
  const { method = "GET", body, auth = true } = options;
  const store = useAppStore.getState();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (auth && store.accessToken) {
    headers.Authorization = `Bearer ${store.accessToken}`;
  }

  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = `${getApiBaseUrl()}${normalizedPath}`;
  const isCacheableGet =
    method === "GET" &&
    !normalizedPath.startsWith("/admin") &&
    !normalizedPath.includes("/download");

  // Fast-path when browser explicitly reports offline
  const browserExplicitlyOffline =
    Platform.OS === "web" &&
    typeof navigator !== "undefined" &&
    navigator.onLine === false;

  const tryOfflineFallback = async (): Promise<T | null> => {
    if (method === "GET") {
      const cached = await offlineDb.getCachedResponse<T>(normalizedPath);
      if (cached !== null) return cached;
      const fromBundle = await resolveFromOfflineBundles(normalizedPath);
      if (fromBundle !== null) return fromBundle as T;
    }
    if (method === "POST") {
      const postRes = await resolveOfflinePost(normalizedPath, body);
      if (postRes !== null) return postRes as T;
    }
    return null;
  };

  if (browserExplicitlyOffline) {
    if (!store.isOfflineMode) store.setOfflineMode(true);
    const offlineData = await tryOfflineFallback();
    if (offlineData !== null) return offlineData;
    throw new ApiError(
      0,
      "NETWORK_OFFLINE",
      "Đang ngoại tuyến và dữ liệu mục này chưa được lưu Offline. Hãy tải gói JLPT trong mục Offline khi có mạng.",
    );
  }

  let resp: Response;
  try {
    const timeoutMs = normalizedPath.includes("/download") ? 30000 : 8000;
    resp = await fetchWithTimeout(
      url,
      {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      },
      timeoutMs,
    );
    if (store.isOfflineMode) {
      store.setOfflineMode(false);
      // Background auto-sync pending offline mutations once connection is restored
      syncPendingMutationsNow().catch(() => {});
    }
  } catch {
    if (!store.isOfflineMode) store.setOfflineMode(true);
    const offlineData = await tryOfflineFallback();
    if (offlineData !== null) return offlineData;
    throw new ApiError(
      0,
      "NETWORK_OFFLINE",
      "Không thể kết nối máy chủ. Đang chuyển sang dữ liệu Offline đã lưu.",
    );
  }

  // Attempt transparent refresh on 401
  if (resp.status === 401 && auth && store.refreshToken) {
    try {
      const refResp = await fetchWithTimeout(`${getApiBaseUrl()}/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          refreshToken: store.refreshToken,
          deviceUid: store.deviceUid ?? undefined,
        }),
      });
      if (refResp.ok) {
        const refData = await refResp.json();
        store.setSession(refData);
        headers.Authorization = `Bearer ${refData.accessToken}`;
        resp = await fetchWithTimeout(url, {
          method,
          headers,
          body: body !== undefined ? JSON.stringify(body) : undefined,
        });
      }
    } catch {
      // ignore refresh error
    }
  }

  const data = await resp.json().catch(() => ({}));

  // If Service Worker or proxy returned 502/503/504 / NETWORK_OFFLINE instead of rejecting fetch,
  // fall back cleanly to IndexedDB/SQLite api_cache & downloaded offline bundles!
  if (
    !resp.ok &&
    (resp.status === 502 ||
      resp.status === 503 ||
      resp.status === 504 ||
      data?.error === "NETWORK_OFFLINE")
  ) {
    if (!store.isOfflineMode) store.setOfflineMode(true);
    const offlineData = await tryOfflineFallback();
    if (offlineData !== null) return offlineData;
  }

  if (!resp.ok) {
    throw new ApiError(
      resp.status,
      String(data.error || "API_ERROR"),
      String(data.message || `Yêu cầu thất bại (HTTP ${resp.status})`),
    );
  }

  // Persist successful GET responses into local IndexedDB/SQLite api_cache for seamless offline browsing
  if (isCacheableGet) {
    offlineDb.setCachedResponse(normalizedPath, data).catch(() => {});
  }

  return data as T;
}

/**
 * Queues a progress/review mutation locally when offline and pushes automatically when online.
 */
export async function submitOrQueueReview(payload: {
  skillDomain: string;
  itemId: number;
  quality: 0 | 1 | 2 | 3 | 4 | 5;
  hintsUsed?: number;
  responseTimeMs?: number;
  competency?: string;
  reviewMode?: string;
  userAnswer?: string;
  expectedAnswer?: string;
  promptJa?: string;
}) {
  try {
    return await apiRequest<{ updated: boolean; xpEarned: number }>(
      "/reviews/submit",
      {
        method: "POST",
        body: payload,
      },
    );
  } catch (err) {
    if (err instanceof ApiError && err.status === 0) {
      const mutId = `mut_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      await offlineDb.enqueueSyncMutation({
        clientMutationId: mutId,
        entityType: "review",
        entityId: String(payload.itemId),
        operation: "review_submit",
        payload,
        clientTimestamp: new Date().toISOString(),
      });
      return {
        updated: true,
        xpEarned: payload.quality >= 3 ? 10 : 3,
        queuedOffline: true,
      };
    }
    throw err;
  }
}

/**
 * Records a Smart Learning event online, or persists it into local IndexedDB/SQLite sync_queue when offline.
 */
export async function trackLearningEventOrQueue(payload: {
  moduleType: string;
  skillDomain: string;
  competency?: string;
  knowledgeId?: number | null;
  jlptCode?: string | null;
  activityType: string;
  eventKind?: "view" | "practice" | "review" | "test";
  durationMs?: number;
  userAnswer?: string | null;
  expectedAnswer?: string | null;
  promptJa?: string | null;
  isCorrect: boolean;
  hintsUsed?: number;
  isNewContext?: boolean;
}) {
  const clientEventId = `evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  try {
    return await apiRequest<{ recorded: boolean; eventId: number }>("/learning/events", {
      method: "POST",
      body: { ...payload, clientEventId },
    });
  } catch (err) {
    if (err instanceof ApiError && err.status === 0) {
      await offlineDb.enqueueSyncMutation({
        clientMutationId: clientEventId,
        entityType: "learning_event",
        entityId: String(payload.knowledgeId ?? 0),
        operation: "upsert",
        payload,
        clientTimestamp: new Date().toISOString(),
      });
      return { recorded: true, eventId: 0, queuedOffline: true };
    }
    throw err;
  }
}

export async function syncPendingMutationsNow() {
  const store = useAppStore.getState();
  if (!store.accessToken) return { synced: 0 };
  const pending = await offlineDb.listPendingSyncMutations();
  if (pending.length === 0) return { synced: 0 };

  const res = await apiRequest<{ processed: number; serverTime: string }>(
    "/sync/push",
    {
      method: "POST",
      body: {
        deviceUid: store.deviceUid || `dev_${Platform.OS}`,
        mutations: pending,
      },
    },
  );
  await offlineDb.clearSyncedMutations(pending.map((p) => p.clientMutationId));
  return { synced: res.processed, serverTime: res.serverTime };
}

let bootstrapPromise: Promise<void> | null = null;

/**
 * Silently downloads & caches the free JLPT N5 offline bundle once on first online session
 * so the app immediately works offline out-of-the-box without requiring manual setup.
 */
export function ensureDefaultOfflineBundle(): Promise<void> {
  if (bootstrapPromise) return bootstrapPromise;
  bootstrapPromise = (async () => {
    try {
      if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.onLine === false) {
        return;
      }
      const existing = await offlineDb.listDownloadedPackages();
      if (existing.length > 0) return;

      const resp = await fetchWithTimeout(
        `${getApiBaseUrl()}/offline/packages/N5/download`,
        { method: "GET", headers: { "Content-Type": "application/json" } },
        25000,
      );
      if (!resp.ok) return;
      const data = (await resp.json()) as {
        sizeBytes: number;
        bundle: {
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
        };
      };
      if (!data?.bundle) return;
      await offlineDb.savePackageBundle(
        {
          jlptCode: "N5",
          packageCode: data.bundle.packageCode || "jlpt-n5",
          titleVi: "Gói Offline JLPT N5 (Tự động lưu)",
          version: data.bundle.version || "1.0.0",
          sizeBytes: data.sizeBytes || 0,
          checksumSha256: data.bundle.checksumSha256 || "",
          vocabCount: data.bundle.vocabulary?.length ?? 0,
          kanjiCount: data.bundle.kanji?.length ?? 0,
          grammarCount: data.bundle.grammar?.length ?? 0,
          downloadedAt: data.bundle.downloadedAt || new Date().toISOString(),
        },
        data.bundle,
      );
    } catch {
      // Non-fatal: will retry on next online session
    } finally {
      bootstrapPromise = null;
    }
  })();
  return bootstrapPromise;
}
