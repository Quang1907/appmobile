import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Line, Polyline } from 'react-native-svg';
import { apiRequest } from '../../../lib/api';
import { useSakuraTheme } from '../../../theme/sakuraTheme';

interface Point {
  x: number;
  y: number;
}

interface HandwritingCandidate {
  id: number;
  characterJa: string;
  hanViet: string;
  meaningVi: string;
  strokeCount: number;
  jlptCode: string;
  score: number;
}

const PAD_SIZE = 228;

export function KanjiHandwritingPad({
  onSelectCharacter,
  onClose,
}: {
  onSelectCharacter: (char: string) => void;
  onClose?: () => void;
}) {
  const theme = useSakuraTheme();
  const [strokes, setStrokes] = useState<Point[][]>([]);
  const [activeStroke, setActiveStroke] = useState<Point[]>([]);
  const activeRef = useRef<Point[]>([]);
  const [candidates, setCandidates] = useState<HandwritingCandidate[]>([]);
  const [recognizing, setRecognizing] = useState(false);

  // Query backend KanjiVG handwriting recognizer whenever completed strokes change
  useEffect(() => {
    if (strokes.length === 0) {
      setCandidates([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setRecognizing(true);
      try {
        const res = await apiRequest<{ strokeCount: number; candidates: HandwritingCandidate[] }>(
          '/search/handwriting',
          {
            method: 'POST',
            body: { strokes, limit: 14 },
          }
        );
        if (!cancelled) setCandidates(res.candidates ?? []);
      } catch {
        if (!cancelled) setCandidates([]);
      } finally {
        if (!cancelled) setRecognizing(false);
      }
    }, 120);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [strokes]);

  const clampPoint = (x: number, y: number): Point => ({
    x: Math.max(0, Math.min(PAD_SIZE, x)),
    y: Math.max(0, Math.min(PAD_SIZE, y)),
  });

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (evt) => {
          const { locationX, locationY } = evt.nativeEvent;
          const pt = clampPoint(locationX, locationY);
          activeRef.current = [pt];
          setActiveStroke([pt]);
        },
        onPanResponderMove: (evt) => {
          const { locationX, locationY } = evt.nativeEvent;
          const pt = clampPoint(locationX, locationY);
          const prev = activeRef.current[activeRef.current.length - 1];
          if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) >= 3) {
            activeRef.current = [...activeRef.current, pt];
            setActiveStroke(activeRef.current);
          }
        },
        onPanResponderRelease: () => {
          if (activeRef.current.length > 0) {
            const finished = activeRef.current;
            setStrokes((prev) => [...prev, finished]);
          }
          activeRef.current = [];
          setActiveStroke([]);
        },
        onPanResponderTerminate: () => {
          if (activeRef.current.length > 0) {
            const finished = activeRef.current;
            setStrokes((prev) => [...prev, finished]);
          }
          activeRef.current = [];
          setActiveStroke([]);
        },
      }),
    []
  );

  const handleUndo = () => {
    setStrokes((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    setStrokes([]);
    setActiveStroke([]);
    activeRef.current = [];
    setCandidates([]);
  };

  const handlePick = (char: string) => {
    onSelectCharacter(char);
    handleClear();
  };

  const toPointsAttr = (pts: Point[]) => pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  return (
    <View style={[styles.wrap, { backgroundColor: theme.card, borderColor: theme.primary + '66' }]}>
      <View style={styles.headerRow}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Ionicons name="brush" size={16} color={theme.primary} />
          <Text style={{ fontSize: 13.5, fontWeight: '900', color: theme.text }}>
            ✍️ Vẽ chữ Kanji để tìm kiếm ({strokes.length} nét)
          </Text>
        </View>
        {onClose && (
          <Pressable onPress={onClose} hitSlop={8}>
            <Ionicons name="close-circle" size={20} color={theme.textMuted} />
          </Pressable>
        )}
      </View>

      {/* Live Recognized Kanji Candidates Strip */}
      <View style={[styles.candBar, { backgroundColor: theme.bgSoft, borderColor: theme.border }]}>
        {recognizing ? (
          <View style={styles.candCenter}>
            <ActivityIndicator size="small" color={theme.primary} />
            <Text style={{ fontSize: 12, color: theme.textMuted, marginLeft: 8 }}>Đang nhận diện nét chữ...</Text>
          </View>
        ) : candidates.length === 0 ? (
          <View style={styles.candCenter}>
            <Text style={{ fontSize: 12, color: theme.textMuted }}>
              {strokes.length === 0
                ? 'Hãy vẽ từng nét chữ Kanji vào ô bên dưới — chữ gợi ý sẽ hiện ngay tại đây!'
                : 'Chưa khớp chữ nào, thử vẽ thêm nét hoặc xóa vẽ lại.'}
            </Text>
          </View>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {candidates.map((c) => (
              <Pressable
                key={c.id}
                onPress={() => handlePick(c.characterJa)}
                style={[styles.candChip, { backgroundColor: theme.card, borderColor: theme.primary + '55' }]}
              >
                <Text style={{ fontSize: 24, fontWeight: '900', color: theme.text }}>{c.characterJa}</Text>
                <Text style={{ fontSize: 9.5, fontWeight: '800', color: theme.primary }} numberOfLines={1}>
                  {c.hanViet}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        )}
      </View>

      {/* Drawing Canvas + Controls */}
      <View style={styles.canvasRow}>
        <View
          {...panResponder.panHandlers}
          style={[
            styles.padBox,
            {
              width: PAD_SIZE,
              height: PAD_SIZE,
              backgroundColor: theme.inputBg,
              borderColor: theme.primary,
            },
            Platform.OS === 'web' ? ({ touchAction: 'none', userSelect: 'none', cursor: 'crosshair' } as any) : null,
          ]}
        >
          <Svg width={PAD_SIZE} height={PAD_SIZE} viewBox={`0 0 ${PAD_SIZE} ${PAD_SIZE}`}>
            {/* Genkouyoushi center dashed guidelines */}
            <Line
              x1={PAD_SIZE / 2}
              y1={0}
              x2={PAD_SIZE / 2}
              y2={PAD_SIZE}
              stroke={theme.borderStrong}
              strokeWidth={1}
              strokeDasharray="5,5"
            />
            <Line
              x1={0}
              y1={PAD_SIZE / 2}
              x2={PAD_SIZE}
              y2={PAD_SIZE / 2}
              stroke={theme.borderStrong}
              strokeWidth={1}
              strokeDasharray="5,5"
            />
            {strokes.map((st, idx) => (
              <Polyline
                key={`st-${idx}`}
                points={toPointsAttr(st)}
                fill="none"
                stroke={theme.text}
                strokeWidth={5.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
            {activeStroke.length > 0 && (
              <Polyline
                points={toPointsAttr(activeStroke)}
                fill="none"
                stroke={theme.primary}
                strokeWidth={6}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
          </Svg>
        </View>

        <View style={styles.sideControls}>
          <Pressable
            onPress={handleUndo}
            disabled={strokes.length === 0}
            style={[
              styles.ctrlBtn,
              {
                backgroundColor: theme.bgSoft,
                borderColor: theme.border,
                opacity: strokes.length === 0 ? 0.45 : 1,
              },
            ]}
          >
            <Ionicons name="arrow-undo" size={16} color={theme.secondary} />
            <Text style={{ fontSize: 12, fontWeight: '800', color: theme.secondary }}>Hoàn tác nét</Text>
          </Pressable>

          <Pressable
            onPress={handleClear}
            disabled={strokes.length === 0}
            style={[
              styles.ctrlBtn,
              {
                backgroundColor: theme.dangerSoft,
                borderColor: theme.danger + '44',
                opacity: strokes.length === 0 ? 0.45 : 1,
              },
            ]}
          >
            <Ionicons name="trash-outline" size={16} color={theme.danger} />
            <Text style={{ fontSize: 12, fontWeight: '800', color: theme.danger }}>Xóa bảng vẽ</Text>
          </Pressable>

          <Text style={{ fontSize: 11, color: theme.textMuted, lineHeight: 16, marginTop: 4 }}>
            💡 Bấm vào chữ gợi ý ở thanh trên để chèn vào ô tìm kiếm (có thể vẽ nối tiếp nhiều chữ Kanji).
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 10,
    borderRadius: 14,
    borderWidth: 1.5,
    padding: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  candBar: {
    minHeight: 58,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 6,
    justifyContent: 'center',
    marginBottom: 10,
  },
  candCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  candChip: {
    minWidth: 50,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    marginRight: 7,
  },
  canvasRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    flexWrap: 'wrap',
  },
  padBox: {
    borderRadius: 14,
    borderWidth: 2,
    overflow: 'hidden',
  },
  sideControls: {
    flex: 1,
    minWidth: 120,
    gap: 8,
  },
  ctrlBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
});
