// The top bar as in iOS 26 (owner's recording, 22 Dec 2026): at rest there is none, only the back button
// over the page. The page scrolls under a clear, blurred top, and once its large title is gone its name
// fades in at the centre.
// A page scrolls in <PageScroll>; the frame around it (PcFrame, TabScreen) draws the bar with usePageBar.
// Pages that do not scroll as a whole (a note, Notes' two columns) keep the back button on a row of its own.
import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState, type ComponentProps, type ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { usePane, useWindowSize } from './useWindowSize';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { OnSheetContext, useReducedMotion, useTheme } from './appearance';
import { OnCard } from './glass';
import { PAGE_MAX } from './pageWidth';
import { Wallpaper } from './Wallpaper';
import { PHONE_BAR_ROOM, usePhoneLift } from './phoneRoom';
import { usePhoneTop } from './phoneTop';
import { useWebAppInsets } from './webAppInsets';
import { MENU_GUTTER } from './PageMenu';
import { SCROLL_BAR } from './scrollBar';

const ROW = 44; // the back button's height
const FADE = 18; // how far below the button's row the blur runs out
/** Scrolled this far, the large title has gone under the bar. */
const TITLE_GONE = 44;

interface Slot {
  /** Room the page leaves at its top for the status bar and the back button. */
  inset: number;
  /** PC: the page scrolls at the window's edge and leaves the ⋮ button's strip free itself. */
  wide: boolean;
  /** Drawn first in the page: a title the page does not draw itself. */
  lead: ReactNode;
  attach: () => () => void;
  rename: (name: string) => void;
  move: (y: number) => void;
  /** The page is white to its edges, so the bar is too. */
  paint: (plain: boolean) => void;
}
const PageBarSlot = createContext<Slot | null>(null);

/** Tells the bar the page's name (PageHeader does it for every page that has one). */
export function useBarName(name: string | undefined) {
  const rename = useContext(PageBarSlot)?.rename;
  useLayoutEffect(() => {
    if (name !== undefined) rename?.(name);
  }, [name, rename]);
}

const topPadding = (s: ViewStyle | null | undefined) => Number(s?.paddingTop ?? s?.paddingVertical ?? s?.padding ?? 0);
const footPadding = (s: ViewStyle | null | undefined) => Number(s?.paddingBottom ?? s?.paddingVertical ?? s?.padding ?? 0);

// The bar's room is always kept, so a long page and a short one are the same width (owner, 23 Dec).
const atEdge = { paddingRight: MENU_GUTTER - SCROLL_BAR, scrollbarGutter: 'stable' } as object;

/** The ScrollView of a whole page. `title`: the name of the thing shown, for a page without a PageHeader. */
export function PageScroll({
  title,
  plain,
  contentContainerStyle,
  onScroll,
  children,
  style,
  ...rest
}: ComponentProps<typeof ScrollView> & {
  title?: string;
  /** On the phone: one thing to read (a recipe, a song) on plain white, its cards without a box. */
  plain?: boolean;
}) {
  const t = useTheme();
  const slot = useContext(PageBarSlot);
  const white = !!plain && !!slot && !slot.wide;
  const paint = slot?.paint;
  useLayoutEffect(() => {
    if (!white) return;
    paint?.(true);
    return () => paint?.(false);
  }, [white, paint]);
  const lift = usePhoneLift();
  // The "+" above the bar: the page's last row scrolls clear of it too.
  const own = footPadding(StyleSheet.flatten(contentContainerStyle));
  const room = Math.max(own, usePhoneTop() ? PHONE_BAR_ROOM : 0) + lift;
  const foot = room > own && { paddingBottom: room };
  const attach = slot?.attach;
  useLayoutEffect(() => attach?.(), [attach]);
  useBarName(title);
  const pane = usePane();
  if (pane)
    return (
      <ScrollView
        {...rest}
        style={[style, { scrollbarGutter: 'stable' } as object]}
        contentContainerStyle={[contentContainerStyle, pane.kind === 'list' ? styles.listPane : styles.detailPane]}
        onScroll={onScroll}
      >
        {children}
      </ScrollView>
    );
  if (!slot)
    return (
      <ScrollView {...rest} style={style} contentContainerStyle={[contentContainerStyle, foot]} onScroll={onScroll}>
        {children}
      </ScrollView>
    );
  return (
    <ScrollView
      {...rest}
      // Tab and "find on page" stop below the bar, not behind it.
      style={[style, { scrollPaddingTop: slot.inset } as object, slot.wide && atEdge, white && { backgroundColor: t.solidCard }]}
      contentContainerStyle={[
        contentContainerStyle,
        foot,
        { paddingTop: slot.inset + Math.max(16, topPadding(StyleSheet.flatten(contentContainerStyle))) },
      ]}
      scrollEventThrottle={16}
      onScroll={(e) => {
        slot.move(e.nativeEvent.contentOffset.y);
        onScroll?.(e);
      }}
    >
      {slot.lead}
      {white ? (
        <OnSheetContext.Provider value>
          <OnCard>{children}</OnCard>
        </OnSheetContext.Provider>
      ) : (
        children
      )}
    </ScrollView>
  );
}

