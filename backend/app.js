import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { ensureSchemaReadyIfPending, getSchemaFatalError, queryOne } from './config/database.js';
import apiRouter from './routes/index.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { UPLOADS_ROOT } from './middleware/upload.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_DIST_DIR = path.resolve(__dirname, '../frontend/dist');

function isAllowedOrigin(origin) {
  if (!origin) return true;

  const envOrigins = [
    process.env.APP_URL,
    process.env.FRONTEND_URL,
    process.env.VITE_API_BASE_URL,
    ...(process.env.CORS_ORIGINS ? process.env.CORS_ORIGINS.split(',') : []),
  ]
    .map((v) => String(v || '').trim().replace(/\/$/, ''))
    .filter(Boolean);

  if (envOrigins.includes(origin.replace(/\/$/, ''))) {
    return true;
  }

  try {
    const parsed = new URL(origin);
    if (['localhost', '127.0.0.1'].includes(parsed.hostname)) return true;
    if (parsed.protocol === 'https:' && parsed.hostname.endsWith('.run.app')) return true;
    if (parsed.protocol === 'https:' && parsed.hostname.endsWith('.aistudio.google.com')) return true;
  } catch {
    return false;
  }
  return false;
}

export function createApp() {
  const app = express();

  const trustProxyRaw = process.env.TRUST_PROXY;
  if (trustProxyRaw === 'false') {
    app.set('trust proxy', false);
  } else if (trustProxyRaw && /^\d+$/.test(trustProxyRaw)) {
    app.set('trust proxy', Number(trustProxyRaw));
  } else {
    app.set('trust proxy', 1);
  }

  app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
  app.use(
    cors({
      origin: (origin, callback) => {
        if (isAllowedOrigin(origin)) {
          callback(null, true);
        } else {
          callback(new Error(`Origin not allowed by CORS policy: ${origin}`));
        }
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));

  const uploadsPath = UPLOADS_ROOT;
  if (!fs.existsSync(uploadsPath)) {
    fs.mkdirSync(uploadsPath, { recursive: true });
  }
  app.use(
    '/uploads',
    (_req, res, next) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
      next();
    },
    express.static(uploadsPath)
  );

  app.get('/api/health', async (_req, res) => {
    try {
      const row = await queryOne('SELECT COUNT(*) AS branches FROM branches');
      const migRow = await queryOne('SELECT COUNT(*) AS count FROM schema_migrations');
      res.json({
        ok: true,
        db: 'connected',
        databaseEngine: 'mysql2/promise',
        branches: Number(row?.branches || 0),
        migrationsApplied: Number(migRow?.count || 0),
        service: 'JewelFlow ERP',
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        db: 'error',
        error: err instanceof Error ? err.message : 'Database health check failed',
      });
    }
  });

  app.use('/api', async (req, res, next) => {
    if (req.path !== '/health') {
      const fatalErr = getSchemaFatalError();
      if (fatalErr) {
        res.status(503).json({
          error: 'Database migration failed. Check server logs before retrying.',
          detail: fatalErr instanceof Error ? fatalErr.message : String(fatalErr),
        });
        return;
      }
      try {
        await ensureSchemaReadyIfPending();
      } catch (err) {
        res.status(503).json({
          error: 'Database initialization unavailable.',
          detail: err instanceof Error ? err.message : String(err),
        });
        return;
      }
    }
    next();
  });

  app.use('/api', apiRouter);
  app.use('/api/*', notFoundHandler);

  const shouldServeFrontend =
    process.env.SERVE_FRONTEND !== 'false' &&
    fs.existsSync(path.join(FRONTEND_DIST_DIR, 'index.html'));

  if (shouldServeFrontend) {
    app.use(express.static(FRONTEND_DIST_DIR, { index: 'index.html', maxAge: '1h' }));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) {
        next();
        return;
      }
      res.sendFile(path.join(FRONTEND_DIST_DIR, 'index.html'));
    });
  }

  app.use(errorHandler);

  return app;
}

export default createApp;
