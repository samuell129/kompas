// The pill filters of the Calendar and Projects pages (owner's mockups, 2026-12-14): the chosen one is
// blue, as every chosen filter (review of 22 Dec); an on/off filter (Tasks, Events) carries a green check circle instead.
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { PressScale } from './controls';
import { useControlFill } from './glass';
import { tapSlop } from './tapSlop';
import { useTheme } from './useTheme';
import { usePop } from './motion';
import { NOT_PRINTED } from './paper';

/** A ticked green circle (on) or an empty ring (off); also the New task button's icon. */
export function CheckCircle({ color, on = true, size = 18 }: { color: string; on?: boolean; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 20 20">
      {on && color !== '#ffffff' ? (
        <>
          <Circle cx={10} cy={10} r={9} fill={color} />
          <Path d="M6 10.2 L8.7 12.8 L14 7.4" stroke="#ffffff" strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : (
        <>
          <Circle cx={10} cy={10} r={8.2} stroke={color} strokeWidth={1.6} fill="none" />
          {on && (
            <Path
              d="M6.4 10.2 L8.8 12.5 L13.6 7.6"
              stroke={color}
              strokeWidth={1.8}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
        </>
      )}
    </Svg>
  );
}

/** The mockup's filter pill: the chosen area is blue; Tasks and Events carry a check circle. */
export function FilterChip({
  label,
  selected,
  toggle,
  onPress,
  accessibilityLabel,
  role = 'button',
}: {
  label: string;
  selected: boolean;
  toggle?: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
  /** 'radio' for one choice of a group (Active / Done / All). */
  role?: 'button' | 'radio';
}) {
  const t = useTheme();
  const fill = useControlFill();
  const chosen = selected && !toggle;
  return (
    <PressScale
      {...NOT_PRINTED}
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={role === 'radio' ? { checked: selected, selected } : { selected }}
      hitSlop={tapSlop(32)}
      onPress={onPress}
      style={[
        styles.chip,
        {
          backgroundColor: chosen ? t.fill : fill,
          borderColor: chosen ? 'transparent' : t.line,
        },
      ]}
    >
      {toggle && <CheckCircle color={selected ? '#34C759' : t.mute} on={selected} />}
      <Text style={[styles.chipText, { color: chosen ? t.onFill : t.ink }]}>{label}</Text>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    minHeight: 32,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipText: { fontSize: 14, fontWeight: '600' },
});

/** A task's tick on a card or in a short list: pops when it is ticked. */
export function TaskTick({ done, color }: { done: boolean; color: string }) {
  const pop = usePop(done);
  return (
    <View style={pop}>
      <CheckCircle color={done ? '#8E8E93' : color} on={done} size={22} />
    </View>
  );
}
