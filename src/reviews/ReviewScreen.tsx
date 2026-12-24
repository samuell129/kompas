// A review (spec 8.16): the period with ‹ ›, what happened in it (habits, tasks, events, goals; by
// kind), the owner's text fields and the focus checklist. Opening a review writes nothing; its file
// appears the first time something is typed or ticked (src/reviews/useReview.ts).
import { PageHeader } from '../ui/PageHeader';
import type { Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { newUlid } from '../model/note';
import { addItem, keyedItems, removeItem, itemKey, tickItem } from '../tasks/lists';
import { ChecklistText, Section } from '../tasks/TaskScreen';
import { useTyped } from '../ui/useTyped';
import { ArrowButton } from '../ui/ArrowButton';
import { Button, TextField } from '../ui/controls';
import { CardGrid, Span } from '../ui/CardGrid';
import { TickCircle } from '../ui/HabitRows';
import { RemovedRow, usePendingRemove } from '../ui/PendingRemove';
import { useTheme } from '../ui/useTheme';
import type { FixedWriter } from '../model/useFixedWriter';
import { parsePeriod, periodOf, shiftPeriod, weeksOf, type Period } from './period';
import { dayKey, parseKey } from '../days/dates';
import { dayStarted } from '../days/dayFields';
import { daysByKey } from '../days/habitStats';
import { useIndex } from '../data/useIndex';
import { useNow } from '../ui/useNow';
import { FOCUS_KEYS, REVIEW_CHECKLIST, REVIEW_TEXT } from './reviews';
import { useReview, useReviewWriter } from './useReview';
import { LongBody } from './LongBody';
import { MonthBody } from './MonthBody';
import { WeekBody } from './WeekBody';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { PageScroll } from '../ui/PageScroll';
import { usePhoneTop } from '../ui/phoneTop';
import { NOT_PRINTED, usePaper } from '../ui/paper';

export type ReviewNav = { onOpen: (href: Href) => void; onBack: () => void };

export function ReviewScreen({ periodKey, onOpen, onBack }: { periodKey: string } & ReviewNav) {
  const t = useTheme();
  const [key, setKey] = useState(periodKey);
  const [seen, setSeen] = useState(periodKey);
  if (periodKey !== seen) {
    setSeen(periodKey);
    setKey(periodKey);
  }
  const p = parsePeriod(key);
  if (!p) {
    return (
      <View style={[styles.missing, { gap: t.space.md }]}>
        <Text style={[t.type.body, { color: t.onWall }]}>Not a review period</Text>
        <Button label="Back" variant="secondary" onPress={onBack} />
      </View>
    );
  }
  return <Review key={p.key} period={p} onMove={(n) => setKey(shiftPeriod(p, n).key)} onOpen={onOpen} />;
}

/** Hints inside the text boxes (owner's mockups 2026-12-14). */
const PLACEHOLDERS: Record<string, string> = {
  wentWell: 'Wins of the week',
  hard: 'What was hard',
  grateful: 'What I’m grateful for',
  highlights: 'Best moments of the month',
  lessons: 'What I learned',
  wins: 'Wins',
};
const FOCUS_HINT: Record<Period['kind'], { add: string; hint: string }> = {
  week: { add: 'Add item', hint: 'Up to three things that matter most next week.' },
  month: { add: 'Add goal', hint: 'What should next month bring?' },
  quarter: { add: 'Add item', hint: 'What to focus on next.' },
  year: { add: 'Add item', hint: 'What to focus on next.' },
};
const THIS: Record<Period['kind'], string> = { week: 'This week', month: 'This month', quarter: 'This quarter', year: 'This year' };
const fullDay = (d: string, year = false) =>
  parseKey(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(year ? { year: 'numeric' } : {}) });

