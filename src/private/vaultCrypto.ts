// The Private folders' encryption (owner 20 Dec 2026, docs/mockups/folders.png), with the browser's own
// Web Crypto (the PC app, the web app and the iPhone's Safari all have it).
//
// A random 256-bit key (the data key) encrypts every private note with AES-GCM, a fresh random start
// (iv) each time. The password, through PBKDF2-SHA256 at 600 000 rounds, locks one copy of the data
// key; the recovery key (160 random bits, shown once at setup) locks another. The header with both
// locked copies is saved in the shared settings; it holds no secret. Changing the password later only
// re-locks the data key; the notes stay as they are. A lost password and recovery key cannot be
// worked around: that is the point.
import { splitFrontmatter } from '../model/note';

export const PASSWORD_ROUNDS = 600_000;
const RECOVERY_ROUNDS = 10_000; // the recovery key is random, not guessable: few rounds are enough
export const MIN_PASSWORD = 10;

export interface VaultHeader {
  v: 1;
  rounds: number;
  salt: string;
  pwIv: string;
  pwKey: string;
  rkSalt: string;
  rkIv: string;
  rkKey: string;
}

const subtle = (): SubtleCrypto => {
  const s = (globalThis as { crypto?: Crypto }).crypto?.subtle;
  if (!s) throw new Error('This device has no Web Crypto: open Private in the web app or the PC app.');
  return s;
};
/** False where the encryption isn't there (the native phone app for now): Private explains instead. */
export const vaultSupported = (): boolean => !!(globalThis as { crypto?: Crypto }).crypto?.subtle;

const random = (n: number): Uint8Array => {
  const b = new Uint8Array(n);
  (globalThis as { crypto: Crypto }).crypto.getRandomValues(b);
  return b;
};

function toB64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromB64(b64: string): Uint8Array {
  const s = atob(b64.replace(/\s+/g, ''));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
const buf = (b: Uint8Array): ArrayBuffer => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;

// Crockford's base32: no I, L, O, U, so a written-down key is hard to misread.
const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
function toB32(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}
function fromB32(text: string): Uint8Array | null {
  const clean = text
    .toUpperCase()
    .replace(/[\s-]+/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
  const out: number[] = [];
  let bits = 0;
  let value = 0;
  for (const c of clean) {
    const i = B32.indexOf(c);
    if (i < 0) return null;
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

async function lockingKey(secret: Uint8Array, salt: Uint8Array, rounds: number): Promise<CryptoKey> {
  const base = await subtle().importKey('raw', buf(secret), 'PBKDF2', false, ['deriveKey']);
  return subtle().deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: buf(salt), iterations: rounds },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['wrapKey', 'unwrapKey'],
  );
}

async function lock(dataKey: CryptoKey, secret: Uint8Array, salt: Uint8Array, rounds: number) {
  const iv = random(12);
  const wrapped = await subtle().wrapKey('raw', dataKey, await lockingKey(secret, salt, rounds), { name: 'AES-GCM', iv: buf(iv) });
  return { iv: toB64(iv), key: toB64(new Uint8Array(wrapped)) };
}

async function open(secret: Uint8Array, salt: string, rounds: number, iv: string, key: string): Promise<CryptoKey | null> {
  try {
    return await subtle().unwrapKey(
      'raw',
      buf(fromB64(key)),
      await lockingKey(secret, fromB64(salt), rounds),
      { name: 'AES-GCM', iv: buf(fromB64(iv)) },
      { name: 'AES-GCM' },
      true, // kept in memory only; extractable so a new password can lock it again (changePassword)
      ['encrypt', 'decrypt'],
    );
  } catch {
    return null; // a wrong password or key: AES-GCM refuses to open
  }
}

const utf8 = (s: string) => new TextEncoder().encode(s);

/** A new vault: its header (to save), the recovery key (to show once) and the open data key. */
export async function createVault(password: string, rounds = PASSWORD_ROUNDS) {
  const dataKey = await subtle().generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  const recovery = random(20);
  const salt = random(16);
  const rkSalt = random(16);
  const pw = await lock(dataKey, utf8(password), salt, rounds);
  const rk = await lock(dataKey, recovery, rkSalt, RECOVERY_ROUNDS);
  const header: VaultHeader = {
    v: 1,
    rounds,
    salt: toB64(salt),
    pwIv: pw.iv,
    pwKey: pw.key,
    rkSalt: toB64(rkSalt),
    rkIv: rk.iv,
    rkKey: rk.key,
  };
  const recoveryKey = toB32(recovery).match(/.{4}/g)!.join('-');
  const key = (await unlockWithPassword(header, password))!;
  return { header, recoveryKey, key };
}

export const unlockWithPassword = (h: VaultHeader, password: string) => open(utf8(password), h.salt, h.rounds, h.pwIv, h.pwKey);

export function unlockWithRecovery(h: VaultHeader, recoveryKey: string): Promise<CryptoKey | null> {
  const bytes = fromB32(recoveryKey);
  if (!bytes || bytes.length !== 20) return Promise.resolve(null);
  return open(bytes, h.rkSalt, RECOVERY_ROUNDS, h.rkIv, h.rkKey);
}

/** A new password for an open vault (after the recovery key): the recovery key and the notes stay as they are. */
export async function changePassword(h: VaultHeader, key: CryptoKey, password: string, rounds = h.rounds): Promise<VaultHeader> {
  const salt = random(16);
  const pw = await lock(key, utf8(password), salt, rounds);
  return { ...h, rounds, salt: toB64(salt), pwIv: pw.iv, pwKey: pw.key };
}

/** Text in, scrambled text out (base64 of the random start and the AES-GCM output). */
export async function encryptText(key: CryptoKey, text: string): Promise<string> {
  const iv = random(12);
  const out = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv: buf(iv) }, key, buf(utf8(text))));
  const all = new Uint8Array(iv.length + out.length);
  all.set(iv);
  all.set(out, iv.length);
  return toB64(all);
}

/** Throws when the key is wrong or the text was changed. */
export async function decryptText(key: CryptoKey, data: string): Promise<string> {
  const all = fromB64(data);
  const plain = await subtle().decrypt({ name: 'AES-GCM', iv: buf(all.subarray(0, 12)) }, key, buf(all.subarray(12)));
  return new TextDecoder().decode(plain);
}

const isStr = (v: unknown): v is string => typeof v === 'string' && v !== '';

export function readVaultHeader(v: unknown): VaultHeader | null {
  if (typeof v !== 'object' || v === null) return null;
  const h = v as Record<string, unknown>;
  if (h.v !== 1 || typeof h.rounds !== 'number') return null;
  if (![h.salt, h.pwIv, h.pwKey, h.rkSalt, h.rkIv, h.rkKey].every(isStr)) return null;
  return {
    v: 1,
    rounds: h.rounds,
    salt: h.salt,
    pwIv: h.pwIv,
    pwKey: h.pwKey,
    rkSalt: h.rkSalt,
    rkIv: h.rkIv,
    rkKey: h.rkKey,
  } as VaultHeader;
}

// --- A private note's file in OneDrive: private/<id>.md, its folder readable, the note scrambled.
export const PRIVATE_DIR = 'private';

export function makePrivateFile(folder: string, data: string): string {
  return `---\ntype: private\nfolder: ${folder}\n---\n${data}\n`;
}

export function readPrivateFile(content: string): { folder: string; data: string } | null {
  const split = splitFrontmatter(content);
  if (!split || split.fields.type !== 'private' || typeof split.fields.folder !== 'string') return null;
  const data = split.body.trim();
  return data ? { folder: split.fields.folder, data } : null;
}
