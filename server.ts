import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { createApp } from './server/app.ts';
import { env } from './server/config/env.ts';
import { dataStore } from './server/repositories/dataStore.ts';

async function bootstrap() {
  const { mode } = await dataStore.init();
  const app = createApp();

  if (env.nodeEnv !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(env.port, '0.0.0.0', () => {
    console.log(`VanguardAuth platform listening on port ${env.port} (storage: ${mode})`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start VanguardAuth server:', err);
  process.exit(1);
});