function Review({ period: p, onMove, onOpen }: { period: Period; onMove: (n: number) => void; onOpen: (href: Href) => void }) {
  const t = useTheme();
  const phone = usePhoneTop() !== null;
  const fields = useReview(p.key);
  const writer = useReviewWriter(p.key);
  const today = dayKey(useNow(60_000));
  const byKey = daysByKey(useIndex((ix) => ix.inFolder('days')));
  const current = periodOf(p.kind, today);
  const title = p.kind === 'week' ? p.label.split(', ')[0] : p.label;
  const sub =
    p.kind === 'week'
      ? `${fullDay(p.start, p.start.slice(0, 4) !== p.end.slice(0, 4))} – ${fullDay(p.end, true)}`
      : p.kind === 'month'
        ? `${p.days.filter((d) => dayStarted(byKey.get(d) ?? null)).length} of ${p.days.length} days with a daily note, ${weeksOf(p).length} weeks`
        : null;
  const paper = usePaper('whole');
  return (
    <PageScroll {...paper} contentContainerStyle={[styles.content, { gap: t.space.md }]} keyboardShouldPersistTaps="handled">
      <PageHeader
        title={title}
        facts={sub ?? undefined}
        links={[
          {
            label: 'Habit tracker',
            onPress: () => onOpen('/habits' as Href),
            phone: { in: 'menu', icon: ['checklist', 'checklist'] },
            phoneOnly: true,
          },
          {
            label: 'Personal journal',
            onPress: () => onOpen('/journal' as Href),
            phone: { in: 'menu', icon: ['auto_stories', 'book'] },
            phoneOnly: true,
          },
        ]}
      >
        <View testID="review-nav" style={[styles.row, styles.nav]}>
          <ArrowButton dir="left" label="Previous" size={38} onPress={() => onMove(-1)} />
          <Button
            label={THIS[p.kind]}
            variant="secondary"
            onPress={() => onOpen(`/review/${current.key}` as Href)}
            disabled={current.key === p.key}
          />
          <ArrowButton dir="right" label="Next" size={38} onPress={() => onMove(1)} />
          {!phone && (
            <>
              <Button label="Habit tracker" variant="secondary" onPress={() => onOpen('/habits' as Href)} />
              <Button label="Personal journal" variant="secondary" onPress={() => onOpen('/journal' as Href)} />
              <Button label="Home" variant="secondary" onPress={() => onOpen('/' as Href)} />
            </>
          )}
        </View>
      </PageHeader>

      <CardGrid>
        {p.kind === 'week' && <WeekBody period={p} onOpen={onOpen} />}
        {p.kind === 'month' && <MonthBody period={p} onOpen={onOpen} />}
        {(p.kind === 'quarter' || p.kind === 'year') && <LongBody period={p} onOpen={onOpen} />}

        {REVIEW_TEXT[p.kind].map((f) => (
          <Span key={f.key} s={p.kind === 'week' ? 4 : 6}>
            <ReviewText
              label={f.label}
              placeholder={PLACEHOLDERS[f.key]}
              value={String(fields?.[f.key] ?? '')}
              onType={(v, base) => writer.type(f.key, v, base)}
            />
          </Span>
        ))}
        <Span>
          <FocusList label={REVIEW_CHECKLIST[p.kind]} {...FOCUS_HINT[p.kind]} fields={fields ?? {}} writer={writer} />
        </Span>
      </CardGrid>
    </PageScroll>
  );
}

function ReviewText({
  label,
  placeholder,
  value,
  onType,
}: {
  label: string;
  placeholder?: string;
  value: string;
  onType: (v: string, base: string) => void;
}) {
  const [text, setText, guard, base] = useTyped(value);
  return (
    <Section title={label} fill>
      <TextField
        accessibilityLabel={label}
        placeholder={placeholder}
        multiline
        value={text}
        onFocus={guard.onFocus}
        onBlur={guard.onBlur}
        onChangeText={(v) => {
          setText(v);
          onType(v, base);
        }}
        style={styles.multi}
      />
    </Section>
  );
}

function FocusList({
  label,
  add: addLabel,
  hint,
  fields,
  writer,
}: {
  label: string;
  add: string;
  hint: string;
  fields: Record<string, unknown>;
  writer: FixedWriter;
}) {
  const t = useTheme();
  const removals = usePendingRemove();
  const [text, setText] = useState('');
  const [adding, setAdding] = useState(false);
  const items = keyedItems(fields, FOCUS_KEYS);
  const add = () => {
    const clean = text.trim();
    if (!clean) return;
    setText('');
    void writer.change((f) => addItem(f, clean, newUlid(), FOCUS_KEYS));
  };
  return (
    <Section
      title={label}
      right={
        <Pressable {...NOT_PRINTED} accessibilityRole="button" hitSlop={8} onPress={() => setAdding(true)}>
          <Text style={{ color: t.link, fontSize: 15, fontWeight: '600' }}>{addLabel}</Text>
        </Pressable>
      }
    >
      {items.length === 0 && !adding && (
        <Text {...NOT_PRINTED} style={{ color: t.mute, fontSize: 15 }}>
          {hint}
        </Text>
      )}
      {items.map((k) =>
        removals.removing(k.key) ? (
          <RemovedRow key={k.key} label={k.text} onUndo={() => removals.undo(k.key)} />
        ) : (
          <View key={k.key} style={styles.item}>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityLabel={k.text}
              accessibilityState={{ checked: k.done }}
              onPress={() => void writer.change((f) => tickItem(f, k.key, !k.done, FOCUS_KEYS))}
              hitSlop={6}
            >
              <TickCircle color={t.fill} checked={k.done} size={22} />
            </Pressable>
            <ChecklistText value={k.text} onSave={(text, base) => writer.type(itemKey(k.key, FOCUS_KEYS), text, base)} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Remove ${k.text}`}
              hitSlop={8}
              onPress={() => removals.remove(k.key, () => void writer.change((f) => removeItem(f, k.key, FOCUS_KEYS)))}
            >
              <Text style={{ color: t.mute, fontSize: 18 }}>×</Text>
            </Pressable>
          </View>
        ),
      )}
      {adding && (
        <TextField
          accessibilityLabel={`Add to ${label}`}
          placeholder={hint}
          value={text}
          onChangeText={setText}
          onSubmitEditing={add}
          onBlur={() => !text.trim() && setAdding(false)}
          autoFocus
          blurOnSubmit={false}
        />
      )}
    </Section>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  row: { flexDirection: 'row', alignItems: 'center' },
  head: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'flex-start', justifyContent: 'space-between' },
  // The buttons wrap onto more lines inside the screen width on the phone (owner, 2026-12-14).
  nav: { gap: 6, flexWrap: 'wrap', flexShrink: 1, maxWidth: '100%' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  multi: { minHeight: 90, textAlignVertical: 'top' },
});
