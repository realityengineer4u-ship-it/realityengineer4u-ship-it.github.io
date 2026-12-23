/* Links units, meters, suppliers and projects for one month, and finds what needs attention. Runs in the page and in Node. */
(function (root) {
'use strict';
const GAL = 4.54609, OK_UTIL = 0.35;
const num = v => {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return isFinite(v) ? v : null;
  const n = Number(String(v).replace(/[,%\s]/g, ''));
  return isFinite(n) && String(v).trim() !== '' ? n : null;
};
const txt = v => (v === null || v === undefined) ? '' : String(v).replace(/\s+/g, ' ').trim();
const MON = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
const pad = n => String(n).padStart(2, '0');
// Excel serial or "10-Dec-2026" -> "2026-12-10"; the 30-Dec-1899 placeholder means "never"
function iso(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') {
    if (v < 40000 || v > 60000) return null;
    const d = new Date(Math.round((v - 25569) * 864e5));
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  }
  const m = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/.exec(txt(v));
  if (m && +m[3] > 2000) return m[3] + '-' + pad(MON.indexOf(m[2].toUpperCase()) + 1) + '-' + pad(m[1]);
  return null;
}
const dayNo = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5;
const normReg = s => txt(s).toUpperCase().replace(/\.0$/, '').replace(/[\s]/g, '');
const normGen = s => txt(s).toUpperCase().replace(/[\s-]+/g, '-').replace(/-0+(\d)/, '-$1');

/* ---------- supplier names: one company, many spellings ---------- */
const ALIAS = [
  [/^IMRAN ASLAM/, 'Imran Aslam'], [/^EMPOWER/, 'Empower'], [/^(VISTA|VIST|VISITA)\b/, 'Vista Prime'], [/^(ABACUS|ABAKAS)/, 'Abacus'],
  [/^AMIRAH?\b/, 'Amirah'], [/^LAND ?LIFE/, 'Land Life'], [/^(LONG ?WAY|LOMGWAY)/, 'Long Way'], [/^(ACE CENT|CENTRO)/, 'Ace Centro'],
  [/^CRGC/, 'CRGC'], [/^CD ?H[OA]RIZON/, 'CD Horizon'], [/^RE[. ]?LIFE/, 'Re.Life'], [/^AL NAJAH/, 'Al Najah Al Abyad'], [/^AL BEHAR/, 'Al Behar'],
  [/^AL BAA?Z/, 'Al Baaz'], [/^(MUHAMMAD )?NAZAM/, 'Muhammad Nazam'], [/^NAVEED/, 'Naveed'], [/^RENJITH|^RANJITH/, 'Ranjith Cargo'], [/^RANJIT/, 'Ranjit'],
  [/^(R)?FOR(WARD|WORD)/, 'Forward Heavy'], [/^JASBIR/, 'Jasbir Jammu'], [/^AL KASH?[EI]F|^ALKASIF/, 'Al Kashef'], [/^QASA?R AL AMAN/, 'Qasar Al Aman'],
  [/^CROWN MIDDLE/, 'Crown Middle East'], [/^SPARKLINE/, 'Sparkline'], [/^STELLAR/, 'Stellar Rise'], [/^AL BURAI?MI/, 'Al Buraimi'], [/^SHEH?RIN GUL/, 'Sherin Gul'],
  [/^(DECENT VIEW|D SENT VEW)/, 'Decent View'], [/^ALI ?AL (KENDY|CANDY|KANDI)/, 'Ali Al Kendy'], [/^BABAR /, 'Babar Punjab'], [/^BUN[EI]R/, 'Buner Line'],
  [/^ELMEC/, 'Elmec'], [/^(ACE ?POWER|ACC POWER)/, 'Ace Power'], [/^AL BA?[IT]?[AI]T (TRANSPORT|GENERAL)/, 'Al Bait'], [/^S[AD][QD][AE]R AL DAMMAM/, 'Saqar Al Dammam'], [/^RAPID ACCESS/, 'Rapid Access'], [/^RENTAL SOLUTION/, 'Rental Solution'], [/^G+C+$/, 'GCC, marked as hire'],
];
function supplier(raw, own) {
  const s = txt(raw).toUpperCase();
  if (own === 'GCC') return 'GCC own fleet';
  if (!s || /^(HIRE|UNKNOWN|VENDOR NAME|GS# ?\d+|REPLACE|MAN)$/.test(s)) return 'Not named';
  for (const [re, n] of ALIAS) if (re.test(s)) return n;
  const c = s.replace(/[.,&]/g, ' ').replace(/\b(LLC|L L C|L\.L\.C|FZE|TRANSPORT|TRANSPOT|TRANS|TANSPORT|EQUIPMENT|EQUIPEMNT|RENTAL|RENTALS|HEAVY|GENERAL|CARGO)\b/g, ' ').replace(/\s+/g, ' ').trim() || s;
  return c.toLowerCase().replace(/(^|\s)\S/g, x => x.toUpperCase());
}

/* ---------- link everything ---------- */
const ROAD = /PICK|TRAILER|TIPPER|TANKER|DUSTER/;
const RENT_KEY = { 'SKID LOADER': 'SKID STEER LOADER', 'SALT WATER TANKER': 'WATER TANKER', 'PICK UP 1 TON': '1 TON PICKUP', 'PICK UP 3 TON': '3 TON PICKUP', 'AIR COMPRESSOR DIESEL': 'AIR COMPRESSOR', 'CONCRETE PUMP': 'MOBILE CONCRETE PUMP', 'CONCRETE TM': 'CONCRETE MIXER TRUCK', 'SCREED PUMP': 'SAND SCREED PUMP' };
const SITE_NAME = {};

function link(group, sites, opt) {
  opt = opt || {};
  const site0 = sites[0] || { unit: {}, target: {} };
  const asOf = group.asOf, dayOfMonth = +asOf.slice(8, 10), dim = new Date(Date.UTC(+asOf.slice(0, 4), +asOf.slice(5, 7), 0)).getUTCDate(), mi = +asOf.slice(5, 7) - 1;
  const price = group.price, A = [];
  const siteRate = (t, gen) => site0.unit[t], hoRate = (t, gen) => group.rent[gen ? 'GENERATOR ' + t : (RENT_KEY[t] || t)];
  const seen0 = p => group.last && group.last[p] || asOf, dayOf = p => +seen0(p).slice(8, 10);
  const add = (r, gen) => {
    const [row, own0, sup, type, reg, start, gal, hrs0, proj] = r; const hrs = hrs0;
    const own = own0.startsWith('GCC') ? 'GCC' : 'HIRE';
    const id = gen ? normGen(reg) : normReg(reg);
    const days = start ? Math.max(1, dayNo(seen0(proj)) - dayNo(start) + 1) : (gal > 0 ? dayOf(proj) : 0);
    const a = { k: (gen ? 'g' : 'e') + row, row, gen, own, sup, supplier: supplier(sup, own), type: type || 'NO TYPE', reg, id, proj, start, gal, hrs, hrs0, days, L: gal * GAL, aed: gal * price, flags: [], links: {} };
    a.target = gen ? (group.target[type] || site0.target[type]) : (site0.target[type] || null);
    const max = 24 * Math.max(days, 1); a.road = !gen && (ROAD.test(type) || group.km.has(row));
    if (!gal) a.meter = 'nofuel';
    else if (!hrs) a.meter = 'none';
    else if (hrs < 0) a.meter = 'bad';
    else if (group.km.has(row)) a.meter = hrs / Math.max(days, 1) <= 700 ? 'km' : 'bad';
    else if (hrs > max) a.meter = a.road && hrs / Math.max(days, 1) <= 700 ? 'km' : 'bad';
    else {
      a.meter = 'ok'; a.lph = a.L / hrs;
      if (a.target && a.lph > a.target * 4) a.meter = 'bad';     // hours clearly not all logged
      if (a.meter === 'ok') a.util = hrs / ((gen ? 20 : 10) * days);
    }
    if (a.meter === 'km') { a.kml = hrs / a.L; if (hrs > 1e5) a.meter = 'bad'; }
    A.push(a);
  };
  group.equip.forEach(r => add(r, false)); group.gens.forEach(r => add(r, true));

  // typical burn per type from clean readings (used when no target exists, and for peer comparison)
  const byType = {}; A.forEach(a => (byType[a.type] = byType[a.type] || []).push(a));
  const med = v => { v = v.slice().sort((x, y) => x - y); const n = v.length; return n ? (n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2) : null; };
  const peers = {}; Object.keys(byType).forEach(t => { const v = byType[t].filter(a => a.meter === 'ok').map(a => a.lph); peers[t] = { n: v.length, med: med(v) }; });
  A.forEach(a => { a.peer = peers[a.type]; });

  // same machine elsewhere / entered twice
  const byId = {}; A.forEach(a => { const k = (a.gen ? 'g' : 'e') + a.id; (byId[k] = byId[k] || []).push(a); });
  const F = [];
  const push = (type, a, aed, title, detail, extra) => { const f = Object.assign({ id: type + '-' + a.proj + '-' + (a.gen ? 'g' : 'e') + '-' + a.id.replace(/[^A-Z0-9-]/g, '_'), type, proj: a.proj, aed: Math.round(aed || 0), title, detail, assets: [a.k] }, extra || {}); F.push(f); f.id += '@' + asOf.slice(0, 7); a.flags.push(type); return f; };
  const nm = a => (a.gen ? a.type + ' genset ' : a.type.toLowerCase().replace(/^./, c => c.toUpperCase()) + ' ') + a.reg;
  const f0 = n => Math.round(n).toLocaleString('en-US');
  Object.values(byId).forEach(v => {
    if (v.length < 2) return;
    v.forEach(a => { a.links.same = v.filter(b => b !== a).map(b => b.k); });
    const used = new Set();
    v.forEach((a, i) => v.slice(i + 1).forEach(b => {
      if (a.proj === b.proj && a.gal > 0 && a.gal === b.gal && !used.has(b.k)) {
        used.add(b.k); b.dupOf = a.k;
        push('dup', a, b.aed, nm(a) + ' is entered twice in ' + a.proj, 'Both entries carry ' + f0(a.gal) + ' gal' + (a.type !== b.type ? ', once as ' + a.type.toLowerCase() + ' and once as ' + b.type.toLowerCase() : '') + (a.sup !== b.sup ? '. Supplier is written as "' + (a.sup || 'blank') + '" and "' + (b.sup || 'blank') + '"' : '') + '.', { assets: [a.k, b.k], act: 'Delete one entry if the fuel was issued once.' });
      }
    }));
    const live = v.filter(a => a.gal > 0), ps = [...new Set(live.map(a => a.proj))];
    if (ps.length > 1) {
      const a = live[0];
      const mixed = new Set(live.map(x => x.type)).size > 1;
      push('two', a, 0, nm(a) + ' drew fuel in ' + ps.join(', '), live.map(x => x.proj + ': ' + f0(x.gal) + ' gal' + (x.start ? ' from ' + +x.start.slice(8) + ' ' + MON[+x.start.slice(5, 7) - 1].toLowerCase().replace(/^./, c => c.toUpperCase()) : '')).join('; ') + '.' + (mixed ? ' It is listed as ' + [...new Set(live.map(x => x.type.toLowerCase()))].join(' and ') + ', so one number is probably wrong.' : ''), { assets: live.map(x => x.k), act: mixed ? 'Check the plate on site.' : 'Confirm the transfer date, so one hire is charged to one project at a time.' });
    }
  });
  // GCC fleet codes (AC-12, TH-15) sit in the supplier column of some rows and in the plate column of others
  const code = t => { const m = /^(AC|TH|BT|WL|BL|EX|CP|WT|SP)[\s-]*0*(\d{1,3})$/.exec(txt(t).toUpperCase()); return m ? m[1] + '-' + m[2] : null; };
  A.forEach(a => { if (!a.gen) a.fleet = code(a.sup) || code(a.reg); });
  A.forEach(a => { if (a.gen || !code(a.sup)) return; const b = A.find(b => b !== a && !b.gen && code(b.reg) === a.fleet); if (!b) return; a.links.same = (a.links.same || []).concat(b.k); b.links.same = (b.links.same || []).concat(a.k);
    push('two', a, 0, nm(b) + ' is also listed as ' + a.reg, 'One entry (' + a.proj + ', ' + f0(a.gal) + ' gal) names ' + a.fleet + ' as its supplier. Another (' + b.proj + ', ' + f0(b.gal) + ' gal) uses the same code as its plate.', { assets: [a.k, b.k], act: 'Keep one number for the unit, so its hours and fuel stay together.' }); });
  A.forEach(a => {
    if (a.dupOf) return;
    if (a.meter === 'none') push('blind', a, a.aed, nm(a) + ' has fuel but no hours', f0(a.gal) + ' gal issued this month with no working hours, so burn and use cannot be checked.', { act: 'Repair the meter or start logging the reading at each fill.' });
    if (a.meter === 'bad') push('meter', a, a.aed, nm(a) + (a.lph ? ' shows ' + Math.round(a.lph) + ' L/hr' : ' shows ' + f0(a.hrs) + ' hours in ' + a.days + ' days'), a.lph ? 'Only ' + (+a.hrs.toFixed(1)) + ' logged hours stand against ' + f0(a.gal) + ' gal. The expected burn is ' + a.target + ' L/hr, so hours are missing.' : (a.hrs < 0 ? 'Hours cannot be negative.' : 'The most possible is ' + a.days * 24 + '. A meter total, an odometer or a wrong first reading was probably used.'), { act: 'Correct the first reading of the month.' });
    if (a.meter === 'ok' && a.target && !a.road && a.lph > a.target * 1.25 && a.hrs >= 20) { const x = (a.L - a.target * a.hrs) / GAL; push('burn', a, x * price, nm(a) + ' burns ' + a.lph.toFixed(1) + ' L/hr against ' + a.target, f0(x) + ' gal above the expected burn over ' + f0(a.hrs) + ' logged hours.' + (a.peer.n > 2 ? ' Other units of this type run at ' + a.peer.med.toFixed(1) + ' L/hr (median).' : ''), { act: 'Check for service, leaks, or missing hours.' }); }
    if (a.own === 'HIRE' && a.meter === 'nofuel' && !(a.hrs > 0)) push('parked', a, a.rent || 0, nm(a) + ' is on hire with no fuel this month', (a.supplier !== 'Not named' ? 'Hired from ' + a.supplier : 'No supplier is named') + (a.since ? ', on site since ' + a.since : '') + '. No gallons and no hours are recorded.', { act: 'Off-hire it, or remove the row if it has left site.' });
    if (a.own === 'HIRE' && a.util !== undefined && a.util < OK_UTIL) push('idle', a, 0, nm(a) + ' is used ' + Math.round(a.util * 100) + '% of a ' + (a.gen ? 20 : 10) + '-hour day', f0(a.hrs) + ' hours in ' + a.days + ' days since its first fill' + (a.supplier !== 'Not named' ? ', hired from ' + a.supplier : '') + '.', { act: 'Share it with a nearby site or off-hire it.' });
    if (a.gen && a.meter === 'ok' && a.hrs >= 50 && a.target) { a.load = a.lph / a.target; if (a.load < 0.4) push('load', a, 0, nm(a) + ' runs at about ' + Math.round(a.load * 100) + '% of its optimum burn', a.lph.toFixed(1) + ' L/hr against ' + a.target + ' for ' + a.type + ', over ' + f0(a.hrs) + ' hours.', { act: 'A smaller set may carry this load. Check the site load first.' }); }
  });
  // own units standing without fuel while the same type is on hire
  const idleOwn = A.filter(a => a.own === 'GCC' && a.meter === 'nofuel' && !(a.hrs > 0) && !A.some(b => b !== a && b.id === a.id && b.gen === a.gen && b.gal > 0));
  const seen = new Set(), pool = {}; idleOwn.forEach(a => { const k = a.gen + a.id; if (seen.has(k) || a.type === 'NO TYPE') return; seen.add(k); (pool[a.type] = pool[a.type] || []).push(a); });
  const swaps = [];
  Object.keys(pool).forEach(t => {
    const hired = A.filter(a => a.own === 'HIRE' && a.type === t && a.gal > 0 && !a.dupOf).sort((x, y) => (y.rate || 0) * y.days - (x.rate || 0) * x.days || y.gal - x.gal);
    pool[t].forEach((o, i) => { const h = hired[i]; if (!h) return; swaps.push([o.k, h.k]);
      push('swap', h, h.rate || 0, 'Swap hired ' + nm(h) + ' in ' + h.proj + ' for own ' + nm(o).replace(/^\S+ KVA genset /, 'genset ') + ' in ' + o.proj, 'Our own ' + t.toLowerCase().replace('kva', 'kVA') + ' in ' + o.proj + ' took no fuel this month while ' + h.proj + ' pays hire for the same type' + (h.rate ? ', AED ' + f0(h.rate) + ' a month' : '') + '.', { assets: [h.k, o.k], act: 'Confirm the own unit is fit for work, then move it.' }); });
  });

  // projects
  const names = {}; if (group.months) Object.keys(group.months.gen).concat(Object.keys(group.months.pm)).forEach(n => { names[n.slice(0, 3)] = n.slice(4); });
  const PR = {};
  A.forEach(a => {
    const p = PR[a.proj] = PR[a.proj] || { id: a.proj, name: names[a.proj] || '', genGal: 0, eqGal: 0, n: 0, hire: 0, rent: 0, m: { ok: 0, km: 0, none: 0, bad: 0 }, dupGal: 0 };
    a.gen ? p.genGal += a.gal : p.eqGal += a.gal; p.n++; if (a.own === 'HIRE') { p.hire++; if (!a.dupOf) p.rent += a.rent || 0; }
    if (a.gal) p.m[a.meter] += a.gal; if (a.dupOf) p.dupGal += a.gal;
  });
  const mget = (o, id, i) => { const k = Object.keys(o).find(x => x.startsWith(id)); return k ? (o[k][i] || 0) : 0; };
  Object.values(PR).forEach(p => {
    p.gal = p.genGal + p.eqGal; p.aed = p.gal * price; p.asOf = seen0(p.id); p.day = dayOf(p.id); p.fc = p.gal / p.day * dim; p.poc = group.poc[p.id];
    p.prev = group.months && mi > 0 ? mget(group.months.gen, p.id, mi - 1) + mget(group.months.pm, p.id, mi - 1) : 0;
  });
  const sum = (f, g) => A.reduce((s, a) => s + (!f || f(a) ? (g ? g(a) : a.gal) : 0), 0);
  const K = { gal: sum(), genGal: sum(a => a.gen), eqGal: sum(a => !a.gen), day: dayOfMonth, dim, mi, price, asOf };
  K.aed = K.gal * price; K.fcGal = Object.values(PR).reduce((s, p) => s + p.fc, 0); K.fcAed = K.fcGal * price;
  K.meter = { ok: 0, km: 0, none: 0, bad: 0 }; A.forEach(a => { if (a.gal) K.meter[a.meter] += a.gal; });
  K.rent = sum(null, a => a.dupOf ? 0 : a.rent || 0);
  if (group.months && mi > 0) {
    const g = Object.values(group.months.gen).reduce((s, r) => s + (r[mi - 1] || 0), 0), p = Object.values(group.months.pm).reduce((s, r) => s + (r[mi - 1] || 0), 0);
    K.prevGal = g + p; K.prevPrice = group.months.price[mi - 1]; K.prevAed = K.prevGal * K.prevPrice;
    K.priceFx = (price - K.prevPrice) * K.prevGal; K.volFx = (K.fcGal - K.prevGal) * price;
  }

  const spell = {}; A.forEach(a => { if (a.own === 'HIRE' && a.sup && a.supplier !== 'Not named') (spell[a.supplier] = spell[a.supplier] || new Set()).add(a.sup.toUpperCase()); });
  const S = {}; A.forEach(a => { if (a.own !== 'HIRE') return; const s = S[a.supplier] = S[a.supplier] || { name: a.supplier, n: 0, gal: 0, rent: 0, projs: new Set(), idle: 0, spell: [...(spell[a.supplier] || [])] }; if (a.dupOf) return; s.n++; s.gal += a.gal; s.rent += a.rent || 0; s.projs.add(a.proj); if (a.flags.includes('idle') || a.flags.includes('parked')) s.idle++; });
  const util = f => { const a = A.find(x => x.k === f.assets[0]); return a.util === undefined ? 9 : a.util; };
  F.sort((x, y) => y.aed - x.aed || util(x) - util(y));
  return { A, F, PR, K, S: Object.values(S).sort((a, b) => b.n - a.n), swaps, peers, map: Object.fromEntries(A.map(a => [a.k, a])), group, sites };
}
root.Core = { GAL, MON, link, supplier, normReg, normGen };
if (typeof module !== 'undefined') module.exports = root.Core;
})(typeof window !== 'undefined' ? window : globalThis);
