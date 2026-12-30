// One header for every page (phase 2, layout A, owner's pick 17 Dec; docs/mockups/page-kit.png):
// picture, large title, one line of facts, ONE blue main action, then a second row for the page's
// own links and switches. On the phone the main action spans the width under the title.
// Above the phone's bar (option A, 23 Dec) the buttons move to the "+" and a round menu button: phoneTop.tsx.
// The ⋮ page menu keeps its own corner (PcFrame/TabScreen leave a gutter for it).
import { Image } from 'expo-image';
import { useContext, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { usePane, useWindowSize } from './useWindowSize';
import { homePicture } from '../settings/sharedSettings';
import { OnSheetContext, useTheme } from './appearance';
import { Button } from './controls';
import { useBarName } from './PageScroll';
import { useControlFill } from './glass';
import { PhoneMenu, PlusButton, QuietButtons, RoundButton, usePhoneNew, usePhoneTop, type Glyph } from './phoneTop';
import { usePageActions } from './pageActions';
import { TextButton } from './SectionTitle';
import { TitleRow } from './TitleRow';

export interface PageAction {
  label: string;
  onPress: () => void;
  icon?: ReactNode;
  /** Where it goes on a page above the phone's bar (option A, 23 Dec); by default under the round menu button.
   *  new: in the "+" sheet under this name; top: a round button by the title; none: the bar or the page has it already. */
  phone?: { in: 'new'; name: string; icon: Glyph } | { in: 'top' | 'menu'; icon: Glyph } | { in: 'none' };
  /** The page takes the general one of this name out of the "+" sheet and offers none itself. */
  off?: boolean;
  /** Only there: on the PC the page has it elsewhere. */
  phoneOnly?: boolean;
}

/** The phone's place for a button that leads Home: the bar has it. */
export const homeLink = (onPress: () => void): PageAction => ({ label: 'Home', onPress, phone: { in: 'none' } });

/** One part of the facts line; `warn` parts (overdue…) are red. */
export interface Fact {
  text: string;
  warn?: boolean;
}

/**
 * The facts line from counts: parts that are 0 are left out; with nothing left it says `empty`.
 * A label is one word for any count, or a [singular, plural] pair; one starting with "-" joins its number (5-day).
 */
export function facts(parts: [count: number, label: string | [string, string], warn?: boolean][], empty: string): Fact[] {
  const shown = parts
    .filter(([n]) => n > 0)
    .map(([n, label, warn]): Fact => {
      const word = typeof label === 'string' ? label : label[n === 1 ? 0 : 1];
      const text = word.startsWith('-') ? `${n}${word}` : `${n} ${word}`;
      return warn ? { text, warn } : { text };
    });
  return shown.length ? shown : [{ text: empty }];
}

/** Below this width the page is the phone's: the main action goes full width under the title. */
const PHONE_MAX = 600;

/** Below this the round buttons stand over the title: "Entertainment" needs the whole width. */
const TOOLS_OVER = 360;
/** For an action that names no icon. */
const PLAIN: Glyph = ['chevron_right', 'chevron.right'];

/** The page's picture beside its title. */
export function TitlePicture({ picture }: { picture: string }) {
  const phone = useWindowSize().width < PHONE_MAX;
  return <Image accessibilityLabel="" source={homePicture(picture)} style={phone ? styles.picPhone : styles.pic} contentFit="cover" />;
}

export function PageHeader({
  title,
  barName,
  picture,
  facts: line,
  action,
  action2,
  links: allLinks,
  tools,
  toolsOver,
  children,
}: {
  title: string;
  /** The name in the top bar once the title has scrolled away, when it says more than the title. */
  barName?: string;
  /** A home picture's file name (PERSONAL.webp…). */
  picture?: string;
  facts?: string | Fact[];
  action?: PageAction;
  /** A second main action, blue, right beside the first (Worship, Sbor: owner 20 Dec). */
  action2?: PageAction;
  /** Secondary buttons, first on the second row. */
  links?: PageAction[];
  /** On the phone and the PC's sheet, before the buttons by the title (the calendar's arrows). */
  tools?: ReactNode;
  /** The phone: the round buttons stand over the title, not beside it (the calendar has many). */
  toolsOver?: boolean;
  /** The rest of the second row: view switches and the like. */
  children?: ReactNode;
}) {
  const t = useTheme();
  const { width } = useWindowSize();
  const phone = width < PHONE_MAX;
  useBarName(barName ?? title);
  const slot = usePhoneTop();
  const column = usePane()?.kind === 'list';
  // A whole page on the PC's sheet: words as buttons, the round "+", the rest in the page's one ⋮ menu.
  const sheet = useContext(OnSheetContext) && !slot && !column;
  const [newOpen, setNewOpen] = useState(false);
  const fill = useControlFill();
  const all = [action, action2, ...(allLinks ?? [])].filter((a) => a !== undefined);
  usePhoneNew(
    all.flatMap((a) => (a.phone?.in === 'new' ? [{ name: a.phone.name, icon: a.phone.icon, onPress: a.off ? undefined : a.onPress }] : [])),
  );
  const [menuOpen, setMenuOpen] = useState(false);
  const made = all.flatMap((a) => (a.phone?.in === 'new' && !a.off ? [{ label: a.label, icon: a.phone.icon, onPress: a.onPress }] : []));
  const plus =
    made.length === 1 ? (
      <PlusButton label={made[0].label} onPress={made[0].onPress} />
    ) : made.length > 1 ? (
      <PhoneMenu plus page={title} items={made} onOpen={setNewOpen} />
    ) : null;
  const said = all.filter((a) => a.phone?.in === 'top' || (!a.phone && (a === action || a === action2)));
  const rest = (allLinks ?? []).filter((a) => !a.phoneOnly && (!a.phone || a.phone.in === 'menu'));
  usePageActions(
    title,
    sheet ? rest.map((a) => ({ label: a.label, icon: a.phone?.in === 'menu' ? a.phone.icon : PLAIN, onPress: a.onPress })) : [],
    'head',
  );
  const links = allLinks?.filter((l) => !l.phoneOnly);
  const parts = typeof line === 'string' ? [{ text: line }] : (line ?? []);
  const first = action && (
    <Button
      testID="page-action"
      label={action.label}
      icon={action.icon}
      onPress={action.onPress}
      style={action2 && phone ? { flex: 1 } : undefined}
    />
  );
  const main = action2 ? (
    <View testID="page-actions" style={[styles.actions, { gap: t.space.sm }]}>
      {first}
      <Button label={action2.label} icon={action2.icon} onPress={action2.onPress} style={phone ? { flex: 1 } : undefined} />
    </View>
  ) : (
    first
  );
  const words = (
    <View style={{ flexShrink: 1 }}>
      <Text accessibilityRole="header" style={[t.type.largeTitle, { color: t.onWall }]}>
        {title}
      </Text>
      {parts.length > 0 && (
        <Text style={[styles.facts, { color: t.onWall2 }]}>
          {parts.map((p, i) => (
            <Text key={i}>
              {i > 0 ? ', ' : ''}
              <Text style={p.warn ? { color: t.onWallDanger } : undefined}>{p.text}</Text>
            </Text>
          ))}
        </Text>
      )}
    </View>
  );
  if (slot || column) {
    const top = all.flatMap((a) => (a.phone?.in === 'top' ? [{ ...a, glyph: a.phone.icon }] : []));
    const menu = all.flatMap((a) =>
      !a.phone || a.phone.in === 'menu' ? [{ label: a.label, onPress: a.onPress, icon: a.phone?.icon ?? PLAIN }] : [],
    );
    const buttons = (tools || top.length > 0 || menu.length > 0) && (
      <QuietButtons.Provider value={column ? 'column' : 'capsule'}>
        <View testID="page-tools" style={[styles.tools, !column && [styles.capsule, { backgroundColor: fill, borderColor: t.edge }]]}>
          {tools}
          {top.map((a) => (
            <RoundButton key={a.label} label={a.label} icon={a.glyph} onPress={a.onPress} />
          ))}
          {menu.length > 0 && <PhoneMenu page={title} items={menu} onOpen={setMenuOpen} />}
        </View>
      </QuietButtons.Provider>
    );
    if (!slot) {
      const over = (menuOpen || newOpen) && { zIndex: 60 };
      return (
        <View testID="column-top" style={[{ gap: t.space.sm }, over]}>
          <View style={[styles.top, styles.columnTop, over]}>
            <View style={{ flexShrink: 1 }}>
              <TitleRow>{words}</TitleRow>
            </View>
            <View style={styles.tools}>
              {buttons}
              {plus}
            </View>
          </View>
          {children && <View style={styles.second}>{children}</View>}
        </View>
      );
    }
    // By the back button; else by the title, or over it where the window is too narrow for both.
    const over = toolsOver || width < TOOLS_OVER;
    return (
      // Over the page while the menu hangs out of it.
      <View testID="phone-top" style={[{ gap: t.space.sm }, menuOpen && { zIndex: 60 }]}>
        {slot.pill && buttons ? <View style={styles.byPill}>{buttons}</View> : null}
        {!slot.pill && over && buttons ? <View style={styles.over}>{buttons}</View> : null}
        {/* Raised only with the buttons in it: see-through, it would lie over a menu that hangs from above. */}
        <View testID="phone-title" style={[styles.top, { gap: t.space.md }, menuOpen && !slot.pill && !over && { zIndex: 60 }]}>
          <View style={[styles.title, { gap: t.space.md }]}>{words}</View>
          {!slot.pill && !over && buttons}
        </View>
        {children && <View style={styles.second}>{children}</View>}
      </View>
    );
  }
  if (sheet)
    return (
      <View testID="sheet-top" style={[{ gap: t.space.sm }, newOpen && { zIndex: 60 }]}>
        <View testID="page-top" style={[styles.top, { gap: t.space.md }, newOpen && { zIndex: 60 }]}>
          <View style={{ flexShrink: 1 }}>
            <TitleRow>{words}</TitleRow>
          </View>
          <View testID="page-actions" style={[styles.tools, styles.sheetTools]}>
            <QuietButtons.Provider value="column">{tools}</QuietButtons.Provider>
            {said.map((a) => (
              <TextButton key={a.label} label={a.label} onPress={a.onPress} />
            ))}
            {plus}
          </View>
        </View>
        {children && <View style={[styles.second, { gap: t.space.sm }]}>{children}</View>}
      </View>
    );
  return (
    <View style={{ gap: t.space.sm }}>
      <View testID="page-top" style={[styles.top, { gap: t.space.md }]}>
        <TitleRow>
          <View style={[styles.title, { gap: t.space.md }]}>
            {picture && <TitlePicture picture={picture} />}
            {words}
          </View>
        </TitleRow>
        {!phone && main}
      </View>
      {phone && main}
      {(links?.length || children) && (
        <View style={[styles.second, { gap: t.space.sm }]}>
          {links?.map((l) => (
            <Button key={l.label} label={l.label} icon={l.icon} variant="secondary" onPress={l.onPress} />
          ))}
          {children}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
  pic: { width: 60, height: 60, borderRadius: 15 },
  picPhone: { width: 48, height: 48, borderRadius: 12 },
  facts: { fontSize: 15, fontWeight: '600' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  tools: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 },
  sheetTools: { gap: 12, flexShrink: 1, flexWrap: 'wrap', justifyContent: 'flex-end' },
  capsule: { gap: 0, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth },
  columnTop: { alignItems: 'flex-start', gap: 8 },
  // The back button's row: it ends 8 px above the page's first line (PageScroll).
  byPill: { position: 'absolute', top: -52, right: 0, zIndex: 60 },
  over: { alignItems: 'flex-end', zIndex: 60 },
  second: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
});
