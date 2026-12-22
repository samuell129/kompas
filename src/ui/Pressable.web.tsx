// react-native-web ignores hitSlop, so a 22 px tick circle was really 22 px to a finger. Here the extra
// room is a real, invisible box around the control: hitSlop px on every side, and at least 44 × 44 on a
// touch screen. The box lies under everything beside it, so it never takes a neighbour's tap.
import type { ComponentRef, Ref } from 'react';
import { Pressable as Base, View, type Insets, type PressableProps, type ViewStyle } from 'react-native';
import { TOUCH } from './touch';

const sides = (h: number | Insets): Required<Insets> =>
  typeof h === 'number'
    ? { top: h, right: h, bottom: h, left: h }
    : { top: h.top ?? 0, right: h.right ?? 0, bottom: h.bottom ?? 0, left: h.left ?? 0 };

function boxStyle(h: number | Insets): ViewStyle {
  const s = sides(h);
  return {
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: `calc(100% + ${s.left + s.right}px)`,
    height: `calc(100% + ${s.top + s.bottom}px)`,
    ...(TOUCH && { minWidth: 44, minHeight: 44 }),
    transform: `translate(calc(-50% + ${(s.right - s.left) / 2}px), calc(-50% + ${(s.bottom - s.top) / 2}px))`,
    zIndex: -1, // under its neighbours
  } as unknown as ViewStyle;
}

type State = NonNullable<PressableProps['accessibilityState']>;

// react-native-web drops accessibilityState too, so a screen reader never heard what is ticked, chosen or
// open. The attribute depends on the role: "chosen" is checked for a radio, selected for a tab, pressed
// for a button; a menu line with a tick is a menuitemcheckbox.
function ariaState(role: PressableProps['accessibilityRole'], s: State): Partial<PressableProps> {
  const out: Record<string, unknown> = {};
  const checked = s.checked ?? (role === 'radio' ? s.selected : undefined);
  if (checked !== undefined) {
    out['aria-checked'] = checked;
    if (role === 'menuitem') out.role = 'menuitemcheckbox';
  } else if (!role) {
    if (s.selected) out['aria-current'] = true; // a calendar day: it holds a button, so it can't be one
  } else if (role === 'link') {
    if (s.selected) out['aria-current'] = 'page'; // the open page in the sidebar
  } else if (s.selected !== undefined) out[role === 'tab' ? 'aria-selected' : 'aria-pressed'] = s.selected;
  if (s.expanded !== undefined) out['aria-expanded'] = s.expanded;
  return out;
}

// Without its own layer, so the box can lie under what is beside the control and not only inside it.
const NO_LAYER = { zIndex: 'auto' } as unknown as ViewStyle;

export function Pressable({
  hitSlop,
  style,
  children,
  accessibilityState,
  ...props
}: PressableProps & { ref?: Ref<ComponentRef<typeof Base>> }) {
  const rest = accessibilityState
    ? { ...ariaState(props.accessibilityRole, accessibilityState), disabled: accessibilityState.disabled, ...props }
    : props;
  if (!hitSlop) {
    return (
      <Base {...rest} style={style}>
        {children}
      </Base>
    );
  }
  const box = <View aria-hidden style={boxStyle(hitSlop)} />;
  return (
    <Base {...rest} style={typeof style === 'function' ? (state) => [NO_LAYER, style(state)] : [NO_LAYER, style]}>
      {typeof children === 'function' ? (
        (state) => (
          <>
            {box}
            {children(state)}
          </>
        )
      ) : (
        <>
          {box}
          {children}
        </>
      )}
    </Base>
  );
}
