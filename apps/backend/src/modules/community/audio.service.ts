import { kanaToRomaji, katakanaToHiragana, normalizeJapaneseInput } from '@sakura/shared';
import { recordSkillAttempt } from '../learning/progress.service.js';
import { audioRepository } from './audio.repository.js';
import type { ListeningDrillsQuery, PronunciationCheckInput } from './audio.types.js';

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i += 1) dp[i]![0] = i;
  for (let j = 0; j <= n; j += 1) dp[0]![j] = j;
  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i]![j] = Math.min(dp[i - 1]![j]! + 1, dp[i]![j - 1]! + 1, dp[i - 1]![j - 1]! + cost);
    }
  }
  return dp[m]![n]!;
}

export const audioService = {
  async getListeningDrills(query: ListeningDrillsQuery) {
    const { sentences, tokenRows } = await audioRepository.findListeningSentences(query);

    const tokensBySentence = new Map<number, Record<string, unknown>[]>();
    for (const t of tokenRows) {
      const sid = Number(t.sentence_id);
      const list = tokensBySentence.get(sid);
      if (list) list.push(t);
      else tokensBySentence.set(sid, [t]);
    }

    const cleanSurf = (t: Record<string, unknown>) => String(t.surface_ja ?? '').replace(/[、。！？\s]/g, '');

    const drills = sentences.map((s) => {
      const tokens = tokensBySentence.get(Number(s.id)) ?? [];
      const blankToken =
        tokens.find((t) => t.is_grammar_target && cleanSurf(t).length >= 2) ??
        tokens.find((t) => cleanSurf(t).length >= 2 && cleanSurf(t).length <= 12) ??
        tokens[Math.floor(tokens.length / 2)] ??
        null;
      const ansJa = blankToken ? cleanSurf(blankToken) : String(s.text_ja).replace(/[、。]/g, '');
      const ansKana = blankToken
        ? String(blankToken.reading_kana ?? ansJa).replace(/[、。！？\s]/g, '')
        : String(s.reading_kana).replace(/[、。]/g, '');

      return {
        id: Number(s.id),
        textJa: s.text_ja,
        readingKana: s.reading_kana,
        romaji: s.romaji,
        meaningVi: s.meaning_vi,
        jlptCode: s.jlpt_code,
        lessonId: s.lesson_id ? Number(s.lesson_id) : null,
        lessonNumber: s.lesson_number ? Number(s.lesson_number) : null,
        lessonTitleVi: s.lesson_title_vi ? String(s.lesson_title_vi) : null,
        grammarTitleJa: s.grammar_title_ja,
        grammarMeaningVi: s.grammar_meaning_vi ? String(s.grammar_meaning_vi) : null,
        blankAnswer: ansJa,
        blankAnswerKana: ansKana,
        maskedTextJa: blankToken && ansJa ? String(s.text_ja).replace(ansJa, '（　　　）') : '（　　　）',
      };
    });

    return { total: drills.length, drills };
  },

  async checkPronunciation(body: PronunciationCheckInput, userId: number | null) {
    // Bỏ toàn bộ dấu câu (, . 、 。 ! ? ・ 「 」 ...) và khoảng trắng ngắt quãng khi chấm điểm phát âm
    const stripPunctuation = (s: string) =>
      normalizeJapaneseInput(katakanaToHiragana(s)).replace(
        /[,.\s\u3000、。！？!?・「」『』（）()~～〜\-—…：:;；]/g,
        ''
      );

    const normTargetJa = stripPunctuation(body.targetJa);
    const normTargetKana = stripPunctuation(body.targetKana);
    const normSpoken = stripPunctuation(body.spokenText);

    const romTarget = kanaToRomaji(normTargetKana).replace(/[^a-z0-9]/gi, '').toLowerCase();
    const romSpoken = kanaToRomaji(normSpoken).replace(/[^a-z0-9]/gi, '').toLowerCase();

    const dJa = levenshtein(normTargetJa, normSpoken);
    const dKana = levenshtein(normTargetKana, normSpoken);
    const dRom = levenshtein(romTarget, romSpoken);

    const sJa = 1 - dJa / Math.max(1, normTargetJa.length, normSpoken.length);
    const sKana = 1 - dKana / Math.max(1, normTargetKana.length, normSpoken.length);
    const sRom = 1 - dRom / Math.max(1, romTarget.length, romSpoken.length);

    const score = Math.max(0, Math.min(100, Math.round(Math.max(sJa, sKana, sRom) * 100)));
    const passed = score >= 72;

    const feedbackVi =
      score >= 90
        ? `Phát âm chuẩn bản xứ (${score}/100)! Ngữ điệu rõ ràng và chính xác.`
        : passed
          ? `Phát âm tốt (${score}/100)! Chú ý kéo rõ trường âm và ngắt âm っ để tự nhiên hơn.`
          : `Độ khớp hiện đạt ${score}/100. Hãy nghe lại tốc độ 0.75x và đọc rõ từng âm tiết: "${body.targetKana}".`;

    let xpEarned = 0;
    if (userId) {
      const outcome = await recordSkillAttempt({
        userId,
        skillDomain: 'speaking',
        itemId: body.sentenceId ?? null,
        isCorrect: passed,
        quality: score >= 90 ? 5 : passed ? 4 : 1,
        activityType: 'pronunciation_practice',
        metadata: { score, targetJa: body.targetJa, spokenText: body.spokenText },
      });
      xpEarned = outcome.xpEarned;
    }

    return {
      score,
      passed,
      targetJa: body.targetJa,
      targetKana: body.targetKana,
      spokenText: body.spokenText,
      feedbackVi,
      xpEarned,
    };
  },
};
