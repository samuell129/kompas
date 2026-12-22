// A list drawn 50 rows at a time: a thousand tasks at once make a page slow to open and to tick on.
import { useState, type ReactNode } from 'react';
import { Text } from 'react-native';
import { Pressable } from './Pressable';
import { useTheme } from './useTheme';
import { shrink } from './press';

export const STEP = 50;

/** `row` gives each its key; `what` names the list for VoiceOver ("Overdue"). */
export function LongList<T>({ items, row, what }: { items: readonly T[]; row: (item: T, i: number) => ReactNode; what: string }) {
  const t = useTheme();
  const [limit, setLimit] = useState(STEP);
  const left = items.length - limit;
  return (
    <>
      {items.slice(0, limit).map(row)}
      {left > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Show more of ${what}`}
          hitSlop={4}
          onPress={() => setLimit(limit + STEP)}
          style={({ pressed }) => [{ minHeight: 44, justifyContent: 'center', alignItems: 'center' }, shrink(pressed)]}
        >
          <Text style={[t.type.body, { color: t.link, fontWeight: '600' }]}>{`Show ${Math.min(STEP, left)} more (${left} left)`}</Text>
        </Pressable>
      )}
    </>
  );
}
