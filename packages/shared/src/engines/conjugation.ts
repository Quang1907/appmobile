import type {
  ConjugatableWord,
  ConjugationCheckResult,
  ConjugationFormCode,
  ConjugationOutput,
  VerbGroupCode,
} from '../types/index.js';
import {
  kanaToRomaji,
  katakanaToHiragana,
  normalizeJapaneseInput,
  normalizeRomajiInput,
} from './kanaRomaji.js';

interface GodanRow {
  a: string;
  i: string;
  u: string;
  e: string;
  o: string;
  te: string;
  ta: string;
  onbinNoteVi: string;
}

const GODAN_TABLE: Record<string, GodanRow> = {
  う: { a: 'わ', i: 'い', u: 'う', e: 'え', o: 'お', te: 'って', ta: 'った', onbinNoteVi: 'Đuôi う chuyển thành った/って (Xúc âm 促音便)' },
  く: { a: 'か', i: 'き', u: 'く', e: 'け', o: 'こ', te: 'いて', ta: 'いた', onbinNoteVi: 'Đuôi く chuyển thành いた/いて (Âm biến い)' },
  ぐ: { a: 'が', i: 'ぎ', u: 'ぐ', e: 'げ', o: 'ご', te: 'いで', ta: 'いだ', onbinNoteVi: 'Đuôi ぐ chuyển thành いだ/いで (Âm biến い có biến âm đục)' },
  す: { a: 'さ', i: 'し', u: 'す', e: 'せ', o: 'そ', te: 'して', ta: 'した', onbinNoteVi: 'Đuôi す chuyển thành した/して' },
  つ: { a: 'た', i: 'ち', u: 'つ', e: 'て', o: 'と', te: 'って', ta: 'った', onbinNoteVi: 'Đuôi つ chuyển thành った/って (Xúc âm 促音便)' },
  ぬ: { a: 'な', i: 'に', u: 'ぬ', e: 'ね', o: 'の', te: 'んで', ta: 'んだ', onbinNoteVi: 'Đuôi ぬ chuyển thành んだ/んで (Âm biến mũi 撥音便)' },
  ぶ: { a: 'ば', i: 'び', u: 'ぶ', e: 'べ', o: 'ぼ', te: 'んで', ta: 'んだ', onbinNoteVi: 'Đuôi ぶ chuyển thành んだ/んで (Âm biến mũi 撥音便)' },
  む: { a: 'ま', i: 'み', u: 'む', e: 'め', o: 'も', te: 'んで', ta: 'んだ', onbinNoteVi: 'Đuôi む chuyển thành んだ/んで (Âm biến mũi 撥音便)' },
  る: { a: 'ら', i: 'り', u: 'る', e: 'れ', o: 'ろ', te: 'って', ta: 'った', onbinNoteVi: 'Đuôi る (Nhóm 1) chuyển thành った/って (Xúc âm 促音便)' },
};

const FORM_METADATA: Record<ConjugationFormCode, { nameVi: string; nameJa: string }> = {
  dictionary: { nameVi: 'Thể từ điển (nguyên thể)', nameJa: '辞書形' },
  masu: { nameVi: 'Thể lịch sự ます', nameJa: 'ます形' },
  masu_stem: { nameVi: 'Gốc thể ます (連用形)', nameJa: 'ます形語幹' },
  masu_negative: { nameVi: 'Thể lịch sự phủ định ません', nameJa: 'ません形' },
  masu_past: { nameVi: 'Thể lịch sự quá khứ ました', nameJa: 'ました形' },
  masu_past_negative: { nameVi: 'Thể lịch sự quá khứ phủ định ませんでした', nameJa: 'ませんでした形' },
  te: { nameVi: 'Thể て', nameJa: 'て形' },
  ta: { nameVi: 'Thể た (quá khứ ngắn)', nameJa: 'た形' },
  nai: { nameVi: 'Thể ない (phủ định ngắn)', nameJa: 'ない形' },
  nai_stem: { nameVi: 'Gốc thể ない', nameJa: 'ない形語幹' },
  nakatta: { nameVi: 'Thể なかった (quá khứ phủ định ngắn)', nameJa: 'なかった形' },
  naide: { nameVi: 'Thể ないで', nameJa: 'ないで形' },
  nakute: { nameVi: 'Thể なくて', nameJa: 'なくて形' },
  potential: { nameVi: 'Thể khả năng (có thể)', nameJa: '可能形' },
  volitional: { nameVi: 'Thể ý chí (hãy / định)', nameJa: '意向形' },
  polite_volitional: { nameVi: 'Thể rủ rê lịch sự ましょう', nameJa: 'ましょう形' },
  imperative: { nameVi: 'Thể mệnh lệnh', nameJa: '命令形' },
  prohibitive: { nameVi: 'Thể cấm chỉ (～な)', nameJa: '禁止形' },
  conditional_ba: { nameVi: 'Thể điều kiện ば', nameJa: 'ば形' },
  conditional_tara: { nameVi: 'Thể điều kiện たら', nameJa: 'たら形' },
  passive: { nameVi: 'Thể bị động', nameJa: '受身形' },
  causative: { nameVi: 'Thể sai khiến', nameJa: '使役形' },
  causative_passive: { nameVi: 'Thể bị động sai khiến', nameJa: '使役受身形' },
  noun_no: { nameVi: 'Danh từ + の', nameJa: '名詞＋の' },
  noun_da: { nameVi: 'Danh từ + だ (thể thường)', nameJa: '名詞＋だ' },
  noun_dewa_nai: { nameVi: 'Danh từ phủ định (ではない)', nameJa: '名詞＋ではない' },
  noun_datta: { nameVi: 'Danh từ quá khứ (だった)', nameJa: '名詞＋だった' },
  adj_adverb: { nameVi: 'Trạng từ hóa (く / に)', nameJa: '副詞化' },
  adj_na_modifier: { nameVi: 'Bổ nghĩa danh từ (い / な)', nameJa: '連体修飾' },
  plain_present: { nameVi: 'Thể thông thường hiện tại', nameJa: '普通形（現在）' },
  plain_past: { nameVi: 'Thể thông thường quá khứ', nameJa: '普通形（過去）' },
  plain_negative: { nameVi: 'Thể thông thường phủ định', nameJa: '普通形（否定）' },
};

export const CORE_VERB_FORMS: ConjugationFormCode[] = [
  'dictionary',
  'masu',
  'masu_stem',
  'masu_negative',
  'masu_past',
  'te',
  'ta',
  'nai',
  'nakatta',
  'naide',
  'potential',
  'volitional',
  'imperative',
  'conditional_ba',
  'conditional_tara',
  'passive',
  'causative',
  'causative_passive',
];

