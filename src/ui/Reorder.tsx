// Lines and cards put in another order (owner's pick A, 31 Dec 2026): each has a handle. Drag it, or tap it for Move up
// and Move down, or use the arrow keys on it, so nobody has to drag. Dragging is for the web (the iPhone app is the
// web app); the page scrolls along when the finger comes near its edge.
import { createContext, useContext, useEffect, useMemo, useRef, type ComponentRef, type ReactNode } from 'react';
import { SymbolView } from 'expo-symbols';
import { Platform, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from './appearance';
import { BodyPortal } from './BodyPortal';
import { OUT, useGrowIn } from './motion';
import { Pressable } from './Pressable';
import { rowPress } from './press';
import { landing, places, type Box } from './reorderMath';
import { useOverPage } from './useOverPage';
import { useTheme } from './useTheme';
import { pageZoom } from './useWindowSize';

const START = 4;
const SETTLE_MS = 200;
/** How long the lines stay in their new places while the new order is saved. */
const SAVE_MS = 1500;
/** This near the edge of the page it scrolls. */
const NEAR = 90;

interface Group {
  rows: Map<string, HTMLElement>;
  move: (id: string, by: number) => void;
}
const GroupContext = createContext<Group | null>(null);

/** What is put in order together. `onMove`: this one, by so many places (-2: two earlier). */
export function ReorderGroup({ onMove, children }: { onMove: (id: string, by: number) => void; children: ReactNode }) {
  const latest = useRef(onMove);
  useEffect(() => {
    latest.current = onMove;
  });
  const group = useMemo<Group>(() => ({ rows: new Map(), move: (id, by) => latest.current(id, by) }), []);
  return <GroupContext.Provider value={group}>{children}</GroupContext.Provider>;
}

/** One line or card; `paper` is drawn behind a line while it is lifted. */
export function ReorderRow({
  id,
  paper,
  radius = 14,
  style,
  children,
}: {
  id: string;
  paper?: string;
  radius?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const group = useContext(GroupContext);
  const box = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    const el = box.current as unknown as HTMLElement | null;
    if (Platform.OS !== 'web' || !group || !el) return;
    Object.assign(el.dataset, { paper: paper ?? '', radius: String(radius) });
    group.rows.set(id, el);
    return () => {
      if (group.rows.get(id) === el) group.rows.delete(id);
    };
  }, [group, id, paper, radius]);
  return (
    <View ref={box} testID="reorder-row" style={style}>
      {children}
    </View>
  );
}

const scrollerOf = (el: HTMLElement): HTMLElement | null => {
  for (let p = el.parentElement; p; p = p.parentElement)
    if (p.scrollHeight > p.clientHeight && /auto|scroll/.test(getComputedStyle(p).overflowY)) return p;
  return null;
};
const inPage = (a: HTMLElement, b: HTMLElement) => (a.compareDocumentPosition(b) & 4 ? -1 : 1);

