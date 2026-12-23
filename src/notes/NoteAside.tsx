// A note's picture and facts (A3 Gallery, step 7): a column beside the text when there is room, one small
// row above it on the phone.
import { onBadge } from '../ui/readable';
import type { ReactNode } from 'react';
import { Image } from 'expo-image';
import { router, type Href } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { homePicture } from '../settings/sharedSettings';
import { useSharedSettings } from '../settings/useSharedSettings';
import { Pressable } from '../ui/Pressable';
import { shrink } from '../ui/press';
import { useNow } from '../ui/useNow';
import { useTheme } from '../ui/useTheme';
import { noteFacts, type NotePlace } from './noteFacts';
import type { IndexedNote } from './noteIndex';

/** The editor's own width from which the column fits beside the text. */
export const SIDE_MIN = 720;
const COLUMN = 220;

function PlacePicture({ place, size }: { place: NotePlace; size: number }) {
  const box = { width: size, height: size, borderRadius: size * 0.24 };
  if (place.picture) return <Image accessibilityLabel="" source={homePicture(place.picture)} style={box} contentFit="cover" />;
  const icon = place.private
    ? { ios: 'lock.open.fill', android: 'lock_open', web: 'lock_open' }
    : { ios: 'folder.fill', android: 'folder', web: 'folder' };
  return (
    <View style={[box, styles.folder, { backgroundColor: place.color }]}>
      <SymbolView name={icon as never} size={size * 0.46} tintColor={onBadge(place.color ?? '')} />
    </View>
  );
}

export function NoteAside({
  content,
  body,
  index,
  side,
  children,
}: {
  content: string;
  body: string;
  index: IndexedNote[];
  /** As a column beside the text. */
  side: boolean;
  /** The section picker and the tags. */
  children: ReactNode;
}) {
  const t = useTheme();
  const { place, lines } = noteFacts(content, body, index, useSharedSettings(), useNow(60_000));
  const small = [t.type.small, { color: t.mute }];
  const name = place && (
    <Text numberOfLines={side ? 3 : 1} style={[t.type.body, { color: t.ink, fontWeight: '600' }]}>
      {place.name}
    </Text>
  );
  const link = (inside: ReactNode, style: object) =>
    place && (
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`Open ${place.name}`}
        onPress={() => router.push(place.href as Href)}
        style={({ pressed }) => [style, shrink(pressed)]}
      >
        {inside}
      </Pressable>
    );

  if (side)
    return (
      <ScrollView testID="note-aside" style={styles.column} contentContainerStyle={styles.columnIn} keyboardShouldPersistTaps="handled">
        <View style={styles.facts}>
          {place &&
            link(
              <>
                <PlacePicture place={place} size={place.picture ? 120 : 72} />
                {name}
              </>,
              styles.place,
            )}
          {lines.map((x) => (
            <Text key={x} style={small}>
              {x}
            </Text>
          ))}
        </View>
        {children}
      </ScrollView>
    );
  return (
    <>
      {(place || lines.length > 0) && (
        <View testID="note-facts" style={styles.row}>
          {place && link(<PlacePicture place={place} size={44} />, styles.rowPicture)}
          <View style={{ flex: 1, minWidth: 0 }}>
            {name}
            {lines.length > 0 && <Text style={small}>{lines.map((x, i) => (i ? x[0].toLowerCase() + x.slice(1) : x)).join(', ')}</Text>}
          </View>
        </View>
      )}
      {children}
    </>
  );
}

const styles = StyleSheet.create({
  column: { width: COLUMN, flexGrow: 0, flexShrink: 0 },
  columnIn: { paddingTop: 16, paddingBottom: 16 },
  facts: { paddingHorizontal: 16, gap: 4 },
  place: { alignItems: 'flex-start', gap: 10, marginBottom: 4 },
  folder: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 12 },
  rowPicture: { borderRadius: 11 },
});
