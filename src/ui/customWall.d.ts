// Metro picks customWall.native.ts or customWall.web.ts.
import type { ImagePickerAsset } from 'expo-image-picker';
import type { Scheme } from './theme';

/** Keeps a copy of the picked photo on this device and returns its URI. */
export function saveCustomWall(scheme: Scheme, asset: ImagePickerAsset, previous: string | null): Promise<string>;
export function removeCustomWall(uri: string): void;
