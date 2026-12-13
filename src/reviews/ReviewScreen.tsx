// A review (spec 8.16): the period with ‹ ›, what happened in it (habits, tasks, events, goals; by
// kind), the owner's text fields and the focus checklist. Opening a review writes nothing; its file
// appears the first time something is typed or ticked (src/reviews/useReview.ts).
import type { Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { newUlid } from '../model/note';
import { addItem, keyedItems, removeItem, renameItem, tickItem } from '../tasks/lists';
import { ChecklistText, Section, useTyped } from '../tasks/TaskScreen';
import { ArrowButton } from '../ui/ArrowButton';
import { Button, TextField } from '../ui/controls';
import { CardGrid, Span } from '../ui/CardGrid';
import { TickCircle } from '../ui/HabitRows';
import { RemovedRow, usePendingRemove } from '../ui/PendingRemove';
import { useTheme } from '../ui/useTheme';
import type { FixedWriter } from '../model/useFixedWriter';
import { parsePeriod, shiftPeriod, type Period } from './period';
import { FOCUS_KEYS, REVIEW_CHECKLIST, REVIEW_TEXT } from './reviews';
import { useReview, useReviewWriter } from './useReview';
import { LongBody } from './LongBody';
import { MonthBody } from './MonthBody';
import { WeekBody } from './WeekBody';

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

function Review({ period: p, onMove, onOpen }: { period: Period; onMove: (n: number) => void; onOpen: (href: Href) => void }) {
  const t = useTheme();
  const fields = useReview(p.key);
  const writer = useReviewWriter(p.key);
  return (
    <ScrollView contentContainerStyle={[styles.content, { gap: t.space.md }]} keyboardShouldPersistTaps="handled">
      <View style={[styles.row, { gap: t.space.sm }]}>
        <ArrowButton dir="left" label="Previous" size={36} onPress={() => onMove(-1)} />
        <Text style={[t.type.section, { color: t.onWall, flex: 1, textAlign: 'center' }]}>{p.label}</Text>
        <ArrowButton dir="right" label="Next" size={36} onPress={() => onMove(1)} />
      </View>

      <CardGrid>
        {p.kind === 'week' && <WeekBody period={p} onOpen={onOpen} />}
        {p.kind === 'month' && <MonthBody period={p} onOpen={onOpen} />}
        {(p.kind === 'quarter' || p.kind === 'year') && <LongBody period={p} onOpen={onOpen} />}

        {REVIEW_TEXT[p.kind].map((f) => (
          <Span key={f.key} s={p.kind === 'week' ? 4 : 6}>
            <ReviewText label={f.label} value={String(fields?.[f.key] ?? '')} onType={(v) => writer.type(f.key, v)} />
          </Span>
        ))}
        <Span>
          <FocusList label={REVIEW_CHECKLIST[p.kind]} fields={fields ?? {}} writer={writer} />
        </Span>
      </CardGrid>
    </ScrollView>
  );
}

function ReviewText({ label, value, onType }: { label: string; value: string; onType: (v: string) => void }) {
  const [text, setText, guard] = useTyped(value);
  return (
    <Section title={label}>
      <TextField
        accessibilityLabel={label}
        multiline
        value={text}
        onFocus={guard.onFocus}
        onBlur={guard.onBlur}
        onChangeText={(v) => {
          setText(v);
          onType(v);
        }}
        style={styles.multi}
      />
    </Section>
  );
}

function FocusList({ label, fields, writer }: { label: string; fields: Record<string, unknown>; writer: FixedWriter }) {
  const t = useTheme();
  const removals = usePendingRemove();
  const [text, setText] = useState('');
  const items = keyedItems(fields, FOCUS_KEYS);
  const add = () => {
    const clean = text.trim();
    if (!clean) return;
    setText('');
    void writer.change((f) => addItem(f, clean, newUlid(), FOCUS_KEYS));
  };
  return (
    <Section title={label}>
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
            <ChecklistText value={k.text} onSave={(v) => void writer.change((f) => renameItem(f, k.key, v, FOCUS_KEYS))} />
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
      <TextField
        accessibilityLabel={`Add to ${label}`}
        placeholder="Add an item"
        value={text}
        onChangeText={setText}
        onSubmitEditing={add}
        blurOnSubmit={false}
      />
    </Section>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 120, maxWidth: 1400, width: '100%', alignSelf: 'center' },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  row: { flexDirection: 'row', alignItems: 'center' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  multi: { minHeight: 70, textAlignVertical: 'top' },
});
