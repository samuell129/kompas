// Editors for the shared lists in Settings: journal questions and vitamins (habits have their own,
// HabitsEditor). Each change is made to the list as saved at that moment (by id or name, never by
// a stale copy) and saves it through settings.update; a failed save says so under the card. Text
// saves when the field loses focus.
import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { sameVitaminAs, slug, uniqueId } from '../days/dayFields';
import { newUlid } from '../model/note';
import { useSettings } from '../notes/NotesContext';
import { Button, TextField } from '../ui/controls';
import { GlassCard } from '../ui/glass';
import { useTheme } from '../ui/useTheme';
import { BIBLE_TRANSLATIONS } from './bibleTranslations';
import type { SharedSettings } from './sharedSettings';
import { useSharedSettings } from './useSharedSettings';
import { shrink } from '../ui/press';
import { SECTION_HEADING } from '../ui/heading';

/** Saves part of the shared settings; `error` is "Not saved: …" after a failure. */
export function useSaveSettings() {
  const settings = useSettings();
  const [error, setError] = useState<string | null>(null);
  const save = (patch: Parameters<typeof settings.update>[0]) => {
    setError(null);
    settings.update(patch).catch((e: unknown) => {
      console.warn('Saving settings failed', e);
      setError(`Not saved: ${e instanceof Error ? e.message : String(e)}`);
    });
  };
  return { save, error };
}

/** A text box that keeps what is typed and calls onSave (trimmed, only when changed) on blur or Enter. */
export function EditText({
  value,
  label,
  placeholder,
  onSave,
  style,
  multiline,
}: {
  value: string;
  label: string;
  placeholder?: string;
  /** Returning false refuses the text: the box goes back to the saved value. */
  onSave: (text: string) => boolean | void;
  style?: object;
  multiline?: boolean;
}) {
  const [text, setText] = useState(value);
  // Follow a value saved elsewhere (another device, a move) — React's pattern for derived state.
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    setText(value);
  }
  const commit = () => {
    const next = text.trim();
    if (next && next !== value && onSave(next) !== false) return;
    setText(value); // an emptied box goes back: removing is its own button
  };
  return (
    <TextField
      accessibilityLabel={label}
      placeholder={placeholder}
      value={text}
      onChangeText={setText}
      onBlur={commit}
      onSubmitEditing={commit}
      multiline={multiline}
      containerStyle={style}
    />
  );
}

/** A small round icon button (↑ ↓ ×). */
export function IconButton({ label, glyph, onPress, disabled }: { label: string; glyph: string; onPress: () => void; disabled?: boolean }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [
        styles.icon,
        { backgroundColor: t.glass2, borderColor: t.line },
        disabled && { opacity: 0.3 },
        shrink(pressed),
      ]}
    >
      <Text style={{ color: t.ink, fontSize: 15, fontWeight: '600' }}>{glyph}</Text>
    </Pressable>
  );
}

export function move<T>(list: T[], i: number, by: number): T[] {
  const j = i + by;
  if (j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

export function EditorCard({ title, hint, error, children }: { title: string; hint?: string; error: string | null; children: ReactNode }) {
  const t = useTheme();
  return (
    <GlassCard style={{ gap: 12 }}>
      <View style={{ gap: 2 }}>
        <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink }]}>
          {title}
        </Text>
        {hint ? <Text style={[t.type.small, { color: t.mute }]}>{hint}</Text> : null}
      </View>
      {children}
      {error ? <Text style={{ color: t.danger }}>{error}</Text> : null}
    </GlassCard>
  );
}

/** Text entry plus an Add button; clears after adding (onAdd returning false keeps the text). */
export function AddRow({ label, button, onAdd }: { label: string; button: string; onAdd: (text: string) => boolean | void }) {
  const [text, setText] = useState('');
  const add = () => {
    const next = text.trim();
    if (!next) return;
    if (onAdd(next) === false) return;
    setText('');
  };
  return (
    <View style={styles.row}>
      <TextField
        accessibilityLabel={label}
        placeholder={label}
        value={text}
        onChangeText={setText}
        onSubmitEditing={add}
        containerStyle={{ flex: 1 }}
      />
      <Button label={button} variant="secondary" onPress={add} />
    </View>
  );
}

