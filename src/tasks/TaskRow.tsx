// One task in a list: tick circle, title, and a line with its project, due date (red when
// overdue), checklist progress and area picture. Ticking marks it done (or open again).
import type { ReactNode } from 'react';
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { dayKey, parseKey } from '../days/dates';
import { useFocus } from '../focus/FocusProvider';
import { useRecords } from '../records/useRecords';
import { AREAS, homePicture } from '../settings/sharedSettings';
import { TickCircle } from '../ui/HabitRows';
import { useTheme } from '../ui/useTheme';
import { dateOf, isOverdue, repeatText, timeOf, type Task } from './task';
import { SymbolView } from 'expo-symbols';
import { tickTask } from './tickTask';
import { shrink } from '../ui/press';

/** "Today", "Tomorrow", "Yesterday" or "12 Dec", with the time when there is one. */
export function whenLabel(when: string, now: Date): string {
  const day = dateOf(when);
  const today = dayKey(now);
  const diff = Math.round((parseKey(day).getTime() - parseKey(today).getTime()) / 86_400_000);
  const name =
    diff === 0
      ? 'Today'
      : diff === 1
        ? 'Tomorrow'
        : diff === -1
          ? 'Yesterday'
          : parseKey(day).toLocaleDateString('en-GB', {
              day: 'numeric',
              month: 'short',
              ...(day.slice(0, 4) !== today.slice(0, 4) ? { year: 'numeric' } : {}),
            });
  const time = timeOf(when);
  return time ? `${name} ${time}` : name;
}

export function AreaPicture({ area, size = 18 }: { area?: string; size?: number }) {
  const a = AREAS.find((x) => x.id === area);
  if (!a) return null;
  return (
    <Image
      accessibilityLabel={a.name}
      source={homePicture(a.picture)}
      style={{ width: size, height: size, borderRadius: size * 0.24 }}
      contentFit="cover"
    />
  );
}

export function TaskRow({
  task,
  projectName,
  now,
  onOpen,
  extra,
  onControlPressIn,
}: {
  task: Task;
  projectName?: string;
  now: Date;
  onOpen: (id: string) => void;
  /** A press starts on the tick circle or the play button (a board card then does not start its hold). */
  onControlPressIn?: () => void;
  /** Shown at the end of the row (the focus button). */
  extra?: ReactNode;
}) {
  const t = useTheme();
  const records = useRecords();
  const focus = useFocus();
  const done = task.status === 'done';
  const overdue = isOverdue(task, now);
  const ticked = task.checklist.filter((c) => c.done).length;

  const toggle = () => tickTask(records, task, now);

  const bits: { text: string; color?: string }[] = [];
  if (projectName) bits.push({ text: projectName });
  if (task.due) bits.push({ text: `Due ${whenLabel(task.due, now)}`, color: overdue ? t.danger : undefined });
  else if (task.planned) bits.push({ text: whenLabel(task.planned, now) });
  const repeats = repeatText(task);
  if (repeats) bits.push({ text: `↻ ${repeats}` });
  if (task.checklist.length) bits.push({ text: `${ticked}/${task.checklist.length}` });

  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={task.title}
        accessibilityState={{ checked: done }}
        hitSlop={6}
        onPressIn={onControlPressIn}
        onPress={toggle}
      >
        <TickCircle color={task.priority === 'high' ? t.danger : t.fill} checked={done} size={22} />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${task.title}`}
        onPress={() => onOpen(task.id)}
        style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
          styles.main,
          hovered && { backgroundColor: t.glass2, borderRadius: 10 },
          shrink(pressed),
        ]}
      >
        <View style={styles.titleLine}>
          {task.priority === 'high' && !done ? (
            <Text accessibilityLabel="High priority" style={[t.type.body, { color: t.danger, fontWeight: '700' }]}>
              !
            </Text>
          ) : null}
          <Text numberOfLines={2} style={[t.type.body, { color: done ? t.mute : t.ink, flexShrink: 1 }, done && styles.struck]}>
            {task.title}
          </Text>
        </View>
        {bits.length > 0 && (
          // A long project name is cut; the date after it always shows.
          <View style={styles.bits}>
            {bits.map((b, i) => (
              <Text
                key={i}
                numberOfLines={1}
                style={[t.type.small, { color: b.color ?? t.mute, flexShrink: i === 0 && projectName ? 1 : 0 }]}
              >
                {i > 0 ? ', ' : ''}
                {b.text}
              </Text>
            ))}
          </View>
        )}
      </Pressable>
      <AreaPicture area={task.area} />
      {focus && !done && focus.state?.taskId !== task.id ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Focus on ${task.title}`}
          hitSlop={8}
          onPressIn={onControlPressIn}
          onPress={() => focus.start(task.id, task.title)}
        >
          <SymbolView name={{ ios: 'play.fill', android: 'play_arrow', web: 'play_arrow' } as never} tintColor={t.fill} size={16} />
        </Pressable>
      ) : null}
      {extra}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingVertical: 4 },
  main: { flex: 1, gap: 2 },
  titleLine: { flexDirection: 'row', gap: 4 },
  bits: { flexDirection: 'row' },
  struck: { textDecorationLine: 'line-through' },
});
