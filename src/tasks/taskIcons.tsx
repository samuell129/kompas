// Small line icons for the Tasks page (owner's mockup 2026-12-14): the count tiles and a card's date.
import Svg, { Circle, Path, Rect } from 'react-native-svg';

type P = { color: string; size?: number };

export const OpenIcon = ({ color, size = 18 }: P) => (
  <Svg width={size} height={size} viewBox="0 0 20 20">
    <Circle cx={10} cy={10} r={7.5} stroke={color} strokeWidth={1.7} fill="none" />
    <Path d="M6.8 10.2 L9 12.4 L13.4 7.9" stroke={color} strokeWidth={1.7} fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

export const WeekIcon = ({ color, size = 18 }: P) => (
  <Svg width={size} height={size} viewBox="0 0 20 20">
    <Rect x={3.5} y={4.5} width={13} height={12} rx={2} stroke={color} strokeWidth={1.7} fill="none" />
    <Path d="M3.5 8.5 H16.5 M7 3 V6 M13 3 V6 M7 11.5 H13 M7 14 H11" stroke={color} strokeWidth={1.5} strokeLinecap="round" />
  </Svg>
);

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

export const DoneIcon = ({ color, size = 18 }: P) => (
  <Svg width={size} height={size} viewBox="0 0 20 20">
    <Circle cx={10} cy={10} r={7.5} stroke={color} strokeWidth={1.6} fill="none" />
    <Circle cx={10} cy={10} r={4.2} stroke={color} strokeWidth={1.6} fill="none" />
    <Circle cx={10} cy={10} r={1.4} fill={color} />
  </Svg>
);

export const StreakIcon = ({ color, size = 18 }: P) => (
  <Svg width={size} height={size} viewBox="0 0 20 20">
    <Path d="M3.5 16.5 H16.5 M6 14 V10 M10 14 V6 M14 14 V8.5" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
  </Svg>
);

export const ProjectIcon = ({ color, size = 18 }: P) => (
  <Svg width={size} height={size} viewBox="0 0 20 20">
    <Path
      d="M3 6.5 H8 L9.5 8 H17 V15.5 A1.5 1.5 0 0 1 15.5 17 H4.5 A1.5 1.5 0 0 1 3 15.5 Z"
      stroke={color}
      strokeWidth={1.6}
      fill="none"
      strokeLinejoin="round"
    />
  </Svg>
);
