import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

export const colors = {
  bg: '#0e0f12',
  card: '#1a1c22',
  border: '#2a2d36',
  text: '#f2f3f5',
  muted: '#9aa0ad',
  green: '#2ecc71',
  red: '#e74c3c',
  yellow: '#f1c40f',
  blue: '#3d8bfd',
};

export function Screen({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  if (!scroll) return <View style={styles.screen}>{children}</View>;
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.screenContent} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

export function Title({ children }: { children: ReactNode }) {
  return <Text style={styles.title}>{children}</Text>;
}

export function Help({ children }: { children: ReactNode }) {
  return <Text style={styles.help}>{children}</Text>;
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Label({ children }: { children: ReactNode }) {
  return <Text style={styles.label}>{children}</Text>;
}

export function Value({ children, color }: { children: ReactNode; color?: string }) {
  return <Text style={[styles.value, color ? { color } : null]}>{children}</Text>;
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.row, style]}>{children}</View>;
}

export function Button({
  title,
  onPress,
  color = colors.blue,
  disabled,
  small,
}: {
  title: string;
  onPress: () => void;
  color?: string;
  disabled?: boolean;
  small?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: color, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 },
      ]}
    >
      <Text style={[styles.buttonText, small && styles.buttonTextSmall]}>{title}</Text>
    </Pressable>
  );
}

/** Tal med − / + knapper. */
export function Stepper({
  label,
  value,
  step,
  min,
  max,
  decimals = 0,
  unit = '',
  onChange,
}: {
  label: string;
  value: number;
  step: number;
  min: number;
  max: number;
  decimals?: number;
  unit?: string;
  onChange: (v: number) => void;
}) {
  const set = (v: number) => onChange(Math.min(max, Math.max(min, Number(v.toFixed(decimals + 2)))));
  return (
    <Row style={styles.stepper}>
      <Text style={styles.stepperLabel}>{label}</Text>
      <Button small title="−" onPress={() => set(value - step)} color={colors.border} />
      <Text style={styles.stepperValue}>
        {value.toFixed(decimals)}
        {unit}
      </Text>
      <Button small title="+" onPress={() => set(value + step)} color={colors.border} />
    </Row>
  );
}

/** Vælg én af flere muligheder. */
export function Chips<T extends string | number>({
  options,
  value,
  onChange,
  format = (v) => String(v),
}: {
  options: T[];
  value: T | null;
  onChange: (v: T) => void;
  format?: (v: T) => string;
}) {
  return (
    <View style={styles.chips}>
      {options.map((o) => (
        <Pressable
          key={String(o)}
          onPress={() => onChange(o)}
          style={[styles.chip, value === o && { backgroundColor: colors.blue, borderColor: colors.blue }]}
        >
          <Text style={styles.chipText}>{format(o)}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function formatMeters(d: number | null): string {
  if (d === null) return '–';
  return d < 10 ? `${d.toFixed(1)} m` : `${Math.round(d)} m`;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  screenContent: { padding: 16, paddingBottom: 40, gap: 12 },
  title: { color: colors.text, fontSize: 22, fontWeight: '700' },
  help: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  card: { backgroundColor: colors.card, borderRadius: 12, padding: 14, gap: 8, borderWidth: 1, borderColor: colors.border },
  label: { color: colors.muted, fontSize: 13 },
  value: { color: colors.text, fontSize: 16, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  button: { paddingVertical: 12, paddingHorizontal: 16, borderRadius: 10, alignItems: 'center' },
  buttonSmall: { paddingVertical: 6, paddingHorizontal: 14, minWidth: 44 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  buttonTextSmall: { fontSize: 18 },
  stepper: { justifyContent: 'space-between', flexWrap: 'nowrap' },
  stepperLabel: { color: colors.text, fontSize: 15, flex: 1 },
  stepperValue: { color: colors.text, fontSize: 16, fontWeight: '700', minWidth: 70, textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.border },
  chipText: { color: colors.text, fontSize: 14 },
});
