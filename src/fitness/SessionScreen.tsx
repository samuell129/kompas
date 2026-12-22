// The workout timer (spec 8.12), laid out as obsidian_glass's standalone workout timer (owner,
// 2026-12-15, `workout-timer/workout-timer.html`). Sets: the workout's time and a progress bar on top,
// a red eyebrow ("Set 2 of 3" / "Rest"), the exercise, a big clock inside a ring (red set, green rest,
// orange over time), one main button (Start set N / Done set N / Skip rest), and the Sets list with a
// pill per set. AMRAP: the time-cap ring, "Round N done", this round's exercises to tick and every
// round's time. Stop after a set ends the workout so it can be saved; Finish saves once.
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import Svg, { Circle } from 'react-native-svg';
import { confirmAction } from '../ui/confirm';
import { Button } from '../ui/controls';
import { GlassCard } from '../ui/glass';
import { useTheme } from '../ui/useTheme';
import { ExerciseMedia } from './ExerciseMedia';
import {
  SKIPPED,
  addRest,
  addRound,
  amrapLeft,
  doneSet,
  exerciseElapsed,
  exerciseStats,
  finish as finishSession,
  hasProgress,
  jumpTo,
  pauseSession,
  restLeft,
  result,
  resumeSession,
  roundElapsed,
  setElapsed,
  skipRest,
  skipSet,
  startSet,
  tickExercise,
  type AmrapSession,
  type Session,
  type SetsSession,
} from './session';
import { useSession, type SessionApi } from './SessionProvider';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { PageScroll } from '../ui/PageScroll';
import { SECTION_HEADING } from '../ui/heading';

// The timer's own signal colours (Apple's system red, green and orange), as in the standalone timer.
const RED = '#FF3B30';
const GREEN = '#34C759';
// Behind white text: #FF3B30 gave 3.55:1, this red 5.4:1 (Phase 6).
const RED_FILL = '#d70015';
const ORANGE = '#FF9500';

const mmss = (sec: number) => {
  const v = Math.max(0, Math.round(sec));
  return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`;
};
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const workoutSeconds = (s: Session, now: number) => ((s.ended ?? (s.paused ?? now) - s.pausedFor) - s.started) / 1000;

/** The clock to show for a session: rest countdown, set time (a held exercise counts down, then over), AMRAP time left, else the workout's time. */
export function sessionClock(s: Session, now: number): { text: string; label: string } {
  if (s.mode === 'amrap') return { text: mmss(amrapLeft(s, now)), label: s.phase === 'finished' ? 'Done' : 'left' };
  if (s.phase === 'rest') return { text: mmss(restLeft(s, now)), label: 'rest' };
  const target = s.plan[s.ex]?.target ?? null;
  if (s.phase === 'set') {
    const el = setElapsed(s, now);
    if (target === null) return { text: mmss(el), label: 'set time' };
    return el <= target ? { text: mmss(target - el), label: 'left' } : { text: `+${mmss(el - target)}`, label: 'over' };
  }
  if (s.phase === 'ready') return { text: target !== null ? mmss(target) : '0:00', label: 'ready' };
  return { text: mmss(workoutSeconds(s, now)), label: 'Workout' };
}

/** How full the ring is (0–1) and its colour. */
function ringOf(s: Session, now: number): { part: number; color: string } {
  if (s.mode === 'amrap') {
    const cap = s.capMs / 1000;
    const left = amrapLeft(s, now);
    return { part: s.phase === 'ready' ? 0 : 1 - left / cap, color: s.phase === 'running' && left <= 60 ? ORANGE : RED };
  }
  if (s.phase === 'rest') return { part: s.restFor ? 1 - restLeft(s, now) / s.restFor : 1, color: GREEN };
  if (s.phase === 'set') {
    const el = setElapsed(s, now);
    const target = s.plan[s.ex]?.target ?? null;
    if (target === null) return { part: (el % 60) / 60, color: RED };
    return { part: Math.min(1, el / target), color: el > target ? ORANGE : RED };
  }
  return { part: 0, color: RED };
}

function Ring({ s, now, paused }: { s: Session; now: number; paused: boolean }) {
  const t = useTheme();
  const { text, label } = sessionClock(s, now);
  const { part, color } = ringOf(s, now);
  const field = t.dark ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.06)';
  const r = 54;
  const length = 2 * Math.PI * r;
  return (
    <View accessible accessibilityRole="timer" accessibilityLabel={`${label} ${text}`} style={styles.ring}>
      <Svg width="100%" height="100%" viewBox="0 0 120 120" style={StyleSheet.absoluteFill}>
        <Circle cx={60} cy={60} r={r} stroke={field} strokeWidth={9} fill="none" />
        <Circle
          cx={60}
          cy={60}
          r={r}
          stroke={color}
          strokeWidth={9}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${length} ${length}`}
          strokeDashoffset={length * (1 - Math.max(0, Math.min(1, part)))}
          transform="rotate(-90 60 60)"
          opacity={part > 0 ? 1 : 0}
        />
      </Svg>
      <Text testID="workout-clock" style={[styles.clock, { color: paused ? t.mute : t.ink }]}>
        {text}
      </Text>
      <Text style={[styles.clockSub, { color: t.mute }]}>{label}</Text>
    </View>
  );
}

