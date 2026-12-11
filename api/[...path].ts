import type { Request, Response } from 'express';
import { createApp } from '../server';

let appPromise: ReturnType<typeof createApp> | undefined;

export default async function handler(req: Request, res: Response) {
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