export const CORE_ADJ_FORMS: ConjugationFormCode[] = [
  'dictionary',
  'nai',
  'ta',
  'nakatta',
  'te',
  'conditional_ba',
  'conditional_tara',
  'adj_adverb',
  'adj_na_modifier',
];

export function getFormMetadata(formCode: ConjugationFormCode): { nameVi: string; nameJa: string } {
  return FORM_METADATA[formCode];
}

function resolveVerbGroup(word: ConjugatableWord): VerbGroupCode | null {
  if (word.verbGroupCode) return word.verbGroupCode;
  if (word.wordTypeCode === 'verb_group1') return 'group1';
  if (word.wordTypeCode === 'verb_group2') return 'group2';
  if (word.wordTypeCode === 'verb_group3') return 'group3';
  return null;
}

function isIkuVerb(kanjiForm: string, kanaForm: string): boolean {
  return (
    kanaForm === 'いく' ||
    kanjiForm === '行く' ||
    kanaForm.endsWith('ていく') ||
    kanjiForm.endsWith('て行く') ||
    kanaForm === 'ゆく'
  );
}

function isAruVerb(kanjiForm: string, kanaForm: string): boolean {
  return kanaForm === 'ある' && (kanjiForm === 'ある' || kanjiForm === '有る' || kanjiForm === '在る');
}

const HONORIFIC_RU_VERBS = new Set([
  'いらっしゃる',
  'おっしゃる',
  'くださる',
  'なさる',
  'ござる',
  '下さる',
  '為さる',
]);

function isHonorificRuVerb(kanjiForm: string, kanaForm: string): boolean {
  return HONORIFIC_RU_VERBS.has(kanaForm) || HONORIFIC_RU_VERBS.has(kanjiForm);
}

function isIiAdjective(kanjiForm: string, kanaForm: string): boolean {
  return (
    kanaForm === 'いい' ||
    kanaForm === 'よい' ||
    kanjiForm === 'いい' ||
    kanjiForm === '良い' ||
    kanjiForm === '好い' ||
    kanaForm.endsWith('かっこいい') ||
    kanjiForm.endsWith('格好いい')
  );
}

function buildOutput(
  formCode: ConjugationFormCode,
  conjugatedKanji: string,
  conjugatedKana: string,
  ruleExplanationVi: string,
  isIrregular = false
): ConjugationOutput {
  const meta = FORM_METADATA[formCode];
  return {
    formCode,
    formNameVi: meta.nameVi,
    formNameJa: meta.nameJa,
    conjugatedKanji,
    conjugatedKana,
    conjugatedRomaji: kanaToRomaji(conjugatedKana),
    ruleExplanationVi,
    isIrregular,
  };
}

