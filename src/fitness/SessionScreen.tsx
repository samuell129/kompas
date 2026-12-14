// The workout timer (spec 8.12). Sets: one exercise at a time with its set, target, picture, the
// set time or the rest countdown in large type, and one main button (Start set / Done set / Skip
// rest). AMRAP: the countdown, rounds with "+ Round", the exercises to tick. Finish saves once.
import { ScrollView, StyleSheet, Text, View, Pressable } from 'react-native';
import { confirmAction } from '../ui/confirm';
import { Button } from '../ui/controls';
import { GlassCard } from '../ui/glass';
import { useTheme } from '../ui/useTheme';
import { ExerciseMedia } from './ExerciseMedia';
import {
  addRest,
  addRound,
  amrapLeft,
  doneSet,
  pauseSession,
  restLeft,
  resumeSession,
  setElapsed,
  skipRest,
  skipSet,
  startSet,
  tickExercise,
  type Session,
} from './session';
import { useSession } from './SessionProvider';

const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.max(0, sec) % 60).padStart(2, '0')}`;

/** The clock to show for a session: rest countdown, set time, AMRAP time left, else the workout's time. */
export function sessionClock(s: Session, now: number): { text: string; label: string } {
  if (s.mode === 'amrap') return { text: mmss(amrapLeft(s, now)), label: 'Time left' };
  if (s.phase === 'rest') return { text: mmss(restLeft(s, now)), label: 'Rest' };
  if (s.phase === 'set') return { text: mmss(setElapsed(s, now)), label: 'Set time' };
  const end = s.phase === 'finished' ? (s.ended ?? now) : (s.paused ?? now) - s.pausedFor;
  return { text: mmss(Math.floor((end - s.started) / 1000)), label: 'Workout' };
}

export function SessionScreen({ onClose }: { onClose: () => void }) {
  const t = useTheme();
  const api = useSession();
  const s = api?.session;
  if (!api || !s)
    return (
      <View style={[styles.page, { padding: t.space.lg, gap: t.space.md }]}>
        {api?.saveError ? (
          <>
            <Text accessibilityRole="alert" style={[t.type.body, { color: t.danger }]}>
              The workout is not saved yet: {api.saveError}. It is kept on this device and saved the next time Kompas opens.
            </Text>
            <Button
              label="Try again"
              accessibilityLabel="Try saving the workout again"
              onPress={async () => (await api.retrySave()) && onClose()}
            />
          </>
        ) : (
          <Text style={[t.type.body, { color: t.mute }]}>No workout running. Start one from a routine or the Work out card.</Text>
        )}
      </View>
    );

  const now = api.now;
  const paused = s.paused !== null;
  const finished = s.phase === 'finished';
  const stop = () =>
    confirmAction('Stop workout?', 'Nothing from this workout is saved.', 'Stop', () => {
      api.stop();
      onClose();
    });
  const finish = async () => {
    if (await api.finish()) onClose(); // a failed save stays here and says so
  };
  if (s.plan.length === 0)
    return (
      <View style={[styles.page, { padding: t.space.lg, gap: t.space.md }]}>
        <Text style={[t.type.body, { color: t.ink }]}>This routine has no exercises.</Text>
        <Button label="Stop" accessibilityLabel="Stop workout" variant="secondary" onPress={stop} />
      </View>
    );
  const { text, label } = sessionClock(s, now);

  const clock = (
    <View accessible accessibilityLabel={`${label} ${text}`} style={styles.center}>
      <Text style={[t.type.small, { color: t.mute }]}>{label}</Text>
      <Text
        testID="workout-clock"
        style={[styles.clock, { color: paused ? t.mute : s.mode === 'sets' && s.phase === 'rest' ? t.fill : t.ink }]}
      >
        {text}
      </Text>
    </View>
  );

  const controls = !finished && (
    <View style={[styles.row, { gap: t.space.sm }]}>
      <Button
        variant="secondary"
        label={paused ? 'Resume' : 'Pause'}
        onPress={() => api.act(paused ? resumeSession : pauseSession)}
        style={styles.grow}
      />
      {s.mode === 'sets' && <Button variant="secondary" label="Skip set" onPress={() => api.act(skipSet)} style={styles.grow} />}
      <Button variant="danger" label="Stop" accessibilityLabel="Stop workout" onPress={stop} style={styles.grow} />
    </View>
  );

  let body;
  if (finished) {
    const sets = s.mode === 'sets' ? s.log.flat().filter((v) => v !== 'skipped').length : 0;
    body = (
      <GlassCard style={{ gap: t.space.md }}>
        <Text style={[t.type.section, { color: t.ink }]}>Well done</Text>
        <Text style={[t.type.body, styles.nums, { color: t.ink }]}>
          {Math.max(1, Math.round(((s.ended ?? now) - s.started) / 60_000))} min ·{' '}
          {s.mode === 'sets' ? `${sets} ${sets === 1 ? 'set' : 'sets'}` : `${s.rounds} ${s.rounds === 1 ? 'round' : 'rounds'}`}
        </Text>
        <Button label="Finish" accessibilityLabel="Finish and save the workout" onPress={finish} style={styles.main} />
      </GlassCard>
    );
  } else if (s.mode === 'sets') {
    const x = s.plan[s.ex];
    const doneSets = s.log.flat().length;
    const allSets = s.plan.reduce((n, p) => n + p.sets, 0);
    const setNo = Math.min(x.sets, s.log[s.ex].length + (s.phase === 'rest' ? 0 : 1));
    const target = x.target !== null ? mmss(x.target) : x.reps ? `${x.reps} reps` : '';
    const main =
      s.phase === 'ready'
        ? { label: 'Start set', fn: startSet }
        : s.phase === 'set'
          ? { label: 'Done set', fn: (q: Session, n: number) => doneSet(q, n) }
          : { label: 'Skip rest', fn: skipRest };
    body = (
      <GlassCard style={{ gap: t.space.md }}>
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel="Sets done"
          accessibilityValue={{ min: 0, max: allSets, now: doneSets }}
          style={[styles.track, { backgroundColor: t.line }]}
        >
          <View style={[styles.bar, { backgroundColor: t.fill, width: `${allSets ? (doneSets / allSets) * 100 : 0}%` }]} />
        </View>
        <Text style={[t.type.largeTitle, { color: t.ink }]}>{x.name}</Text>
        <Text style={[t.type.body, styles.nums, { color: t.mute }]}>
          {`Set ${setNo} of ${x.sets}`}
          {target ? ` · ${target}` : ''}
        </Text>
        {!!x.note && <Text style={[t.type.body, { color: t.ink }]}>{x.note}</Text>}
        <ExerciseMedia url={x.media} />
        {clock}
        <Button label={main.label} onPress={() => api.act(main.fn)} style={styles.main} />
        {s.phase === 'rest' && (
          <Button
            variant="secondary"
            label="+15 s"
            accessibilityLabel="Add 15 seconds of rest"
            onPress={() => api.act((q) => addRest(q, 15))}
          />
        )}
        {controls}
      </GlassCard>
    );
  } else {
    body = (
      <GlassCard style={{ gap: t.space.md }}>
        {clock}
        <View style={[styles.row, styles.center, { gap: t.space.md }]}>
          <Text accessibilityLabel={`${s.rounds} rounds`} style={[t.type.section, styles.nums, { color: t.ink }]}>
            {s.rounds} {s.rounds === 1 ? 'round' : 'rounds'}
          </Text>
          <Button variant="secondary" label="+ Round" accessibilityLabel="Add a round" onPress={() => api.act(addRound)} />
        </View>
        {s.plan.map((x, i) => (
          <Pressable
            key={i}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: s.ticks[i] }}
            accessibilityLabel={`${x.name}${x.reps ? `, ${x.reps}` : ''}`}
            onPress={() => api.act((q) => tickExercise(q, i))}
            style={[styles.tickRow, { gap: t.space.md, borderColor: t.line }]}
          >
            <View style={[styles.box, { borderColor: s.ticks[i] ? t.fill : t.mute, backgroundColor: s.ticks[i] ? t.fill : 'transparent' }]}>
              {s.ticks[i] && <Text style={styles.tick}>✓</Text>}
            </View>
            <Text style={[t.type.body, { color: t.ink, flex: 1 }]}>{x.name}</Text>
            {!!x.reps && <Text style={[t.type.body, styles.nums, { color: t.mute }]}>{x.reps}</Text>}
          </Pressable>
        ))}
        {s.phase === 'ready' ? (
          <Button label="Start" accessibilityLabel="Start the clock" onPress={() => api.act(startSet)} style={styles.main} />
        ) : (
          <Button label="Finish" accessibilityLabel="Finish and save the workout" onPress={finish} style={styles.main} />
        )}
        {controls}
      </GlassCard>
    );
  }

  return (
    <ScrollView contentContainerStyle={{ padding: t.space.lg, gap: t.space.md, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
      <Text style={[t.type.small, { color: t.mute }]}>{s.name}</Text>
      {body}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  center: { alignItems: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap' },
  grow: { flexGrow: 1 },
  clock: { fontSize: 72, fontWeight: '700', fontVariant: ['tabular-nums'], letterSpacing: -1 },
  nums: { fontVariant: ['tabular-nums'] },
  main: { minHeight: 56 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  bar: { height: 6, borderRadius: 3 },
  tickRow: { flexDirection: 'row', alignItems: 'center', minHeight: 44, borderBottomWidth: StyleSheet.hairlineWidth },
  box: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  tick: { color: '#ffffff', fontSize: 14, fontWeight: '700' },
});
