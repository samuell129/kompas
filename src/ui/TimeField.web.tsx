// A field for a time. On a touch screen it is the system's own wheel; with a mouse a list of quarters opens under it,
// and typing works as before (930 is 09:30). The list is drawn over the page, so no card or dialog cuts it off, and the
// field keeps the focus all the time.
import { useEffect, useRef, useState, type ComponentRef, type CSSProperties } from 'react';
import { View } from 'react-native';
import { BodyPortal } from './BodyPortal';
import { TextField } from './controls';
import { readTime } from './time';
import type { TimeFieldProps } from './TimeField';
import { TOUCH } from './touch';
import { useOverPage } from './useOverPage';
import { useTheme } from './useTheme';

const QUARTERS = Array.from({ length: 96 }, (_, i) => `${String(i >> 2).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`);
const WIDTH = 116;
const HEIGHT = 220;
const ROW = 34;

export function TimeField(props: TimeFieldProps) {
  return TOUCH ? <Wheel {...props} /> : <Typed {...props} />;
}

function Wheel({ label, value, onChange, onCommit, onFocus, editable = true }: TimeFieldProps) {
  const t = useTheme();
  const [focused, setFocused] = useState(false);
  const edge = focused ? t.fill : t.fieldLine;
  return (
    <div style={{ position: 'relative' }}>
      <input
        type="time"
        aria-label={label}
        value={value}
        disabled={!editable}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => {
          setFocused(true);
          onFocus?.();
        }}
        onBlur={(e) => {
          setFocused(false);
          onCommit?.(e.target.value);
        }}
        style={{
          WebkitAppearance: 'none',
          appearance: 'none',
          display: 'block',
          boxSizing: 'border-box',
          width: '100%',
          minWidth: 0,
          height: 44,
          margin: 0,
          padding: '0 8px',
          font: '16px -apple-system, "Segoe UI", sans-serif',
          textAlign: 'left',
          color: value ? t.ink : 'transparent', // empty, each system draws something else: "Time" stands there instead
          opacity: 1,
          background: t.field,
          border: `1px solid ${edge}`,
          borderRadius: t.radii.field,
          boxShadow: focused ? `inset 0 0 0 1px ${t.fill}` : 'none',
          outline: 'none',
          colorScheme: t.dark ? 'dark' : 'light',
        }}
      />
      {!value && (
        <span
          aria-hidden
          style={{
            position: 'absolute',
            left: 12,
            top: 0,
            lineHeight: '44px',
            color: t.mute,
            pointerEvents: 'none',
            font: '16px/44px -apple-system, "Segoe UI", sans-serif',
          }}
        >
          Time
        </span>
      )}
    </div>
  );
}

function Typed({ label, value, onChange, onCommit, onFocus, editable = true }: TimeFieldProps) {
  const t = useTheme();
  const box = useRef<ComponentRef<typeof View>>(null);
  const list = useRef<HTMLDivElement>(null);
  const over = useOverPage(box, list, { width: WIDTH, height: HEIGHT, align: 'left' });
  const { open } = over;
  const now = readTime(value);
  const field = () => box.current as unknown as HTMLElement;
  const show = () => {
    if (editable && !open) over.show();
  };

  // The list opens at the present time (or the hour it is now) and follows what is typed.
  useEffect(() => {
    if (!open) return;
    const at = now ? Math.floor((Number(now.slice(0, 2)) * 60 + Number(now.slice(3))) / 15) : new Date().getHours() * 4;
    // Not scrollIntoView: that moves the page too.
    if (list.current) list.current.scrollTop = at * ROW - (HEIGHT - ROW) / 2;
  }, [open, now]);
  useEffect(() => {
    const el = field();
    el.addEventListener('click', show);
    return () => el.removeEventListener('click', show);
  });

  const leave = () => {
    over.close();
    const time = now ?? value;
    if (time !== value) onChange(time);
    onCommit?.(time);
  };
  const step = (by: 1 | -1) => {
    const minutes = now ? Number(now.slice(0, 2)) * 60 + Number(now.slice(3)) : new Date().getHours() * 60;
    const next = by > 0 ? Math.floor(minutes / 15) + 1 : Math.ceil(minutes / 15) - 1;
    onChange(QUARTERS[now ? (next + 96) % 96 : minutes / 15]);
  };
  const item = (on: boolean): CSSProperties => ({
    padding: '0 12px',
    lineHeight: `${ROW}px`,
    borderRadius: 8,
    cursor: 'pointer',
    fontVariantNumeric: 'tabular-nums',
    background: on ? t.fill : undefined,
    color: on ? t.onFill : t.ink,
  });

  return (
    <View ref={box}>
      <TextField
        accessibilityLabel={label}
        role="combobox"
        aria-expanded={open}
        placeholder="HH:mm"
        value={value}
        editable={editable}
        onChangeText={onChange}
        onFocus={onFocus}
        onBlur={leave}
        onSubmitEditing={leave}
        onKeyPress={(e) => {
          const k = e.nativeEvent.key;
          if (!editable || (k !== 'ArrowDown' && k !== 'ArrowUp')) return;
          e.preventDefault();
          if (open) step(k === 'ArrowDown' ? 1 : -1);
          else show();
        }}
      />
      {over.style && (
        <BodyPortal>
          <div
            ref={list}
            role="listbox"
            aria-label={label}
            onMouseDown={(e) => e.preventDefault()}
            style={{
              ...(over.style as CSSProperties),
              width: WIDTH,
              maxHeight: HEIGHT,
              overflowY: 'auto',
              boxSizing: 'border-box',
              padding: 4,
              borderRadius: 12,
              border: `1px solid ${t.line}`,
              background: t.menu,
              boxShadow: '0 6px 24px rgba(0,0,0,0.25)',
              font: '14px -apple-system, "Segoe UI", sans-serif',
              colorScheme: t.dark ? 'dark' : 'light',
            }}
          >
            {QUARTERS.map((q) => (
              <div
                key={q}
                role="option"
                aria-selected={q === now}
                style={item(q === now)}
                onMouseEnter={(e) => q !== now && (e.currentTarget.style.background = t.glass2)}
                onMouseLeave={(e) => q !== now && (e.currentTarget.style.background = '')}
                onClick={() => {
                  onChange(q);
                  onCommit?.(q);
                  over.close();
                }}
              >
                {q}
              </div>
            ))}
          </div>
        </BodyPortal>
      )}
    </View>
  );
}
