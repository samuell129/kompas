// A reflection opened for reading (owner, 22 Dec, docs/mockups/reflection-page.png, A): the text large and
// across the whole page, no boxes; Mark read, text size and Edit in a row at the bottom, under the thumb.
import { SymbolView } from 'expo-symbols';
import { Suspense, useContext, useState, type ReactNode } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import type { IndexEntry } from '../data/fileIndex';
import { dayKey } from '../days/dates';
import { RichEditor } from '../notes/rich/richEditorLoader';
import { useRecordWriter } from '../records/useRecordWriter';
import { Button } from '../ui/controls';
import { useTheme } from '../ui/useTheme';
import { KINDS, readingMinutes, shortDate, toReflection } from './godModel';
import { READING_SIZES, stepReadingSize, useReadingSize } from './readingSize';

/** Comfortable line length on a wide window. */
const COLUMN = 680;
const nothing = () => undefined;

export function ReflectionReader({ entry, onEdit }: { entry: IndexEntry; onEdit: () => void }) {
  const t = useTheme();
  const r = toReflection(entry);
  const writer = useRecordWriter(r.id);
  const size = useReadingSize();
  const [sizing, setSizing] = useState(false);
  const body = entry.body.trim();

  return (
    <View style={[styles.flex, { backgroundColor: t.solid ? t.solidCard : t.paper }]}>
      <ScrollView contentContainerStyle={styles.page}>
        <View style={styles.meta}>
          <Text style={[styles.kind, { color: t.ink, backgroundColor: t.glass2 }]}>{KINDS.find((k) => k.value === r.kind)!.label}</Text>
          {!!body && <Text style={[styles.metaText, { color: t.mute }]}>{`${readingMinutes(body)} min to read`}</Text>}
        </View>
        <Text accessibilityRole="header" style={[styles.title, { color: t.ink }]}>
          {r.name}
        </Text>
        {!!r.ref && <Text style={[styles.verse, { color: t.mute }]}>{r.ref}</Text>}
        {body ? (
          <Suspense fallback={null}>
            <RichEditor
              key={body}
              dom={{ matchContents: true, scrollEnabled: false }}
              value={body}
              docKey={0}
              editable={false}
              reading={size}
              dark={t.dark}
              palette={{ ink: t.ink, mute: t.mute, link: t.link, line: t.line, glass: t.glass2, accent: t.fill, code: t.glass2 }}
              onChange={nothing}
              onMenu={nothing}
              onOpenLink={(url) => {
                if (/^https?:/i.test(url)) void Linking.openURL(url).catch(nothing);
              }}
              onLinkQuery={nothing}
              onLinkKey={nothing}
            />
          </Suspense>
        ) : (
          <Text style={[t.type.body, { color: t.mute }]}>No text yet.</Text>
        )}
      </ScrollView>

      <ReadingBar
        above={
          sizing && (
            <View style={styles.barRow}>
              <Round label="Smaller text" disabled={size === READING_SIZES[0]} onPress={() => stepReadingSize(-1)}>
                <Text style={{ color: t.ink, fontSize: 15, fontWeight: '600' }}>A</Text>
              </Round>
              <Text style={[styles.sizeText, { color: t.mute }]}>{`${size} px`}</Text>
              <Round label="Larger text" disabled={size === READING_SIZES[READING_SIZES.length - 1]} onPress={() => stepReadingSize(1)}>
                <Text style={{ color: t.ink, fontSize: 23, fontWeight: '600' }}>A</Text>
              </Round>
            </View>
          )
        }
      >
        <View style={styles.flex}>
          <Button
            label={r.readOn ? `Read on ${shortDate(r.readOn)}` : 'Mark read'}
            variant={r.readOn ? 'secondary' : 'primary'}
            onPress={() => void writer.change((x) => ({ ...x, readOn: r.readOn ? undefined : dayKey(new Date()) }))}
          />
        </View>
        <Round label="Text size" expanded={sizing} onPress={() => setSizing((x) => !x)}>
          <Text style={{ color: t.ink, fontSize: 17, fontWeight: '600' }}>Aa</Text>
        </Round>
        <Round label="Edit" onPress={onEdit}>
          <SymbolView name={{ ios: 'pencil', android: 'edit', web: 'edit' } as never} tintColor={t.ink} size={20} />
        </Round>
      </ReadingBar>
    </View>
  );
}

/** The row of buttons that stays at the bottom while the page scrolls. */
export function ReadingBar({ above, children }: { above?: ReactNode; children: ReactNode }) {
  const t = useTheme();
  const bottom = useContext(SafeAreaInsetsContext)?.bottom ?? 0;
  return (
    <View
      style={[styles.bar, { borderColor: t.line, backgroundColor: t.solid ? t.solidCard : t.paper, paddingBottom: Math.max(12, bottom) }]}
      {...({ dataSet: { print: 'hide' } } as object)}
    >
      {above}
      <View style={styles.barRow}>{children}</View>
    </View>
  );
}

type RoundProps = { label: string; onPress: () => void; disabled?: boolean; expanded?: boolean; children: ReactNode };

function Round({ label, onPress, disabled = false, expanded, children }: RoundProps) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, expanded }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.round,
        { backgroundColor: expanded ? t.glass2 : 'transparent', borderColor: t.line },
        (pressed || disabled) && { opacity: 0.4 },
      ]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  page: { width: '100%', maxWidth: COLUMN + 40, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 40 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  kind: { fontSize: 13, fontWeight: '600', paddingHorizontal: 9, paddingVertical: 3, borderRadius: 9, overflow: 'hidden' },
  metaText: { fontSize: 14 },
  title: { fontSize: 30, lineHeight: 36, fontWeight: '700', marginTop: 10, marginBottom: 4 },
  verse: { fontSize: 16, fontWeight: '600', marginBottom: 16 },
  bar: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, gap: 10 },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    width: '100%',
    maxWidth: COLUMN + 40,
    alignSelf: 'center',
    paddingHorizontal: 20,
  },
  sizeText: { flex: 1, textAlign: 'center', fontSize: 14 },
  round: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
