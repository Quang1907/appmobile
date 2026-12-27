import React, { useMemo } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

interface RubyUnit {
  text: string;
  ruby?: string;
  kind: 'kanji' | 'normal' | 'particle' | 'grammar';
}

// Kanji + full/half-width digits + Latin abbreviations (e.g. ３階 -> さんがい, CD -> シーディー)
const RUBY_TARGET_RE = /[\u4e00-\u9faf\u3400-\u4dbf々ヶ0-9０-９A-Za-zＡ-Ｚａ-ｚ]/;

const toHira = (s: string) =>
  s
    .replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replace(/:/g, '：')
    .replace(/[。、.,!?！？「」『』（）()・\s\u3000]/g, '');

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const PARTICLE_TOKENS = [
  'ではありません',
  'じゃありません',
  'から',
  'まで',
  'より',
  'ほど',
  'だけ',
  'しか',
  'でも',
  'のに',
  'ので',
  'けど',
  'は',
  'が',
  'を',
  'に',
  'で',
  'へ',
  'と',
  'も',
  'の',
  'や',
];

function extractGrammarCores(pattern?: string | null): string[] {
  if (!pattern) return [];
  return pattern
    .split(/[／/・,、]/)
    .map((p) => p.replace(/^[〜～~\sNVAいながをにでへとも]+|[〜～~\s]+$/g, '').trim())
    .filter((p) => p.length >= 2)
    .sort((a, b) => b.length - a.length);
}

function splitNonKanjiUnits(
  text: string,
  highlightParticles: boolean,
  grammarCores: string[]
): RubyUnit[] {
  const out: RubyUnit[] = [];
  let i = 0;

  while (i < text.length) {
    let matched = false;

    for (const core of grammarCores) {
      if (text.startsWith(core, i)) {
        out.push({ text: core, kind: 'grammar' });
        i += core.length;
        matched = true;
        break;
      }
    }
    if (matched) continue;

    if (text.startsWith('でしょう', i) || text.startsWith('でした', i) || text.startsWith('です', i)) {
      const len = text.startsWith('でしょう', i) ? 4 : text.startsWith('でした', i) ? 3 : 2;
      out.push({ text: text.slice(i, i + len), kind: 'normal' });
      i += len;
      continue;
    }

    if (highlightParticles) {
      for (const pt of PARTICLE_TOKENS) {
        if (text.startsWith(pt, i)) {
          out.push({ text: pt, kind: 'particle' });
          i += pt.length;
          matched = true;
          break;
        }
      }
      if (matched) continue;
    }

    const last = out[out.length - 1];
    if (last && last.kind === 'normal' && Platform.OS === 'web') {
      last.text += text[i]!;
    } else {
      out.push({ text: text[i]!, kind: 'normal' });
    }
    i++;
  }

  return out;
}

/**
 * Aligns a single line of Japanese text with its Hiragana reading using
 * global backtracking RegExp across all non-kanji anchors.
 */
