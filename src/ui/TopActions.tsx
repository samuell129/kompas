// The actions of an open thing that are used often (Edit, Stage view). On the phone they are round buttons beside the
// "⋯" (PhonePageMenu, which shows page actions marked `top`); elsewhere words at the top of the page.
import { Platform, StyleSheet, View } from 'react-native';
import { usePageActions, type PageAction } from './pageActions';
import { TextButton } from './SectionTitle';
import { usePane, useRealWindowSize } from './useWindowSize';

/** Below this the phone's page menu is drawn (PcFrame). */
const WIDE = 861;

/** Call it in the page; put what it returns first in the page. */
export function useTopActions(title: string, actions: PageAction[]) {
  const pane = usePane();
  const { width } = useRealWindowSize();
  usePageActions(title, actions);
  const words = actions.filter((a) => a.top && a.onPress);
  if (!words.length || (Platform.OS === 'web' && width < WIDE)) return null;
  return (
    <View style={[styles.row, !!pane && styles.pane]}>
      {words.map((a) => (
        <TextButton key={a.label} label={a.label} onPress={a.onPress!} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'flex-end', gap: 16 },
  // Level with the ⋯ button.
  pane: { position: 'absolute', top: 14, right: 56, zIndex: 5 },
});
