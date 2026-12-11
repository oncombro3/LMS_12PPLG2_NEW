import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import { connectToDatabase, getDbStatus, saveLocalStore } from './server/db';
import { getAuthSecret } from './server/auth';
import { authorizeApiMutation, requireAuthentication } from './server/middleware/auth';
import { registerPublicRoutes } from './server/routes/public';
import { registerSchoolRoutes } from './server/routes/school';
import { registerExamRoutes } from './server/routes/exams';
import { registerLearningRoutes } from './server/routes/learning';
import { registerCommunicationRoutes } from './server/routes/communication';

export async function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '15mb' }));

  // Auto-persist changes to local-database.json whenever a mutation API finishes in local/fallback mode
  app.use((req, res, next) => {
    res.on('finish', () => {
      if (
        ['POST', 'PUT', 'DELETE', 'PATCH'].includes(req.method) &&
        req.path.startsWith('/api') &&
        req.path !== '/api/auth/login'
      ) {
        if (!getDbStatus().isMongoConnected && res.statusCode >= 200 && res.statusCode < 300) {
          saveLocalStore();
        }
      }
    });
    next();
  });

  // Initialize DB Connection
  getAuthSecret();
  await connectToDatabase();

  registerPublicRoutes(app);

  app.use('/api', requireAuthentication, authorizeApiMutation);

  registerSchoolRoutes(app);
  registerExamRoutes(app);
  registerLearningRoutes(app);
  registerCommunicationRoutes(app);

  // --- Vite Dev Middleware or Production Static Serving ---
  if (!process.env.VERCEL && process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (!process.env.VERCEL) {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.use((_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  return app;
}

if (!process.env.VERCEL) {
  createApp()
    .then((app) =>
      app.listen(3000, '0.0.0.0', () => {
        console.log('🚀 [Server] LMS & Ulangan Online Node.js Server ready on:');
        console.log('   ➜ Local:   http://localhost:3000');
        console.log('   ➜ Network: http://127.0.0.1:3000');
      })
    )
    .catch((error) => {
      console.error('❌ [Server] Failed to start:', error);
      process.exitCode = 1;
    });
}
