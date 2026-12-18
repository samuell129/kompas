// Web: one window-wide key handler for the shortcuts in ./shortcuts, plus the browser tab's title.
// Mounted once in the root layout, inside NewTaskProvider.
import { router, usePathname, type Href } from 'expo-router';
import { useEffect, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { useNewTask } from '../tasks/NewTask';
import { emitShortcut, ownsCtrlK, pageTitle, runUndo, shortcutFor } from './shortcuts';

// --- Sidebar shown or hidden (Ctrl/⌘+\). Per window, not saved.
let sidebarHidden = false;
const sidebarListeners = new Set<() => void>();
export function toggleSidebar() {
  sidebarHidden = !sidebarHidden;
  sidebarListeners.forEach((fn) => fn());
}
export function useSidebarHidden(): boolean {
  return useSyncExternalStore(
    (fn) => {
      sidebarListeners.add(fn);
      return () => sidebarListeners.delete(fn);
    },
    () => sidebarHidden,
    () => false,
  );
}

const isTyping = (el: Element | null) =>
  !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || (el as HTMLElement).isContentEditable);

export function useGlobalShortcuts() {
  const newTask = useNewTask();
  const pathname = usePathname();

  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') document.title = pageTitle(pathname);
  }, [pathname]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat) return;
      // A dialog is open: leave its keys to it (Esc closes it).
      if (document.querySelector('[aria-modal="true"]')) return;
      const s = shortcutFor(e, isTyping(document.activeElement));
      if (!s) return;
      let handled = true;
      if (s === 'settings') router.push('/settings' as Href);
      else if (s === 'newTask') newTask();
      else if (s === 'sidebar') toggleSidebar();
      else if (s === 'undo') handled = runUndo();
      else if (s === 'capture') {
        if (!emitShortcut('capture')) {
          // No capture box on screen (Home has none since 18 Dec 2026): the Inbox's takes it.
          router.navigate('/inbox' as Href);
          setTimeout(() => emitShortcut('capture'), 300);
        }
      } else handled = emitShortcut(s);
      if (handled) e.preventDefault();
    };
    // Ctrl/⌘+K (search) is caught on the way down: React Native Web's text fields stop key events from
    // bubbling, so the listener above never hears a Ctrl+K typed in one (Home's capture box has focus).
    const onSearchKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || document.querySelector('[aria-modal="true"]')) return;
      if (shortcutFor(e, true) !== 'search' || ownsCtrlK(document.activeElement as HTMLElement | null)) return;
      e.preventDefault();
      e.stopPropagation();
      emitShortcut('search');
    };
    window.addEventListener('keydown', onSearchKey, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onSearchKey, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [newTask]);
}
