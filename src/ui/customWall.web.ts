// PC (web): the chosen photo is scaled down to at most 2560 px on its long side, encoded as JPEG and
// kept as a data URI in the local store (IndexedDB). Nothing leaves the browser.
import type { ImagePickerAsset } from 'expo-image-picker';
import type { Scheme } from './theme';

const MAX = 2560;

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('That file could not be read as an image.'));
    img.src = src;
  });
}

export async function saveCustomWall(_scheme: Scheme, asset: ImagePickerAsset, _previous: string | null): Promise<string> {
  const objectUrl = asset.file ? URL.createObjectURL(asset.file) : null;
  try {
    const img = await load(objectUrl ?? asset.uri);
    const scale = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

export function removeCustomWall(_uri: string): void {
  // The data URI lives in the store's meta; clearing the meta key removes it.
}
