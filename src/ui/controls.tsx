// Controls of the glass UI (plan section 3, Building blocks; values from obsidian_glass app.css).
// Press feedback: scale 0.97 over 120 ms ease-out; with Reduce Motion a dim instead of a scale.
import { useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import {
  Animated,
  Easing,
  PixelRatio,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type PressableProps,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
  useWindowDimensions,
} from 'react-native';
import { useReducedMotion, useTheme } from './appearance';

/** Adds the press feedback to any pressable. */
/** PC: what the pointer over a control looks like (Apple: pointer feedback on everything interactive). */
export const hoverStyle = (dark: boolean) =>
  (Platform.OS === 'web' ? { filter: dark ? 'brightness(1.25)' : 'brightness(0.94)' } : {}) as ViewStyle;

export function PressScale({
  children,
  style,
  disabled,
  ...rest
}: Omit<PressableProps, 'style' | 'children'> & { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const reduceMotion = useReducedMotion();
  const [v] = useState(() => new Animated.Value(1));
  const to = (value: number) =>
    Animated.timing(v, {
      toValue: value,
      duration: t.motion.press,
      easing: Easing.out(Easing.quad),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  const pressed = reduceMotion ? 0.6 : t.motion.pressScale;
  const anim = reduceMotion ? { opacity: v } : { transform: [{ scale: v }] };
  return (
    <Pressable
      {...rest}
      disabled={disabled}
      style={styles.press}
      onPressIn={(e) => {
        to(pressed);
        rest.onPressIn?.(e);
      }}
      onPressOut={(e) => {
        to(1);
        rest.onPressOut?.(e);
      }}
    >
      {({ hovered }: { hovered?: boolean }) => (
        <Animated.View style={[style, anim, disabled && { opacity: 0.45 }, hovered && !disabled && hoverStyle(t.dark)]}>
          {children}
        </Animated.View>
      )}
    </Pressable>
  );
}

export type ButtonVariant = 'primary' | 'secondary' | 'danger';

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
  icon,
  style,
  accessibilityLabel,
  testID,
}: {
  label: string;
  onPress: () => void;
  testID?: string;
  variant?: ButtonVariant;
  disabled?: boolean;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const t = useTheme();
  const bg = variant === 'primary' ? t.fill : t.solid ? t.solidCard : t.glass2;
  const color = variant === 'primary' ? '#ffffff' : variant === 'danger' ? t.danger : t.ink;
  return (
    <PressScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.button,
        {
          backgroundColor: bg,
          borderRadius: t.radii.pill,
          minHeight: Platform.OS === 'web' ? 38 : 44,
          borderColor: variant === 'primary' ? 'transparent' : t.line,
        },
        style,
      ]}
    >
      {icon}
      <Text style={[styles.buttonText, { color }]}>{label}</Text>
    </PressScale>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  accessibilityLabel,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  const t = useTheme();
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={[
        styles.chip,
        {
          borderRadius: t.radii.pill,
          backgroundColor: selected ? t.fill : t.solid ? t.solidCard : t.glass2,
          borderColor: selected ? 'transparent' : t.line,
        },
      ]}
    >
      <Text style={[styles.chipText, { color: selected ? t.onFill : t.ink }]}>{label}</Text>
    </PressScale>
  );
}

/**
 * Up to 3 short options. At very large text sizes the options stack, so a label never wraps onto a
 * second line on its own (the old app's "Done" problem).
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
  size = 'regular',
  tone = 'accent',
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  accessibilityLabel?: string;
  /** small: for a header or a toolbar */
  size?: 'regular' | 'small';
  /** plain: the chosen option is a white pill with dark text (the Calendar's toolbar). */
  tone?: 'accent' | 'plain';
}) {
  const t = useTheme();
  const plain = tone === 'plain';
  const stacked = PixelRatio.getFontScale() > 1.35;
  const narrow = useWindowDimensions().width < 360; // four options fit the smallest phones
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.segment,
        stacked && styles.segmentStacked,
        {
          borderRadius: stacked ? t.radii.inner : t.radii.pill,
          backgroundColor: t.solid ? t.solidCard : t.glass2,
          borderColor: t.line,
        },
      ]}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected: on, checked: on }}
            aria-checked={on}
            accessibilityLabel={o.label}
            onPress={() => onChange(o.value)}
            style={[
              styles.segItem,
              narrow && styles.segItemNarrow,
              size === 'small' && styles.segItemSmall,
              { borderRadius: stacked ? t.radii.field : t.radii.pill },
              on && { backgroundColor: plain ? PLAIN_ON : t.fill },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[styles.segText, size === 'small' && styles.segTextSmall, { color: on ? (plain ? t.onLight : t.onFill) : t.ink }]}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Text input: glass fill, field radius, and a 3 px focus ring in the accent at 25 %. */
export function TextField({
  style,
  containerStyle,
  onFocus,
  onBlur,
  ref,
  ...rest
}: TextInputProps & { containerStyle?: StyleProp<ViewStyle>; ref?: Ref<ComponentRef<typeof TextInput>> }) {
  const t = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View
      style={[
        styles.fieldRing,
        { borderRadius: t.radii.field + 3, borderColor: focused ? withAlpha(t.fill, 0.25) : 'transparent' },
        containerStyle,
      ]}
    >
      <TextInput
        ref={ref}
        placeholderTextColor={t.mute}
        {...rest}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[
          styles.field,
          {
            color: t.ink,
            borderRadius: t.radii.field,
            backgroundColor: t.solid ? t.solidCard : t.field,
            borderColor: focused ? t.fill : t.line,
          },
          style,
        ]}
      />
    </View>
  );
}

