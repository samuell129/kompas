// Routines (spec 8.12): each routine with its type, length and difficulty and how often it was
// done; New routine asks for a name, makes it and opens it.
import { Image } from 'expo-image';
import { useMemo, useState } from 'react';
import { homePicture } from '../settings/sharedSettings';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRecordList, useRecords } from '../records/useRecords';
import { useTasks } from '../tasks/TasksScreen';
import { Card } from '../ui/Card';
import { ConflictBanner } from '../ui/ConflictBanner';
import { Button, TextField } from '../ui/controls';
import { GlassCard } from '../ui/glass';
import { useTheme } from '../ui/useTheme';
import { routineUse } from './fitnessStats';
import { estimateMinutes, toRoutine, type Routine } from './routine';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { PageScroll } from '../ui/PageScroll';
import { tellFailed } from '../ui/notice';
import { rowPress } from '../ui/press';

export function useRoutines(): Routine[] {
  const entries = useRecordList('routines');
  return useMemo(() => entries.map(toRoutine).sort((a, b) => a.name.localeCompare(b.name, 'cs')), [entries]);
}

export const routineDetails = (r: Routine) => [r.type, r.length, r.difficulty].filter(Boolean).join(', ');

export function RoutinesScreen({ onOpen }: { onOpen: (id: string) => void }) {
  const t = useTheme();
  const routines = useRoutines();
  const tasks = useTasks();
  const [adding, setAdding] = useState(false);

  return (
    <PageScroll contentContainerStyle={[styles.content, { gap: t.space.md }]} keyboardShouldPersistTaps="handled">
      <View style={[styles.head, { gap: t.space.sm }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.space.md, flexShrink: 1 }}>
          <Image
            accessibilityLabel=""
            source={homePicture('ROUTINES.webp')}
            style={{ width: 52, height: 52, borderRadius: 13 }}
            contentFit="cover"
          />
          <Text style={[t.type.body, { color: t.onWall2, flexShrink: 1, fontWeight: '600' }]}>
            {routines.length === 1 ? '1 routine' : `${routines.length} routines`}
          </Text>
        </View>
        {!adding && <Button label="New routine" onPress={() => setAdding(true)} />}
      </View>
      <ConflictBanner />
      {adding && <NewRoutine onCancel={() => setAdding(false)} onCreated={onOpen} />}
      {routines.length === 0 && !adding ? (
        <GlassCard>
          <Text style={[t.type.body, { color: t.mute }]}>
            No routines yet. A routine is a list of exercises you can start as a workout.
          </Text>
        </GlassCard>
      ) : (
        <GlassCard style={{ paddingVertical: t.space.sm }}>
          {routines.map((r, i) => {
            const details = routineDetails(r);
            const done = routineUse(tasks, r.id).timesDone;
            return (
              <Pressable
                key={r.id}
                accessibilityRole="button"
                accessibilityLabel={`${r.name}${details ? `, ${details}` : ''}, done ${done} times`}
                onPress={() => onOpen(r.id)}
                style={({ pressed }) => [
                  styles.row,
                  { gap: t.space.md, borderTopColor: t.line, borderTopWidth: i ? StyleSheet.hairlineWidth : 0 },
                  rowPress(pressed),
                ]}
              >
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text numberOfLines={1} style={[t.type.body, { color: t.ink, fontWeight: '600' }]}>
                    {r.name || 'Untitled routine'}
                  </Text>
                  {!!details && <Text style={[t.type.small, { color: t.mute }]}>{details}</Text>}
                </View>
                <View style={{ alignItems: 'flex-end', gap: 2 }}>
                  <Text style={[t.type.small, styles.nums, { color: t.mute }]}>{`${estimateMinutes(r.exercises)} min`}</Text>
                  <Text style={[t.type.small, styles.nums, { color: t.mute }]}>{`${done}× done`}</Text>
                </View>
                <Text style={[t.type.body, { color: t.mute }]}>›</Text>
              </Pressable>
            );
          })}
        </GlassCard>
      )}
    </PageScroll>
  );
}

function NewRoutine({ onCancel, onCreated }: { onCancel: () => void; onCreated: (id: string) => void }) {
  const t = useTheme();
  const records = useRecords();
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const create = async () => {
    const clean = name.trim();
    if (!clean || saving) return;
    setSaving(true);
    try {
      onCreated(await records.create('routines', 'routine', clean, { name: clean }));
    } catch (e) {
      tellFailed('Routine not created', e);
      setSaving(false);
    }
  };
  return (
    <Card title="New routine">
      <View style={{ gap: t.space.sm }}>
        <TextField
          accessibilityLabel="Routine name"
          placeholder="Name"
          value={name}
          onChangeText={setName}
          onSubmitEditing={create}
          autoFocus
        />
        <View style={[styles.head, { gap: t.space.sm, justifyContent: 'flex-start' }]}>
          <Button label="Create" accessibilityLabel="Create routine" disabled={!name.trim() || saving} onPress={create} />
          <Button label="Cancel" variant="secondary" onPress={onCancel} />
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingVertical: 8 },
  nums: { fontVariant: ['tabular-nums'] },
});
