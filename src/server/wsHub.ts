import { Server as HttpServer } from 'http';
import { WebSocket, WebSocketServer } from 'ws';
import { adminAuth } from '../lib/firebase-admin.ts';
import { getOrCreateUser } from '../db/users.ts';
import { verifyDemoSessionToken } from './adminAuth.ts';

const userSockets = new Map<number, Set<WebSocket>>();

export function broadcastToUsers(userIds: number[], event: string, payload: unknown) {
  const frame = JSON.stringify({ event, payload });
  for (const uid of new Set(userIds)) {
    const sockets = userSockets.get(uid);
    if (!sockets) continue;
    for (const ws of sockets) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(frame);
      }
    }
  }
}

export function broadcastAll(event: string, payload: unknown) {
  const frame = JSON.stringify({ event, payload });
  for (const sockets of userSockets.values()) {
    for (const ws of sockets) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(frame);
      }
    }
  }
}

export function attachWebSocketServer(httpServer: HttpServer) {
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', async (req, socket, head) => {
    try {
      const parsedUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      if (parsedUrl.pathname !== '/ws') {
        return;
      }

      const token = parsedUrl.searchParams.get('token');
      if (!token) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }

      const demoClaims = verifyDemoSessionToken(token);
      let dbUser;
      if (demoClaims) {
        dbUser = await getOrCreateUser(demoClaims.uid, demoClaims.email);
      } else {
        const decoded = await adminAuth.verifyIdToken(token);
        dbUser = await getOrCreateUser(
          decoded.uid,
          decoded.email || `${decoded.uid}@dobato.nepal`,
          decoded.name
        );
      }

      if (dbUser.isSuspended || !dbUser.isActive) {
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
        socket.destroy();
        return;
      }

      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, dbUser.id);
      });
    } catch {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
    }
  });

  wss.on('connection', (ws: WebSocket, userId: number) => {
    if (!userSockets.has(userId)) {
      userSockets.set(userId, new Set());
    }
    userSockets.get(userId)!.add(ws);

    ws.send(JSON.stringify({ event: 'ws:connected', payload: { userId } }));

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg?.event === 'ping') {
          ws.send(JSON.stringify({ event: 'pong', payload: { ts: Date.now() } }));
        } else if (msg?.event === 'call:signal' && msg?.payload?.targetUserId) {
          const targetId = Number(msg.payload.targetUserId);
          if (Number.isFinite(targetId)) {
            broadcastToUsers([targetId], 'call:signal', {
              ...msg.payload,
              fromUserId: userId,
              sentAt: Date.now(),
            });
          }
        }
      } catch {
        // Ignore malformed frames
      }
    });

    ws.on('close', () => {
      const set = userSockets.get(userId);
      if (set) {
        set.delete(ws);
        if (set.size === 0) userSockets.delete(userId);
      }
    });
  });

  return wss;
}
