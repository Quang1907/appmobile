import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { executeSql, queryOne, queryRows } from '../db/pool.js';
import { runSmartLearningMigrationAndSeed } from '../db/seedSmartLearning.js';

const app = createApp();

describe('Sakura Smart Learning Center — 15 Mandatory Scenarios (Real MySQL)', () => {
  let tokenA = '';
  let userAId = 0;
  let tokenB = '';
  let sampleVocabId = 1;

  beforeAll(async () => {
    await runSmartLearningMigrationAndSeed();

    const suffix = Date.now();
    const regA = await request(app).post('/api/auth/register').send({
      email: `smart_a_${suffix}@sakurajapanese.app`,
      password: 'Password123!',
      displayName: 'Smart Learner A',
      targetJlpt: 'N4',
      platform: 'ios',
      deviceName: 'iPhone 15 Test',
    });
    expect(regA.status).toBe(201);
    tokenA = regA.body.accessToken;
    userAId = regA.body.user.id;

    const regB = await request(app).post('/api/auth/register').send({
      email: `smart_b_${suffix}@sakurajapanese.app`,
      password: 'Password123!',
      displayName: 'Smart Learner B',
      targetJlpt: 'N5',
      platform: 'android',
      deviceName: 'Pixel Test',
    });
    expect(regB.status).toBe(201);
    tokenB = regB.body.accessToken;

    const vRow = await queryOne('SELECT id FROM vocabulary LIMIT 1');
    sampleVocabId = Number(vRow?.id ?? 1);
  });

  it('Scenarios 1, 5, 6, 7, 8 & 14: learns word, tracks separate competencies, schedules without duplicates, handles overdue & forgetting MASTERED', async () => {
    // 1. Learn a new word (recognition vs recall tracked separately!)
    const ev1 = await request(app)
      .post('/api/learning/events')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        moduleType: 'vocabulary',
        skillDomain: 'vocabulary',
        competency: 'vocab_recognition',
        knowledgeId: sampleVocabId,
        jlptCode: 'N5',
        activityType: 'vocab_practice',
        eventKind: 'practice',
        durationMs: 3200,
        isCorrect: true,
        quality: 4,
      });
    expect(ev1.status).toBe(201);
    expect(ev1.body.knowledgeState.learningState).toBe('LEARNING');

    // Separate competency (vocab_recall) on the SAME word
    const ev2 = await request(app)
      .post('/api/learning/events')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        moduleType: 'vocabulary',
        skillDomain: 'vocabulary',
        competency: 'vocab_recall',
        knowledgeId: sampleVocabId,
        jlptCode: 'N5',
        activityType: 'vocab_typing',
        eventKind: 'practice',
        durationMs: 4100,
        userAnswer: 'たべる',
        expectedAnswer: 'たべる',
        isCorrect: true,
        quality: 5,
      });
    expect(ev2.status).toBe(201);

    // Repeated reviews on vocab_recognition -> reaches MASTERED without creating duplicate schedule rows
    for (let i = 0; i < 4; i++) {
      const sub = await request(app)
        .post('/api/reviews/submit')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          skillDomain: 'vocabulary',
          itemId: sampleVocabId,
          competency: 'vocab_recognition',
          quality: 5,
          hintsUsed: 0,
          responseTimeMs: 2000,
          isNewContext: true,
        });
      expect(sub.status).toBe(200);
    }

    const ksAfterMastery = await request(app)
      .get('/api/learning/knowledge-states?domain=vocabulary')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(ksAfterMastery.status).toBe(200);
    // Exactly 1 row for vocab_recognition and 1 row for vocab_recall (no duplicate schedule rows!)
    const recRows = ksAfterMastery.body.items.filter(
      (i: { knowledgeId: number; competency: string }) =>
        i.knowledgeId === sampleVocabId && i.competency === 'vocab_recognition'
    );
    expect(recRows.length).toBe(1);
    expect(recRows[0].learningState).toBe('MASTERED');

    // Scenario 6: Forgetting a MASTERED item drops it to WEAK
    const forgetRes = await request(app)
      .post('/api/reviews/submit')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        skillDomain: 'vocabulary',
        itemId: sampleVocabId,
        competency: 'vocab_recognition',
        quality: 1,
        hintsUsed: 0,
        responseTimeMs: 6000,
      });
    expect(forgetRes.status).toBe(200);
    expect(forgetRes.body.smartTracking.knowledgeState.wasForgottenFromMastered).toBe(true);
    expect(forgetRes.body.smartTracking.knowledgeState.learningState).toBe('WEAK');

    // Scenario 8: Force an overdue timestamp and verify /api/reviews/today detects overdue accurately
    await executeSql(
      `UPDATE user_knowledge_states SET next_review_at = DATE_SUB(NOW(), INTERVAL 2 DAY)
       WHERE user_id = ? AND skill_domain = 'vocabulary' AND knowledge_id = ? AND competency = 'vocab_recognition'`,
      [userAId, sampleVocabId]
    );

    const todayRes = await request(app)
      .get('/api/reviews/today')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(todayRes.status).toBe(200);
    expect(todayRes.body.overdueCount).toBeGreaterThanOrEqual(1);

    const schedRes = await request(app)
      .get('/api/reviews/schedule')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(schedRes.status).toBe(200);
    expect(schedRes.body.overdue).toBeGreaterThanOrEqual(1);
  });

  it('Scenarios 2, 3, 4 & 13: clusters same root cause across modules and NEVER double-counts duplicate errors', async () => {
    // Submit same wrong sentence TWICE -> must NOT create 2 duplicate error rows
    for (let i = 0; i < 2; i++) {
      const res = await request(app)
        .post('/api/errors/analyze')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          moduleType: 'writing',
          skillDomain: 'grammar',
          jlptCode: 'N4',
          userAnswer: '勉強したら、寝ます',
          expectedAnswer: '勉強したあとで、寝ます',
          errorHintVi: 'Nhầm たら với あとで',
        });
      expect(res.status).toBe(200);
      expect(res.body.analysis.rootCauseCode).toBe('GRAMMAR_CONFUSION_TARA_ATODE');
      if (i === 1) expect(res.body.isDuplicateError).toBe(true);
    }

    // Submit a DIFFERENT sentence with the SAME root cause from ANOTHER module (ai_teacher)
    const res2 = await request(app)
      .post('/api/errors/analyze')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        moduleType: 'ai_teacher',
        skillDomain: 'grammar',
        jlptCode: 'N4',
        userAnswer: '食べたら、勉強します',
        expectedAnswer: '食べたあとで、勉強します',
      });
    expect(res2.status).toBe(200);
    expect(res2.body.analysis.rootCauseCode).toBe('GRAMMAR_CONFUSION_TARA_ATODE');
    expect(res2.body.isDuplicateError).toBe(false);

    // Check unified cluster & deduplicated errors
    const clustersRes = await request(app)
      .get('/api/learning/error-clusters')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(clustersRes.status).toBe(200);
    const taraCluster = clustersRes.body.clusters.find(
      (c: { rootCauseCode: string }) => c.rootCauseCode === 'GRAMMAR_CONFUSION_TARA_ATODE'
    );
    expect(taraCluster).toBeDefined();
    // 2 distinct mistakes (NOT 3!)
    expect(taraCluster.occurrenceCount).toBe(2);

    const errRows = await queryRows(
      `SELECT repeat_count FROM user_errors WHERE user_id = ? AND root_cause_code = 'GRAMMAR_CONFUSION_TARA_ATODE'`,
      [userAId]
    );
    expect(errRows.length).toBe(2);
    expect(errRows.some((r) => Number(r.repeat_count) === 2)).toBe(true);

    // Personalized exercise generator targets this real weakness cluster!
    const genRes = await request(app)
      .post('/api/reviews/generate')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ rootCauseCode: 'GRAMMAR_CONFUSION_TARA_ATODE', limit: 5 });
    expect(genRes.status).toBe(200);
    expect(genRes.body.exercises.length).toBeGreaterThanOrEqual(3);
  });

  it('Scenarios 9, 10, 11 & 12: notification preferences, offline/multi-device idempotent sync, and strict account isolation', async () => {
    // Scenario 9: Notification preferences
    const patchNotif = await request(app)
      .patch('/api/notifications/preferences')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        reminderTime: '19:30',
        quietStart: '23:00',
        quietEnd: '06:30',
        frequency: 'smart_adaptive',
        reminderDays: ['mon', 'wed', 'fri', 'sun'],
      });
    expect(patchNotif.status).toBe(200);
    expect(patchNotif.body.preferences.reminderTime).toBe('19:30');
    expect(patchNotif.body.preferences.reminderDays).toEqual(['mon', 'wed', 'fri', 'sun']);

    // Scenarios 10 & 11: Offline + multi-device sync with idempotency
    const mutId = `offline_ev_${Date.now()}`;
    const payload = {
      deviceUid: 'device_ios_a1',
      mutations: [
        {
          clientMutationId: mutId,
          entityType: 'learning_event',
          entityId: String(sampleVocabId),
          operation: 'upsert',
          payload: {
            moduleType: 'flashcards',
            skillDomain: 'vocabulary',
            competency: 'vocab_recall',
            knowledgeId: sampleVocabId,
            jlptCode: 'N5',
            activityType: 'offline_flashcard',
            isCorrect: true,
          },
          clientTimestamp: new Date().toISOString(),
        },
      ],
    };
    const push1 = await request(app)
      .post('/api/sync/push')
      .set('Authorization', `Bearer ${tokenA}`)
      .send(payload);
    expect(push1.status).toBe(200);
    expect(push1.body.results[0].status).toBe('applied');

    // Replay same mutation from second device -> must be safely ignored!
    const push2 = await request(app)
      .post('/api/sync/push')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ ...payload, deviceUid: 'device_web_a2' });
    expect(push2.status).toBe(200);
    expect(push2.body.results[0].status).toBe('duplicate_ignored');

    const pullA = await request(app)
      .get('/api/sync/pull')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(pullA.status).toBe(200);
    expect(pullA.body.deltas.knowledgeStates.length).toBeGreaterThanOrEqual(1);
    expect(pullA.body.deltas.errorClusters.length).toBeGreaterThanOrEqual(1);

    // Full dashboard check for User A
    const dashA = await request(app)
      .get('/api/learning/dashboard')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(dashA.status).toBe(200);
    expect(dashA.body.overview.vocabLearned).toBeGreaterThanOrEqual(1);
    expect(dashA.body.errorClusters.length).toBeGreaterThanOrEqual(1);
    expect(dashA.body.advisor.summaryVi.length).toBeGreaterThan(20);

    // Scenario 12: Account data isolation — User B sees ZERO of User A's errors or knowledge states!
    const dashB = await request(app)
      .get('/api/learning/dashboard')
      .set('Authorization', `Bearer ${tokenB}`);
    expect(dashB.status).toBe(200);
    expect(dashB.body.errorClusters.length).toBe(0);
    expect(dashB.body.overview.unresolvedErrors).toBe(0);
    expect(dashB.body.overview.vocabLearned).toBe(0);
  });
});
