// Everything the ledger stores is locked with one group key (AES-256-GCM).
// Each member's PIN unlocks their own wrapped copy of that key (PBKDF2).
const enc = new TextEncoder();
const dec = new TextDecoder();
const PBKDF2_ROUNDS = 150_000;

const buf = (u: Uint8Array) => u as unknown as BufferSource;

export function toB64(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

export function fromB64(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export function randomBytes(n: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(n));
}

export function newId(): string {
  return crypto.randomUUID();
}

async function pinKey(pin: string, salt: Uint8Array): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", buf(enc.encode(pin)), "PBKDF2", false, [
    "deriveKey",
  ]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: buf(salt), iterations: PBKDF2_ROUNDS, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export interface WrappedKey {
  salt: string;
  iv: string;
  wrapped: string;
}

export async function wrapKey(raw: Uint8Array, pin: string): Promise<WrappedKey> {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = await pinKey(pin, salt);
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv: buf(iv) }, key, buf(raw));
  return { salt: toB64(salt), iv: toB64(iv), wrapped: toB64(new Uint8Array(ct)) };
}

/** Returns the group key, or null when the PIN is wrong. */
export async function unwrapKey(entry: WrappedKey, pin: string): Promise<Uint8Array | null> {
  try {
    const key = await pinKey(pin, fromB64(entry.salt));
    const raw = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: buf(fromB64(entry.iv)) },
      key,
      buf(fromB64(entry.wrapped)),
    );
    return new Uint8Array(raw);
  } catch {
    return null;
  }
}

export function importDataKey(raw: Uint8Array): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", buf(raw), "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function encryptJson(key: CryptoKey, value: unknown): Promise<string> {
  const iv = randomBytes(12);
  const ct = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: buf(iv) },
    key,
    buf(enc.encode(JSON.stringify(value))),
  );
  return `${toB64(iv)}.${toB64(new Uint8Array(ct))}`;
}

export async function decryptJson<T>(key: CryptoKey, payload: string): Promise<T | null> {
  try {
    const [iv = "", ct = ""] = payload.split(".");
    const pt = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: buf(fromB64(iv)) },
      key,
      buf(fromB64(ct)),
    );
    return JSON.parse(dec.decode(pt)) as T;
  } catch {
    return null;
  }
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", buf(enc.encode(text)));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
