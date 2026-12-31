// A push message locked for one device (Web Push encryption, RFC 8291): only the browser that gave out these keys can
// read it. Kompas locks it itself, so the helper and the push service (Apple, Google) see only scrambled bytes.

export interface PushKeys {
  p256dh: string;
  auth: string;
}

export function toB64u(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromB64u(text: string): Uint8Array<ArrayBuffer> {
  const s = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(s.length));
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

function join(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(parts.reduce((n, p) => n + p.length, 0)));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

const text = (s: string) => new TextEncoder().encode(s) as Uint8Array<ArrayBuffer>;

async function hkdf(salt: Uint8Array<ArrayBuffer>, from: ArrayBuffer, info: Uint8Array<ArrayBuffer>, length: number): Promise<ArrayBuffer> {
  const key = await crypto.subtle.importKey('raw', from, 'HKDF', false, ['deriveBits']);
  return crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8);
}

const RECORD = 4096;

/** The message as base64url, ready to be sent as it is. `given` is only for the standard's own example. */
export async function encryptPush(
  message: string,
  to: PushKeys,
  given?: { keys: CryptoKeyPair; salt: Uint8Array<ArrayBuffer> },
): Promise<string> {
  const alg = { name: 'ECDH', namedCurve: 'P-256' };
  const theirs = fromB64u(to.p256dh);
  const keys = given?.keys ?? ((await crypto.subtle.generateKey(alg, true, ['deriveBits'])) as CryptoKeyPair);
  const salt = given?.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const ours = new Uint8Array(await crypto.subtle.exportKey('raw', keys.publicKey));
  const shared = await crypto.subtle.deriveBits(
    { name: 'ECDH', public: await crypto.subtle.importKey('raw', theirs, alg, false, []) },
    keys.privateKey,
    256,
  );
  const secret = await hkdf(fromB64u(to.auth), shared, join(text('WebPush: info\0'), theirs, ours), 32);
  const key = await crypto.subtle.importKey('raw', await hkdf(salt, secret, text('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, [
    'encrypt',
  ]);
  const iv = await hkdf(salt, secret, text('Content-Encoding: nonce\0'), 12);
  const locked = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, join(text(message), new Uint8Array([2])));
  const size = new Uint8Array(4);
  new DataView(size.buffer).setUint32(0, RECORD);
  return toB64u(join(salt, size, new Uint8Array([ours.length]), ours, new Uint8Array(locked)));
}
