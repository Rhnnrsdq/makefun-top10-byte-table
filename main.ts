// Top-10 word frequency. Plain JS in a .ts file; only fs is imported.
const fs = require('fs');

const IN_DIR = process.env.MAKEFUN_INPUT_DIR || '/input';
const OUT_DIR = process.env.MAKEFUN_OUTPUT_DIR || '/output';

const names = fs.readdirSync(IN_DIR).filter((n) => n.endsWith('.in'));
const name = names.length ? names[0] : fs.readdirSync(IN_DIR)[0];
const id = name.endsWith('.in') ? name.slice(0, -3) : name;
const buf = fs.readFileSync(IN_DIR + '/' + name);
const n = buf.length;

let cap = 1 << 16;
let mask = cap - 1;
let keyOff = new Int32Array(cap);
let keyLen = new Int32Array(cap).fill(-1);
let cnt = new Int32Array(cap);
let hsh = new Int32Array(cap);
let used = 0;

function grow() {
  const oCap = cap, oOff = keyOff, oLen = keyLen, oCnt = cnt, oH = hsh;
  cap <<= 1;
  mask = cap - 1;
  keyOff = new Int32Array(cap);
  keyLen = new Int32Array(cap).fill(-1);
  cnt = new Int32Array(cap);
  hsh = new Int32Array(cap);
  for (let i = 0; i < oCap; i++) {
    if (oLen[i] < 0) continue;
    let s = oH[i] & mask;
    while (keyLen[s] >= 0) s = (s + 1) & mask;
    keyOff[s] = oOff[i]; keyLen[s] = oLen[i]; cnt[s] = oCnt[i]; hsh[s] = oH[i];
  }
}

function add(start, len, h) {
  let s = h & mask;
  for (;;) {
    const L = keyLen[s];
    if (L < 0) {
      keyOff[s] = start; keyLen[s] = len; cnt[s] = 1; hsh[s] = h;
      if (++used * 2 > cap) grow();
      return;
    }
    if (L === len && hsh[s] === h) {
      const o = keyOff[s];
      let k = 0;
      while (k < len && buf[o + k] === buf[start + k]) k++;
      if (k === len) { cnt[s]++; return; }
    }
    s = (s + 1) & mask;
  }
}

// Scan in a function so V8 optimises it as one unit instead of top-level OSR.
// Word bytes are a-z (97..122): (c - 97) >>> 0 < 26 is a single range check.
function scan() {
  let i = 0;
  while (i < n) {
    let c = buf[i];
    if ((c - 97) >>> 0 >= 26) { i++; continue; }
    const start = i;
    let h = 0x811c9dc5 | 0;
    do {
      h = Math.imul(h ^ c, 16777619);
      c = ++i < n ? buf[i] : 0;
    } while ((c - 97) >>> 0 < 26);
    h ^= h >>> 15;
    add(start, i - start, h);
  }
}
scan();

// Byte-wise comparison of two stored words: <0 if a before b.
function cmpWord(a, b) {
  const ao = keyOff[a], al = keyLen[a], bo = keyOff[b], bl = keyLen[b];
  const m = al < bl ? al : bl;
  for (let k = 0; k < m; k++) {
    const d = buf[ao + k] - buf[bo + k];
    if (d !== 0) return d;
  }
  return al - bl;
}
// true if slot a ranks ahead of slot b
function better(a, b) {
  if (cnt[a] !== cnt[b]) return cnt[a] > cnt[b];
  return cmpWord(a, b) < 0;
}

const top = [];
for (let s = 0; s < cap; s++) {
  if (keyLen[s] < 0) continue;
  if (top.length === 10 && !better(s, top[9])) continue;
  let p = top.length < 10 ? top.length : 9;
  top[p] = s;
  while (p > 0 && better(s, top[p - 1])) { top[p] = top[p - 1]; top[p - 1] = s; p--; }
}

let out = '';
for (const s of top) {
  out += buf.latin1Slice(keyOff[s], keyOff[s] + keyLen[s]) + ' ' + cnt[s] + '\n';
}
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(OUT_DIR + '/' + id + '.out', out);
