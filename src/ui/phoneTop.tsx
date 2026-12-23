// The top of a page on the phone (option A, owner 23 Dec 2026; docs/mockups/phone-tops): title and one row. What the
// page makes is offered by the round "+" beside the bar, rare actions stand under a round menu button.
// The frame that draws the bar (PcFrame, the tabs) gives a slot; without one (the PC, the phone app) nothing changes.
import { SymbolView } from 'expo-symbols';
import { createContext, useContext, useEffect, useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from './appearance';
import { useControlFill } from './glass';
import { useGrowFrom } from './motion';
import { rowPress, shrink } from './press';
import { Pressable } from './Pressable';
import { useCloseOnLeave } from './useCloseOnLeave';

/** [web/Android Material name, iOS SF Symbol name] */
export type Glyph = [web: string, ios: string];

/** One thing a page makes. The name of a general one (Task, Event, Note) takes its place in the "+" sheet. */
export interface PhoneNew {
  name: string;
  icon: Glyph;
  /** None: this page takes the general one away (a locked private folder must not make a readable note). */
  onPress?: () => void;
}

/** What the open page makes: the page offers it, the "+" sheet reads it when it opens. */
export interface Made {
  offer: (items: PhoneNew[]) => void;
  read: () => PhoneNew[];
}

export function newMade(): Made {
  let items: PhoneNew[] = [];
  return { offer: (x) => void (items = x), read: () => items };
}

export interface PhoneSlot {
  made: Made;
  /** The frame has a back button over the page's first row. */
  pill: boolean;
}

export const PhoneTopSlot = createContext<PhoneSlot | null>(null);

/** The slot on a page above the phone's bar, else null. */
export const usePhoneTop = () => useContext(PhoneTopSlot);

/** For a frame: the slot for its page, and what its "+" reads. */
export function usePhonePage(pill: boolean): { slot: PhoneSlot; made: Made } {
  const [slots] = useState(() => {
    const made = newMade();
    return { made, yes: { made, pill: true }, no: { made, pill: false } };
  });
  return { slot: pill ? slots.yes : slots.no, made: slots.made };
}

/** Offers what the page makes to the "+". Kept up to date on every render, so the newest handler is called. */
export function usePhoneNew(items: PhoneNew[]) {
  const made = useContext(PhoneTopSlot)?.made;
  useEffect(() => {
    made?.offer(items);
  });
  useEffect(() => () => made?.offer([]), [made]);
}

export const symbol = ([web, ios]: Glyph) => ({ ios, android: web, web }) as never;

/** Buttons that share one capsule (the phone) or stand on the sheet (a list column of the PC) draw no circle of their own. */
export const QuietButtons = createContext<'capsule' | 'column' | null>(null);

/** A round 44 px button at the top of a phone page. */
export function RoundButton({ label, icon, onPress, expanded }: { label: string; icon: Glyph; onPress: () => void; expanded?: boolean }) {
  const t = useTheme();
  const fill = useControlFill();
  const quiet = useContext(QuietButtons);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={expanded === undefined ? undefined : { expanded }}
      onPress={onPress}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.round,
        quiet ? styles.quiet : { backgroundColor: fill, borderColor: t.edge },
        quiet === 'column' && styles.small,
        quiet === 'column' && hovered && { backgroundColor: t.glass2 },
        shrink(pressed),
      ]}
    >
      <SymbolView name={symbol(icon)} tintColor={t.ink} size={22} />
    </Pressable>
  );
}

export interface PhoneMenuItem {
  label: string;
  icon: Glyph;
  onPress: () => void;
  danger?: boolean;
  checked?: boolean;
}

/** The blue "+" of a list column: the one filled button of the page. */
export function PlusButton({ label, onPress, expanded }: { label: string; onPress: () => void; expanded?: boolean }) {
  const t = useTheme();
  return (
    <Pressable
      testID="page-action"
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={expanded === undefined ? undefined : { expanded }}
      onPress={onPress}
      style={({ pressed }) => [styles.round, styles.small, styles.quiet, { backgroundColor: t.fill }, shrink(pressed)]}
    >
      <SymbolView name={symbol(['add', 'plus'])} tintColor={t.onFill} size={22} />
    </Pressable>
  );
}

/** The page's rare actions, in a list under a round button. */
export function PhoneMenu({
  page,
  items,
  onOpen,
  plus,
}: {
  page: string;
  items: PhoneMenuItem[];
  onOpen: (open: boolean) => void;
  /** Opened by the blue "+" instead: what the page makes, when it makes more than one thing. */
  plus?: boolean;
}) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const grow = useGrowFrom(open);
  const box = useRef<ComponentRef<typeof View>>(null);
  const show = (on: boolean) => {
    setOpen(on);
    onOpen(on);
  };
  useCloseOnLeave(open, box, () => show(false));
  return (
    <View ref={box}>
      {plus ? (
        <PlusButton label={`New in ${page}`} expanded={open} onPress={() => show(!open)} />
      ) : (
        <RoundButton label={`More for ${page}`} icon={['more_horiz', 'ellipsis']} expanded={open} onPress={() => show(!open)} />
      )}
      {grow.there && (
        <View
          accessibilityRole="menu"
          aria-hidden={grow.leaving || undefined}
          pointerEvents={grow.leaving ? 'none' : 'auto'}
          style={[
            styles.menu,
            { backgroundColor: t.menu, borderColor: t.line, shadowColor: t.shadow },
            grow.from('calc(100% - 22px)', '-26px'),
          ]}
        >
          {items.map((x) => (
            <Pressable
              key={x.label}
              accessibilityRole="menuitem"
              accessibilityLabel={x.label}
              onPress={() => {
                show(false);
                x.onPress();
              }}
              style={({ pressed }) => [styles.item, rowPress(pressed, 0)]}
            >
              <SymbolView name={symbol(x.icon)} tintColor={x.danger ? t.danger : t.link} size={20} />
              <Text style={[styles.itemText, { color: x.danger ? t.danger : t.ink }]}>{x.label}</Text>
              {x.checked && <SymbolView name={symbol(['check', 'checkmark'])} tintColor={t.link} size={18} />}
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
  quiet: { borderWidth: 0 },
  small: { width: 36, height: 36, borderRadius: 999 },
  menu: {
    position: 'absolute',
    top: 50,
    right: 0,
    width: 220,
    padding: 4,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    shadowOpacity: 0.25,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
    maxHeight: 'calc(100dvh - 140px)' as never,
    overflowY: 'auto' as never,
  },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46, paddingHorizontal: 12, borderRadius: 12 },
  itemText: { fontSize: 16, flexShrink: 1 },
});
