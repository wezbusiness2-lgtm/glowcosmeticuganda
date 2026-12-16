import type { Request, Response } from 'express';
import { createApiApp } from '../server/apiApp';

let cachedApi: ReturnType<typeof createApiApp> | null = null;

function getApiApp(): ReturnType<typeof createApiApp> {
  if (!cachedApi) {
    cachedApi = createApiApp();
  }
  return cachedApi;
}

export default async function handler(req: Request, res: Response): Promise<void> {
  try {
    const rawUrl = req.url || '/';
    const parsed = new URL(rawUrl, 'http://localhost');
    const rewrittenPath = parsed.searchParams.get('__path');
    if (rewrittenPath) {
      parsed.searchParams.delete('__path');
      const normalizedPath = rewrittenPath.startsWith('/') ? rewrittenPath : `/${rewrittenPath}`;
      const remainingQuery = parsed.searchParams.toString();
      req.url = remainingQuery ? `${normalizedPath}?${remainingQuery}` : normalizedPath;
    }

    const reqWithBody = req as Request & { _body?: boolean; rawBody?: string };
    if (req.body !== undefined && !reqWithBody._body) {
      if (Buffer.isBuffer(req.body)) {
        const text = req.body.toString('utf8');
        reqWithBody.rawBody = text;
        if (!text.trim()) {
          req.body = {};
          reqWithBody._body = true;
        } else {
          try {
            req.body = JSON.parse(text);
            reqWithBody._body = true;
          } catch {
            res.status(400).json({ error: 'Invalid JSON request payload.' });
            return;
          }
        }
      } else if (typeof req.body === 'string') {
        reqWithBody.rawBody = req.body;
        if (!req.body.trim()) {
          req.body = {};
          reqWithBody._body = true;
        } else {
          try {
            req.body = JSON.parse(req.body);
            reqWithBody._body = true;
          } catch {
            res.status(400).json({ error: 'Invalid JSON request payload.' });
            return;
          }
        }
      } else {
        reqWithBody._body = true;
        try {
          reqWithBody.rawBody = JSON.stringify(req.body);
        } catch {
          reqWithBody.rawBody = '';
        }
      }
    }

    const { app, syncBackgroundTasks } = getApiApp();
    syncBackgroundTasks();

    await new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      res.once('finish', done);
      res.once('close', done);
      (app as unknown as (req: Request, res: Response, next: (err?: unknown) => void) => void)(
        req,
        res,
        (err?: unknown) => {
          if (err && !res.headersSent) {
            console.error('Unhandled Express error in Vercel handler:', err);
            const message = err instanceof Error && err.message ? err.message : 'Internal server error.';
            res.status(500).json({ error: message });
          } else if (!res.headersSent) {
            res.status(404).json({ error: 'API route not found.' });
          }
          done();
        }
      );
    });
  } catch (err) {
    console.error('Vercel API handler failure:', err);
    if (!res.headersSent) {
      const message = err instanceof Error && err.message ? err.message : 'Internal server error.';
      res.status(500).json({ error: message });
    }
  }
}
