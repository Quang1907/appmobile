import React, { useState } from "react";
import { Image, Text, View } from "react-native";
import Svg, { Circle, G, Line, Polygon, Rect } from "react-native-svg";

interface TopicItemVisualProps {
  japaneseText: string;
  meaningVi?: string | null;
  imageUrl?: string | null;
  size?: number;
}

const COLOR_SWATCHES: Array<[RegExp, string, string?]> = [
  [/赤/, "#E53935"],
  [/青/, "#1E88E5"],
  [/白/, "#F8FAFC", "#CBD5E1"],
  [/黒/, "#1E293B"],
  [/黄色/, "#FACC15"],
  [/緑/, "#22C55E"],
  [/茶色/, "#795548"],
  [/紫/, "#9333EA"],
  [/ピンク/, "#F472B6"],
  [/明るい/, "#FDE047"],
  [/暗い/, "#334155"],
  [/濃い/, "#166534"],
  [/薄い/, "#FBCFE8"],
];

const DIRECTION_ANGLES: Array<[RegExp, number]> = [
  [/北東/, 45],
  [/南東/, 135],
  [/南西/, 225],
  [/北西/, 315],
  [/^北$/, 0],
  [/^東$/, 90],
  [/^南$/, 180],
  [/^西$/, 270],
];

export function TopicItemVisual({
  japaneseText,
  imageUrl,
  size = 48,
}: TopicItemVisualProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (imageUrl && /^https?:\/\//i.test(imageUrl) && !imgFailed) {
    return (
      <View
        style={{
          width: size,
          height: size,
          borderRadius: 12,
          backgroundColor: "#FFF5F8",
          borderWidth: 1,
          borderColor: "rgba(233,30,99,0.16)",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
          padding: 3,
        }}
      >
        <Image
          source={{ uri: imageUrl }}
          style={{ width: size - 6, height: size - 6 }}
          resizeMode="contain"
          onError={() => setImgFailed(true)}
        />
      </View>
    );
  }

  const text = (japaneseText || "").trim();

  // 1. Live Analog Clock for Hours (1時..12時)
  const hourMatch = text.match(/^(\d{1,2})時$/);
  if (hourMatch) {
    const h = Number(hourMatch[1]) % 12;
    const angleRad = ((h * 30 - 90) * Math.PI) / 180;
    const hx = 24 + Math.cos(angleRad) * 10;
    const hy = 24 + Math.sin(angleRad) * 10;
    return (
      <View
        style={{
          width: size,
          height: size,
          borderRadius: 12,
          backgroundColor: "#EEF2FF",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Svg width={size} height={size} viewBox="0 0 48 48">
          <Circle
            cx="24"
            cy="24"
            r="18"
            fill="#FFF"
            stroke="#3F51B5"
            strokeWidth="2.5"
          />
          <Line
            x1="24"
            y1="24"
            x2="24"
            y2="11"
            stroke="#94A3B8"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <Line
            x1="24"
            y1="24"
            x2={hx}
            y2={hy}
            stroke="#E91E63"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <Circle cx="24" cy="24" r="2.5" fill="#3F51B5" />
        </Svg>
      </View>
    );
  }

  // 2. Real Color Swatches
  for (const [re, fill, border] of COLOR_SWATCHES) {
    if (re.test(text)) {
      return (
        <View
          style={{
            width: size,
            height: size,
            borderRadius: 12,
            backgroundColor: fill,
            borderWidth: 2,
            borderColor: border ?? "rgba(0,0,0,0.12)",
          }}
        />
      );
    }
  }

  // 3. Real SVG Geometric Shapes
  if (/丸|円/.test(text) && !/円$/.test(text)) {
    return (
      <View
        style={{
          width: size,
          height: size,
          borderRadius: 12,
          backgroundColor: "#F1F5F9",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Svg width={size} height={size} viewBox="0 0 48 48">
          <Circle cx="24" cy="24" r="14" fill="#607D8B" />
        </Svg>
      </View>
    );
  }
  if (/四角|正方形/.test(text)) {
    return (
      <View
        style={{
          width: size,
          height: size,
          borderRadius: 12,
          backgroundColor: "#F1F5F9",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Svg width={size} height={size} viewBox="0 0 48 48">
          <Rect x="11" y="11" width="26" height="26" rx="3" fill="#607D8B" />
        </Svg>
      </View>
    );
  }
  if (/三角/.test(text)) {
    return (
      <View
        style={{
          width: size,
          height: size,
          borderRadius: 12,
          backgroundColor: "#F1F5F9",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Svg width={size} height={size} viewBox="0 0 48 48">
          <Polygon points="24,9 39,37 9,37" fill="#607D8B" />
        </Svg>
      </View>
    );
  }
  if (/長方形/.test(text)) {
    return (
      <View
        style={{
          width: size,
          height: size,
          borderRadius: 12,
          backgroundColor: "#F1F5F9",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Svg width={size} height={size} viewBox="0 0 48 48">
          <Rect x="7" y="14" width="34" height="20" rx="3" fill="#607D8B" />
        </Svg>
      </View>
    );
  }

  // 4. Compass Arrows for Directions
  for (const [re, deg] of DIRECTION_ANGLES) {
    if (re.test(text)) {
      return (
        <View
          style={{
            width: size,
            height: size,
            borderRadius: 12,
            backgroundColor: "#E0F2FE",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Svg width={size} height={size} viewBox="0 0 48 48">
            <Circle
              cx="24"
              cy="24"
              r="18"
              fill="#FFF"
              stroke="#0284C7"
              strokeWidth="2"
            />
            <G transform={`rotate(${deg} 24 24)`}>
              <Polygon points="24,9 29,24 24,21 19,24" fill="#E91E63" />
              <Polygon points="24,39 29,24 24,27 19,24" fill="#94A3B8" />
            </G>
          </Svg>
        </View>
      );
    }
  }

  // 5. Typographic Badge Fallback (Numbers, abstract items)
  const shortLabel = text.split("/")[0]?.trim().slice(0, 3) || "和";
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: 12,
        backgroundColor: "#FCE7F3",
        borderWidth: 1,
        borderColor: "#F9A8D4",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text
        style={{
          fontSize: shortLabel.length > 2 ? 12 : 16,
          fontWeight: "900",
          color: "#BE185D",
        }}
      >
        {shortLabel}
      </Text>
    </View>
  );
}
