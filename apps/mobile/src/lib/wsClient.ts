import type { QueryClient } from "@tanstack/react-query";
import { getApiBaseUrl } from "./api";
import { useAppStore } from "../store/useAppStore";

export function getWsUrl(token: string, deviceUid?: string | null): string {
  const apiBase = getApiBaseUrl(); // e.g. http://localhost:4000/api
  const root = apiBase.replace(/\/api$/, "").replace(/^http/, "ws");
  const qs = new URLSearchParams({ token });
  if (deviceUid) qs.set("deviceUid", deviceUid);
  return `${root}/ws?${qs.toString()}`;
}

export function connectSakuraSocket(queryClient: QueryClient): () => void {
  let ws: WebSocket | null = null;
  let closedManually = false;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  const connect = () => {
    const { accessToken, deviceUid } = useAppStore.getState();
    if (!accessToken || closedManually) return;

    try {
      ws = new WebSocket(getWsUrl(accessToken, deviceUid));

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(String(evt.data)) as {
            type?: string;
            payload?: { xp?: number; streakDays?: number };
          };
          if (msg.type === "xp_updated" && msg.payload) {
            const patch: { xp?: number; streakDays?: number } = {};
            if (typeof msg.payload.xp === "number") patch.xp = msg.payload.xp;
            if (typeof msg.payload.streakDays === "number")
              patch.streakDays = msg.payload.streakDays;
            useAppStore.getState().updateUser(patch);
            queryClient.invalidateQueries({ queryKey: ["progress-summary"] });
          } else if (msg.type === "sync_completed") {
            queryClient.invalidateQueries({ queryKey: ["srs-queue"] });
            queryClient.invalidateQueries({ queryKey: ["stats-full"] });
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        if (!closedManually) {
          reconnectTimer = setTimeout(connect, 6000);
        }
      };

      ws.onerror = () => {
        ws?.close();
      };
    } catch {
      // ignore if offline
    }
  };

  connect();

  return () => {
    closedManually = true;
    if (reconnectTimer) clearTimeout(reconnectTimer);
    ws?.close();
  };
}