/**
 * The bar of one screen. `attached` is true while the page scrolls in a PageScroll: the frame then draws
 * `bar` over the page, and no title row and no safe area at the top of its own. Web only: the phone app
 * has the system's own bar.
 */
export function usePageBar({ wide, pill, name, lead }: { wide: boolean; pill: ReactNode; name: string; lead?: ReactNode }) {
  const insets = useContext(SafeAreaInsetsContext);
  const top = (insets?.top ?? 0) + useWebAppInsets().top;
  const [attached, setAttached] = useState(false);
  const [own, setOwn] = useState('');
  const [under, setUnder] = useState(false);
  const [gone, setGone] = useState(false);
  const [plain, paint] = useState(false);
  const attach = useCallback(() => {
    setAttached(true);
    return () => {
      setAttached(false);
      setUnder(false);
      setGone(false);
      setOwn('');
    };
  }, []);
  const move = useCallback((y: number) => {
    setUnder(y > 2);
    setGone(y > TITLE_GONE);
  }, []);
  const rowTop = top + (wide ? 12 : 6);
  const inset = pill ? rowTop + ROW - 8 : top;
  const slot = useMemo<Slot>(
    () => ({ inset, wide, lead: lead ?? null, attach, rename: setOwn, move, paint }),
    [inset, wide, lead, attach, move],
  );
  return {
    attached,
    /** Where the back button's row starts. */
    rowTop,
    slot: Platform.OS === 'web' ? slot : null,
    bar: attached ? (
      <TopBar rowTop={rowTop} pill={pill} title={own.trim() || name} under={under} gone={gone} wide={wide} plain={plain} />
    ) : null,
  };
}

export const PageBarProvider = PageBarSlot.Provider;

// The bar thins out downwards, so the page fades away with no edge.
const MASK = 'linear-gradient(to bottom, #000 60%, transparent)';
const masked = { maskImage: MASK, WebkitMaskImage: MASK } as object;
const blur = { backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)' } as object;

function TopBar({
  rowTop,
  pill,
  title,
  under,
  gone,
  wide,
  plain,
}: {
  rowTop: number;
  pill: ReactNode;
  title: string;
  under: boolean;
  gone: boolean;
  wide: boolean;
  plain: boolean;
}) {
  const t = useTheme();
  const { height } = useWindowSize();
  const onSheet = useContext(OnSheetContext) || plain;
  const ease = { transitionProperty: 'opacity', transitionDuration: useReducedMotion() ? '0ms' : '200ms' } as object;
  const fade = [styles.fade, { height: rowTop + ROW + (t.solid ? 4 : FADE) }, !t.solid && masked, ease];
  return (
    <View style={[styles.bar, { height: rowTop + ROW, right: wide ? MENU_GUTTER : 0 }]}>
      {/* The page blurs, and the wallpaper itself covers most of it: a tint would show as a strip on a photo.
          Side by side, since a blur inside a masked view cannot see the page. Less transparency: no page behind. */}
      {!t.solid && <View testID="bar-blur" pointerEvents="none" style={[fade, blur, { opacity: under ? 1 : 0 }]} />}
      <View testID="bar-fade" pointerEvents="none" style={[fade, { opacity: under ? 1 : 0 }]}>
        {/* As tall as the window, so the picture lines up with the one behind the page. */}
        <View style={[{ height, opacity: t.solid ? 1 : 0.85 }, onSheet && { backgroundColor: t.solidCard }]}>
          {!onSheet && <Wallpaper />}
        </View>
      </View>
      <View style={[styles.row, { marginTop: rowTop }]}>
        {pill}
        {/* The page's heading already says it to a screen reader. */}
        <Text
          testID="bar-title"
          aria-hidden
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          numberOfLines={1}
          style={[styles.title, { color: t.onWall }, ease, { opacity: gone ? 1 : 0 }]}
        >
          {title}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // The columns of the PC's sheet. The detail starts under the ⋯ button's row and keeps a line's length readable.
  listPane: { paddingTop: 16, paddingLeft: 16, paddingRight: 16 - SCROLL_BAR / 2, paddingBottom: 32 },
  detailPane: {
    paddingTop: 56,
    paddingHorizontal: 52,
    paddingBottom: 48,
    maxWidth: 'var(--kompas-column, 824px)' as never,
    width: '100%',
    alignSelf: 'center',
  },
  bar: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 50, pointerEvents: 'box-none' },
  fade: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  row: {
    height: ROW,
    paddingHorizontal: 16,
    maxWidth: PAGE_MAX,
    width: '100%',
    alignSelf: 'center',
    justifyContent: 'center',
    pointerEvents: 'box-none',
  },
  // Centred between two gutters the size of the back button, so it never runs under it.
  title: {
    position: 'absolute',
    left: 72,
    right: 72,
    textAlign: 'center',
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
    pointerEvents: 'none',
  },
});
