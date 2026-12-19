import { CHIBI_ACCESSORIES, CHIBI_OUTFITS } from '@sakura/shared';
import React, { useEffect } from 'react';
import { Image, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useAppStore } from '../store/useAppStore';
import { useSakuraTheme } from '../theme/sakuraTheme';

export type ChibiMood = 'guide' | 'sensei' | 'cheer' | 'celebrate';

const CHIBI_IMAGES: Record<ChibiMood, ImageSourcePropType> = {
  guide: require('../../assets/chibi/sakura-guide.png'),
  sensei: require('../../assets/chibi/sakura-sensei.png'),
  cheer: require('../../assets/chibi/sakura-cheer.png'),
  celebrate: require('../../assets/chibi/sakura-celebrate.png'),
};

export function ChibiMascot({
  mood = 'guide',
  message,
  size = 76,
  showOutfitBadge = false,
}: {
  mood?: ChibiMood;
  message?: string;
  size?: number;
  showOutfitBadge?: boolean;
}) {
  const theme = useSakuraTheme();
  const user = useAppStore((s) => s.user);
  const bob = useSharedValue(0);

  useEffect(() => {
    bob.value = withRepeat(
      withSequence(
        withTiming(-5, { duration: 1400, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 1400, easing: Easing.inOut(Easing.sin) })
      ),
      -1,
      true
    );
  }, [bob]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: bob.value }],
  }));

  const outfit = CHIBI_OUTFITS.find((o) => o.id === user?.chibiOutfit) ?? CHIBI_OUTFITS[0]!;
  const accessory = CHIBI_ACCESSORIES.find((a) => a.id === user?.chibiAccessory) ?? CHIBI_ACCESSORIES[0]!;

  return (
    <View style={styles.row}>
      <Animated.View style={[animStyle, styles.avatarWrap, { borderColor: theme.primary, width: size + 8, height: size + 8, borderRadius: (size + 8) / 2 }]}>
        <Image source={CHIBI_IMAGES[mood]} style={{ width: size, height: size, borderRadius: size / 2 }} resizeMode="cover" />
      </Animated.View>
      {message && (
        <View style={[styles.bubble, { backgroundColor: theme.cardElevated, borderColor: theme.borderStrong }]}>
          <Text style={[styles.message, { color: theme.text }]}>{message}</Text>
          {showOutfitBadge && (
            <View style={styles.badgeRow}>
              <View style={[styles.miniPill, { backgroundColor: theme.primarySoft }]}>
                <Text style={{ fontSize: 10, fontWeight: '700', color: theme.primary }}>
                  👘 {outfit.nameVi}
                </Text>
              </View>
              <View style={[styles.miniPill, { backgroundColor: theme.secondarySoft }]}>
                <Text style={{ fontSize: 10, fontWeight: '700', color: theme.secondary }}>
                  ✨ {accessory.nameVi}
                </Text>
              </View>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatarWrap: {
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFF0F5',
    overflow: 'hidden',
  },
  bubble: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
  },
  message: { fontSize: 13.5, lineHeight: 20, fontWeight: '500' },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  miniPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
});
