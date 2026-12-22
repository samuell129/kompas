// A date with an optional time, written as "YYYY-MM-DD" or "YYYY-MM-DD HH:mm" (local time, the
// way tasks store `due` and `planned`). Typed boxes save when they lose focus; a date that does
// not exist or a time that is not a time is shown but not saved. On the web a calendar button
// opens the browser's own date picker.
import { createElement, useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { isRealDate } from '../days/dates';
import { TextField } from './controls';
import { usePageHide } from './usePageHide';
import { useTheme } from './useTheme';
import { SymbolView } from 'expo-symbols';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

function split(value?: string): [string, string] {
  if (!value) return ['', ''];
  return [value.slice(0, 10), value.length > 10 ? value.slice(11, 16) : ''];
}

function WebDatePicker({
  value,
  label,
  onPick,
  onFocused,
}: {
  value: string;
  label: string;
  onPick: (date: string) => void;
  onFocused: (on: boolean) => void;
}) {
  const [el, setEl] = useState<HTMLInputElement | null>(null);
  useEffect(() => {
    if (!el) return;
    const onChange = () => onPick(el.value);
    el.addEventListener('change', onChange);
    return () => el.removeEventListener('change', onChange);
  }, [el, onPick]);
  return createElement('input', {
    ref: setEl,
    type: 'date',
    'aria-label': label,
    onFocus: () => onFocused(true),
    onBlur: () => onFocused(false),
    defaultValue: value,
    style: {
      position: 'absolute',
      inset: 0,
      width: '100%',
      height: '100%',
      opacity: 0,
      fontSize: 16,
      cursor: 'pointer',
      border: 0,
      padding: 0,
    },
  });
}

export function DateTimeField({
  label,
  value,
  onChange,
}: {
  label: string;
  value?: string;
  onChange: (value: string | undefined) => void;
}) {
  const t = useTheme();
  const [date, setDate] = useState(split(value)[0]);
  const [time, setTime] = useState(split(value)[1]);
  const [error, setError] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  // Follow a value saved elsewhere (another device) — React's pattern for derived state.
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    setDate(split(value)[0]);
    setTime(split(value)[1]);
    setError(null);
  }

  const commit = (d: string, tm: string) => {
    const dd = d.trim();
    const tt = tm.trim();
    if (!dd) {
      // No date, nothing to save. Emptying the date of a saved value clears the value (its time goes
      // with it); a time typed without a date stays in its box and waits for one, saying so.
      if (value !== undefined) {
        setError(null);
        setTime('');
        onChange(undefined);
      } else setError(tt ? 'Add a date for this time.' : null);
      return;
    }
    if (!isRealDate(dd)) return setError('Not a date');
    if (tt && !TIME.test(tt)) return setError('Not a time');
    setError(null);
    const next = tt ? `${dd} ${tt}` : dd;
    if (next !== value) onChange(next);
  };
  // The page hidden while typing (the app switched away) saves what is valid; a blur does not come on every phone.
  usePageHide(() => commit(date, time));

  return (
    <View style={{ gap: 4 }}>
      <View style={styles.row}>
        <TextField
          accessibilityLabel={`${label} date`}
          placeholder="YYYY-MM-DD"
          value={date}
          onChangeText={setDate}
          onBlur={() => commit(date, time)}
          onSubmitEditing={() => commit(date, time)}
          containerStyle={{ flex: 1 }}
        />
        <TextField
          accessibilityLabel={`${label} time`}
          placeholder="HH:mm"
          value={time}
          onChangeText={setTime}
          onBlur={() => commit(date, time)}
          onSubmitEditing={() => commit(date, time)}
          containerStyle={{ width: 90 }}
        />
        {Platform.OS === 'web' && (
          // The invisible date input on top is the control; it can't show its own focus, so the circle does.
          <View style={[styles.cal, { borderColor: picking ? t.fill : t.line }, picking && { borderWidth: 2 }]}>
            <SymbolView name={{ ios: 'calendar', android: 'calendar_month', web: 'calendar_month' } as never} tintColor={t.ink} size={18} />
            <WebDatePicker
              key={date}
              value={isRealDate(date) ? date : ''}
              label={`Pick ${label} date`}
              onFocused={setPicking}
              onPick={(d) => {
                setDate(d);
                commit(d, time);
              }}
            />
          </View>
        )}
      </View>
      {error && <Text style={[t.type.small, { color: t.danger }]}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cal: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
