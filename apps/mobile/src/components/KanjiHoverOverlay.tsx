import React, { useEffect, useRef, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { apiRequest } from '../lib/api';
import { useSakuraTheme } from '../theme/sakuraTheme';

export interface KanjiHoverInfo {
  id: number;
  characterJa: string;
  hanViet: string | null;
  meaningVi: string | null;
  meaningEn: string | null;
  strokeCount: number;
  jlptCode: string;
  primaryRadical: { characterJa: string; nameVi: string } | null;
  onReadings: string[];
  kunReadings: string[];
  mnemonicVi: string | null;
}

const KANJI_RE = /[\u4e00-\u9faf\u3400-\u4dbf]/;
const kanjiCache = new Map<string, KanjiHoverInfo | null>();
const inflightChars = new Set<string>();

async function lookupKanjiBatch(chars: string[]): Promise<void> {
  const missing = Array.from(new Set(chars)).filter(
    (c) => KANJI_RE.test(c) && !kanjiCache.has(c) && !inflightChars.has(c)
  );
  if (missing.length === 0) return;

  for (const c of missing) inflightChars.add(c);
  try {
    const res = await apiRequest<{ items: Record<string, KanjiHoverInfo> }>(
      `/kanji/lookup?chars=${encodeURIComponent(missing.join(''))}`
    );
    const items = res?.items ?? {};
    for (const c of missing) {
      kanjiCache.set(c, items[c] ?? null);
    }
  } catch {
    // Do not permanently cache network errors
  } finally {
    for (const c of missing) inflightChars.delete(c);
  }
}

function getKanjiAtPoint(x: number, y: number): { char: string; contextChars: string[] } | null {
  if (typeof document === 'undefined') return null;

  let node: Node | null = null;
  let offset = 0;

  const docAny = document as unknown as {
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
  };

  if (typeof docAny.caretRangeFromPoint === 'function') {
    const range = docAny.caretRangeFromPoint(x, y);
    if (!range) return null;
    node = range.startContainer;
    offset = range.startOffset;
  } else if (typeof docAny.caretPositionFromPoint === 'function') {
    const pos = docAny.caretPositionFromPoint(x, y);
    if (!pos) return null;
    node = pos.offsetNode;
    offset = pos.offset;
  } else {
    return null;
  }

  if (!node || node.nodeType !== Node.TEXT_NODE) return null;
  const text = node.textContent ?? '';
  if (!text) return null;

  // Check character at offset or offset - 1
  const candidates = [offset, offset - 1].filter((i) => i >= 0 && i < text.length);
  for (const idx of candidates) {
    const ch = text[idx];
    if (!KANJI_RE.test(ch)) continue;

    // Verify pointer is actually within the glyph's bounding box (not empty space)
    try {
      const charRange = document.createRange();
      charRange.setStart(node, idx);
      charRange.setEnd(node, idx + 1);
      const rect = charRange.getBoundingClientRect();
      const pad = 4;
      if (
        x >= rect.left - pad &&
        x <= rect.right + pad &&
        y >= rect.top - pad &&
        y <= rect.bottom + pad
      ) {
        const contextChars = Array.from(text).filter((c) => KANJI_RE.test(c)).slice(0, 60);
        return { char: ch, contextChars };
      }
    } catch {
      // ignore range errors
    }
  }

  return null;
}

/**
 * Global Web-only Kanji Hover Tooltip Overlay.
 * Hovering over ANY Kanji character on any web page displays its Hán Việt,
 * Vietnamese meaning, Onyomi/Kunyomi, JLPT level, stroke count, and radical.
 */
export function KanjiHoverOverlay() {
  const theme = useSakuraTheme();
  const [hovered, setHovered] = useState<{
    char: string;
    x: number;
    y: number;
    info: KanjiHoverInfo | null;
    loading: boolean;
  } | null>(null);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeCharRef = useRef<string | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }

    const handleMouseMove = (e: MouseEvent) => {
      if (timerRef.current) clearTimeout(timerRef.current);

      const x = e.clientX;
      const y = e.clientY;

      timerRef.current = setTimeout(async () => {
        const hit = getKanjiAtPoint(x, y);
        if (!hit) {
          if (activeCharRef.current !== null) {
            activeCharRef.current = null;
            setHovered(null);
          }
          return;
        }

        const { char, contextChars } = hit;
        activeCharRef.current = char;

        if (kanjiCache.has(char)) {
          const cached = kanjiCache.get(char) ?? null;
          if (!cached) {
            setHovered(null);
            return;
          }
          setHovered({ char, x, y, info: cached, loading: false });
          return;
        }

        setHovered({ char, x, y, info: null, loading: true });
        await lookupKanjiBatch([char, ...contextChars]);
        if (activeCharRef.current !== char) return;

        const loaded = kanjiCache.get(char) ?? null;
        if (!loaded) {
          setHovered(null);
        } else {
          setHovered({ char, x, y, info: loaded, loading: false });
        }
      }, 65);
    };

    const handleHide = () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      activeCharRef.current = null;
      setHovered(null);
    };

    document.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('scroll', handleHide, { passive: true, capture: true });
    window.addEventListener('blur', handleHide);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      document.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('scroll', handleHide, true);
      window.removeEventListener('blur', handleHide);
    };
  }, []);

  if (Platform.OS !== 'web' || !hovered) return null;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const cardW = 290;
  const cardH = 195;

  const left = Math.min(Math.max(12, hovered.x + 14), vw - cardW - 12);
  const top = hovered.y + 18 + cardH > vh ? Math.max(12, hovered.y - cardH - 12) : hovered.y + 18;

  const info = hovered.info;

  return (
    <View
      pointerEvents="none"
      style={{
        position: 'fixed' as unknown as 'absolute',
        left,
        top,
        width: cardW,
        zIndex: 99999,
        backgroundColor: theme.card,
        borderColor: theme.primary,
        borderWidth: 1.5,
        borderRadius: 16,
        padding: 12,
        shadowColor: '#000',
        shadowOpacity: 0.16,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 6 },
      }}
    >
      {hovered.loading && !info ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={{ fontSize: 32, fontWeight: '900', color: theme.primary }}>{hovered.char}</Text>
          <Text style={{ fontSize: 12.5, color: theme.textMuted, fontWeight: '600' }}>
            Đang tra cứu chữ Hán...
          </Text>
        </View>
      ) : info ? (
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View
              style={{
                width: 48,
                height: 48,
                borderRadius: 12,
                backgroundColor: theme.primarySoft,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: 1,
                borderColor: theme.border,
              }}
            >
              <Text style={{ fontSize: 28, fontWeight: '900', color: theme.primary }}>
                {info.characterJa}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <Text style={{ fontSize: 16, fontWeight: '900', color: theme.primary }}>
                  {info.hanViet ? info.hanViet.toUpperCase() : info.characterJa}
                </Text>
                <View
                  style={{
                    backgroundColor: theme.secondarySoft,
                    paddingHorizontal: 6,
                    paddingVertical: 1,
                    borderRadius: 6,
                  }}
                >
                  <Text style={{ fontSize: 10.5, fontWeight: '900', color: theme.secondary }}>
                    {info.jlptCode}
                  </Text>
                </View>
                {info.strokeCount > 0 && (
                  <Text style={{ fontSize: 11, fontWeight: '700', color: theme.textMuted }}>
                    {info.strokeCount} nét
                  </Text>
                )}
              </View>
              {info.meaningVi && (
                <Text
                  numberOfLines={2}
                  style={{ fontSize: 13, fontWeight: '800', color: theme.text, marginTop: 2 }}
                >
                  {info.meaningVi}
                </Text>
              )}
            </View>
          </View>

          {(info.onReadings.length > 0 || info.kunReadings.length > 0) && (
            <View
              style={{
                backgroundColor: theme.bgSoft,
                borderRadius: 10,
                paddingHorizontal: 8,
                paddingVertical: 6,
                gap: 2,
              }}
            >
              {info.onReadings.length > 0 && (
                <Text numberOfLines={1} style={{ fontSize: 11.5, color: theme.textSecondary }}>
                  <Text style={{ fontWeight: '900', color: theme.primary }}>Âm On: </Text>
                  {info.onReadings.slice(0, 4).join('・')}
                </Text>
              )}
              {info.kunReadings.length > 0 && (
                <Text numberOfLines={1} style={{ fontSize: 11.5, color: theme.textSecondary }}>
                  <Text style={{ fontWeight: '900', color: theme.secondary }}>Âm Kun: </Text>
                  {info.kunReadings.slice(0, 4).join('・')}
                </Text>
              )}
            </View>
          )}

          {info.primaryRadical && (
            <Text style={{ fontSize: 11.5, color: theme.textMuted }}>
              <Text style={{ fontWeight: '800', color: theme.textSecondary }}>Bộ thủ: </Text>
              {info.primaryRadical.characterJa} ({info.primaryRadical.nameVi})
            </Text>
          )}

          {info.mnemonicVi && (
            <Text numberOfLines={2} style={{ fontSize: 11, color: theme.textMuted, lineHeight: 15 }}>
              💡 {info.mnemonicVi}
            </Text>
          )}
        </View>
      ) : null}
    </View>
  );
}
