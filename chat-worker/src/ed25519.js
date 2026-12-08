// Ed25519 (RFC 8032) for the Worker (web 8.9.0): checking an event's signature, so that only a real
// event, signed by the developer on his own computer, has a leaderboard. Checking needs only the public
// key both games carry: the Worker holds no signing key and can sign nothing.
//
// Cloudflare's own WebCrypto does the work where it can (fast, well within the free plan's time). A
// plain version, ported from the website's js/modes/events/sign.js (the desktop's own verify), stands
// behind it in case a runtime ever lacks Ed25519.

export const EVENT_KEY_HEX = '2fb86e6bd546ec0cc320041a1aaa3e4510a018f206241c54b6178aeb11001a98';

export const engine = { forcePlain: false, last: '' };

export const toHex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
export function fromHex(h) {
  if (typeof h !== 'string' || h.length % 2 || /[^0-9a-fA-F]/.test(h)) return null;
  const out = new Uint8Array(h.length / 2);
  for (let k = 0; k < out.length; k++) out[k] = parseInt(h.substr(k * 2, 2), 16);
  return out;
}

// ------------------------------------------------------------ the plain version
const P = 2n ** 255n - 19n;
const L = 2n ** 252n + 27742317777372353535851937790883648493n;
const mod = (a, m = P) => { const r = a % m; return r < 0n ? r + m : r; };
function powmod(b, e, m = P) {
  let r = 1n; b = mod(b, m);
  while (e > 0n) { if (e & 1n) r = r * b % m; b = b * b % m; e >>= 1n; }
  return r;
}
const D = mod(-121665n * powmod(121666n, P - 2n));
const SQRT_M1 = powmod(2n, (P - 1n) / 4n);
function recoverX(y, sign) {
  if (y >= P) return null;
  const x2 = mod((y * y - 1n) * powmod(D * y * y + 1n, P - 2n));
  if (x2 === 0n) return sign ? null : 0n;
  let x = powmod(x2, (P + 3n) / 8n);
  if (mod(x * x - x2) !== 0n) x = x * SQRT_M1 % P;
  if (mod(x * x - x2) !== 0n) return null;
  if (Number(x & 1n) !== sign) x = P - x;
  return x;
}
const GY = 4n * powmod(5n, P - 2n) % P;
const GX = recoverX(GY, 0);
const G = [GX, GY, 1n, GX * GY % P];
function add(a, b) {
  const A = mod((a[1] - a[0]) * (b[1] - b[0]));
  const B = mod((a[1] + a[0]) * (b[1] + b[0]));
  const C = mod(2n * a[3] * b[3] * D);
  const Dd = mod(2n * a[2] * b[2]);
  const E = B - A; const F = Dd - C; const Gg = Dd + C; const H = B + A;
  return [mod(E * F), mod(Gg * H), mod(F * Gg), mod(E * H)];
}
function mul(s, pt) {
  let q = [0n, 1n, 1n, 0n];
  while (s > 0n) {
    if (s & 1n) q = add(q, pt);
    pt = add(pt, pt);
    s >>= 1n;
  }
  return q;
}
const samePoint = (a, b) => mod(a[0] * b[2] - b[0] * a[2]) === 0n && mod(a[1] * b[2] - b[1] * a[2]) === 0n;
const leInt = (bytes) => { let n = 0n; for (let k = bytes.length - 1; k >= 0; k--) n = (n << 8n) | BigInt(bytes[k]); return n; };
function decompress(b) {
  if (b.length !== 32) return null;
  let y = leInt(b);
  const sign = Number(y >> 255n);
  y &= (1n << 255n) - 1n;
  const x = recoverX(y, sign);
  if (x === null) return null;
  return [x, y, 1n, x * y % P];
}
const cat = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };
const sha512 = async (bytes) => new Uint8Array(await crypto.subtle.digest('SHA-512', bytes));

export async function verifyPlain(pub, message, signature) {
  if (pub.length !== 32 || signature.length !== 64) return false;
  const A = decompress(pub);
  const R = decompress(signature.subarray(0, 32));
  if (A === null || R === null) return false;
  const s = leInt(signature.subarray(32));
  if (s >= L) return false;
  const k = leInt(await sha512(cat(signature.subarray(0, 32), pub, message))) % L;
  return samePoint(mul(s, G), add(R, mul(k, A)));
}

// ------------------------------------------------------------ WebCrypto first
const web = () => !engine.forcePlain && globalThis.crypto && crypto.subtle;

export async function verify(pub, message, signature) {
  if (web()) {
    try {
      const key = await crypto.subtle.importKey('raw', pub, { name: 'Ed25519' }, false, ['verify']);
      const ok = await crypto.subtle.verify({ name: 'Ed25519' }, key, signature, message);
      engine.last = 'webcrypto';
      return ok;
    } catch (e) { /* the plain version, below */ }
  }
  engine.last = 'plain';
  return verifyPlain(pub, message, signature);
}
