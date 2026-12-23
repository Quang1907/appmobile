import { describe, expect, it } from 'vitest';
import {
  analyzeInterClauseRelation,
  auditSentenceQuality,
  filterCompatibleVocabulary,
  generateCommonMistakesForGrammar,
  type GrammarCompatibilityRule,
  type GrammarItem,
  type VocabularyItem,
} from '../index.js';

function makeVerb(overrides: Partial<VocabularyItem>): VocabularyItem {
  return {
    id: 1001,
    canonicalKey: 'verb-kaeru',
    kanji: '帰る',
    hiragana: 'かえる',
    katakana: null,
    romaji: 'kaeru',
    hanViet: 'QUY',
    primaryMeaningVi: 'về nhà',
    primaryMeaningEn: 'return home',
    wordTypeCode: 'verb_group1',
    wordTypeNameVi: 'Động từ nhóm 1',
    wordParentCategory: 'verb',
    verbGroupCode: 'group1',
    verbGroupNumber: 1,
    transitivity: 'intransitive',
    jlptCode: 'N5',
    lessonId: 5,
    lessonNumber: 5,
    usageNoteVi: null,
    tags: [],
    ...overrides,
  };
}

function makeGrammar(overrides: Partial<GrammarItem>): GrammarItem {
  return {
    id: 116,
    slug: 'kara-reason',
    titleJa: '～から、～',
    titleRomaji: '~kara, ~',
    meaningVi: 'vì ~ nên ~',
    meaningEn: 'because ~',
    jlptCode: 'N5',
    lessonId: 9,
    lessonNumber: 9,
    summaryVi: 'Diễn đạt nguyên nhân, lý do.',
    detailedExplanationVi: 'Vế trước nêu nguyên nhân, vế sau nêu kết quả hợp lý.',
    nuanceVi: null,
    followingClauseRuleVi: 'Vế sau phải là hệ quả hợp lý của vế trước.',
    exceptionsVi: null,
    patterns: [
      {
        id: 1,
        patternOrder: 1,
        formulaJa: 'V / Aい / Aなだ / Nだ + から、～',
        formulaVi: 'Mệnh đề nguyên nhân + から、kết quả',
        connectorJa: 'から',
        connectorKana: 'から',
        notesVi: null,
      },
    ],
    compatibilityRules: [],
    ...overrides,
  };
}

