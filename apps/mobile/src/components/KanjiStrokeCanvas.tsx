import type { KanjiStrokeData, Point2D } from '@sakura/shared';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  PanResponder,
  Platform,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type ViewStyle,
} from 'react-native';
import Svg, { Circle, G, Line, Path, Polyline, Text as SvgText } from 'react-native-svg';
import { useSakuraTheme } from '../theme/sakuraTheme';
import { SakuraButton } from './SakuraPrimitives';

export interface KanjiStrokeCanvasProps {
  strokes: KanjiStrokeData[];
  canvasSize?: number;
  showGuide: boolean;
  showStrokeNumbers: boolean;
  onEvaluate: (drawnStrokes: Point2D[][], canvasSize: number) => void;
  onDrawingChange?: (isDrawing: boolean) => void;
  evaluating?: boolean;
}

export function KanjiStrokeCanvas({
  strokes,
  canvasSize = 290,
  showGuide,
  showStrokeNumbers,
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

  // Animate official KanjiVG strokes step-by-step
  useEffect(() => {
    if (!isAnimatingDemo) return;
    if (animStep >= strokes.length) {
      setIsAnimatingDemo(false);
      return;
    }
    const timer = setTimeout(() => setAnimStep((s) => s + 1), 650);
    return () => clearTimeout(timer);
  }, [isAnimatingDemo, animStep, strokes.length]);

  // Replay user's drawn strokes step-by-step
  useEffect(() => {
    if (!isReplayingUser) return;
    if (replayCount >= userStrokes.length) {
      setIsReplayingUser(false);
      return;
    }
    const timer = setTimeout(() => setReplayCount((c) => c + 1), 550);
    return () => clearTimeout(timer);
  }, [isReplayingUser, replayCount, userStrokes.length]);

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
      // On Web, compute coordinates directly against the outer canvas bounding rect so child elements never skew offsets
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
    [extractPoint, finishStroke]
  );

  const scale = canvasSize / 109;
  const displayedUserStrokes = isReplayingUser ? userStrokes.slice(0, replayCount) : userStrokes;
  const toPolylineStr = (pts: Point2D[]) => pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const activeTip = currentStroke.length > 0 ? currentStroke[currentStroke.length - 1] : null;

  return (
    <View style={styles.container}>
      <View
        ref={canvasRef}
        collapsable={false}
        style={[
          styles.canvasBox,
          {
            width: canvasSize,
            height: canvasSize,
            backgroundColor: theme.isDark ? '#1D1529' : '#FFFDFD',
            borderColor: isDrawingActive ? theme.secondary : theme.primary,
            borderWidth: isDrawingActive ? 3 : 2.5,
          },
          Platform.OS === 'web'
            ? ({ touchAction: 'none', userSelect: 'none', cursor: 'crosshair' } as unknown as ViewStyle)
            : undefined,
        ]}
        {...panResponder.panHandlers}
      >
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Svg width={canvasSize} height={canvasSize} viewBox={`0 0 ${canvasSize} ${canvasSize}`}>
            {/* Calligraphy guide crosshairs */}
            <Line x1={canvasSize / 2} y1={0} x2={canvasSize / 2} y2={canvasSize} stroke={theme.borderStrong} strokeDasharray="5,5" strokeWidth={1} />
            <Line x1={0} y1={canvasSize / 2} x2={canvasSize} y2={canvasSize / 2} stroke={theme.borderStrong} strokeDasharray="5,5" strokeWidth={1} />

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
                        stroke={isCurrentAnim || isNextStroke ? theme.primary : theme.isDark ? '#584473' : '#E5C6D4'}
                        strokeWidth={isCurrentAnim || isNextStroke ? 4.8 : 4.2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        opacity={isCurrentAnim ? 0.95 : isNextStroke ? 0.7 : 0.45}
                      />
                      {showStrokeNumbers && st.startX != null && st.startY != null && (
                        <>
                          <Circle cx={st.startX} cy={st.startY} r={4.5} fill={isNextStroke ? theme.primary : theme.secondary} />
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
                opacity={0.9}
              />
            )}
          </Svg>
        </View>
      </View>

      <Text style={{ fontSize: 12.5, color: theme.textSecondary, marginTop: 8, fontWeight: '600' }}>
        Đã vẽ: {userStrokes.length} / {strokes.length} nét {isDrawingActive ? '✍️ Đang vẽ nét...' : '(chạm và kéo trực tiếp trong khung)'}
      </Text>

      <View style={styles.btnRow}>
        <SakuraButton
          title="Xem nét mẫu"
          icon="play"
          variant="outline"
          onPress={() => {
            setAnimStep(1);
            setIsAnimatingDemo(true);
          }}
          style={styles.smallBtn}
        />
        <SakuraButton
          title="Phát lại nét vẽ"
          icon="repeat"
          variant="outline"
          disabled={userStrokes.length === 0}
          onPress={() => {
            setReplayCount(1);
            setIsReplayingUser(true);
          }}
          style={styles.smallBtn}
        />
      </View>

      <View style={styles.btnRow}>
        <SakuraButton
          title="Lùi 1 nét"
          icon="arrow-undo"
          variant="ghost"
          disabled={userStrokes.length === 0}
          onPress={() => setUserStrokes((prev) => prev.slice(0, -1))}
          style={styles.smallBtn}
        />
        <SakuraButton
          title="Xóa hết"
          icon="trash-outline"
          variant="ghost"
          disabled={userStrokes.length === 0}
          onPress={() => setUserStrokes([])}
          style={styles.smallBtn}
        />
      </View>

      <SakuraButton
        title="Kiểm tra thứ tự & hình dạng nét"
        icon="checkmark-circle"
        loading={evaluating}
        disabled={userStrokes.length === 0}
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
  },
  btnRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
    width: '100%',
  },
  smallBtn: { flex: 1, paddingVertical: 9, paddingHorizontal: 10 },
});