function Top({ s, now, onDiscard }: { s: Session; now: number; onDiscard: () => void }) {
  const t = useTheme();
  const field = t.dark ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.06)';
  let part: number;
  let total: number;
  if (s.mode === 'amrap') {
    const cap = s.capMs / 1000;
    total = s.phase === 'ready' ? 0 : cap - amrapLeft(s, now);
    part = s.phase === 'finished' ? 1 : total / cap;
  } else {
    const all = s.plan.reduce((n, p) => n + p.sets, 0);
    part = all ? s.log.flat().length / all : 0;
    total = workoutSeconds(s, now);
  }
  return (
    <View style={[styles.top, { gap: t.space.md }]}>
      <View style={styles.topText}>
        <Text numberOfLines={1} style={[t.type.small, { color: t.mute }]}>
          {s.name}
        </Text>
        <Text style={[styles.total, { color: t.ink }]}>{mmss(total)}</Text>
      </View>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={s.mode === 'amrap' ? 'Time used' : 'Sets done'}
        accessibilityValue={{ min: 0, max: 100, now: Math.round(part * 100) }}
        style={[styles.track, { backgroundColor: field }]}
      >
        <View style={[styles.bar, { width: `${Math.min(100, part * 100)}%` }]} />
      </View>
      {s.phase === 'finished' && <TextButton label="Discard" accessibilityLabel="Discard workout" onPress={onDiscard} />}
    </View>
  );
}

function TextButton({ label, onPress, accessibilityLabel }: { label: string; onPress: () => void; accessibilityLabel?: string }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      hitSlop={8}
      style={styles.textBtn}
    >
      <Text style={[t.type.small, styles.underline, { color: t.mute }]}>{label}</Text>
    </Pressable>
  );
}

function Pill({ text, kind }: { text: string; kind: 'ok' | 'skipped' | 'now' | 'todo' }) {
  const t = useTheme();
  const field = t.dark ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.06)';
  const bg = kind === 'ok' ? 'rgba(52,199,89,0.18)' : kind === 'now' ? RED_FILL : field;
  const color = kind === 'ok' ? (t.dark ? '#6be08a' : '#0e6a31') : kind === 'now' ? '#ffffff' : t.mute;
  return (
    <View style={[styles.pill, { backgroundColor: bg }, kind === 'skipped' && { opacity: 0.6 }]}>
      <Text style={[styles.pillText, { color }]}>{text}</Text>
    </View>
  );
}

function Done({ title, line }: { title: string; line: string }) {
  const t = useTheme();
  return (
    <View style={[styles.center, { gap: 4, paddingTop: 8 }]}>
      <View style={styles.check}>
        <Text style={styles.checkMark}>✓</Text>
      </View>
      <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink, marginTop: 8 }]}>
        {title}
      </Text>
      <Text style={[t.type.body, styles.nums, { color: t.mute }]}>{line}</Text>
    </View>
  );
}

