import { Ionicons } from '@expo/vector-icons';
import type { KanjiStrokeData, Point2D } from '@sakura/shared';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type ViewStyle,
} from 'react-native';
import Svg, { Circle, G, Line, Path, Polyline, Text as SvgText } from 'react-native-svg';
import { useSakuraTheme } from '../../../theme/sakuraTheme';
import { SakuraButton } from '../../../components/SakuraPrimitives';

export interface KanjiStrokeCanvasProps {
  strokes: KanjiStrokeData[];
  canvasSize?: number;
  showGuide: boolean;
  showStrokeNumbers: boolean;
  demoSignal?: number;
  clearSignal?: number;
  lastScoreBadge?: { score: number; passed: boolean } | null;
  onPressLastResult?: () => void;
  onEvaluate: (drawnStrokes: Point2D[][], canvasSize: number) => void;
  onDrawingChange?: (isDrawing: boolean) => void;
  evaluating?: boolean;
}

export function KanjiStrokeCanvas({
  strokes,
  canvasSize = 276,
  showGuide,
  showStrokeNumbers,
  demoSignal = 0,
  clearSignal = 0,
  lastScoreBadge,
  onPressLastResult,
  onEvaluate,
  onDrawingChange,
  evaluating = false,
}: KanjiStrokeCanvasProps) {
  const theme = useSakuraTheme();
  const [userStrokes, setUserStrokes] = useState<Point2D[][]>([]);
  const [currentStroke, setCurrentStroke] = useState<Point2D[]>([]);
  const [isDrawingActive, setIsDrawingActive] = useState(false);
  const [animStep, setAnimStep] = useState<number>(strokes.length);
  const [isAnimatingDemo, setIsAnimatingDemo] = useState(false);
  const [isReplayingUser, setIsReplayingUser] = useState(false);
  const [replayCount, setReplayCount] = useState<number>(0);

  const currentRef = useRef<Point2D[]>([]);
  const canvasRef = useRef<React.ComponentRef<typeof View>>(null);
  const canvasOriginRef = useRef<{ x: number; y: number } | null>(null);
  const onDrawingChangeRef = useRef(onDrawingChange);
  onDrawingChangeRef.current = onDrawingChange;

  useEffect(() => {
    setUserStrokes([]);
    setCurrentStroke([]);
    setIsDrawingActive(false);
    setAnimStep(strokes.length);
    setIsAnimatingDemo(false);
    setIsReplayingUser(false);
  }, [strokes]);

  // Trigger demo stroke animation from parent header button
  useEffect(() => {
    if (demoSignal > 0 && strokes.length > 0) {
      setAnimStep(1);
      setIsAnimatingDemo(true);
    }
  }, [demoSignal, strokes.length]);

  // Clear strokes when user taps "Vẽ lại nét mới" inside evaluation popup
  useEffect(() => {
    if (clearSignal > 0) {
      currentRef.current = [];
      setUserStrokes([]);
      setCurrentStroke([]);
      setIsReplayingUser(false);
    }
  }, [clearSignal]);

  // Animate official KanjiVG strokes step-by-step
  useEffect(() => {
    if (!isAnimatingDemo) return;
    if (animStep >= strokes.length) {
      setIsAnimatingDemo(false);
      return;
    }
    const timer = setTimeout(() => setAnimStep((s) => s + 1), 620);
    return () => clearTimeout(timer);
  }, [isAnimatingDemo, animStep, strokes.length]);

  // Replay user's drawn strokes step-by-step
  useEffect(() => {
    if (!isReplayingUser) return;
    if (replayCount >= userStrokes.length) {
      setIsReplayingUser(false);
      return;
    }
    const timer = setTimeout(() => setReplayCount((c) => c + 1), 520);
    return () => clearTimeout(timer);
  }, [isReplayingUser, replayCount, userStrokes.length]);

  const measureCanvasOrigin = useCallback(() => {
    if (Platform.OS === 'web') return;
    const node = canvasRef.current;
    if (node && typeof node.measureInWindow === 'function') {
      node.measureInWindow((wx, wy) => {
        if (Number.isFinite(wx) && Number.isFinite(wy)) {
          canvasOriginRef.current = { x: wx, y: wy };
        }
      });
    }
  }, []);

  const clampPoint = useCallback(
    (x: number, y: number): Point2D => ({
      x: Math.max(0, Math.min(canvasSize, x)),
      y: Math.max(0, Math.min(canvasSize, y)),
    }),
    [canvasSize]
  );

  const extractPoint = useCallback(
    (evt: GestureResponderEvent): Point2D => {
      const ne = evt.nativeEvent as unknown as Record<string, unknown>;
      // On Web, compute coordinates directly from outer canvas bounding rect
      if (Platform.OS === 'web' && canvasRef.current) {
        const node = canvasRef.current as unknown as { getBoundingClientRect?: () => DOMRect };
        if (typeof node.getBoundingClientRect === 'function') {
          const rect = node.getBoundingClientRect();
          const clientX =
            typeof ne.clientX === 'number'
              ? ne.clientX
              : typeof ne.pageX === 'number'
                ? ne.pageX - (typeof window !== 'undefined' ? window.scrollX : 0)
                : null;
          const clientY =
            typeof ne.clientY === 'number'
              ? ne.clientY
              : typeof ne.pageY === 'number'
                ? ne.pageY - (typeof window !== 'undefined' ? window.scrollY : 0)
                : null;
          if (clientX !== null && clientY !== null) {
            return clampPoint(clientX - rect.left, clientY - rect.top);
          }
        }
      }

      // On Native iOS/Android, prefer window-relative pageX/pageY minus measured canvas origin
      // so fast touches near the canvas border never jump to (0,0)
      if (
        Platform.OS !== 'web' &&
        canvasOriginRef.current &&
        typeof ne.pageX === 'number' &&
        typeof ne.pageY === 'number'
      ) {
        return clampPoint(
          ne.pageX - canvasOriginRef.current.x,
          ne.pageY - canvasOriginRef.current.y
        );
      }

      const lx = typeof ne.locationX === 'number' ? ne.locationX : 0;
      const ly = typeof ne.locationY === 'number' ? ne.locationY : 0;
      return clampPoint(lx, ly);
    },
    [clampPoint]
  );

  const finishStroke = useCallback(() => {
    if (currentRef.current.length === 1) {
      // Preserve short dot strokes (e.g. 丶 in 主, 太, 心, 永)
      const p0 = currentRef.current[0]!;
      const dotStroke: Point2D[] = [p0, clampPoint(p0.x + 1.5, p0.y + 1.5)];
      setUserStrokes((prev) => [...prev, dotStroke]);
    } else if (currentRef.current.length >= 2) {
      const finalized = [...currentRef.current];
      setUserStrokes((prev) => [...prev, finalized]);
    }
    currentRef.current = [];
    setCurrentStroke([]);
    setIsDrawingActive(false);
    onDrawingChangeRef.current?.(false);
  }, [clampPoint]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onStartShouldSetPanResponderCapture: () => true,
        onMoveShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponderCapture: () => true,
        onPanResponderTerminationRequest: () => false,
        onShouldBlockNativeResponder: () => true,
        onPanResponderGrant: (evt) => {
          measureCanvasOrigin();
          setIsDrawingActive(true);
          onDrawingChangeRef.current?.(true);
          const pt = extractPoint(evt);
          currentRef.current = [pt];
          setCurrentStroke([pt]);
        },
        onPanResponderMove: (evt) => {
          const pt = extractPoint(evt);
          const prev = currentRef.current[currentRef.current.length - 1];
          if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) >= 1.5) {
            currentRef.current = [...currentRef.current, pt];
            setCurrentStroke(currentRef.current);
          }
        },
        onPanResponderRelease: () => {
          finishStroke();
        },
        onPanResponderTerminate: () => {
          finishStroke();
        },
      }),
    [extractPoint, finishStroke, measureCanvasOrigin]
  );

  const scale = canvasSize / 109;
  const displayedUserStrokes = isReplayingUser ? userStrokes.slice(0, replayCount) : userStrokes;
  const toPolylineStr = (pts: Point2D[]) => pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const activeTip = currentStroke.length > 0 ? currentStroke[currentStroke.length - 1] : null;
  const hasStrokes = userStrokes.length > 0;

  return (
    <View style={styles.container}>
      {/* Fixed calligraphy drawing board */}
      <View
        ref={canvasRef}
        collapsable={false}
        onLayout={measureCanvasOrigin}
        style={[
          styles.canvasBox,
          {
            width: canvasSize,
            height: canvasSize,
            backgroundColor: theme.isDark ? '#1D1529' : '#FFFDFD',
            borderColor: isDrawingActive ? theme.secondary : theme.primary,
            borderWidth: isDrawingActive ? 3 : 2.5,
            shadowColor: theme.isDark ? '#000' : theme.primary,
          },
          Platform.OS === 'web'
            ? ({
                touchAction: 'none',
                userSelect: 'none',
                overscrollBehavior: 'none',
                cursor: 'crosshair',
              } as unknown as ViewStyle)
            : undefined,
        ]}
        {...panResponder.panHandlers}
      >
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Svg width={canvasSize} height={canvasSize} viewBox={`0 0 ${canvasSize} ${canvasSize}`}>
            {/* Calligraphy guide crosshairs & subtle diagonal guides */}
            <Line
              x1={canvasSize / 2}
              y1={0}
              x2={canvasSize / 2}
              y2={canvasSize}
              stroke={theme.borderStrong}
              strokeDasharray="5,5"
              strokeWidth={1}
            />
            <Line
              x1={0}
              y1={canvasSize / 2}
              x2={canvasSize}
              y2={canvasSize / 2}
              stroke={theme.borderStrong}
              strokeDasharray="5,5"
              strokeWidth={1}
            />
            <Line
              x1={0}
              y1={0}
              x2={canvasSize}
              y2={canvasSize}
              stroke={theme.border}
              strokeDasharray="3,7"
              strokeWidth={0.8}
              opacity={0.7}
            />
            <Line
              x1={canvasSize}
              y1={0}
              x2={0}
              y2={canvasSize}
              stroke={theme.border}
              strokeDasharray="3,7"
              strokeWidth={0.8}
              opacity={0.7}
            />

            {/* Authentic KanjiVG guide strokes */}
            {showGuide && (
              <G scale={scale}>
                {strokes.slice(0, isAnimatingDemo ? animStep : strokes.length).map((st, idx) => {
                  const isNextStroke = !isAnimatingDemo && idx === userStrokes.length;
                  const isCurrentAnim = isAnimatingDemo && idx === animStep - 1;
                  return (
                    <G key={st.strokeNumber}>
                      <Path
                        d={st.svgPath}
                        fill="none"
                        stroke={
                          isCurrentAnim || isNextStroke
                            ? theme.primary
                            : theme.isDark
                              ? '#584473'
                              : '#E5C6D4'
                        }
                        strokeWidth={isCurrentAnim || isNextStroke ? 4.8 : 4.2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        opacity={isCurrentAnim ? 0.95 : isNextStroke ? 0.72 : 0.45}
                      />
                      {showStrokeNumbers && st.startX != null && st.startY != null && (
                        <>
                          <Circle
                            cx={st.startX}
                            cy={st.startY}
                            r={4.5}
                            fill={isNextStroke ? theme.primary : theme.secondary}
                          />
                          <SvgText
                            x={st.startX}
                            y={st.startY + 2.2}
                            fontSize={6}
                            fontWeight="bold"
                            fill="#FFFFFF"
                            textAnchor="middle"
                          >
                            {st.strokeNumber}
                          </SvgText>
                        </>
                      )}
                    </G>
                  );
                })}
              </G>
            )}

            {/* User drawn strokes */}
            {displayedUserStrokes.map((pts, idx) => (
              <Polyline
                key={`u-${idx}`}
                points={toPolylineStr(pts)}
                fill="none"
                stroke={theme.isDark ? '#FF9EBB' : '#2B192E'}
                strokeWidth={7.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}

            {/* Active stroke being drawn */}
            {currentStroke.length >= 2 && (
              <Polyline
                points={toPolylineStr(currentStroke)}
                fill="none"
                stroke={theme.primary}
                strokeWidth={8}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* Immediate touch-down ink feedback dot */}
            {activeTip && (
              <Circle
                cx={activeTip.x}
                cy={activeTip.y}
                r={currentStroke.length === 1 ? 5 : 4.5}
                fill={theme.primary}
                opacity={0.92}
              />
            )}
          </Svg>
        </View>
      </View>

      {/* Compact status & last-result pill strip */}
      <View style={styles.statusRow}>
        <Text style={{ fontSize: 12.5, color: theme.textSecondary, fontWeight: '700' }}>
          Nét vẽ: <Text style={{ color: theme.primary, fontWeight: '900' }}>{userStrokes.length}</Text> / {strokes.length}
          {isDrawingActive ? ' · ✍️ Đang vẽ' : ' · Chạm vẽ trong khung'}
        </Text>

        {lastScoreBadge && onPressLastResult ? (
          <Pressable
            onPress={onPressLastResult}
            style={[
              styles.resultPill,
              {
                backgroundColor: lastScoreBadge.passed ? theme.successSoft : theme.warningSoft,
                borderColor: lastScoreBadge.passed ? theme.success : theme.warning,
              },
            ]}
          >
            <Ionicons
              name={lastScoreBadge.passed ? 'checkmark-circle' : 'alert-circle'}
              size={13}
              color={lastScoreBadge.passed ? theme.success : theme.warning}
            />
            <Text
              style={{
                fontSize: 11.5,
                fontWeight: '800',
                color: lastScoreBadge.passed ? theme.success : theme.warning,
                marginLeft: 4,
              }}
            >
              {lastScoreBadge.score}% · Xem lại
            </Text>
          </Pressable>
        ) : null}
      </View>

      {/* Compact 1-row utility toolbar */}
      <View style={styles.toolRow}>
        <Pressable
          onPress={() => {
            setAnimStep(1);
            setIsAnimatingDemo(true);
          }}
          style={({ pressed }) => [
            styles.toolBtn,
            {
              backgroundColor: theme.cardElevated,
              borderColor: theme.borderStrong,
              opacity: pressed ? 0.78 : 1,
            },
          ]}
        >
          <Ionicons name="play" size={15} color={theme.primary} />
          <Text style={[styles.toolText, { color: theme.text }]}>Mẫu</Text>
        </Pressable>

        <Pressable
          disabled={!hasStrokes}
          onPress={() => {
            setReplayCount(1);
            setIsReplayingUser(true);
          }}
          style={({ pressed }) => [
            styles.toolBtn,
            {
              backgroundColor: theme.cardElevated,
              borderColor: theme.border,
              opacity: !hasStrokes ? 0.42 : pressed ? 0.78 : 1,
            },
          ]}
        >
          <Ionicons name="repeat" size={15} color={theme.secondary} />
          <Text style={[styles.toolText, { color: theme.text }]}>Phát lại</Text>
        </Pressable>

        <Pressable
          disabled={!hasStrokes}
          onPress={() => setUserStrokes((prev) => prev.slice(0, -1))}
          style={({ pressed }) => [
            styles.toolBtn,
            {
              backgroundColor: theme.cardElevated,
              borderColor: theme.border,
              opacity: !hasStrokes ? 0.42 : pressed ? 0.78 : 1,
            },
          ]}
        >
          <Ionicons name="arrow-undo" size={15} color={theme.textSecondary} />
          <Text style={[styles.toolText, { color: theme.text }]}>Lùi nét</Text>
        </Pressable>

        <Pressable
          disabled={!hasStrokes}
          onPress={() => {
            currentRef.current = [];
            setUserStrokes([]);
            setCurrentStroke([]);
          }}
          style={({ pressed }) => [
            styles.toolBtn,
            {
              backgroundColor: theme.cardElevated,
              borderColor: theme.border,
              opacity: !hasStrokes ? 0.42 : pressed ? 0.78 : 1,
            },
          ]}
        >
          <Ionicons name="trash-outline" size={15} color={theme.danger} />
          <Text style={[styles.toolText, { color: theme.danger }]}>Xóa</Text>
        </Pressable>
      </View>

      <SakuraButton
        title="Kiểm tra thứ tự & hình dạng nét"
        icon="checkmark-circle"
        loading={evaluating}
        disabled={!hasStrokes}
        onPress={() => onEvaluate(userStrokes, canvasSize)}
        style={{ width: '100%', marginTop: 10 }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', width: '100%' },
  canvasBox: {
    borderRadius: 20,
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 14,
    elevation: 3,
  },
  statusRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    minHeight: 24,
    gap: 8,
  },
  resultPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  toolRow: {
    flexDirection: 'row',
    gap: 7,
    marginTop: 9,
    width: '100%',
  },
  toolBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderRadius: 12,
    borderWidth: 1,
  },
  toolText: {
    fontSize: 12,
    fontWeight: '800',
  },
});