/** Lifts the row of `id`; the listeners live until the finger is gone. Returns how to stop. */
function lift(group: Group, id: string, start: PointerEvent, now: PointerEvent, still: boolean): () => void {
  const mine = group.rows.get(id)!;
  const rows = [...group.rows.values()].filter((r) => r.isConnected).sort(inPage);
  const from = rows.indexOf(mine);
  const zoom = pageZoom();
  const boxes: Box[] = rows.map((r) => {
    const b = r.getBoundingClientRect();
    return { left: b.left / zoom, top: b.top / zoom, width: b.width / zoom, height: b.height / zoom };
  });
  const sideways = boxes.some((b) => Math.abs(b.left - boxes[0].left) >= 2);
  const page = scrollerOf(mine);
  const scrolled = page?.scrollTop ?? 0;
  const [first, last] = [Math.min(...boxes.map((b) => b.top)), Math.max(...boxes.map((b) => b.top + b.height))];
  let at = { x: now.clientX, y: now.clientY };
  let to = from;
  let frame = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const easing = `transform ${SETTLE_MS}ms ${OUT}`;
  rows.forEach((r) => r !== mine && (r.style.transition = still ? '' : easing));
  Object.assign(mine.style, {
    transition: '',
    zIndex: '30',
    borderRadius: `${mine.dataset.radius}px`,
    background: mine.dataset.paper ?? '',
    boxShadow: mine.dataset.paper
      ? `0 0 0 10px ${mine.dataset.paper}, 0 0 0 11px rgba(128,128,128,0.3), 0 12px 28px 10px rgba(0,0,0,0.22)`
      : '0 12px 32px rgba(0,0,0,0.24)',
  });
  const put = (r: HTMLElement, x: number, y: number) => (r.style.transform = x || y ? `translate(${x}px, ${y}px)` : '');
  const draw = () => {
    const me = boxes[from];
    const dx = sideways ? (at.x - start.clientX) / zoom : 0;
    const raw = (at.y - start.clientY) / zoom + (page?.scrollTop ?? 0) - scrolled;
    const dy = Math.max(first - me.top - 8, Math.min(last - me.top - me.height + 8, raw));
    put(mine, dx, dy);
    to = landing(boxes, from, dx, dy);
    const spots = places(boxes, from, to);
    rows.forEach((r, i) => r !== mine && put(r, spots[i].left - boxes[i].left, spots[i].top - boxes[i].top));
  };
  const scroll = () => {
    frame = requestAnimationFrame(scroll);
    if (!page) return;
    const b = page.getBoundingClientRect();
    const up = b.top + NEAR - at.y;
    const down = at.y - (Math.min(b.bottom, window.innerHeight) - NEAR);
    const by = up > 0 ? -up : down > 0 ? down : 0;
    if (!by) return;
    const was = page.scrollTop;
    page.scrollTop += Math.max(-14, Math.min(14, by / 5));
    if (page.scrollTop !== was) draw();
  };
  const clear = () => {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    for (const r of rows)
      Object.assign(r.style, { transition: '', transform: '', zIndex: '', borderRadius: '', background: '', boxShadow: '' });
  };
  const deaf = () => {
    document.removeEventListener('pointermove', move);
    document.removeEventListener('pointerup', drop);
    document.removeEventListener('pointercancel', back);
    document.removeEventListener('keydown', key, true);
  };
  const end = (place: number) => {
    deaf();
    cancelAnimationFrame(frame);
    const spots = places(boxes, from, place);
    rows.forEach((r) => (r.style.transition = still ? '' : easing));
    rows.forEach((r, i) => put(r, spots[i].left - boxes[i].left, spots[i].top - boxes[i].top));
    mine.style.boxShadow = '';
    timer = setTimeout(
      () => {
        if (place === from) return clear();
        group.move(id, place - from);
        // The lines hold their new places until the page itself has them in that order: no jump back while it saves.
        const until = Date.now() + SAVE_MS;
        const watch = () => {
          const there = rows.every((r, i) => i === 0 || inPage(rows[i - 1], r) < 0);
          if (there && Date.now() < until) frame = requestAnimationFrame(watch);
          else clear();
        };
        watch();
      },
      still ? 0 : SETTLE_MS,
    );
  };
  const move = (e: PointerEvent) => {
    if (e.pointerId !== start.pointerId) return;
    at = { x: e.clientX, y: e.clientY };
    draw();
  };
  const drop = (e: PointerEvent) => e.pointerId === start.pointerId && end(to);
  const back = (e: PointerEvent) => e.pointerId === start.pointerId && end(from);
  const key = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    end(from);
  };
  document.addEventListener('pointermove', move);
  document.addEventListener('pointerup', drop);
  document.addEventListener('pointercancel', back);
  document.addEventListener('keydown', key, true);
  frame = requestAnimationFrame(scroll);
  draw();
  return () => {
    deaf();
    clear();
  };
}