function SetsView({
  s,
  api,
  stop,
  discard,
  save,
}: {
  s: SetsSession;
  api: SessionApi;
  stop: () => void;
  discard: () => void;
  save: () => void;
}) {
  const t = useTheme();
  const now = api.now;
  const paused = s.paused !== null;
  const fin = s.phase === 'finished';
  const x = s.plan[s.ex];
  const all = s.plan.reduce((n, p) => n + p.sets, 0);
  const done = s.log.flat().filter((v) => v !== SKIPPED).length;
  const set = Math.min(s.log[s.ex].length + 1, x.sets);
  const target = x.target !== null ? `${mmss(x.target)} hold` : x.reps ? `${x.reps} reps` : '';
  const main = (label: string, fn: (q: Session, n: number) => Session, a11y?: string) => (
    <Button label={label} accessibilityLabel={a11y} onPress={() => api.act(fn)} style={[styles.main, { backgroundColor: RED_FILL }]} />
  );
  return (
    <>
      <GlassCard style={[styles.center, { gap: t.space.md }]}>
        <Top s={s} now={now} onDiscard={discard} />
        {fin ? (
          <Done title="Workout done" line={`${mmss(workoutSeconds(s, now))} in all, ${done} of ${all} sets`} />
        ) : (
          <View style={[styles.center, { gap: 2, alignSelf: 'stretch' }]}>
            <Text style={styles.eyebrow}>
              {paused ? 'Paused, ' : ''}
              {s.phase === 'rest' ? 'Rest' : `Set ${set} of ${x.sets}`}
            </Text>
            <Text {...SECTION_HEADING} style={[styles.title, { color: t.ink }]}>
              {s.phase === 'rest' ? `Next: ${x.name}` : x.name}
            </Text>
            {!!target && s.phase !== 'rest' && <Text style={[styles.target, { color: t.mute }]}>{target}</Text>}
            <Ring s={s} now={now} paused={paused} />
            {!!x.note && s.phase !== 'rest' && <Text style={[t.type.small, { color: t.mute, textAlign: 'center' }]}>{x.note}</Text>}
            {s.phase !== 'rest' && <ExerciseMedia url={x.media} />}
          </View>
        )}
        <View style={[styles.btns, { gap: t.space.sm }]}>
          {fin ? (
            <Button
              label="Finish"
              accessibilityLabel="Finish and save the workout"
              onPress={save}
              style={[styles.main, { backgroundColor: RED_FILL }]}
            />
          ) : paused ? (
            main('Resume', resumeSession)
          ) : s.phase === 'ready' ? (
            main(`Start set ${set}`, startSet)
          ) : s.phase === 'set' ? (
            main(`Done set ${set}`, (q, n) => doneSet(q, n))
          ) : (
            <>
              <Button
                variant="secondary"
                label="+15 s"
                accessibilityLabel="Add 15 seconds of rest"
                onPress={() => api.act((q) => addRest(q, 15))}
              />
              {main('Skip rest', skipRest)}
            </>
          )}
        </View>
        {!fin && (
          <View style={[styles.btns, { gap: t.space.sm }]}>
            {!paused && <Button variant="secondary" label="Pause" onPress={() => api.act(pauseSession)} />}
            <Button variant="secondary" label="Stop" accessibilityLabel="Stop workout" onPress={stop} />
          </View>
        )}
        {!fin && !paused && (s.phase === 'set' || s.phase === 'ready') && (
          <TextButton label="Skip this set" onPress={() => api.act(skipSet)} />
        )}
      </GlassCard>
      <GlassCard testID="sets-list" style={{ gap: 4 }}>
        <View style={[styles.secHead, { gap: t.space.sm }]}>
          <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink }]}>
            Sets
          </Text>
          <Text style={[t.type.small, { color: t.mute }]}>{`${s.log.flat().length} of ${all}`}</Text>
        </View>
        {s.plan.map((p, i) => {
          const full = s.log[i].length >= p.sets;
          const cur = i === s.ex && !fin;
          return (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityLabel={`${p.name}: ${s.log[i].length} of ${p.sets} sets done${cur ? ', current' : ''}`}
              onPress={() => api.act((q, n) => jumpTo(q, i, n))}
              style={({ hovered }: { hovered?: boolean }) => [
                styles.exRow,
                cur
                  ? { backgroundColor: 'rgba(255,59,48,0.10)' }
                  : hovered && { backgroundColor: t.dark ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.06)' },
              ]}
            >
              <View style={styles.exName}>
                <Text style={[t.type.body, { color: full ? t.mute : t.ink, fontWeight: '600' }]}>{p.name}</Text>
                <Text style={[t.type.small, { color: t.mute }]}>{`${p.sets} × ${p.reps || '—'}, rest ${mmss(p.rest)}`}</Text>
              </View>
              <View style={styles.pills}>
                {Array.from({ length: p.sets }, (_, k) => {
                  const l = s.log[i][k];
                  if (l !== undefined)
                    return (
                      <Pill
                        key={k}
                        text={l === SKIPPED || l === 'skipped' ? '–' : l}
                        kind={l === SKIPPED || l === 'skipped' ? 'skipped' : 'ok'}
                      />
                    );
                  return <Pill key={k} text={String(k + 1)} kind={cur && k === s.log[i].length ? 'now' : 'todo'} />;
                })}
              </View>
            </Pressable>
          );
        })}
      </GlassCard>
    </>
  );
}

