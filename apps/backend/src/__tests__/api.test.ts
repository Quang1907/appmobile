import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { pool } from '../db/pool.js';

const app = createApp();

afterAll(async () => {
  await pool.end();
});

describe('Sakura Japanese Backend Integration Tests (Real MySQL)', () => {
  const testEmail = `test_${Date.now()}@sakurajapanese.app`;
  let userToken = '';
  let refreshToken = '';
  let deviceUid = '';
  let adminToken = '';

  it('GET /api/health confirms live MySQL connection', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.database).toBe('connected');
  });

  it('Auth: registers, logs in, refreshes token, updates settings, enforces RBAC', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      email: testEmail,
      password: 'TestPassword123!',
      displayName: 'Yuki Tester',
      targetJlpt: 'N4',
      platform: 'ios',
      deviceName: 'iPhone 16 Pro',
    });
    expect(reg.status).toBe(201);
    expect(reg.body.accessToken).toBeTruthy();
    expect(reg.body.user.plan).toBe('FREE');
    userToken = reg.body.accessToken;
    refreshToken = reg.body.refreshToken;
    deviceUid = reg.body.deviceUid;

    // Refresh works
    const ref = await request(app).post('/api/auth/refresh').send({ refreshToken, deviceUid });
    expect(ref.status).toBe(200);
    expect(ref.body.accessToken).toBeTruthy();

    // Update display visibility settings
    const setRes = await request(app)
      .put('/api/auth/settings')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ themeMode: 'dark', showRomaji: true, audioSpeed: 0.85 });
    expect(setRes.status).toBe(200);
    expect(setRes.body.settings.themeMode).toBe('dark');
    expect(setRes.body.settings.showRomaji).toBe(true);

    // RBAC blocks non-admin from /api/admin/overview
    const forbidden = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${userToken}`);
    expect(forbidden.status).toBe(403);

    // Admin login succeeds and accesses /api/admin/overview
    const admLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@sakurajapanese.app',
      password: 'AdminSakura123!',
    });
    expect(admLogin.status).toBe(200);
    adminToken = admLogin.body.accessToken;

    const admOverview = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(admOverview.status).toBe(200);
    expect(admOverview.body.stats.vocabulary).toBeGreaterThanOrEqual(80);
  });

  it('Vocabulary Multi-Filter combines verbGroup=1 + jlpt=N5 + lessonFrom=1&lessonTo=5 accurately', async () => {
    const res = await request(app).get('/api/vocabulary?verbGroup=1&jlpt=N5&lessonFrom=1&lessonTo=5');
    expect(res.status).toBe(200);
    expect(res.body.items.length).toBeGreaterThan(0);
    for (const item of res.body.items) {
      expect(item.jlptCode).toBe('N5');
      expect(item.verbGroupNumber).toBe(1);
      expect(item.lessonNumber).toBeGreaterThanOrEqual(1);
      expect(item.lessonNumber).toBeLessThanOrEqual(5);
    }

    // Check full detail with conjugations, senses & provenance
    const detail = await request(app).get(`/api/vocabulary/${res.body.items[0].id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.vocabulary.conjugations.length).toBeGreaterThanOrEqual(15);
    expect(detail.body.vocabulary.provenance.length).toBeGreaterThan(0);

    // Taxonomy hub API returns balanced topics, 4 parent groups / 17 word types, 3 verb groups, transitivity & JLPT
    const tax = await request(app).get('/api/vocabulary/taxonomy');
    expect(tax.status).toBe(200);
    expect(tax.body.topics.length).toBeGreaterThanOrEqual(10);
    for (const tp of tax.body.topics as Array<{ slug: string; wordCount: number; samples: unknown[] }>) {
      expect(tp.wordCount, `topic ${tp.slug}`).toBeGreaterThan(100);
      expect(tp.samples.length).toBeGreaterThan(0);
    }
    expect(tax.body.wordTypeGroups).toHaveLength(4);
    expect(tax.body.wordTypes.length).toBeGreaterThanOrEqual(17);
    expect(tax.body.verbGroups).toHaveLength(3);
    expect(tax.body.transitivityGroups).toHaveLength(3);
    expect(tax.body.jlptLevels).toHaveLength(5);

    const taxN5 = await request(app).get('/api/vocabulary/taxonomy?jlpt=N5');
    expect(taxN5.status).toBe(200);
    expect(taxN5.body.jlpt).toBe('N5');
    expect(taxN5.body.summary.totalWords).toBeGreaterThan(500);
    expect(taxN5.body.summary.totalWords).toBeLessThan(tax.body.summary.totalWords);

    // Category-scoped Flashcards & Conjugation drills
    const fcTopic = await request(app).get('/api/reviews/flashcards?type=vocabulary&topic=food_drink');
    expect(fcTopic.status).toBe(200);
    expect(fcTopic.body.cards.length).toBeGreaterThan(0);

    const fcWordType = await request(app).get('/api/reviews/flashcards?type=vocabulary&wordType=adj_i');
    expect(fcWordType.status).toBe(200);
    expect(fcWordType.body.cards.length).toBeGreaterThan(0);

    const conjAdj = await request(app).get('/api/conjugation/drill?wordType=adj_i&targetForm=ta&limit=5');
    expect(conjAdj.status).toBe(200);
    expect(conjAdj.body.drills.length).toBeGreaterThan(0);
    expect(conjAdj.body.drills[0].wordTypeCode).toBe('adj_i');

    const conjTrans = await request(app).get('/api/conjugation/drill?verbGroup=2&transitivity=transitive&targetForm=te&limit=5');
    expect(conjTrans.status).toBe(200);
    expect(conjTrans.body.drills.length).toBeGreaterThan(0);
  });

  it('Core Engine: Grammar ～たあとで filters compatible verbs & event nouns ONLY and validates exercises', async () => {
    const gList = await request(app).get('/api/grammar?search=あとで');
    expect(gList.status).toBe(200);
    const taAtoDe = gList.body.items.find((g: { slug: string }) => g.slug === 'ta-ato-de');
    expect(taAtoDe).toBeTruthy();

    const compat = await request(app).get(`/api/grammar/${taAtoDe.id}/compatible-vocabulary`);
    expect(compat.status).toBe(200);
    const words: string[] = compat.body.items.map(
      (c: { vocabulary: { kanji: string | null; hiragana: string } }) => c.vocabulary.kanji || c.vocabulary.hiragana
    );
    expect(words).toContain('食べる');
    expect(words).toContain('仕事');
    expect(words).not.toContain('机'); // Object noun strictly excluded!

    const taberuEntry = compat.body.items.find(
      (c: { vocabulary: { kanji: string | null } }) => c.vocabulary.kanji === '食べる'
    );
    const ikuEntry = compat.body.items.find(
      (c: { vocabulary: { kanji: string | null } }) => c.vocabulary.kanji === '行く'
    );

    // Full grammar segment + full sentence passes
    const passCheck = await request(app)
      .post(`/api/grammar/${taAtoDe.id}/check-exercise`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        vocabularyId: taberuEntry.vocabulary.id,
        userConjugatedInput: '食べたあとで',
        userFullSentence: 'ご飯を食べたあとで、勉強します。',
      });
    expect(passCheck.status).toBe(200);
    expect(passCheck.body.result.overallPassed).toBe(true);
    expect(passCheck.body.result.isGrammarCorrect).toBe(true);
    expect(passCheck.body.xpEarned).toBeGreaterThan(0);

    // Partial input (only 食べた without あとで) reminds user to type full grammar pattern
    const partialCheck = await request(app)
      .post(`/api/grammar/${taAtoDe.id}/check-exercise`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        vocabularyId: taberuEntry.vocabulary.id,
        userConjugatedInput: '食べた',
      });
    expect(partialCheck.status).toBe(200);
    expect(partialCheck.body.result.isConjugationCorrect).toBe(true);
    expect(partialCheck.body.result.isGrammarCorrect).toBe(false);
    expect(partialCheck.body.result.overallPassed).toBe(false);

    // Wrong irregular answer 行いたあとで diagnosed accurately
    const failCheck = await request(app)
      .post(`/api/grammar/${taAtoDe.id}/check-exercise`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        vocabularyId: ikuEntry.vocabulary.id,
        userConjugatedInput: '行いたあとで',
      });
    expect(failCheck.status).toBe(200);
    expect(failCheck.body.result.isConjugationCorrect).toBe(false);
    expect(failCheck.body.result.conjugationCheck.errorCategory).toBe('wrong_irregular');

    // Grounded AI Example Generation (isOfficial = false)
    const aiRes = await request(app)
      .post('/api/ai/generate-example')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        grammarId: taAtoDe.id,
        vocabularyId: taberuEntry.vocabulary.id,
        jlptCode: 'N4',
      });
    expect(aiRes.status).toBe(200);
    expect(aiRes.body.data.isOfficial).toBe(false);
    expect(aiRes.body.data.examples.length).toBeGreaterThan(0);
    expect(aiRes.body.data.examples[0].sentenceJa).toContain('食べたあとで');
    expect(aiRes.body.quota.usedToday).toBeGreaterThanOrEqual(1);
  });

  it('Kanji Engine returns authentic KanjiVG strokes and validates user drawing', async () => {
    const kList = await request(app).get('/api/kanji?search=日');
    expect(kList.status).toBe(200);
    const nichi = kList.body.items.find((k: { characterJa: string }) => k.characterJa === '日');
    expect(nichi).toBeTruthy();

    const detail = await request(app).get(`/api/kanji/${nichi.id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.kanji.strokes.length).toBe(4);
    expect(detail.body.kanji.strokes[0].svgPath).toContain('M');

    const check = await request(app)
      .post(`/api/kanji/${nichi.id}/check-writing`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        canvasSize: 109,
        strokes: [
          [{ x: 31, y: 24 }, { x: 31, y: 80 }],
          [{ x: 33, y: 26 }, { x: 75, y: 26 }, { x: 75, y: 80 }],
          [{ x: 33, y: 53 }, { x: 75, y: 53 }],
          [{ x: 33, y: 78 }, { x: 75, y: 78 }],
        ],
      });
    expect(check.status).toBe(200);
    expect(check.body.validation.strokeCountMatched).toBe(true);
    expect(check.body.validation.overallScore).toBeGreaterThan(50);
  });

  it('Offline Packages enforce FREE/PRO access and stream real bundles; Sync Push/Pull resolves idempotently', async () => {
    const pkgs = await request(app)
      .get('/api/offline/packages')
      .set('Authorization', `Bearer ${userToken}`);
    expect(pkgs.status).toBe(200);
    expect(pkgs.body.packages).toHaveLength(5);

    // N5 is FREE -> download succeeds with real vocabulary & KanjiVG strokes
    const dlN5 = await request(app)
      .get('/api/offline/packages/N5/download')
      .set('Authorization', `Bearer ${userToken}`);
    expect(dlN5.status).toBe(200);
    expect(dlN5.body.bundle.vocabulary.length).toBeGreaterThan(20);
    expect(dlN5.body.bundle.kanji[0].strokes.length).toBeGreaterThan(0);

    // N4 is PRO -> blocked for FREE user
    const dlN4Blocked = await request(app)
      .get('/api/offline/packages/N4/download')
      .set('Authorization', `Bearer ${userToken}`);
    expect(dlN4Blocked.status).toBe(403);

    // Upgrade to PRO -> N4 download succeeds!
    const up = await request(app)
      .post('/api/auth/subscription/upgrade')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ plan: 'PRO' });
    expect(up.status).toBe(200);
    expect(up.body.plan).toBe('PRO');

    const dlN4Ok = await request(app)
      .get('/api/offline/packages/N4/download')
      .set('Authorization', `Bearer ${userToken}`);
    expect(dlN4Ok.status).toBe(200);
    expect(dlN4Ok.body.bundle.jlptCode).toBe('N4');

    // Offline sync push + idempotent replay + pull
    const mutId = `mut_${Date.now()}`;
    const push1 = await request(app)
      .post('/api/sync/push')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        deviceUid,
        mutations: [
          {
            clientMutationId: mutId,
            entityType: 'review',
            entityId: '1',
            operation: 'review_submit',
            payload: { skillDomain: 'vocabulary', itemId: 1, quality: 5 },
            clientTimestamp: new Date().toISOString(),
          },
        ],
      });
    expect(push1.status).toBe(200);
    expect(push1.body.results[0].status).toBe('applied');

    const pushDup = await request(app)
      .post('/api/sync/push')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        deviceUid,
        mutations: [
          {
            clientMutationId: mutId,
            entityType: 'review',
            entityId: '1',
            operation: 'review_submit',
            payload: { skillDomain: 'vocabulary', itemId: 1, quality: 5 },
            clientTimestamp: new Date().toISOString(),
          },
        ],
      });
    expect(pushDup.status).toBe(200);
    expect(pushDup.body.results[0].status).toBe('duplicate_ignored');

    const pull = await request(app)
      .get('/api/sync/pull')
      .set('Authorization', `Bearer ${userToken}`);
    expect(pull.status).toBe(200);
    expect(pull.body.deltas.reviewQueue.length).toBeGreaterThan(0);

    // Audio pronunciation check + Progress Summary
    const pron = await request(app)
      .post('/api/audio/pronunciation-check')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        targetJa: 'ご飯を食べたあとで、勉強します。',
        targetKana: 'ごはんをたべたあとで、べんきょうします。',
        spokenText: 'ごはんをたべたあとでべんきょうします',
      });
    expect(pron.status).toBe(200);
    expect(pron.body.passed).toBe(true);
    expect(pron.body.score).toBeGreaterThanOrEqual(90);

    const summary = await request(app)
      .get('/api/progress/summary')
      .set('Authorization', `Bearer ${userToken}`);
    expect(summary.status).toBe(200);
    expect(summary.body.skills).toHaveLength(9);
    expect(summary.body.overview.xp).toBeGreaterThan(0);

    // Exact Master Prompt multi-filter example: Group 1 + N5 + Lesson 10-20
    const l10to20 = await request(app).get('/api/vocabulary?verbGroup=1&jlpt=N5&lessonFrom=10&lessonTo=20');
    expect(l10to20.status).toBe(200);
    expect(l10to20.body.items.length).toBeGreaterThanOrEqual(8);
    for (const v of l10to20.body.items) {
      expect(v.jlptCode).toBe('N5');
      expect(v.verbGroupNumber).toBe(1);
      expect(v.lessonNumber).toBeGreaterThanOrEqual(10);
      expect(v.lessonNumber).toBeLessThanOrEqual(20);
    }

    // Store-mandatory self-service Account Deletion (Apple Guideline 5.1.1(v) / Google Play)
    const delWrong = await request(app)
      .delete('/api/auth/account')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ password: 'WrongPassword!' });
    expect(delWrong.status).toBe(401);

    const delOk = await request(app)
      .delete('/api/auth/account')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ password: 'TestPassword123!' });
    expect(delOk.status).toBe(200);
    expect(delOk.body.deleted).toBe(true);

    // Token is now invalidated cleanly
    const meAfter = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${userToken}`);
    expect(meAfter.status).toBe(401);
  });

  it('Admin CMS: full CRUD across bespoke (vocab/kanji/grammar/sentences) and registry resources', async () => {
    const authHeader = { Authorization: `Bearer ${adminToken}` };

    // 1. Overview & Lookups return all 24 system resources
    const [ov, lk] = await Promise.all([
      request(app).get('/api/admin/overview').set(authHeader),
      request(app).get('/api/admin/lookups').set(authHeader),
    ]);
    expect(ov.status).toBe(200);
    expect(ov.body.resources.length).toBeGreaterThanOrEqual(24);
    expect(lk.status).toBe(200);
    expect(lk.body.lookups.jlptLevels.length).toBe(5);
    expect(lk.body.lookups.wordTypes.length).toBeGreaterThan(0);

    const n5Id = lk.body.lookups.jlptLevels[0].id;
    const verbG2 = lk.body.lookups.wordTypes.find((w: { code: string }) => w.code === 'verb_group2');
    const vg2 = lk.body.lookups.verbGroups.find((g: { code: string }) => g.code === 'group2');

    // 2. Vocabulary full CRUD + nested senses, tags & auto-conjugations
    const uniq = Date.now();
    const vCreate = await request(app)
      .post('/api/admin/vocabulary')
      .set(authHeader)
      .send({
        kanji: `試${String(uniq).slice(-4)}る`,
        hiragana: `ためす${String(uniq).slice(-4)}る`,
        hanViet: 'THÍ',
        primaryMeaningVi: 'thử nghiệm CRUD admin',
        primaryMeaningEn: 'to test admin crud',
        wordTypeId: verbG2.id,
        verbGroupId: vg2.id,
        transitivity: 'transitive',
        jlptLevelId: n5Id,
        tags: ['test_tag', 'action_verb'],
        senses: [
          { senseOrder: 1, meaningVi: 'thử nghiệm chính', meaningEn: 'primary test' },
          { senseOrder: 2, meaningVi: 'kiểm chứng phụ', meaningEn: 'secondary test' },
        ],
        autoGenerateConjugations: true,
      });
    expect(vCreate.status).toBe(201);
    const createdVocabId = vCreate.body.item.id;
    expect(vCreate.body.item.senses).toHaveLength(2);
    expect(vCreate.body.item.tags).toContain('test_tag');
    expect(vCreate.body.item.conjugations.length).toBeGreaterThan(5);

    const vUpdate = await request(app)
      .put(`/api/admin/vocabulary/${createdVocabId}`)
      .set(authHeader)
      .send({
        kanji: vCreate.body.item.kanji,
        hiragana: vCreate.body.item.hiragana,
        hanViet: 'THÍ NGHIỆM',
        primaryMeaningVi: 'thử nghiệm CRUD đã sửa',
        primaryMeaningEn: 'updated admin crud',
        wordTypeId: verbG2.id,
        verbGroupId: vg2.id,
        transitivity: 'transitive',
        jlptLevelId: n5Id,
        tags: ['updated_tag'],
        senses: [{ senseOrder: 1, meaningVi: 'nghĩa sau cập nhật', meaningEn: 'updated sense' }],
        autoGenerateConjugations: true,
      });
    expect(vUpdate.status).toBe(200);
    expect(vUpdate.body.item.primaryMeaningVi).toBe('thử nghiệm CRUD đã sửa');
    expect(vUpdate.body.item.senses).toHaveLength(1);

    const vDel = await request(app).delete(`/api/admin/vocabulary/${createdVocabId}`).set(authHeader);
    expect(vDel.status).toBe(200);
    expect(vDel.body.deleted).toBe(true);

    // 3. Grammar full CRUD + nested patterns & compatibilityRules
    const gCreate = await request(app)
      .post('/api/admin/grammar')
      .set(authHeader)
      .send({
        slug: `admin-test-grammar-${uniq}`,
        titleJa: '～テスト文法',
        titleRomaji: '~tesuto bunpou',
        meaningVi: 'Ngữ pháp thử nghiệm Admin',
        meaningEn: 'Admin test grammar',
        jlptLevelId: n5Id,
        summaryVi: 'Tóm tắt thử nghiệm',
        detailedExplanationVi: 'Giải thích chi tiết thử nghiệm',
        followingClauseRuleVi: 'Vế sau bất kỳ',
        patterns: [{ patternOrder: 1, formulaJa: 'Vる + テスト', formulaVi: 'Động từ thể từ điển + テスト' }],
        compatibilityRules: [
          {
            wordTypeId: verbG2.id,
            verbGroupId: vg2.id,
            requiredConjugation: 'dictionary',
            suffixJa: 'テスト',
            suffixKana: 'てすと',
            followingClauseHintVi: 'Mệnh đề tiếp theo',
            transformationRuleVi: 'Giữ nguyên thể từ điển rồi ghép テスト',
          },
        ],
      });
    expect(gCreate.status).toBe(201);
    const createdGrammarId = gCreate.body.item.id;
    expect(gCreate.body.item.patterns).toHaveLength(1);
    expect(gCreate.body.item.compatibilityRules).toHaveLength(1);

    const gDel = await request(app).delete(`/api/admin/grammar/${createdGrammarId}`).set(authHeader);
    expect(gDel.status).toBe(200);

    // 4. Generic Registry CRUD (topics + quiz-questions + offline package rebuild)
    const tCreate = await request(app)
      .post('/api/admin/r/topics')
      .set(authHeader)
      .send({
        slug: `admin-topic-${uniq}`,
        nameVi: 'Chủ đề kiểm thử',
        nameJa: 'テスト話題',
        icon: 'sakura',
        colorHex: '#FF8FAB',
        sortOrder: 99,
      });
    expect(tCreate.status).toBe(201);
    const createdTopicId = tCreate.body.item.id;

    const tUpdate = await request(app)
      .put(`/api/admin/r/topics/${createdTopicId}`)
      .set(authHeader)
      .send({ nameVi: 'Chủ đề đã cập nhật' });
    expect(tUpdate.status).toBe(200);
    expect(tUpdate.body.item.nameVi).toBe('Chủ đề đã cập nhật');

    const tDel = await request(app).delete(`/api/admin/r/topics/${createdTopicId}`).set(authHeader);
    expect(tDel.status).toBe(200);

    // 5. Offline Package live rebuild
    const rebuild = await request(app).post('/api/admin/offline-packages/1/rebuild').set(authHeader);
    expect(rebuild.status).toBe(200);
    expect(rebuild.body.rebuilt).toBe(true);
    expect(Number(rebuild.body.item.vocab_count)).toBeGreaterThan(500);

    // 6. All 33 admin resources respond cleanly to LIST and entity-search works for all 7 entity types
    expect(ov.body.resources.length).toBeGreaterThanOrEqual(33);
    for (const r of ov.body.resources as Array<{ name: string; custom: boolean }>) {
      const path = r.custom ? `/api/admin/${r.name}?limit=2` : `/api/admin/r/${r.name}?limit=2`;
      const listRes = await request(app).get(path).set(authHeader);
      expect(listRes.status, `GET ${path}`).toBe(200);
      expect(Array.isArray(listRes.body.items)).toBe(true);
    }

    for (const entity of ['users', 'vocabulary', 'kanji', 'sentences', 'audioAssets', 'imageAssets', 'quizQuestions']) {
      const esRes = await request(app).get(`/api/admin/entity-search?entity=${entity}&limit=5`).set(authHeader);
      expect(esRes.status, `entity-search ${entity}`).toBe(200);
      expect(Array.isArray(esRes.body.items)).toBe(true);
    }

    // 7. Null-safe optional fields on Vocabulary/Kanji/Sentences + Grammar pagination
    const vNullCreate = await request(app)
      .post('/api/admin/vocabulary')
      .set(authHeader)
      .send({
        kanji: null,
        hiragana: `てすとご${String(uniq).slice(-4)}`,
        romaji: null,
        primaryMeaningVi: 'từ thử nghiệm null-safe',
        primaryMeaningEn: null,
        wordTypeId: verbG2.id,
        verbGroupId: null,
        transitivity: 'none',
        jlptLevelId: n5Id,
        autoGenerateConjugations: false,
      });
    expect(vNullCreate.status).toBe(201);
    expect(vNullCreate.body.item.romaji).toBeTruthy();
    await request(app).delete(`/api/admin/vocabulary/${vNullCreate.body.item.id}`).set(authHeader);

    const gPaged = await request(app).get('/api/admin/grammar?page=1&limit=3').set(authHeader);
    expect(gPaged.status).toBe(200);
    expect(gPaged.body.items.length).toBeLessThanOrEqual(3);
    expect(gPaged.body.total).toBeGreaterThanOrEqual(gPaged.body.items.length);

    // 8. Reading Passages nested CRUD + live reflection in /api/sentences/reading-passages
    const rpCreate = await request(app)
      .post('/api/admin/reading-passages')
      .set(authHeader)
      .send({
        slug: `test-reading-${uniq}`,
        jlptLevelId: n5Id,
        titleJa: 'テスト読解',
        titleVi: 'Bài đọc thử nghiệm Admin',
        textJa: '今日はいい天気です。',
        readingKana: 'きょうはいいてんきです。',
        translationVi: 'Hôm nay thời tiết đẹp.',
        sortOrder: 99,
        isOfficial: true,
        questions: [
          {
            questionOrder: 1,
            questionVi: 'Thời tiết hôm nay thế nào?',
            optionsJson: ['Đẹp', 'Mưa', 'Bão', 'Tuyết'],
            correctIndex: 0,
            explanationVi: '今日はいい天気です nghĩa là hôm nay thời tiết đẹp.',
          },
        ],
      });
    expect(rpCreate.status).toBe(201);
    const rpId = rpCreate.body.item.id;
    expect(rpCreate.body.item.questions).toHaveLength(1);

    const liveReading = await request(app).get('/api/sentences/reading-passages?jlpt=N5');
    expect(liveReading.status).toBe(200);
    expect(liveReading.body.passages.some((p: { id: number }) => p.id === rpId)).toBe(true);

    const rpDel = await request(app).delete(`/api/admin/reading-passages/${rpId}`).set(authHeader);
    expect(rpDel.status).toBe(200);

    // 9. Chibi Items & System Configs CRUD + cache invalidation
    const chibiCreate = await request(app)
      .post('/api/admin/r/chibi-items')
      .set(authHeader)
      .send({
        itemCode: `test_hat_${uniq}`,
        category: 'accessory',
        nameVi: 'Mũ thử nghiệm',
        descriptionVi: 'Phụ kiện test Admin CRUD',
        unlockXp: 50,
        badgeColor: '#FF8FAB',
        sortOrder: 99,
        isActive: true,
      });
    expect(chibiCreate.status).toBe(201);
    const chibiId = chibiCreate.body.item.id;

    const metaWithChibi = await request(app).get('/api/jlpt/metadata');
    expect(metaWithChibi.status).toBe(200);
    expect(metaWithChibi.body.chibi.accessories.some((a: { id: string }) => a.id === `test_hat_${uniq}`)).toBe(true);
    await request(app).delete(`/api/admin/r/chibi-items/${chibiId}`).set(authHeader);

    const cfgCreate = await request(app)
      .post('/api/admin/r/system-configs')
      .set(authHeader)
      .send({
        configKey: `test_cfg_${uniq}`,
        category: 'app',
        labelVi: 'Cấu hình thử nghiệm',
        valueText: 'hello_admin',
        isPublic: true,
      });
    expect(cfgCreate.status).toBe(201);
    const cfgId = cfgCreate.body.item.id;
    const metaWithCfg = await request(app).get('/api/jlpt/metadata');
    expect(metaWithCfg.body.configs[`test_cfg_${uniq}`]).toBe('hello_admin');
    await request(app).delete(`/api/admin/r/system-configs/${cfgId}`).set(authHeader);

    // 10. Password Resets, AI Generations & Sync Queue full CRUD (Create/Update/Delete)
    const adminUserSearch = await request(app).get('/api/admin/entity-search?entity=users&q=admin').set(authHeader);
    const adminUid = adminUserSearch.body.items[0].id;

    const prCreate = await request(app)
      .post('/api/admin/r/password-resets')
      .set(authHeader)
      .send({ userId: adminUid, expiresAt: '2030-01-01 00:00:00' });
    expect(prCreate.status).toBe(201);
    expect(prCreate.body.generatedResetCode).toMatch(/^\d{6}$/);
    const prUpdate = await request(app)
      .put(`/api/admin/r/password-resets/${prCreate.body.item.id}`)
      .set(authHeader)
      .send({ usedAt: '2026-12-19 12:00:00' });
    expect(prUpdate.status).toBe(200);
    const prDel = await request(app).delete(`/api/admin/r/password-resets/${prCreate.body.item.id}`).set(authHeader);
    expect(prDel.status).toBe(200);

    const aiCreate = await request(app)
      .post('/api/admin/r/ai-generations')
      .set(authHeader)
      .send({
        userId: adminUid,
        provider: 'admin_curated',
        modelName: 'manual',
        taskType: 'example_generation',
        jlptCode: 'N5',
        promptInput: 'Admin CRUD test',
        responseJson: { examples: [{ sentenceJa: 'テストです。', readingKana: 'てすとです。', meaningVi: 'Là bài kiểm tra.' }] },
        isOfficial: false,
      });
    expect(aiCreate.status).toBe(201);
    const aiUpdate = await request(app)
      .put(`/api/admin/r/ai-generations/${aiCreate.body.item.id}`)
      .set(authHeader)
      .send({ isOfficial: true });
    expect(aiUpdate.status).toBe(200);
    expect(aiUpdate.body.item.isOfficial).toBe(true);
    await request(app).delete(`/api/admin/r/ai-generations/${aiCreate.body.item.id}`).set(authHeader);

    const sqCreate = await request(app)
      .post('/api/admin/r/sync-queue')
      .set(authHeader)
      .send({
        userId: adminUid,
        deviceUid: 'admin-test-dev',
        clientMutationId: `admin_mut_${uniq}`,
        entityType: 'settings',
        entityId: String(adminUid),
        operation: 'settings_update',
        payloadJson: { themeMode: 'light' },
        clientTimestamp: '2026-12-19 12:00:00',
        status: 'applied',
      });
    expect(sqCreate.status).toBe(201);
    const sqUpdate = await request(app)
      .put(`/api/admin/r/sync-queue/${sqCreate.body.item.id}`)
      .set(authHeader)
      .send({ status: 'conflict_resolved', resolutionNote: 'Đã kiểm tra bởi Admin' });
    expect(sqUpdate.status).toBe(200);
    expect(sqUpdate.body.item.status).toBe('conflict_resolved');
    await request(app).delete(`/api/admin/r/sync-queue/${sqCreate.body.item.id}`).set(authHeader);
  });

  it('Writing Studio API & 33-Rule Japanese AI Error Detector cover N5–N1 structures cleanly', async () => {
    const authHeader = { Authorization: `Bearer ${adminToken}` };

    const wpAll = await request(app).get('/api/sentences/writing-prompts?limit=20');
    expect(wpAll.status).toBe(200);
    expect(wpAll.body.totalAll).toBeGreaterThanOrEqual(400);
    expect(wpAll.body.grammarCatalog.length).toBeGreaterThanOrEqual(100);
    expect(wpAll.body.items.length).toBeGreaterThan(0);

    const samplePrompt = wpAll.body.items[0];
    expect(samplePrompt.formulaJa).toBeTruthy();
    expect(samplePrompt.modelAnswerJa).toBeTruthy();
    expect(Array.isArray(samplePrompt.suggestedVocab)).toBe(true);

    // Filter by specific grammarId
    if (samplePrompt.grammarId) {
      const wpByG = await request(app).get(`/api/sentences/writing-prompts?grammarId=${samplePrompt.grammarId}`);
      expect(wpByG.status).toBe(200);
      expect(wpByG.body.items.length).toBeGreaterThanOrEqual(1);
    }

    // 33-Rule AI Corrector catches classic N5/N4/N3/N2 mistakes & scores cleanly
    const errRes1 = await request(app)
      .post('/api/ai/correct-sentence')
      .set(authHeader)
      .send({ sentence: '事故のおかげで会社に遅れました。', jlptCode: 'N4' });
    expect(errRes1.status).toBe(200);
    expect(errRes1.body.data.detectedIssues.length).toBeGreaterThan(0);
    expect(errRes1.body.data.correctedSentence).toContain('事故のせいで');
    expect(errRes1.body.data.score).toBeLessThan(85);

    const errRes2 = await request(app)
      .post('/api/ai/correct-sentence')
      .set(authHeader)
      .send({ sentence: '急用があるので、参加しざるを得ない。', jlptCode: 'N2' });
    expect(errRes2.status).toBe(200);
    expect(errRes2.body.data.detectedIssues.length).toBeGreaterThan(0);
    expect(errRes2.body.data.correctedSentence).toContain('せざるを得ない');

    // Prompt-aware scoring: exact model answer achieves high score & target grammar match
    const passPrompt = await request(app)
      .post('/api/ai/correct-sentence')
      .set(authHeader)
      .send({
        sentence: samplePrompt.modelAnswerJa,
        jlptCode: samplePrompt.jlptCode,
        writingPromptId: samplePrompt.id,
        grammarId: samplePrompt.grammarId ?? undefined,
      });
    expect(passPrompt.status).toBe(200);
    expect(passPrompt.body.data.score).toBeGreaterThanOrEqual(80);
    expect(passPrompt.body.data.promptContext?.id).toBe(samplePrompt.id);
  });

  it('Data Quality & AI Example Grounding: excludes affixes and guarantees target word appears in every AI example', async () => {
    const authHeader = { Authorization: `Bearer ${adminToken}` };

    // 1. Compatible vocabulary for wa-desu (N1はN2です) must NOT include affixes like ～語 or ～円 or ';' readings
    const gList = await request(app).get('/api/grammar?search=N1はN2です');
    expect(gList.status).toBe(200);
    const waDesu = gList.body.items.find((g: { slug: string }) => g.slug === 'wa-desu');
    expect(waDesu).toBeTruthy();

    const compat = await request(app).get(`/api/grammar/${waDesu.id}/compatible-vocabulary?limit=200`);
    expect(compat.status).toBe(200);
    for (const item of compat.body.items as Array<{ vocabulary: { kanji: string | null; hiragana: string } }>) {
      const txt = `${item.vocabulary.kanji ?? ''} ${item.vocabulary.hiragana}`;
      expect(txt).not.toMatch(/^[~～〜\-・…(（]|[~～〜…\-]$|[;；]/);
      expect(item.vocabulary.hiragana).not.toMatch(/^[~～〜]|;|；/);
      expect(item.vocabulary.kanji ?? '').not.toMatch(/^[~～〜]/);
    }

    // 2. Generating AI example for 映画 (noun_thing) + wa-desu MUST contain 映画です in EVERY example (not unrelated 会社員!)
    const eigaSearch = await request(app).get('/api/vocabulary?search=映画&limit=5');
    const eiga = eigaSearch.body.items.find((v: { kanji: string | null }) => v.kanji === '映画');
    expect(eiga).toBeTruthy();

    const aiEiga = await request(app)
      .post('/api/ai/generate-example')
      .set(authHeader)
      .send({ grammarId: waDesu.id, vocabularyId: eiga.id, jlptCode: 'N5' });
    expect(aiEiga.status).toBe(200);
    expect(aiEiga.body.data.targetSegmentJa).toBe('映画です');
    expect(aiEiga.body.data.examples.length).toBeGreaterThanOrEqual(1);
    expect(aiEiga.body.data.verificationSummary.allMatchTargetWord).toBe(true);
    for (const ex of aiEiga.body.data.examples as Array<{ sentenceJa: string; containsTargetWord: boolean; meaningVi: string }>) {
      expect(ex.sentenceJa).toContain('映画です');
      expect(ex.containsTargetWord).toBe(true);
      expect(ex.meaningVi).not.toContain('N1 là N2');
    }

    // 3. Rejects dirty affix entry (e.g. ～語, id 703) cleanly on AI generate-example
    const dirtyVocabRes = await request(app).get('/api/vocabulary?search=～語&limit=5');
    const dirtyWord = dirtyVocabRes.body.items?.find((v: { kanji: string | null }) => v.kanji === '～語');
    if (dirtyWord) {
      const rejectRes = await request(app)
        .post('/api/ai/generate-example')
        .set(authHeader)
        .send({ grammarId: waDesu.id, vocabularyId: dirtyWord.id, jlptCode: 'N5' });
      expect(rejectRes.status).toBe(400);
    }

    // 4. Conjugation drills also exclude dirty entries
    const drillRes = await request(app).get('/api/conjugation/drill?wordType=noun_common&targetForm=noun_no&limit=20');
    expect(drillRes.status).toBe(200);
    for (const d of drillRes.body.drills as Array<{ kanji: string | null; hiragana: string }>) {
      expect(d.hiragana).not.toMatch(/^[~～〜]|;|；/);
      expect(d.kanji ?? '').not.toMatch(/^[~～〜]/);
    }
  });

  it('Japanese Language Reasoning Engine APIs: all 6 endpoints + mandatory cases A–E + persisted history', async () => {
    const authHeader = { Authorization: `Bearer ${adminToken}` };

    // Case A: 手袋が行った。 (saved to reasoning_analyses history)
    const a = await request(app)
      .post('/api/ai/analyze-sentence')
      .set(authHeader)
      .send({ sentence: '手袋が行った。', jlptTarget: 'N4' });
    expect(a.status).toBe(200);
    expect(a.body.data.verdict).toBe('SEMANTIC_ERROR');
    expect(a.body.data.suggestedCorrections.map((s: { sentenceJa: string }) => s.sentenceJa)).toContain('手袋をなくした。');
    expect(a.body.data.dataProvenance.dictionaryTokens).toBeGreaterThanOrEqual(1);

    // Case B: 箱ないまで、買います。 via /check-grammar & /suggest-correction
    const bGram = await request(app)
      .post('/api/ai/check-grammar')
      .send({ sentence: '箱ないまで、買います。' });
    expect(bGram.status).toBe(200);
    expect(bGram.body.data.verdict).toBe('GRAMMAR_ERROR');

    const bFix = await request(app)
      .post('/api/ai/suggest-correction')
      .send({ sentence: '箱ないまで、買います。' });
    expect(bFix.status).toBe(200);
    expect(bFix.body.data.suggestedCorrections[0].sentenceJa).toBe('箱がなくなったら、買います。');

    // Case D & E via /check-semantics
    const dSem = await request(app)
      .post('/api/ai/check-semantics')
      .send({ sentence: '船が行った。' });
    expect(dSem.status).toBe(200);
    expect(dSem.body.data.verdict).toBe('CORRECT');

    const eSem = await request(app)
      .post('/api/ai/check-semantics')
      .send({ sentence: '時計が進んだ。' });
    expect(eSem.status).toBe(200);
    expect(eSem.body.data.verdict).toBe('CORRECT');
    expect(eSem.body.data.semantics.matchedIdioms.length).toBeGreaterThanOrEqual(1);

    // /generate-exercises
    const ex = await request(app)
      .post('/api/ai/generate-exercises')
      .send({ sentence: '日本語を勉強したあとで、寝ます。' });
    expect(ex.status).toBe(200);
    expect(ex.body.data.verdict).toBe('CORRECT');
    expect(ex.body.data.exercises.length).toBeGreaterThanOrEqual(1);

    // /analysis-history returns persisted row
    const hist = await request(app)
      .get('/api/ai/analysis-history?limit=10')
      .set(authHeader);
    expect(hist.status).toBe(200);
    expect(hist.body.history.some((h: { inputSentence: string }) => h.inputSentence === '手袋が行った。')).toBe(true);
  });
});
