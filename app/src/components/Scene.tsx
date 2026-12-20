import type { ReactNode } from 'react';
import { Image, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { SEA_CHART_IMAGE } from '@/lib/mapArt';
import { colors, space } from '@/theme/theme';

/** Cartoon backdrop: sky, sun, green hills and a little castle. Purely decorative. */
export function Backdrop() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height="100%" viewBox="0 0 400 800" preserveAspectRatio="xMidYMax slice">
        <Rect x="0" y="0" width="400" height="800" fill={colors.sky} />
        <Circle cx="330" cy="90" r="42" fill={colors.goldLight} />
        <Circle cx="330" cy="90" r="30" fill={colors.gold} />
        {/* castle */}
        <Rect x="250" y="560" width="90" height="70" fill="#D9C7A3" />
        <Rect x="240" y="530" width="26" height="100" fill="#CDB98F" />
        <Rect x="324" y="530" width="26" height="100" fill="#CDB98F" />
        <Path d="M240 530 L253 505 L266 530 Z" fill={colors.royal} />
        <Path d="M324 530 L337 505 L350 530 Z" fill={colors.royal} />
        <Path d="M283 630 L283 600 Q295 585 307 600 L307 630 Z" fill="#8C6A3F" />
        {/* hills */}
        <Path d="M0 640 Q100 560 210 630 T400 610 L400 800 L0 800 Z" fill={colors.hill} />
        <Path d="M0 700 Q140 640 260 700 T400 690 L400 800 L0 800 Z" fill={colors.hillDark} />
      </Svg>
    </View>
  );
}

export interface SceneProps {
  readonly children: ReactNode;
  /** 'kid' = sky and hills; 'parent' = calm parchment. */
  readonly variant?: 'kid' | 'parent';
  readonly scroll?: boolean;
  readonly contentStyle?: StyleProp<ViewStyle>;
  readonly edges?: ReadonlyArray<'top' | 'bottom' | 'left' | 'right'>;
}

export function Scene({ children, variant = 'parent', scroll = true, contentStyle, edges = ['top'] }: SceneProps) {
  const bg = variant === 'kid' ? colors.sky : colors.page;
  return (
    <SafeAreaView style={[styles.root, { backgroundColor: bg }]} edges={edges}>
      {variant === 'kid' ? (
        <Backdrop />
      ) : (
        // The world map, faint, behind parent screens (Brad, Dec 20: "a little bit of background").
        <Image source={SEA_CHART_IMAGE} resizeMode="cover" style={styles.chart} accessible={false} importantForAccessibility="no-hide-descendants" />
      )}
      {scroll ? (
        <ScrollView contentContainerStyle={[styles.content, contentStyle]} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.content, styles.fill, contentStyle]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  chart: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, width: '100%', height: '100%', opacity: 0.14 },
  fill: { flex: 1 },
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl * 2 },
});
