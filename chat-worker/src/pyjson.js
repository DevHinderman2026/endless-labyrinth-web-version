// JSON read exactly as Python reads it (web 8.9.0), for the event files the Worker checks before it
// takes an event score. Copied from the website's js/modes/events/sign.js (pyParse, pyDumps, pyFloatRepr,
// eventMessage) and js/modes/events/schema.js (parseUtc), because Cloudflare builds only this folder.
// Keep the copies the same as the originals.
//
// - pyParse(text): the file's own text read as Python's json.loads reads it: objects become Maps (in
//   file order), whole numbers PyInt and decimals PyFloat, so 2 and 2.0 stay what they were.
// - pyDumps(tree): json.dumps(tree, sort_keys=True, separators=(',', ':'), ensure_ascii=False), the
//   text an event's signature covers.

export class PyInt { constructor(text) { this.text = text === '-0' ? '0' : text.replace(/^(-?)0+(?=\d)/, '$1'); } }
export class PyFloat { constructor(value) { this.value = value; } }

export function pyParse(text) {
  let i = 0;
  const s = text;
  const ws = () => { while (i < s.length && ' \t\n\r'.includes(s[i])) i++; };
  const fail = (what) => { throw new SyntaxError(`${what} at character ${i}`); };
  const value = () => {
    ws();
    const c = s[i];
    if (c === '{') {
      i++;
      const m = new Map();
      ws();
      if (s[i] === '}') { i++; return m; }
      for (;;) {
        ws();
        if (s[i] !== '"') fail('Expecting property name enclosed in double quotes');
        const k = str();
        ws();
        if (s[i] !== ':') fail("Expecting ':' delimiter");
        i++;
        m.set(k, value());
        ws();
        if (s[i] === ',') { i++; continue; }
        if (s[i] === '}') { i++; return m; }
        fail("Expecting ',' delimiter");
      }
    }
    if (c === '[') {
      i++;
      const a = [];
      ws();
      if (s[i] === ']') { i++; return a; }
      for (;;) {
        a.push(value());
        ws();
        if (s[i] === ',') { i++; continue; }
        if (s[i] === ']') { i++; return a; }
        fail("Expecting ',' delimiter");
      }
    }
    if (c === '"') return str();
    if (s.startsWith('true', i)) { i += 4; return true; }
    if (s.startsWith('false', i)) { i += 5; return false; }
    if (s.startsWith('null', i)) { i += 4; return null; }
    if (s.startsWith('NaN', i)) { i += 3; return new PyFloat(NaN); }
    if (s.startsWith('Infinity', i)) { i += 8; return new PyFloat(Infinity); }
    if (s.startsWith('-Infinity', i)) { i += 9; return new PyFloat(-Infinity); }
    const m = /^(-?(?:0|[1-9]\d*))(\.\d+)?([eE][-+]?\d+)?/.exec(s.slice(i, i + 400));
    if (!m) fail('Expecting value');
    i += m[0].length;
    if (m[2] || m[3]) return new PyFloat(Number(m[0]));
    return new PyInt(m[1]);
  };
  const str = () => {
    const start = i;
    i++;
    for (;;) {
      if (i >= s.length) fail('Unterminated string');
      const c = s[i];
      if (c === '"') break;
      if (c === '\\') { i += 2; continue; }
      if (c < ' ') fail('Invalid control character');
      i++;
    }
    i++;
    return JSON.parse(s.slice(start, i));
  };
  const v = value();
  ws();
  if (i !== s.length) fail('Extra data');
  return v;
}

// The tree as plain JavaScript values (numbers as numbers).
export function pyPlain(v) {
  if (v instanceof PyInt) return Number(v.text);
  if (v instanceof PyFloat) return v.value;
  if (Array.isArray(v)) return v.map(pyPlain);
  if (v instanceof Map) {
    const o = {};
    for (const [k, x] of v) o[k] = pyPlain(x);
    return o;
  }
  return v;
}

