// Surfaces (A3 Gallery, 22 Dec 2026; DESIGN.md). GlassCard: a solid card; with `floating` (tab bar, sidebar,
// back pill) glass with a real blur. Glass stays off the content layer, as Apple keeps it: text reads the same
// over any photo, and dozens of live blurs slow scrolling. Surface: a filled row or tile inside a card. Paper:
// the editor's surface. Bars go solid too when the system asks for less transparency or more contrast (theme.solid).
import { BlurView } from 'expo-blur';
import { createContext, useContext, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import { OnSheetContext, useTheme } from './appearance';

type Props = ViewProps & { children?: ReactNode; style?: StyleProp<ViewStyle> };
type CardProps = Props & { floating?: boolean };

const OnCardContext = createContext(false);

/** What is inside sits on a card (or a page of paper), not straight on the wallpaper. */
export const OnCard = ({ children }: { children?: ReactNode }) => <OnCardContext.Provider value>{children}</OnCardContext.Provider>;

/** Inside a card, or on the PC's sheet. */
export const useOnCard = () => useContext(OnCardContext);

/** The background of a button, chip or field: a fill on a card, the page's own control colour on the wallpaper. */
export function useControlFill(): string {
  const t = useTheme();
  return useContext(OnCardContext) ? t.glass2 : t.control;
}

export function GlassCard({ children, style, floating, ...rest }: CardProps) {
  const t = useTheme();
  const glass = floating && !t.solid;
  // On the PC's sheet a card is only a group of its lines: no box in a box.
  const flat = useContext(OnSheetContext) && !floating;
  return (
    <View
      {...rest}
      style={[
        styles.card,
        { borderRadius: t.radii.card, padding: t.space.lg, borderColor: t.solid ? t.line : t.edge },
        !glass && { backgroundColor: t.solidCard },
        flat && styles.flat,
        style,
        flat && styles.noBox,
      ]}
    >
      {glass && (
        <>
          <BlurView testID="glass-blur" intensity={40} tint={t.dark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: t.glass }]} />
        </>
      )}
      <OnCard>{children}</OnCard>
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
        { borderRadius: t.radii.inner, backgroundColor: t.glass2, borderColor: t.solid ? t.line : 'transparent' },
        style,
      ]}
    >
      <OnCard>{children}</OnCard>
    </View>
  );
}

export function Paper({ children, style, ...rest }: Props) {
  const t = useTheme();
  return (
    <View {...rest} style={[{ flex: 1, backgroundColor: t.paper }, style]}>
      <OnCard>{children}</OnCard>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  flat: { padding: 0, paddingVertical: 8 },
  noBox: { backgroundColor: 'transparent', borderWidth: 0, overflow: 'visible', paddingHorizontal: 0 },
  surface: { overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
});
