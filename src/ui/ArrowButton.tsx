// The round ‹ › button used everywhere: the chevron is drawn, so it sits dead centre in its circle
// (a typed "‹" rides on the font's baseline and lands low and off to one side).
import { StyleSheet } from 'react-native';
import { Pressable } from './Pressable';
import { useControlFill } from './glass';
import { hoverStyle } from './controls';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from './useTheme';
import { shrink } from './press';

export function ArrowButton({
  dir,
  label,
  onPress,
  disabled,
  size = 28,
}: {
  dir: 'left' | 'right';
  label: string;
  onPress: () => void;
  disabled?: boolean;
  size?: number;
}) {
  const t = useTheme();
  const fill = useControlFill();
  const icon = Math.round(size * 0.46);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={8} // 28 px + 8 each side = the 44 pt touch target
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.round,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: fill, borderColor: t.edge },
        hovered && !disabled && hoverStyle(t.dark),
        disabled && { opacity: 0.35 },
        shrink(pressed),
      ]}
    >
      <Svg width={icon} height={icon} viewBox="0 0 14 14">
        <Path
          d={dir === 'left' ? 'M8.5 2.5 L4 7 L8.5 11.5' : 'M5.5 2.5 L10 7 L5.5 11.5'}
          stroke={t.ink}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </Svg>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  round: { alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
});
