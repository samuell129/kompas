// Copying always says that it happened: a button turns into "Copied", a menu item (its menu closes) leaves a message.
import * as Clipboard from 'expo-clipboard';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { Button } from './controls';
import { tellDone, tellFailed } from './notice';
import { useTheme } from './useTheme';

const COPIED_MS = 2000;

/** True once it is on the clipboard; a failure says so by itself. */
async function copy(text: string): Promise<boolean> {
  try {
    if (await Clipboard.setStringAsync(text)) return true;
    throw new Error('The clipboard refused it');
  } catch (e) {
    tellFailed('Not copied', e);
    return false;
  }
}

export const copyAndTell = async (text: string, message: string) => {
  if (await copy(text)) tellDone(message, COPIED_MS);
};

export function CopyButton({ label, text, accessibilityLabel }: { label: string; text: string; accessibilityLabel?: string }) {
  const t = useTheme();
  // Counted, so a second press starts the two seconds again.
  const [copied, setCopied] = useState(0);
  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(0), COPIED_MS);
    return () => clearTimeout(id);
  }, [copied]);
  return (
    <Button
      label={copied ? 'Copied' : label}
      accessibilityLabel={copied ? 'Copied' : accessibilityLabel}
      icon={
        copied ? <SymbolView name={{ ios: 'checkmark', android: 'check', web: 'check' } as never} tintColor={t.ink} size={18} /> : undefined
      }
      variant="secondary"
      onPress={() => void copy(text).then((ok) => ok && setCopied((n) => n + 1))}
    />
  );
}
