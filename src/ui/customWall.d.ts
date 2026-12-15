// Metro picks customWall.native.ts or customWall.web.ts.

/** A picked picture: its URI, and on the web the File behind it. */
export interface PictureSource {
  uri: string;
  file?: Blob | null;
}

/**
 * The picture as a JPEG data URI, scaled down to at most 2560 px on its long side and small enough
 * for one OneDrive upload (it is synced as walls/<id>.md).
 */
export function pictureToDataUri(src: PictureSource): Promise<string>;
/** Deletes a photo file kept by an older Kompas on this device (iPhone only; nothing on the web). */
export function removeOldFile(uri: string): void;
