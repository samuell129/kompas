// The PC app's top bar (draft C, docs/mockups/window-bar.png, owner's pick 17 Dec 2026): a strip in
// Kompas's own colours (the wallpaper shows through) that moves the window like a title bar. The PC app
// (desktop/main.js) hides Windows' own bar and draws just its minimize, maximize and close buttons on the
// right, in the colour given here. Only in a PC app new enough to draw them (the bridge has `window`).
// Its tools are layout A of docs/mockups/window-bar-tools.png: sidebar, back, forward, reload; the
// capture box; the focus timer and the workout while they run; sync status.
import { router, usePathname, type Href } from 'expo-router';
import { useEffect, useRef, useState, useSyncExternalStore, type ComponentRef, type ReactNode } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Pressable } from './Pressable';
import Svg, { Path, Rect, Circle } from 'react-native-svg';
import { desktopBridge } from '../auth/desktopAuth';
import { sessionClock } from '../fitness/SessionScreen';
import { useSession } from '../fitness/SessionProvider';
import { clock, remaining } from '../focus/focus';
import { useFocus, useFocusNow } from '../focus/FocusProvider';
import { useSyncStatus, type SyncStatusState } from '../sync/syncStatus';
import { CAPTURE_PLACEHOLDER, useCapture } from './useCapture';
import { onShortcut } from './shortcuts';
import { toggleSidebar } from './useGlobalShortcuts';
import { useTheme } from './useTheme';

export const DESKTOP_BAR_HEIGHT = 32;
const CAPTION_BUTTONS = 138; // Windows' minimize, maximize and close: 3 × 46 px

export function hasDesktopBar(): boolean {
  return !!desktopBridge()?.window;
}

/** Sets the Windows app region on a DOM element: 'drag' moves the window, 'no-drag' lets clicks through. */
function useAppRegion(region: 'drag' | 'no-drag') {
  const ref = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    (ref.current as unknown as HTMLElement | null)?.style?.setProperty('-webkit-app-region', region);
  });
  return ref;
}

export function DesktopBar({ ink, children }: { ink: string; children?: ReactNode }) {
  const bar = hasDesktopBar();
  const ref = useAppRegion('drag'); // dragging the strip moves the window; double-click maximizes
  useEffect(() => {
    if (bar) desktopBridge()?.window?.setTitleBar(ink);
  }, [bar, ink]);
  if (!bar) return null;
  return (
    <View
      ref={ref}
      testID="desktop-bar"
      style={{
        height: DESKTOP_BAR_HEIGHT,
        flexShrink: 0,
        flexDirection: 'row',
        alignItems: 'center',
        paddingLeft: 8,
        paddingRight: CAPTION_BUTTONS + 6,
        gap: 2,
      }}
    >
      {children}
    </View>
  );
}

// ----- the focus pill, opened from the bar's focus chip (it floats under the bar then) -----
let focusOpen = false;
const focusListeners = new Set<() => void>();
const setFocusOpen = (v: boolean) => {
  focusOpen = v;
  focusListeners.forEach((fn) => fn());
};
export function useFocusPillOpen(): boolean {
  return useSyncExternalStore(
    (fn) => {
      focusListeners.add(fn);
      return () => focusListeners.delete(fn);
    },
    () => focusOpen,
    () => false,
  );
}

/** The bar's sync status: its words and whether it is fine, needs nothing, or needs you. */
export function syncLabel(s: Pick<SyncStatusState, 'status' | 'conflicts'> & Partial<SyncStatusState>): {
  text: string;
  tone: 'good' | 'quiet' | 'bad';
} {
  if (s.conflicts > 0) return { text: `${s.conflicts} ${s.conflicts === 1 ? 'conflict' : 'conflicts'}`, tone: 'bad' };
  switch (s.status) {
    case 'ok':
      return { text: 'Synced', tone: 'good' };
    case 'syncing':
      return { text: 'Syncing…', tone: 'quiet' };
    case 'offline':
      return { text: 'Offline', tone: 'quiet' };
    case 'signed-out':
      return { text: 'Signed out', tone: 'bad' };
    case 'error':
      return { text: 'Sync error', tone: 'bad' };
    default:
      return { text: 'Not synced yet', tone: 'quiet' };
  }
}