/** The handle. A tap opens Move up and Move down, or `onTap` where the row has its own menu. */
export function Grip({ id, name, first, last, onTap }: { id: string; name: string; first: boolean; last: boolean; onTap?: () => void }) {
  const t = useTheme();
  const still = useReducedMotion();
  const group = useContext(GroupContext);
  const box = useRef<ComponentRef<typeof View>>(null);
  const dragged = useRef(0);
  const ends = useRef({ first, last });
  useEffect(() => {
    ends.current = { first, last };
  });
  const grow = useGrowIn();
  const less = useRef(still);
  useEffect(() => {
    less.current = still;
  });
  const list = useRef<ComponentRef<typeof View>>(null);
  const focus = () =>
    (box.current as unknown as HTMLElement | null)?.querySelector?.<HTMLElement>('[role=button],button')?.focus({ preventScroll: true });
  const menu = useOverPage(box, list, { width: 180, height: 102, align: 'right' }, (byKey) => byKey && focus());
  const close = useRef(menu.close);
  useEffect(() => {
    close.current = menu.close;
  });

  useEffect(() => {
    const el = Platform.OS === 'web' ? (box.current as unknown as HTMLElement | null) : null;
    if (!el || !group) return;
    let stop: (() => void) | null = null;
    let forget: (() => void) | null = null;
    const down = (e: PointerEvent) => {
      if (e.button > 0 || forget || (e.target as Element).closest('[role=menu]')) return;
      const move = (m: PointerEvent) => {
        if (m.pointerId !== e.pointerId || Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < START) return;
        forget?.();
        close.current();
        stop?.();
        dragged.current = Date.now();
        const up = () => {
          dragged.current = Date.now(); // the click that ends a drag opens nothing
          document.removeEventListener('pointerup', up, true);
        };
        document.addEventListener('pointerup', up, true);
        stop = lift(group, id, e, m, less.current);
      };
      forget = () => {
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', gone);
        document.removeEventListener('pointercancel', gone);
        forget = null;
      };
      const gone = () => forget?.();
      document.addEventListener('pointermove', move);
      document.addEventListener('pointerup', gone);
      document.addEventListener('pointercancel', gone);
    };
    const key = (e: KeyboardEvent) => {
      const by = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
      if (!by || (e.target as Element).closest('[role=menu]')) return;
      e.preventDefault();
      if (by < 0 ? !ends.current.first : !ends.current.last) group.move(id, by);
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('keydown', key);
    return () => {
      forget?.();
      stop?.();
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('keydown', key);
    };
  }, [group, id]);

  const press = () => {
    if (Date.now() - dragged.current < 400) return;
    if (onTap) onTap();
    else if (menu.open) menu.close();
    else menu.show();
  };
  const item = (label: string, web: string, ios: string, by: number, off: boolean) => (
    <Pressable
      accessibilityRole="menuitem"
      accessibilityLabel={label}
      accessibilityState={{ disabled: off }}
      disabled={off}
      onPress={() => {
        menu.close();
        focus();
        group?.move(id, by);
      }}
      style={({ pressed }) => [styles.item, off && { opacity: 0.4 }, rowPress(pressed, 0)]}
    >
      <SymbolView name={{ ios, android: web, web } as never} tintColor={t.link} size={20} />
      <Text style={{ color: t.ink, fontSize: 16 }}>{label}</Text>
    </Pressable>
  );
  return (
    <View ref={box}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Move ${name}`}
        accessibilityState={onTap ? undefined : { expanded: menu.open }}
        onPress={press}
        style={({ hovered }: { hovered?: boolean; pressed: boolean }) => [styles.grip, hovered && { backgroundColor: t.glass2 }]}
      >
        <SymbolView name={{ ios: 'line.3.horizontal', android: 'drag_handle', web: 'drag_handle' } as never} tintColor={t.mute} size={22} />
      </Pressable>
      {menu.style && (
        <BodyPortal>
          <View
            ref={list}
            accessibilityRole="menu"
            style={[styles.menu, menu.style, { backgroundColor: t.menu, borderColor: t.line, shadowColor: t.shadow }, grow]}
          >
            {item('Move up', 'arrow_upward', 'arrow.up', -1, first)}
            {item('Move down', 'arrow_downward', 'arrow.down', 1, last)}
          </View>
        </BodyPortal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  grip: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    // The finger moves the line here, not the page.
    ...(Platform.OS === 'web' ? ({ touchAction: 'none', userSelect: 'none', cursor: 'grab' } as object) : null),
  },
  menu: {
    width: 180,
    padding: 4,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    shadowOpacity: 0.25,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46, paddingHorizontal: 12, borderRadius: 12 },
});
