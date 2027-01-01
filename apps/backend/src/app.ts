import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { checkDbHealth } from './db/pool.js';
import { errorHandler } from './middlewares/error.middleware.js';
import { globalRateLimiter } from './middlewares/security.middleware.js';
import { grammarRouter } from './modules/grammar/grammar.routes.js';
import { jlptRouter } from './modules/jlpt/jlpt.routes.js';
import { kanjiRouter } from './modules/kanji/kanji.routes.js';
import { licensesRouter } from './modules/licenses/licenses.routes.js';
import { offlineRouter } from './modules/offline/offline.routes.js';
import { radicalsRouter } from './modules/radicals/radicals.routes.js';
import { vocabularyRouter } from './modules/vocabulary/vocabulary.routes.js';
import { adminRouter } from './modules/admin/admin.routes.js';
import { aiRouter } from './modules/ai/ai.routes.js';
import { audioRouter } from './modules/community/audio.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { commentsRouter } from './modules/community/comments.routes.js';
import { conjugationRouter } from './modules/conjugation/conjugation.routes.js';
import { errorsRouter } from './modules/learning/errors.routes.js';
import { feedbackRouter } from './modules/community/feedback.routes.js';
import { goalBrainRouter } from './modules/goal-brain/goalBrain.routes.js';
import { learningRouter } from './modules/learning/learning.routes.js';
import { learningTopicsRouter } from './modules/learning-topics/learningTopics.routes.js';
import { mindMapsRouter } from './modules/mindmaps/mindmaps.routes.js';
import { notificationsRouter } from './modules/community/notifications.routes.js';
import { progressRouter } from './modules/learning/progress.routes.js';
import { reviewsRouter } from './modules/learning/reviews.routes.js';
import { searchRouter } from './modules/search/search.routes.js';
import { sentencesRouter } from './modules/sentences/sentences.routes.js';
import { syncRouter } from './modules/learning/sync.routes.js';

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
  app.use('/api/learning-topics', learningTopicsRouter);
  app.use('/api/mindmaps', mindMapsRouter);
  app.use('/api/errors', errorsRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/reviews', reviewsRouter);
  app.use('/api/offline', offlineRouter);
  app.use('/api/licenses', licensesRouter);
  app.use('/api/sync', syncRouter);
  app.use('/api/comments', commentsRouter);
  app.use('/api/feedback', feedbackRouter);
  app.use('/api/goal-brain', goalBrainRouter);
  app.use('/api/search', searchRouter);
  app.use('/api/admin', adminRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: 'NOT_FOUND', message: 'API endpoint không tồn tại.' });
  });

  app.use(errorHandler);
  return app;
}
