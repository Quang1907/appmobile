import { describe, expect, it } from 'vitest';
import {
  analyzeFifteenLayers,
  buildGrammarRuleProfile,
  composeVietnameseCombinedMeaning,
  FIFTEEN_LAYER_RULE_VERSION,
} from '../index.js';
import type { GrammarItem, VocabularyItem } from '../index.js';

describe('15-Layer Japanese Compatibility Analysis Suite (All 15 Required Categories)', () => {
  it('1. Câu đúng cấu trúc và đúng ngữ nghĩa (VALID)', () => {
    const r = analyzeFifteenLayers({
      sentenceJa: 'ラーメンを食べたいです。',
      translationVi: 'Tôi muốn ăn mì ramen.',
    });
    expect(r.verdict).toBe('VALID');
    expect(r.overallScore).toBe(100);
    expect(r.failedLayers).toHaveLength(0);
    expect(r.layers).toHaveLength(15);
  });

  it('2. Câu đúng cấu trúc nhưng sai ngữ nghĩa (INVALID - eating liquid)', () => {
    const r = analyzeFifteenLayers({
      sentenceJa: '水を食べたいです。',
      translationVi: 'Tôi muốn ăn nước.',
    });
    expect(r.verdict).toBe('INVALID');
    expect(r.failedLayers.some((l) => l.layerKey === 'objectCompatibility')).toBe(true);
  });

  it('3. Câu sai từ loại (INVALID - interjection in noun slot)', () => {
    const r = analyzeFifteenLayers({ sentenceJa: 'いいえを確認します。' });
    expect(r.verdict).toBe('INVALID');
    expect(r.failedLayers.some((l) => l.layerKey === 'pos')).toBe(true);
  });

  it('4. Câu sai dạng chia (INVALID - morphology error)', () => {
    const r1 = analyzeFifteenLayers({ sentenceJa: 'コーヒーを飲まないければいけない。' });
    expect(r1.verdict).toBe('INVALID');
    expect(r1.failedLayers.some((l) => l.layerKey === 'morphology')).toBe(true);

    const r2 = analyzeFifteenLayers({ sentenceJa: 'これは高いすぎる。' });
    expect(r2.verdict).toBe('INVALID');
    expect(r2.failedLayers.some((l) => l.layerKey === 'morphology')).toBe(true);
  });

  it('5. Câu sai trợ từ (INVALID - missing の / な / double particle)', () => {
    const r1 = analyzeFifteenLayers({ sentenceJa: '仕事あとで勉強します。' });
    expect(r1.verdict).toBe('INVALID');
    expect(r1.failedLayers.some((l) => l.layerKey === 'particle')).toBe(true);

    const r2 = analyzeFifteenLayers({ sentenceJa: '静かので寝ます。' });
    expect(r2.verdict).toBe('INVALID');
    expect(r2.failedLayers.some((l) => l.layerKey === 'particle')).toBe(true);
  });

  it('6. Câu sai chủ thể (INVALID - inanimate subject with cognition verb)', () => {
    const r = analyzeFifteenLayers({ sentenceJa: '机は日本語が分かります。' });
    expect(r.verdict).toBe('INVALID');
    expect(r.failedLayers.some((l) => l.layerKey === 'subjectCompatibility')).toBe(true);
  });

  it('7. Câu sai đối tượng (INVALID - drinking solid object / wrong collocation)', () => {
    const r1 = analyzeFifteenLayers({ sentenceJa: '本を飲みます。' });
    expect(r1.verdict).toBe('INVALID');
    expect(r1.failedLayers.some((l) => l.layerKey === 'objectCompatibility')).toBe(true);

    const r2 = analyzeFifteenLayers({ sentenceJa: '薬を食べます。' });
    expect(r2.verdict).toBe('INVALID');
    expect(r2.failedLayers.some((l) => l.layerKey === 'collocation')).toBe(true);
  });

  it('8. Câu sai ngữ cảnh (INVALID - shopping request for action noun / skill adj for desk)', () => {
    const r1 = analyzeFifteenLayers({ sentenceJa: '仕事をください。' });
    expect(r1.verdict).toBe('INVALID');
    expect(r1.failedLayers.some((l) => l.layerKey === 'context')).toBe(true);

    const r2 = analyzeFifteenLayers({ sentenceJa: '机が下手です。' });
    expect(r2.verdict).toBe('INVALID');
    expect(r2.failedLayers.some((l) => l.layerKey === 'context')).toBe(true);
  });

  it('9. Câu sai kính ngữ (INVALID - self Sonkeigo & superior Kenjougo)', () => {
    const r1 = analyzeFifteenLayers({ sentenceJa: '私は本をお読みになります。' });
    expect(r1.verdict).toBe('INVALID');
    expect(r1.failedLayers.some((l) => l.layerKey === 'honorific')).toBe(true);

    const r2 = analyzeFifteenLayers({ sentenceJa: '先生が荷物をお持ちします。' });
    expect(r2.verdict).toBe('INVALID');
    expect(r2.failedLayers.some((l) => l.layerKey === 'honorific')).toBe(true);

    const ok = analyzeFifteenLayers({ sentenceJa: '先生は本をお読みになります。' });
    expect(ok.verdict).toBe('VALID');
  });

  it('10. Câu sai logic (INVALID - tense contradiction & redundant action)', () => {
    const r1 = analyzeFifteenLayers({ sentenceJa: '昨日学校へ行きます。' });
    expect(r1.verdict).toBe('INVALID');
    expect(r1.failedLayers.some((l) => l.layerKey === 'temporal')).toBe(true);

    const r2 = analyzeFifteenLayers({ sentenceJa: '行きに行く。' });
    expect(r2.verdict).toBe('INVALID');
    expect(r2.failedLayers.some((l) => l.layerKey === 'sentenceLogic')).toBe(true);
  });

  it('11. Câu không tự nhiên (UNNATURAL - とても + negative adj)', () => {
    const r = analyzeFifteenLayers({ sentenceJa: 'これはとても高くない。' });
    expect(r.verdict).toBe('UNNATURAL');
    expect(r.failedLayers.some((l) => l.layerKey === 'naturalness')).toBe(true);
  });

  it('12. Câu có nhiều nghĩa (～ている: progressive 食べている vs resultative 結婚している)', () => {
    const rule = {
      id: 1, grammarId: 576, wordTypeCode: 'verb_group2' as const, verbGroupCode: 'group2' as const,
      requiredConjugation: 'te' as const, prefixJa: '', suffixJa: 'いる', suffixKana: 'いる',
      requiredTag: null, excludedTag: null, transitivityFilter: 'any' as const,
      followingClauseType: 'sentence_end', followingClauseHintVi: '', transformationRuleVi: 'Vて + いる',
    };
    const taberu: VocabularyItem = {
      id: 1, canonicalKey: '食べる:たべる', kanji: '食べる', hiragana: 'たべる', katakana: null, romaji: 'taberu',
      hanViet: null, primaryMeaningVi: 'ăn', primaryMeaningEn: 'eat', wordTypeCode: 'verb_group2',
      wordTypeNameVi: 'Động từ nhóm 2', wordParentCategory: 'verb', verbGroupCode: 'group2',
      transitivity: 'transitive', jlptCode: 'N5', lessonId: 1, tags: [],
    };
    const kekkon: VocabularyItem = {
      id: 2, canonicalKey: '結婚する:けっこんする', kanji: '結婚する', hiragana: 'けっこんする', katakana: null, romaji: 'kekkonsuru',
      hanViet: null, primaryMeaningVi: 'kết hôn', primaryMeaningEn: 'marry', wordTypeCode: 'verb_group3',
      wordTypeNameVi: 'Động từ nhóm 3', wordParentCategory: 'verb', verbGroupCode: 'group3',
      transitivity: 'intransitive', jlptCode: 'N5', lessonId: 1, tags: [],
    };
    const m1 = composeVietnameseCombinedMeaning({ rule, vocabulary: taberu, trailingJa: 'いる', leadingJa: '', expectedSegmentKanji: '食べている' });
    const m2 = composeVietnameseCombinedMeaning({ rule, vocabulary: kekkon, trailingJa: 'いる', leadingJa: '', expectedSegmentKanji: '結婚している' });
    expect(m1).toBe('đang ăn');
    expect(m2).toContain('trạng thái');
  });

  it('13. Câu chỉ đúng trong điều kiện đặc biệt (CONDITIONAL - poetic personification)', () => {
    const r = analyzeFifteenLayers({ sentenceJa: '風が歌っている。' });
    expect(r.verdict).toBe('CONDITIONAL');
    expect(r.conditionalNoteVi).toContain('nhân hóa');
  });

  it('14. Câu có nhiều mệnh đề kết hợp (VALID multi-clause vs INVALID incomplete clause)', () => {
    const ok = analyzeFifteenLayers({ sentenceJa: '音楽を聞きながら勉強して、あとで寝ます。' });
    expect(ok.verdict).toBe('VALID');

    const incomplete = analyzeFifteenLayers({ sentenceJa: 'ご飯を食べたあとで。' });
    expect(incomplete.verdict).toBe('INVALID');
    expect(incomplete.failedLayers.some((l) => l.layerKey === 'sentenceLogic')).toBe(true);
  });

  it('15. Câu đúng nhưng bản dịch sai (INVALID - translation polarity mismatch) + 17-field profile builder', () => {
    const badTrans = analyzeFifteenLayers({
      sentenceJa: '書いてもいいです。',
      translationVi: 'Không được viết.',
    });
    expect(badTrans.verdict).toBe('INVALID');
    expect(badTrans.translationAligned).toBe(false);
    expect(badTrans.translationFeedbackVi).toContain('CHO PHÉP');

    const okTrans = analyzeFifteenLayers({
      sentenceJa: '書いてもいいです。',
      translationVi: 'Viết cũng được.',
    });
    expect(okTrans.verdict).toBe('VALID');
    expect(okTrans.translationAligned).toBe(true);

    // Verify 17-field GrammarStructuredRuleProfile builder
    const sampleGrammar: Pick<
      GrammarItem,
      'id' | 'slug' | 'titleJa' | 'meaningVi' | 'summaryVi' | 'detailedExplanationVi' | 'nuanceVi' | 'patterns' | 'compatibilityRules'
    > = {
      id: 379,
      slug: 'ga-jouzu-heta',
      titleJa: 'Nが上手です / 下手です',
      meaningVi: 'Giỏi về N / Kém về N',
      summaryVi: 'Dùng cho kỹ năng, năng lực hoặc bộ môn.',
      detailedExplanationVi: 'N phải là danh từ chỉ kỹ năng.',
      nuanceVi: null,
      patterns: [{ id: 1, patternOrder: 1, formulaJa: 'N + が上手です', formulaVi: 'N + giỏi', connectorJa: 'が上手です', connectorKana: 'がじょうずです' }],
      compatibilityRules: [
        {
          id: 1, grammarId: 379, wordTypeCode: 'noun_common', verbGroupCode: null,
          requiredConjugation: 'dictionary', prefixJa: '', suffixJa: 'が上手です', suffixKana: 'がじょうずです',
          requiredTag: null, excludedTag: null, transitivityFilter: 'any',
          followingClauseType: 'sentence_end', followingClauseHintVi: '', transformationRuleVi: 'N + が上手です',
        },
      ],
    };
    const profile = buildGrammarRuleProfile({ grammar: sampleGrammar });
    expect(profile.ruleVersion).toBe(FIFTEEN_LAYER_RULE_VERSION);
    expect(profile.compatibleSemanticDomains).toContain('skill_activity');
    expect(profile.sensesVi.length).toBeGreaterThanOrEqual(2);
    expect(profile.invalidExamples[0]?.ja).toBe('机が下手です。');
  });
});
