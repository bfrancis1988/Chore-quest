// Small shared building blocks: headings, cards, fields, chips, steppers, notices, lock button, fog.

import { router } from 'expo-router';
import type { ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { colors, font, fonts, radius, shadow, space, touch } from '@/theme/theme';

/** Screen title. Kid screens get the Storybook ribbon: a berry banner with white lettering. */
export function Title({ children, kid = false }: { children: ReactNode; kid?: boolean }) {
  if (kid) {
    return (
      <View style={styles.ribbon}>
        <Text accessibilityRole="header" style={styles.kidTitle}>
          {children}
        </Text>
      </View>
    );
  }
  return (
    <Text accessibilityRole="header" style={styles.title}>
      {children}
    </Text>
  );
}

export function Subtitle({ children }: { children: ReactNode }) {
  return <Text style={styles.subtitle}>{children}</Text>;
}

export function Body({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.body, style]}>{children}</Text>;
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, shadow, style]}>{children}</View>;
}

/** Section heading with a small gold flourish underneath (Storybook look). */
export function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <View style={styles.sectionWrap}>
      <Text accessibilityRole="header" style={styles.section}>
        {children}
      </Text>
      <View style={styles.flourish} accessible={false}>
        <View style={styles.flourishLine} />
        <View style={styles.flourishGem} />
      </View>
    </View>
  );
}

export interface FieldProps {
  readonly label: string;
  readonly value: string;
  readonly onChangeText: (v: string) => void;
  readonly placeholder?: string;
  readonly secure?: boolean;
  readonly keyboardType?: KeyboardTypeOptions;
  readonly maxLength?: number;
  readonly autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  readonly autoComplete?: 'email' | 'password' | 'new-password' | 'off';
}

export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  secure,
  keyboardType,
  maxLength,
  autoCapitalize = 'sentences',
  autoComplete = 'off',
}: FieldProps) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.fogDark}
        secureTextEntry={secure}
        keyboardType={keyboardType}
        maxLength={maxLength}
        autoCapitalize={autoCapitalize}
        autoComplete={autoComplete}
        autoCorrect={false}
        style={styles.input}
      />
    </View>
  );
}

export interface ChipProps {
  readonly label: string;
  readonly selected: boolean;
  readonly onPress: () => void;
  readonly accessibilityLabel?: string;
  readonly icon?: string;
  readonly disabled?: boolean;
}

export function Chip({ label, selected, onPress, accessibilityLabel, icon, disabled = false }: ChipProps) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected, disabled }}
      accessibilityLabel={accessibilityLabel ?? label}
      disabled={disabled}
      onPress={onPress}
      style={[styles.chip, selected && styles.chipOn, disabled && styles.chipDisabled]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextOn]}>
        {icon ? `${icon} ` : ''}
        {label}
      </Text>
    </Pressable>
  );
}

export function ChipRow({ children }: { children: ReactNode }) {
  return <View style={styles.chipRow}>{children}</View>;
}

export interface StepperProps {
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly onChange: (v: number) => void;
  readonly disabled?: boolean;
}

export function Stepper({ label, value, min, max, onChange, disabled = false }: StepperProps) {
  return (
    <View style={styles.stepper} accessible={false}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={styles.stepperRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Decrease ${label}`}
          disabled={disabled || value <= min}
          onPress={() => onChange(Math.max(min, value - 1))}
          style={[styles.stepBtn, (disabled || value <= min) && styles.chipDisabled]}
        >
          <Text style={styles.stepText}>−</Text>
        </Pressable>
        <Text style={styles.stepValue} accessibilityLabel={`${label}: ${value}`}>
          {value}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Increase ${label}`}
          disabled={disabled || value >= max}
          onPress={() => onChange(Math.min(max, value + 1))}
          style={[styles.stepBtn, (disabled || value >= max) && styles.chipDisabled]}
        >
          <Text style={styles.stepText}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function Toggle({
  label,
  value,
  onValueChange,
  disabled,
}: {
  label: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.toggle}>
      <Text style={[styles.body, styles.flex]}>{label}</Text>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        trackColor={{ true: colors.leaf, false: colors.fog }}
      />
    </View>
  );
}

export function Notice({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warn' | 'ok' }) {
  const bg = tone === 'warn' ? colors.goldLight : tone === 'ok' ? colors.leafLight : colors.royalLight;
  return (
    <View style={[styles.notice, { backgroundColor: bg }]} accessibilityLiveRegion="polite">
      <Text style={styles.body}>{children}</Text>
    </View>
  );
}

export function TextLink({ label, onPress, accessibilityLabel }: { label: string; onPress: () => void; accessibilityLabel?: string }) {
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={accessibilityLabel ?? label} onPress={onPress} hitSlop={10} style={styles.link}>
      <Text style={styles.linkText}>{label}</Text>
    </Pressable>
  );
}

/** Lock icon in kid mode: opens the parent PIN pad. */
export function LockButton() {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Grown-ups only: enter parent PIN"
      onPress={() => router.push('/unlock')}
      hitSlop={10}
      style={({ pressed }) => [styles.lock, shadow, { opacity: pressed ? 0.8 : 1 }]}
    >
      <Text style={styles.lockIcon}>🔒</Text>
      <Text style={styles.lockText}>Grown-ups</Text>
    </Pressable>
  );
}

