// The running focus timer, floating above the tab bar on every screen (bottom of the window on a PC
// with the sidebar): the task's title (tap to open it), mm:ss, Pause/Resume, −5, +5, Stop, Mark done.
import { StyleSheet, Text, View } from 'react-native';
import { useWindowSize } from '../ui/useWindowSize';
import { Pressable } from '../ui/Pressable';
import { recordTitle } from '../records/RecordPicker';
import { useRecordById } from '../records/useRecords';
import { SIDEBAR_MIN_WIDTH } from '../ui/GlassTabBar';
import { usePhoneLift } from '../ui/phoneRoom';
import { useTheme } from '../ui/useTheme';
import { clock, remaining } from './focus';
import { useFocus, useFocusNow } from './FocusProvider';
import { SymbolView } from 'expo-symbols';
import { shrink } from '../ui/press';

/** Where the pill sits on a phone (above the tab bar), and where the Undo toast moves while it shows. */
export const PILL_BOTTOM = 100;
export const TOAST_ABOVE_PILL = 164;
/** Below this width (a small phone, or large text) the pill has two lines and is this much taller. */
const TWO_LINES = 360;
const SECOND_LINE = 40;

/** How far from the bottom a toast stands while the pill shows. */
export const useAbovePill = () => TOAST_ABOVE_PILL + (useWindowSize().width < TWO_LINES ? SECOND_LINE : 0);

/** docked: opened from the PC app's top bar, so it sits just under the bar. */
export function FocusPill({ onOpen, docked }: { onOpen: (taskId: string) => void; docked?: boolean }) {
  const t = useTheme();
  const focus = useFocus();
  const time = useFocusNow();
  const { width } = useWindowSize();
  const lift = usePhoneLift();
  const record = useRecordById(focus?.state?.taskId);
  if (!focus?.state) return null;

  const s = focus.state;
  const paused = s.endsAt === null;
  const title = record ? recordTitle(record) : s.title; // the current title, if it was renamed
  const wide = width >= SIDEBAR_MIN_WIDTH;
  // A small phone or large text: the title and Done get their own line, or Done would stand outside the pill.
  const two = width < TWO_LINES;

  // A glyph pair [ios, web] draws an icon; plain text (−5, +5) stays text.
  const button = (label: string, text: string | [string, string], onPress: () => void, color: string = t.ink) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [styles.button, shrink(pressed)]}
    >
      {typeof text === 'string' ? (
        <Text style={[t.type.small, styles.buttonText, { color }]}>{text}</Text>
      ) : (
        <SymbolView name={{ ios: text[0], android: text[1], web: text[1] } as never} tintColor={color} size={16} />
      )}
    </Pressable>
  );

  const name = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open focus task ${title}`}
      onPress={() => onOpen(s.taskId)}
      style={styles.title}
    >
      <Text numberOfLines={1} style={[t.type.small, { color: t.ink, fontWeight: '600' }]}>
        {title}
      </Text>
    </Pressable>
  );
  const done = button('Stop and mark done', 'Done', focus.markDone, t.fill);

  return (
    <View pointerEvents="box-none" style={[styles.wrap, docked ? { top: 8 } : { bottom: wide ? 20 : PILL_BOTTOM + lift }]}>
      <View style={[styles.pill, { backgroundColor: t.paper, gap: t.space.xs }, two && styles.pillTwo]}>
        {two ? (
          <View style={styles.firstLine}>
            {name}
            {done}
          </View>
        ) : (
          name
        )}
        <Text style={[t.type.body, styles.clock, { color: paused ? t.mute : t.ink }]}>{clock(remaining(s, time))}</Text>
        {paused ? button('Resume', ['play.fill', 'play_arrow'], focus.resume) : button('Pause', ['pause.fill', 'pause'], focus.pause)}
        {button('5 minutes less', '−5', () => focus.shift(-5))}
        {button('5 minutes more', '+5', () => focus.shift(5))}
        {button('Stop', ['stop.fill', 'stop'], focus.stop)}
        {!two && done}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: 12 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    paddingRight: 8,
    paddingVertical: 6,
    borderRadius: 999,
    maxWidth: 560,
    width: '100%',
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  title: { flex: 1, minWidth: 0 },
  pillTwo: { flexWrap: 'wrap', justifyContent: 'space-between', borderRadius: 24, paddingLeft: 12 },
  firstLine: { width: '100%', flexDirection: 'row', alignItems: 'center', paddingLeft: 4 },
  clock: { fontVariant: ['tabular-nums'], fontWeight: '600', marginHorizontal: 4 },
  button: { minWidth: 36, minHeight: 36, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  buttonText: { fontWeight: '600' },
});