function conjugateGodan(
  kanjiForm: string,
  kanaForm: string,
  formCode: ConjugationFormCode
): ConjugationOutput {
  const ending = kanaForm.slice(-1);
  const row = GODAN_TABLE[ending];
  if (!row) {
    throw new Error(`Không thể chia động từ nhóm 1 với đuôi "${ending}" cho từ "${kanjiForm}" (${kanaForm})`);
  }

  const kStem = kanjiForm.slice(0, -1);
  const hStem = kanaForm.slice(0, -1);
  const isIku = isIkuVerb(kanjiForm, kanaForm);
  const isAru = isAruVerb(kanjiForm, kanaForm);
  const isHon = isHonorificRuVerb(kanjiForm, kanaForm);

  switch (formCode) {
    case 'dictionary':
    case 'plain_present':
      return buildOutput(formCode, kanjiForm, kanaForm, 'Giữ nguyên thể từ điển (Động từ nhóm 1 - 五段).');
    case 'masu_stem': {
      const suffix = isHon ? 'い' : row.i;
      return buildOutput(
        formCode,
        kStem + suffix,
        hStem + suffix,
        isHon
          ? `Ngoại lệ kính ngữ: đổi る thành い (${kanaForm} → ${hStem + suffix}).`
          : `Động từ nhóm 1: đổi đuôi cột う (${ending}) sang cột い (${row.i}).`,
        isHon
      );
    }
    case 'masu': {
      const stem = conjugateGodan(kanjiForm, kanaForm, 'masu_stem');
      return buildOutput(
        formCode,
        stem.conjugatedKanji + 'ます',
        stem.conjugatedKana + 'ます',
        `${stem.ruleExplanationVi} Sau đó thêm ます.`,
        stem.isIrregular
      );
    }
    case 'masu_negative': {
      const stem = conjugateGodan(kanjiForm, kanaForm, 'masu_stem');
      return buildOutput(formCode, stem.conjugatedKanji + 'ません', stem.conjugatedKana + 'ません', `${stem.ruleExplanationVi} Sau đó thêm ません.`, stem.isIrregular);
    }
    case 'masu_past': {
      const stem = conjugateGodan(kanjiForm, kanaForm, 'masu_stem');
      return buildOutput(formCode, stem.conjugatedKanji + 'ました', stem.conjugatedKana + 'ました', `${stem.ruleExplanationVi} Sau đó thêm ました.`, stem.isIrregular);
    }
    case 'masu_past_negative': {
      const stem = conjugateGodan(kanjiForm, kanaForm, 'masu_stem');
      return buildOutput(formCode, stem.conjugatedKanji + 'ませんでした', stem.conjugatedKana + 'ませんでした', `${stem.ruleExplanationVi} Sau đó thêm ませんでした.`, stem.isIrregular);
    }
    case 'polite_volitional': {
      const stem = conjugateGodan(kanjiForm, kanaForm, 'masu_stem');
      return buildOutput(formCode, stem.conjugatedKanji + 'ましょう', stem.conjugatedKana + 'ましょう', `${stem.ruleExplanationVi} Sau đó thêm ましょう.`, stem.isIrregular);
    }
    case 'te': {
      if (isIku) {
        return buildOutput(formCode, kStem + 'って', hStem + 'って', 'Ngoại lệ quan trọng của nhóm 1: 行く (いく) chia thể て thành 行って (いって), không phải 行いて.', true);
      }
      return buildOutput(formCode, kStem + row.te, hStem + row.te, `Động từ nhóm 1: ${row.onbinNoteVi}.`);
    }
    case 'ta':
    case 'plain_past': {
      if (isIku) {
        return buildOutput(formCode, kStem + 'った', hStem + 'った', 'Ngoại lệ quan trọng của nhóm 1: 行く (いく) chia thể た thành 行った (いった), không phải 行いた.', true);
      }
      return buildOutput(formCode, kStem + row.ta, hStem + row.ta, `Động từ nhóm 1: ${row.onbinNoteVi}.`);
    }
    case 'nai_stem': {
      if (isAru) {
        return buildOutput(formCode, '', '', 'Ngoại lệ: ある có phủ định trực tiếp là ない (không có gốc あら).', true);
      }
      return buildOutput(formCode, kStem + row.a, hStem + row.a, `Động từ nhóm 1: đổi đuôi cột う (${ending}) sang cột あ (${row.a})${ending === 'う' ? ' (riêng う đổi thành わ)' : ''}.`);
    }
    case 'nai':
    case 'plain_negative': {
      if (isAru) {
        return buildOutput(formCode, 'ない', 'ない', 'Ngoại lệ quan trọng: ある chia phủ định thành ない (không phải あらない).', true);
      }
      return buildOutput(formCode, kStem + row.a + 'ない', hStem + row.a + 'ない', `Động từ nhóm 1: đổi ${ending} → ${row.a} rồi thêm ない.`);
    }
    case 'nakatta': {
      const nai = conjugateGodan(kanjiForm, kanaForm, 'nai');
      return buildOutput(formCode, nai.conjugatedKanji.slice(0, -1) + 'かった', nai.conjugatedKana.slice(0, -1) + 'かった', `Từ thể ない (${nai.conjugatedKanji}), bỏ い thêm かった.`, nai.isIrregular);
    }
    case 'naide': {
      const nai = conjugateGodan(kanjiForm, kanaForm, 'nai');
      return buildOutput(formCode, nai.conjugatedKanji + 'で', nai.conjugatedKana + 'で', `Từ thể ない (${nai.conjugatedKanji}), thêm で.`, nai.isIrregular);
    }
    case 'nakute': {
      const nai = conjugateGodan(kanjiForm, kanaForm, 'nai');
      return buildOutput(formCode, nai.conjugatedKanji.slice(0, -1) + 'くて', nai.conjugatedKana.slice(0, -1) + 'くて', `Từ thể ない (${nai.conjugatedKanji}), bỏ い thêm くて.`, nai.isIrregular);
    }
    case 'potential':
      return buildOutput(formCode, kStem + row.e + 'る', hStem + row.e + 'る', `Động từ nhóm 1: đổi đuôi cột う (${ending}) sang cột え (${row.e}) rồi thêm る.`);
    case 'volitional':
      return buildOutput(formCode, kStem + row.o + 'う', hStem + row.o + 'う', `Động từ nhóm 1: đổi đuôi cột う (${ending}) sang cột お (${row.o}) rồi thêm う.`);
    case 'imperative': {
      if (isHon) {
        return buildOutput(formCode, kStem + 'い', hStem + 'い', `Ngoại lệ kính ngữ: đổi る → い.`, true);
      }
      return buildOutput(formCode, kStem + row.e, hStem + row.e, `Động từ nhóm 1: đổi đuôi cột う (${ending}) sang cột え (${row.e}).`);
    }
    case 'prohibitive':
      return buildOutput(formCode, kanjiForm + 'な', kanaForm + 'な', 'Thể cấm chỉ: giữ nguyên thể từ điển + な.');
    case 'conditional_ba':
      return buildOutput(formCode, kStem + row.e + 'ば', hStem + row.e + 'ば', `Động từ nhóm 1: đổi đuôi cột う (${ending}) sang cột え (${row.e}) rồi thêm ば.`);
    case 'conditional_tara': {
      const ta = conjugateGodan(kanjiForm, kanaForm, 'ta');
      return buildOutput(formCode, ta.conjugatedKanji + 'ら', ta.conjugatedKana + 'ら', `Chia sang thể た (${ta.conjugatedKanji}) rồi thêm ら.`, ta.isIrregular);
    }
    case 'passive':
      return buildOutput(formCode, kStem + row.a + 'れる', hStem + row.a + 'れる', `Động từ nhóm 1: đổi ${ending} → ${row.a} rồi thêm れる.`);
    case 'causative':
      return buildOutput(formCode, kStem + row.a + 'せる', hStem + row.a + 'せる', `Động từ nhóm 1: đổi ${ending} → ${row.a} rồi thêm せる.`);
    case 'causative_passive': {
      if (ending === 'す') {
        return buildOutput(formCode, kStem + 'させられる', hStem + 'させられる', 'Động từ nhóm 1 đuôi す: đổi す → さ rồi thêm せられる (không rút gọn thành される).');
      }
      return buildOutput(formCode, kStem + row.a + 'せられる', hStem + row.a + 'せられる', `Động từ nhóm 1: đổi ${ending} → ${row.a} rồi thêm せられる (dạng rút gọn: ${kStem + row.a}される).`);
    }
    default:
      return buildOutput(formCode, kanjiForm, kanaForm, 'Giữ nguyên dạng gốc.');
  }
}

