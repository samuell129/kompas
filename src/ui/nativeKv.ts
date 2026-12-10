// Metro picks nativeKv.native.ts on the phone; the web has localStorage instead (see deviceStorage).
export interface Kv {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function nativeKv(): Kv | null {
  return null;
}
