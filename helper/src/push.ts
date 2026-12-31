// Sending one Web Push message (RFC 8030, 8291, 8292). The message arrives here already locked by Kompas for one
// device; this only signs the request, so the push service knows it comes from who the device agreed to hear.

/** The push services of the browsers Kompas runs in; the helper sends nowhere else. */
const SERVICES = ['push.apple.com', 'fcm.googleapis.com', 'push.services.mozilla.com', 'notify.windows.com'];
/** How long a push service keeps a message for a phone that is off. */
const KEEP_SECONDS = 12 * 3600;
/** Whom a push service can turn to about these messages. */
const CONTACT = 'https://samuell129.github.io/kompas/';

export interface PushIdentity {
  /** The public key a device subscribes with, base64url. */
  key: string;
  secret: JsonWebKey;
}

const ALG = { name: 'ECDSA', namedCurve: 'P-256' };

function b64u(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function bytesOf(text: string): Uint8Array<ArrayBuffer> {
  const s = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(s.length));
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export function isPushAddress(v: unknown): v is string {
  if (typeof v !== 'string' || v.length > 1000) return false;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && !u.port && SERVICES.some((s) => u.hostname === s || u.hostname.endsWith('.' + s));
  } catch {
    return false;
  }
}

export async function newIdentity(): Promise<PushIdentity> {
  const pair = (await crypto.subtle.generateKey(ALG, true, ['sign', 'verify'])) as CryptoKeyPair;
  return {
    key: b64u(new Uint8Array((await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer)),
    secret: (await crypto.subtle.exportKey('jwk', pair.privateKey)) as JsonWebKey,
  };
}

/** The push service's answer: 201 is accepted, 404 and 410 mean the device is gone; 0 is no connection. */
export async function sendPush(id: PushIdentity, to: string, body: string, now: number, fetchFn: typeof fetch): Promise<number> {
  const part = (v: unknown) => b64u(new TextEncoder().encode(JSON.stringify(v)));
  const claims = { aud: new URL(to).origin, exp: Math.floor(now / 1000) + KEEP_SECONDS, sub: CONTACT };
  const said = `${part({ typ: 'JWT', alg: 'ES256' })}.${part(claims)}`;
  const secret = await crypto.subtle.importKey('jwk', id.secret, ALG, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, secret, new TextEncoder().encode(said));
  try {
    const res = await fetchFn(to, {
      method: 'POST',
      headers: {
        Authorization: `vapid t=${said}.${b64u(new Uint8Array(sig))}, k=${id.key}`,
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: String(KEEP_SECONDS),
        Urgency: 'high',
      },
      body: bytesOf(body),
      redirect: 'manual',
    });
    return res.status;
  } catch {
    return 0;
  }
}