function conjugateIchidan(
  kanjiForm: string,
  kanaForm: string,
  formCode: ConjugationFormCode
): ConjugationOutput {
  if (!kanaForm.endsWith('る')) {
    throw new Error(`Động từ nhóm 2 phải kết thúc bằng る: "${kanjiForm}" (${kanaForm})`);
  }
  const kStem = kanjiForm.slice(0, -1);
  const hStem = kanaForm.slice(0, -1);

  switch (formCode) {
    case 'dictionary':
    case 'plain_present':
      return buildOutput(formCode, kanjiForm, kanaForm, 'Giữ nguyên thể từ điển (Động từ nhóm 2 - 一段).');
    case 'masu_stem':
    case 'nai_stem':
      return buildOutput(formCode, kStem, hStem, 'Động từ nhóm 2 (一段): chỉ cần bỏ đuôi る.');
    case 'masu':
      return buildOutput(formCode, kStem + 'ます', hStem + 'ます', 'Động từ nhóm 2: bỏ る thêm ます.');
    case 'masu_negative':
      return buildOutput(formCode, kStem + 'ません', hStem + 'ません', 'Động từ nhóm 2: bỏ る thêm ません.');
    case 'masu_past':
      return buildOutput(formCode, kStem + 'ました', hStem + 'ました', 'Động từ nhóm 2: bỏ る thêm ました.');
    case 'masu_past_negative':
      return buildOutput(formCode, kStem + 'ませんでした', hStem + 'ませんでした', 'Động từ nhóm 2: bỏ る thêm ませんでした.');
    case 'polite_volitional':
      return buildOutput(formCode, kStem + 'ましょう', hStem + 'ましょう', 'Động từ nhóm 2: bỏ る thêm ましょう.');
    case 'te':
      return buildOutput(formCode, kStem + 'て', hStem + 'て', 'Động từ nhóm 2 (一段): bỏ る rồi thêm て.');
    case 'ta':
    case 'plain_past':
      return buildOutput(formCode, kStem + 'た', hStem + 'た', 'Động từ nhóm 2 (一段): bỏ る rồi thêm た.');
    case 'nai':
    case 'plain_negative':
      return buildOutput(formCode, kStem + 'ない', hStem + 'ない', 'Động từ nhóm 2 (一段): bỏ る rồi thêm ない.');
    case 'nakatta':
      return buildOutput(formCode, kStem + 'なかった', hStem + 'なかった', 'Động từ nhóm 2: bỏ る rồi thêm なかった.');
    case 'naide':
      return buildOutput(formCode, kStem + 'ないで', hStem + 'ないで', 'Động từ nhóm 2: bỏ る thêm ないで.');
    case 'nakute':
      return buildOutput(formCode, kStem + 'なくて', hStem + 'なくて', 'Động từ nhóm 2: bỏ る thêm なくて.');
    case 'potential':
      return buildOutput(formCode, kStem + 'られる', hStem + 'られる', 'Động từ nhóm 2: bỏ る thêm られる (văn nói rút gọn: れる).');
    case 'volitional':
      return buildOutput(formCode, kStem + 'よう', hStem + 'よう', 'Động từ nhóm 2: bỏ る thêm よう.');
    case 'imperative':
      return buildOutput(formCode, kStem + 'ろ', hStem + 'ろ', 'Động từ nhóm 2: bỏ る thêm ろ (văn viết: よ).');
    case 'prohibitive':
      return buildOutput(formCode, kanjiForm + 'な', kanaForm + 'な', 'Thể cấm chỉ: giữ nguyên thể từ điển + な.');
    case 'conditional_ba':
      return buildOutput(formCode, kStem + 'れば', hStem + 'れば', 'Động từ nhóm 2: bỏ る thêm れば.');
    case 'conditional_tara':
      return buildOutput(formCode, kStem + 'たら', hStem + 'たら', 'Động từ nhóm 2: bỏ る thêm たら.');
    case 'passive':
      return buildOutput(formCode, kStem + 'られる', hStem + 'られる', 'Động từ nhóm 2: bỏ る thêm られる.');
    case 'causative':
      return buildOutput(formCode, kStem + 'させる', hStem + 'させる', 'Động từ nhóm 2: bỏ る thêm させる.');
    case 'causative_passive':
      return buildOutput(formCode, kStem + 'させられる', hStem + 'させられる', 'Động từ nhóm 2: bỏ る thêm させられる.');
    default:
      return buildOutput(formCode, kanjiForm, kanaForm, 'Giữ nguyên dạng gốc.');
  }
}

