// Small line icons for the Tasks page (owner's mockup 2026-12-14): a card's date.
import Svg, { Circle, Path } from 'react-native-svg';

type P = { color: string; size?: number };

export const OverdueIcon = ({ color, size = 18 }: P) => (
  <Svg width={size} height={size} viewBox="0 0 20 20">
    <Circle cx={10} cy={10} r={3} stroke={color} strokeWidth={1.7} fill="none" />
    <Path
      d="M10 2.5 V4.5 M10 15.5 V17.5 M2.5 10 H4.5 M15.5 10 H17.5 M4.7 4.7 L6.1 6.1 M13.9 13.9 L15.3 15.3 M4.7 15.3 L6.1 13.9 M13.9 6.1 L15.3 4.7"
      stroke={color}
      strokeWidth={1.6}
      strokeLinecap="round"
    />
  </Svg>
);