describe('Sentence Semantic, Logic & Inter-Clause Quality Audit Engine', () => {
  it('1. Flags 「家へ帰りますから、すぐに出かけます。」 as NEEDS_CONTEXT (contradictory direction without context)', () => {
    const res = auditSentenceQuality({
      sentenceJa: '家へ帰りますから、すぐに出かけます。',
      meaningVi: 'Vì tôi về nhà nên sẽ ra ngoài ngay.',
      grammarTitleJa: '～から、～',
    });
    expect(res.status).toBe('NEEDS_CONTEXT');
    expect(res.interClause.isMultiClause).toBe(true);
    expect(res.interClause.connectorJa).toBe('から');
    expect(res.interClause.hasContradiction).toBe(true);
    expect(res.interClause.needsExtraContext).toBe(true);
    expect(res.requiredContextVi).toBeTruthy();
  });

  it('2. Approves natural 「～から」 sentences with logical cause-effect (all 7 criteria A–G pass)', () => {
    const samples = [
      { ja: '雨が降っていますから、傘を持って行きます。', vi: 'Vì trời đang mưa nên tôi mang ô đi.' },
      { ja: '疲れていますから、今日は早く寝ます。', vi: 'Vì mệt nên hôm nay tôi đi ngủ sớm.' },
      { ja: '明日は試験がありますから、今晩勉強します。', vi: 'Vì ngày mai có bài kiểm tra nên tối nay tôi học bài.' },
    ];
    for (const s of samples) {
      const res = auditSentenceQuality({ sentenceJa: s.ja, meaningVi: s.vi, grammarTitleJa: '～から、～' });
      expect(res.status).toBe('VERIFIED');
      expect(res.overallScore).toBe(100);
      expect(res.criteria).toHaveLength(7);
      expect(res.criteria.every((c) => c.passed)).toBe(true);
    }
  });

  it('3. Dynamic composition of 帰る + ～から NEVER generates 「家へ帰りますから、すぐに出かけます。」', () => {
    const v = makeVerb({});
    const g = makeGrammar({});
    const rule: GrammarCompatibilityRule = {
      id: 999,
      grammarId: 116,
      patternId: 1,
      wordTypeCode: 'verb_group1',
      verbGroupCode: 'group1',
      requiredConjugation: 'masu',
      prefixJa: '',
      suffixJa: 'から',
      suffixKana: 'から',
      requiredTag: null,
      excludedTag: null,
      transitivityFilter: 'any',
      followingClauseType: 'result_clause',
      followingClauseHintVi: 'Vế kết quả hợp lý',
      transformationRuleVi: 'Vます + から',
      exceptionNotesVi: null,
      exampleBaseJa: null,
      exampleTransformedJa: null,
    };
    g.compatibilityRules = [rule];
    const matches = filterCompatibleVocabulary(g, [v]);
    expect(matches.length).toBeGreaterThan(0);
    const plan = matches[0].composition!;
    expect(plan.suggestedFullSentenceJa).not.toContain('すぐに出かけます');
    const audit = auditSentenceQuality({
      sentenceJa: plan.suggestedFullSentenceJa,
      meaningVi: plan.suggestedFullSentenceVi,
      grammarTitleJa: g.titleJa,
    });
    expect(audit.status).toBe('VERIFIED');
  });

  it('4. Detects cause-effect, contrast, purpose, simultaneous, and conditional contradictions', () => {
    const c1 = auditSentenceQuality({
      sentenceJa: '今日は元気なので、会社を休みます。',
      meaningVi: 'Vì hôm nay khỏe mạnh nên tôi nghỉ làm.',
    });
    expect(c1.status).toBe('NEEDS_FIX');
    expect(c1.interClause.hasContradiction).toBe(true);

    const c2 = auditSentenceQuality({
      sentenceJa: 'よく寝るために、毎日貯金しています。',
      meaningVi: 'Để ngủ ngon, mỗi ngày tôi đều tiết kiệm tiền.',
    });
    expect(c2.status).toBe('NEEDS_FIX');
    expect(c2.interClause.hasPurpose).toBe(true);

    const c3 = auditSentenceQuality({
      sentenceJa: 'ご飯を食べながら、ご飯を食べます。',
      meaningVi: 'Vừa ăn cơm vừa ăn cơm.',
    });
    expect(c3.status).toBe('NEEDS_FIX');
  });

  it('5. Recognizes all key clause connectors accurately', () => {
    expect(analyzeInterClauseRelation('電車が遅れたので、会議に間に合いませんでした。').connectorJa).toBe('ので');
    expect(analyzeInterClauseRelation('たくさん勉強したのに、試験が難しかったです。').hasContrast).toBe(true);
    expect(analyzeInterClauseRelation('音楽を聞きながら、勉強します。').connectorType).toBe('simultaneous');
    expect(analyzeInterClauseRelation('ご飯を食べてから、出かけます。').hasTemporalSequence).toBe(true);
    expect(analyzeInterClauseRelation('雨が降ったら、試合は中止です。').hasCondition).toBe(true);
    expect(analyzeInterClauseRelation('日本語が上手になるように、毎日練習しています。').hasPurpose).toBe(true);
  });

  it('6. Detects translation mismatch (Criterion G)', () => {
    const res = auditSentenceQuality({
      sentenceJa: '雨が降っていますから、傘を持って行きます。',
      meaningVi: 'Vì trời nắng đẹp nên tôi đi biển.',
    });
    expect(res.status).toBe('NEEDS_FIX');
    expect(res.criteria.find((c) => c.code === 'G')?.passed).toBe(false);
  });

  it('7. Generates at least 3 categorized typical mistakes per grammar with corrections', () => {
    const g = makeGrammar({});
    const mistakes = generateCommonMistakesForGrammar(g, '雨が降っていますから、傘を持って行きます。');
    expect(mistakes.length).toBeGreaterThanOrEqual(3);
    for (const m of mistakes) {
      expect(m.wrongSentenceJa.length).toBeGreaterThan(3);
      expect(m.reasonVi.length).toBeGreaterThan(10);
      expect(m.correctedSentenceJa.length).toBeGreaterThan(3);
      expect(m.whyBetterVi.length).toBeGreaterThan(10);
    }
  });

  it('8. Does NOT false-positive on authentic Japanese idioms/endings (ますます, までです, でできています, のに。, と思います, もさることながら)', () => {
    const authentic = [
      { ja: 'これから、家で働く人がますます増えていくと思います。', vi: 'Từ nay về sau tôi nghĩ số người làm việc tại nhà sẽ ngày càng tăng.' },
      { ja: 'この銀行は午前9時から午後3時までです。', vi: 'Ngân hàng này mở cửa từ 9 giờ sáng đến 3 giờ chiều.' },
      { ja: 'この机は木でできています。', vi: 'Cái bàn này được làm bằng gỗ.' },
      { ja: 'もっと早く相談してくれればよかったのに。', vi: 'Giá như bạn bàn bạc với tôi sớm hơn thì tốt biết mấy.' },
      { ja: '日本の電車はとても便利だと思います。', vi: 'Tôi nghĩ tàu điện Nhật Bản rất tiện lợi.' },
      { ja: '新商品の売上規模もさることながら、若年層での認知度が急上昇したことが最大の成果だ。', vi: 'Không chỉ quy mô doanh số sản phẩm mới mà việc độ nhận diện ở giới trẻ tăng vọt mới là thành quả lớn nhất.' },
    ];
    for (const s of authentic) {
      const res = auditSentenceQuality({ sentenceJa: s.ja, meaningVi: s.vi });
      expect(res.status).toBe('VERIFIED');
    }
  });
});
