// XZ Performance licence keys, as the program reads them (tunerpro/licence.py).
// A key: 26 bytes of terms + an Ed25519 signature (RFC 8032) made with the shop's private key,
// written as 144 base32 letters in groups of eight. Plain JavaScript with BigInt; SHA from the
// browser's own crypto.subtle.

export const PROGRAM_PUBLIC_KEY = "61d83d37b0b4539e43a53bfdc2ef215d539abe9880dc3ec77c49ac925a5ec774";
export const KEY_LETTERS = 144;
const DOMAIN = new TextEncoder().encode("XZ-Performance licence v1|");
const CHECK = new TextEncoder().encode("XZ-Performance check|");
const EPOCH_DAY = Date.UTC(2026, 0, 1) / 86400000;
const ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

// ---- bytes ----------------------------------------------------------------------------
export const concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};
export const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
export const fromHex = (s) => new Uint8Array(s.match(/../g).map((h) => parseInt(h, 16)));
export function letters(text) {
  return String(text).toUpperCase().replace(/0/g, "O").replace(/1/g, "I").replace(/8/g, "B").replace(/[^A-Z2-7]/g, "");
}
export function b32encode(bytes) {
  let bits = 0, value = 0, out = "";
  for (const b of bytes) {
    value = (value << 8) | b; bits += 8;
    while (bits >= 5) { out += ABC[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += ABC[(value << (5 - bits)) & 31];
  return out;
}
export function b32decode(text) {
  const out = [];
  let bits = 0, value = 0;
  for (const ch of text) {
    value = (value << 5) | ABC.indexOf(ch); bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return new Uint8Array(out);
}
const group = (s, n) => s.match(new RegExp(`.{1,${n}}`, "g")).join("-");
export async function sha(name, ...parts) {
  return new Uint8Array(await crypto.subtle.digest(name, concat(...parts)));
}

// ---- Ed25519 ------------------------------------------------------------------------
const P = 2n ** 255n - 19n;
const L = 2n ** 252n + 27742317777372353535851937790883648493n;
const mod = (a, m = P) => { const r = a % m; return r >= 0n ? r : r + m; };
const power = (b, e, m = P) => { let r = 1n; b = mod(b, m); while (e > 0n) { if (e & 1n) r = r * b % m; b = b * b % m; e >>= 1n; } return r; };
const inv = (x) => power(x, P - 2n);
const D = mod(-121665n * inv(121666n));
const SQRT_M1 = power(2n, (P - 1n) / 4n);
const ZERO = [0n, 1n, 1n, 0n];
const leInt = (b) => { let v = 0n; for (let i = b.length - 1; i >= 0; i--) v = (v << 8n) | BigInt(b[i]); return v; };
const leBytes = (v, n) => { const o = new Uint8Array(n); for (let i = 0; i < n; i++) { o[i] = Number(v & 255n); v >>= 8n; } return o; };

function add(a, b) {
  const [x1, y1, z1, t1] = a, [x2, y2, z2, t2] = b;
  const k = mod((y1 - x1) * (y2 - x2)), m = mod((y1 + x1) * (y2 + x2));
  const c = mod(2n * t1 * t2 * D), d = mod(2n * z1 * z2);
  const e = m - k, f = d - c, g = d + c, h = m + k;
  return [mod(e * f), mod(g * h), mod(f * g), mod(e * h)];
}
function times(n, pt) {
  let out = ZERO;
  while (n > 0n) { if (n & 1n) out = add(out, pt); pt = add(pt, pt); n >>= 1n; }
  return out;
}
function xOf(y, odd) {
  if (y >= P) return null;
  const xx = mod((y * y - 1n) * inv(D * y * y + 1n));
  if (xx === 0n) return odd ? null : 0n;
  let x = power(xx, (P + 3n) / 8n);
  if (mod(x * x - xx) !== 0n) x = mod(x * SQRT_M1);
  if (mod(x * x - xx) !== 0n) return null;
  return (x & 1n) !== odd ? P - x : x;
}
const GY = mod(4n * inv(5n));
const GX = xOf(GY, 0n);
const BASE = [GX, GY, 1n, mod(GX * GY)];
function pack(pt) {
  const zi = inv(pt[2]);
  const x = mod(pt[0] * zi), y = mod(pt[1] * zi);
  return leBytes(y | ((x & 1n) << 255n), 32);
}
function unpack(b) {
  if (b.length !== 32) return null;
  let y = leInt(b);
  const odd = y >> 255n;
  y &= (1n << 255n) - 1n;
  const x = xOf(y, odd);
  return x === null ? null : [x, y, 1n, mod(x * y)];
}
const same = (a, b) => mod(a[0] * b[2] - b[0] * a[2]) === 0n && mod(a[1] * b[2] - b[1] * a[2]) === 0n;
async function expand(seed) {
  const h = await sha("SHA-512", seed);
  let a = leInt(h.slice(0, 32));
  a = (a & ((1n << 254n) - 8n)) | (1n << 254n);
  return [a, h.slice(32)];
}
export async function publicKey(seed) { const [a] = await expand(seed); return pack(times(a, BASE)); }
export async function sign(seed, msg) {
  const [a, prefix] = await expand(seed);
  const pub = pack(times(a, BASE));
  const r = mod(leInt(await sha("SHA-512", prefix, msg)), L);
  const big = pack(times(r, BASE));
  const h = mod(leInt(await sha("SHA-512", big, pub, msg)), L);
  return concat(big, leBytes(mod(r + h * a, L), 32));
}
export async function verify(pub, msg, sig) {
  if (pub.length !== 32 || sig.length !== 64) return false;
  const A = unpack(pub), R = unpack(sig.slice(0, 32));
  if (!A || !R) return false;
  const s = leInt(sig.slice(32));
  if (s >= L) return false;
  const h = mod(leInt(await sha("SHA-512", sig.slice(0, 32), pub, msg)), L);
  return same(times(s, BASE), add(R, times(h, A)));
}

// ---- the shop's secret, machine codes and keys --------------------------------------
export async function readSecret(text) {
  const m = /XZSK1\.([A-Za-z0-9_-]{43})/.exec(String(text));
  if (!m) throw new Error("ไม่พบกุญแจ: ต้องเป็นไฟล์กุญแจออกคีย์ของ XZ Performance");
  const raw = atob(m[1].replace(/-/g, "+").replace(/_/g, "/") + "=");
  const seed = Uint8Array.from(raw, (c) => c.charCodeAt(0));
  if (hex(await publicKey(seed)) !== PROGRAM_PUBLIC_KEY) throw new Error("กุญแจนี้ไม่ตรงกับโปรแกรม");
  return seed;
}
export async function readCode(text) {
  const s = letters(text);
  if (s.length !== 16) return null;
  const raw = b32decode(s);
  const check = await sha("SHA-256", CHECK, raw.slice(0, 9));
  return check[0] === raw[9] ? raw.slice(0, 9) : null;
}
export const formatCode = (text) => group(letters(text).slice(0, 16), 4);
export const todayDay = (now = Date.now()) => Math.floor(now / 86400000) - EPOCH_DAY;
export const dayDate = (day) => new Date((EPOCH_DAY + day) * 86400000);

export function packTerms({ hours, clock, machine, day, within, serial }) {
  const b = new Uint8Array(26);
  b[0] = 1;
  b[1] = (machine ? 1 : 0) | (clock ? 2 : 0);
  b[2] = hours >> 8; b[3] = hours & 255;
  b[4] = day >> 8; b[5] = day & 255;
  b[6] = within;
  b[7] = (serial >>> 24) & 255; b[8] = (serial >>> 16) & 255; b[9] = (serial >>> 8) & 255; b[10] = serial & 255;
  if (machine) b.set(machine, 11);
  return b;
}
export async function makeKey(seed, terms) {
  const t = packTerms(terms);
  const text = b32encode(concat(t, await sign(seed, concat(DOMAIN, t))));
  return group(text, 8);
}
export async function readKey(text, pub = fromHex(PROGRAM_PUBLIC_KEY)) {
  const s = letters(text);
  if (s.length !== KEY_LETTERS) throw new Error(`คีย์ไม่ครบ: มี ${s.length} ตัว คีย์จริงยาว ${KEY_LETTERS} ตัว`);
  const raw = b32decode(s), t = raw.slice(0, 26), sig = raw.slice(26);
  if (!(await verify(pub, concat(DOMAIN, t), sig))) throw new Error("คีย์ไม่ถูกต้อง: ไม่ได้ออกจากกุญแจของร้าน หรือพิมพ์ผิด");
  if (t[0] !== 1) throw new Error("คีย์รุ่นอื่น");
  const bound = (t[1] & 1) === 1;
  return {
    hours: (t[2] << 8) | t[3], clock: (t[1] & 2) === 2, day: (t[4] << 8) | t[5], within: t[6],
    serial: ((t[7] << 24) | (t[8] << 16) | (t[9] << 8) | t[10]) >>> 0,
    machine: bound ? t.slice(11, 20) : null,
  };
}
export async function codeOf(id9) {
  const check = await sha("SHA-256", CHECK, id9);
  return group(b32encode(concat(id9, check.slice(0, 1))), 4);
}
