// Worship's parts on a record's screen (spec 8.14, owner's draft stage6-worship-sbor.png): a song's
// lyrics in its order with a large-text Stage view to sing from (chords on or off), and a setlist's
// songs in order, each with its key and singer.
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Modal } from '../ui/Modal';
import { Pressable } from '../ui/Pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRecordList, useRecords } from '../records/useRecords';
import { TextField } from '../ui/controls';
import { Lines } from '../ui/Rows';
import { TextButton } from '../ui/SectionTitle';
import { GlassCard } from '../ui/glass';
import { useTheme } from '../ui/useTheme';
import { EXTRAS, type ExtraProps } from './godExtras';
import {
  GOD_FOLDERS,
  lyricParts,
  segments,
  songMatches,
  songSequence,
  toSetlist,
  toSong,
  type LyricPart,
  type SetlistSong,
} from './godModel';
import { Empty, GodRow } from './godUi';
import { shrink } from '../ui/press';
import { SECTION_HEADING } from '../ui/heading';

// ------------------------------------------------------------------ lyrics

function Lyrics({ parts, chords, big }: { parts: LyricPart[]; chords: boolean; big?: boolean }) {
  const t = useTheme();
  const ink = big ? '#ffffff' : t.ink;
  const size = big ? 28 : 16;
  return (
    <View style={{ gap: big ? 22 : 18 }}>
      {parts.map((p, i) => (
        <View key={`${p.label}-${i}`} style={{ gap: 4 }}>
          {!!p.label &&
            (big ? (
              <Text style={[styles.partLabel, { color: t.stageLabel }]}>{p.label}</Text>
            ) : (
              <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink }]}>
                {partName(p.label)}
              </Text>
            ))}
          {p.lines.map((line, j) => (
            <View key={j} style={styles.line}>
              {segments(line).map((s, k) => (
                <View key={k}>
                  {chords && (
                    <Text style={[styles.chord, { color: big ? t.stageChord : t.link, fontSize: big ? 17 : 13 }]}>{s.chord || ' '}</Text>
                  )}
                  <Text style={{ color: ink, fontSize: size, lineHeight: size * 1.3, fontWeight: big ? '600' : '400' }}>
                    {s.text || ' '}
                  </Text>
                </View>
              ))}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

function StageView({ name, info, parts, onClose }: { name: string; info: string; parts: LyricPart[]; onClose: () => void }) {
  const [chords, setChords] = useState(true);
  const mode = (label: string, on: boolean, press: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      onPress={press}
      style={[styles.seg, on && { backgroundColor: 'rgba(255,255,255,0.22)' }]}
    >
      <Text style={styles.segText}>{label}</Text>
    </Pressable>
  );
  return (
    <Modal visible animationType="fade" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
      <SafeAreaView testID="stage-view" style={styles.stage}>
        <View style={styles.stageTop}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close Stage view" onPress={onClose} hitSlop={10}>
            <Text style={styles.close}>✕</Text>
          </Pressable>
          <Text style={styles.info} numberOfLines={1}>
            {info}
          </Text>
        </View>
        <View style={styles.segs}>
          {mode('Lyrics', !chords, () => setChords(false))}
          {mode('Chords', chords, () => setChords(true))}
        </View>
        <ScrollView contentContainerStyle={{ padding: 22, paddingBottom: 80 }}>
          <Text style={styles.stageTitle}>{name}</Text>
          <Lyrics parts={parts} chords={chords} big />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const PARTS: Record<string, string> = { V: 'Verse', REF: 'Chorus', CH: 'Chorus', BR: 'Bridge', PRE: 'Pre-chorus' };
/** "V1" reads "Verse 1", "REF" "Chorus"; a name of the owner's own stays. */
export function partName(label: string): string {
  const m = /^(V|REF|CH|BR|PRE)\s*(\d*)$/i.exec(label.trim());
  return m ? [PARTS[m[1].toUpperCase()], m[2]].filter(Boolean).join(' ') : label;
}

/** The lyrics in the song's order, and over them the Stage view when it is open. */
function SongExtra({ entry, stage }: ExtraProps) {
  const song = toSong(entry);
  const parts = songSequence(lyricParts(entry.body), song.order);
  const info = [song.key && `Key ${song.key}`, song.tempo && `♩ ${song.tempo}`, song.time].filter(Boolean).join(', ');
  return (
    <>
      <GlassCard>{parts.length ? <Lyrics parts={parts} chords /> : <Empty text="No lyrics yet." />}</GlassCard>
      {stage?.open && <StageView name={song.name} info={info} parts={parts} onClose={stage.onClose} />}
    </>
  );
}

// ------------------------------------------------------------------ setlist

function SetlistExtra({ entry, viewOnly }: ExtraProps) {
  const t = useTheme();
  const records = useRecords();
  const setlist = toSetlist(entry);
  const songs = useRecordList(GOD_FOLDERS.songs).map(toSong);
  const byId = new Map(songs.map((s) => [s.id, s]));
  const [picking, setPicking] = useState(false);
  const [query, setQuery] = useState('');
  const [typed, setTyped] = useState<Record<string, string>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<SetlistSong[] | null>(null);
  const id = setlist.id;

  const save = (list: SetlistSong[]) =>
    records.update(id, (f) => ({ ...f, songs: list.map((x) => Object.fromEntries(Object.entries(x).filter(([, v]) => v))) }));
  const flush = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (pending.current) void save(pending.current);
    pending.current = null;
  };
  useEffect(() => () => flush(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const list = setlist.songs;
  const nameOf = (s: SetlistSong) => byId.get(s.song)?.name ?? 'Song not found';
  // On the list as typed so far, so a key or singer not saved yet stays with its song.
  const change = (fn: (now: SetlistSong[]) => SetlistSong[]) => {
    const next = fn(pending.current ?? list);
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    pending.current = null;
    setTyped({});
    void save(next);
  };
  const move = (i: number, d: -1 | 1) =>
    change((now) => {
      const next = [...now];
      [next[i], next[i + d]] = [next[i + d], next[i]];
      return next;
    });
  const typeField = (i: number, field: 'key' | 'singer', v: string) => {
    setTyped((x) => ({ ...x, [`${i}-${field}`]: v }));
    const next = (pending.current ?? list).map((s, j) => (j === i ? { ...s, [field]: v.trim() } : s));
    pending.current = next;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 400);
  };
  const add = (songId: string) => {
    change((now) => [...now, { song: songId, ...(byId.get(songId)?.key ? { key: byId.get(songId)!.key } : {}) }]);
    setPicking(false);
    setQuery('');
  };
  const choices = songs.filter((s) => songMatches(s, query)).sort((a, b) => a.name.localeCompare(b.name, 'cs'));

  return (
    <GlassCard style={{ gap: t.space.sm }}>
      <View style={styles.head}>
        <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink, flex: 1 }]}>
          Songs
        </Text>
        {!viewOnly && <TextButton label="Add a song" onPress={() => setPicking((p) => !p)} />}
      </View>
      {list.map((s, i) => {
        const name = nameOf(s);
        return (
          <View key={`${s.song}-${i}`} style={[styles.setRow, { borderTopColor: t.line }]}>
            <Text style={[t.type.small, { color: t.mute, width: 18 }]}>{i + 1}</Text>
            <View style={{ flex: 1, minWidth: 140 }}>
              <Text numberOfLines={1} style={[t.type.body, { color: t.ink, fontWeight: '600' }]}>
                {name}
              </Text>
            </View>
            <TextField
              accessibilityLabel={`Key for ${name}`}
              placeholder="Key"
              value={typed[`${i}-key`] ?? s.key ?? ''}
              editable={!viewOnly}
              onChangeText={(v) => typeField(i, 'key', v)}
              containerStyle={{ width: 70 }}
            />
            <TextField
              accessibilityLabel={`Singer for ${name}`}
              placeholder="Singer"
              value={typed[`${i}-singer`] ?? s.singer ?? ''}
              editable={!viewOnly}
              onChangeText={(v) => typeField(i, 'singer', v)}
              containerStyle={{ width: 110 }}
            />
            {!viewOnly && (
              <>
                <Small label={`Move ${name} up`} text="↑" disabled={i === 0} onPress={() => move(i, -1)} />
                <Small label={`Move ${name} down`} text="↓" disabled={i === list.length - 1} onPress={() => move(i, 1)} />
                <Small label={`Remove ${name}`} text="✕" onPress={() => change((now) => now.filter((_, j) => j !== i))} />
              </>
            )}
          </View>
        );
      })}
      {!list.length && <Empty text="No songs yet. Add them in the order you'll play them." />}
      {picking && !viewOnly && (
        <View style={{ gap: t.space.sm, marginTop: t.space.sm }}>
          <TextField accessibilityLabel="Find a song" placeholder="Find a song…" value={query} onChangeText={setQuery} autoFocus />
          <Lines>
            {choices.slice(0, 30).map((s) => (
              <GodRow
                key={s.id}
                title={s.name}
                line={s.author}
                right={<Small label={`Add ${s.name}`} text="+" onPress={() => add(s.id)} />}
                onPress={() => add(s.id)}
              />
            ))}
          </Lines>
          {!choices.length && <Empty text={songs.length ? 'No song matches.' : 'No songs yet: add them on the Worship page.'} />}
        </View>
      )}
    </GlassCard>
  );
}

function Small({ label, text, onPress, disabled }: { label: string; text: string; onPress: () => void; disabled?: boolean }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [
        styles.small,
        { borderColor: t.line, backgroundColor: t.glass2 },
        disabled && { opacity: 0.35 },
        shrink(pressed),
      ]}
    >
      <Text style={{ color: t.ink, fontSize: 15, fontWeight: '600' }}>{text}</Text>
    </Pressable>
  );
}

EXTRAS[GOD_FOLDERS.songs] = SongExtra;
EXTRAS[GOD_FOLDERS.setlists] = SetlistExtra;

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  partLabel: { fontSize: 14, fontWeight: '700' },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end' },
  chord: { fontWeight: '700' },
  stage: { flex: 1, backgroundColor: '#111111' },
  stageTop: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingTop: 12 },
  close: { color: '#7fb2ff', fontSize: 22, fontWeight: '600' },
  info: { color: '#aaaaaa', fontSize: 14, marginLeft: 'auto' },
  segs: {
    flexDirection: 'row',
    marginHorizontal: 20,
    marginTop: 12,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 10,
    padding: 2,
  },
  seg: { flex: 1, alignItems: 'center', paddingVertical: 7, borderRadius: 8 },
  segText: { color: '#ffffff', fontWeight: '600', fontSize: 14 },
  stageTitle: { color: '#ffffff', fontSize: 26, fontWeight: '700', marginBottom: 14 },
  setRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: 8,
  },
  small: { width: 34, height: 34, borderRadius: 17, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
});
