// The name of the open thing (a project, a goal): a heading until it is being changed (Apple redesign, 24 Dec 2026).
import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { useTheme } from './appearance';
import { TextField } from './controls';
import { useGrowingField } from './useGrowingField';
import { useTyped } from './useTyped';
import { usePane } from './useWindowSize';

export function TitleField({
  name,
  label = 'Name',
  onType,
}: {
  name: string;
  label?: string;
  onType: (value: string, base: string) => void;
}) {
  const t = useTheme();
  const pane = usePane();
  const [value, setValue, guard, base] = useTyped(name);
  const grow = useGrowingField(value);
  const [naming, setNaming] = useState(false);
  return (
    <TextField
      accessibilityLabel={label}
      value={value}
      // A long name wraps; it stays one line of text, as a task's title does.
      multiline
      submitBehavior="blurAndSubmit"
      onChangeText={(raw) => {
        const v = raw.replace(/\s*\r?\n\s*/g, ' ');
        setValue(v);
        if (v.trim()) onType(v.trim(), base); // an emptied name is not saved
      }}
      onFocus={() => {
        guard.onFocus();
        setNaming(true);
      }}
      onBlur={() => {
        guard.onBlur();
        setNaming(false);
        setValue(value.trim() || name);
      }}
      {...grow}
      style={[styles.title, { color: t.onWall }, !naming && styles.plain, pane ? styles.flush : styles.hang]}
    />
  );
}

/** Words that are a text field only while being typed in: no box around them. */
export const PLAIN_FIELD = { backgroundColor: 'transparent', borderColor: 'transparent', paddingHorizontal: 0 } as const;

const styles = StyleSheet.create({
  title: { fontSize: 26, lineHeight: 32, fontWeight: '700', letterSpacing: -0.5, paddingVertical: 3, paddingHorizontal: 8, minHeight: 40 },
  plain: { backgroundColor: 'transparent', borderColor: 'transparent' },
  // Its words start where the page's other lines do; the box, while typing, stands out a little.
  hang: { marginLeft: -9 },
  flush: { paddingHorizontal: 0 },
});