// ----- back and forward: the window's own history (Chromium's Navigation API) -----
type Nav = EventTarget & { canGoBack: boolean; canGoForward: boolean };
const nav = (): Nav | undefined => (typeof window !== 'undefined' ? (window as unknown as { navigation?: Nav }).navigation : undefined);
function useHistoryState() {
  const pathname = usePathname();
  const [, bump] = useState(0);
  useEffect(() => {
    const n = nav();
    if (!n) return;
    const on = () => bump((x) => x + 1);
    n.addEventListener('currententrychange', on);
    return () => n.removeEventListener('currententrychange', on);
  }, []);
  void pathname; // a new page: read canGoBack again
  const n = nav();
  return { back: n ? n.canGoBack : true, forward: n ? n.canGoForward : true };
}

function Glyph({ d, color, children }: { d?: string; color: string; children?: ReactNode }) {
  return (
    <Svg
      width={16}
      height={16}
      viewBox="0 0 16 16"
      fill="none"
      stroke={color}
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {d ? <Path d={d} /> : children}
    </Svg>
  );
}

function ToolButton({
  label,
  onPress,
  disabled,
  children,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  const t = useTheme();
  const ref = useAppRegion('no-drag');
  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => ({
        width: 28,
        height: 28,
        borderRadius: 6,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? t.line : hovered && !disabled ? (t.dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)') : 'transparent',
      })}
    >
      {children}
    </Pressable>
  );
}

function CaptureField() {
  const t = useTheme();
  const { text, setText, submit, error } = useCapture();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const ref = useAppRegion('no-drag');
  const [saved, setSaved] = useState(false);
  // / puts the cursor here (in the Inbox, the Inbox's own capture box takes it).
  useEffect(() => onShortcut('capture', () => input.current?.focus()), []);
  useEffect(() => {
    if (!saved) return;
    const id = setTimeout(() => setSaved(false), 2000);
    return () => clearTimeout(id);
  }, [saved]);
  const save = async () => {
    if (!text.trim()) return;
    await submit();
    setSaved(true);
  };
  return (
    <View ref={ref} style={{ flexShrink: 1, width: 420, minWidth: 160 }}>
      <TextInput
        ref={input}
        accessibilityLabel="Capture to Inbox"
        value={text}
        onChangeText={setText}
        onSubmitEditing={() => void save()}
        onKeyPress={(e) => {
          if ((e.nativeEvent as { key: string }).key === 'Escape') input.current?.blur();
        }}
        placeholder={error ? error : saved ? 'Saved to Inbox' : `${CAPTURE_PLACEHOLDER}   /`}
        placeholderTextColor={error ? t.danger : t.mute}
        style={
          {
            height: 24,
            borderRadius: 7,
            paddingHorizontal: 10,
            fontSize: 12.5,
            color: t.ink,
            backgroundColor: t.dark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.75)',
            borderWidth: 1,
            borderColor: t.line,
            outlineStyle: 'none',
          } as object
        }
      />
    </View>
  );
}

function Chip({
  label,
  onPress,
  color,
  background,
  children,
}: {
  label: string;
  onPress: () => void;
  color: string;
  background: string;
  children: ReactNode;
}) {
  const ref = useAppRegion('no-drag');
  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        height: 24,
        borderRadius: 12,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingLeft: 8,
        paddingRight: 10,
        backgroundColor: background,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      {children}
      <Text style={{ color, fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] }} numberOfLines={1}>
        {label.replace(/^(Focus timer|Workout) /, '')}
      </Text>
    </Pressable>
  );
}