/** Moves the item `at` finds by one place (in the list as it is now). */
const moveWhere = <T,>(list: T[], at: (x: T) => boolean, by: number): T[] => {
  const i = list.findIndex(at);
  return i < 0 ? list : move(list, i, by);
};

/**
 * A new question's id: from its text, plus a short random part, so it never is the id of a question
 * removed earlier (whose answers are still in the day files). Ids already given never change.
 */
const ids = (list: { id: string }[]) => list.map((x) => x.id);

export const newQuestionId = (text: string, taken: string[]): string =>
  uniqueId(`${slug(text).slice(0, 24) || 'q'}-${newUlid().slice(-6).toLowerCase()}`, taken);

export function JournalQuestionsEditor() {
  const { journalQuestions: list } = useSharedSettings();
  const { save, error } = useSaveSettings();
  type Questions = SharedSettings['journalQuestions'];
  const put = (fn: (now: Questions) => Questions) => save((s) => ({ journalQuestions: fn(s.journalQuestions) }));
  const add = (text: string) => put((now) => [...now, { id: newQuestionId(text, ids(now)), text }]);
  return (
    <EditorCard title="Journal questions" hint="Answers stay with their question when you reword it." error={error}>
      {list.map((q, i) => (
        <View key={q.id} style={styles.row}>
          <EditText
            value={q.text}
            label={`Question ${i + 1}`}
            multiline
            style={{ flex: 1 }}
            onSave={(text) => put((now) => now.map((x) => (x.id === q.id ? { ...x, text } : x)))}
          />
          <IconButton
            label={`Move question ${i + 1} up`}
            glyph="↑"
            disabled={i === 0}
            onPress={() => put((now) => moveWhere(now, (x) => x.id === q.id, -1))}
          />
          <IconButton
            label={`Move question ${i + 1} down`}
            glyph="↓"
            disabled={i === list.length - 1}
            onPress={() => put((now) => moveWhere(now, (x) => x.id === q.id, 1))}
          />
          <IconButton label={`Remove question ${i + 1}`} glyph="×" onPress={() => put((now) => now.filter((x) => x.id !== q.id))} />
        </View>
      ))}
      <AddRow label="New question" button="Add question" onAdd={add} />
    </EditorCard>
  );
}

