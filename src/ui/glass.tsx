// Surfaces of the glass UI (plan section 3, Building blocks).
// GlassCard: glass tint; with `floating` (tab bar, sidebar, sheets, dialogs) also a real blur. Content cards
// don't blur: Apple keeps glass off the content layer, and dozens of live blurs slow scrolling. Surface: the same look without blur, for rows
// and chips inside a GlassCard. Paper: the editor's near-opaque surface. All go solid when the system asks for
// less transparency or more contrast (theme.solid).
import { BlurView } from 'expo-blur';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import { useTheme } from './appearance';

type Props = ViewProps & { children?: ReactNode; style?: StyleProp<ViewStyle> };
type CardProps = Props & { floating?: boolean };

export function GlassCard({ children, style, floating, ...rest }: CardProps) {
  const t = useTheme();
  return (
    <View
      {...rest}
      style={[
        styles.card,
        { borderRadius: t.radii.card, padding: t.space.lg, borderColor: t.solid ? t.line : t.edge },
        t.solid && { backgroundColor: t.solidCard },
        style,
      ]}
    >
      {!t.solid && (
        <>
          {floating && <BlurView testID="glass-blur" intensity={40} tint={t.dark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />}
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: t.glass }]} />
        </>
      )}
      {children}
    </View>
  );
}

export function Surface({ children, style, ...rest }: Props) {
  const t = useTheme();
  return (
    <View
      {...rest}
      style={[
        styles.surface,
        {
          borderRadius: t.radii.inner,
          backgroundColor: t.solid ? t.solidCard : t.glass2,
          borderColor: t.solid ? t.line : t.edge,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function Paper({ children, style, ...rest }: Props) {
  const t = useTheme();
  return (
    <View {...rest} style={[{ flex: 1, backgroundColor: t.solid ? t.solidCard : t.paper }, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  surface: { overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
});
