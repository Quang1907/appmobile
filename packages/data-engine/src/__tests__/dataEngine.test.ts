import { describe, expect, it } from 'vitest';
import {
  parseJmDictXmlChunk,
  parseKanjidic2XmlChunk,
  parseKanjiVgSvg,
  parseTatoebaTsv,
  validateAllDatasets,
} from '../index.js';

describe('Data Engine Open-Source Parsers', () => {
  it('parses KanjiVG SVG strokes & coordinates accurately', () => {
    const svg = `<svg><g kvg:element="日"><path id="kvg:065e5-s1" kvg:type="㇑" d="M31.5,24.5c0.8,1.1,1.3,2.5,1.3,4.2v46.8"/><path id="kvg:065e5-s2" kvg:type="㇕a" d="M33.8,26.1h40.2v47.4"/></g><text transform="matrix(1 0 0 1 24.5 32.5)">1</text><text transform="matrix(1 0 0 1 36.0 22.0)">2</text></svg>`;
    const parsed = parseKanjiVgSvg(svg, '日', '065e5');
    expect(parsed.strokeCount).toBe(2);
    expect(parsed.strokes[0]!.strokeType).toBe('㇑');
    expect(parsed.strokes[0]!.startX).toBe(31.5);
    expect(parsed.strokes[0]!.labelX).toBe(24.5);
  });

  it('parses JMdict XML entries, classifies verb groups & deduplicates', () => {
    const xml = `<JMdict>
      <entry><ent_seq>1358280</ent_seq><k_ele><keb>食べる</keb></k_ele><r_ele><reb>たべる</reb></r_ele><sense><pos>Ichidan verb</pos><pos>transitive verb</pos><gloss>to eat</gloss></sense></entry>
      <entry><ent_seq>1358280</ent_seq><k_ele><keb>食べる</keb></k_ele><r_ele><reb>たべる</reb></r_ele><sense><pos>Ichidan verb</pos><gloss>to eat</gloss></sense></entry>
    </JMdict>`;
    const parsed = parseJmDictXmlChunk(xml);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]!.wordTypeCode).toBe('verb_group2');
    expect(parsed[0]!.verbGroupCode).toBe('group2');
    expect(parsed[0]!.transitivity).toBe('transitive');
  });

  it('parses KANJIDIC2 XML and Tatoeba TSV cleanly', () => {
    const kd = `<character><literal>食</literal><misc><grade>2</grade><stroke_count>9</stroke_count><freq>328</freq><jlpt>4</jlpt></misc><reading_meaning><rmgroup><reading r_type="ja_on">ショク</reading><reading r_type="ja_kun">た.べる</reading><meaning>eat</meaning></rmgroup></reading_meaning></character>`;
    const kEntries = parseKanjidic2XmlChunk(kd);
    expect(kEntries).toHaveLength(1);
    expect(kEntries[0]!.strokeCount).toBe(9);
    expect(kEntries[0]!.onReadings).toEqual(['ショク']);

    const tsv = `1001\tご飯を食べたあとで、勉強します。\t2001\tSau khi ăn cơm tôi sẽ học bài.\n1002\tご飯を食べたあとで、勉強します。\t2002\tDuplicate ignored`;
    const pairs = parseTatoebaTsv(tsv);
    expect(pairs).toHaveLength(1);
  });

  it('validates the entire normalized JLPT N5–N1 dataset with authentic KanjiVG strokes', async () => {
    const report = await validateAllDatasets();
    expect(report.errors).toEqual([]);
    expect(report.valid).toBe(true);
    expect(report.stats.kanjiWithRealStrokes).toBe(report.stats.kanji);
    expect(report.stats.grammar).toBeGreaterThanOrEqual(20);
    expect(report.stats.vocabulary).toBeGreaterThanOrEqual(80);
  });
});
