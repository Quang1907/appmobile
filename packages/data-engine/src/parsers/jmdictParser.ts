import type { Transitivity, VerbGroupCode, WordTypeCode } from '@sakura/shared';

export interface ParsedJmDictEntry {
  entSeq: string;
  kanji: string | null;
  hiragana: string;
  wordTypeCode: WordTypeCode;
  verbGroupCode: VerbGroupCode | null;
  transitivity: Transitivity;
  englishGlosses: string[];
  canonicalKey: string;
}

/**
 * Maps official JMdict <pos> XML entities to Sakura Japanese's strict linguistic taxonomy.
 */
export function mapJmDictPos(posTags: string[]): {
  wordTypeCode: WordTypeCode;
  verbGroupCode: VerbGroupCode | null;
  transitivity: Transitivity;
} {
  const joined = posTags.join(' ').toLowerCase();
  let transitivity: Transitivity = 'none';
  if (joined.includes('vt') || joined.includes('transitive verb')) transitivity = 'transitive';
  if (joined.includes('vi') || joined.includes('intransitive verb')) {
    transitivity = transitivity === 'transitive' ? 'both' : 'intransitive';
  }

  if (joined.includes('vs-i') || joined.includes('vk') || joined.includes('kuru verb') || joined.includes('suru verb - included')) {
    return { wordTypeCode: 'verb_group3', verbGroupCode: 'group3', transitivity };
  }
  if (joined.includes('v1') || joined.includes('ichidan verb')) {
    return { wordTypeCode: 'verb_group2', verbGroupCode: 'group2', transitivity };
  }
  if (/\bv5[a-z]?\b/.test(joined) || joined.includes('godan verb')) {
    return { wordTypeCode: 'verb_group1', verbGroupCode: 'group1', transitivity };
  }
  if (joined.includes('adj-i') || joined.includes('keiyoushi')) {
    return { wordTypeCode: 'adj_i', verbGroupCode: null, transitivity: 'none' };
  }
  if (joined.includes('adj-na') || joined.includes('keiyodoshi')) {
    return { wordTypeCode: 'adj_na', verbGroupCode: null, transitivity: 'none' };
  }
  if (joined.includes('vs') || joined.includes('suru')) {
    return { wordTypeCode: 'noun_suru', verbGroupCode: null, transitivity };
  }
  if (joined.includes('adv') || joined.includes('adverb')) {
    return { wordTypeCode: 'adverb', verbGroupCode: null, transitivity: 'none' };
  }
  if (joined.includes('prt') || joined.includes('particle')) {
    return { wordTypeCode: 'particle', verbGroupCode: null, transitivity: 'none' };
  }
  if (joined.includes('conj') || joined.includes('conjunction')) {
    return { wordTypeCode: 'conjunction', verbGroupCode: null, transitivity: 'none' };
  }
  if (joined.includes('pn') || joined.includes('pronoun')) {
    return { wordTypeCode: 'pronoun', verbGroupCode: null, transitivity: 'none' };
  }
  if (joined.includes('aux-v')) {
    return { wordTypeCode: 'auxiliary_verb', verbGroupCode: null, transitivity: 'none' };
  }
  if (joined.includes('on-mim') || joined.includes('onomatopoeic')) {
    return { wordTypeCode: 'onomatopoeia', verbGroupCode: null, transitivity: 'none' };
  }
  if (joined.includes('n-t') || joined.includes('temporal')) {
    return { wordTypeCode: 'noun_time', verbGroupCode: null, transitivity: 'none' };
  }
  return { wordTypeCode: 'noun_common', verbGroupCode: null, transitivity: 'none' };
}

/**
 * Parses standard JMdict XML `<entry>...</entry>` chunks and deduplicates by canonicalKey.
 */
export function parseJmDictXmlChunk(xml: string): ParsedJmDictEntry[] {
  const results: ParsedJmDictEntry[] = [];
  const seen = new Set<string>();
  const entryRegex = /<entry>([\s\S]*?)<\/entry>/g;
  let match: RegExpExecArray | null;

  while ((match = entryRegex.exec(xml)) !== null) {
    const body = match[1]!;
    const seq = /<ent_seq>(\d+)<\/ent_seq>/.exec(body)?.[1];
    const keb = /<keb>([^<]+)<\/keb>/.exec(body)?.[1]?.trim() ?? null;
    const reb = /<reb>([^<]+)<\/reb>/.exec(body)?.[1]?.trim();
    if (!seq || !reb) continue;

    const posTags = Array.from(body.matchAll(/<pos>([^<]+)<\/pos>/g)).map((m) => m[1]!.trim());
    const glosses = Array.from(body.matchAll(/<gloss[^>]*>([^<]+)<\/gloss>/g)).map((m) => m[1]!.trim());
    if (glosses.length === 0) continue;

    const mapped = mapJmDictPos(posTags);
    const canonicalKey = `${keb ?? reb}:${reb}`;
    if (seen.has(canonicalKey)) continue;
    seen.add(canonicalKey);

    results.push({
      entSeq: seq,
      kanji: keb,
      hiragana: reb,
      ...mapped,
      englishGlosses: glosses,
      canonicalKey,
    });
  }

  return results;
}
