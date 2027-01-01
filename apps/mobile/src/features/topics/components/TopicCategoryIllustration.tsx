import React from 'react';
import { Image, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Polygon, Rect, Text as SvgText } from 'react-native-svg';

interface TopicCategoryIllustrationProps {
  slug: string;
  image?: string | null;
  colorHex?: string;
  size?: number;
}

/**
 * Built-in Japanese Vector Illustration Library for all 17 Learning Topic Categories.
 * - Works 100% offline on Web, iOS, and Android via react-native-svg.
 * - Automatically renders remote <Image> if ADMIN provides an http(s) URL in `learning_categories.image`.
 */
export function TopicCategoryIllustration({
  slug,
  image,
  colorHex = '#E91E63',
  size = 56,
}: TopicCategoryIllustrationProps) {
  if (image && /^https?:\/\//i.test(image)) {
    return (
      <Image
        source={{ uri: image }}
        style={{ width: size, height: size, borderRadius: 14, backgroundColor: colorHex + '18' }}
        resizeMode="cover"
      />
    );
  }

  const key = image?.startsWith('illustration://') ? image.replace('illustration://', '') : slug;

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: 14,
        backgroundColor: colorHex + '1A',
        borderWidth: 1,
        borderColor: colorHex + '44',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      <Svg width={size} height={size} viewBox="0 0 64 64">
        {/* Soft Sakura background glow */}
        <Circle cx="52" cy="12" r="16" fill={colorHex} opacity={0.12} />
        <Circle cx="10" cy="54" r="12" fill={colorHex} opacity={0.1} />

        {key === 'numbers' && (
          <G>
            <Rect x="10" y="12" width="20" height="20" rx="5" fill={colorHex} opacity={0.9} />
            <SvgText x="20" y="27" fontSize="13" fontWeight="bold" fill="#FFF" textAnchor="middle">一</SvgText>
            <Rect x="34" y="12" width="20" height="20" rx="5" fill="#FFF" stroke={colorHex} strokeWidth="2" />
            <SvgText x="44" y="27" fontSize="13" fontWeight="bold" fill={colorHex} textAnchor="middle">二</SvgText>
            <Rect x="22" y="34" width="20" height="20" rx="5" fill={colorHex} opacity={0.75} />
            <SvgText x="32" y="49" fontSize="13" fontWeight="bold" fill="#FFF" textAnchor="middle">三</SvgText>
          </G>
        )}

        {key === 'time' && (
          <G>
            <Circle cx="32" cy="32" r="20" fill="#FFF" stroke={colorHex} strokeWidth="3" />
            <Line x1="32" y1="32" x2="32" y2="19" stroke={colorHex} strokeWidth="3" strokeLinecap="round" />
            <Line x1="32" y1="32" x2="43" y2="36" stroke={colorHex} strokeWidth="2.5" strokeLinecap="round" />
            <Circle cx="32" cy="32" r="3" fill={colorHex} />
          </G>
        )}

        {key === 'dates' && (
          <G>
            <Rect x="12" y="14" width="40" height="38" rx="7" fill="#FFF" stroke={colorHex} strokeWidth="2.5" />
            <Rect x="12" y="14" width="40" height="12" rx="5" fill={colorHex} />
            <SvgText x="32" y="44" fontSize="18" fontWeight="bold" fill={colorHex} textAnchor="middle">日</SvgText>
          </G>
        )}

        {key === 'weekdays' && (
          <G>
            <Circle cx="24" cy="28" r="11" fill={colorHex} opacity={0.9} />
            <SvgText x="24" y="33" fontSize="12" fontWeight="bold" fill="#FFF" textAnchor="middle">月</SvgText>
            <Circle cx="42" cy="38" r="11" fill="#FFF" stroke={colorHex} strokeWidth="2.5" />
            <SvgText x="42" y="43" fontSize="12" fontWeight="bold" fill={colorHex} textAnchor="middle">日</SvgText>
          </G>
        )}

        {key === 'calendar' && (
          <G>
            <Rect x="12" y="15" width="40" height="36" rx="6" fill="#FFF" stroke={colorHex} strokeWidth="2.5" />
            <Rect x="12" y="15" width="40" height="10" rx="4" fill={colorHex} />
            <Circle cx="22" cy="33" r="2.5" fill={colorHex} />
            <Circle cx="32" cy="33" r="2.5" fill={colorHex} />
            <Circle cx="42" cy="33" r="2.5" fill={colorHex} />
            <Circle cx="22" cy="43" r="2.5" fill={colorHex} opacity={0.5} />
            <Circle cx="32" cy="43" r="2.5" fill={colorHex} opacity={0.5} />
            <Circle cx="42" cy="43" r="2.5" fill={colorHex} opacity={0.5} />
          </G>
        )}

        {key === 'age' && (
          <G>
            <Rect x="16" y="32" width="32" height="18" rx="4" fill={colorHex} opacity={0.85} />
            <Rect x="22" y="23" width="20" height="9" rx="3" fill="#FFF" stroke={colorHex} strokeWidth="2" />
            <Line x1="32" y1="14" x2="32" y2="23" stroke={colorHex} strokeWidth="2.5" />
            <Circle cx="32" cy="12" r="3" fill="#FFB300" />
            <SvgText x="32" y="45" fontSize="11" fontWeight="bold" fill="#FFF" textAnchor="middle">20歳</SvgText>
          </G>
        )}

        {key === 'money' && (
          <G>
            <Circle cx="32" cy="32" r="20" fill="#FFF" stroke={colorHex} strokeWidth="3" />
            <Circle cx="32" cy="32" r="15" fill={colorHex} opacity={0.18} />
            <SvgText x="32" y="40" fontSize="24" fontWeight="bold" fill={colorHex} textAnchor="middle">¥</SvgText>
          </G>
        )}

        {key === 'units' && (
          <G>
            <Rect x="10" y="24" width="44" height="16" rx="4" fill="#FFF" stroke={colorHex} strokeWidth="2.5" />
            <Line x1="18" y1="24" x2="18" y2="32" stroke={colorHex} strokeWidth="2" />
            <Line x1="26" y1="24" x2="26" y2="30" stroke={colorHex} strokeWidth="2" />
            <Line x1="34" y1="24" x2="34" y2="34" stroke={colorHex} strokeWidth="2" />
            <Line x1="42" y1="24" x2="42" y2="30" stroke={colorHex} strokeWidth="2" />
            <Line x1="48" y1="24" x2="48" y2="32" stroke={colorHex} strokeWidth="2" />
          </G>
        )}

        {key === 'counters' && (
          <G>
            <Rect x="12" y="14" width="18" height="24" rx="4" fill={colorHex} opacity={0.85} />
            <SvgText x="21" y="30" fontSize="11" fontWeight="bold" fill="#FFF" textAnchor="middle">本</SvgText>
            <Rect x="34" y="24" width="18" height="24" rx="4" fill="#FFF" stroke={colorHex} strokeWidth="2.5" />
            <SvgText x="43" y="40" fontSize="11" fontWeight="bold" fill={colorHex} textAnchor="middle">枚</SvgText>
          </G>
        )}

        {key === 'positions' && (
          <G>
            <Rect x="22" y="24" width="20" height="20" rx="4" fill="#FFF" stroke={colorHex} strokeWidth="2.5" />
            <Polygon points="32,10 38,19 26,19" fill={colorHex} />
            <Circle cx="32" cy="34" r="4" fill={colorHex} />
          </G>
        )}

        {key === 'directions' && (
          <G>
            <Circle cx="32" cy="32" r="20" fill="#FFF" stroke={colorHex} strokeWidth="2.5" />
            <Polygon points="32,14 37,32 32,29 27,32" fill={colorHex} />
            <Polygon points="32,50 37,32 32,35 27,32" fill={colorHex} opacity={0.35} />
            <Circle cx="32" cy="32" r="3" fill={colorHex} />
          </G>
        )}

        {key === 'colors' && (
          <G>
            <Circle cx="24" cy="24" r="10" fill="#E91E63" opacity={0.85} />
            <Circle cx="40" cy="24" r="10" fill="#2196F3" opacity={0.85} />
            <Circle cx="32" cy="38" r="10" fill="#FFC107" opacity={0.9} />
          </G>
        )}

        {key === 'shapes' && (
          <G>
            <Circle cx="22" cy="24" r="9" fill={colorHex} opacity={0.85} />
            <Rect x="34" y="15" width="16" height="16" rx="2" fill="#FFF" stroke={colorHex} strokeWidth="2.5" />
            <Polygon points="32,33 44,51 20,51" fill={colorHex} opacity={0.65} />
          </G>
        )}

        {key === 'weather' && (
          <G>
            <Circle cx="24" cy="24" r="9" fill="#FFB300" />
            <Path
              d="M22 44h22a8 8 0 0 0 1-16 11 11 0 0 0-21-2 7 7 0 0 0-2 18z"
              fill="#FFF"
              stroke={colorHex}
              strokeWidth="2.5"
            />
          </G>
        )}

        {key === 'family' && (
          <G>
            <Circle cx="24" cy="24" r="7" fill={colorHex} opacity={0.9} />
            <Path d="M13 46c0-7 5-11 11-11s11 4 11 11" fill={colorHex} opacity={0.8} />
            <Circle cx="42" cy="27" r="6" fill={colorHex} opacity={0.55} />
            <Path d="M33 46c0-5 4-9 9-9s9 4 9 9" fill={colorHex} opacity={0.45} />
          </G>
        )}

        {key === 'body' && (
          <G>
            <Circle cx="32" cy="18" r="8" fill={colorHex} opacity={0.9} />
            <Rect x="24" y="28" width="16" height="16" rx="6" fill="#FFF" stroke={colorHex} strokeWidth="2.5" />
            <Line x1="16" y1="32" x2="24" y2="32" stroke={colorHex} strokeWidth="3" strokeLinecap="round" />
            <Line x1="40" y1="32" x2="48" y2="32" stroke={colorHex} strokeWidth="3" strokeLinecap="round" />
            <Line x1="28" y1="44" x2="28" y2="54" stroke={colorHex} strokeWidth="3" strokeLinecap="round" />
            <Line x1="36" y1="44" x2="36" y2="54" stroke={colorHex} strokeWidth="3" strokeLinecap="round" />
          </G>
        )}

        {key === 'animals-plants' && (
          <G>
            <Path
              d="M16 44C16 26 30 16 48 16c0 18-10 32-28 32-2 0-4-2-4-4z"
              fill={colorHex}
              opacity={0.85}
            />
            <Line x1="18" y1="46" x2="42" y2="22" stroke="#FFF" strokeWidth="2.5" strokeLinecap="round" />
          </G>
        )}

        {![
          'numbers', 'time', 'dates', 'weekdays', 'calendar', 'age', 'money', 'units',
          'counters', 'positions', 'directions', 'colors', 'shapes', 'weather', 'family', 'body', 'animals-plants',
        ].includes(key) && (
          <SvgText x="32" y="40" fontSize="22" fontWeight="bold" fill={colorHex} textAnchor="middle">
            和
          </SvgText>
        )}
      </Svg>
    </View>
  );
}
