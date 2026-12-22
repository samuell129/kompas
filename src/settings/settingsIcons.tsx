// Settings category icons (owner-approved draft A, docs/mockups/settings-icons.png, 2026-12-14):
// 2-unit round line glyphs on a 24-unit grid, the sidebar's own style, drawn on a flat colour tile
// with 8 px corners. On the selected row the tile turns white and the glyph takes the tile colour.
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

export type SettingsGlyph =
  | 'general'
  | 'habits'
  | 'journal'
  | 'vitamins'
  | 'fitness'
  | 'bible'
  | 'calendar'
  | 'account'
  | 'shortcuts'
  | 'about'
  | 'tags'
  | 'templates';

function Glyph({ name, color }: { name: SettingsGlyph; color: string }) {
  const line = { stroke: color, strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  switch (name) {
    case 'general':
      return (
        <>
          <Circle cx={12} cy={12} r={8.2} stroke={color} strokeWidth={3.2} strokeDasharray="2.55 2.6" fill="none" />
          <Circle cx={12} cy={12} r={5.6} {...line} />
          <Circle cx={12} cy={12} r={2} {...line} />
        </>
      );
    case 'habits':
      return (
        <>
          <Path d="M19.6 9.6A8 8 0 1 0 20 12" {...line} />
          <Path d="M20.2 5.6v4h-4" {...line} />
          <Path d="M8.6 12.4l2.4 2.4 4.4-4.6" {...line} />
        </>
      );
    case 'journal':
      return (
        <>
          <Rect x={5} y={3} width={14} height={18} rx={2.4} {...line} />
          <Path d="M8.5 3v18" {...line} />
          <Path d="M11.6 9.6a1.9 1.9 0 1 1 2.6 1.8c-.6.3-1 .8-1 1.5" {...line} strokeWidth={2.3} />
          <Circle cx={13.2} cy={16} r={1.2} fill={color} />
        </>
      );
    case 'vitamins':
      return (
        <G transform="rotate(-45 12 12)">
          <Rect x={3.5} y={8} width={17} height={8} rx={4} {...line} />
          <Path d="M12 8v8" {...line} />
        </G>
      );
    case 'fitness':
      return (
        <G transform="rotate(-45 12 12)">
          <Path d="M8 12h8M2.6 10.6v2.8M21.4 10.6v2.8" {...line} />
          <Rect x={4.6} y={8} width={3.4} height={8} rx={1.3} {...line} />
          <Rect x={16} y={8} width={3.4} height={8} rx={1.3} {...line} />
        </G>
      );
    case 'bible':
      return (
        <>
          <Path d="M6 3.5h11.5a1.5 1.5 0 0 1 1.5 1.5v15H7.5A1.5 1.5 0 0 1 6 18.5z" {...line} />
          <Path d="M6 18.5A1.5 1.5 0 0 1 7.5 17H19" {...line} />
          <Path d="M12.5 6.6v6.8M10 9h5" {...line} />
        </>
      );
    case 'calendar':
      return (
        <>
          <Rect x={4} y={5} width={16} height={15} rx={2.6} {...line} />
          <Path d="M4 10h16M8.5 3v4M15.5 3v4" {...line} />
          <Circle cx={12} cy={15} r={1.6} fill={color} />
        </>
      );
    case 'account':
      return (
        <>
          <Path d="M7.2 18.5a4.2 4.2 0 0 1-.5-8.4A5.6 5.6 0 0 1 17.4 9.4a4.6 4.6 0 0 1 .1 9.1z" {...line} />
          <Path d="M9.6 14l1.9 1.9 3.4-3.6" {...line} />
        </>
      );
    case 'shortcuts':
      return <Path d="M9 9H7.5A2 2 0 1 1 9 7.5V16.5A2 2 0 1 1 7.5 15H16.5A2 2 0 1 1 15 16.5V7.5A2 2 0 1 1 16.5 9Z" {...line} />;
    case 'tags':
      return (
        <>
          <Path d="M4 4.5v6.3l8.7 8.7a1.5 1.5 0 0 0 2.1 0l4.7-4.7a1.5 1.5 0 0 0 0-2.1L10.8 4H4.5a.5.5 0 0 0-.5.5z" {...line} />
          <Circle cx={8.2} cy={8.2} r={1.4} fill={color} />
        </>
      );
    case 'templates':
      return (
        <>
          <Rect x={4} y={4} width={16} height={5} rx={1.6} {...line} />
          <Path d="M5 13.5h14M5 18.5h9" {...line} />
        </>
      );
    case 'about':
      return (
        <>
          <Circle cx={12} cy={12} r={8.6} {...line} />
          <Path d="M12 11v5.6" {...line} />
          <Circle cx={12} cy={7.8} r={1.2} fill={color} />
        </>
      );
  }
}

/** A category tile: the glyph in white on `color`, or in `color` on white when the row is selected. */
export function SettingsIcon({
  name,
  color,
  selected,
  size = 30,
}: {
  name: SettingsGlyph;
  color: string;
  selected?: boolean;
  size?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 30 30">
      <Rect width={30} height={30} rx={8} fill={selected ? '#FFFFFF' : color} />
      <G transform="translate(4 4) scale(0.9167)">
        <Glyph name={name} color={selected ? color : '#FFFFFF'} />
      </G>
    </Svg>
  );
}
