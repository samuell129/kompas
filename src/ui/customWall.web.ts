// PC and iPhone web app: the chosen picture is scaled down on a canvas and encoded as a JPEG data
// URI. It then goes into the shared gallery (wallGallery.ts) and syncs through OneDrive.
import type { PictureSource } from './customWall';
import { ATTEMPTS, fits, TOO_BIG } from './wallSize';

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('That file could not be read as an image.'));
    img.src = src;
  });
}

export async function pictureToDataUri(src: PictureSource): Promise<string> {
  const objectUrl = src.file ? URL.createObjectURL(src.file) : null;
  try {
    const img = await load(objectUrl ?? src.uri);
    for (const [side, quality] of ATTEMPTS) {
      const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
      const uri = canvas.toDataURL('image/jpeg', quality);
      if (fits(uri)) return uri;
    }
    throw new Error(TOO_BIG);
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

export function removeOldFile(_uri: string): void {
  // The web never kept a file.
}
