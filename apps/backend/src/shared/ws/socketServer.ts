import type { Server as HttpServer } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { verifyAccessTokenForWs } from '../../middlewares/auth.middleware.js';

interface AuthedSocket extends WebSocket {
  userId?: number;
  deviceUid?: string;
}

class SakuraSocketHub {
  private wss: WebSocketServer | null = null;
  private userSockets = new Map<number, Set<AuthedSocket>>();

  attach(server: HttpServer) {
    this.wss = new WebSocketServer({ server, path: '/ws' });

    this.wss.on('connection', async (ws: AuthedSocket, req) => {
      try {
        const url = new URL(req.url ?? '/ws', 'http://localhost');
        const token = url.searchParams.get('token');
        const deviceUid = url.searchParams.get('deviceUid') ?? 'unknown';

        if (token) {
          const user = await verifyAccessTokenForWs(token);
          if (user) {
            ws.userId = user.id;
            ws.deviceUid = deviceUid;
            if (!this.userSockets.has(user.id)) {
              this.userSockets.set(user.id, new Set());
            }
            this.userSockets.get(user.id)!.add(ws);
          }
        }

        ws.send(
          JSON.stringify({
            type: 'connected',
            authenticated: !!ws.userId,
            timestamp: new Date().toISOString(),
          })
        );

        ws.on('message', (raw) => {
          try {
            const msg = JSON.parse(raw.toString()) as { type?: string };
            if (msg.type === 'ping') {
              ws.send(JSON.stringify({ type: 'pong', timestamp: new Date().toISOString() }));
            }
          } catch {
            // ignore malformed ws frames
          }
        });

        ws.on('close', () => {
          if (ws.userId) {
            const set = this.userSockets.get(ws.userId);
            set?.delete(ws);
            if (set && set.size === 0) {
              this.userSockets.delete(ws.userId);
            }
          }
        });
      } catch {
        ws.close();
      }
    });
  }

  emitToUser(userId: number, eventType: string, payload: Record<string, unknown>) {
    const sockets = this.userSockets.get(userId);
    if (!sockets || sockets.size === 0) return;
    const data = JSON.stringify({
      type: eventType,
      payload,
      timestamp: new Date().toISOString(),
    });
    for (const ws of sockets) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(data);
      }
    }
  }
}

export const socketHub = new SakuraSocketHub();
