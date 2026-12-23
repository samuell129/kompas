// One task on the board (owner's mockup 2026-12-14): its project and priority as small pills with
// the tick circle on the right, the title, then the date (red when overdue), checklist progress and
// the area's name in its colour. A done task is struck through with a grey filled tick.
import { HighSign } from './HighSign';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { useFocus } from '../focus/FocusProvider';
import { useRecords } from '../records/useRecords';
import { AREAS, calendarAreaColor } from '../settings/sharedSettings';
import { withAlpha } from '../ui/controls';
import { TaskTick } from '../ui/FilterChip';
import { useTheme } from '../ui/useTheme';
import { OverdueIcon } from './taskIcons';
import { whenLabel } from './TaskRow';
import { isOverdue, repeatText, type Task } from './task';
import { SymbolView } from 'expo-symbols';
import { tickTask } from './tickTask';
import { shrink } from '../ui/press';
import { useSelected } from '../ui/selected';
import { readable } from '../ui/readable';

/** A project's name as a plain grey pill (owner, 2026-12-14: projects carry no colour). */
export function ProjectPill({ text }: { text: string }) {
  const t = useTheme();
  return (
    <View style={[styles.pill, { backgroundColor: t.glass2, borderWidth: StyleSheet.hairlineWidth, borderColor: t.line }]}>
      <Text numberOfLines={1} style={{ color: t.mute, fontSize: 11, fontWeight: '600', flexShrink: 1 }}>
        {text}
      </Text>
    </View>
  );
}

export function Pill({ text, color, dot }: { text: string; color: string; dot?: boolean }) {
  const t = useTheme();
  const tint = t.dark ? 0.22 : 0.14;
  return (
    <View style={[styles.pill, { backgroundColor: withAlpha(color, tint) }]}>
      {dot && <View style={[styles.dot, { backgroundColor: color }]} />}
      <Text numberOfLines={1} style={{ color: readable(color, t.dark, tint), fontSize: 11, fontWeight: '600', flexShrink: 1 }}>
        {text}
      </Text>
    </View>
  );
}

/** "↻ Every Thursday" of a task that repeats. */
function Repeats({ task, size = 12 }: { task: Task; size?: number }) {
  const t = useTheme();
  const text = repeatText(task);
  if (!text) return null;
  return (
    <Text numberOfLines={1} accessibilityLabel={`Repeats: ${text}`} style={{ color: t.mute, fontSize: size, flexShrink: 1 }}>
      {`↻ ${text}`}
    </Text>
  );
}