function buildLineUnits(
  lineJa: string,
  lineKana: string,
  showFurigana: boolean,
  highlightParticles: boolean,
  grammarCores: string[]
): RubyUnit[] {
  const ja = lineJa.trim();
  const kana = lineKana.trim();
  if (!ja) return [];

  if (!showFurigana || !kana || !RUBY_TARGET_RE.test(ja)) {
    return splitNonKanjiUnits(ja, highlightParticles, grammarCores);
  }

  const runs: Array<{ text: string; isTarget: boolean }> = [];
  for (const ch of ja) {
    const isT = RUBY_TARGET_RE.test(ch);
    const last = runs[runs.length - 1];
    if (last && last.isTarget === isT) last.text += ch;
    else runs.push({ text: ch, isTarget: isT });
  }

  const kanaClean = toHira(kana);
  const targetRunCount = runs.filter((r) => r.isTarget).length;

  // Strategy 1: Global backtracking RegExp (exact alignment for the whole line)
  if (targetRunCount > 0 && targetRunCount <= 45) {
    try {
      const patternParts = runs.map((r) =>
        r.isTarget ? `(.{1,${Math.max(5, r.text.length * 6)}}?)` : escapeRegex(toHira(r.text))
      );
      const regex = new RegExp(`^${patternParts.join('')}$`);
      const match = regex.exec(kanaClean);
      if (match) {
        const out: RubyUnit[] = [];
        let groupIdx = 1;
        for (const run of runs) {
          if (run.isTarget) {
            out.push({
              text: run.text,
              ruby: match[groupIdx++] || undefined,
              kind: 'kanji',
            });
          } else {
            out.push(...splitNonKanjiUnits(run.text, highlightParticles, grammarCores));
          }
        }
        return out;
      }
    } catch {
      // Fallback below
    }
  }

  // Strategy 2: Greedy anchor alignment with strict length guard
  let kPos = 0;
  const out: RubyUnit[] = [];

  for (let i = 0; i < runs.length; i++) {
    const run = runs[i]!;
    if (!run.isTarget) {
      const anchor = toHira(run.text);
      if (anchor.length > 0) {
        const found = kanaClean.indexOf(anchor, kPos);
        if (found >= 0 && found - kPos <= 24) {
          kPos = found + anchor.length;
        }
      }
      out.push(...splitNonKanjiUnits(run.text, highlightParticles, grammarCores));
    } else {
      const nextRun = runs[i + 1];
      let ruby = '';
      if (nextRun && !nextRun.isTarget) {
        const nextAnchor = toHira(nextRun.text);
        if (nextAnchor.length > 0) {
          const nextIdx = kanaClean.indexOf(nextAnchor, kPos + 1);
          if (nextIdx > kPos && nextIdx - kPos <= run.text.length * 6 + 2) {
            ruby = kanaClean.slice(kPos, nextIdx);
            kPos = nextIdx;
          }
        }
      } else {
        const rem = kanaClean.slice(kPos);
        if (rem.length <= run.text.length * 6 + 2) {
          ruby = rem;
          kPos = kanaClean.length;
        }
      }

      out.push({
        text: run.text,
        ruby: ruby || undefined,
        kind: 'kanji',
      });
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
  particleColor?: string;
  grammarColor?: string;
  highlightParticles?: boolean;
  highlightPattern?: string | null;
}

export function FuriganaText({
  textJa,
  readingKana,
  showFurigana,
  fontSize = 24,
  rubySize = 11.5,
  textColor,
  rubyColor,
  particleColor = '#7C3AED',
  grammarColor = '#DB2777',
  highlightParticles = true,
  highlightPattern,
}: FuriganaTextProps) {
  const grammarCores = useMemo(() => extractGrammarCores(highlightPattern), [highlightPattern]);

  const lines = useMemo(() => {
    const jaLines = (textJa || '').split(/\r?\n/);
    const kanaLines = (readingKana || '').split(/\r?\n/);
    const sameLineCount = jaLines.length === kanaLines.length;

    return jaLines.map((lineJa, idx) => {
      const lineKana = sameLineCount
        ? (kanaLines[idx] ?? '')
        : jaLines.length === 1
          ? (readingKana || '')
          : '';
      return buildLineUnits(lineJa, lineKana, showFurigana, highlightParticles, grammarCores);
    });
  }, [textJa, readingKana, showFurigana, highlightParticles, grammarCores]);

  // Native HTML <ruby><rt> on Web: pixel-perfect browser typography, zero flex-wrap glitches!
  if (Platform.OS === 'web') {
    return React.createElement(
      'div',
      {
        style: {
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          fontSize: `${fontSize}px`,
          fontWeight: 800,
          color: textColor,
          lineHeight: showFurigana ? 2.25 : 1.65,
          wordBreak: 'break-word',
        },
      },
      lines.map((units, lineIdx) =>
        React.createElement(
          'div',
          { key: lineIdx, style: { margin: 0 } },
          units.map((u, idx) => {
            if (u.kind === 'kanji' && showFurigana && u.ruby) {
              return React.createElement(
                'ruby',
                {
                  key: `${lineIdx}-${idx}`,
                  style: { rubyPosition: 'over', rubyAlign: 'center' },
                },
                u.text,
                React.createElement(
                  'rt',
                  {
                    style: {
                      fontSize: `${rubySize}px`,
                      fontWeight: 700,
                      color: rubyColor,
                      userSelect: 'none',
                    },
                  },
                  u.ruby
                )
              );
            }
            if (u.kind === 'grammar') {
              return React.createElement(
                'span',
                {
                  key: `${lineIdx}-${idx}`,
                  style: {
                    color: grammarColor,
                    backgroundColor: 'rgba(219, 39, 119, 0.12)',
                    textDecoration: 'underline',
                    borderRadius: '4px',
                    padding: '0 2px',
                  },
                },
                u.text
              );
            }
            if (u.kind === 'particle') {
              return React.createElement(
                'span',
                {
                  key: `${lineIdx}-${idx}`,
                  style: {
                    color: particleColor,
                    backgroundColor: 'rgba(124, 58, 237, 0.09)',
                    borderRadius: '4px',
                    padding: '0 2px',
                  },
                },
                u.text
              );
            }
            return React.createElement('span', { key: `${lineIdx}-${idx}` }, u.text);
          })
        )
      )
    );
  }

  // React Native fallback for iOS / Android
  return (
    <View style={{ gap: 10 }}>
      {lines.map((units, lineIdx) => (
        <View key={lineIdx} style={styles.wrap}>
          {units.map((u, idx) => {
            const isGrammar = u.kind === 'grammar';
            const isParticle = u.kind === 'particle';
            return (
              <View key={`${lineIdx}-${idx}-${u.text}`} style={styles.unit}>
                {showFurigana && (
                  <Text
                    style={{
                      fontSize: rubySize,
                      fontWeight: '700',
                      color: u.ruby ? rubyColor : 'transparent',
                      lineHeight: Math.round(rubySize * 1.25),
                      textAlign: 'center',
                    }}
                  >
                    {u.ruby || ' '}
                  </Text>
                )}
                <Text
                  style={{
                    fontSize,
                    fontWeight: '900',
                    color: isGrammar ? grammarColor : isParticle ? particleColor : textColor,
                    backgroundColor: isGrammar
                      ? 'rgba(219, 39, 119, 0.12)'
                      : isParticle
                        ? 'rgba(124, 58, 237, 0.09)'
                        : 'transparent',
                    textDecorationLine: isGrammar ? 'underline' : 'none',
                    lineHeight: Math.round(fontSize * 1.3),
                    borderRadius: isGrammar || isParticle ? 4 : 0,
                  }}
                >
                  {u.text}
                </Text>
              </View>
            );
          })}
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
