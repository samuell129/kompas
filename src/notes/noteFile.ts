// A note as a file in OneDrive (the note menu): its full path, opening its folder, and the
// per-device Read only choice.
import { Linking, Platform } from 'react-native';
import { deviceStorage } from '../ui/deviceStorage';

/** Kompas's folder in OneDrive; a record's path is relative to it. */
export const ONEDRIVE_FOLDER = 'Apps/Kompas';
export const fullPath = (path: string) => `${ONEDRIVE_FOLDER}/${path}`;

export const wordCount = (body: string) => body.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

// --- Read only: a viewing choice for one note on this device (Lock is the one saved in the note).
const readOnlyKey = (noteId: string) => `kompas.readonly.${noteId}`;
export const isReadOnly = (noteId: string | null) => !!noteId && deviceStorage.get(readOnlyKey(noteId)) === '1';
export const setReadOnly = (noteId: string | null, on: boolean) => {
  if (noteId) deviceStorage.set(readOnlyKey(noteId), on ? '1' : null);
};

/** The OneDrive web page of the folder a note is in (falls back to OneDrive's start page). */
async function folderUrl(path: string): Promise<string> {
  const folder = path.slice(0, path.lastIndexOf('/'));
  try {
    // Loaded here, not at the top: the editor needs no sign-in code until this is used.
    const { getAuth } = await import('../auth');
    const token = await getAuth().getAccessToken(false);
    const res = await fetch(
      `https://graph.microsoft.com/v1.0/me/drive/special/approot${folder ? `:/${encodeURI(folder)}:` : ''}?$select=webUrl`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    if (res.ok) {
      const { webUrl } = (await res.json()) as { webUrl?: string };
      if (webUrl) return webUrl;
    }
  } catch (e) {
    console.warn('Finding the folder in OneDrive failed', e);
  }
  return 'https://onedrive.live.com/';
}

/** Opens the note's folder in OneDrive: a browser tab (the PC app opens the default browser). */
export async function openInFileExplorer(path: string): Promise<void> {
  if (Platform.OS !== 'web') {
    await Linking.openURL(await folderUrl(path));
    return;
  }
  const inPcApp = typeof window !== 'undefined' && 'kompasDesktop' in window;
  // A browser lets a tab open only straight from the click: open it now, point it at the folder after.
  const tab = inPcApp ? null : window.open('', '_blank');
  const url = await folderUrl(path);
  if (tab) tab.location.href = url;
  else window.open(url, '_blank');
}