export function TaskCard({
  task,
  projectName,
  now,
  onOpen,
  onControlPressIn,
}: {
  task: Task;
  projectName?: string;
  now: Date;
  onOpen: (id: string) => void;
  /** A press starts on the tick circle or the play button (the card then does not start its hold). */
  onControlPressIn?: () => void;
}) {
  const t = useTheme();
  const records = useRecords();
  const focus = useFocus();
  const done = task.status === 'done';
  const overdue = !done && isOverdue(task, now);
  const ticked = task.checklist.filter((c) => c.done).length;
  const when = task.due ?? task.planned;
  const area = AREAS.find((a) => a.id === task.area);

  const toggle = () => tickTask(records, task, now);

  return (
    <View style={{ gap: 8 }}>
      <View style={styles.top}>
        <View style={styles.pills}>
          {task.project && projectName ? <ProjectPill text={projectName} /> : null}
          {task.priority === 'low' && !done ? <Text style={{ color: t.mute, fontSize: 11, fontWeight: '600' }}>Low</Text> : null}
        </View>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={task.title}
          accessibilityState={{ checked: done }}
          hitSlop={8}
          onPressIn={onControlPressIn}
          onPress={toggle}
        >
          <TaskTick done={done} color={overdue ? t.danger : t.mute} />
        </Pressable>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${task.title}`}
        onPress={() => onOpen(task.id)}
        style={({ pressed }) => [{ minHeight: 24, justifyContent: 'center' }, shrink(pressed)]}
      >
        <Text numberOfLines={3} style={[styles.title, { color: done ? t.mute : t.ink }, done && styles.struck]}>
          <HighSign task={task} />
          {task.title}
        </Text>
      </Pressable>
      <View style={styles.bottom}>
        {when ? (
          <View style={styles.when}>
            <OverdueIcon color={overdue ? t.danger : t.mute} size={13} />
            <Text style={[{ color: overdue ? t.danger : t.mute, fontSize: 12 }, done && styles.struck]}>{whenLabel(when, now)}</Text>
          </View>
        ) : null}
        <Repeats task={task} />
        {task.checklist.length > 0 && (
          <View style={styles.when}>
            <View style={[styles.track, { backgroundColor: t.line }]}>
              <View style={{ width: `${(ticked / task.checklist.length) * 100}%`, height: '100%', backgroundColor: t.fill }} />
            </View>
            <Text style={{ color: t.mute, fontSize: 12 }}>{`${ticked}/${task.checklist.length}`}</Text>
          </View>
        )}
        <View style={{ flex: 1 }} />
        {focus && !done && focus.state?.taskId !== task.id ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Focus on ${task.title}`}
            hitSlop={8}
            onPressIn={onControlPressIn}
            onPress={() => focus.start(task.id, task.title)}
          >
            <SymbolView name={{ ios: 'play.fill', android: 'play_arrow', web: 'play_arrow' } as never} tintColor={t.fill} size={14} />
          </Pressable>
        ) : null}
        {area ? (
          <Text style={{ color: readable(calendarAreaColor(area.id) ?? t.mute, t.dark), fontSize: 12, fontWeight: '500' }}>
            {area.name}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  pills: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center', minHeight: 22 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
    maxWidth: '100%',
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  title: { fontSize: 15, fontWeight: '500', lineHeight: 20 },
  struck: { textDecorationLine: 'line-through' },
  bottom: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 4, minHeight: 18 },
  when: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  track: { width: 34, height: 3, borderRadius: 2, overflow: 'hidden' },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 46,
    paddingVertical: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  slim: { alignItems: 'flex-start', paddingVertical: 8 },
  // Wider than the row, so its text keeps its place.
  selected: { borderRadius: 12, marginHorizontal: -8, paddingHorizontal: 8 },
  colProject: { width: 190, alignItems: 'flex-start' },
  colPills: { width: 150 },
  line2: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  colCheck: { width: 70 },
  colDate: { width: 150 },
  colArea: { width: 70, alignItems: 'flex-start' },
  play: { width: 26, height: 26, borderRadius: 13, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
});

/** "Waiting" or "In progress" for a task that is neither open nor done. */
const STATUS_PILL: Record<string, { text: string; color: string }> = {
  waiting: { text: 'Waiting', color: '#FF9500' },
  active: { text: 'In progress', color: '#0A84FF' },
};

/** One task in the List view (owner's mockup 2026-12-14): tick, title, then columns for the project,
 * status and priority, checklist, date, the focus button and the area. Narrow screens put the extras
 * on a second line. */
