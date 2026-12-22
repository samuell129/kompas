// The phone's round "+" (A3 Gallery, 22 Dec 2026): one sheet, Task, Event or Note. Each opens what the app
// already has: the New task dialog, the New event page, a new note.
import { router, type Href } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useRef, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dayKey } from '../days/dates';
import { useNotesService } from '../notes/NotesContext';
import { useNewTask } from '../tasks/NewTask';
import { useTheme } from './appearance';
import { Button } from './controls';
import { GlassCard } from './glass';
import { SECTION_HEADING } from './heading';
import { useKeyboardInset } from './keyboardInset';
import { useGrowFrom } from './motion';
import { NEW_SIZE, usePhoneLift } from './phoneRoom';
import { rowPress, shrink } from './press';
import { Pressable } from './Pressable';
import { useWebAppInsets } from './webAppInsets';
import { useWindowSize } from './useWindowSize';

const EDGE = 8;
const SHEET_MAX = 480;

const icon = (ios: string, web: string) => ({ ios, android: web, web }) as never;

/** `area`: the open page's area, so a task made on Work is a work task, as with that page's own button. */
export function NewButton({ area }: { area?: string }) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState(false);
  const grow = useGrowFrom(open, 'sheet');
  const typing = useKeyboardInset(true) > 0;
  // What was chosen opens only once the sheet is gone: a closing Modal gives the focus back to "+", which
  // would take it from the Title field of the New task dialog.
  const chosen = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (open) return;
    const make = chosen.current;
    chosen.current = null;
    make?.();
  }, [open]);
  const close = (make?: () => void) => {
    chosen.current = make ?? null;
    setPicked(!!make); // a choice opens at once (the iPhone's keyboard needs that); only Cancel shrinks back
    setOpen(false);
  };
  return (
    // The place stays while the button is hidden, so the tabs do not move.
    <View testID="new-place" pointerEvents="box-none" style={styles.place}>
      {!typing && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="New"
          onPress={() => {
            setPicked(false);
            setOpen(true);
          }}
          style={({ pressed }) => [styles.button, { backgroundColor: t.fill }, shrink(pressed)]}
        >
          <SymbolView name={icon('plus', 'add')} tintColor={t.onFill} size={28} />
        </Pressable>
      )}
      {grow.there && !picked && <NewSheet area={area} onClose={close} grow={grow} />}
    </View>
  );
}

function NewSheet({
  area,
  onClose,
  grow,
}: {
  area?: string;
  onClose: (make?: () => void) => void;
  grow: ReturnType<typeof useGrowFrom>;
}) {
  const t = useTheme();
  // The middle of "+", seen from the sheet: it comes out of the button and goes back into it.
  const { width } = useWindowSize();
  const sheet = Math.min(SHEET_MAX, width - 2 * EDGE);
  const x = width - EDGE - NEW_SIZE / 2 - (width - sheet) / 2;
  const y = usePhoneLift() + NEW_SIZE / 2;
  const insets = useSafeAreaInsets();
  const extra = useWebAppInsets();
  const newTask = useNewTask();
  const notes = useNotesService();
  const go = (href: string) => router.push(href as Href);
  const kinds = [
    { label: 'Task', icon: icon('checkmark.circle', 'task_alt'), make: () => newTask({ area }, (id) => go(`/task/${id}`)) },
    { label: 'Event', icon: icon('calendar', 'calendar_month'), make: () => go(`/event/new?date=${dayKey(new Date())}`) },
    { label: 'Note', icon: icon('doc.text', 'description'), make: () => void notes.createNote().then((r) => go(`/note/${r.localId}`)) },
  ];
  return (
    <Modal transparent animationType="none" visible onRequestClose={() => onClose()}>
      <Pressable
        accessibilityRole="none"
        onPress={() => onClose()}
        pointerEvents={grow.leaving ? 'none' : 'auto'}
        style={[styles.backdrop, grow.shade, { paddingBottom: Math.max(insets.bottom, extra.bottom, 10) }]}
      >
        <Pressable accessibilityRole="none" onPress={() => undefined} style={styles.sheetWrap}>
          <GlassCard testID="new-sheet" style={[styles.sheet, grow.from(`${x}px`, `calc(100% - ${y}px)`)]}>
            <Text {...SECTION_HEADING} style={[t.type.section, styles.heading, { color: t.ink }]}>
              New
            </Text>
            {kinds.map((k) => (
              <Pressable
                key={k.label}
                accessibilityRole="button"
                accessibilityLabel={k.label}
                onPress={() => onClose(k.make)}
                style={({ pressed }) => [styles.row, rowPress(pressed, 0)]}
              >
                <SymbolView name={k.icon} tintColor={t.link} size={24} />
                <Text style={[styles.rowText, { color: t.ink }]}>{k.label}</Text>
              </Pressable>
            ))}
            <Button label="Cancel" variant="secondary" onPress={() => onClose()} />
          </GlassCard>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  place: { width: NEW_SIZE, height: NEW_SIZE },
  button: {
    width: NEW_SIZE,
    height: NEW_SIZE,
    borderRadius: NEW_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
  },
  backdrop: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: EDGE, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheetWrap: { width: '100%', maxWidth: SHEET_MAX },
  sheet: { padding: 16, gap: 4 },
  heading: { marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52, paddingHorizontal: 8, borderRadius: 12 },
  rowText: { fontSize: 17, fontWeight: '600' },
});
