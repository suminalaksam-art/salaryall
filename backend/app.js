import cors from 'cors';
import express from 'express';
import fs from 'fs';
import helmet from 'helmet';
import morgan from 'morgan';
import path from 'path';
import { fileURLToPath } from 'url';
import { errorHandler } from './middleware/errorHandler.js';
import apiRouter from './routes/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApiApp({ mountStandaloneRoot = false } = {}) {
  const app = express();
  app.set('trust proxy', 1);

  const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:3000,http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  app.use(
    '/api',
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    '/api',
    cors({
      origin(origin, callback) {
        // Allow same-origin/desktop Electron requests (no Origin, 'null' from file://, or file://) or configured origins
        if (
          !origin ||
          origin === 'null' ||
          origin.startsWith('file://') ||
          allowedOrigins.includes(origin) ||
          origin.endsWith('.run.app')
        ) {
          return callback(null, true);
        }
        return callback(new Error('Origin not permitted by CORS'));
      },
      credentials: false,
    })
  );

  app.use('/api', morgan('tiny'));
  app.use('/api', express.json({ limit: '2mb' }));

  // Optional Self-Hosted LAN Release Endpoint
  app.get('/api/releases/latest', (_req, res) => {
    if (process.env.ENABLE_LOCAL_RELEASES !== 'true') {
      return res.json({
        enabled: false,
        provider: 'github-releases',
        message: 'Desktop auto-updates are configured via GitHub Releases.',
      });
    }
    const releasesDir = path.resolve(__dirname, 'releases');
    const ymlPath = path.resolve(releasesDir, 'latest.yml');
    if (!ymlPath.startsWith(releasesDir + path.sep) || !fs.existsSync(ymlPath)) {
      return res.status(404).json({ error: 'No local release manifest found' });
    }
    return res.sendFile(ymlPath);
  });

  if (process.env.ENABLE_LOCAL_RELEASES === 'true') {
    const releasesDir = path.resolve(__dirname, 'releases');
    if (fs.existsSync(releasesDir)) {
      app.use('/releases', express.static(releasesDir));
    }
  }

  app.use('/api', apiRouter);

  if (mountStandaloneRoot) {
    app.get('/', (_req, res) => {
      res.json({ name: 'salaryall-backend', status: 'running' });
    });
  }

  app.use('/api', errorHandler);

  return app;
}
