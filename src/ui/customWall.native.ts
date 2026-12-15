// iPhone (Expo Go): the chosen picture is scaled down and encoded as a JPEG data URI with
// expo-image-manipulator. It then goes into the shared gallery (wallGallery.ts) and syncs.
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import type { PictureSource } from './customWall';
import { ATTEMPTS, fits, TOO_BIG } from './wallSize';

export async function pictureToDataUri(src: PictureSource): Promise<string> {
  const original = await ImageManipulator.manipulate(src.uri).renderAsync();
  const long = Math.max(original.width, original.height);
  for (const [side, quality] of ATTEMPTS) {
    const ctx = ImageManipulator.manipulate(src.uri);
    if (long > side) ctx.resize(original.width >= original.height ? { width: side } : { height: side });
    const ref = await ctx.renderAsync();
    const result = await ref.saveAsync({ format: SaveFormat.JPEG, compress: quality, base64: true });
    const uri = `data:image/jpeg;base64,${result.base64 ?? ''}`;
    if (result.base64 && fits(uri)) return uri;
  }
  throw new Error(TOO_BIG);
}

/** An older Kompas copied the photo into the app's documents folder; it now lives in the gallery. */
export function removeOldFile(uri: string): void {
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // already gone
  }
}
