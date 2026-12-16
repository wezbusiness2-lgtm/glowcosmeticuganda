import type { Request, Response } from 'express';
import { createApiApp } from '../server';

const { app, syncBackgroundTasks } = createApiApp();

export default function handler(req: Request, res: Response): void {
  const rawUrl = req.url || '/';
  const parsed = new URL(rawUrl, 'http://localhost');
  const rewrittenPath = parsed.searchParams.get('__path');
  if (rewrittenPath) {
    parsed.searchParams.delete('__path');
    const remainingQuery = parsed.searchParams.toString();
    req.url = remainingQuery ? `${rewrittenPath}?${remainingQuery}` : rewrittenPath;
  }

  const reqWithBody = req as Request & { _body?: boolean; rawBody?: string };
  if (req.body !== undefined && !reqWithBody._body) {
    reqWithBody._body = true;
    if (typeof req.body === 'string') {
      reqWithBody.rawBody = req.body;
    } else {
      try {
        reqWithBody.rawBody = JSON.stringify(req.body);
      } catch {
        reqWithBody.rawBody = '';
      }
    }
  }

  syncBackgroundTasks();
  app(req, res);
}