// Python's repr of a float, which json.dumps writes.
export function pyFloatRepr(x) {
  if (Number.isNaN(x)) return 'NaN';
  if (x === Infinity) return 'Infinity';
  if (x === -Infinity) return '-Infinity';
  if (x === 0) return Object.is(x, -0) ? '-0.0' : '0.0';
  const sign = x < 0 ? '-' : '';
  const [mant, e] = Math.abs(x).toExponential().split('e');
  const digits = mant.replace('.', '');
  const decpt = Number(e) + 1;
  let out;
  if (decpt <= -4 || decpt > 16) {
    const exp = decpt - 1;
    out = digits[0] + (digits.length > 1 ? '.' + digits.slice(1) : '') + 'e' + (exp < 0 ? '-' : '+')
      + String(Math.abs(exp)).padStart(2, '0');
  } else if (decpt <= 0) {
    out = '0.' + '0'.repeat(-decpt) + digits;
  } else if (decpt >= digits.length) {
    out = digits + '0'.repeat(decpt - digits.length) + '.0';
  } else {
    out = digits.slice(0, decpt) + '.' + digits.slice(decpt);
  }
  return sign + out;
}

function codePointCompare(a, b) {
  const A = [...a]; const B = [...b];
  for (let k = 0; k < Math.min(A.length, B.length); k++) {
    const d = A[k].codePointAt(0) - B[k].codePointAt(0);
    if (d) return d;
  }
  return A.length - B.length;
}

function scalar(v) {
  if (v === null) return 'null';
  if (v === true) return 'true';
  if (v === false) return 'false';
  if (v instanceof PyInt) return v.text;
  if (v instanceof PyFloat) return pyFloatRepr(v.value);
  if (typeof v === 'string') return JSON.stringify(v);
  return undefined;
}

// json.dumps(v, sort_keys=True, separators=(',', ':'), ensure_ascii=False)
export function pyDumps(v) {
  const s = scalar(v);
  if (s !== undefined) return s;
  if (Array.isArray(v)) return '[' + v.map(pyDumps).join(',') + ']';
  if (v instanceof Map) {
    const keys = [...v.keys()].sort(codePointCompare);
    return '{' + keys.map((k) => JSON.stringify(k) + ':' + pyDumps(v.get(k))).join(',') + '}';
  }
  throw new TypeError('not JSON');
}

// The exact bytes an event's signature covers: every top-level key except "signature" and those
// starting with "_".
export function eventMessage(tree) {
  const body = new Map([...tree].filter(([k]) => k !== 'signature' && !k.startsWith('_')));
  return new TextEncoder().encode(pyDumps(body));
}

// '2026-10-31T12:00:00Z' -> seconds since 1970, or null (Python's fromisoformat), as schema.js reads
// an event's start and end.
export function parseUtc(text) {
  if (typeof text !== 'string' || !text.trim()) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2})(?::(\d{2})(?::(\d{2})(?:[.,](\d{1,6}))?)?)?)?(Z|[+-]\d{2}(?::?\d{2}(?::?\d{2})?)?)?$/
    .exec(text.trim());
  if (!m) return null;
  const [y, mo, d, h = '0', mi = '0', s = '0', frac = '', tz] = m.slice(1);
  const Y = +y; const Mo = +mo; const Dd = +d;
  if (Mo < 1 || Mo > 12 || Dd < 1 || Dd > new Date(Date.UTC(Y, Mo, 0)).getUTCDate() || +h > 23 || +mi > 59 || +s > 59) return null;
  let t = Date.UTC(Y, Mo - 1, Dd, +h, +mi, +s) / 1000 + (frac ? Number('0.' + frac) : 0);
  if (tz && tz !== 'Z') {
    const tm = /^([+-])(\d{2}):?(\d{2})?:?(\d{2})?$/.exec(tz);
    const off = (+tm[2]) * 3600 + (+(tm[3] || 0)) * 60 + (+(tm[4] || 0));
    t -= (tm[1] === '-' ? -1 : 1) * off;
  }
  return t;
}