function conjugateIrregular(
  kanjiForm: string,
  kanaForm: string,
  formCode: ConjugationFormCode
): ConjugationOutput {
  const isKuru = kanaForm.endsWith('くる') && (kanjiForm.endsWith('来る') || kanjiForm.endsWith('くる'));
  const isSuru = kanaForm.endsWith('する') && kanjiForm.endsWith('する');

  if (isKuru) {
    const kPrefix = kanjiForm.endsWith('来る') ? kanjiForm.slice(0, -2) : kanjiForm.slice(0, -2);
    const hPrefix = kanaForm.slice(0, -2);
    const useKanji = kanjiForm.endsWith('来る');

    const map: Record<string, [string, string, string]> = {
      dictionary: [useKanji ? '来る' : 'くる', 'くる', 'Động từ bất quy tắc Nhóm 3: 来る (くる).'],
      plain_present: [useKanji ? '来る' : 'くる', 'くる', 'Động từ bất quy tắc Nhóm 3: 来る (くる).'],
      masu_stem: [useKanji ? '来' : 'き', 'き', 'Động từ Nhóm 3: 来る đổi cách đọc thành き.'],
      masu: [useKanji ? '来ます' : 'きます', 'きます', 'Động từ Nhóm 3: 来る → 来ます (きます).'],
      masu_negative: [useKanji ? '来ません' : 'きません', 'きません', 'Động từ Nhóm 3: 来る → 来ません (きません).'],
      masu_past: [useKanji ? '来ました' : 'きました', 'きました', 'Động từ Nhóm 3: 来る → 来ました (きました).'],
      masu_past_negative: [useKanji ? '来ませんでした' : 'きませんでした', 'きませんでした', 'Động từ Nhóm 3: 来る → 来ませんでした.'],
      polite_volitional: [useKanji ? '来ましょう' : 'きましょう', 'きましょう', 'Động từ Nhóm 3: 来る → 来ましょう.'],
      te: [useKanji ? '来て' : 'きて', 'きて', 'Động từ Nhóm 3: 来る → 来て (きて).'],
      ta: [useKanji ? '来た' : 'きた', 'きた', 'Động từ Nhóm 3: 来る → 来た (きた).'],
      plain_past: [useKanji ? '来た' : 'きた', 'きた', 'Động từ Nhóm 3: 来る → 来た (きた).'],
      nai_stem: [useKanji ? '来' : 'こ', 'こ', 'Động từ Nhóm 3: 来る đổi cách đọc sang こ khi phủ định.'],
      nai: [useKanji ? '来ない' : 'こない', 'こない', 'Động từ Nhóm 3: 来る → 来ない (こない — chú ý đọc là こない!).'],
      plain_negative: [useKanji ? '来ない' : 'こない', 'こない', 'Động từ Nhóm 3: 来る → 来ない (こない).'],
      nakatta: [useKanji ? '来なかった' : 'こなかった', 'こなかった', 'Động từ Nhóm 3: 来る → 来なかった (こなかった).'],
      naide: [useKanji ? '来ないで' : 'こないで', 'こないで', 'Động từ Nhóm 3: 来る → 来ないで (こないで).'],
      nakute: [useKanji ? '来なくて' : 'こなくて', 'こなくて', 'Động từ Nhóm 3: 来る → 来なくて (こなくて).'],
      potential: [useKanji ? '来られる' : 'こられる', 'こられる', 'Động từ Nhóm 3: 来る → 来られる (こられる).'],
      volitional: [useKanji ? '来よう' : 'こよう', 'こよう', 'Động từ Nhóm 3: 来る → 来よう (こよう).'],
      imperative: [useKanji ? '来い' : 'こい', 'こい', 'Động từ Nhóm 3: 来る → 来い (こい).'],
      prohibitive: [useKanji ? '来るな' : 'くるな', 'くるな', 'Động từ Nhóm 3: 来る → 来るな (くるな).'],
      conditional_ba: [useKanji ? '来れば' : 'くれば', 'くれば', 'Động từ Nhóm 3: 来る → 来れば (くれば).'],
      conditional_tara: [useKanji ? '来たら' : 'きたら', 'きたら', 'Động từ Nhóm 3: 来る → 来たら (きたら).'],
      passive: [useKanji ? '来られる' : 'こられる', 'こられる', 'Động từ Nhóm 3: 来る → 来られる (こられる).'],
      causative: [useKanji ? '来させる' : 'こさせる', 'こさせる', 'Động từ Nhóm 3: 来る → 来させる (こさせる).'],
      causative_passive: [useKanji ? '来させられる' : 'こさせられる', 'こさせられる', 'Động từ Nhóm 3: 来る → 来させられる (こさせられる).'],
    };

    const entry = map[formCode] ?? [useKanji ? '来る' : 'くる', 'くる', 'Động từ Nhóm 3: 来る.'];
    return buildOutput(formCode, kPrefix + entry[0], hPrefix + entry[1], entry[2], true);
  }

  if (isSuru) {
    const kPrefix = kanjiForm.slice(0, -2);
    const hPrefix = kanaForm.slice(0, -2);

    const map: Record<string, [string, string]> = {
      dictionary: ['する', 'Động từ Nhóm 3 (～する): giữ nguyên する.'],
      plain_present: ['する', 'Động từ Nhóm 3 (～する): giữ nguyên する.'],
      masu_stem: ['し', 'Động từ Nhóm 3 (～する): đổi する → し.'],
      masu: ['します', 'Động từ Nhóm 3 (～する): đổi する → します.'],
      masu_negative: ['しません', 'Động từ Nhóm 3 (～する): đổi する → しません.'],
      masu_past: ['しました', 'Động từ Nhóm 3 (～する): đổi する → しました.'],
      masu_past_negative: ['しませんでした', 'Động từ Nhóm 3 (～する): đổi する → しませんでした.'],
      polite_volitional: ['しましょう', 'Động từ Nhóm 3 (～する): đổi する → しましょう.'],
      te: ['して', 'Động từ Nhóm 3 (～する): đổi する → して.'],
      ta: ['した', 'Động từ Nhóm 3 (～する): đổi する → した.'],
      plain_past: ['した', 'Động từ Nhóm 3 (～する): đổi する → した.'],
      nai_stem: ['し', 'Động từ Nhóm 3 (～する): đổi する → し.'],
      nai: ['しない', 'Động từ Nhóm 3 (～する): đổi する → しない.'],
      plain_negative: ['しない', 'Động từ Nhóm 3 (～する): đổi する → しない.'],
      nakatta: ['しなかった', 'Động từ Nhóm 3 (～する): đổi する → しなかった.'],
      naide: ['しないで', 'Động từ Nhóm 3 (～する): đổi する → しないで.'],
      nakute: ['しなくて', 'Động từ Nhóm 3 (～する): đổi する → しなくて.'],
      potential: ['できる', 'Động từ Nhóm 3 (～する): thể khả năng đặc biệt đổi する → できる.'],
      volitional: ['しよう', 'Động từ Nhóm 3 (～する): đổi する → しよう.'],
      imperative: ['しろ', 'Động từ Nhóm 3 (～する): đổi する → しろ (văn viết: せよ).'],
      prohibitive: ['するな', 'Động từ Nhóm 3 (～する): thêm な sau する.'],
      conditional_ba: ['すれば', 'Động từ Nhóm 3 (～する): đổi する → すれば.'],
      conditional_tara: ['したら', 'Động từ Nhóm 3 (～する): đổi する → したら.'],
      passive: ['される', 'Động từ Nhóm 3 (～する): đổi する → される.'],
      causative: ['させる', 'Động từ Nhóm 3 (～する): đổi する → させる.'],
      causative_passive: ['させられる', 'Động từ Nhóm 3 (～する): đổi する → させられる.'],
    };

    const entry = map[formCode] ?? ['する', 'Động từ Nhóm 3 (～する).'];
    return buildOutput(formCode, kPrefix + entry[0], hPrefix + entry[0], entry[1], true);
  }

  throw new Error(`Không nhận diện được động từ bất quy tắc Nhóm 3: "${kanjiForm}" (${kanaForm})`);
}

function conjugateIAdjective(
  kanjiForm: string,
  kanaForm: string,
  formCode: ConjugationFormCode
): ConjugationOutput {
  const isIi = isIiAdjective(kanjiForm, kanaForm);
  const kStem = isIi
    ? kanjiForm.endsWith('いい')
      ? kanjiForm.slice(0, -2) + 'よ'
      : kanjiForm.slice(0, -1)
    : kanjiForm.slice(0, -1);
  const hStem = isIi
    ? kanaForm.endsWith('いい')
      ? kanaForm.slice(0, -2) + 'よ'
      : kanaForm.slice(0, -1)
    : kanaForm.slice(0, -1);
  const iiNote = isIi ? ' (Ngoại lệ: いい đổi gốc thành よ trước khi chia)' : '';

  switch (formCode) {
    case 'dictionary':
    case 'plain_present':
    case 'adj_na_modifier':
      return buildOutput(formCode, kanjiForm, kanaForm, 'Tính từ đuôi い giữ nguyên dạng gốc.', false);
    case 'nai':
    case 'plain_negative':
      return buildOutput(formCode, kStem + 'くない', hStem + 'くない', `Tính từ い: bỏ い thêm くない${iiNote}.`, isIi);
    case 'ta':
    case 'plain_past':
      return buildOutput(formCode, kStem + 'かった', hStem + 'かった', `Tính từ い: bỏ い thêm かった${iiNote}.`, isIi);
    case 'nakatta':
      return buildOutput(formCode, kStem + 'くなかった', hStem + 'くなかった', `Tính từ い: bỏ い thêm くなかった${iiNote}.`, isIi);
    case 'te':
      return buildOutput(formCode, kStem + 'くて', hStem + 'くて', `Tính từ い: bỏ い thêm くて${iiNote}.`, isIi);
    case 'conditional_ba':
      return buildOutput(formCode, kStem + 'ければ', hStem + 'ければ', `Tính từ い: bỏ い thêm ければ${iiNote}.`, isIi);
    case 'conditional_tara':
      return buildOutput(formCode, kStem + 'かったら', hStem + 'かったら', `Tính từ い: bỏ い thêm かったら${iiNote}.`, isIi);
    case 'adj_adverb':
      return buildOutput(formCode, kStem + 'く', hStem + 'く', `Tính từ い: bỏ い thêm く để làm trạng từ${iiNote}.`, isIi);
    default:
      return buildOutput(formCode, kanjiForm, kanaForm, 'Tính từ い giữ nguyên dạng gốc.');
  }
}

