import { Ionicons } from '@expo/vector-icons';
import { normalizeJapaneseInput } from '@sakura/shared';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, {
  BounceIn,
  FadeInDown,
  FadeInRight,
  FadeOutLeft,
  ZoomIn,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { ChibiMascot } from '../../../components/ChibiMascot';
import { FuriganaText } from '../../../components/FuriganaText';
import { JlptBadge, PosBadge } from '../../../components/PosBadge';
import { SakuraButton, SakuraCard, SpeakButton } from '../../../components/SakuraPrimitives';
import { speakJapanese, stopSpeaking } from '../../../lib/speech';
import { useAppStore } from '../../../store/useAppStore';
import { useSakuraTheme } from '../../../theme/sakuraTheme';
import type { BilingualReadingPassage } from '../../practice/components/ReadingPassageCard';

export interface SlideshowLessonData {
  lesson: {
    id: number;
    jlptCode: string;
    lessonNumber: number;
    titleVi: string;
    titleJa: string;
    summaryVi: string;
    studyNotesVi?: string | null;
    keyCaveats?: {
      objectives?: string[];
      grammarComparisons?: Array<{ pair: string; differenceVi: string }>;
      commonMistakes?: Array<{ wrongVi: string; rightVi: string; reasonVi: string }>;
      studyTips?: string[];
    } | null;
    vocabCount: number;
    grammarCount: number;
    kanjiCount: number;
    sentenceCount: number;
  };
  vocabulary: Array<{
    id: number;
    kanji: string | null;
    hiragana: string;
    romaji: string;
    han_viet: string | null;
    primary_meaning_vi: string;
    word_type_code?: string;
    word_type_name_vi: string;
    verb_group_number?: number | null;
  }>;
  grammar: Array<{
    id: number;
    title_ja: string;
    title_romaji: string;
    meaning_vi: string;
    summary_vi: string;
    detailed_explanation_vi?: string | null;
    nuance_vi?: string | null;
    following_clause_rule_vi?: string;
    exceptions_vi?: string | null;
    patterns: Array<{ formulaJa: string; formulaVi: string; notesVi?: string | null }>;
    compatibilityRules?: Array<{
      wordTypeCode: string;
      requiredConjugation: string;
      transformationRuleVi: string;
      exampleBaseJa: string | null;
      exampleTransformedJa: string | null;
    }>;
    examples: Array<{
      textJa: string;
      readingKana: string;
      meaningVi: string;
      conjugatedSegmentJa?: string;
      explanationVi?: string;
    }>;
  }>;
  kanji: Array<{
    id: number;
    character_ja: string;
    han_viet: string;
    meaning_vi: string;
    stroke_count: number;
  }>;
  sentences: Array<{
    id: number;
    textJa: string;
    readingKana: string;
    meaningVi: string;
    grammarTitleJa: string | null;
  }>;
  readings?: BilingualReadingPassage[];
}

type ChapterKey =
  | 'intro'
  | 'notes'
  | 'vocab'
  | 'kanji'
  | 'grammar'
  | 'sentences'
  | 'reading'
  | 'summary';

type SlideItem =
  | { kind: 'intro'; id: string; chapter: ChapterKey; label: string }
  | { kind: 'notes'; id: string; chapter: ChapterKey; label: string }
  | {
      kind: 'vocab';
      id: string;
      chapter: ChapterKey;
      label: string;
      vocab: SlideshowLessonData['vocabulary'][number];
      indexInSection: number;
      totalInSection: number;
    }
  | {
      kind: 'quiz';
      id: string;
      chapter: ChapterKey;
      label: string;
      promptJa: string;
      promptReading: string;
      questionVi: string;
      options: string[];
      correctOption: string;
    }
  | {
      kind: 'kanji';
      id: string;
      chapter: ChapterKey;
      label: string;
      kanji: SlideshowLessonData['kanji'][number];
      indexInSection: number;
      totalInSection: number;
    }
  | {
      kind: 'grammar_intro';
      id: string;
      chapter: ChapterKey;
      label: string;
      grammar: SlideshowLessonData['grammar'][number];
      indexInSection: number;
      totalInSection: number;
    }
  | {
      kind: 'grammar_rules';
      id: string;
      chapter: ChapterKey;
      label: string;
      grammar: SlideshowLessonData['grammar'][number];
      indexInSection: number;
      totalInSection: number;
    }
  | {
      kind: 'grammar_example';
      id: string;
      chapter: ChapterKey;
      label: string;
      grammar: SlideshowLessonData['grammar'][number];
      example: SlideshowLessonData['grammar'][number]['examples'][number];
      exampleIndex: number;
      totalExamples: number;
      indexInSection: number;
      totalInSection: number;
    }
  | {
      kind: 'sentence_study';
      id: string;
      chapter: ChapterKey;
      label: string;
      sentence: SlideshowLessonData['sentences'][number];
      chunks: Array<{ text: string; roleVi: string }>;
      indexInSection: number;
      totalInSection: number;
    }
  | {
      kind: 'scramble';
      id: string;
      chapter: ChapterKey;
      label: string;
      sentenceJa: string;
      readingKana: string;
      meaningVi: string;
      grammarTitleJa?: string | null;
      chunks: string[];
      shuffledChunks: string[];
    }
  | {
      kind: 'fill';
      id: string;
      chapter: ChapterKey;
      label: string;
      fullJa: string;
      readingKana: string;
      maskedJa: string;
      answerJa: string;
      answerKana: string;
      meaningVi: string;
      grammarTitleJa?: string | null;
    }
  | {
      kind: 'reading';
      id: string;
      chapter: ChapterKey;
      label: string;
      passage: BilingualReadingPassage;
    }
  | { kind: 'summary'; id: string; chapter: ChapterKey; label: string };

function shuffleArr<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

/**
 * Grammar-aware Japanese bunsetsu (phrasal chunk) splitter.
 * Splits cleanly AFTER particles / clause connectors (は, が, を, に, で, へ, と, も, から, まで, 、)
 * while NEVER splitting inside copulas (です/でした/でしょう/ではありません) or inside Kanji compounds.
 */
function splitBunsetsuChunks(sentence: string): Array<{ text: string; roleVi: string }> {
  const clean = sentence.trim().replace(/[。！？!?]+$/, '');
  if (!clean) return [];

  // Protect multi-char endings and connectors so we never slice inside them
  const BOUNDARY_RE =
    /(ではありません|じゃありません|から|まで|より|ので|のに|けど|けれど|、|は|が|を|に|で|へ|と|も)/g;

  const chunks: string[] = [];
  let cursor = 0;
  let m: RegExpExecArray | null;

  while ((m = BOUNDARY_RE.exec(clean)) !== null) {
    const token = m[0];
    const endIdx = m.index + token.length;

    // Never split 'で' if it's part of です / でした / でしょう / ではありません
    if (
      token === 'で' &&
      (clean.startsWith('です', m.index) ||
        clean.startsWith('でした', m.index) ||
        clean.startsWith('でしょう', m.index) ||
        clean.startsWith('ではありません', m.index))
    ) {
      continue;
    }

    // Never split if the resulting piece would be just 1 char (e.g. a lone particle)
    const piece = clean.slice(cursor, endIdx).trim();
    if (piece.length >= 2 && endIdx < clean.length - 1) {
      chunks.push(piece);
      cursor = endIdx;
    }
  }

  const tail = clean.slice(cursor).trim();
  if (tail) {
    if (chunks.length > 0 && tail.length <= 2) {
      chunks[chunks.length - 1] += tail;
    } else {
      chunks.push(tail);
    }
  }

  // Merge if too many tiny chunks (> 6)
  while (chunks.length > 6) {
    let minIdx = 0;
    let minLen = Infinity;
    for (let i = 0; i < chunks.length - 1; i++) {
      const sum = chunks[i]!.length + chunks[i + 1]!.length;
      if (sum < minLen) {
        minLen = sum;
        minIdx = i;
      }
    }
    chunks.splice(minIdx, 2, chunks[minIdx]! + chunks[minIdx + 1]!);
  }

  return chunks.map((text, idx) => {
    const isLast = idx === chunks.length - 1;
    let roleVi = 'Thành phần câu';
    if (isLast) roleVi = 'Vị ngữ / Mẫu ngữ pháp chính';
    else if (text.endsWith('は') || text.endsWith('も')) roleVi = 'Chủ đề câu (Topic)';
    else if (text.endsWith('が')) roleVi = 'Chủ ngữ / Đối tượng (が)';
    else if (text.endsWith('を')) roleVi = 'Tân ngữ trực tiếp (を)';
    else if (text.endsWith('に') || text.endsWith('へ')) roleVi = 'Thời gian / Đích đến (に/へ)';
    else if (text.endsWith('で')) roleVi = 'Địa điểm / Phương tiện (で)';
    else if (text.endsWith('と')) roleVi = 'Cùng với / Liệt kê (と)';
    else if (text.endsWith('から') || text.endsWith('まで')) roleVi = 'Mốc thời gian / Nguyên nhân';
    else if (text.endsWith('、')) roleVi = 'Mệnh đề mở đầu / Trạng ngữ';
    return { text, roleVi };
  });
}

function buildLessonSlides(data: SlideshowLessonData): SlideItem[] {
  const slides: SlideItem[] = [
    { kind: 'intro', id: 'intro', chapter: 'intro', label: 'Mở đầu' },
  ];

  // 1. Study Notes & Caveats slide
  if (data.lesson.studyNotesVi || data.lesson.keyCaveats) {
    slides.push({ kind: 'notes', id: 'notes', chapter: 'notes', label: 'Lưu ý & Mục tiêu' });
  }

  // 2. Vocabulary Quiz Questions (learners already studied vocab before grammar)
  const totalVocab = data.vocabulary.length;
  if (totalVocab >= 2) {
    data.vocabulary.forEach((v, i) => {
      const mode = i % 3;
      // Mode 0: Kanji/Hiragana -> chọn nghĩa tiếng Việt
      // Mode 1 (if has Kanji): Kanji -> chọn cách đọc Hiragana
      // Mode 2: Nghĩa tiếng Việt -> chọn từ tiếng Nhật
      if (mode === 1 && v.kanji && v.kanji !== v.hiragana) {
        const distractors = shuffleArr(
          data.vocabulary.filter((x) => x.id !== v.id && x.hiragana !== v.hiragana)
        )
          .slice(0, 3)
          .map((x) => x.hiragana);
        if (distractors.length >= 1) {
          slides.push({
            kind: 'quiz',
            id: `quiz-v-read-${v.id}`,
            chapter: 'vocab',
            label: `❓ Câu hỏi Từ vựng (${i + 1}/${totalVocab})`,
            promptJa: v.kanji,
            promptReading: '',
            questionVi: 'Chọn cách đọc Hiragana đúng của từ vựng sau:',
            options: shuffleArr([v.hiragana, ...distractors]),
            correctOption: v.hiragana,
          });
          return;
        }
      }

      if (mode === 2) {
        const formatWord = (x: SlideshowLessonData['vocabulary'][number]) =>
          x.kanji && x.kanji !== x.hiragana ? `${x.kanji}（${x.hiragana}）` : x.hiragana;
        const correctLabel = formatWord(v);
        const distractors = shuffleArr(
          data.vocabulary.filter((x) => x.id !== v.id && formatWord(x) !== correctLabel)
        )
          .slice(0, 3)
          .map(formatWord);
        if (distractors.length >= 1) {
          slides.push({
            kind: 'quiz',
            id: `quiz-v-ja-${v.id}`,
            chapter: 'vocab',
            label: `❓ Câu hỏi Từ vựng (${i + 1}/${totalVocab})`,
            promptJa: v.primary_meaning_vi,
            promptReading: '',
            questionVi: 'Chọn từ tiếng Nhật đúng với nghĩa tiếng Việt sau:',
            options: shuffleArr([correctLabel, ...distractors]),
            correctOption: correctLabel,
          });
          return;
        }
      }

      const distractors = shuffleArr(
        data.vocabulary.filter((x) => x.id !== v.id && x.primary_meaning_vi !== v.primary_meaning_vi)
      )
        .slice(0, 3)
        .map((x) => x.primary_meaning_vi);
      if (distractors.length >= 1) {
        slides.push({
          kind: 'quiz',
          id: `quiz-v-mean-${v.id}`,
          chapter: 'vocab',
          label: `❓ Câu hỏi Từ vựng (${i + 1}/${totalVocab})`,
          promptJa: v.kanji || v.hiragana,
          promptReading: v.kanji && v.kanji !== v.hiragana ? v.hiragana : '',
          questionVi: 'Chọn nghĩa tiếng Việt đúng của từ vựng sau:',
          options: shuffleArr([v.primary_meaning_vi, ...distractors]),
          correctOption: v.primary_meaning_vi,
        });
      }
    });
  } else if (totalVocab === 1) {
    const v = data.vocabulary[0]!;
    slides.push({
      kind: 'vocab',
      id: `v-${v.id}`,
      chapter: 'vocab',
      label: 'Từ vựng (1/1)',
      vocab: v,
      indexInSection: 1,
      totalInSection: 1,
    });
  }

  // 3. Kanji Quiz Questions (learners already studied kanji before grammar)
  const totalKanji = data.kanji.length;
  if (totalKanji >= 2) {
    data.kanji.forEach((k, i) => {
      const formatKanjiMeaning = (x: SlideshowLessonData['kanji'][number]) =>
        `【${x.han_viet.toUpperCase()}】 ${x.meaning_vi}`;
      const askCharacter = i % 2 === 1;

      if (askCharacter) {
        const distractors = shuffleArr(
          data.kanji.filter((x) => x.id !== k.id && x.character_ja !== k.character_ja)
        )
          .slice(0, 3)
          .map((x) => x.character_ja);
        if (distractors.length >= 1) {
          slides.push({
            kind: 'quiz',
            id: `quiz-k-char-${k.id}`,
            chapter: 'kanji',
            label: `❓ Câu hỏi Kanji (${i + 1}/${totalKanji})`,
            promptJa: formatKanjiMeaning(k),
            promptReading: `${k.stroke_count} nét`,
            questionVi: 'Chọn chữ Kanji đúng với âm Hán Việt & nghĩa sau:',
            options: shuffleArr([k.character_ja, ...distractors]),
            correctOption: k.character_ja,
          });
          return;
        }
      }

      const correctMeaning = formatKanjiMeaning(k);
      const distractors = shuffleArr(
        data.kanji.filter((x) => x.id !== k.id && formatKanjiMeaning(x) !== correctMeaning)
      )
        .slice(0, 3)
        .map(formatKanjiMeaning);
      if (distractors.length >= 1) {
        slides.push({
          kind: 'quiz',
          id: `quiz-k-mean-${k.id}`,
          chapter: 'kanji',
          label: `❓ Câu hỏi Kanji (${i + 1}/${totalKanji})`,
          promptJa: k.character_ja,
          promptReading: `${k.stroke_count} nét`,
          questionVi: 'Chọn âm Hán Việt & nghĩa đúng của chữ Kanji sau:',
          options: shuffleArr([correctMeaning, ...distractors]),
          correctOption: correctMeaning,
        });
      }
    });
  } else if (totalKanji === 1) {
    const k = data.kanji[0]!;
    slides.push({
      kind: 'kanji',
      id: `k-${k.id}`,
      chapter: 'kanji',
      label: 'Kanji (1/1)',
      kanji: k,
      indexInSection: 1,
      totalInSection: 1,
    });
  }

  // 4. ALL Grammar points in the lesson — split into bite-sized slides (Intro & Formula -> Rules & Caveats -> Individual Examples)
  const totalGrammar = data.grammar.length;
  data.grammar.forEach((g, i) => {
    // 4a. Grammar Intro & Formula
    slides.push({
      kind: 'grammar_intro',
      id: `g-intro-${g.id}`,
      chapter: 'grammar',
      label: `Ngữ pháp ${i + 1}/${totalGrammar} · Công thức`,
      grammar: g,
      indexInSection: i + 1,
      totalInSection: totalGrammar,
    });

    // 4b. Grammar Rules, Nuance & Attention Caveats
    const hasRulesOrCaveats =
      Boolean(g.detailed_explanation_vi) ||
      Boolean(g.nuance_vi) ||
      Boolean(g.exceptions_vi) ||
      (g.compatibilityRules && g.compatibilityRules.length > 0);
    if (hasRulesOrCaveats) {
      slides.push({
        kind: 'grammar_rules',
        id: `g-rules-${g.id}`,
        chapter: 'grammar',
        label: `Ngữ pháp ${i + 1}/${totalGrammar} · ⚠️ Điểm cần chú ý`,
        grammar: g,
        indexInSection: i + 1,
        totalInSection: totalGrammar,
      });
    }

    // 4c. Dedicated slide for each example (up to 2 per grammar point)
    const exList = g.examples.slice(0, 2);
    exList.forEach((ex, ei) => {
      slides.push({
        kind: 'grammar_example',
        id: `g-ex-${g.id}-${ei}`,
        chapter: 'grammar',
        label: `Ngữ pháp ${i + 1}/${totalGrammar} · Ví dụ ${ei + 1}/${exList.length}`,
        grammar: g,
        example: ex,
        exampleIndex: ei + 1,
        totalExamples: exList.length,
        indexInSection: i + 1,
        totalInSection: totalGrammar,
      });
    });
  });

  // 5. Sentences study (grammar-aware bunsetsu breakdown) + Scramble & Fill-in-the-blank games
  const studySentences = data.sentences.slice(0, 12);
  studySentences.forEach((s, i) => {
    const bunsetsu = splitBunsetsuChunks(s.textJa);
    slides.push({
      kind: 'sentence_study',
      id: `sent-${s.id}`,
      chapter: 'sentences',
      label: `Phân tích câu (${i + 1}/${studySentences.length})`,
      sentence: s,
      chunks: bunsetsu,
      indexInSection: i + 1,
      totalInSection: studySentences.length,
    });

    // Every 4th sentence -> Scramble game using grammar-aware bunsetsu chunks!
    if ((i + 1) % 4 === 0 && bunsetsu.length >= 3) {
      const rawChunks = bunsetsu.map((b) => b.text);
      let shuffled = shuffleArr(rawChunks);
      if (shuffled.join('') === rawChunks.join('')) {
        shuffled = [...rawChunks.slice(1), rawChunks[0]!];
      }
      slides.push({
        kind: 'scramble',
        id: `scramble-${s.id}`,
        chapter: 'sentences',
        label: '🧩 Mini-Game: Sắp xếp câu',
        sentenceJa: s.textJa,
        readingKana: s.readingKana,
        meaningVi: s.meaningVi,
        grammarTitleJa: s.grammarTitleJa,
        chunks: rawChunks,
        shuffledChunks: shuffled,
      });
    }
  });

  // Fill-in-the-blank game from lesson sentences + vocabulary
  const fillCandidate = data.sentences.find((s) =>
    data.vocabulary.some((v) => {
      const token = v.kanji || v.hiragana;
      return token.length >= 2 && s.textJa.includes(token);
    })
  );
  if (fillCandidate) {
    const matchedVocab = data.vocabulary.find((v) => {
      const token = v.kanji || v.hiragana;
      return token.length >= 2 && fillCandidate.textJa.includes(token);
    });
    if (matchedVocab) {
      const token = matchedVocab.kanji || matchedVocab.hiragana;
      slides.push({
        kind: 'fill',
        id: `fill-${fillCandidate.id}`,
        chapter: 'sentences',
        label: '✍️ Mini-Game: Điền từ',
        fullJa: fillCandidate.textJa,
        readingKana: fillCandidate.readingKana,
        maskedJa: fillCandidate.textJa.replace(token, '【　　　】'),
        answerJa: token,
        answerKana: matchedVocab.hiragana,
        meaningVi: fillCandidate.meaningVi,
        grammarTitleJa: fillCandidate.grammarTitleJa,
      });
    }
  }

  // 6. Reading passage slide (if the lesson has readings)
  if (data.readings && data.readings.length > 0) {
    slides.push({
      kind: 'reading',
      id: `reading-${data.readings[0]!.id}`,
      chapter: 'reading',
      label: '📖 Đọc hiểu bài học',
      passage: data.readings[0]!,
    });
  }

  // 7. Celebration Summary
  slides.push({ kind: 'summary', id: 'summary', chapter: 'summary', label: 'Tổng kết' });
  return slides;
}

interface LessonSlideshowModalProps {
  visible: boolean;
  onClose: () => void;
  data: SlideshowLessonData;
}

export function LessonSlideshowModal({ visible, onClose, data }: LessonSlideshowModalProps) {
  const theme = useSakuraTheme();
  const markLessonCompleted = useAppStore((s) => s.markLessonCompleted);
  const slides = useMemo(() => buildLessonSlides(data), [data]);

  const chapters = useMemo(() => {
    const labels: Record<ChapterKey, string> = {
      intro: 'Mở đầu',
      notes: 'Lưu ý',
      vocab: `❓ Câu hỏi Từ vựng (${data.vocabulary.length})`,
      kanji: `❓ Câu hỏi Kanji (${data.kanji.length})`,
      grammar: `Ngữ pháp (${data.grammar.length})`,
      sentences: 'Câu & Game',
      reading: 'Đọc hiểu',
      summary: 'Tổng kết',
    };
    const seen = new Set<ChapterKey>();
    const out: Array<{ key: ChapterKey; label: string; startIdx: number }> = [];
    slides.forEach((s, i) => {
      if (!seen.has(s.chapter)) {
        seen.add(s.chapter);
        out.push({ key: s.chapter, label: labels[s.chapter], startIdx: i });
      }
    });
    return out;
  }, [slides, data.vocabulary.length, data.kanji.length, data.grammar.length]);

  const [idx, setIdx] = useState(0);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [score, setScore] = useState(0);
  const [answeredGames, setAnsweredGames] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);

  // Per-slide interactive states
  const [quizPicked, setQuizPicked] = useState<string | null>(null);
  const [scrambleOrder, setScrambleOrder] = useState<number[]>([]);
  const [scrambleChecked, setScrambleChecked] = useState<boolean | null>(null);
  const [fillInput, setFillInput] = useState('');
  const [fillChecked, setFillChecked] = useState<boolean | null>(null);
  const [readingAnswers, setReadingAnswers] = useState<Record<number, number>>({});

  const current = slides[idx] ?? slides[0]!;
  const isFirst = idx === 0;
  const isLast = idx === slides.length - 1;

  const resetSlideInteraction = () => {
    setQuizPicked(null);
    setScrambleOrder([]);
    setScrambleChecked(null);
    setFillInput('');
    setFillChecked(null);
    setReadingAnswers({});
  };

  const restartAll = () => {
    stopSpeaking();
    setIdx(0);
    setScore(0);
    setAnsweredGames(0);
    setStreak(0);
    setBestStreak(0);
    resetSlideInteraction();
  };

  const goTo = (nextIdx: number) => {
    stopSpeaking();
    const clamped = Math.max(0, Math.min(slides.length - 1, nextIdx));
    setIdx(clamped);
    resetSlideInteraction();
  };

  // Pulsing attention highlight for important grammar caveats & warnings
  const pulse = useSharedValue(1);
  useEffect(() => {
    pulse.value = withRepeat(
      withSequence(
        withTiming(1.025, { duration: 700 }),
        withTiming(1, { duration: 700 })
      ),
      -1,
      true
    );
  }, [pulse]);

  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
  }));

  useEffect(() => {
    if (!visible || !autoSpeak) return;
    if (current.kind === 'vocab') {
      speakJapanese(current.vocab.kanji || current.vocab.hiragana);
    } else if (current.kind === 'grammar_example') {
      speakJapanese(current.example.textJa);
    } else if (current.kind === 'kanji') {
      speakJapanese(current.kanji.character_ja);
    } else if (current.kind === 'sentence_study') {
      speakJapanese(current.sentence.textJa);
    }
  }, [visible, idx, autoSpeak, current]);

  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowRight') goTo(idx + 1);
      else if (e.key === 'ArrowLeft') goTo(idx - 1);
      else if (e.key === 'Escape') {
        stopSpeaking();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, idx, slides.length]);

  const recordGameResult = (ok: boolean) => {
    setAnsweredGames((n) => n + 1);
    if (ok) {
      setScore((s) => s + 1);
      setStreak((st) => {
        const next = st + 1;
        setBestStreak((b) => Math.max(b, next));
        return next;
      });
    } else {
      setStreak(0);
    }
  };

  const progressPct = Math.round(((idx + 1) / Math.max(1, slides.length)) * 100);

  return (
    <Modal visible={visible} animationType="fade" transparent={false} onRequestClose={onClose}>
      <View style={[styles.root, { backgroundColor: theme.bg }]}>
        {/* Top Bar */}
        <View style={[styles.topBar, { borderBottomColor: theme.border, backgroundColor: theme.card }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
            <JlptBadge level={data.lesson.jlptCode} />
            <Text numberOfLines={1} style={{ fontSize: 14.5, fontWeight: '900', color: theme.text, flex: 1 }}>
              Bài {data.lesson.lessonNumber}: {data.lesson.titleVi}
            </Text>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={[styles.statPill, { backgroundColor: theme.primarySoft }]}>
              <Text style={{ fontSize: 12, fontWeight: '900', color: theme.primary }}>
                ⭐ {score} {streak >= 2 ? `· 🔥${streak}` : ''}
              </Text>
            </View>
            <Pressable
              onPress={() => setAutoSpeak((v) => !v)}
              style={[
                styles.iconBtn,
                {
                  backgroundColor: autoSpeak ? theme.secondarySoft : theme.bgSoft,
                  borderColor: autoSpeak ? theme.secondary : theme.border,
                },
              ]}
            >
              <Ionicons
                name={autoSpeak ? 'volume-high' : 'volume-mute'}
                size={16}
                color={autoSpeak ? theme.secondary : theme.textMuted}
              />
            </Pressable>
            <Pressable
              onPress={() => {
                stopSpeaking();
                onClose();
              }}
              style={[styles.iconBtn, { backgroundColor: theme.bgSoft, borderColor: theme.border }]}
            >
              <Ionicons name="close" size={18} color={theme.text} />
            </Pressable>
          </View>
        </View>

        {/* Chapter Jump Bar (Single Unified Slider for ALL Lesson Content) */}
        <View style={[styles.chapterBar, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: 14 }}>
            {chapters.map((ch) => {
              const active = current.chapter === ch.key;
              return (
                <Pressable
                  key={ch.key}
                  onPress={() => goTo(ch.startIdx)}
                  style={[
                    styles.chapterPill,
                    {
                      backgroundColor: active ? theme.primary : theme.bgSoft,
                      borderColor: active ? theme.primary : theme.border,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 12, fontWeight: '800', color: active ? '#FFF' : theme.textSecondary }}>
                    {ch.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Progress Bar */}
        <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
            <Text style={{ fontSize: 12, fontWeight: '800', color: theme.primary }}>
              {current.label} · Slide {idx + 1}/{slides.length}
            </Text>
            <Text style={{ fontSize: 12, fontWeight: '800', color: theme.textMuted }}>{progressPct}%</Text>
          </View>
          <View style={[styles.progressTrack, { backgroundColor: theme.border }]}>
            <View style={[styles.progressFill, { width: `${progressPct}%`, backgroundColor: theme.primary }]} />
          </View>
        </View>

        {/* Slide Stage */}
        <ScrollView contentContainerStyle={styles.stage} showsVerticalScrollIndicator={false}>
          <Animated.View
            key={current.id}
            entering={FadeInRight.duration(240)}
            exiting={FadeOutLeft.duration(160)}
            style={{ width: '100%', maxWidth: 740 }}
          >
            {/* 1. INTRO */}
            {current.kind === 'intro' && (
              <SakuraCard style={[styles.slideCard, { borderColor: theme.primary, borderWidth: 2 }]}>
                <ChibiMascot
                  mood="sensei"
                  size={84}
                  message={`Chào mừng đến với Bài ${data.lesson.lessonNumber}! Toàn bộ Từ vựng, Kanji, Ngữ pháp, Phân tích câu, Đọc hiểu & Mini-Game được gói gọn trong 1 bài trình chiếu xuyên suốt này! 🌸`}
                />
                <Text style={{ fontSize: 25, fontWeight: '900', color: theme.text, textAlign: 'center', marginTop: 12 }}>
                  {data.lesson.titleJa}
                </Text>
                <Text style={{ fontSize: 17, fontWeight: '800', color: theme.primary, textAlign: 'center', marginTop: 4 }}>
                  {data.lesson.titleVi}
                </Text>
                <Text style={{ fontSize: 14, color: theme.textSecondary, textAlign: 'center', marginTop: 8, lineHeight: 22 }}>
                  {data.lesson.summaryVi}
                </Text>

                <View style={styles.introGrid}>
                  <View style={[styles.introStat, { backgroundColor: theme.primarySoft }]}>
                    <Text style={{ fontSize: 20, fontWeight: '900', color: theme.primary }}>{data.vocabulary.length}</Text>
                    <Text style={{ fontSize: 11.5, fontWeight: '700', color: theme.textSecondary }}>Từ vựng</Text>
                  </View>
                  <View style={[styles.introStat, { backgroundColor: theme.bgSoft }]}>
                    <Text style={{ fontSize: 20, fontWeight: '900', color: theme.text }}>{data.kanji.length}</Text>
                    <Text style={{ fontSize: 11.5, fontWeight: '700', color: theme.textSecondary }}>Kanji</Text>
                  </View>
                  <View style={[styles.introStat, { backgroundColor: theme.secondarySoft }]}>
                    <Text style={{ fontSize: 20, fontWeight: '900', color: theme.secondary }}>{data.grammar.length}</Text>
                    <Text style={{ fontSize: 11.5, fontWeight: '700', color: theme.textSecondary }}>Ngữ pháp</Text>
                  </View>
                  <View style={[styles.introStat, { backgroundColor: theme.successSoft }]}>
                    <Text style={{ fontSize: 20, fontWeight: '900', color: theme.success }}>{slides.length}</Text>
                    <Text style={{ fontSize: 11.5, fontWeight: '700', color: theme.textSecondary }}>Tổng slide</Text>
                  </View>
                </View>

                <SakuraButton
                  title="Bắt đầu học bài trình chiếu →"
                  icon="play"
                  onPress={() => goTo(1)}
                  style={{ marginTop: 16, width: '100%' }}
                />
              </SakuraCard>
            )}

            {/* 2. STUDY NOTES & CAVEATS */}
            {current.kind === 'notes' && (
              <SakuraCard style={[styles.slideCard, { alignItems: 'flex-start', borderColor: theme.warning, borderWidth: 1.5 }]}>
                <Text style={{ fontSize: 13, fontWeight: '900', color: theme.warning }}>
                  💡 MỤC TIÊU & LƯU Ý QUAN TRỌNG CỦA BÀI {data.lesson.lessonNumber}
                </Text>
                {data.lesson.studyNotesVi && (
                  <Text style={{ fontSize: 14, color: theme.text, marginTop: 8, lineHeight: 22 }}>
                    {data.lesson.studyNotesVi}
                  </Text>
                )}
                {(data.lesson.keyCaveats?.objectives ?? []).length > 0 && (
                  <View style={{ marginTop: 12, width: '100%', gap: 4 }}>
                    <Text style={{ fontSize: 13, fontWeight: '900', color: theme.primary }}>🎯 Mục tiêu đạt được:</Text>
                    {data.lesson.keyCaveats!.objectives!.map((obj, i) => (
                      <Text key={i} style={{ fontSize: 13.5, color: theme.textSecondary, lineHeight: 20 }}>
                        • {obj}
                      </Text>
                    ))}
                  </View>
                )}
                {(data.lesson.keyCaveats?.commonMistakes ?? []).length > 0 && (
                  <View style={{ marginTop: 12, width: '100%', gap: 6 }}>
                    <Text style={{ fontSize: 13, fontWeight: '900', color: theme.danger }}>⚠️ Lỗi sai thường gặp:</Text>
                    {data.lesson.keyCaveats!.commonMistakes!.slice(0, 3).map((m, i) => (
                      <View key={i} style={[styles.exampleBox, { backgroundColor: theme.bgSoft, borderColor: theme.border, marginTop: 4 }]}>
                        <Text style={{ fontSize: 12.5, color: theme.danger, fontWeight: '800' }}>❌ {m.wrongVi}</Text>
                        <Text style={{ fontSize: 12.5, color: theme.success, fontWeight: '800', marginTop: 2 }}>✅ {m.rightVi}</Text>
                        <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 2 }}>{m.reasonVi}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </SakuraCard>
            )}

            {/* 3. VOCABULARY SLIDE */}
            {current.kind === 'vocab' && (
              <SakuraCard style={[styles.slideCard, { borderColor: theme.primary, borderWidth: 1.5 }]}>
                <Text style={{ fontSize: 12, fontWeight: '900', color: theme.secondary, letterSpacing: 0.8 }}>
                  📖 TỪ VỰNG {current.indexInSection}/{current.totalInSection} · {current.vocab.word_type_name_vi.toUpperCase()}
                </Text>
                <View style={{ marginVertical: 18, alignItems: 'center' }}>
                  <FuriganaText
                    textJa={current.vocab.kanji || current.vocab.hiragana}
                    readingKana={current.vocab.hiragana}
                    showFurigana={Boolean(current.vocab.kanji)}
                    fontSize={44}
                    rubySize={15}
                    textColor={theme.text}
                    rubyColor={theme.primary}
                    highlightParticles={false}
                  />
                </View>
                <Text style={{ fontSize: 14, color: theme.textMuted, fontWeight: '700' }}>{current.vocab.romaji}</Text>
                {current.vocab.han_viet && (
                  <View style={[styles.badgePill, { backgroundColor: theme.secondarySoft, marginTop: 8 }]}>
                    <Text style={{ fontSize: 13.5, fontWeight: '900', color: theme.secondary }}>
                      Hán Việt: {current.vocab.han_viet}
                    </Text>
                  </View>
                )}
                <Text style={{ fontSize: 22, fontWeight: '900', color: theme.primary, textAlign: 'center', marginTop: 14 }}>
                  🇻🇳 {current.vocab.primary_meaning_vi}
                </Text>
                <View style={{ marginTop: 16 }}>
                  <SpeakButton text={current.vocab.kanji || current.vocab.hiragana} label="Nghe phát âm" />
                </View>
              </SakuraCard>
            )}

            {/* 4. QUIZ MINI-GAME */}
            {current.kind === 'quiz' && (
              <SakuraCard style={[styles.slideCard, { borderColor: theme.secondary, borderWidth: 2 }]}>
                <View style={[styles.badgePill, { backgroundColor: theme.secondarySoft }]}>
                  <Text style={{ fontSize: 12.5, fontWeight: '900', color: theme.secondary }}>
                    🎮 MINI-GAME: CHỌN ĐÁP ÁN ĐÚNG
                  </Text>
                </View>
                <View style={{ marginVertical: 14, alignItems: 'center' }}>
                  <FuriganaText
                    textJa={current.promptJa}
                    readingKana={current.promptReading}
                    showFurigana={current.promptJa !== current.promptReading}
                    fontSize={36}
                    rubySize={14}
                    textColor={theme.text}
                    rubyColor={theme.primary}
                    highlightParticles={false}
                  />
                </View>
                <SpeakButton text={current.promptJa} label="Nghe gợi ý" size="sm" />
                <Text style={{ fontSize: 14, fontWeight: '700', color: theme.textSecondary, marginTop: 12, marginBottom: 10 }}>
                  {current.questionVi}
                </Text>
                <View style={{ width: '100%', gap: 8 }}>
                  {current.options.map((opt) => {
                    const isPicked = quizPicked === opt;
                    const isRight = opt === current.correctOption;
                    let bg = theme.cardElevated;
                    let border = theme.borderStrong;
                    if (quizPicked !== null) {
                      if (isRight) {
                        bg = theme.successSoft;
                        border = theme.success;
                      } else if (isPicked) {
                        bg = theme.dangerSoft;
                        border = theme.danger;
                      }
                    }
                    return (
                      <Pressable
                        key={opt}
                        disabled={quizPicked !== null}
                        onPress={() => {
                          setQuizPicked(opt);
                          recordGameResult(isRight);
                        }}
                        style={[styles.optionBtn, { backgroundColor: bg, borderColor: border }]}
                      >
                        <Text style={{ fontSize: 15, fontWeight: '800', color: theme.text }}>{opt}</Text>
                        {quizPicked !== null && isRight && <Ionicons name="checkmark-circle" size={20} color={theme.success} />}
                        {quizPicked !== null && isPicked && !isRight && <Ionicons name="close-circle" size={20} color={theme.danger} />}
                      </Pressable>
                    );
                  })}
                </View>
              </SakuraCard>
            )}

            {/* 5. KANJI SLIDE */}
            {current.kind === 'kanji' && (
              <SakuraCard style={[styles.slideCard, { borderColor: theme.primary, borderWidth: 1.5 }]}>
                <Text style={{ fontSize: 12, fontWeight: '900', color: theme.secondary, letterSpacing: 1 }}>
                  ✍️ CHỮ HÁN {current.indexInSection}/{current.totalInSection} · {current.kanji.stroke_count} NÉT
                </Text>
                <View style={[styles.kanjiTile, { backgroundColor: theme.primarySoft, borderColor: theme.primary }]}>
                  <Text style={{ fontSize: 72, fontWeight: '900', color: theme.primary }}>{current.kanji.character_ja}</Text>
                </View>
                <Text style={{ fontSize: 22, fontWeight: '900', color: theme.secondary, marginTop: 10 }}>
                  【{current.kanji.han_viet.toUpperCase()}】
                </Text>
                <Text style={{ fontSize: 18, fontWeight: '800', color: theme.text, marginTop: 6, textAlign: 'center' }}>
                  {current.kanji.meaning_vi}
                </Text>
                <View style={{ marginTop: 14 }}>
                  <SpeakButton text={current.kanji.character_ja} label="Nghe âm đọc" />
                </View>
              </SakuraCard>
            )}

            {/* 6A. GRAMMAR INTRO & FORMULA SLIDE */}
            {current.kind === 'grammar_intro' && (
              <SakuraCard style={[styles.slideCard, { borderColor: theme.secondary, borderWidth: 2, alignItems: 'flex-start' }]}>
                <View style={[styles.badgePill, { backgroundColor: theme.secondarySoft }]}>
                  <Text style={{ fontSize: 12, fontWeight: '900', color: theme.secondary, letterSpacing: 0.8 }}>
                    🧩 NGỮ PHÁP {current.indexInSection}/{current.totalInSection} · BƯỚC 1: MẪU CÂU & CÔNG THỨC
                  </Text>
                </View>

                <Animated.View entering={BounceIn.duration(420)} style={{ width: '100%', alignItems: 'center', marginVertical: 14 }}>
                  <Text style={{ fontSize: 32, fontWeight: '900', color: theme.primary, textAlign: 'center' }}>
                    {current.grammar.title_ja}
                  </Text>
                  <Text style={{ fontSize: 13.5, fontWeight: '700', color: theme.textMuted, marginTop: 2 }}>
                    {current.grammar.title_romaji}
                  </Text>
                </Animated.View>

                <Animated.View
                  entering={FadeInDown.delay(140).duration(320)}
                  style={[styles.attentionBox, { backgroundColor: theme.primarySoft, borderColor: theme.primary }]}
                >
                  <Text style={{ fontSize: 12, fontWeight: '900', color: theme.primary }}>✨ Ý NGHĨA CHÍNH</Text>
                  <Text style={{ fontSize: 19, fontWeight: '900', color: theme.text, marginTop: 4 }}>
                    🇻🇳 {current.grammar.meaning_vi}
                  </Text>
                </Animated.View>

                {current.grammar.patterns.map((pt, pi) => (
                  <Animated.View
                    key={pi}
                    entering={FadeInDown.delay(240 + pi * 110).duration(320)}
                    style={[styles.formulaBox, { backgroundColor: theme.bgSoft, borderColor: theme.secondary }]}
                  >
                    <Text style={{ fontSize: 15, fontWeight: '900', color: theme.secondary }}>
                      📐 Công thức {current.grammar.patterns.length > 1 ? pi + 1 : ''}: {pt.formulaJa}
                    </Text>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: theme.text, marginTop: 3 }}>
                      {pt.formulaVi}
                    </Text>
                    {pt.notesVi && (
                      <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 3 }}>
                        👉 {pt.notesVi}
                      </Text>
                    )}
                  </Animated.View>
                ))}

                <Animated.View entering={FadeInDown.delay(380).duration(300)} style={{ marginTop: 12, width: '100%' }}>
                  <Text style={{ fontSize: 14, color: theme.textSecondary, lineHeight: 22 }}>
                    💡 {current.grammar.summary_vi}
                  </Text>
                </Animated.View>
              </SakuraCard>
            )}

            {/* 6B. GRAMMAR RULES, NUANCE & ATTENTION CAVEATS SLIDE */}
            {current.kind === 'grammar_rules' && (
              <SakuraCard style={[styles.slideCard, { borderColor: theme.warning, borderWidth: 2, alignItems: 'flex-start' }]}>
                <View style={[styles.badgePill, { backgroundColor: theme.warningSoft }]}>
                  <Text style={{ fontSize: 12, fontWeight: '900', color: theme.warning, letterSpacing: 0.8 }}>
                    ⚠️ NGỮ PHÁP {current.indexInSection}/{current.totalInSection} · BƯỚC 2: ĐIỂM CẦN CHÚ Ý & QUY TẮC
                  </Text>
                </View>

                <Text style={{ fontSize: 22, fontWeight: '900', color: theme.primary, marginTop: 8 }}>
                  {current.grammar.title_ja} — {current.grammar.meaning_vi}
                </Text>

                {current.grammar.detailed_explanation_vi && (
                  <Animated.View entering={FadeInDown.delay(100).duration(300)} style={{ marginTop: 10, width: '100%' }}>
                    <Text style={{ fontSize: 14, color: theme.text, lineHeight: 22 }}>
                      📘 {current.grammar.detailed_explanation_vi}
                    </Text>
                  </Animated.View>
                )}

                {current.grammar.nuance_vi && (
                  <Animated.View
                    entering={ZoomIn.delay(200).duration(320)}
                    style={[pulseStyle, styles.attentionBox, { backgroundColor: theme.secondarySoft, borderColor: theme.secondary, marginTop: 12 }]}
                  >
                    <Text style={{ fontSize: 12.5, fontWeight: '900', color: theme.secondary }}>
                      🎯 SẮC THÁI & NGỮ CẢNH SỬ DỤNG (QUAN TRỌNG)
                    </Text>
                    <Text style={{ fontSize: 13.5, fontWeight: '700', color: theme.text, marginTop: 4, lineHeight: 20 }}>
                      {current.grammar.nuance_vi}
                    </Text>
                  </Animated.View>
                )}

                {current.grammar.exceptions_vi && (
                  <Animated.View
                    entering={ZoomIn.delay(300).duration(320)}
                    style={[pulseStyle, styles.attentionBox, { backgroundColor: theme.dangerSoft, borderColor: theme.danger, marginTop: 10 }]}
                  >
                    <Text style={{ fontSize: 12.5, fontWeight: '900', color: theme.danger }}>
                      🚨 LƯU Ý ĐẶC BIỆT / NGOẠI LỆ CẦN TRÁNH NHẦM
                    </Text>
                    <Text style={{ fontSize: 13.5, fontWeight: '700', color: theme.text, marginTop: 4, lineHeight: 20 }}>
                      {current.grammar.exceptions_vi}
                    </Text>
                  </Animated.View>
                )}

                {(current.grammar.compatibilityRules ?? []).length > 0 && (
                  <View style={{ width: '100%', marginTop: 12, gap: 8 }}>
                    <Text style={{ fontSize: 12.5, fontWeight: '900', color: theme.primary }}>
                      🔧 Cách chia theo từng loại từ:
                    </Text>
                    {current.grammar.compatibilityRules!.slice(0, 4).map((r, ri) => (
                      <Animated.View
                        key={ri}
                        entering={FadeInDown.delay(340 + ri * 90).duration(280)}
                        style={[styles.exampleBox, { backgroundColor: theme.bgSoft, borderColor: theme.border, marginTop: 0 }]}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <PosBadge wordTypeCode={r.wordTypeCode} />
                          {r.exampleBaseJa && r.exampleTransformedJa && (
                            <Text style={{ fontSize: 15, fontWeight: '900', color: theme.primary }}>
                              {r.exampleBaseJa} ➔ {r.exampleTransformedJa}
                            </Text>
                          )}
                        </View>
                        <Text style={{ fontSize: 12.5, color: theme.textSecondary, marginTop: 4 }}>
                          {r.transformationRuleVi}
                        </Text>
                      </Animated.View>
                    ))}
                  </View>
                )}
              </SakuraCard>
            )}

            {/* 6C. GRAMMAR EXAMPLE DEEP-DIVE SLIDE */}
            {current.kind === 'grammar_example' && (
              <SakuraCard style={[styles.slideCard, { borderColor: theme.primary, borderWidth: 2, alignItems: 'flex-start' }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: '100%', gap: 8 }}>
                  <View style={[styles.badgePill, { backgroundColor: theme.primarySoft }]}>
                    <Text style={{ fontSize: 12, fontWeight: '900', color: theme.primary }}>
                      💬 VÍ DỤ {current.exampleIndex}/{current.totalExamples} · {current.grammar.title_ja}
                    </Text>
                  </View>
                  <SpeakButton text={current.example.textJa} label="Nghe mẫu" size="sm" />
                </View>

                <Animated.View
                  entering={ZoomIn.duration(300)}
                  style={[styles.exampleBox, { backgroundColor: theme.bgSoft, borderColor: theme.primary, marginTop: 14, padding: 16 }]}
                >
                  <FuriganaText
                    textJa={current.example.textJa}
                    readingKana={current.example.readingKana}
                    showFurigana={Boolean(current.example.readingKana)}
                    fontSize={24}
                    rubySize={12}
                    textColor={theme.text}
                    rubyColor={theme.primary}
                    highlightParticles
                    highlightPattern={current.grammar.title_ja}
                  />
                </Animated.View>

                <Animated.View entering={FadeInDown.delay(180).duration(300)} style={{ marginTop: 12, width: '100%' }}>
                  <Text style={{ fontSize: 17, fontWeight: '900', color: theme.text }}>
                    🇻🇳 {current.example.meaningVi}
                  </Text>
                </Animated.View>

                {current.example.explanationVi && (
                  <Animated.View
                    entering={FadeInDown.delay(280).duration(300)}
                    style={[styles.attentionBox, { backgroundColor: theme.secondarySoft, borderColor: theme.secondary, marginTop: 12 }]}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '900', color: theme.secondary }}>
                      📌 PHÂN TÍCH ÁP DỤNG NGỮ PHÁP
                    </Text>
                    <Text style={{ fontSize: 13.5, color: theme.text, marginTop: 4, lineHeight: 20 }}>
                      {current.example.explanationVi}
                    </Text>
                  </Animated.View>
                )}
              </SakuraCard>
            )}

            {/* 7. SENTENCE GRAMMAR-AWARE BREAKDOWN SLIDE */}
            {current.kind === 'sentence_study' && (
              <SakuraCard style={[styles.slideCard, { borderColor: theme.primary, borderWidth: 1.5, alignItems: 'flex-start' }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                  <Text style={{ fontSize: 12, fontWeight: '900', color: theme.secondary }}>
                    💬 PHÂN TÍCH CẤU TRÚC CÂU ({current.indexInSection}/{current.totalInSection})
                  </Text>
                  <SpeakButton text={current.sentence.textJa} label="Nghe câu" size="sm" />
                </View>

                <View style={{ marginTop: 14, width: '100%' }}>
                  <FuriganaText
                    textJa={current.sentence.textJa}
                    readingKana={current.sentence.readingKana}
                    showFurigana={Boolean(current.sentence.readingKana)}
                    fontSize={22}
                    rubySize={12}
                    textColor={theme.text}
                    rubyColor={theme.primary}
                    highlightParticles
                    highlightPattern={current.sentence.grammarTitleJa}
                  />
                </View>

                <Text style={{ fontSize: 15, fontWeight: '800', color: theme.textSecondary, marginTop: 10 }}>
                  🇻🇳 {current.sentence.meaningVi}
                </Text>

                <Text style={{ fontSize: 12, fontWeight: '900', color: theme.textMuted, marginTop: 14, marginBottom: 6 }}>
                  Tách cụm theo cấu trúc ngữ pháp (Bunsetsu):
                </Text>
                <View style={{ width: '100%', gap: 6 }}>
                  {current.chunks.map((c, ci) => (
                    <View
                      key={ci}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        backgroundColor: theme.bgSoft,
                        borderColor: theme.border,
                        borderWidth: 1,
                        borderRadius: 10,
                        paddingHorizontal: 12,
                        paddingVertical: 8,
                        gap: 10,
                      }}
                    >
                      <Text style={{ fontSize: 16, fontWeight: '900', color: theme.primary }}>{c.text}</Text>
                      <Text style={{ fontSize: 12, fontWeight: '700', color: theme.textSecondary, flex: 1, textAlign: 'right' }}>
                        {c.roleVi}
                      </Text>
                    </View>
                  ))}
                </View>
              </SakuraCard>
            )}

            {/* 8. SENTENCE SCRAMBLE MINI-GAME */}
            {current.kind === 'scramble' && (
              <SakuraCard style={[styles.slideCard, { borderColor: theme.primary, borderWidth: 2 }]}>
                <View style={[styles.badgePill, { backgroundColor: theme.primarySoft }]}>
                  <Text style={{ fontSize: 12.5, fontWeight: '900', color: theme.primary }}>
                    🧩 MINI-GAME: SẮP XẾP CÂU THEO CỤM NGỮ PHÁP
                  </Text>
                </View>
                <Text style={{ fontSize: 15, fontWeight: '800', color: theme.text, textAlign: 'center', marginTop: 12 }}>
                  🇻🇳 {current.meaningVi}
                </Text>

                <View style={[styles.scrambleZone, { backgroundColor: theme.bgSoft, borderColor: theme.borderStrong }]}>
                  {scrambleOrder.length === 0 ? (
                    <Text style={{ fontSize: 13, color: theme.textMuted, fontWeight: '600' }}>
                      Bấm các cụm từ bên dưới theo đúng trật tự ngữ pháp...
                    </Text>
                  ) : (
                    scrambleOrder.map((chunkIdx, pos) => (
                      <Pressable
                        key={`${chunkIdx}-${pos}`}
                        disabled={scrambleChecked !== null}
                        onPress={() => setScrambleOrder((prev) => prev.filter((_, i) => i !== pos))}
                        style={[styles.chunkPill, { backgroundColor: theme.primary, borderColor: theme.primary }]}
                      >
                        <Text style={{ fontSize: 16, fontWeight: '900', color: '#FFF' }}>
                          {current.shuffledChunks[chunkIdx]}
                        </Text>
                      </Pressable>
                    ))
                  )}
                </View>

                <View style={styles.chunkBank}>
                  {current.shuffledChunks.map((chunk, cIdx) => {
                    const used = scrambleOrder.includes(cIdx);
                    return (
                      <Pressable
                        key={cIdx}
                        disabled={used || scrambleChecked !== null}
                        onPress={() => setScrambleOrder((prev) => [...prev, cIdx])}
                        style={[
                          styles.chunkPill,
                          {
                            backgroundColor: used ? theme.bgSoft : theme.card,
                            borderColor: used ? theme.border : theme.primary,
                            opacity: used ? 0.35 : 1,
                          },
                        ]}
                      >
                        <Text style={{ fontSize: 16, fontWeight: '900', color: theme.text }}>{chunk}</Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={{ flexDirection: 'row', gap: 10, marginTop: 14, width: '100%' }}>
                  <SakuraButton
                    title="Làm lại"
                    variant="outline"
                    disabled={scrambleOrder.length === 0 || scrambleChecked !== null}
                    onPress={() => setScrambleOrder([])}
                    style={{ flex: 0.7 }}
                  />
                  <SakuraButton
                    title="Kiểm tra câu"
                    icon="checkmark"
                    disabled={scrambleOrder.length !== current.shuffledChunks.length || scrambleChecked !== null}
                    onPress={() => {
                      const built = scrambleOrder.map((i) => current.shuffledChunks[i]).join('');
                      const expected = current.chunks.join('');
                      const ok = built === expected;
                      setScrambleChecked(ok);
                      recordGameResult(ok);
                      speakJapanese(current.sentenceJa);
                    }}
                    style={{ flex: 1.3 }}
                  />
                </View>

                {scrambleChecked !== null && (
                  <Animated.View
                    entering={ZoomIn.duration(220)}
                    style={[
                      styles.exampleBox,
                      {
                        backgroundColor: scrambleChecked ? theme.successSoft : theme.dangerSoft,
                        borderColor: scrambleChecked ? theme.success : theme.danger,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 14, fontWeight: '900', color: scrambleChecked ? theme.success : theme.danger, marginBottom: 6 }}>
                      {scrambleChecked ? '🎉 Tuyệt vời! Trật tự ngữ pháp chuẩn xác!' : '📝 Câu chuẩn là:'}
                    </Text>
                    <FuriganaText
                      textJa={current.sentenceJa}
                      readingKana={current.readingKana}
                      showFurigana={Boolean(current.readingKana)}
                      fontSize={19}
                      rubySize={11}
                      textColor={theme.text}
                      rubyColor={theme.primary}
                      highlightParticles
                      highlightPattern={current.grammarTitleJa}
                    />
                  </Animated.View>
                )}
              </SakuraCard>
            )}

            {/* 9. FILL IN THE BLANK MINI-GAME */}
            {current.kind === 'fill' && (
              <SakuraCard style={[styles.slideCard, { borderColor: theme.secondary, borderWidth: 2 }]}>
                <View style={[styles.badgePill, { backgroundColor: theme.secondarySoft }]}>
                  <Text style={{ fontSize: 12.5, fontWeight: '900', color: theme.secondary }}>
                    ✍️ MINI-GAME: ĐIỀN TỪ CÒN THIẾU
                  </Text>
                </View>
                <View style={[styles.exampleBox, { backgroundColor: theme.bgSoft, borderColor: theme.border, marginTop: 14 }]}>
                  <FuriganaText
                    textJa={current.maskedJa}
                    readingKana=""
                    showFurigana={false}
                    fontSize={21}
                    rubySize={11}
                    textColor={theme.text}
                    rubyColor={theme.primary}
                    highlightParticles
                    highlightPattern={current.grammarTitleJa}
                  />
                  <Text style={{ fontSize: 13.5, color: theme.textSecondary, marginTop: 8 }}>🇻🇳 {current.meaningVi}</Text>
                </View>
                <View style={{ marginTop: 10 }}>
                  <SpeakButton text={current.fullJa} label="Nghe cả câu" size="sm" />
                </View>

                <TextInput
                  value={fillInput}
                  onChangeText={setFillInput}
                  editable={fillChecked === null}
                  placeholder="Nhập từ còn thiếu (Kanji hoặc Hiragana)..."
                  placeholderTextColor={theme.textMuted}
                  style={[styles.fillInput, { backgroundColor: theme.inputBg, borderColor: theme.borderStrong, color: theme.text }]}
                />

                <SakuraButton
                  title="Kiểm tra đáp án"
                  icon="checkmark-circle"
                  disabled={!fillInput.trim() || fillChecked !== null}
                  onPress={() => {
                    const u = normalizeJapaneseInput(fillInput);
                    const ok =
                      u === normalizeJapaneseInput(current.answerJa) ||
                      u === normalizeJapaneseInput(current.answerKana);
                    setFillChecked(ok);
                    recordGameResult(ok);
                  }}
                  style={{ marginTop: 12, width: '100%' }}
                />

                {fillChecked !== null && (
                  <Animated.View
                    entering={ZoomIn.duration(220)}
                    style={[
                      styles.exampleBox,
                      {
                        backgroundColor: fillChecked ? theme.successSoft : theme.dangerSoft,
                        borderColor: fillChecked ? theme.success : theme.danger,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 14, fontWeight: '900', color: fillChecked ? theme.success : theme.danger, marginBottom: 6 }}>
                      {fillChecked
                        ? `🎉 Chính xác! Đáp án: ${current.answerJa} (${current.answerKana})`
                        : `📝 Đáp án đúng là: ${current.answerJa} (${current.answerKana})`}
                    </Text>
                    <FuriganaText
                      textJa={current.fullJa}
                      readingKana={current.readingKana}
                      showFurigana={Boolean(current.readingKana)}
                      fontSize={19}
                      rubySize={11}
                      textColor={theme.text}
                      rubyColor={theme.primary}
                      highlightParticles
                      highlightPattern={current.grammarTitleJa}
                    />
                  </Animated.View>
                )}
              </SakuraCard>
            )}

            {/* 10. READING PASSAGE SLIDE */}
            {current.kind === 'reading' && (
              <SakuraCard style={[styles.slideCard, { borderColor: theme.secondary, borderWidth: 1.5, alignItems: 'flex-start' }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                  <Text style={{ fontSize: 12, fontWeight: '900', color: theme.secondary }}>📖 BÀI ĐỌC HIỂU TRONG BÀI</Text>
                  <SpeakButton text={current.passage.textJa} label="Nghe bài đọc" size="sm" />
                </View>
                <Text style={{ fontSize: 18, fontWeight: '900', color: theme.text, marginTop: 8 }}>{current.passage.titleJa}</Text>
                <Text style={{ fontSize: 13, color: theme.primary, fontWeight: '700', marginTop: 2 }}>
                  🇻🇳 {current.passage.titleVi}
                </Text>
                <View style={[styles.exampleBox, { backgroundColor: theme.bgSoft, borderColor: theme.border }]}>
                  <FuriganaText
                    textJa={current.passage.textJa}
                    readingKana={current.passage.readingKana}
                    showFurigana={Boolean(current.passage.readingKana)}
                    fontSize={19}
                    rubySize={11}
                    textColor={theme.text}
                    rubyColor={theme.secondary}
                    highlightParticles
                  />
                  <Text style={{ fontSize: 13.5, color: theme.textSecondary, marginTop: 10, lineHeight: 21 }}>
                    🇻🇳 {current.passage.translationVi}
                  </Text>
                </View>

                {current.passage.questions && current.passage.questions.length > 0 && (
                  <View style={{ width: '100%', marginTop: 14, gap: 12 }}>
                    <Text style={{ fontSize: 13, fontWeight: '900', color: theme.primary }}>
                      ❓ CÂU HỎI ĐỌC HIỂU ({current.passage.questions.length} câu):
                    </Text>
                    {current.passage.questions.map((q, qIdx) => {
                      const pickedIdx = readingAnswers[qIdx];
                      const answered = pickedIdx !== undefined;
                      const isCorrect = pickedIdx === q.correctIndex;
                      return (
                        <View
                          key={q.id ?? qIdx}
                          style={{
                            width: '100%',
                            backgroundColor: theme.card,
                            borderColor: theme.border,
                            borderWidth: 1,
                            borderRadius: 12,
                            padding: 12,
                            gap: 8,
                          }}
                        >
                          <Text style={{ fontSize: 14, fontWeight: '900', color: theme.text }}>
                            Câu {qIdx + 1}: {q.questionJa}
                          </Text>
                          {q.questionVi ? (
                            <Text style={{ fontSize: 12.5, color: theme.textSecondary, fontWeight: '600' }}>
                              🇻🇳 {q.questionVi}
                            </Text>
                          ) : null}
                          <View style={{ gap: 7, marginTop: 4 }}>
                            {q.optionsJa.map((optJa, optIdx) => {
                              const optLabel = ['A', 'B', 'C', 'D'][optIdx] ?? `${optIdx + 1}`;
                              const isRightOpt = optIdx === q.correctIndex;
                              const isPickedOpt = pickedIdx === optIdx;
                              let bg = theme.bgSoft;
                              let border = theme.border;
                              if (answered) {
                                if (isRightOpt) {
                                  bg = theme.successSoft;
                                  border = theme.success;
                                } else if (isPickedOpt && !isRightOpt) {
                                  bg = theme.dangerSoft;
                                  border = theme.danger;
                                }
                              }
                              return (
                                <Pressable
                                  key={optIdx}
                                  disabled={answered}
                                  onPress={() => {
                                    setReadingAnswers((prev) => ({ ...prev, [qIdx]: optIdx }));
                                    recordGameResult(optIdx === q.correctIndex);
                                  }}
                                  style={{
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    backgroundColor: bg,
                                    borderColor: border,
                                    borderWidth: 1.5,
                                    borderRadius: 10,
                                    paddingHorizontal: 12,
                                    paddingVertical: 10,
                                    gap: 8,
                                  }}
                                >
                                  <View style={{ flex: 1 }}>
                                    <Text style={{ fontSize: 14, fontWeight: '800', color: theme.text }}>
                                      {optLabel}. {optJa}
                                    </Text>
                                    {q.optionsVi?.[optIdx] ? (
                                      <Text style={{ fontSize: 12, color: theme.textSecondary, marginTop: 2 }}>
                                        {q.optionsVi[optIdx]}
                                      </Text>
                                    ) : null}
                                  </View>
                                  {answered && isRightOpt && (
                                    <Ionicons name="checkmark-circle" size={20} color={theme.success} />
                                  )}
                                  {answered && isPickedOpt && !isRightOpt && (
                                    <Ionicons name="close-circle" size={20} color={theme.danger} />
                                  )}
                                </Pressable>
                              );
                            })}
                          </View>
                          {answered && q.explanationVi ? (
                            <View
                              style={{
                                backgroundColor: isCorrect ? theme.successSoft : theme.warningSoft,
                                borderColor: isCorrect ? theme.success : theme.warning,
                                borderWidth: 1,
                                borderRadius: 10,
                                padding: 10,
                                marginTop: 4,
                              }}
                            >
                              <Text style={{ fontSize: 12.5, fontWeight: '800', color: theme.text }}>
                                {isCorrect ? '✅ Chính xác!' : '💡 Giải thích:'} {q.explanationVi}
                              </Text>
                            </View>
                          ) : null}
                        </View>
                      );
                    })}
                  </View>
                )}
              </SakuraCard>
            )}

            {/* 11. SUMMARY */}
            {current.kind === 'summary' && (
              <SakuraCard style={[styles.slideCard, { borderColor: theme.success, borderWidth: 2 }]}>
                <ChibiMascot
                  mood="celebrate"
                  size={90}
                  message={`Xuất sắc! Bạn đã hoàn thành toàn bộ bài trình chiếu Bài ${data.lesson.lessonNumber}! 🌸`}
                />
                <Text style={{ fontSize: 24, fontWeight: '900', color: theme.primary, marginTop: 12, textAlign: 'center' }}>
                  🎉 Hoàn thành toàn bộ bài học!
                </Text>
                <Text style={{ fontSize: 15, fontWeight: '700', color: theme.textSecondary, marginTop: 6, textAlign: 'center' }}>
                  Điểm Mini-Game: {score} / {Math.max(1, answeredGames)} câu đúng · Combo cao nhất: 🔥 {bestStreak}
                </Text>
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 20, width: '100%' }}>
                  <SakuraButton title="Trình chiếu lại" icon="refresh" variant="outline" onPress={restartAll} style={{ flex: 1 }} />
                  <SakuraButton
                    title="Xong bài học"
                    icon="checkmark-done"
                    onPress={() => {
                      markLessonCompleted(data.lesson.id);
                      stopSpeaking();
                      onClose();
                    }}
                    style={{ flex: 1 }}
                  />
                </View>
              </SakuraCard>
            )}
          </Animated.View>
        </ScrollView>

        {/* Bottom Navigation Bar */}
        <View style={[styles.bottomBar, { borderTopColor: theme.border, backgroundColor: theme.card }]}>
          <SakuraButton title="← Trước" variant="outline" disabled={isFirst} onPress={() => goTo(idx - 1)} style={{ flex: 1 }} />
          <SakuraButton
            title={isLast ? 'Hoàn tất ✓' : 'Tiếp theo →'}
            onPress={() => {
              if (isLast) {
                markLessonCompleted(data.lesson.id);
                stopSpeaking();
                onClose();
              } else {
                goTo(idx + 1);
              }
            }}
            style={{ flex: 1.4 }}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 8,
  },
  chapterBar: {
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  chapterPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  statPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTrack: {
    height: 7,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  stage: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  slideCard: {
    padding: 22,
    alignItems: 'center',
    borderRadius: 22,
  },
  introGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 16,
    width: '100%',
  },
  introStat: {
    flex: 1,
    minWidth: '22%',
    paddingVertical: 10,
    borderRadius: 14,
    alignItems: 'center',
  },
  badgePill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  optionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  formulaBox: {
    width: '100%',
    marginTop: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  attentionBox: {
    width: '100%',
    padding: 13,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  exampleBox: {
    width: '100%',
    marginTop: 10,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  scrambleZone: {
    width: '100%',
    minHeight: 62,
    marginTop: 14,
    padding: 10,
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chunkBank: {
    width: '100%',
    marginTop: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'center',
  },
  chunkPill: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  kanjiTile: {
    width: 124,
    height: 124,
    borderRadius: 24,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 14,
  },
  fillInput: {
    width: '100%',
    marginTop: 14,
    borderWidth: 1.5,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
  },
  bottomBar: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
});
