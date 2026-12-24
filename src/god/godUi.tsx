// Parts shared by the God pages (Stage 6): a row, an empty line, filter chips, the 56 px section
// picture, the list hooks and the small "New …" sheet.
import { EmptyState } from '../ui/EmptyState';
import type { Href } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Modal } from '../ui/Modal';
import { Image } from 'expo-image';
import type { IndexEntry } from '../data/fileIndex';
import { useRecordList } from '../records/useRecords';
import { homePicture } from '../settings/sharedSettings';
import { Button, Chip, TextField } from '../ui/controls';
import { GlassCard } from '../ui/glass';
import { useTheme } from '../ui/useTheme';
import type { GodFolder } from './godModel';
import { shrink } from '../ui/press';
import { useGrowIn } from '../ui/motion';
import { SECTION_HEADING } from '../ui/heading';
import { useReturnFocus } from '../ui/useReturnFocus';
import { readable } from '../ui/readable';
import { FilterStrip } from '../ui/FilterStrip';
import { usePhoneTop } from '../ui/phoneTop';

export const itemHref = (id: string): Href => `/god-item/${id}` as Href;

/** The live records of one God folder, converted. */
export function useGodList<T>(folder: GodFolder, to: (e: IndexEntry) => T): T[] {
  const entries = useRecordList(folder);
  return useMemo(() => entries.map(to), [entries, to]);
}

export function GodRow({
  title,
  line,
  left,
  right,
  onPress,
  label,
}: {
  title: string;
  line?: string;
  left?: ReactNode;
  right?: ReactNode;
  onPress?: () => void;
  label?: string;
}) {
  const t = useTheme();
  return (
    <View style={[styles.row, { borderTopColor: t.line, gap: t.space.sm }]}>
      {left}
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={label ?? title}
        onPress={onPress}
        disabled={!onPress}
        style={({ pressed }) => [{ flex: 1, minWidth: 0, paddingVertical: 8 }, shrink(pressed)]}
      >
        <Text numberOfLines={1} style={[t.type.body, { color: t.ink, fontWeight: '600' }]}>
          {title}
        </Text>
        {!!line && (
          <Text numberOfLines={1} style={[t.type.small, { color: t.mute }]}>
            {line}
          </Text>
        )}
      </Pressable>
      {right}
    </View>
  );
}

/** `action`: the button that fills the card (Add a book), so an empty card offers its next step. */
export function Empty({ text, action }: { text: string; action?: { label: string; onPress: () => void } }) {
  const t = useTheme();
  if (action) return <EmptyState text={text} action={action} />;
  return <Text style={[t.type.small, { color: t.mute, paddingVertical: 4 }]}>{text}</Text>;
}

/** A small count on a card's title row. */
export function Count({ n }: { n: number }) {
  const t = useTheme();
  return n ? <Text style={[t.type.small, { color: t.onWall2 }]}>{String(n)}</Text> : null;
}

export function FilterChips<V extends string>({
  options,
  value,
  onChange,
  inCard,
}: {
  options: readonly { value: V; label: string }[];
  value: V;
  onChange: (v: V) => void;
  inCard?: boolean;
}) {
  const phone = usePhoneTop() !== null;
  const chips = options.map((o) => (
    <Chip key={o.value} label={o.label} accessibilityLabel={o.label} selected={o.value === value} onPress={() => onChange(o.value)} />
  ));
  // On a phone page one row that swipes (option A, 23 Dec); inside a card it wraps, as on the PC.
  if (phone && !inCard) return <FilterStrip chosen={value}>{chips}</FilterStrip>;
  return (
    <View style={styles.chips} accessibilityRole="radiogroup">
      {chips}
    </View>
  );
}

/** A God section's picture (owner, 2026-12-16: bigger section icons, 56 px). */
export function SectionPicture({ picture, size = 56 }: { picture: string; size?: number }) {
  return (
    <Image
      testID="god-section-icon"
      accessibilityLabel=""
      source={homePicture(picture)}
      style={{ width: size, height: size, borderRadius: size / 4 }}
      contentFit="cover"
    />
  );
}

export type SectionTile = { label: string; picture: string; sub: string; href: string };

