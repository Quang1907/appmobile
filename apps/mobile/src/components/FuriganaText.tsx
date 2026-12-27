import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

interface RubySegment {
  text: string;
  ruby?: string;
}

const KANJI_RE = /[\u4e00-\u9faf\u3400-\u4dbf々ヶ]/;

/**
 * Aligns Japanese text (Kanji + Kana) with its full Hiragana reading so each Kanji run
 * displays its Hiragana ruby directly above it.
 */
function buildRubySegments(textJa: string, readingKana: string): RubySegment[] {
  const ja = (textJa || '').trim();
  const kana = (readingKana || '').trim();
  if (!ja || !kana || !KANJI_RE.test(ja)) {
    return [{ text: ja }];
  }

  // Split ja into alternating runs of kanji and non-kanji
  const runs: Array<{ text: string; isKanji: boolean }> = [];
  for (const ch of ja) {
    const isK = KANJI_RE.test(ch);
    const last = runs[runs.length - 1];
    if (last && last.isKanji === isK) last.text += ch;
    else runs.push({ text: ch, isKanji: isK });
  }

  // Normalize katakana -> hiragana for anchor matching
  const toHira = (s: string) =>
    s.replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
  const cleanAnchor = (s: string) =>
    toHira(s).replace(/[\s\u3000]/g, '');

  const kanaNorm = toHira(kana);
  let kPos = 0;
  const out: RubySegment[] = [];

  for (let i = 0; i < runs.length; i++) {
    const run = runs[i]!;
    if (!run.isKanji) {
      const anchor = cleanAnchor(run.text);
      if (anchor.length > 0) {
        const found = kanaNorm.indexOf(anchor, kPos);
        if (found >= 0) {
          kPos = found + anchor.length;
        }
      }
      out.push({ text: run.text });
    } else {
      // Look ahead to the next non-kanji anchor to slice the exact ruby for this kanji run
      const nextRun = runs[i + 1];
      let ruby = '';
      if (nextRun && !nextRun.isKanji) {
        const nextAnchor = cleanAnchor(nextRun.text);
        if (nextAnchor.length > 0) {
          const nextIdx = kanaNorm.indexOf(nextAnchor, kPos + 1);
          if (nextIdx > kPos) {
            ruby = kana.slice(kPos, nextIdx).trim();
            kPos = nextIdx;
          }
        }
      } else {
        // Last run is kanji -> take remaining reading
        ruby = kana.slice(kPos).trim();
        kPos = kana.length;
      }
      out.push({ text: run.text, ruby: ruby || undefined });
    }
  }

  return out;
}

interface FuriganaTextProps {
  textJa: string;
  readingKana: string;
  showFurigana: boolean;
  fontSize?: number;
  rubySize?: number;
  textColor: string;
  rubyColor: string;
}

export function FuriganaText({
  textJa,
  readingKana,
  showFurigana,
  fontSize = 24,
  rubySize = 11.5,
  textColor,
  rubyColor,
}: FuriganaTextProps) {
  const segments = useMemo(
    () => (showFurigana ? buildRubySegments(textJa, readingKana) : [{ text: textJa }]),
    [textJa, readingKana, showFurigana]
  );

  if (!showFurigana) {
    return (
      <Text
        style={{
          fontSize,
          fontWeight: '900',
          color: textColor,
          lineHeight: Math.round(fontSize * 1.55),
        }}
      >
        {textJa}
      </Text>
    );
  }

  return (
    <View style={styles.wrap}>
      {segments.map((seg, idx) => (
        <View key={`${idx}-${seg.text}`} style={styles.unit}>
          <Text
            style={{
              fontSize: rubySize,
              fontWeight: '700',
              color: seg.ruby ? rubyColor : 'transparent',
              lineHeight: Math.round(rubySize * 1.25),
            }}
          >
            {seg.ruby || ' '}
          </Text>
          <Text
            style={{
              fontSize,
              fontWeight: '900',
              color: textColor,
              lineHeight: Math.round(fontSize * 1.3),
            }}
          >
            {seg.text}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    rowGap: 6,
  },
  unit: {
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
});
