// iPhone: the chosen photo is copied into the app's own documents folder (the picker's copy lives in a
// cache iOS may clear). One file per scheme; picking a new photo deletes the previous one.
import { Directory, File, Paths } from 'expo-file-system';
import type { ImagePickerAsset } from 'expo-image-picker';
import type { Scheme } from './theme';

export async function saveCustomWall(scheme: Scheme, asset: ImagePickerAsset, previous: string | null): Promise<string> {
  const dir = new Directory(Paths.document, 'walls');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const ext = asset.mimeType === 'image/png' ? 'png' : 'jpg';
  const dest = new File(dir, `custom-${scheme}-${Date.now()}.${ext}`);
  await new File(asset.uri).copy(dest);
  if (previous) removeCustomWall(previous);
  return dest.uri;
}

export function removeCustomWall(uri: string): void {
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // already gone
  }
}
