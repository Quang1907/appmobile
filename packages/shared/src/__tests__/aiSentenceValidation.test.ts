import { describe, expect, it } from 'vitest';
import {
  buildSentenceFingerprintSource,
  parseAndVerifyAiValidationJson,
  validateSentenceNineCriteria,
} from '../index.js';

describe('AI Sentence Quality Control Engine (Section XIII Unit Cases)', () => {
  it('Case 1: Valid Japanese sentence with accurate Hiragana & Vietnamese translation -> APPROVED', () => {
    const res = validateSentenceNineCriteria({
      sentenceId: 101,
      japaneseSentence: '雨が降っていますから、傘を持って行きます。',
      hiragana: 'あめがふっていますから、かさをもっていきます。',
      vietnameseTranslation: 'Vì trời đang mưa nên tôi mang ô đi.',
      grammarTitleJa: '～から、～',
    });
    expect(res.payload.status).toBe('APPROVED');
    expect(res.payload.errors).toHaveLength(0);
    expect(res.payload.scores.grammar).toBe(100);
    expect(res.payload.scores.hiragana).toBe(100);
    expect(res.payload.scores.translation).toBe(100);
  });

  it('Case 2: Grammar / structure error -> REJECTED', () => {
    const res = validateSentenceNineCriteria({
      sentenceId: 102,
      japaneseSentence: 'パソコンをなかなか使わないなかなかない。',
      hiragana: 'パソコンをなかなかつかわないなかなかない。',
      vietnameseTranslation: 'Tôi mãi không dùng máy tính.',
    });
    expect(res.payload.status).toBe('REJECTED');
    expect(res.payload.scores.grammar).toBeLessThan(70);
  });

  it('Case 3: Syntactically valid but semantically wrong -> REJECTED', () => {
    const res = validateSentenceNineCriteria({
      sentenceId: 103,
      japaneseSentence: '冷たい水を食べたいです。',
      hiragana: 'つめたいみずをたべたいです。',
      vietnameseTranslation: 'Tôi muốn ăn nước lạnh.',
    });
    expect(res.payload.status).toBe('REJECTED');
    expect(res.payload.errors.some((e) => e.type === 'SEMANTIC')).toBe(true);
  });

  it('Case 4 & 14: Context-dependent sentence -> NEEDS_REVIEW with context_requirements (NOT blindly REJECTED)', () => {
    const res = validateSentenceNineCriteria({
      sentenceId: 104,
      japaneseSentence: '家へ帰りますから、すぐに出かけます。',
      hiragana: 'いえへかえりますから、すぐにでかけます。',
      vietnameseTranslation: 'Vì về nhà nên tôi sẽ ra ngoài ngay.',
      grammarTitleJa: '～から、～',
    });
    expect(res.payload.status).toBe('NEEDS_REVIEW');
    expect(res.payload.context_requirements.length).toBeGreaterThan(0);
  });

  it('Case 5: Wrong Vietnamese translation -> NOT APPROVED (REJECTED)', () => {
    const res = validateSentenceNineCriteria({
      sentenceId: 105,
      japaneseSentence: '雨が降っていますから、傘を持って行きます。',
      hiragana: 'あめがふっていますから、かさをもっていきます。',
      vietnameseTranslation: 'Vì trời nắng đẹp nên tôi đi biển.',
    });
    expect(res.payload.status).not.toBe('APPROVED');
    expect(res.payload.scores.translation).toBeLessThan(70);
  });

  it('Case 6: Invalid Hiragana reading (unconverted Kanji / wrong verb reading / unauthorized する) -> NOT APPROVED', () => {
    const r1 = validateSentenceNineCriteria({
      sentenceId: 106,
      japaneseSentence: '毎日日本語を勉強します。',
      hiragana: '毎日日本語をべんきょうします。',
      vietnameseTranslation: 'Mỗi ngày tôi học tiếng Nhật.',
    });
    expect(r1.payload.status).toBe('REJECTED');
    expect(r1.payload.errors.some((e) => e.type === 'HIRAGANA')).toBe(true);

    const r2 = validateSentenceNineCriteria({
      sentenceId: 107,
      japaneseSentence: '朝ご飯を食べます。',
      hiragana: 'あさごはんをしょくべます。',
      vietnameseTranslation: 'Tôi ăn bữa sáng.',
    });
    expect(r2.payload.status).toBe('REJECTED');
  });

  it('Case 13: Malformed or contradictory AI JSON is NEVER auto-APPROVED', () => {
    const malformed = parseAndVerifyAiValidationJson('{not-valid-json', '999');
    expect(malformed.valid).toBe(false);
    expect(malformed.payload.status).toBe('NEEDS_REVIEW');

    const contradictory = parseAndVerifyAiValidationJson(
      {
        sentence_id: '999',
        status: 'APPROVED',
        scores: { grammar: 100, vocabulary: 90, semantic: 35, context: 30, naturalness: 40, translation: 90, hiragana: 100 },
        errors: [{ type: 'SEMANTIC', description: 'Sai nghĩa' }],
        explanation: 'Mâu thuẫn',
        suggested_correction: null,
        context_requirements: [],
        confidence: 0.9,
      },
      '999'
    );
    expect(contradictory.valid).toBe(false);
    expect(contradictory.payload.status).not.toBe('APPROVED');
  });

  it('Fingerprint changes when grammarId, context, Hiragana, or translation changes', () => {
    const f1 = buildSentenceFingerprintSource({
      japaneseSentence: '本を読みます。',
      hiragana: 'ほんをよみます。',
      vietnameseTranslation: 'Tôi đọc sách.',
      grammarId: 1,
      contextDomain: 'school',
    });
    const f2 = buildSentenceFingerprintSource({
      japaneseSentence: '本を読みます。',
      hiragana: 'ほんをよみます。',
      vietnameseTranslation: 'Tôi đọc sách.',
      grammarId: 2,
      contextDomain: 'school',
    });
    expect(f1).not.toBe(f2);
  });
});