/** God's section tiles (also Health & Fitness's, owner 20 Dec): the picture left, the name and a line beside it. */
export function SectionTiles({ tiles, onOpen }: { tiles: SectionTile[]; onOpen: (href: Href) => void }) {
  const t = useTheme();
  return (
    <View style={[tileStyles.tiles, { gap: t.space.sm }]}>
      {tiles.map((x) => (
        <Pressable
          key={x.label}
          accessibilityRole="button"
          accessibilityLabel={x.label}
          accessibilityHint={x.sub}
          onPress={() => onOpen(x.href as Href)}
          style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
            tileStyles.tile,
            { backgroundColor: hovered ? t.line : t.glass2, borderColor: t.edge, borderRadius: 14 },
            shrink(pressed),
          ]}
        >
          <SectionPicture picture={x.picture} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={[t.type.body, { color: t.ink, fontWeight: '700' }]}>
              {x.label}
            </Text>
            <Text numberOfLines={2} style={[t.type.small, { color: t.mute }]}>
              {x.sub}
            </Text>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

const tileStyles = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap' },
  tile: {
    flexGrow: 1,
    flexShrink: 1, // narrower than its basis with large text
    flexBasis: 220,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
});

/** A small kind or key label. */
export function Tag({ text, color, bg }: { text: string; color?: string; bg?: string }) {
  const t = useTheme();
  return (
    <Text
      style={[
        styles.tag,
        { color: color ? readable(color, t.dark, bg ? 0.14 : 0) : t.mute, backgroundColor: bg ?? t.glass2, borderColor: t.edge },
      ]}
      numberOfLines={1}
    >
      {text}
    </Text>
  );
}

/** A typed field, or with `options` a row of choices (one, or several with `multi`: then the value is
 * the chosen options joined by commas). `initial` preselects a value. */
export type SheetField = {
  key: string;
  label: string;
  placeholder?: string;
  required?: boolean;
  options?: readonly { value: string; label: string }[];
  multi?: boolean;
  initial?: string;
};

/** "New study", "New reflection"…: a few fields and Create. */
export function NewSheet({
  title,
  fields,
  onCreate,
  onClose,
}: {
  title: string;
  fields: SheetField[];
  onCreate: (values: Record<string, string>) => void;
  onClose: () => void;
}) {
  const t = useTheme();
  const grow = useGrowIn();
  useReturnFocus();
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.filter((f) => f.initial !== undefined).map((f) => [f.key, f.initial as string])),
  );
  const toggle = (f: SheetField, v: string) =>
    setValues((x) => {
      if (!f.multi) return { ...x, [f.key]: x[f.key] === v ? '' : v };
      const set = new Set((x[f.key] ?? '').split(',').filter(Boolean));
      if (set.has(v)) set.delete(v);
      else set.add(v);
      return { ...x, [f.key]: [...set].join(',') };
    });
  const chosen = (f: SheetField, v: string) => (f.multi ? (values[f.key] ?? '').split(',').includes(v) : values[f.key] === v);
  const ok = fields.every((f) => !f.required || (values[f.key] ?? '').trim());
  const create = () => {
    if (!ok) return;
    onCreate(Object.fromEntries(fields.map((f) => [f.key, (values[f.key] ?? '').trim()])));
  };
  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <View style={[styles.backdrop, { backgroundColor: 'rgba(0,0,0,0.35)' }]}>
        <GlassCard testID="new-sheet" style={[styles.sheet, grow, { gap: t.space.md }]}>
          <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink }]}>
            {title}
          </Text>
          {fields.map((f, i) => (
            <View key={f.key} style={{ gap: 4 }}>
              <Text style={[t.type.small, { color: t.mute }]}>{f.label}</Text>
              {f.options ? (
                <View style={styles.chips}>
                  {f.options.map((o) => (
                    <Chip
                      key={o.value}
                      label={o.label}
                      accessibilityLabel={o.label}
                      selected={chosen(f, o.value)}
                      onPress={() => toggle(f, o.value)}
                    />
                  ))}
                </View>
              ) : (
                <TextField
                  accessibilityLabel={f.label}
                  autoFocus={i === 0}
                  placeholder={f.placeholder}
                  value={values[f.key] ?? ''}
                  onChangeText={(v) => setValues((x) => ({ ...x, [f.key]: v }))}
                  onSubmitEditing={create}
                />
              )}
            </View>
          ))}
          <View style={[styles.buttons, { gap: t.space.sm }]}>
            <Button label="Cancel" variant="secondary" onPress={onClose} />
            <Button label="Create" onPress={create} disabled={!ok} />
          </View>
        </GlassCard>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, minHeight: 48 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: {
    maxWidth: '50%', // a long one leaves room for the title beside it
    fontSize: 12,
    fontWeight: '700',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  sheet: { width: '100%', maxWidth: 440 },
  buttons: { flexDirection: 'row', justifyContent: 'flex-end' },
});
