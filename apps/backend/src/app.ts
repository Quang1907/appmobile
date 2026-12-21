import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { checkDbHealth } from './db/pool.js';
import { errorHandler, globalRateLimiter } from './middleware/security.js';
import { adminRouter } from './routes/admin.js';
import { aiRouter } from './routes/ai.js';
import { audioRouter } from './routes/audio.js';
import { authRouter } from './routes/auth.js';
import { commentsRouter } from './routes/comments.js';
import { conjugationRouter } from './routes/conjugation.js';
import { errorsRouter } from './routes/errors.js';
import { feedbackRouter } from './routes/feedback.js';
import { grammarRouter } from './routes/grammar.js';
import { jlptRouter } from './routes/jlpt.js';
import { kanjiRouter } from './routes/kanji.js';
import { learningRouter } from './routes/learning.js';
import { notificationsRouter } from './routes/notifications.js';
import { offlineRouter } from './routes/offline.js';
import { progressRouter } from './routes/progress.js';
import { radicalsRouter } from './routes/radicals.js';
import { reviewsRouter } from './routes/reviews.js';
import { searchRouter } from './routes/search.js';
import { sentencesRouter } from './routes/sentences.js';
import { syncRouter } from './routes/sync.js';
import { vocabularyRouter } from './routes/vocabulary.js';

export function createApp() {
  const app = express();

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(
    cors({
      origin: env.CORS_ORIGIN === '*' ? true : env.CORS_ORIGIN.split(',').map((s) => s.trim()),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '4mb' }));
  app.use(globalRateLimiter);

  app.get('/api/health', async (_req, res) => {
    const dbOk = await checkDbHealth();
    res.status(dbOk ? 200 : 503).json({
      service: 'sakura-japanese-backend',
      status: dbOk ? 'ok' : 'degraded',
      database: dbOk ? 'connected' : 'disconnected',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/jlpt', jlptRouter);
  app.use('/api/vocabulary', vocabularyRouter);
  app.use('/api/kanji', kanjiRouter);
  app.use('/api/radicals', radicalsRouter);
  app.use('/api/grammar', grammarRouter);
  app.use('/api/conjugation', conjugationRouter);
  app.use('/api/sentences', sentencesRouter);
  app.use('/api/ai', aiRouter);
  app.use('/api/audio', audioRouter);
  app.use('/api/progress', progressRouter);
  app.use('/api/learning', learningRouter);
  app.use('/api/errors', errorsRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/reviews', reviewsRouter);
  app.use('/api/offline', offlineRouter);
  app.use('/api/sync', syncRouter);
  app.use('/api/comments', commentsRouter);
  app.use('/api/feedback', feedbackRouter);
  app.use('/api/search', searchRouter);
  app.use('/api/admin', adminRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: 'NOT_FOUND', message: 'API endpoint không tồn tại.' });
  });

  app.use(errorHandler);
  return app;
}
