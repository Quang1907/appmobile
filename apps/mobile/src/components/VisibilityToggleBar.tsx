import type { DisplayVisibilitySettings } from '@sakura/shared';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAppStore } from '../store/useAppStore';
import { useSakuraTheme } from '../theme/sakuraTheme';

const TOGGLES: Array<{ key: keyof DisplayVisibilitySettings; label: string }> = [
  { key: 'showKanji', label: 'Kanji' },
  { key: 'showHiragana', label: 'Hiragana' },
  { key: 'showKatakana', label: 'Katakana' },
  { key: 'showRomaji', label: 'Romaji' },
  { key: 'showHanViet', label: 'Hán Việt' },
  { key: 'showMeaningVi', label: 'Nghĩa Việt' },
  { key: 'showAudio', label: 'Âm thanh' },
  { key: 'showExample', label: 'Ví dụ' },
];

export function VisibilityToggleBar() {
  const theme = useSakuraTheme();
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);

  return (
    <View style={styles.wrap}>
      <Text style={[styles.caption, { color: theme.textMuted }]}>Ẩn / Hiện nhanh:</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {TOGGLES.map((t) => {
          const on = settings[t.key];
          return (
            <Pressable
              key={t.key}
              onPress={() => updateSettings({ [t.key]: !on })}
              style={[
                styles.pill,
                {
                  backgroundColor: on ? theme.primarySoft : theme.card,
                  borderColor: on ? theme.primary : theme.border,
                },
              ]}
            >
              <Text style={{ fontSize: 12, fontWeight: '700', color: on ? theme.primary : theme.textMuted }}>
                {on ? '👁 ' : '🙈 '}
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginVertical: 8 },
  caption: { fontSize: 11.5, fontWeight: '700', marginBottom: 6 },
  row: { gap: 6, paddingRight: 12 },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
});