function conjugateNaAdjective(
  kanjiForm: string,
  kanaForm: string,
  formCode: ConjugationFormCode
): ConjugationOutput {
  // Strip trailing な if dictionary included it
  const kStem = kanjiForm.endsWith('な') ? kanjiForm.slice(0, -1) : kanjiForm;
  const hStem = kanaForm.endsWith('な') ? kanaForm.slice(0, -1) : kanaForm;

  switch (formCode) {
    case 'dictionary':
      return buildOutput(formCode, kStem, hStem, 'Tính từ đuôi な (dạng gốc không có な).');
    case 'plain_present':
    case 'noun_da':
      return buildOutput(formCode, kStem + 'だ', hStem + 'だ', 'Tính từ な: thêm だ ở thể thông thường.');
    case 'adj_na_modifier':
      return buildOutput(formCode, kStem + 'な', hStem + 'な', 'Tính từ な: thêm な khi đứng trước danh từ hoặc ので/のに.');
    case 'nai':
    case 'plain_negative':
    case 'noun_dewa_nai':
      return buildOutput(formCode, kStem + 'ではない', hStem + 'ではない', 'Tính từ な: thêm ではない (văn nói: じゃない).');
    case 'ta':
    case 'plain_past':
    case 'noun_datta':
      return buildOutput(formCode, kStem + 'だった', hStem + 'だった', 'Tính từ な: thêm だった cho quá khứ ngắn.');
    case 'nakatta':
      return buildOutput(formCode, kStem + 'ではなかった', hStem + 'ではなかった', 'Tính từ な: thêm ではなかった cho quá khứ phủ định.');
    case 'te':
      return buildOutput(formCode, kStem + 'で', hStem + 'で', 'Tính từ な: thêm で để nối câu (thể て).');
    case 'conditional_ba':
      return buildOutput(formCode, kStem + 'なら', hStem + 'なら', 'Tính từ な: thêm なら (hoặc であれば).');
    case 'conditional_tara':
      return buildOutput(formCode, kStem + 'だったら', hStem + 'だったら', 'Tính từ な: thêm だったら.');
    case 'adj_adverb':
      return buildOutput(formCode, kStem + 'に', hStem + 'に', 'Tính từ な: thêm に để bổ nghĩa cho động từ.');
    default:
      return buildOutput(formCode, kStem, hStem, 'Tính từ な dạng gốc.');
  }
}

function conjugateNoun(
  kanjiForm: string,
  kanaForm: string,
  formCode: ConjugationFormCode
): ConjugationOutput {
  switch (formCode) {
    case 'dictionary':
      return buildOutput(formCode, kanjiForm, kanaForm, 'Danh từ giữ nguyên dạng gốc.');
    case 'noun_no':
      return buildOutput(formCode, kanjiForm + 'の', kanaForm + 'の', 'Danh từ kết hợp với trợ từ の trước cụm danh từ / ngữ pháp (vd: Nのあとで, Nのために).');
    case 'noun_da':
    case 'plain_present':
      return buildOutput(formCode, kanjiForm + 'だ', kanaForm + 'だ', 'Danh từ ở thể thông thường hiện tại: Danh từ + だ.');
    case 'noun_dewa_nai':
    case 'nai':
    case 'plain_negative':
      return buildOutput(formCode, kanjiForm + 'ではない', kanaForm + 'ではない', 'Danh từ phủ định thể ngắn: Danh từ + ではない (văn nói: じゃない).');
    case 'noun_datta':
    case 'ta':
    case 'plain_past':
      return buildOutput(formCode, kanjiForm + 'だった', kanaForm + 'だった', 'Danh từ quá khứ thể ngắn: Danh từ + だった.');
    case 'te':
      return buildOutput(formCode, kanjiForm + 'で', kanaForm + 'で', 'Danh từ nối câu thể て: Danh từ + で.');
    case 'conditional_ba':
      return buildOutput(formCode, kanjiForm + 'なら', kanaForm + 'なら', 'Danh từ điều kiện: Danh từ + なら.');
    case 'conditional_tara':
      return buildOutput(formCode, kanjiForm + 'だったら', kanaForm + 'だったら', 'Danh từ điều kiện たら: Danh từ + だったら.');
    default:
      return buildOutput(formCode, kanjiForm, kanaForm, 'Danh từ giữ nguyên dạng gốc.');
  }
}

export function conjugateWord(
  word: ConjugatableWord,
  formCode: ConjugationFormCode
): ConjugationOutput {
  const kanaForm = katakanaToHiragana(word.hiragana.trim());
  const kanjiForm = (word.kanji && word.kanji.trim().length > 0 ? word.kanji.trim() : kanaForm);

  const verbGroup = resolveVerbGroup(word);
  if (verbGroup === 'group1') return conjugateGodan(kanjiForm, kanaForm, formCode);
  if (verbGroup === 'group2') return conjugateIchidan(kanjiForm, kanaForm, formCode);
  if (verbGroup === 'group3') return conjugateIrregular(kanjiForm, kanaForm, formCode);

  // Suru-noun used directly as a verb if verb form requested
  if (word.wordTypeCode === 'noun_suru' && !['noun_no', 'noun_da', 'noun_dewa_nai', 'noun_datta', 'dictionary'].includes(formCode)) {
    return conjugateIrregular(kanjiForm + 'する', kanaForm + 'する', formCode);
  }

  if (word.wordTypeCode === 'adj_i') return conjugateIAdjective(kanjiForm, kanaForm, formCode);
  if (word.wordTypeCode === 'adj_na') return conjugateNaAdjective(kanjiForm, kanaForm, formCode);
  if (word.wordTypeCode.startsWith('noun_')) return conjugateNoun(kanjiForm, kanaForm, formCode);

  return buildOutput(formCode, kanjiForm, kanaForm, 'Từ loại này không biến đổi hình thái.');
}

export function conjugateAllForms(word: ConjugatableWord): ConjugationOutput[] {
  const verbGroup = resolveVerbGroup(word);
  if (verbGroup) {
    return CORE_VERB_FORMS.map((form) => conjugateWord(word, form));
  }
  if (word.wordTypeCode === 'adj_i' || word.wordTypeCode === 'adj_na') {
    return CORE_ADJ_FORMS.map((form) => conjugateWord(word, form));
  }
  if (word.wordTypeCode === 'noun_suru') {
    return ['dictionary', 'noun_no', 'masu', 'te', 'ta', 'nai', 'potential'].map((f) =>
      conjugateWord(word, f as ConjugationFormCode)
    );
  }
  if (word.wordTypeCode.startsWith('noun_')) {
    return ['dictionary', 'noun_no', 'noun_da', 'noun_dewa_nai', 'noun_datta'].map((f) =>
      conjugateWord(word, f as ConjugationFormCode)
    );
  }
  return [];
}

