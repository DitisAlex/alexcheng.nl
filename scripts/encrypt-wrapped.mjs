// Encrypts the private Wrapped data (and optional music) so only ciphertext is committed.
// Two locks:
//   1. gate: key from the passcode. Holds only the word-quiz numbers.
//   2. data + music: key from passcode + quiz word. Without the word nothing opens.
// Usage: node scripts/encrypt-wrapped.mjs [path/to/wrapped-data.json] [path/to/music.m4a]
// Defaults: ~/Documents/year-recap-2026/wrapped-data.json and .../music/song.m4a
// Secrets: WRAPPED_PASSCODE and WRAPPED_WORD in .env.local (gitignored) or the environment.
import { readFileSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { webcrypto as crypto } from "node:crypto";
import { homedir } from "node:os";
import { join } from "node:path";

const base = join(homedir(), "Documents/year-recap-2026");
const src = process.argv[2] || join(base, "wrapped-data.json");
const musicSrc = process.argv[3] || join(base, "music/song.m4a");
const OUT = "public/wrapped/2026.enc.json";
const MUSIC_OUT = "public/wrapped/2026.music.bin";
const ITER = 600000;

const env = existsSync(".env.local") ? readFileSync(".env.local", "utf8") : "";
const secret = (name) => {
  const m = env.match(new RegExp(`^${name}=(.+)$`, "m"));
  const v = process.env[name] || (m && m[1].trim());
  if (!v) throw new Error(`${name} missing (.env.local or env)`);
  return v;
};
const pass = secret("WRAPPED_PASSCODE");
// Same normalisation as the browser: letters only, lower case.
const word = secret("WRAPPED_WORD").toLowerCase().replace(/[^a-z]/g, "");
if (!word) throw new Error("WRAPPED_WORD must contain letters a-z");

const data = JSON.parse(readFileSync(src, "utf8")); // validates JSON
const b64 = (u) => Buffer.from(u).toString("base64");

async function keyFor(secretText, salt) {
  const baseKey = await crypto.subtle.importKey("raw", new TextEncoder().encode(secretText), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: ITER, hash: "SHA-256" },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt"]
  );
}
const seal = async (key, bytes) => {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, bytes));
  return { iv: b64(iv), ct };
};

// Lock 1: passcode -> quiz numbers (a = 1 ... z = 26).
const gateSalt = crypto.getRandomValues(new Uint8Array(16));
const gateKey = await keyFor(pass, gateSalt);
const quiz = { numbers: [...word].map((c) => c.charCodeAt(0) - 96) };
const gate = await seal(gateKey, new TextEncoder().encode(JSON.stringify({ quiz })));

// Lock 2: passcode + word -> data and music.
const salt = crypto.getRandomValues(new Uint8Array(16));
const key = await keyFor(`${pass}:${word}`, salt);
const sealed = await seal(key, new TextEncoder().encode(JSON.stringify(data)));

const payload = {
  v: 3,
  alg: "PBKDF2-SHA256/AES-256-GCM",
  iter: ITER,
  gate: { salt: b64(gateSalt), iv: gate.iv, ct: b64(gate.ct) },
  salt: b64(salt),
  iv: sealed.iv,
  ct: b64(sealed.ct),
};

if (existsSync(musicSrc)) {
  const music = await seal(key, readFileSync(musicSrc));
  writeFileSync(MUSIC_OUT, music.ct);
  payload.music = { url: "/wrapped/2026.music.bin", iv: music.iv, type: musicSrc.endsWith(".mp3") ? "audio/mpeg" : "audio/mp4" };
  console.log(`wrote ${MUSIC_OUT} (${music.ct.length} bytes)`);
} else if (existsSync(MUSIC_OUT)) {
  rmSync(MUSIC_OUT);
}

writeFileSync(OUT, JSON.stringify(payload) + "\n");
console.log(`wrote ${OUT} (${data.slides?.length ?? "?"} slides, ${sealed.ct.length} bytes ciphertext, quiz ${quiz.numbers.length} letters)`);