/** Fog over a locked map region. No price, no purchase button: kids just see it is not open yet. */
export function Fog({ label }: { label: string }) {
  return (
    <View style={[StyleSheet.absoluteFill, styles.fog]} accessible accessibilityLabel={label}>
      <Text style={styles.fogIcon}>☁️☁️</Text>
      <Text style={styles.fogText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  title: { fontSize: font.title + 2, fontFamily: fonts.display, color: colors.ink },
  ribbon: {
    alignSelf: 'center',
    backgroundColor: colors.berry,
    borderRadius: radius.sm,
    borderBottomWidth: 4,
    borderBottomColor: colors.berryDark,
    paddingHorizontal: space.xl,
    paddingVertical: space.xs,
    minWidth: '60%',
  },
  kidTitle: { fontFamily: fonts.display, fontSize: font.title, color: colors.white, textAlign: 'center' },
  subtitle: { fontSize: font.large, color: colors.inkSoft, fontFamily: fonts.body },
  body: { fontFamily: fonts.body, fontSize: font.body, color: colors.ink, lineHeight: 24 },
  sectionWrap: { marginTop: space.sm, gap: 4 },
  section: { fontSize: font.large + 2, fontFamily: fonts.display, color: colors.royalDark },
  flourish: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  flourishLine: { width: 56, height: 4, borderRadius: 2, backgroundColor: colors.gold },
  flourishGem: { width: 10, height: 10, borderRadius: 2, backgroundColor: colors.berry, transform: [{ rotate: '45deg' }] },
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: colors.parchmentEdge,
    padding: space.lg,
    gap: space.md,
  },
  field: { gap: space.xs },
  fieldLabel: { fontSize: font.body, fontFamily: fonts.bold, color: colors.ink },
  input: {
    minHeight: touch.parent,
    borderWidth: 2,
    borderColor: colors.parchmentEdge,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    fontFamily: fonts.body, fontSize: font.large,
    color: colors.ink,
    backgroundColor: colors.white,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    minHeight: 44,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: colors.parchmentEdge,
    backgroundColor: colors.white,
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: colors.royal, borderColor: colors.royalDark },
  chipDisabled: { opacity: 0.4 },
  chipText: { fontSize: font.body, color: colors.ink, fontFamily: fonts.bold },
  chipTextOn: { color: colors.white },
  stepper: { gap: space.xs },
  stepperRow: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  stepBtn: {
    width: touch.parent,
    height: touch.parent,
    borderRadius: touch.parent / 2,
    backgroundColor: colors.goldLight,
    borderWidth: 2,
    borderColor: colors.goldDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { fontSize: font.title, fontFamily: fonts.black, color: colors.ink },
  stepValue: { fontSize: font.title, fontFamily: fonts.black, color: colors.ink, minWidth: 40, textAlign: 'center' },
  toggle: { flexDirection: 'row', alignItems: 'center', minHeight: touch.parent, gap: space.md },
  notice: { borderRadius: radius.md, padding: space.md },
  link: { minHeight: 44, justifyContent: 'center' },
  linkText: { fontSize: font.body, color: colors.royal, fontFamily: fonts.bold, textDecorationLine: 'underline' },
  lock: {
    minHeight: 48,
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    backgroundColor: colors.parchment,
    borderWidth: 3,
    borderColor: colors.parchmentEdge,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockIcon: { fontFamily: fonts.body, fontSize: 20 },
  lockText: { fontFamily: fonts.display, fontSize: font.body, color: colors.royalDark },
  fog: {
    backgroundColor: 'rgba(201, 211, 220, 0.88)',
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.md,
  },
  fogIcon: { fontFamily: fonts.body, fontSize: 34 },
  fogText: { fontSize: font.body, fontFamily: fonts.heavy, color: colors.ink, textAlign: 'center' },
});
