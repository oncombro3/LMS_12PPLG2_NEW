import type { Request, Response } from 'express';
import serverRuntime from '../server-build/server.cjs';

const { createApp } = serverRuntime;

let appPromise: ReturnType<typeof createApp> | undefined;

export default async function handler(req: Request, res: Response) {
  const requestUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const routePaths = requestUrl.searchParams.getAll('__api_path');
  if (routePaths.length !== 1) {
    res.status(400).json({ error: 'Rute API tidak valid.' });
    return;
  }

  const routePath = routePaths[0].replace(/^\/+/, '');
  if (!routePath || routePath.split('/').includes('..')) {
    res.status(400).json({ error: 'Rute API tidak valid.' });
    return;
  }

  requestUrl.searchParams.delete('__api_path');
  req.url = `/api/${routePath}${requestUrl.search}`;

  try {
    if (!appPromise) appPromise = createApp();
    const app = await appPromise;
    app(req, res);
  } catch (error) {
    console.error('Vercel API initialization failed:', error);
    res.status(503).json({
      error: 'Backend belum siap. Periksa konfigurasi MongoDB dan AUTH_SECRET di Vercel.',
    });
  }
}