export function TaskListRow({
  task,
  projectName,
  now,
  onOpen,
  wide,
  side,
  noArea,
  noLine,
}: {
  task: Task;
  projectName?: string;
  now: Date;
  onOpen: (id: string) => void;
  wide: boolean;
  /** Not wide, but with room for the date at the end of the row (By area on the PC). */
  side?: boolean;
  /** The area is already the heading above. */
  noArea?: boolean;
  /** The first row of a card without a heading: no line above it. */
  noLine?: boolean;
}) {
  const t = useTheme();
  const records = useRecords();
  const focus = useFocus();
  const done = task.status === 'done';
  const overdue = !done && isOverdue(task, now);
  const ticked = task.checklist.filter((c) => c.done).length;
  const when = task.due ?? task.planned;
  const area = AREAS.find((a) => a.id === task.area);
  const areaColor = area ? (calendarAreaColor(area.id) ?? t.mute) : t.mute;
  const status = STATUS_PILL[task.status];
  const selected = useSelected(task.id);
  // One quiet line under the title; the focus timer starts from the open task.
  const slim = !wide && !side;

  const toggle = () => tickTask(records, task, now);

  const project = <View style={wide ? styles.colProject : undefined}>{projectName ? <ProjectPill text={projectName} /> : null}</View>;
  const pillItems = [
    status && !done ? <Pill key="s" text={status.text} color={status.color} /> : null,
    task.priority === 'low' && !done ? <Pill key="l" text="Low" color="#8E8E93" /> : null,
  ];
  const pills = <View style={[styles.pills, styles.colPills, { flex: undefined }]}>{pillItems}</View>;
  const checklist = (
    <View style={[styles.when, wide && styles.colCheck]}>
      {task.checklist.length > 0 && (
        <>
          <View style={[styles.track, { backgroundColor: t.line }]}>
            <View style={{ width: `${(ticked / task.checklist.length) * 100}%`, height: '100%', backgroundColor: t.fill }} />
          </View>
          <Text style={{ color: t.mute, fontSize: 13 }}>{`${ticked}/${task.checklist.length}`}</Text>
        </>
      )}
    </View>
  );
  const date = (
    <View style={[styles.when, wide && styles.colDate]}>
      {when ? (
        <>
          <OverdueIcon color={overdue ? t.danger : t.mute} size={14} />
          <Text numberOfLines={1} style={{ color: overdue ? t.danger : t.mute, fontSize: wide ? 14 : 12 }}>
            {whenLabel(when, now)}
          </Text>
        </>
      ) : null}
    </View>
  );
  const play =
    focus && !done && focus.state?.taskId !== task.id ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Focus on ${task.title}`}
        hitSlop={6}
        onPress={() => focus.start(task.id, task.title)}
        style={[styles.play, { backgroundColor: t.glass2, borderColor: t.line }]}
      >
        <SymbolView name={{ ios: 'play.fill', android: 'play_arrow', web: 'play_arrow' } as never} tintColor={t.ink} size={12} />
      </Pressable>
    ) : (
      <View style={{ width: 26 }} />
    );
  const areaPill = (
    <View style={wide ? styles.colArea : undefined}>
      {area ? (
        <View style={[styles.pill, { backgroundColor: withAlpha(areaColor, t.dark ? 0.2 : 0.12) }]}>
          <Text style={{ color: readable(areaColor, t.dark, t.dark ? 0.2 : 0.12), fontSize: 11, fontWeight: '600' }}>{area.name}</Text>
        </View>
      ) : null}
    </View>
  );

  return (
    <View
      testID={selected ? 'open-row' : undefined}
      style={[
        styles.listRow,
        slim && styles.slim,
        { borderTopColor: noLine || selected ? 'transparent' : t.line },
        selected && [styles.selected, { backgroundColor: t.glass2 }],
      ]}
    >
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={task.title}
        accessibilityState={{ checked: done }}
        hitSlop={6}
        onPress={toggle}
      >
        <TaskTick done={done} color={overdue ? t.danger : slim ? t.mute : t.fill} />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${task.title}`}
        accessibilityState={{ selected }}
        onPress={() => onOpen(task.id)}
        style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
          { flex: 1, minWidth: 0, minHeight: 32, justifyContent: 'center', gap: 4, paddingVertical: 2 },
          hovered && { opacity: 0.75 },
          shrink(pressed),
        ]}
      >
        <Text numberOfLines={wide ? 1 : 2} style={[{ color: done ? t.mute : t.ink, fontSize: 15 }, done && styles.struck]}>
          <HighSign task={task} />
          {task.title}
        </Text>
        {wide && <Repeats task={task} />}
        {!wide && (projectName || (when && !side) || task.repeat || status || task.priority === 'low' || task.checklist.length > 0) ? (
          <View style={styles.line2}>
            {when && !side ? (
              <View style={styles.when}>
                <Text style={{ color: overdue ? t.danger : t.mute, fontSize: 14 }}>{whenLabel(when, now)}</Text>
              </View>
            ) : null}
            {projectName ? <ProjectPill text={projectName} /> : null}
            {pillItems}
            <Repeats task={task} />
            {task.checklist.length > 0 ? <Text style={{ color: t.mute, fontSize: 12 }}>{`${ticked}/${task.checklist.length}`}</Text> : null}
          </View>
        ) : null}
      </Pressable>
      {wide && (
        <>
          {project}
          {pills}
          {checklist}
          {date}
        </>
      )}
      {side && !wide && date}
      {!slim && play}
      {!noArea && areaPill}
    </View>
  );
}