/** A row inside a GlassCard: title, optional subtitle, optional trailing content; min height 48. */
export function ListRow({
  title,
  subtitle,
  trailing,
  onPress,
  selected,
  last,
  accessibilityLabel,
}: {
  title: string;
  subtitle?: string;
  trailing?: ReactNode;
  onPress?: () => void;
  selected?: boolean;
  last?: boolean;
  accessibilityLabel?: string;
}) {
  const t = useTheme();
  const body = (
    <View
      style={[
        styles.row,
        !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.line },
        selected && { backgroundColor: t.solid ? t.line : t.glass2, borderRadius: t.radii.inner },
      ]}
    >
      <View style={styles.rowText}>
        <Text numberOfLines={1} style={[styles.rowTitle, { color: t.ink }]}>
          {title}
        </Text>
        {subtitle ? (
          <Text numberOfLines={1} style={[styles.rowSub, { color: t.mute }]}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailing}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={({ pressed }) => pressed && { opacity: 0.6 }}
    >
      {body}
    </Pressable>
  );
}

/** '#rrggbb' + alpha → 'rgba(r,g,b,a)' */
/** A chosen "plain" segment or chip: a white pill. */
export const PLAIN_ON = '#ffffff';

export function withAlpha(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 18,
    borderWidth: StyleSheet.hairlineWidth,
  },
  buttonText: { fontSize: 16, fontWeight: '600' },
  press: { maxWidth: '100%' }, // a long label wraps instead of leaving the screen
  chip: {
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: 32,
    justifyContent: 'center',
  },
  chipText: { fontSize: 14, fontWeight: '500' },
  segment: { flexDirection: 'row', padding: 3, borderWidth: StyleSheet.hairlineWidth, alignSelf: 'flex-start' },
  segmentStacked: { flexDirection: 'column', alignSelf: 'stretch' },
  segItem: { paddingVertical: 8, paddingHorizontal: 18, minHeight: 38, justifyContent: 'center', alignItems: 'center' },
  segItemNarrow: { paddingHorizontal: 9 },
  segItemSmall: { paddingVertical: 4, paddingHorizontal: 12, minHeight: 30 },
  segTextSmall: { fontSize: 13 },
  segText: { fontSize: 15, fontWeight: '600' },
  fieldRing: { borderWidth: 3, margin: -3 },
  field: {
    fontSize: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 44,
    borderWidth: StyleSheet.hairlineWidth,
  },
  row: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 4,
  },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 16 },
  rowSub: { fontSize: 13 },
});
