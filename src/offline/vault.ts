/**
 * Anything kept on the phone is encrypted with a key made from the worker's PIN
 * (PBKDF2, 210,000 rounds, then AES-GCM). The key only lives in memory: locking the app,
 * or leaving it idle, forgets it, and what is stored can't be read without the PIN.
 */
const enc = new TextEncoder();
const dec = new TextDecoder();
const ITERATIONS = 210_000;
const CHECK = 'field-companion';

export interface Sealed {
  iv: string;
  data: string;
}

const b64 = (bytes: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const unb64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export function newSalt(): string {
  return b64(crypto.getRandomValues(new Uint8Array(16)));
}

export async function deriveKey(pin: string, salt: string): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: unb64(salt), iterations: ITERATIONS },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function seal(key: CryptoKey, value: unknown): Promise<Sealed> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(value)));
  return { iv: b64(iv), data: b64(data) };
}

export async function open<T>(key: CryptoKey, sealed: Sealed): Promise<T> {
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(sealed.iv) }, key, unb64(sealed.data));
  return JSON.parse(dec.decode(plain)) as T;
}

/** A sealed known value, used to tell a right PIN from a wrong one. */
export const makeCheck = (key: CryptoKey) => seal(key, CHECK);

export async function checkKey(key: CryptoKey, check: Sealed): Promise<boolean> {
  try {
    return (await open<string>(key, check)) === CHECK;
  } catch {
    return false;
  }
}
