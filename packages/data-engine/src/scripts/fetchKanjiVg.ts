import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { KANJI_DATASET } from '../datasets/kanji.js';
import { parseKanjiVgSvg, type ParsedKanjiVgEntry } from '../parsers/kanjivgParser.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUTPUT_PATH = path.resolve(__dirname, '../../data/kanjivg-strokes.json');

async function fetchOneKanjiVg(char: string): Promise<ParsedKanjiVgEntry> {
  const hex = char.codePointAt(0)!.toString(16).toLowerCase().padStart(5, '0');
  const url = `https://raw.githubusercontent.com/KanjiVG/kanjivg/master/kanji/${hex}.svg`;
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`Failed to fetch KanjiVG for ${char} (${hex}): HTTP ${resp.status}`);
  }
  const svg = await resp.text();
  const parsed = parseKanjiVgSvg(svg, char, hex);
  if (parsed.strokes.length === 0) {
    throw new Error(`No strokes parsed for ${char} (${hex})`);
  }
  return parsed;
}

async function main() {
  console.log(`Fetching authentic KanjiVG SVGs for ${KANJI_DATASET.length} JLPT N5–N1 Kanji...`);
  const results: Record<string, ParsedKanjiVgEntry> = {};

  // Fetch in controlled batches of 8 to be respectful to GitHub
  const batchSize = 8;
  for (let i = 0; i < KANJI_DATASET.length; i += batchSize) {
    const batch = KANJI_DATASET.slice(i, i + batchSize);
    const fetched = await Promise.all(batch.map((k) => fetchOneKanjiVg(k.characterJa)));
    for (const item of fetched) {
      results[item.character] = item;
    }
    console.log(`  Fetched ${Math.min(i + batchSize, KANJI_DATASET.length)}/${KANJI_DATASET.length}`);
  }

  await fs.mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await fs.writeFile(
    OUTPUT_PATH,
    JSON.stringify(
      {
        source: 'KanjiVG (Ulrich Apel)',
        license: 'CC BY-SA 3.0',
        fetchedAt: new Date().toISOString(),
        totalKanji: Object.keys(results).length,
        entries: results,
      },
      null,
      2
    ),
    'utf-8'
  );
  console.log(`Saved authentic KanjiVG stroke data to ${OUTPUT_PATH}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
