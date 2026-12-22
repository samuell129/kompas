import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

const focused = () =>
  Platform.OS === 'web' && typeof document !== 'undefined' && document.activeElement !== document.body
    ? (document.activeElement as HTMLElement | null)
    : null;

/**
 * In a dialog that opens in a field (autoFocus): when it closes, the keyboard goes on from the button that
 * opened it. react-native-web's Modal does this too, but remembers the focus too late, when the field has it.
 * Render the dialog only while it is open: a hidden Modal keeps the focus until it has faded out.
 */
export function useReturnFocus() {
  const [opener] = useState(focused); // while the dialog first renders, before its field takes the focus
  useEffect(
    () => () => {
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    },
    [opener],
  );
}
