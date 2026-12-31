/** @jest-environment node */
import { encryptPush, fromB64u, toB64u } from '../../src/reminders/webPush';

// The worked example of RFC 8291 (section 5 and appendix A).
const UA = 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4';
const AS = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8';
const AUTH = 'BTBZMqHH6r4Tts7J_aSIgg';
const SALT = 'DGv6ra1nlYgDCS1FRnbzlw';

async function rfcKeys(): Promise<CryptoKeyPair> {
  const pub = fromB64u(AS);
  const jwk = { kty: 'EC', crv: 'P-256', x: toB64u(pub.slice(1, 33)), y: toB64u(pub.slice(33)) };
  const alg = { name: 'ECDH', namedCurve: 'P-256' };
  return {
    publicKey: await crypto.subtle.importKey('jwk', jwk, alg, true, []),
    privateKey: await crypto.subtle.importKey('jwk', { ...jwk, d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' }, alg, true, [
      'deriveBits',
    ]),
  };
}

test('the standard’s own example comes out byte for byte', async () => {
  const out = await encryptPush(
    'When I grow up, I want to be a watermelon',
    { p256dh: UA, auth: AUTH },
    { keys: await rfcKeys(), salt: fromB64u(SALT) },
  );
  expect(out).toBe(
    'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A' +
      '_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
  );
});

test('the same text never looks the same twice, and the text is not in it', async () => {
  const [a, b] = await Promise.all([1, 2].map(() => encryptPush('Zavolat elektrikáři ⚡', { p256dh: UA, auth: AUTH })));
  expect(a).not.toBe(b);
  expect(new TextDecoder().decode(fromB64u(a))).not.toContain('Zavolat');
});
