// The Tasks board (spec 8.5): To do, In progress, Waiting, Done. Drag a card to another column
// to change its status. With a mouse the drag starts after a small move; on a touch screen after
// holding the card about 0.3 s, so a quick swipe still scrolls. Every card also offers
// "Move to …" actions (screen readers, and a way to move a card without dragging).
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Animated, PanResponder, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { LongList } from '../ui/LongList';
import { useTheme } from '../ui/useTheme';
import { pageZoom } from '../ui/useWindowSize';
import { COLUMNS, columnAt, DragState, type ColumnRect } from './drag';
import { TaskCard } from './TaskCard';
import { boardColumn, doneRecently, type Column, type Task } from './task';
import { useReducedMotion } from '../ui/appearance';
import { SECTION_HEADING } from '../ui/heading';

const HOLD_MS = 300;
/** Each column's dot (owner's mockup 2026-12-14). */
const COLUMN_COLORS: Partial<Record<Column, string>> = { active: '#0A84FF', waiting: '#FF9500', done: '#34C759' };
const MOUSE_SLOP = 6;

// A fine pointer (mouse, trackpad) drags at once; touch needs the hold.
const finePointer = () => Platform.OS === 'web' && typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: fine)').matches;

// While a card is dragged on a touch screen, stop the page from scrolling under the finger.
function lockTouchScroll(on: boolean) {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  const stop = (e: TouchEvent) => e.preventDefault();
  if (on) {
    document.addEventListener('touchmove', stop, { passive: false });
    lockTouchScroll.undo = () => document.removeEventListener('touchmove', stop);
  } else {
    lockTouchScroll.undo?.();
    lockTouchScroll.undo = undefined;
  }
}
lockTouchScroll.undo = undefined as undefined | (() => void);

type Props = {
  tasks: Task[];
  byId: Map<string, Task>;
  now: Date;
  wide: boolean;
  projectName: (id?: string) => string | undefined;
  onOpen: (id: string) => void;
  onMove: (task: Task, col: Column) => void;
  /** The + on To do. */
  onNew?: () => void;
};

