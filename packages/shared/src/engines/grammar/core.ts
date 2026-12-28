import type { UserInputAnalysis } from "../../types/index.js";
import { katakanaToHiragana } from "../kanaRomaji.js";

export type CanonicalPos = "VERB" | "NOUN" | "ADJ_I" | "ADJ_NA" | "OTHER";

export type CompositionValidationStatus =
  | "CORRECT"
  | "PARTIALLY_CORRECT"
  | "INCORRECT"
  | "AMBIGUOUS"
  | "CONTEXTUAL_FRAGMENT_VALID"
  | "NEEDS_REVIEW";

export type CompositionTokenRole =
  | "context_prefix"
  | "vocabulary"
  | "particle"
  | "modifier"
  | "grammar_core"
  | "politeness_ending"
  | "context_suffix";

export interface CompositionToken {
  surface: string;
  role: CompositionTokenRole;
  labelVi: string;
  start: number;
  end: number;
}

export interface ComponentValidationDetail {
  passed: boolean;
  expected?: string | null;
  found?: string | null;
  detailVi: string;
}

export const LEADING_PARTICLE_RE =
  /^(は|が|を|に|で|へ|と|も|の|から|まで|より)/;

export const DEGREE_MODIFIERS = [
  "あまり",
  "ぜんぜん",
  "全然",
  "とても",
  "すごく",
  "すこし",
  "少し",
  "ちょっと",
  "本当に",
  "ほんとうに",
  "一番",
  "いちばん",
  "かなり",
  "まあまあ",
  "ほとんど",
  "まったく",
  "全く",
];

export const COMMON_KANJI_TO_KANA: Array<[string, string]> = [
  ["上手", "じょうず"],
  ["下手", "へた"],
  ["好き", "すき"],
  ["嫌い", "きらい"],
  ["得意", "とくい"],
  ["苦手", "にがて"],
  ["欲しい", "ほしい"],
  ["必要", "ひつよう"],
  ["大切", "たいせつ"],
  ["大変", "たいへん"],
  ["簡単", "かんたん"],
  ["便利", "べんり"],
  ["有名", "ゆうめい"],
  ["元気", "げんき"],
  ["静か", "しずか"],
  ["方", "ほう"],
  ["前", "まえ"],
  ["後", "あと"],
  ["時", "とき"],
  ["間", "あいだ"],
  ["中", "なか"],
  ["為", "ため"],
  ["様", "よう"],
  ["事", "こと"],
  ["物", "もの"],
  ["度", "たび"],
  ["通", "とお"],
  ["限", "かぎ"],
];

export const REPEATING_CONNECTORS = new Set(["や", "も", "か", "と"]);

export function toCommonKana(input: string): string {
  let out = katakanaToHiragana(input);
  for (const [kj, kn] of COMMON_KANJI_TO_KANA) {
    out = out.split(kj).join(kn);
  }
  return out;
}

export function toCanonicalPos(wordTypeCode: string): CanonicalPos {
  if (wordTypeCode.startsWith("verb")) return "VERB";
  if (wordTypeCode.startsWith("noun") || wordTypeCode === "pronoun")
    return "NOUN";
  if (wordTypeCode === "adj_i") return "ADJ_I";
  if (wordTypeCode === "adj_na") return "ADJ_NA";
  return "OTHER";
}

/**
 * Strips inline furigana annotations like 掃除（そうじ）が下手です -> 掃除が下手です
 * and normalizes whitespace / sentence-ending punctuation.
 */
export function stripInlineFuriganaAndPunct(raw: string): string {
  return raw
    .replace(/[（(][ぁ-ゖァ-ヶー\s]+[）)]/g, "")
    .replace(/[。．.！!？?、,\s\u3000]+/g, "")
    .trim();
}

export function detectInputScript(
  text: string,
): UserInputAnalysis["inputScript"] {
  const s = (text || "").trim();
  if (!s) return "other";
  if (/[\u4e00-\u9faf]/.test(s)) return "kanji_mixed";
  if (/[\u3040-\u309f]/.test(s)) return "hiragana";
  if (/[\u30a0-\u30ff]/.test(s)) return "katakana";
  if (/[A-Za-z]/.test(s)) return "romaji";
  return "other";
}

/**
 * Single Source of Truth for cleaning dictionary glosses like
 * "tiếng ...; ngôn ngữ ...; từ" or "đi; đến (nơi nào)" into a concise Vietnamese phrase.
 */
export function cleanVietnameseGloss(raw: string): string {
  const first = String(raw || "")
    .split(/[;；,，、/／]|\s\(|（/)[0]!
    .replace(/[~～〜…]/g, "")
    .replace(/\.\.\./g, "")
    .replace(/^(to |sự |việc )/i, "")
    .trim();
  return first.length > 0
    ? first.toLowerCase()
    : String(raw || "")
        .replace(/[~～〜…]/g, "")
        .trim()
        .toLowerCase();
}
