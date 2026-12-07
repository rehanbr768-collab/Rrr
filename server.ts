import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, app: 'PayPulse Mobile Wallet', mode: 'simulation' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`PayPulse Mobile Wallet server running on http://${HOST}:${PORT}`);
  });
}

void startServer();
