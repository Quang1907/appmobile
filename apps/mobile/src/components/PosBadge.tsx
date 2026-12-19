import { JLPT_COLORS, POS_COLORS, type JlptCode, type WordTypeCode } from '@sakura/shared';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSakuraTheme } from '../theme/sakuraTheme';

export function PosBadge({
  wordTypeCode,
  short = false,
}: {
  wordTypeCode: WordTypeCode | string;
  short?: boolean;
}) {
  const theme = useSakuraTheme();
  const spec = POS_COLORS[wordTypeCode as WordTypeCode] ?? POS_COLORS.noun_common;

  return (
    <View
      style={[
        styles.pill,
        {
          backgroundColor: theme.isDark ? spec.darkBg : spec.lightBg,
          borderColor: theme.isDark ? spec.darkBorder : spec.lightBorder,
        },
      ]}
    >
      <Text
        style={[
          styles.text,
          { color: theme.isDark ? spec.darkText : spec.lightText },
        ]}
      >
        {short ? spec.shortVi : spec.labelVi}
      </Text>
    </View>
  );
}

export function JlptBadge({ level }: { level: JlptCode | string }) {
  const spec = JLPT_COLORS[(level as JlptCode)] ?? JLPT_COLORS.N5;
  return (
    <View style={[styles.pill, { backgroundColor: spec.bg, borderColor: spec.accent }]}>
      <Text style={[styles.text, { color: spec.text }]}>{level}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  text: { fontSize: 11.5, fontWeight: '700' },
});
