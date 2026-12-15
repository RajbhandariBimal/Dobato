import express from 'express';
import { apiRouter } from './routes.ts';

export function createApiApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
    res.json({
      status: 'ok',
      service: 'dobato-nepal',
      geminiConfigured: Boolean(geminiKey && geminiKey !== 'MY_GEMINI_API_KEY'),
    });
  });

  app.use('/api', apiRouter);
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  return app;
}