/**
 * Real rule-based conjugation checker with linguistic Vietnamese error diagnosis!
 */
export function checkConjugationAnswer(
  word: ConjugatableWord,
  targetForm: ConjugationFormCode,
  userAnswer: string
): ConjugationCheckResult {
  const expected = conjugateWord(word, targetForm);
  const normInput = normalizeJapaneseInput(katakanaToHiragana(userAnswer));
  const normKanji = normalizeJapaneseInput(expected.conjugatedKanji);
  const normKana = normalizeJapaneseInput(expected.conjugatedKana);
  const normRomajiInput = normalizeRomajiInput(userAnswer);
  const normRomajiExpected = normalizeRomajiInput(expected.conjugatedRomaji);

  const steps: string[] = [];
  const verbGroup = resolveVerbGroup(word);
  const displayBase = word.kanji ? `${word.kanji} (${word.hiragana})` : word.hiragana;

  if (verbGroup === 'group1') steps.push(`1. Xác định loại từ: ${displayBase} là Động từ nhóm 1 (五段動詞).`);
  else if (verbGroup === 'group2') steps.push(`1. Xác định loại từ: ${displayBase} là Động từ nhóm 2 (一段動詞).`);
  else if (verbGroup === 'group3') steps.push(`1. Xác định loại từ: ${displayBase} là Động từ nhóm 3 (Bất quy tắc).`);
  else if (word.wordTypeCode === 'adj_i') steps.push(`1. Xác định loại từ: ${displayBase} là Tính từ đuôi い.`);
  else if (word.wordTypeCode === 'adj_na') steps.push(`1. Xác định loại từ: ${displayBase} là Tính từ đuôi な.`);
  else if (word.wordTypeCode.startsWith('noun_')) steps.push(`1. Xác định loại từ: ${displayBase} là Danh từ.`);
  steps.push(`2. Quy tắc chia ${expected.formNameVi}: ${expected.ruleExplanationVi}`);
  steps.push(`3. Kết quả đúng: ${expected.conjugatedKanji} (${expected.conjugatedKana}).`);

  // Exact matches (Kanji, Kana, or Romaji)
  if (normInput === normKanji) {
    return {
      isCorrect: true,
      expectedKanji: expected.conjugatedKanji,
      expectedKana: expected.conjugatedKana,
      expectedRomaji: expected.conjugatedRomaji,
      userInputNormalized: normInput,
      matchedBy: 'kanji',
      explanationVi: `Chính xác! ${displayBase} → ${expected.conjugatedKanji} (${expected.conjugatedKana}). ${expected.ruleExplanationVi}`,
      ruleStepsVi: steps,
    };
  }
  if (normInput === normKana) {
    return {
      isCorrect: true,
      expectedKanji: expected.conjugatedKanji,
      expectedKana: expected.conjugatedKana,
      expectedRomaji: expected.conjugatedRomaji,
      userInputNormalized: normInput,
      matchedBy: 'kana',
      explanationVi: `Chính xác (Hiragana)! ${displayBase} → ${expected.conjugatedKanji} (${expected.conjugatedKana}). ${expected.ruleExplanationVi}`,
      ruleStepsVi: steps,
    };
  }
  if (normRomajiInput.length > 0 && normRomajiInput === normRomajiExpected) {
    return {
      isCorrect: true,
      expectedKanji: expected.conjugatedKanji,
      expectedKana: expected.conjugatedKana,
      expectedRomaji: expected.conjugatedRomaji,
      userInputNormalized: normRomajiInput,
      matchedBy: 'romaji',
      explanationVi: `Đúng cách đọc Romaji (${expected.conjugatedRomaji}), bạn nên luyện gõ bằng tiếng Nhật: ${expected.conjugatedKanji} (${expected.conjugatedKana}).`,
      ruleStepsVi: steps,
    };
  }

  // Also accept spoken colloquial variants for noun_dewa_nai (じゃない)
  if (
    (targetForm === 'noun_dewa_nai' || (word.wordTypeCode === 'adj_na' && targetForm === 'nai')) &&
    (normInput === normalizeJapaneseInput(expected.conjugatedKanji.replace('ではない', 'じゃない')) ||
      normInput === normalizeJapaneseInput(expected.conjugatedKana.replace('ではない', 'じゃない')))
  ) {
    return {
      isCorrect: true,
      expectedKanji: expected.conjugatedKanji,
      expectedKana: expected.conjugatedKana,
      expectedRomaji: expected.conjugatedRomaji,
      userInputNormalized: normInput,
      matchedBy: 'kana',
      explanationVi: `Chính xác (dạng văn nói じゃない tương đương với ${expected.conjugatedKanji}).`,
      ruleStepsVi: steps,
    };
  }

  // --- LINGUISTIC ERROR DIAGNOSIS ---
  // 1. Check if user confused Verb Group 1 vs Group 2
  if (verbGroup === 'group1' && word.hiragana.endsWith('る')) {
    try {
      const wrongAsGroup2 = conjugateIchidan(word.kanji || word.hiragana, word.hiragana, targetForm);
      if (
        normInput === normalizeJapaneseInput(wrongAsGroup2.conjugatedKanji) ||
        normInput === normalizeJapaneseInput(wrongAsGroup2.conjugatedKana)
      ) {
        return {
          isCorrect: false,
          expectedKanji: expected.conjugatedKanji,
          expectedKana: expected.conjugatedKana,
          expectedRomaji: expected.conjugatedRomaji,
          userInputNormalized: normInput,
          matchedBy: 'none',
          errorCategory: 'wrong_verb_group',
          explanationVi: `Bạn đang chia nhầm theo Động từ nhóm 2! "${displayBase}" tuy kết thúc bằng る nhưng là Động từ nhóm 1 (五段動詞) đặc biệt, nên phải chia thành ${expected.conjugatedKanji} (${expected.conjugatedKana}), không phải ${userAnswer}.`,
          ruleStepsVi: steps,
        };
      }
    } catch {
      // ignore
    }
  }

  if (verbGroup === 'group2') {
    try {
      const wrongAsGroup1 = conjugateGodan(word.kanji || word.hiragana, word.hiragana, targetForm);
      if (
        normInput === normalizeJapaneseInput(wrongAsGroup1.conjugatedKanji) ||
        normInput === normalizeJapaneseInput(wrongAsGroup1.conjugatedKana)
      ) {
        return {
          isCorrect: false,
          expectedKanji: expected.conjugatedKanji,
          expectedKana: expected.conjugatedKana,
          expectedRomaji: expected.conjugatedRomaji,
          userInputNormalized: normInput,
          matchedBy: 'none',
          errorCategory: 'wrong_verb_group',
          explanationVi: `Bạn đang chia nhầm theo Động từ nhóm 1! "${displayBase}" là Động từ nhóm 2 (一段動詞), chỉ cần bỏ る rồi ghép đuôi → ${expected.conjugatedKanji} (${expected.conjugatedKana}).`,
          ruleStepsVi: steps,
        };
      }
    } catch {
      // ignore
    }
  }

  // 2. Check specific famous irregular mistakes (行く → 行いた/行いて, ある → あらない, 来る → きない, いい → いかった)
  if (verbGroup === 'group1' && isIkuVerb(word.kanji || word.hiragana, word.hiragana) && (targetForm === 'ta' || targetForm === 'te')) {
    const naiveSuffix = targetForm === 'ta' ? 'いた' : 'いて';
    if (normInput.endsWith(naiveSuffix)) {
      return {
        isCorrect: false,
        expectedKanji: expected.conjugatedKanji,
        expectedKana: expected.conjugatedKana,
        expectedRomaji: expected.conjugatedRomaji,
        userInputNormalized: normInput,
        matchedBy: 'none',
        errorCategory: 'wrong_irregular',
        explanationVi: `Chú ý ngoại lệ của 行く (いく)! Dù kết thúc bằng く nhưng 行く KHÔNG chia thành ${userAnswer} mà là ${expected.conjugatedKanji} (${expected.conjugatedKana}).`,
        ruleStepsVi: steps,
      };
    }
  }

  if (verbGroup === 'group3' && word.hiragana.endsWith('くる') && targetForm === 'nai' && normInput.includes('きない')) {
    return {
      isCorrect: false,
      expectedKanji: expected.conjugatedKanji,
      expectedKana: expected.conjugatedKana,
      expectedRomaji: expected.conjugatedRomaji,
      userInputNormalized: normInput,
      matchedBy: 'none',
      errorCategory: 'wrong_irregular',
      explanationVi: `Sai cách đọc động từ bất quy tắc 来る! Ở thể ない phải đọc là こない (来ない), không đọc là きない.`,
      ruleStepsVi: steps,
    };
  }

  if (word.wordTypeCode === 'adj_i' && isIiAdjective(word.kanji || word.hiragana, word.hiragana) && normInput.startsWith('い')) {
    return {
      isCorrect: false,
      expectedKanji: expected.conjugatedKanji,
      expectedKana: expected.conjugatedKana,
      expectedRomaji: expected.conjugatedRomaji,
      userInputNormalized: normInput,
      matchedBy: 'none',
      errorCategory: 'wrong_adj_rule',
      explanationVi: `Chú ý ngoại lệ tính từ いい! Khi chia thể, いい luôn đổi gốc về よい (よ) → đáp án đúng là ${expected.conjugatedKanji} (${expected.conjugatedKana}).`,
      ruleStepsVi: steps,
    };
  }

  // 3. Check if user forgot の for Noun + の
  if (targetForm === 'noun_no' && (normInput === normalizeJapaneseInput(word.kanji || word.hiragana) || normInput === normalizeJapaneseInput(word.hiragana))) {
    return {
      isCorrect: false,
      expectedKanji: expected.conjugatedKanji,
      expectedKana: expected.conjugatedKana,
      expectedRomaji: expected.conjugatedRomaji,
      userInputNormalized: normInput,
      matchedBy: 'none',
      errorCategory: 'missing_particle',
      explanationVi: `Thiếu trợ từ の! Với Danh từ "${displayBase}", cần thêm の ở giữa → ${expected.conjugatedKanji} (${expected.conjugatedKana}).`,
      ruleStepsVi: steps,
    };
  }

  // 4. Check if user entered a DIFFERENT valid conjugation form (e.g. te-form instead of ta-form)
  const checkOtherForms: ConjugationFormCode[] = ['dictionary', 'masu', 'te', 'ta', 'nai', 'potential', 'volitional', 'masu_stem'];
  for (const otherForm of checkOtherForms) {
    if (otherForm === targetForm) continue;
    try {
      const other = conjugateWord(word, otherForm);
      if (
        normInput === normalizeJapaneseInput(other.conjugatedKanji) ||
        normInput === normalizeJapaneseInput(other.conjugatedKana)
      ) {
        return {
          isCorrect: false,
          expectedKanji: expected.conjugatedKanji,
          expectedKana: expected.conjugatedKana,
          expectedRomaji: expected.conjugatedRomaji,
          userInputNormalized: normInput,
          matchedBy: 'none',
          errorCategory: 'wrong_form',
          explanationVi: `Bạn vừa nhập ${other.formNameVi} (${other.conjugatedKanji}), trong khi mẫu này yêu cầu ${expected.formNameVi}: ${expected.conjugatedKanji} (${expected.conjugatedKana}).`,
          ruleStepsVi: steps,
        };
      }
    } catch {
      // ignore
    }
  }

  // 5. Check Godan onbin (sound-change) error for te/ta
  if (verbGroup === 'group1' && (targetForm === 'ta' || targetForm === 'te')) {
    const ending = word.hiragana.slice(-1);
    const row = GODAN_TABLE[ending];
    if (row) {
      return {
        isCorrect: false,
        expectedKanji: expected.conjugatedKanji,
        expectedKana: expected.conjugatedKana,
        expectedRomaji: expected.conjugatedRomaji,
        userInputNormalized: normInput,
        matchedBy: 'none',
        errorCategory: 'wrong_godan_onbin',
        explanationVi: `Chưa đúng quy tắc âm biến (音便) của Động từ nhóm 1 đuôi ${ending}! ${row.onbinNoteVi} → đáp án đúng là ${expected.conjugatedKanji} (${expected.conjugatedKana}).`,
        ruleStepsVi: steps,
      };
    }
  }

  return {
    isCorrect: false,
    expectedKanji: expected.conjugatedKanji,
    expectedKana: expected.conjugatedKana,
    expectedRomaji: expected.conjugatedRomaji,
    userInputNormalized: normInput,
    matchedBy: 'none',
    errorCategory: 'spelling_mismatch',
    explanationVi: `Chưa chính xác. "${displayBase}" chia sang ${expected.formNameVi} phải là ${expected.conjugatedKanji} (${expected.conjugatedKana}). ${expected.ruleExplanationVi}`,
    ruleStepsVi: steps,
  };
}
