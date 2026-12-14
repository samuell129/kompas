// Workout routines (spec 8.12): what a routine file holds and the sums the routine screens show.
//
// A routine is routines/<slug of the name>.md with `type: routine` and these fields:
//   id (ULID) · name · routineType (spec 8.12's `type`, renamed because `type: routine` is the record's own type) · length · difficulty · equipment · format: sets | amrap · timeCap (minutes, 5–60, default 20)
//   exercises as keyed fields `exercise-<key>: { name, sets, reps, rest, note, media, pos }`, one object each, so two
//   devices editing different exercises merge (spec 5.3). `reps` is a count ("12") or a time ("45 s", "1 min", "1:30");
//   `rest` is seconds (default 60); `media` is an https link to a GIF, image or short video (owner, 2026-12-14).
import type { IndexEntry } from '../data/fileIndex';
import { newUlid } from '../model/note';
import type { RecordFields } from '../records/records';

export interface Exercise {
  key: string;
  name: string;
  sets: number;
  reps: string;
  rest: number;
  note: string;
  media: string;
  pos: number;
}

export type RoutineFormat = 'sets' | 'amrap';

export interface Routine {
  id: string;
  name: string;
  type: string;
  length: string;
  difficulty: string;
  equipment: string;
  format: RoutineFormat;
  timeCap: number;
  exercises: Exercise[];
}

const PREFIX = 'exercise-';
const str = (v: unknown): string => (v === undefined || v === null ? '' : String(v));
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const num = (v: unknown, fallback: number) =>
  Number.isFinite(Number(v)) && v !== '' && v !== null && v !== undefined ? Number(v) : fallback;

function toExercise(key: string, v: unknown): Exercise | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  return {
    key,
    name: str(o.name),
    sets: clamp(Math.round(num(o.sets, 1)), 1, 20),
    reps: str(o.reps),
    rest: Math.max(0, Math.round(num(o.rest, 60))),
    note: str(o.note),
    media: str(o.media),
    pos: num(o.pos, 0),
  };
}

export function exercisesOf(f: RecordFields): Exercise[] {
  return Object.keys(f)
    .filter((k) => k.startsWith(PREFIX))
    .map((k) => toExercise(k.slice(PREFIX.length), f[k]))
    .filter((e): e is Exercise => e !== null)
    .sort((a, b) => a.pos - b.pos || a.key.localeCompare(b.key));
}

export function toRoutine(e: IndexEntry): Routine {
  const f = e.fields;
  // The Sets / AMRAP switch writes `format`; without it, a type such as "AMRAP" decides.
  const amrap = str(f.format) ? /amrap/i.test(str(f.format)) : /amrap/i.test(str(f.routineType));
  return {
    id: str(f.id),
    name: str(f.name),
    type: str(f.routineType),
    length: str(f.length),
    difficulty: str(f.difficulty),
    equipment: str(f.equipment),
    format: amrap ? 'amrap' : 'sets',
    timeCap: clamp(Math.round(num(f.timeCap, 20)), 5, 60),
    exercises: exercisesOf(f),
  };
}

/** "45 s", "45s", "1 min", "1:30" → seconds; a plain rep count ("12") → null. */
export function secondsOf(text: string): number | null {
  const t = text.trim().toLowerCase();
  let m = /^(\d+):(\d{2})$/.exec(t);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  m = /^(\d+(?:[.,]\d+)?)\s*(s|sec|secs|seconds?)$/.exec(t);
  if (m) return Math.round(Number(m[1].replace(',', '.')));
  m = /^(\d+(?:[.,]\d+)?)\s*(m|min|mins|minutes?)$/.exec(t);
  if (m) return Math.round(Number(m[1].replace(',', '.')) * 60);
  return null;
}

/** A rough length (obsidian_glass): each set ~40 s or its time, plus the rests, in whole minutes. */
export function estimateMinutes(exercises: Exercise[]): number {
  const s = exercises.filter((x) => x.name || x.reps).reduce((sum, x) => sum + x.sets * ((secondsOf(x.reps) ?? 40) + x.rest), 0);
  return Math.round(s / 60);
}

const plain = (e: Omit<Exercise, 'key'>) => ({
  name: e.name,
  sets: e.sets,
  reps: e.reps,
  rest: e.rest,
  ...(e.note ? { note: e.note } : {}),
  ...(e.media ? { media: e.media } : {}),
  pos: e.pos,
});

/** Adds an exercise after the last one. */
export function withExercise(fields: RecordFields, ex: Omit<Exercise, 'key'>, key: string = newUlid()): RecordFields {
  const last = exercisesOf(fields).reduce((m, e) => Math.max(m, e.pos), -1);
  return { ...fields, [PREFIX + key]: plain({ ...ex, pos: last + 1 }) };
}

export function editExercise(fields: RecordFields, key: string, change: Partial<Omit<Exercise, 'key'>>): RecordFields {
  const cur = exercisesOf(fields).find((e) => e.key === key);
  if (!cur) return fields;
  return { ...fields, [PREFIX + key]: plain({ ...cur, ...change }) };
}

export function removeExercise(fields: RecordFields, key: string): RecordFields {
  const next = { ...fields };
  delete next[PREFIX + key];
  return next;
}

/**
 * Swaps the exercise with its neighbour above (-1) or below (1); unchanged at the ends. Only those
 * two fields change, and only their `pos`, so an edit to any other exercise on another device
 * merges cleanly.
 */
export function moveExercise(fields: RecordFields, key: string, dir: -1 | 1): RecordFields {
  const list = exercisesOf(fields);
  const i = list.findIndex((e) => e.key === key);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return fields;
  const [a, b] = [list[i], list[j]];
  // Equal positions (files from elsewhere) would not swap: put the moved one just past its neighbour.
  const [pa, pb] = a.pos === b.pos ? [b.pos + dir * 0.5, b.pos] : [b.pos, a.pos];
  const at = (e: Exercise, pos: number) => ({ ...(fields[PREFIX + e.key] as object), pos });
  return { ...fields, [PREFIX + a.key]: at(a, pa), [PREFIX + b.key]: at(b, pb) };
}

/** How an exercise's media link shows: a looping video, an image, or nothing (only https links). */
export function mediaKind(url: string): 'video' | 'image' | null {
  if (!/^https:\/\/\S+$/i.test(url.trim())) return null;
  return /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(url) ? 'video' : 'image';
}
