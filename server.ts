import http from 'node:http';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import {
  COOKIE_NAME,
  createApiApp,
  getStore,
  parseCookies,
  saveStore,
  verifyAdminToken,
  verifyToken,
  type ChatSocketLike,
} from './server/apiApp';

const PORT = Number(process.env.PORT || 3000);

async function startServer(): Promise<void> {
  const investorSockets = new Map<string, Set<ChatSocketLike>>();
  const adminSockets = new Set<ChatSocketLike>();
  const {
    handleRequest,
    syncBackgroundTasks,
    sendWs,
    getInvestorChatState,
    buildAdminChatThreads,
    appendAndBroadcastChatMessage,
  } = createApiApp({ investorSockets, adminSockets });

  const store = getStore();
  const app = express();
  app.set('trust proxy', 1);

  app.use((req, res, next) => {
    const pathname = (req.url || '/').split('?')[0];
    if (pathname.startsWith('/api/')) {
      void handleRequest(req, res);
      return;
    }
    next();
  });

  // Background 24h automatic income & 5-minute deposit expiry sweep every 30 seconds
  setInterval(syncBackgroundTasks, 30_000);

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    const rawUrl = req.url || '/';
    let pathname = '/';
    let query: URLSearchParams;
    try {
      const parsedUrl = new URL(rawUrl, 'http://localhost');
      pathname = parsedUrl.pathname;
      query = parsedUrl.searchParams;
    } catch {
      socket.destroy();
      return;
    }

    if (pathname !== '/ws/chat') {
      return;
    }

    const role = query.get('role') === 'admin' ? 'admin' : 'investor';
    const queryToken = query.get('token') || '';
    const cookies = parseCookies(req);
    const cookieToken = cookies[COOKIE_NAME] || '';

    if (role === 'admin') {
      if (!queryToken || !verifyAdminToken(queryToken)) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, { role: 'admin' as const });
      });
      return;
    }

    const token = queryToken || cookieToken;
    const userId = token ? verifyToken(token) : null;
    const investor = userId ? store.users.find((u) => u.id === userId) : undefined;
    if (!investor || investor.banned) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, { role: 'investor' as const, userId: investor.id });
    });
  });

  wss.on('connection', (ws: WebSocket, auth: { role: 'admin' } | { role: 'investor'; userId: string }) => {
    if (auth.role === 'admin') {
      const wasOffline = adminSockets.size === 0;
      adminSockets.add(ws);
      sendWs(ws, { type: 'chat:admin:init', threads: buildAdminChatThreads() });

      if (wasOffline) {
        for (const sockSet of investorSockets.values()) {
          for (const sock of sockSet) {
            sendWs(sock, { type: 'presence:admin', adminOnline: true });
          }
        }
      }

      ws.on('message', (raw) => {
        let data: { type?: string; userId?: string; text?: string; clientMessageId?: string };
        try {
          data = JSON.parse(raw.toString()) as typeof data;
        } catch {
          return;
        }

        if (data.type === 'chat:send' && typeof data.userId === 'string' && typeof data.text === 'string') {
          const investor = store.users.find((u) => u.id === data.userId);
          const trimmed = data.text.trim();
          if (!investor || !trimmed || trimmed.length > 1500) return;
          const cleanClientId =
            typeof data.clientMessageId === 'string' && data.clientMessageId.trim().length > 0
              ? data.clientMessageId.trim().slice(0, 80)
              : undefined;
          appendAndBroadcastChatMessage({
            userId: investor.id,
            senderRole: 'admin',
            senderName: 'GLOW UGANDA Admin',
            text: trimmed,
            clientMessageId: cleanClientId,
          });
        } else if (data.type === 'chat:read' && typeof data.userId === 'string') {
          store.chatLastReadByAdmin = store.chatLastReadByAdmin || {};
          store.chatLastReadByAdmin[data.userId] = new Date().toISOString();
          saveStore(store);
          for (const sock of adminSockets) {
            sendWs(sock, { type: 'chat:read', userId: data.userId, by: 'admin' });
          }
        }
      });

      ws.on('close', () => {
        adminSockets.delete(ws);
        if (adminSockets.size === 0) {
          for (const sockSet of investorSockets.values()) {
            for (const sock of sockSet) {
              sendWs(sock, { type: 'presence:admin', adminOnline: false });
            }
          }
        }
      });
      return;
    }

    const userId = auth.userId;
    const existingSet = investorSockets.get(userId) || new Set<ChatSocketLike>();
    const wasOffline = existingSet.size === 0;
    existingSet.add(ws);
    investorSockets.set(userId, existingSet);

    sendWs(ws, { type: 'chat:init', ...getInvestorChatState(userId) });

    if (wasOffline) {
      for (const sock of adminSockets) {
        sendWs(sock, { type: 'presence:investor', userId, online: true });
      }
    }

    ws.on('message', (raw) => {
      const investor = store.users.find((u) => u.id === userId);
      if (!investor || investor.banned) return;

      let data: { type?: string; text?: string; clientMessageId?: string };
      try {
        data = JSON.parse(raw.toString()) as typeof data;
      } catch {
        return;
      }

      if (data.type === 'chat:send' && typeof data.text === 'string') {
        const trimmed = data.text.trim();
        if (!trimmed || trimmed.length > 1500) return;
        const cleanClientId =
          typeof data.clientMessageId === 'string' && data.clientMessageId.trim().length > 0
            ? data.clientMessageId.trim().slice(0, 80)
            : undefined;
        appendAndBroadcastChatMessage({
          userId: investor.id,
          senderRole: 'investor',
          senderName: investor.fullName,
          text: trimmed,
          clientMessageId: cleanClientId,
        });
      } else if (data.type === 'chat:read') {
        store.chatLastReadByInvestor = store.chatLastReadByInvestor || {};
        store.chatLastReadByInvestor[userId] = new Date().toISOString();
        saveStore(store);
      }
    });

    ws.on('close', () => {
      const set = investorSockets.get(userId);
      if (set) {
        set.delete(ws);
        if (set.size === 0) {
          investorSockets.delete(userId);
          for (const sock of adminSockets) {
            sendWs(sock, { type: 'presence:investor', userId, online: false });
          }
        }
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`GLOW UGANDA listening on http://localhost:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  startServer();
}