function FocusChip() {
  const focus = useFocus();
  const time = useFocusNow();
  const open = useFocusPillOpen();
  const s = focus?.state;
  useEffect(() => {
    if (!s && focusOpen) setFocusOpen(false);
  }, [s]);
  if (!s) return null;
  const color = s.endsAt === null ? '#8e8e93' : '#c93400';
  return (
    <Chip
      label={`Focus timer ${clock(remaining(s, time))}`}
      onPress={() => setFocusOpen(!open)}
      color={color}
      background="rgba(255,149,0,0.14)"
    >
      <Svg width={13} height={13} viewBox="0 0 16 16" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round">
        <Circle cx={8} cy={9} r={5} />
        <Path d="M8 9V6.5M6.5 2h3" />
      </Svg>
    </Chip>
  );
}

function WorkoutChip() {
  const api = useSession();
  const pathname = usePathname();
  const s = api?.session;
  if (!s || pathname === '/workout') return null;
  const { text } = sessionClock(s, api!.now);
  return (
    <Chip
      label={`Workout ${s.name} ${text}`}
      onPress={() => router.push('/workout' as Href)}
      color={s.paused !== null ? '#8e8e93' : '#d70015'}
      background="rgba(255,45,85,0.12)"
    >
      {null}
    </Chip>
  );
}

function SyncStatus() {
  const t = useTheme();
  const s = useSyncStatus();
  const ref = useAppRegion('no-drag');
  const { text, tone } = syncLabel(s);
  const dot = tone === 'good' ? '#34c759' : tone === 'bad' ? t.danger : t.mute;
  const needsSettings = s.status === 'signed-out' || s.conflicts > 0;
  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={needsSettings ? `${text}: open Settings` : `${text}: sync now`}
      onPress={() => (needsSettings ? router.push('/settings' as Href) : void s.syncNow())}
      style={({ hovered }: { hovered?: boolean; pressed: boolean }) => ({
        height: 28,
        borderRadius: 6,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 8,
        backgroundColor: hovered ? (t.dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)') : 'transparent',
      })}
    >
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dot }} />
      <Text style={{ color: tone === 'bad' ? t.danger : t.mute, fontSize: 12 }}>{text}</Text>
    </Pressable>
  );
}

/** Layout A: sidebar, back, forward, reload | capture box | focus timer, workout, sync status. */
export function DesktopBarTools() {
  const t = useTheme();
  const can = useHistoryState();
  const ink = t.ink;
  const off = t.dark ? 'rgba(255,255,255,0.28)' : 'rgba(0,0,0,0.25)';
  return (
    <>
      <ToolButton label="Show or hide the sidebar" onPress={toggleSidebar}>
        <Glyph color={ink}>
          <Rect x={2} y={3} width={12} height={10} rx={2} />
          <Path d="M6.5 3v10" />
        </Glyph>
      </ToolButton>
      <View style={{ width: 1, height: 16, backgroundColor: t.line, marginHorizontal: 6 }} />
      <ToolButton label="Back" disabled={!can.back} onPress={() => window.history.back()}>
        <Glyph d="M10 3L5 8l5 5" color={can.back ? ink : off} />
      </ToolButton>
      <ToolButton label="Forward" disabled={!can.forward} onPress={() => window.history.forward()}>
        <Glyph d="M6 3l5 5-5 5" color={can.forward ? ink : off} />
      </ToolButton>
      <ToolButton label="Reload" onPress={() => window.location.reload()}>
        <Glyph color={ink}>
          <Path d="M13 8a5 5 0 1 1-1.5-3.6" />
          <Path d="M13 2.5v3h-3" />
        </Glyph>
      </ToolButton>
      <View style={{ flex: 1 }} />
      <CaptureField />
      <View style={{ flex: 1 }} />
      <FocusChip />
      <WorkoutChip />
      <SyncStatus />
    </>
  );
}
