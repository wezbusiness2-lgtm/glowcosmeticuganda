import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApiApp } from '../server/apiApp';

let cachedApi: ReturnType<typeof createApiApp> | null = null;

function getApiApp(): ReturnType<typeof createApiApp> {
  if (!cachedApi) {
    cachedApi = createApiApp();
  }
  return cachedApi;
}

export default async function handler(
  req: IncomingMessage & { body?: unknown; rawBody?: string },
  res: ServerResponse
): Promise<void> {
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

    const { handleRequest, syncBackgroundTasks } = getApiApp();
    syncBackgroundTasks();
    await handleRequest(req, res);
  } catch (err) {
    console.error('Vercel API handler failure:', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      const message = err instanceof Error && err.message ? err.message : 'Internal server error.';
      res.end(JSON.stringify({ error: message }));
    }
  }
}
