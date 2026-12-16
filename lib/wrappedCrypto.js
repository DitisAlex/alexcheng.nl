// Decrypts the Wrapped payload in the browser. The payload is produced by
// scripts/encrypt-wrapped.mjs: PBKDF2-SHA256 -> AES-256-GCM, two locks:
//   1. gate (passcode) -> the word-quiz numbers
//   2. data + music (passcode + word)
// Only ciphertext is committed.

const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export const normalizeWord = (w) => String(w || "").toLowerCase().replace(/[^a-z]/g, "");

async function deriveKey(secret, saltB64, iter) {
  const baseKey = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: b64(saltB64), iterations: iter, hash: "SHA-256" },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["decrypt"]
  );
}

async function open(key, ivB64, ctB64) {
  try {
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(ivB64) }, key, b64(ctB64));
    return JSON.parse(new TextDecoder().decode(plain));
  } catch {
    return null; // wrong secret (GCM auth tag mismatch)
  }
}

// Lock 1. Returns { quiz: { numbers } } or null for a wrong passcode.
export async function openGate(payload, passcode) {
  const key = await deriveKey(passcode, payload.gate.salt, payload.iter);
  return open(key, payload.gate.iv, payload.gate.ct);
}

// Lock 2. Returns { data, key } or null for a wrong word.
export async function decryptWrapped(payload, passcode, word) {
  const key = await deriveKey(`${passcode}:${normalizeWord(word)}`, payload.salt, payload.iter);
  const data = await open(key, payload.iv, payload.ct);
  return data ? { data, key } : null;
}

// Decrypts a binary asset (e.g. the music) encrypted with the lock-2 key.
export async function decryptAsset(key, ivB64, bytes) {
  return crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(ivB64) }, key, bytes);
}