function AmrapView({
  s,
  api,
  stop,
  discard,
  save,
}: {
  s: AmrapSession;
  api: SessionApi;
  stop: () => void;
  discard: () => void;
  save: () => void;
}) {
  const t = useTheme();
  const now = api.now;
  const paused = s.paused !== null;
  const fin = s.phase === 'finished';
  const times = s.roundTimes ?? [];
  const avg = times.length ? times.reduce((a, b) => a + b, 0) / times.length : 0;
  const extra = s.ticks.filter(Boolean).length;
  const roundsLabel = `${plural(s.rounds, 'round')}${extra ? ` + ${plural(extra, 'exercise')}` : ''}`;
  const cur = s.ticks.findIndex((v) => !v);
  const main = (label: string, fn: (q: Session, n: number) => Session) => (
    <Button label={label} onPress={() => api.act(fn)} style={[styles.main, { backgroundColor: RED_FILL }]} />
  );
  const used = fin ? ((s.ended ?? s.at) - s.at) / 1000 : 0;
  return (
    <>
      <GlassCard style={[styles.center, { gap: t.space.md }]}>
        <Top s={s} now={now} onDiscard={discard} />
        {fin ? (
          <Done title={roundsLabel} line={`${mmss(used)} of ${mmss(s.capMs / 1000)}${avg ? `, ${mmss(avg)} per round` : ''}`} />
        ) : (
          <View style={[styles.center, { gap: 2, alignSelf: 'stretch' }]}>
            <Text style={styles.eyebrow}>
              {paused ? 'Paused, ' : ''}
              {s.phase === 'ready' ? `AMRAP, ${mmss(s.capMs / 1000)}` : `Round ${s.rounds + 1}`}
            </Text>
            <Text {...SECTION_HEADING} style={[styles.title, { color: t.ink }]}>
              {s.phase === 'ready' ? 'As many rounds as possible' : `${plural(s.rounds, 'round')} done`}
            </Text>
            <Ring s={s} now={now} paused={paused} />
            <Text style={[styles.target, styles.nums, { color: t.mute }]}>
              {s.phase === 'running'
                ? `This round ${mmss(roundElapsed(s, now))}${times.length ? `, last ${mmss(times[times.length - 1])}, average ${mmss(avg)}` : ''}`
                : plural(s.plan.length, 'exercise') + ' a round'}
            </Text>
          </View>
        )}
        <View style={[styles.btns, { gap: t.space.sm }]}>
          {fin ? (
            <Button
              label="Finish"
              accessibilityLabel="Finish and save the workout"
              onPress={save}
              style={[styles.main, { backgroundColor: RED_FILL }]}
            />
          ) : paused ? (
            main('Resume', resumeSession)
          ) : s.phase === 'ready' ? (
            main(`Start ${mmss(s.capMs / 1000)}`, startSet)
          ) : (
            main(`Round ${s.rounds + 1} done`, (q, n) => addRound(q, n))
          )}
        </View>
        {!fin &&
          (s.phase === 'ready' ? (
            <TextButton label="Cancel" accessibilityLabel="Stop workout" onPress={stop} />
          ) : (
            <View style={[styles.btns, { gap: t.space.sm }]}>
              {!paused && <Button variant="secondary" label="Pause" onPress={() => api.act(pauseSession)} />}
              <Button variant="secondary" label="Stop" accessibilityLabel="Stop workout" onPress={stop} />
            </View>
          ))}
      </GlassCard>
      {!fin && (
        <GlassCard testID="round-list" style={{ gap: 4 }}>
          <View style={[styles.secHead, { gap: t.space.sm }]}>
            <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink }]}>
              {s.phase === 'running' ? `Round ${s.rounds + 1}` : 'One round'}
            </Text>
            <Text style={[t.type.small, { color: t.mute }]}>{`${extra} of ${s.plan.length}`}</Text>
          </View>
          <View style={styles.amHead}>
            <Text style={[styles.colHead, { color: t.mute, flex: 1, paddingLeft: 36 }]}>Exercise</Text>
            <Text style={[styles.colHead, styles.colNow, { color: t.mute }]}>This round</Text>
            <Text style={[styles.colHead, styles.colHist, { color: t.mute }]}>Last, Avg</Text>
          </View>
          {s.plan.map((p, i) => {
            const on = s.ticks[i];
            const isCur = !on && s.phase === 'running' && i === cur;
            const took = s.curTimes?.[i];
            const el = isCur ? exerciseElapsed(s, now) : 0;
            const over = isCur && p.target !== null && el > p.target;
            const { last, avg } = exerciseStats(s, i);
            const nowText = on && typeof took === 'number' ? mmss(took) : isCur ? mmss(el) : p.target !== null ? mmss(p.target) : '–';
            const nowColor = on ? (t.dark ? '#6be08a' : '#1f8f3a') : over ? ORANGE : isCur ? RED : t.mute;
            return (
              <View key={i} style={[styles.amItem, isCur && { backgroundColor: 'rgba(255,59,48,0.10)' }]}>
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on, disabled: s.phase !== 'running' }}
                  accessibilityLabel={`${p.name}${p.reps ? `, ${p.reps}` : ''}`}
                  disabled={s.phase !== 'running'}
                  onPress={() => api.act((q, n) => tickExercise(q, i, n))}
                  style={[styles.amRow, s.phase !== 'running' && { opacity: 0.75 }]}
                >
                  <View style={[styles.circle, on && { backgroundColor: GREEN }]}>{on && <Text style={styles.circleMark}>✓</Text>}</View>
                  <View style={[styles.exName, { flex: 1 }]}>
                    <Text style={[t.type.body, { color: on ? t.mute : t.ink, fontWeight: '600' }, on && styles.strike]}>{p.name}</Text>
                    <Text style={[t.type.small, { color: t.mute }]}>{`${p.reps || '—'}${p.note ? `, ${p.note}` : ''}`}</Text>
                  </View>
                  <View accessible accessibilityLabel={`${p.name} this round ${nowText}`} style={styles.colNow}>
                    <Text style={[styles.exTime, { color: nowColor }, !on && !isCur && styles.exWait]}>{nowText}</Text>
                    {over && p.target !== null && (
                      <Text style={[styles.overText, { color: ORANGE }]}>{`+${mmss(el - p.target)} over`}</Text>
                    )}
                  </View>
                  <View
                    accessible
                    accessibilityLabel={
                      last === null ? `${p.name} no earlier round` : `${p.name} last ${mmss(last)}, average ${mmss(avg ?? last)}`
                    }
                    style={styles.colHist}
                  >
                    {last === null ? null : (
                      <>
                        <Text style={[styles.hist, { color: t.mute }]}>
                          last <Text style={{ color: t.ink, fontWeight: '700' }}>{mmss(last)}</Text>
                        </Text>
                        <Text style={[styles.hist, { color: t.mute }]}>
                          avg <Text style={{ color: t.ink, fontWeight: '700' }}>{mmss(avg ?? last)}</Text>
                        </Text>
                      </>
                    )}
                  </View>
                </Pressable>
                {isCur && !paused && (
                  <Button
                    label={`${p.name} finished`}
                    onPress={() => api.act((q, n) => tickExercise(q, i, n))}
                    style={[styles.exDone, { backgroundColor: RED_FILL }]}
                  />
                )}
              </View>
            );
          })}
          <Text style={[t.type.small, { color: t.mute, marginTop: 8 }]}>
            Tick each exercise when you finish it; its time is the time since the one before. A timed exercise beeps twice at its time and
            keeps counting until you tick it.
          </Text>
        </GlassCard>
      )}
      <GlassCard testID="rounds-list" style={{ gap: 8 }}>
        <View style={[styles.secHead, { gap: t.space.sm }]}>
          <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink }]}>
            Rounds
          </Text>
          {times.length > 0 && <Text style={[t.type.small, { color: t.mute }]}>{times.length}</Text>}
        </View>
        {times.length ? (
          <View style={styles.pills}>
            {times.map((r, i) => (
              <Pill key={i} text={mmss(r)} kind="ok" />
            ))}
          </View>
        ) : (
          <Text style={[t.type.body, { color: t.mute }]}>Every finished round shows here with its time.</Text>
        )}
      </GlassCard>
    </>
  );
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
          <Text style={[t.type.body, { color: t.onWall2 }]}>No workout running. Start one from a routine or the Work out card.</Text>
        )}
      </View>
    );

  const discard = () =>
    confirmAction('Discard workout?', 'Nothing from this workout is saved.', 'Discard', () => {
      api.stop();
      onClose();
    });
  // Stop with something done ends the workout and shows it, to save or discard; before that it discards.
  const stop = () =>
    hasProgress(s)
      ? api.act((q, n) => finishSession(q, n))
      : confirmAction('Stop workout?', 'Nothing from this workout is saved.', 'Stop', () => {
          api.stop();
          onClose();
        });
  const save = async () => {
    if (await api.finish()) onClose(); // a failed save stays here and says so
  };
  if (s.plan.length === 0)
    return (
      <View style={[styles.page, { padding: t.space.lg, gap: t.space.md }]}>
        <Text style={[t.type.body, { color: t.ink }]}>This routine has no exercises.</Text>
        <Button
          label="Stop"
          accessibilityLabel="Stop workout"
          variant="secondary"
          onPress={() =>
            confirmAction('Stop workout?', 'Nothing from this workout is saved.', 'Stop', () => {
              api.stop();
              onClose();
            })
          }
        />
      </View>
    );

  const lines = s.phase === 'finished' ? (result(s, api.now).setsLog ?? []) : [];
  return (
    <PageScroll contentContainerStyle={{ padding: t.space.lg, gap: 14, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' }}>
      {s.mode === 'sets' ? (
        <SetsView s={s} api={api} stop={stop} discard={discard} save={save} />
      ) : (
        <AmrapView s={s} api={api} stop={stop} discard={discard} save={save} />
      )}
      {lines.length > 0 && (
        <GlassCard style={{ gap: 4 }}>
          {lines.map((l) => (
            <Text key={l} style={[t.type.small, styles.nums, { color: t.ink }]}>
              {l}
            </Text>
          ))}
        </GlassCard>
      )}
    </PageScroll>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  center: { alignItems: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
  topText: { minWidth: 0, maxWidth: '50%' },
  total: { fontSize: 18, fontWeight: '700', fontVariant: ['tabular-nums'] },
  track: { flex: 1, height: 8, borderRadius: 99, overflow: 'hidden' },
  bar: { height: 8, borderRadius: 99, backgroundColor: RED },
  eyebrow: { fontSize: 13, fontWeight: '700', color: RED },
  title: { fontSize: 26, fontWeight: '700', letterSpacing: -0.3, textAlign: 'center' },
  target: { fontSize: 15, fontWeight: '600', marginTop: 4, textAlign: 'center' },
  ring: { width: 240, maxWidth: '70%', aspectRatio: 1, marginTop: 14, marginBottom: 4, alignItems: 'center', justifyContent: 'center' },
  clock: { fontSize: 56, fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: -1.5, marginTop: -10 },
  clockSub: { position: 'absolute', top: '64%', fontSize: 13, fontWeight: '600' },
  btns: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', alignSelf: 'stretch' },
  main: { minHeight: 52, minWidth: 220, flexShrink: 1 },
  textBtn: { paddingVertical: 6, paddingHorizontal: 10 },
  underline: { textDecorationLine: 'underline' },
  check: { width: 72, height: 72, borderRadius: 36, backgroundColor: GREEN, alignItems: 'center', justifyContent: 'center' },
  checkMark: { color: '#ffffff', fontSize: 34, fontWeight: '700' },
  secHead: { flexDirection: 'row', alignItems: 'baseline', marginBottom: 6 },
  exRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 12,
    padding: 10,
    borderRadius: 14,
  },
  amItem: { borderRadius: 14, padding: 10, gap: 8 },
  amRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  amHead: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, paddingHorizontal: 10 },
  colHead: { fontSize: 12, fontWeight: '600' },
  colNow: { width: 66, alignItems: 'flex-end', textAlign: 'right' },
  colHist: { width: 74, alignItems: 'flex-end', textAlign: 'right' },
  exTime: { fontSize: 17, fontWeight: '800', fontVariant: ['tabular-nums'] },
  exWait: { fontSize: 15, fontWeight: '600' },
  overText: { fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
  hist: { fontSize: 12, fontVariant: ['tabular-nums'] },
  exDone: { minHeight: 44, marginLeft: 36 },
  exName: { flexShrink: 1, minWidth: 0 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  pill: { minWidth: 34, height: 26, paddingHorizontal: 7, borderRadius: 99, alignItems: 'center', justifyContent: 'center' },
  pillText: { fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  circle: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: GREEN, alignItems: 'center', justifyContent: 'center' },
  circleMark: { color: '#ffffff', fontSize: 14, fontWeight: '700' },
  strike: { textDecorationLine: 'line-through' },
  nums: { fontVariant: ['tabular-nums'] },
});
