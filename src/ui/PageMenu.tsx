// The page menu: a ⋮ button in the top right corner of every PC page that opens a short list (owner's
// reference 2026-12-16: icon, label, a tick on the right for an option that is on, light rules between
// groups). For now it holds one option, "Stretch to full width"; more come later.
import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from './appearance';
import { setStretched, useStretched } from './pageWidth';

const icon = (web: string, ios: string) => ({ ios, android: web, web }) as never;

export function PageMenu() {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const stretched = useStretched();

  // Escape closes it, as menus do on the PC.
  useEffect(() => {
    if (!open || Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <View style={styles.anchor} pointerEvents="box-none">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Page options"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={({ hovered }: { hovered?: boolean }) => [styles.button, (hovered || open) && { backgroundColor: t.glass2 }]}
      >
        <SymbolView name={icon('more_vert', 'ellipsis')} tintColor={t.onWall} size={20} />
      </Pressable>
      {open && (
        <>
          {/* A click anywhere else closes the menu. */}
          <Pressable accessibilityLabel="Close page options" onPress={() => setOpen(false)} style={styles.scrim} />
          <View
            accessibilityRole="menu"
            style={[styles.list, { backgroundColor: t.dark ? '#2c2c2e' : '#ffffff', borderColor: t.line, shadowColor: '#000000' }]}
          >
            <Pressable
              accessibilityRole="menuitem"
              accessibilityLabel="Stretch to full width"
              accessibilityState={{ checked: stretched }}
              onPress={() => {
                setStretched(!stretched);
                setOpen(false);
              }}
              style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
                styles.item,
                hovered && { backgroundColor: t.glass2 },
                pressed && { opacity: 0.7 },
              ]}
            >
              <SymbolView name={icon('open_in_full', 'arrow.left.and.right')} tintColor={t.ink} size={17} />
              <Text numberOfLines={1} style={[styles.label, { color: t.ink }]}>
                Stretch to full width
              </Text>
              {stretched && <SymbolView name={icon('check', 'checkmark')} tintColor={t.ink} size={17} />}
            </Pressable>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  anchor: { position: 'absolute', top: 12, right: 16, zIndex: 100, alignItems: 'flex-end' },
  button: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  // Fixed to the window so a click anywhere closes the menu.
  scrim: { position: 'fixed' as 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: -1, cursor: 'default' as never },
  list: {
    marginTop: 4,
    minWidth: 230,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 5,
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 34, paddingHorizontal: 12, marginHorizontal: 5, borderRadius: 7 },
  label: { flex: 1, fontSize: 14 },
});
