/* Excel engine: opens a template workbook, fills cells and formulas in place, works out every formula so previews show values, and saves.
   Used by report-site.js and report-group.js. Runs in the page and in Node. Needs fflate. */
(function (root) {
'use strict';
const colN = s => { let n = 0; for (const c of s) n = n * 26 + c.charCodeAt(0) - 64; return n; };
const colS = n => { let s = ''; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = (n - r - 1) / 26; } return s; };
const xe = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const xd = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/&amp;/g, '&');
class Err { constructor(c) { this.c = c; } }
const NA = new Err('#N/A'), DIV = new Err('#DIV/0!'), VAL = new Err('#VALUE!'), REF = new Err('#REF!');

class Sheet {
  constructor(book, name, path, xml) {
    this.book = book; this.name = name; this.path = path; this.rows = new Map(); this.max = 0;
    const a = xml.indexOf('<sheetData'), b = xml.indexOf('</sheetData>');
    if (b < 0) { const m = /<sheetData\s*\/>/.exec(xml); this.head = m ? xml.slice(0, m.index) : xml; this.tail = m ? xml.slice(m.index + m[0].length) : ''; }
    else {
      this.head = xml.slice(0, a); this.tail = xml.slice(b + 12);
      for (const r of xml.slice(xml.indexOf('>', a) + 1, b).matchAll(/<row r="(\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
        const row = { at: r[2], c: new Map() };
        for (const c of (r[3] || '').matchAll(/<c r="([A-Z]+)\d+"(?: s="(\d+)")?[^>]*?(?:\/>|>([\s\S]*?)<\/c>)/g)) { const t = c[3] && /<t[^>]*>([\s\S]*?)<\/t>/.exec(c[3]); row.c.set(colN(c[1]), { s: c[2], v: t ? xd(t[1]) : undefined }); }
        this.rows.set(+r[1], row); this.max = Math.max(this.max, +r[1]);
      }
    }
    this.tpl = this.rows; this.top = this.max;
  }
  /* keep rows 1..n of the template as they are; everything below becomes a fresh sheet that borrows styles through like() */
  keep(n) { const R = new Map(); for (const [k, v] of this.tpl) if (k <= n) R.set(k, { at: v.at, c: new Map([...v.c].map(([i, c]) => [i, { ...c }])) }); this.rows = R; return this; }
  like(r, from) { const t = this.tpl.get(from); this.rows.set(r, t ? { at: t.at, c: new Map([...t.c].map(([i, c]) => [i, { s: c.s }])) } : { at: '', c: new Map() }); return this; }
  cell(r, c) { let row = this.rows.get(r); if (!row) this.rows.set(r, row = { at: '', c: new Map() }); let x = row.c.get(c); if (!x) row.c.set(c, x = {}); return x; }
  /* set("B5", value | "=FORMULA" | null, style cell in the template) */
  set(ref, v, st) { const m = /^([A-Z]+)(\d+)$/.exec(ref), c = colN(m[1]), x = this.cell(+m[2], c); delete x.v; delete x.f; delete x.k; if (typeof v === 'string' && v[0] === '=') x.f = v.slice(1); else if (v !== null && v !== undefined && v !== '') x.v = v; if (st) { const q = /^([A-Z]+)(\d+)$/.exec(st), t = this.tpl.get(+q[2]); x.s = t && t.c.get(colN(q[1])) ? t.c.get(colN(q[1])).s : x.s; } return this; }
  styleOf(ref, other) { const q = /^([A-Z]+)(\d+)$/.exec(other[1]), t = this.book.by[other[0]].tpl.get(+q[2]), m = /^([A-Z]+)(\d+)$/.exec(ref); if (t && t.c.get(colN(q[1]))) this.cell(+m[2], colN(m[1])).s = t.c.get(colN(q[1])).s; return this; }
  row(r, c0, vals, st) { vals.forEach((v, i) => this.set(colS(c0 + i) + r, v, st)); return this; }
  text(v) { const x = document; return x; }
  merges(list) { const x = list.length ? `<mergeCells count="${list.length}">${list.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''; if (/<mergeCells/.test(this.tail)) this.tail = this.tail.replace(/<mergeCells[\s\S]*?<\/mergeCells>/, x); else this.tail = this.tail.replace(/^((?:<sheetProtection[^>]*\/>|<autoFilter[^>]*\/>)?)/, '$1' + x); return this; }
  tailSub(re, to) { this.tail = this.tail.replace(re, to); return this; }
  get(r, c) { const row = this.rows.get(r), x = row && row.c.get(c); return x ? this.book.val(this, r, c, x) : null; }
  xml() {
    const out = [];
    for (const r of [...this.rows.keys()].sort((a, b) => a - b)) {
      const row = this.rows.get(r), cs = [];
      for (const c of [...row.c.keys()].sort((a, b) => a - b)) {
        const x = row.c.get(c), a = `<c r="${colS(c)}${r}"${x.s ? ` s="${x.s}"` : ''}`;
        if (x.f !== undefined) { const v = this.book.val(this, r, c, x), f = `<f>${xe(x.f)}</f>`; cs.push(v instanceof Err ? `${a} t="e">${f}<v>${v.c}</v></c>` : v === null ? `${a}>${f}<v>0</v></c>` : typeof v === 'number' ? `${a}>${f}<v>${v}</v></c>` : typeof v === 'boolean' ? `${a} t="b">${f}<v>${+v}</v></c>` : `${a} t="str">${f}<v>${xe(v)}</v></c>`); }
        else if (x.v !== undefined) cs.push(typeof x.v === 'number' ? (isFinite(x.v) ? `${a}><v>${x.v}</v></c>` : a + '/>') : `${a} t="inlineStr"><is><t xml:space="preserve">${xe(x.v)}</t></is></c>`);
        else if (x.s) cs.push(a + '/>');
      }
      out.push(`<row r="${r}"${row.at}>${cs.join('')}</row>`);
    }
    return this.head + '<sheetData>' + out.join('') + '</sheetData>' + this.tail;
  }
}

/* ---------- formula reader ---------- */
const TOK = /\s*(?:(\d+\.?\d*(?:[eE][+-]?\d+)?)|"((?:[^"]|"")*)"|((?:'(?:[^']|'')+'|[A-Za-z_][\w.]*)!)?(\$?[A-Z]{1,3}\$?\d+(?::\$?[A-Z]{1,3}\$?\d+)?|\$?[A-Z]{1,3}:\$?[A-Z]{1,3})(?![\w(])|([A-Za-z_][\w.]*)(?=\()|(TRUE|FALSE)|(<>|<=|>=|[-+*\/^&=<>(),%:]))/gy;
const cache = new Map();
function parse(f) {
  if (cache.has(f)) return cache.get(f);
  const T = []; TOK.lastIndex = 0; let m;
  while (TOK.lastIndex < f.length && /\S/.test(f.slice(TOK.lastIndex))) { m = TOK.exec(f); if (!m) throw new Error('Cannot read formula: ' + f); if (m[1] !== undefined) T.push({ n: +m[1] }); else if (m[2] !== undefined) T.push({ s: m[2].replace(/""/g, '"') }); else if (m[4]) T.push({ r: m[4].replace(/\$/g, ''), sh: m[3] ? m[3].slice(0, -1).replace(/^'|'$/g, '').replace(/''/g, "'") : null }); else if (m[5]) T.push({ fn: m[5].toUpperCase() }); else if (m[6]) T.push({ b: m[6] === 'TRUE' }); else T.push({ o: m[7] }); }
  let i = 0; const pk = () => T[i] && T[i].o, eat = o => { if (pk() !== o) throw new Error('Expected ' + o + ' in ' + f); i++; };
  const bin = (next, ops) => () => { let a = next(); while (ops.includes(pk())) { const o = T[i++].o; a = { o, a, b: next() }; } return a; };
  const prim = () => { const t = T[i++]; if (!t) throw new Error('Short formula ' + f); if (t.o === '(') { const e = cmp(); eat(')'); return e; } if (t.o === '-') return { o: 'neg', a: un() }; if (t.o === '+') return un(); if (t.fn) { eat('('); const a = []; while (pk() !== ')') { a.push(pk() === ',' ? { s: '' } : cmp()); if (pk() === ',') { i++; if (pk() === ')') a.push({ s: '' }); } } i++; return { fn: t.fn, a }; } if (t.r) { const p = t.r.split(':'), q = x => { const k = /^([A-Z]+)(\d+)?$/.exec(x); return [colN(k[1]), k[2] ? +k[2] : 0]; }, a = q(p[0]), b = p[1] ? q(p[1]) : a; return { ref: [a[1] || 1, a[0], b[1] || 0, b[0]], one: !p[1], sh: t.sh }; } return t; };
  const un = () => { let e = prim(); while (pk() === '%') { i++; e = { o: '/', a: e, b: { n: 100 } }; } return e; };
  const pow = bin(un, ['^']), mul = bin(pow, ['*', '/']), add = bin(mul, ['+', '-']), cat = bin(add, ['&']), cmp = bin(cat, ['=', '<>', '<', '>', '<=', '>=']);
  const e = cmp(); if (i < T.length) throw new Error('Extra text in formula: ' + f); cache.set(f, e); return e;
}
const num = v => v instanceof Err ? v : v === null || v === '' && false ? 0 : typeof v === 'number' ? v : typeof v === 'boolean' ? +v : v === '' ? VAL : isFinite(+v) ? +v : VAL;
const flat = v => v && v.grid ? v.list() : [v];

class Book {
  constructor(bytes, z) {
    this.z = z; this.files = z.unzipSync(bytes); const td = b => z.strFromU8(b);
    this.wb = td(this.files['xl/workbook.xml']); const rel = td(this.files['xl/_rels/workbook.xml.rels']), R = {};
    for (const m of rel.matchAll(/<Relationship [^>]*>/g)) R[/Id="([^"]*)"/.exec(m[0])[1]] = /Target="([^"]*)"/.exec(m[0])[1];
    this.sheets = [...this.wb.matchAll(/<sheet [^>]*>/g)].map(m => { const n = xd(/name="([^"]*)"/.exec(m[0])[1]), p = 'xl/' + R[/r:id="([^"]*)"/.exec(m[0])[1]]; return new Sheet(this, n, p, td(this.files[p])); });
    this.by = Object.fromEntries(this.sheets.map(s => [s.name, s])); this.busy = new Set();
  }
  sheet(n) { const s = this.by[n]; if (!s) throw new Error('No sheet ' + n); return s; }
  chart(n, fn) { const p = `xl/charts/chart${n}.xml`; this.files[p] = this.z.strToU8(fn(this.z.strFromU8(this.files[p]))); }
  val(sh, r, c, x) {
    if (x.f === undefined) return x.v === undefined ? null : x.v; if (x.k !== undefined) return x.k; const id = sh.name + '!' + r + ',' + c; if (this.busy.has(id)) throw new Error('Circular formula at ' + sh.name + ' ' + colS(c) + r); this.busy.add(id);
    let v; try { v = this.ev(parse(x.f), sh); if (v && v.grid) v = v.at(0, 0); } finally { this.busy.delete(id); } return x.k = v === undefined ? null : v;
  }
  rng(n, sh) { const s = n.sh ? this.by[n.sh] : sh; if (!s) return REF; const [r1, c1, r2, c2] = n.ref, last = r2 || (s._m = s._m || Math.max(...s.rows.keys())); return { grid: 1, s, r1, c1, h: last - r1 + 1, w: c2 - c1 + 1, at: (i, j) => s.get(r1 + i, c1 + j), list() { const o = []; for (let i = 0; i < this.h; i++) { const row = s.rows.get(r1 + i); if (!row) continue; for (let j = 0; j < this.w; j++) if (row.c.has(c1 + j)) { const v = s.get(r1 + i, c1 + j); if (v !== null) o.push(v); } } return o; } }; }
  ev(n, sh) {
    if (n.n !== undefined) return n.n; if (n.s !== undefined) return n.s; if (n.b !== undefined && !n.o) return n.b;
    if (n.ref) { const g = this.rng(n, sh); return n.one && !(g instanceof Err) ? g.at(0, 0) : g; }
    if (n.fn) return this.call(n.fn, n.a, sh);
    if (n.o === 'neg') { const v = num(this.ev(n.a, sh)); return v instanceof Err ? v : -v; }
    let a = this.ev(n.a, sh), b = this.ev(n.b, sh); if (a && a.grid) a = a.at(0, 0); if (b && b.grid) b = b.at(0, 0); if (a instanceof Err) return a; if (b instanceof Err) return b;
    if (n.o === '&') return String(a ?? '') + String(b ?? '');
    if ('=<><=>='.includes(n.o)) { if (a === null) a = typeof b === 'string' ? '' : 0; if (b === null) b = typeof a === 'string' ? '' : 0; const rank = v => typeof v === 'number' ? 0 : typeof v === 'string' ? 1 : 2; let d = rank(a) - rank(b); if (!d) { if (typeof a === 'string') { a = a.toLowerCase(); b = b.toLowerCase(); } d = a < b ? -1 : a > b ? 1 : 0; } return { '=': !d, '<>': !!d, '<': d < 0, '>': d > 0, '<=': d <= 0, '>=': d >= 0 }[n.o]; }
    a = num(a); b = num(b); if (a instanceof Err) return a; if (b instanceof Err) return b;
    return n.o === '+' ? a + b : n.o === '-' ? a - b : n.o === '*' ? a * b : n.o === '/' ? (b ? a / b : DIV) : Math.pow(a, b);
  }
  crit(c) { if (c === null) c = 0; if (typeof c === 'number') return v => v === c || typeof v === 'string' && v.trim() !== '' && +v === c; const m = /^(<>|<=|>=|=|<|>)?([\s\S]*)$/.exec(String(c)), o = m[1] || '=', t = m[2], n = t.trim() !== '' && isFinite(+t) ? +t : null, lt = t.toLowerCase(); if (o === '=') return v => t === '' ? v === null || v === '' : n !== null ? v === n || typeof v === 'string' && v.trim() !== '' && +v === n : typeof v === 'string' && v.toLowerCase() === lt; if (o === '<>') return v => t === '' ? v !== null : n !== null ? !(v === n || typeof v === 'string' && v.trim() !== '' && +v === n) : !(typeof v === 'string' && v.toLowerCase() === lt); return v => typeof v === 'number' && n !== null && { '<': v < n, '>': v > n, '<=': v <= n, '>=': v >= n }[o]; }
  match(A, i0, sh) { const R = [], C = []; for (let i = i0; i < A.length; i += 2) { const g = this.ev(A[i], sh); if (g instanceof Err) return g; R.push(g); C.push(this.crit(this.ev(A[i + 1], sh))); } const h = [], H = Math.min(...R.map(g => g.h)); for (let i = 0; i < H; i++) for (let j = 0; j < R[0].w; j++) if (R.every((g, k) => C[k](g.at(i, j)))) h.push([i, j]); return h; }
  call(f, A, sh) {
    const E = i => this.ev(A[i], sh), nums = () => { const o = []; for (const a of A) { const v = this.ev(a, sh); if (v && v.grid) { for (const x of v.list()) if (x instanceof Err) return x; else if (typeof x === 'number') o.push(x); } else { const x = num(v); if (x instanceof Err) return x; o.push(x); } } return o; };
    switch (f) {
      case 'SUM': { const n = nums(); return n instanceof Err ? n : n.reduce((a, b) => a + b, 0); }
      case 'MAX': case 'MIN': { const n = nums(); return n instanceof Err ? n : n.length ? Math[f.toLowerCase()](...n) : 0; }
      case 'AVERAGE': { const n = nums(); return n instanceof Err ? n : n.length ? n.reduce((a, b) => a + b, 0) / n.length : DIV; }
      case 'COUNT': { const n = nums(); return n instanceof Err ? 0 : n.length; }
      case 'COUNTA': return A.flatMap(a => flat(this.ev(a, sh))).filter(v => v !== null).length;
      case 'IF': { const c = E(0); if (c instanceof Err) return c; return (typeof c === 'string' ? false : !!c) ? E(1) : A[2] ? E(2) : false; }
      case 'IFERROR': { let v = E(0); if (v && v.grid) v = v.at(0, 0); return v instanceof Err ? E(1) : v; }
      case 'AND': return A.every((_, i) => !!E(i)); case 'OR': return A.some((_, i) => !!E(i)); case 'NOT': return !E(0);
      case 'ROUND': { const v = num(E(0)); if (v instanceof Err) return v; const p = 10 ** (A[1] ? E(1) : 0); return Math.round(v * p) / p; }
      case 'ABS': { const v = num(E(0)); return v instanceof Err ? v : Math.abs(v); }
      case 'COUNTIFS': case 'COUNTIF': { const h = this.match(A, 0, sh); return h instanceof Err ? h : h.length; }
      case 'SUMIFS': case 'AVERAGEIFS': { const g = E(0), h = this.match(A, 1, sh); if (h instanceof Err) return h; let s = 0, n = 0; for (const [i, j] of h) { const v = g.at(i, j); if (v instanceof Err) return v; if (typeof v === 'number') { s += v; n++; } } return f === 'SUMIFS' ? s : n ? s / n : DIV; }
      case 'TEXT': { const v = num(E(0)), p = String(E(1)); if (v instanceof Err) return v; const d = (/\.(0+)/.exec(p) || ['', ''])[1].length; return p.includes(',') ? v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : v.toFixed(d); }
      case 'MONTH': { const d = new Date((num(E(0)) - 25569) * 864e5); return d.getUTCMonth() + 1; }
      case 'DAY': { const d = new Date((num(E(0)) - 25569) * 864e5); return d.getUTCDate(); }
    }
    throw new Error('Function not supported: ' + f);
  }
  save() { const o = {}; for (const [k, v] of Object.entries(this.files)) o[k] = v; for (const s of this.sheets) o[s.path] = this.z.strToU8(s.xml()); return this.z.zipSync(o, { level: 6 }); }
}
delete Sheet.prototype.text;
root.XL = { Book, colN, colS, Err };
if (typeof module !== 'undefined') module.exports = root.XL;
})(typeof window !== 'undefined' ? window : globalThis);