function Card({
  task,
  column,
  props,
  measure,
  onDragging,
}: {
  task: Task;
  column: Column;
  props: Props;
  measure: () => Promise<ColumnRect[]>;
  onDragging: (on: boolean) => void;
}) {
  const t = useTheme();
  const still = useReducedMotion();
  const [pan] = useState(() => new Animated.ValueXY());
  const [dragging, setDragging] = useState(false);
  // Drag bookkeeping that must not re-render, read and written only inside the responder's callbacks.
  const drag = useRef(new DragState()).current;

  // The card lifts at once; where the columns are is measured meanwhile (it is needed only at the drop).
  const begin = async () => {
    drag.active = true;
    setDragging(true);
    onDragging(true);
    lockTouchScroll(true);
    drag.rects = await measure();
  };
  const end = (x?: number, y?: number) => {
    const s = drag;
    if (s.timer) clearTimeout(s.timer);
    s.timer = null;
    s.armed = false;
    if (s.active && x !== undefined && y !== undefined) {
      const col = columnAt(x, y, s.rects);
      if (col && col !== column) props.onMove(task, col);
    }
    s.active = false;
    s.granted = false;
    setDragging(false);
    onDragging(false);
    lockTouchScroll(false);
    if (still) pan.setValue({ x: 0, y: 0 });
    else Animated.spring(pan, { toValue: { x: 0, y: 0 }, useNativeDriver: false }).start();
  };

  // The responder is made once; it calls the latest begin/end (they see the current task and column).
  useEffect(() => {
    drag.begin = begin;
    drag.end = end;
  });

  // react-hooks/refs can't tell that these callbacks run on touch, never during render.
  // eslint-disable-next-line react-hooks/refs
  const [responder] = useState(() =>
    PanResponder.create({
      // Touch: arm a timer on press; when it fires the drag begins.
      onStartShouldSetPanResponderCapture: () => {
        if (!finePointer()) {
          drag.timer = setTimeout(() => {
            drag.armed = true;
            void drag.begin();
          }, HOLD_MS);
        }
        return false;
      },
      onMoveShouldSetPanResponderCapture: (_e, g) => {
        const s = drag;
        if (finePointer() && !s.active && Math.hypot(g.dx, g.dy) > MOUSE_SLOP) {
          void drag.begin();
          return true;
        }
        if (s.armed || s.active) return true;
        // Moved before the hold finished: it is a scroll, not a drag.
        if (s.timer && Math.hypot(g.dx, g.dy) > MOUSE_SLOP) {
          clearTimeout(s.timer);
          s.timer = null;
        }
        return false;
      },
      onPanResponderGrant: () => {
        drag.granted = true;
      },
      onPanResponderTerminationRequest: () => false,
      // The pointer moves in window pixels, the card in the page's own (Text size zooms the page).
      onPanResponderMove: (_e, g) => pan.setValue({ x: g.dx / pageZoom(), y: g.dy / pageZoom() }),
      onPanResponderRelease: (_e, g) => drag.end(g.moveX, g.moveY),
      onPanResponderTerminate: () => drag.end(),
    }),
  );

  const cancelHold = () => drag.cancelHold();
  // A card removed mid-drag (it moved column on another device) must not leave the page unscrollable.
  useEffect(
    () => () => {
      if (drag.active) lockTouchScroll(false);
    },
    // drag is the same object for the card's whole life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const others = COLUMNS.filter((c) => c.key !== column);
  const waitsFor = task.dependsOn.map((id) => props.byId.get(id)).filter((d): d is Task => d !== undefined && d.status !== 'done');

  return (
    <Animated.View
      testID={`card-${task.id}`}
      accessibilityActions={others.map((c) => ({ name: c.key, label: `Move to ${c.title}` }))}
      onAccessibilityAction={(e) => {
        const col = others.find((c) => c.key === e.nativeEvent.actionName);
        if (col) props.onMove(task, col.key);
      }}
      onTouchEnd={cancelHold}
      {...responder.panHandlers}
      style={[{ transform: pan.getTranslateTransform() }, dragging && styles.lifted]}
    >
      <View style={[styles.card, { backgroundColor: t.tile, borderColor: dragging ? t.fill : t.line }]}>
        <TaskCard
          task={task}
          now={props.now}
          projectName={props.projectName(task.project)}
          onOpen={props.onOpen}
          onControlPressIn={cancelHold} // the tick and play buttons are taps, never the start of a drag
        />
        {waitsFor.map((d) => (
          <Text key={d.id} style={[t.type.small, { color: t.mute }]}>{`Waits for ${d.title}`}</Text>
        ))}
      </View>
    </Animated.View>
  );
}

export function Board(props: Props) {
  const t = useTheme();
  const refs = useRef<Partial<Record<Column, ComponentRef<typeof View> | null>>>({});
  const [scrollLocked, setScrollLocked] = useState(false);

  const measure = () =>
    Promise.all(
      COLUMNS.map(
        (c) =>
          new Promise<ColumnRect | null>((resolve) => {
            const v = refs.current[c.key];
            if (!v) return resolve(null);
            v.measureInWindow((x, y, width, height) => resolve({ key: c.key, x, y, width, height }));
          }),
      ),
    ).then((rects) => rects.filter((r): r is ColumnRect => r !== null));

  const inColumn = (col: Column) =>
    col === 'done'
      ? doneRecently(props.tasks, props.now)
      : props.tasks.filter((x) => x.status !== 'done' && boardColumn(x, props.byId) === col);

  const columns = COLUMNS.map((c) => {
    const items = inColumn(c.key);
    return (
      <View
        key={c.key}
        testID={`column-${c.key}`}
        ref={(v) => {
          refs.current[c.key] = v;
        }}
        style={[props.wide ? styles.columnWide : styles.columnNarrow]}
      >
        <View
          style={[
            styles.column,
            {
              gap: t.space.sm,
              borderRadius: t.radii.card,
              backgroundColor: t.solidCard,
              borderColor: t.solid ? t.line : t.edge,
            },
          ]}
        >
          <View style={styles.colHead}>
            <View style={[styles.colDot, { backgroundColor: COLUMN_COLORS[c.key] ?? t.mute }]} />
            <Text {...SECTION_HEADING} numberOfLines={1} style={[styles.colTitle, { color: t.ink }]}>
              {c.title}
            </Text>
            <View style={[styles.count, { backgroundColor: t.glass2 }]}>
              <Text style={{ color: t.mute, fontSize: 12 }}>{items.length}</Text>
            </View>
            {c.key === 'todo' && props.onNew && (
              <Pressable accessibilityRole="button" accessibilityLabel="New task" hitSlop={8} onPress={props.onNew} style={{ marginLeft: 'auto' }}>
                <Text style={{ color: t.mute, fontSize: 20, lineHeight: 22 }}>+</Text>
              </Pressable>
            )}
          </View>
          <LongList
            what={c.title}
            items={items}
            row={(task) => <Card key={task.id} task={task} column={c.key} props={props} measure={measure} onDragging={setScrollLocked} />}
          />
          {items.length === 0 && <View style={[styles.empty, { borderColor: t.line }]} />}
        </View>
      </View>
    );
  });

  if (props.wide) return <View style={[styles.row, { gap: t.space.md }]}>{columns}</View>;
  return (
    <ScrollView horizontal scrollEnabled={!scrollLocked} showsHorizontalScrollIndicator={false}>
      <View style={[styles.row, { gap: t.space.md }]}>{columns}</View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  // The Quick tasks card's glass, drawn without its clipping so a dragged card shows outside the column.
  column: { minHeight: 120, padding: 10, borderWidth: StyleSheet.hairlineWidth },
  colHead: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 2, paddingVertical: 4 },
  colDot: { width: 8, height: 8, borderRadius: 4 },
  colTitle: { fontSize: 16, fontWeight: '700', flexShrink: 1 },
  count: { minWidth: 22, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  columnWide: { flex: 1, minWidth: 0 },
  columnNarrow: { width: 290 },
  card: { padding: 12, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth },
  lifted: { zIndex: 10, opacity: 0.9 },
  empty: { height: 60, borderWidth: 1, borderStyle: 'dashed', borderRadius: 12 },
});
