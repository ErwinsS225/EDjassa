import 'dotenv/config';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { isSupabaseActive, refreshSupabaseBridge } from './server/store.ts';
import { authRouter } from './server/routes/auth.ts';
import { systemRouter } from './server/routes/system.ts';
import { suppliersRouter } from './server/routes/suppliers.ts';
import { catalogRouter } from './server/routes/catalog.ts';
import { ordersRouter } from './server/routes/orders.ts';
import { logisticsRouter } from './server/routes/logistics.ts';
import { financeRouter } from './server/routes/finance.ts';
import { settingsRouter } from './server/routes/settings.ts';
import { storefrontRouter } from './server/routes/storefront.ts';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '5mb' }));

// En-têtes de sécurité HTTP (pas de CORS wildcard sur API authentifiée)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Routeurs modulaires par domaine métier
app.use('/api/v1/storefront', storefrontRouter);
app.use('/api/v1/auth', authRouter);
app.use('/api/v1', systemRouter);
app.use('/api/v1/suppliers', suppliersRouter);
app.use('/api/v1', catalogRouter);
app.use('/api/v1', ordersRouter);
app.use('/api/v1', logisticsRouter);
app.use('/api/v1', financeRouter);
app.use('/api/v1/settings', settingsRouter);

// Gestion centralisée des erreurs API
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Endpoint API introuvable.' });
});

async function startServer() {
  const port = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  await refreshSupabaseBridge(false).catch((err) => {
    console.warn('Supabase bridge check skipped on startup:', (err as Error).message);
  });

  app.listen(port, '0.0.0.0', () => {
    console.log(`BabiSource server listening on http://localhost:${port} (supabaseActive=${isSupabaseActive()})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
