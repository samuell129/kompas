// A pill that opens a short list under it (owner's Tasks mockup 2026-12-14: "All projects ▾",
// "Any priority ▾"). The chosen item is ticked; picking one closes the list.
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { PLAIN_ON, PressScale } from './controls';
import { useTheme } from './useTheme';

export interface DropdownItem<V extends string> {
  value: V;
  label: string;
  /** What a screen reader says for the item; defaults to the label. */
  a11y?: string;
  icon?: ReactNode;
}

export function Dropdown<V extends string>({
  label,
  active,
  items,
  value,
  onChange,
  role = 'button',
  width = 240,
}: {
  label: string;
  /** Drawn as a chosen (white) pill: a filter is on. */
  active: boolean;
  items: DropdownItem<V>[];
  value: V;
  onChange: (v: V) => void;
  /** 'radio' for a plain one-of choice (priority). */
  role?: 'button' | 'radio';
  width?: number;
}) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const on = active || open;
  return (
    <View style={{ zIndex: open ? 50 : 1 }}>
      <PressScale
        accessibilityRole="button"
        accessibilityLabel={`${label} ▾`}
        accessibilityState={{ selected: active, expanded: open }}
        onPress={() => setOpen(!open)}
        style={[
          styles.pill,
          { backgroundColor: on ? PLAIN_ON : t.solid ? t.solidCard : t.glass2, borderColor: on ? 'transparent' : t.line },
        ]}
      >
        <Text numberOfLines={1} style={[styles.pillText, { color: on ? '#1d1d1f' : t.ink }]}>
          {label}
        </Text>
        <Text style={{ color: on ? '#1d1d1f' : t.ink, fontSize: 10 }}>▼</Text>
      </PressScale>
      {open && (
        <View
          style={[styles.list, { width, backgroundColor: t.dark ? '#2c2c2e' : '#ffffff', borderColor: t.line, shadowColor: '#000000' }]}
        >
          {items.map((it) => {
            const chosen = it.value === value;
            return (
              <Pressable
                key={it.value}
                accessibilityRole={role}
                accessibilityLabel={it.a11y ?? it.label}
                accessibilityState={role === 'radio' ? { checked: chosen, selected: chosen } : { selected: chosen }}
                onPress={() => {
                  onChange(it.value);
                  setOpen(false);
                }}
                style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                  styles.item,
                  chosen && { backgroundColor: t.fill },
                  !chosen && hovered && { backgroundColor: t.glass2 },
                  pressed && { opacity: 0.7 },
                ]}
              >
                {it.icon}
                <Text numberOfLines={1} style={{ flex: 1, fontSize: 14, color: chosen ? '#ffffff' : t.ink }}>
                  {it.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 13,
    minHeight: 32,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    maxWidth: 260,
  },
  pillText: { fontSize: 14, fontWeight: '600', flexShrink: 1 },
  list: {
    position: 'absolute',
    top: 36,
    left: 0,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 4,
    shadowOpacity: 0.25,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 34, paddingHorizontal: 12, marginHorizontal: 4, borderRadius: 6 },
});