export function VitaminsEditor() {
  const { vitamins: list } = useSharedSettings();
  const { save, error } = useSaveSettings();
  const put = (fn: (now: string[]) => string[]) => save((s) => ({ vitamins: fn(s.vitamins) }));
  // Ticks are kept by a key made from the name: a name that would share another vitamin's key is refused.
  const [clash, setClash] = useState<string | null>(null);
  // Any change to the list (here or on the other device) makes an earlier refusal old news.
  const [seenList, setSeenList] = useState(list);
  if (list.join('\n') !== seenList.join('\n')) {
    setSeenList(list);
    setClash(null);
  }
  const allowed = (name: string, self?: string) => {
    const other = sameVitaminAs(name, list, self);
    setClash(other === undefined ? null : `Already listed as ${other}.`);
    return other === undefined;
  };
  return (
    <EditorCard title="Vitamins" hint="Ticks are kept by name: a renamed vitamin starts with empty days." error={clash ?? error}>
      {list.map((v, i) => (
        <View key={`${v}-${i}`} style={styles.row}>
          <EditText
            value={v}
            label={`Vitamin ${v}`}
            style={{ flex: 1 }}
            onSave={(text) => allowed(text, v) && put((now) => (sameVitaminAs(text, now, v) ? now : now.map((x) => (x === v ? text : x))))}
          />
          <IconButton
            label={`Move ${v} up`}
            glyph="↑"
            disabled={i === 0}
            onPress={() => put((now) => moveWhere(now, (x) => x === v, -1))}
          />
          <IconButton
            label={`Move ${v} down`}
            glyph="↓"
            disabled={i === list.length - 1}
            onPress={() => put((now) => moveWhere(now, (x) => x === v, 1))}
          />
          <IconButton label={`Remove ${v}`} glyph="×" onPress={() => put((now) => now.filter((x) => x !== v))} />
        </View>
      ))}
      <AddRow
        label="New vitamin"
        button="Add vitamin"
        onAdd={(text) => allowed(text) && put((now) => (sameVitaminAs(text, now) ? now : [...now, text]))}
      />
    </EditorCard>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  icon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

/** Bible: the translation the verse of the day comes in (a bible.com version number). */
export function BibleEditor() {
  const t = useTheme();
  const { verseTranslation } = useSharedSettings();
  const { save, error } = useSaveSettings();
  const languages = [...new Set(BIBLE_TRANSLATIONS.map((x) => x.language))];
  return (
    <EditorCard
      title="Verse of the day"
      hint="The translation the verse comes in. A verse already saved for today stays; tomorrow's comes in the new one."
      error={error}
    >
      {languages.map((lang) => (
        <View key={lang} accessibilityRole="radiogroup" accessibilityLabel={lang} style={{ gap: 2 }}>
          <Text style={[t.type.small, { color: t.mute, marginTop: 4 }]}>{lang}</Text>
          {BIBLE_TRANSLATIONS.filter((x) => x.language === lang).map((x) => {
            const on = x.id === verseTranslation;
            return (
              <Pressable
                key={x.id}
                accessibilityRole="radio"
                accessibilityLabel={`${x.name} (${x.short})`}
                accessibilityState={{ checked: on }}
                onPress={() => save(() => ({ verseTranslation: x.id }))}
                style={[styles.choice, { borderColor: on ? t.link : t.line, backgroundColor: 'transparent' }]}
              >
                <View style={[styles.radio, { borderColor: on ? t.link : t.mute }]}>
                  {on ? <View style={[styles.radioDot, { backgroundColor: t.link }]} /> : null}
                </View>
                <Text style={[t.type.body, { color: t.ink, flex: 1 }]}>{x.name}</Text>
                <Text style={[t.type.small, { color: t.mute }]}>{x.short}</Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </EditorCard>
  );
}

const sameWord = (a: string, b: string) => a.toLocaleLowerCase('cs') === b.toLocaleLowerCase('cs');

/** Fitness (spec 8.11): workouts a week to aim for (0 = no goal, up to 14) and the words that make an event training. */
export function FitnessEditor() {
  const t = useTheme();
  const { workoutWeeklyGoal: goal, trainingWords: words } = useSharedSettings();
  const { save, error } = useSaveSettings();
  const step = (by: number) => save((s) => ({ workoutWeeklyGoal: Math.min(14, Math.max(0, Math.round(s.workoutWeeklyGoal) + by)) }));
  const put = (fn: (now: string[]) => string[]) => save((s) => ({ trainingWords: fn(s.trainingWords) }));
  const goalText = goal > 0 ? `${goal} ${goal === 1 ? 'workout' : 'workouts'}` : 'not set';
  return (
    <>
      <EditorCard title="Weekly goal" hint="Workouts a week; the Health & Fitness page shows how far you are." error={error}>
        <View style={[styles.row, { justifyContent: 'flex-start', gap: 12 }]}>
          <IconButton label="Fewer workouts a week" glyph="−" disabled={goal <= 0} onPress={() => step(-1)} />
          <Text
            accessible
            accessibilityLabel={`Weekly goal: ${goalText}`}
            style={[t.type.body, { color: t.ink, minWidth: 110, textAlign: 'center', fontVariant: ['tabular-nums'] }]}
          >
            {goal > 0 ? `${goal} a week` : 'No goal'}
          </Text>
          <IconButton label="More workouts a week" glyph="+" disabled={goal >= 14} onPress={() => step(1)} />
        </View>
      </EditorCard>
      <EditorCard title="Training words" hint="Calendar events whose title has one of these words show as training." error={null}>
        {words.map((w, i) => (
          <View key={`${w}-${i}`} style={styles.row}>
            <EditText
              value={w}
              label={`Training word ${w}`}
              style={{ flex: 1 }}
              onSave={(text) => put((now) => (now.some((x) => x !== w && sameWord(x, text)) ? now : now.map((x) => (x === w ? text : x))))}
            />
            <IconButton label={`Remove ${w}`} glyph="×" onPress={() => put((now) => now.filter((x) => x !== w))} />
          </View>
        ))}
        <AddRow
          label="New training word"
          button="Add word"
          onAdd={(text) => put((now) => (now.some((x) => sameWord(x, text)) ? now : [...now, text]))}
        />
      </EditorCard>
    </>
  );
}
