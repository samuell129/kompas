// Sbor (spec 8.14, owner's draft stage6-worship-sbor.png): the next Školka lesson with its timed plan,
// church tasks (tasks in the God area), Školka lessons and KD events. New lesson and New KD event.
import type { Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { AreaHeader } from '../areas/hubTiles';
import { addDays, dayKey } from '../days/dates';
import { useRecords } from '../records/useRecords';
import { useTasks } from '../tasks/TasksScreen';
import { Card } from '../ui/Card';
import { CardGrid, Span } from '../ui/CardGrid';
import { TextField } from '../ui/controls';
import { CheckCircle } from '../ui/FilterChip';
import { useNow } from '../ui/useNow';
import { useTheme } from '../ui/useTheme';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { byDateDesc, GOD_FOLDERS, nextDated, planTotal, shortDate, toKdEvent, toLesson, type KdEvent } from './godModel';
import { Count, Empty, GodRow, itemHref, NewSheet, Tag, useGodList } from './godUi';
import { PlanBar } from './sborParts';
import { PageScroll } from '../ui/PageScroll';
import { Lines } from '../ui/Rows';
import { tickTask } from '../tasks/tickTask';
import { saveOrTell } from '../ui/notice';
import { SECTION_HEADING } from '../ui/heading';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Days from the first to the last, both counted. */
export function kdDays(k: KdEvent): number {
  if (!k.start) return 0;
  let n = 1;
  for (let d = k.start; k.end && d < k.end && n < 400; d = addDays(d, 1)) n++;
  return n;
}

export function SborScreen({ onOpen }: { onOpen: (href: Href) => void }) {
  const t = useTheme();
  const today = dayKey(useNow(60_000));
  const records = useRecords();
  const lessons = useGodList(GOD_FOLDERS.lessons, toLesson).sort(byDateDesc);
  const kds = useGodList(GOD_FOLDERS.kd, toKdEvent).sort((a, b) => (b.start ?? '').localeCompare(a.start ?? ''));
  const tasks = useTasks().filter((x) => x.area === 'god' && x.status !== 'done');
  const next = nextDated(lessons, today);
  const [adding, setAdding] = useState<'lesson' | 'kd' | null>(null);
  const [newTask, setNewTask] = useState('');

  const addTask = async () => {
    const title = newTask.trim();
    if (!title) return;
    setNewTask('');
    await saveOrTell('Task not saved', () =>
      records.create('tasks', 'task', title, { title, status: 'open', priority: 'normal', area: 'god' }),
    );
  };
  const create = async (v: Record<string, string>) => {
    const kind = adding;
    setAdding(null);
    const id =
      kind === 'lesson'
        ? await records.create(GOD_FOLDERS.lessons, 'lesson', v.name, { name: v.name, date: v.date }, '')
        : await records.create(
            GOD_FOLDERS.kd,
            'kdEvent',
            v.name,
            { name: v.name, start: v.start, end: v.end, theme: v.theme },
            '## Day 1\n',
          );
    onOpen(itemHref(id));
  };

  return (
    <PageScroll contentContainerStyle={[styles.content, { gap: t.space.md }]} keyboardShouldPersistTaps="handled">
      <AreaHeader
        picture="SBOR.webp"
        title="Church"
        sub={`${plural(lessons.length, 'lesson')}, ${plural(kds.length, 'KD event')}, ${plural(tasks.length, 'open task')}`}
        action={{
          label: 'New lesson',
          onPress: () => setAdding('lesson'),
          phone: { in: 'new', name: 'Lesson', icon: ['school', 'graduationcap'] },
        }}
        action2={{
          label: 'New KD event',
          onPress: () => setAdding('kd'),
          phone: { in: 'new', name: 'KD event', icon: ['event', 'calendar'] },
        }}
      />
      <CardGrid>
        <Span s={8}>
          <Card
            title={next ? `Next kids’ class, ${shortDate(next.date)}` : 'Next kids’ class'}
            right={next ? <Tag text={planTotal(next.plan) || 'no plan'} /> : undefined}
            style={{ flex: 1 }}
          >
            <View testID="next-lesson" style={{ gap: t.space.sm }}>
              {next ? (
                <>
                  <Pressable accessibilityRole="link" accessibilityLabel={next.name} onPress={() => onOpen(itemHref(next.id))}>
                    <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink }]}>
                      {next.name}
                    </Text>
                  </Pressable>
                  {(next.goal || next.age) && (
                    <Text style={[t.type.small, { color: t.mute }]}>
                      {[next.goal && `Goal: ${next.goal}`, next.age && `age ${next.age}`].filter(Boolean).join(', ')}
                    </Text>
                  )}
                  {planTotal(next.plan) !== '' && <Text style={[t.type.small, { color: t.mute }]}>{planTotal(next.plan)}</Text>}
                  <PlanBar plan={next.plan} />
                  {!!next.materials && <Text style={[t.type.small, { color: t.mute }]}>{`Materials: ${next.materials}`}</Text>}
                </>
              ) : (
                <Empty text="No lesson planned. The first one you add shows up here." />
              )}
            </View>
          </Card>
        </Span>
        <Span s={4}>
          <Card title="Church tasks" right={<Count n={tasks.length} />} style={{ flex: 1 }}>
            <View testID="church-tasks">
              <Lines>
                {tasks.map((x) => (
                  <GodRow
                    key={x.id}
                    title={x.title}
                    line={x.due ? `due ${shortDate(x.due)}` : undefined}
                    left={
                      <Pressable
                        accessibilityRole="checkbox"
                        accessibilityLabel={`Done: ${x.title}`}
                        accessibilityState={{ checked: false }}
                        onPress={() => void tickTask(records, x, new Date())}
                        hitSlop={8}
                      >
                        <CheckCircle color={t.mute} on={false} size={20} />
                      </Pressable>
                    }
                    onPress={() => onOpen(`/task/${x.id}` as Href)}
                  />
                ))}
              </Lines>
              {!tasks.length && <Empty text="Nothing open." />}
            </View>
            <TextField
              accessibilityLabel="New church task"
              placeholder="+ New church task"
              value={newTask}
              onChangeText={setNewTask}
              onSubmitEditing={() => void addTask()}
              returnKeyType="done"
              containerStyle={{ marginTop: t.space.sm }}
            />
          </Card>
        </Span>
        <Span s={6}>
          <Card title="Kids’ class lessons" right={<Count n={lessons.length} />} style={{ flex: 1 }}>
            <Lines>
              {lessons.map((l) => (
                <GodRow
                  key={l.id}
                  title={l.name}
                  line={planTotal(l.plan) || l.goal}
                  right={l.date ? <Tag text={shortDate(l.date)} /> : undefined}
                  onPress={() => onOpen(itemHref(l.id))}
                />
              ))}
            </Lines>
            {!lessons.length && <Empty text="No lessons yet." />}
          </Card>
        </Span>
        <Span s={6}>
          <Card title="KD events" right={<Count n={kds.length} />} style={{ flex: 1 }}>
            <Lines>
              {kds.map((k) => (
                <GodRow
                  key={k.id}
                  title={k.theme ? `${k.name}, ${k.theme}` : k.name}
                  line={[kdDays(k) ? plural(kdDays(k), 'day') : '', plural(k.teams.length, 'team')].filter(Boolean).join(', ')}
                  right={k.start ? <Tag text={shortDate(k.start)} /> : undefined}
                  onPress={() => onOpen(itemHref(k.id))}
                />
              ))}
            </Lines>
            {!kds.length && <Empty text="No KD events yet." />}
          </Card>
        </Span>
      </CardGrid>
      {adding && (
        <NewSheet
          title={adding === 'lesson' ? 'New kids’ class lesson' : 'New KD event'}
          fields={
            adding === 'lesson'
              ? [
                  { key: 'name', label: 'Title', required: true },
                  { key: 'date', label: 'Date', placeholder: 'YYYY-MM-DD' },
                ]
              : [
                  { key: 'name', label: 'Name', placeholder: 'Summer KD 2027', required: true },
                  { key: 'theme', label: 'Theme' },
                  { key: 'start', label: 'First day', placeholder: 'YYYY-MM-DD' },
                  { key: 'end', label: 'Last day', placeholder: 'YYYY-MM-DD' },
                ]
          }
          onCreate={(v) => void create(v)}
          onClose={() => setAdding(null)}
        />
      )}
    </PageScroll>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
});
