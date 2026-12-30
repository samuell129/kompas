// Draws the app's messages (notice.ts) over every page: Undo at the bottom, a failed save above it.
import { StyleSheet, Text, View } from 'react-native';
import { useAbovePill } from '../focus/FocusPill';
import { useFocus } from '../focus/FocusProvider';
import { clearUndo, dismissFailed, retryFailed, useNotices } from './notice';
import { Pressable } from './Pressable';
import { TOAST_BOTTOM, toastStyles, UndoToast, useToastWidth } from './UndoToast';
import { useTheme } from './useTheme';
import { useRise } from './motion';
import { usePhoneLift } from './phoneRoom';

/** Above where any Undo toast sits, so both can be read and pressed. */
const ABOVE_UNDO = 58;

export function NoticeHost() {
  const t = useTheme();
  const width = useToastWidth();
  const above = useAbovePill();
  const lift = usePhoneLift();
  const move = useRise();
  const { failure, undo, done } = useNotices();
  const pill = !!useFocus()?.state;
  const foot = (pill ? above : TOAST_BOTTOM) + lift;
  return (
    <>
      {done && (
        // Over the ones that wait for a press.
        <View
          key={done.id}
          testID="done-toast"
          pointerEvents="none"
          style={[toastStyles.wrap, { bottom: foot + (failure ? 2 * ABOVE_UNDO : undo ? ABOVE_UNDO : 0) }]}
        >
          <View accessibilityRole="alert" style={[toastStyles.toast, width, move, { backgroundColor: t.toast }]}>
            <Text style={[toastStyles.text, { color: t.onToast }]} numberOfLines={1}>
              {done.message}
            </Text>
          </View>
        </View>
      )}
      {failure && (
        <View testID="failed-toast" pointerEvents="box-none" style={[toastStyles.wrap, { bottom: foot + ABOVE_UNDO }]}>
          <View accessibilityRole="alert" style={[toastStyles.toast, width, move, { backgroundColor: t.toast }]}>
            <Text style={[toastStyles.text, { color: t.onToast }]} numberOfLines={2}>
              {failure.message}
            </Text>
            {failure.canRetry && (
              <Pressable accessibilityRole="button" accessibilityLabel="Try again" onPress={retryFailed} hitSlop={8}>
                <Text style={[toastStyles.text, styles.strong, { color: t.toastLink }]}>Try again</Text>
              </Pressable>
            )}
            <Pressable accessibilityRole="button" accessibilityLabel="Dismiss" onPress={dismissFailed} hitSlop={8}>
              <Text style={[toastStyles.text, { color: t.onToast }]}>✕</Text>
            </Pressable>
          </View>
        </View>
      )}
      {undo && (
        <UndoToast
          key={undo.id}
          shared
          message={undo.message}
          ms={undo.ms}
          onUndo={() => {
            clearUndo(undo.id);
            undo.undo();
          }}
          onDone={() => clearUndo(undo.id)}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({ strong: { fontWeight: '700', flexShrink: 0 } });
