import Constants from "expo-constants";
import { Platform } from "react-native";
import { offlineDb } from "../storage/offlineDb";
import { useAppStore } from "../store/useAppStore";

export function getApiBaseUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, "");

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
    : "http://192.168.10.3:4000/api";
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

  const url = `${getApiBaseUrl()}${path.startsWith("/") ? path : `/${path}`}`;

  let resp: Response;
  try {
    resp = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (store.isOfflineMode) store.setOfflineMode(false);
  } catch (networkErr) {
    store.setOfflineMode(true);
    throw new ApiError(
      0,
      "NETWORK_OFFLINE",
      "Không có kết nối máy chủ. Đang chuyển sang dữ liệu Offline đã tải.",
    );
  }

  // Attempt transparent refresh on 401
  if (resp.status === 401 && auth && store.refreshToken) {
    try {
      const refResp = await fetch(`${getApiBaseUrl()}/auth/refresh`, {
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
        resp = await fetch(url, {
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
  if (!resp.ok) {
    throw new ApiError(
      resp.status,
      String(data.error || "API_ERROR"),
      String(data.message || `Yêu cầu thất bại (HTTP ${resp.status})`),
    );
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
