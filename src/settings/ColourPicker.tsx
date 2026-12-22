// A habit's colour: the seven spec colours as recommended swatches, then a custom swatch.
// Web (the iPhone Home Screen app and the PC): the custom swatch is the system colour picker
// itself, an invisible <input type="color"> laid over it, so a tap opens it on iOS too.
// Native: the custom swatch opens a colour-code box (#RRGGBB).
import { createElement, useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { useTheme } from '../ui/useTheme';
import { EditText } from './ListEditor';

/** The seven habit colours of the spec, offered as recommended. */
export const HABIT_COLOURS = [
  { hex: '#FF3B30', name: 'red' },
  { hex: '#FF9500', name: 'orange' },
  { hex: '#FFCC00', name: 'yellow' },
  { hex: '#34C759', name: 'green' },
  { hex: '#007AFF', name: 'blue' },
  { hex: '#AF52DE', name: 'purple' },
  { hex: '#FF2D55', name: 'pink' },
];

/** "#1a7f6b", "1a7f6b" or "#abc" → "#1A7F6B" / "#AABBCC"; anything else → null. */
export function normaliseHex(input: string): string | null {
  const s = input.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(s)) return `#${[...s].map((c) => c + c).join('')}`.toUpperCase();
  if (/^[0-9a-f]{6}$/i.test(s)) return `#${s}`.toUpperCase();
  return null;
}

/** The web colour input. Saves on the input's "change" (when the picker is closed or a colour is
 *  chosen), not on every "input" while dragging, so the settings file is written once. */
function WebColourInput({ value, label, onPick }: { value: string; label: string; onPick: (hex: string) => void }) {
  const [el, setEl] = useState<HTMLInputElement | null>(null);
  const pick = useRef(onPick);
  useEffect(() => {
    pick.current = onPick;
  });
  useEffect(() => {
    if (!el) return;
    const onChange = () => pick.current(el.value);
    el.addEventListener('change', onChange);
    return () => el.removeEventListener('change', onChange);
  }, [el]);
  return createElement('input', {
    ref: setEl,
    type: 'color',
    'aria-label': label,
    defaultValue: value.toLowerCase(),
    style: { position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer', border: 0, padding: 0 },
  });
}

export function ColourPicker({ value, name, onChange }: { value: string; name: string; onChange: (hex: string) => void }) {
  const t = useTheme();
  const [codeOpen, setCodeOpen] = useState(false);
  const current = value.toUpperCase();
  const custom = !HABIT_COLOURS.some((c) => c.hex === current);
  const save = (input: string) => {
    const hex = normaliseHex(input);
    if (hex && hex !== current) onChange(hex);
  };
  const ring = { borderColor: t.ink, borderWidth: 2.5 };

  return (
    <View style={{ gap: t.space.xs }}>
      <View style={[styles.row, { flexWrap: 'wrap' }]}>
        <Text style={[t.type.small, { color: t.mute, marginRight: 2 }]}>Recommended</Text>
        {HABIT_COLOURS.map((c) => (
          <Pressable
            key={c.hex}
            accessibilityRole="radio"
            accessibilityLabel={`${name} ${c.name}`}
            accessibilityState={{ selected: current === c.hex }}
            onPress={() => onChange(c.hex)}
            hitSlop={3}
            style={[styles.swatch, { backgroundColor: c.hex }, current === c.hex && ring]}
          />
        ))}
        <View style={[styles.divider, { backgroundColor: t.line }]} />
        <Pressable
          accessibilityRole="radio"
          accessibilityLabel={`${name} custom colour`}
          accessibilityState={{ selected: custom }}
          onPress={Platform.OS === 'web' ? undefined : () => setCodeOpen(!codeOpen)}
          hitSlop={3}
          style={[
            styles.swatch,
            styles.custom,
            custom ? { backgroundColor: current } : { backgroundColor: t.glass2, borderColor: t.line, borderWidth: 1 },
            custom && ring,
          ]}
        >
          {!custom && <Text style={[styles.plus, { color: t.ink }]}>+</Text>}
          {Platform.OS === 'web' && <WebColourInput key={current} value={value} label={`Pick a colour for ${name}`} onPick={save} />}
        </Pressable>
      </View>
      {codeOpen && Platform.OS !== 'web' && (
        <EditText value={current} label={`Colour code of ${name}`} placeholder="#RRGGBB" style={{ width: 140 }} onSave={save} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 26, height: 26, borderRadius: 13, borderWidth: 0, borderColor: 'transparent' },
  custom: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  plus: { fontSize: 17, lineHeight: 19, fontWeight: '600' },
  divider: { width: StyleSheet.hairlineWidth, height: 20, marginHorizontal: 2 },
});
