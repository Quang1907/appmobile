const HIRAGANA_TO_ROMAJI: Record<string, string> = {
  きゃ: 'kya', きゅ: 'kyu', きょ: 'kyo',
  しゃ: 'sha', しゅ: 'shu', しょ: 'sho',
  ちゃ: 'cha', ちゅ: 'chu', ちょ: 'cho',
  にゃ: 'nya', にゅ: 'nyu', にょ: 'nyo',
  ひゃ: 'hya', ひゅ: 'hyu', ひょ: 'hyo',
  みゃ: 'mya', みゅ: 'myu', みょ: 'myo',
  りゃ: 'rya', りゅ: 'ryu', りょ: 'ryo',
  ぎゃ: 'gya', ぎゅ: 'gyu', ぎょ: 'gyo',
  じゃ: 'ja', じゅ: 'ju', じょ: 'jo',
  びゃ: 'bya', びゅ: 'byu', びょ: 'byo',
  ぴゃ: 'pya', ぴゅ: 'pyu', ぴょ: 'pyo',
  ふぁ: 'fa', ふぃ: 'fi', ふぇ: 'fe', ふぉ: 'fo',
  てぃ: 'ti', でぃ: 'di', ゔぁ: 'va', ゔぃ: 'vi', ゔぇ: 've', ゔぉ: 'vo',
  あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o',
  か: 'ka', き: 'ki', く: 'ku', け: 'ke', こ: 'ko',
  さ: 'sa', し: 'shi', す: 'su', せ: 'se', そ: 'so',
  た: 'ta', ち: 'chi', つ: 'tsu', て: 'te', と: 'to',
  な: 'na', に: 'ni', ぬ: 'nu', ね: 'ne', の: 'no',
  は: 'ha', ひ: 'hi', ふ: 'fu', へ: 'he', ほ: 'ho',
  ま: 'ma', み: 'mi', む: 'mu', め: 'me', も: 'mo',
  や: 'ya', ゆ: 'yu', よ: 'yo',
  ら: 'ra', り: 'ri', る: 'ru', れ: 're', ろ: 'ro',
  わ: 'wa', ゐ: 'wi', ゑ: 'we', を: 'wo', ん: 'n',
  が: 'ga', ぎ: 'gi', ぐ: 'gu', げ: 'ge', ご: 'go',
  ざ: 'za', じ: 'ji', ず: 'zu', ぜ: 'ze', ぞ: 'zo',
  だ: 'da', ぢ: 'ji', づ: 'zu', で: 'de', ど: 'do',
  ば: 'ba', び: 'bi', ぶ: 'bu', べ: 'be', ぼ: 'bo',
  ぱ: 'pa', ぴ: 'pi', ぷ: 'pu', ぺ: 'pe', ぽ: 'po',
  ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o',
  ゃ: 'ya', ゅ: 'yu', ょ: 'yo', ゔ: 'vu',
  '、': ', ', '。': '.', '？': '?', '！': '!', '・': ' ', '　': ' ',
};

export function katakanaToHiragana(input: string): string {
  let out = '';
  for (const ch of input) {
    const code = ch.charCodeAt(0);
    if (code >= 0x30a1 && code <= 0x30f6) {
      out += String.fromCharCode(code - 0x60);
    } else {
      out += ch;
    }
  }
  return out;
}

export function hiraganaToKatakana(input: string): string {
  let out = '';
  for (const ch of input) {
    const code = ch.charCodeAt(0);
    if (code >= 0x3041 && code <= 0x3096) {
      out += String.fromCharCode(code + 0x60);
    } else {
      out += ch;
    }
  }
  return out;
}

export function kanaToRomaji(input: string): string {
  const hira = katakanaToHiragana(input.trim());
  let result = '';
  let i = 0;

  while (i < hira.length) {
    const ch = hira[i];

    // Small tsu (geminate consonant)
    if (ch === 'っ' && i + 1 < hira.length) {
      const nextPair = hira.slice(i + 1, i + 3);
      const nextRomaji = HIRAGANA_TO_ROMAJI[nextPair] ?? HIRAGANA_TO_ROMAJI[hira[i + 1]] ?? '';
      if (nextRomaji.length > 0) {
        result += nextRomaji[0] === 'c' ? 't' : nextRomaji[0];
      }
      i += 1;
      continue;
    }

    // Long vowel mark
    if (ch === 'ー') {
      const lastVowel = result[result.length - 1];
      if (lastVowel && 'aeiou'.includes(lastVowel)) {
        result += lastVowel;
      }
      i += 1;
      continue;
    }

    // Check 2-char digraph first
    const digraph = hira.slice(i, i + 2);
    if (digraph.length === 2 && HIRAGANA_TO_ROMAJI[digraph]) {
      result += HIRAGANA_TO_ROMAJI[digraph];
      i += 2;
      continue;
    }

    const mapped = HIRAGANA_TO_ROMAJI[ch];
    if (mapped !== undefined) {
      // Handle 'n' before vowel or y
      if (ch === 'ん' && i + 1 < hira.length) {
        const nextRom = HIRAGANA_TO_ROMAJI[hira[i + 1]] ?? '';
        if (/^[aiueoy]/.test(nextRom)) {
          result += "n'";
          i += 1;
          continue;
        }
      }
      result += mapped;
    } else {
      result += ch;
    }
    i += 1;
  }

  return result.replace(/\s+/g, ' ').trim();
}

export function normalizeJapaneseInput(input: string): string {
  return input
    .trim()
    .normalize('NFKC')
    .replace(/[\s\u3000]+/g, '')
    .replace(/[。．.、,！!？?「」『』（）()~～]/g, '');
}

export function normalizeRomajiInput(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/['’\-]/g, '')
    .replace(/\s+/g, '');
}

export function containsKanji(text: string): boolean {
  return /[\u4e00-\u9faf\u3400-\u4dbf]/.test(text);
}

export function extractKanjiChars(text: string): string[] {
  const seen = new Set<string>();
  for (const ch of text) {
    if (/[\u4e00-\u9faf\u3400-\u4dbf]/.test(ch)) {
      seen.add(ch);
    }
  }
  return Array.from(seen);
}
