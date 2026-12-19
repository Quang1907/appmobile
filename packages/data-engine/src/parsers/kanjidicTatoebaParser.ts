import crypto from 'node:crypto';

export interface ParsedKanjidicEntry {
  character: string;
  unicodeHex: string;
  strokeCount: number;
  jlptOldLevel: number | null;
  grade: number | null;
  frequency: number | null;
  onReadings: string[];
  kunReadings: string[];
  englishMeanings: string[];
}

export function parseKanjidic2XmlChunk(xml: string): ParsedKanjidicEntry[] {
  const entries: ParsedKanjidicEntry[] = [];
  const charRegex = /<character>([\s\S]*?)<\/character>/g;
  let match: RegExpExecArray | null;

  while ((match = charRegex.exec(xml)) !== null) {
    const body = match[1]!;
    const literal = /<literal>([^<]+)<\/literal>/.exec(body)?.[1]?.trim();
    if (!literal) continue;

    const strokeCount = parseInt(/<stroke_count>(\d+)<\/stroke_count>/.exec(body)?.[1] ?? '0', 10);
    const jlptRaw = /<jlpt>(\d+)<\/jlpt>/.exec(body)?.[1];
    const gradeRaw = /<grade>(\d+)<\/grade>/.exec(body)?.[1];
    const freqRaw = /<freq>(\d+)<\/freq>/.exec(body)?.[1];

    const onReadings = Array.from(body.matchAll(/<reading r_type="ja_on">([^<]+)<\/reading>/g)).map((m) => m[1]!.trim());
    const kunReadings = Array.from(body.matchAll(/<reading r_type="ja_kun">([^<]+)<\/reading>/g)).map((m) => m[1]!.trim());
    const englishMeanings = Array.from(body.matchAll(/<meaning>([^<]+)<\/meaning>/g)).map((m) => m[1]!.trim());

    const unicodeHex = literal.codePointAt(0)!.toString(16).toLowerCase().padStart(5, '0');

    entries.push({
      character: literal,
      unicodeHex,
      strokeCount,
      jlptOldLevel: jlptRaw ? parseInt(jlptRaw, 10) : null,
      grade: gradeRaw ? parseInt(gradeRaw, 10) : null,
      frequency: freqRaw ? parseInt(freqRaw, 10) : null,
      onReadings,
      kunReadings,
      englishMeanings,
    });
  }

  return entries;
}

export interface ParsedTatoebaPair {
  tatoebaId: string;
  textJa: string;
  translation: string;
  canonicalHash: string;
}

export function parseTatoebaTsv(tsv: string): ParsedTatoebaPair[] {
  const seen = new Set<string>();
  const pairs: ParsedTatoebaPair[] = [];

  for (const line of tsv.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const cols = trimmed.split('\t');
    if (cols.length < 4) continue;
    const [jaId, jaText, , trText] = cols;
    if (!jaId || !jaText || !trText) continue;

    const normalizedJa = jaText.trim();
    const canonicalHash = crypto.createHash('sha256').update(normalizedJa).digest('hex');
    if (seen.has(canonicalHash)) continue;
    seen.add(canonicalHash);

    pairs.push({
      tatoebaId: jaId.trim(),
      textJa: normalizedJa,
      translation: trText.trim(),
      canonicalHash,
    });
  }

  return pairs;
}
