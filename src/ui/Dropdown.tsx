// A pill that opens a short list under it (owner's Tasks mockup 2026-12-14: "All projects ▾",
// "Any priority ▾"). The chosen item is ticked; picking one closes the list.
import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { OnCard, useControlFill } from './glass';
import { PressScale, TextField } from './controls';
import { tapSlop } from './tapSlop';
import { TOUCH } from './touch';
import { useTheme } from './useTheme';
import { rowPress } from './press';
import { useGrowFrom } from './motion';
import { useStripRoom } from './FilterStrip';
import { useCloseOnLeave } from './useCloseOnLeave';
import { pageZoom, useRealWindowSize } from './useWindowSize';

/** Room kept between an open list and the window's edge. */
const EDGE = 16;
/** One row of the list. */
/** A line of the list; a finger needs 44. */
const itemHeight = () => (TOUCH ? 44 : 34);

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
  search,
}: {
  label: string;
  /** Drawn as a chosen (blue) pill: a filter is on. */
  active: boolean;
  items: DropdownItem<V>[];
  value: V;
  onChange: (v: V) => void;
  /** 'radio' for a plain one-of choice (priority). */
  role?: 'button' | 'radio';
  width?: number;
  /** With a search field (its label): the list opens inside the page, not over it, and scrolls (routines, owner 20 Dec). */
  search?: string;
}) {
  const t = useTheme();
  const fill = useControlFill();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const grow = useGrowFrom(open && !search);
  const box = useRef<ComponentRef<typeof View>>(null);
  const win = useRealWindowSize();
  const [left, setLeft] = useState(0);
  // A pill near the right edge: its list moves left as far as it takes to stay in the window.
  const toggle = () => {
    const x = (box.current as unknown as Partial<HTMLElement> | null)?.getBoundingClientRect?.().left;
    if (x !== undefined) setLeft(Math.min(0, win.width - EDGE - width - x / pageZoom()));
    setOpen(!open);
  };
  // The list took the focus with it: the keyboard goes on from the pill.
  const close = (refocus: boolean) => {
    setOpen(false);
    setQuery('');
    if (refocus && Platform.OS === 'web') {
      (box.current as unknown as HTMLElement | null)?.querySelector<HTMLElement>('[role=button],button')?.focus({ preventScroll: true });
    }
  };
  useCloseOnLeave(open, box, close);
  useStripRoom((open || grow.there) && !search ? items.length * itemHeight() + 32 : 0);
  const q = query.trim().toLocaleLowerCase();
  const shown = q ? items.filter((it) => it.label.toLocaleLowerCase().includes(q)) : items;
  return (
    <View ref={box} style={{ zIndex: open || grow.leaving ? 50 : 1 }}>
      <PressScale
        accessibilityRole="button"
        accessibilityLabel={`${label} ▾`}
        accessibilityState={{ selected: active, expanded: open }}
        hitSlop={tapSlop(32)}
        onPress={toggle}
        style={[styles.pill, { backgroundColor: active ? t.fill : fill, borderColor: active ? 'transparent' : t.line }]}
      >
        <Text numberOfLines={1} style={[styles.pillText, { color: active ? t.onFill : t.ink }]}>
          {label}
        </Text>
        <Text style={{ color: active ? t.onFill : t.ink, fontSize: 11 }}>▼</Text>
      </PressScale>
      {(open || grow.there) && (
        <View
          testID="dropdown-list"
          aria-hidden={grow.leaving || undefined}
          pointerEvents={grow.leaving ? 'none' : 'auto'}
          style={[
            search ? styles.inline : styles.list,
            search ? null : { width, left },
            { backgroundColor: t.menu, borderColor: t.line, shadowColor: t.shadow },
            !search && grow.from(`${40 - left}px`, '-20px'),
          ]}
        >
          {search && (
            <OnCard>
              <TextField
                accessibilityLabel={search}
                placeholder={search}
                value={query}
                onChangeText={setQuery}
                autoCapitalize="none"
                style={{ marginHorizontal: 6, marginBottom: 4 }}
              />
            </OnCard>
          )}
          <ScrollView style={search ? { maxHeight: 280 } : undefined} keyboardShouldPersistTaps="handled" nestedScrollEnabled>
            {search && !shown.length && <Text style={{ color: t.mute, padding: 10 }}>No routine matches.</Text>}
            {shown.map((it) => {
              const chosen = it.value === value;
              return (
                <Pressable
                  key={it.value}
                  accessibilityRole={role}
                  accessibilityLabel={it.a11y ?? it.label}
                  accessibilityState={role === 'radio' ? { checked: chosen, selected: chosen } : { selected: chosen }}
                  onPress={() => {
                    onChange(it.value);
                    close(true);
                  }}
                  style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                    styles.item,
                    { minHeight: itemHeight() },
                    chosen && { backgroundColor: t.fill },
                    !chosen && hovered && { backgroundColor: t.glass2 },
                    rowPress(pressed, 0),
                  ]}
                >
                  {it.icon}
                  <Text numberOfLines={1} style={{ flex: 1, fontSize: 14, color: chosen ? t.onFill : t.ink }}>
                    {it.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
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
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 4,
    shadowOpacity: 0.25,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  inline: { marginTop: 6, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, paddingVertical: 6, minWidth: 240 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    marginHorizontal: 4,
    borderRadius: 6,
  },
});
