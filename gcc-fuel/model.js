/* Turns the database month into the figures every screen and every report uses. One place for hours, use and dates. */
(function (root) {
'use strict';
const GAL = 4.54609, MON = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'], pad = n => String(n).padStart(2, '0');
const dn = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5, ds = n => { const d = new Date(n * 864e5); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); };
const serial = s => dn(s) + 25569, mStart = s => s.slice(0, 7) + '-01', mEnd = s => ds(Date.UTC(+s.slice(0, 4), +s.slice(5, 7), 0) / 864e5), num = v => v === null || v === undefined || v === '' ? null : +v;
const today = () => { const d = new Date(Date.now() + 4 * 36e5); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); };   // Dubai
function build(raw, month) {
  const end = mEnd(month), car = {}, bef = {}, fl = {};
  raw.carried.forEach(c => car[c.unit_id] = c); raw.before.forEach(b => bef[b[0]] = { day: b[1], reading: num(b[2]), zone: b[3] });
  raw.fills.forEach(f => (fl[f[0]] = fl[f[0]] || []).push({ day: f[1], gal: num(f[2]), reading: num(f[3]), reset: f[4], time: f[5], zone: f[6] || '', stage: f[7] || '', plot: f[8] || '', note: f[9] || '', by: f[10], at: f[11] }));
  const M = { month, end, raw, units: raw.units.map(u => ({ ...u, year: num(u.year), opening_reading: num(u.opening_reading) })), store: raw.store.map(s => ({ ...s, gallons: +s.gallons })), months: {}, done: {} };
  raw.months.forEach(m => M.months[m.project_id] = m); raw.done.forEach(d => (M.done[d.project_id] = M.done[d.project_id] || {})[d.day] = d);
  M.units.forEach(u => { u.car = car[u.id] || null; u.bef = bef[u.id] || null; u.f = {}; (fl[u.id] || []).forEach(f => u.f[f.day] = f); calc(u); });
  M.live = M.units.filter(u => onSite(u, month, end)); M.by = Object.fromEntries(M.units.map(u => [u.id, u]));
  const last = M.live.flatMap(u => Object.values(u.f).filter(f => f.gal || f.reading).map(f => f.day).concat(u.car ? [u.car.as_of] : [])).sort().pop(); M.asOf = last || (today() >= month && today() <= end ? today() : end);
  return M;
}
const onSite = (u, a, b) => !(u.off_hire && u.off_hire < a) && !(u.on_hire && u.on_hire > b) || Object.keys(u.f).some(d => d >= a && d <= b) || !!(u.car && a <= u.car.as_of && b >= mStart(u.car.month));
function calc(u) {
  let p = u.car ? num(u.car.reading) : u.bef ? u.bef.reading : u.opening_reading, g = u.car ? +u.car.gallons : 0, h = u.car ? +u.car.hours : 0, n = 0; u.prev = p; u.last = p;
  for (const d of Object.keys(u.f).sort()) { const f = u.f[d]; f.hrs = null; if (f.gal) g += f.gal; if (f.reading !== null) { if (p !== null && !f.reset) { f.hrs = +(f.reading - p).toFixed(2); h += f.hrs; } p = f.reading; u.last = p; n++; } }
  u.gal = +g.toFixed(3); u.hrs = +h.toFixed(2); u.reads = n; const ff = Object.keys(u.f).sort().find(d => u.f[d].gal > 0); u.first = u.car && u.car.first_fill || ff || null; return u;
}
/* the shape the linking engine (core.js) reads */
function forCore(M, meta) {
  const live = M.live.slice(), opt = meta.types, g = { kind: 'group', asOf: M.asOf, price: meta.price(M.month), equip: [], gens: [], target: {}, poc: {}, rent: {}, months: null, transport: {}, control: { projects: [] }, ids: {} };
  const target = {}, unit = {}; opt.forEach(t => { if (t.optimum) (t.gen ? g.target : target)[t.name] = +t.optimum; });
  g.km = new Set(live.filter(u => u.meter === 'km').map(u => u.id)); g.last = {}; live.forEach(u => { const d = Object.keys(u.f).filter(d => u.f[d].gal || u.f[d].reading).sort().pop() || (u.car && u.car.as_of); if (d && d > (g.last[u.project_id] || '')) g.last[u.project_id] = d; });
  live.forEach(u => { const a = [u.id, u.own, u.supplier, u.type, u.reg, u.first, u.gal, u.hrs, u.project_id]; u.gen ? g.gens.push(a.concat(u.last || 0)) : g.equip.push(a.concat(null)); });
  meta.projects.forEach(p => { if (p.poc_name) g.poc[p.id] = { name: p.poc_name, tel: p.poc_tel ? p.poc_tel.split(',').map(s => s.trim()).filter(Boolean) : [] }; });
  g.months = meta.year(M.month);
  const T = meta.transportMonth ? meta.transportMonth(M.month) : null; if (T) g.transport = T;
  const sites = meta.projects.filter(p => live.some(u => u.project_id === p.id && Object.keys(u.f).length)).map(p => siteFor(M, p, meta, unit, target));
  if (!sites.length) sites.push({ project: '', unit, target, machines: [], store: [], tools: [], control: {}, asOf: M.asOf });
  return { group: g, sites };
}
function siteFor(M, p, meta, unit, target) {
  const U = M.live.filter(u => u.project_id === p.id), last = U.flatMap(u => Object.keys(u.f)).sort().pop() || M.asOf, days = {}; for (let d = dn(M.month); d <= dn(last); d++) days[ds(d)] = [ds(d), '', null, 0];
  U.forEach(u => Object.values(u.f).forEach(f => { if (days[f.day]) days[f.day][3] += f.gal || 0; })); M.store.filter(s => s.project_id === p.id).forEach(s => { const d = days[s.day]; if (d) { d[1] = [d[1], s.note_no].filter(Boolean).join(', '); d[2] = (d[2] || 0) + s.gallons; } });
  return { kind: 'site', project: p.id, name: p.title, asOf: last, price: meta.price(M.month), unit, target, tools: [], control: {}, opening: M.months[p.id] ? num(M.months[p.id].opening_stock) : null, store: Object.values(days),
    machines: U.map(u => ({ row: u.id, gen: u.gen ? 1 : 0, own: u.own, sup: u.supplier, type: u.type, reg: u.reg, make: u.make, year: u.year, hired: u.on_hire, open: u.prev, hrs: u.hrs, d: Object.values(u.f).sort((a, b) => a.day < b.day ? -1 : 1).map(f => [f.day, f.gal || 0, f.reading, f.zone, f.time ? +f.time.slice(0, 2) * 60 + +f.time.slice(3, 5) : null]) })) };
}
/* five reporting weeks: the first runs Sunday to the next Sunday, the others Monday to Sunday, as in the site workbook */
function weeks(month) { let w2 = dn(month) + 1; while (new Date(w2 * 864e5).getUTCDay() !== 1) w2++; const last = dn(mEnd(month)); let s = w2 - 8; if (s + 35 < last) s = w2 - 1 <= dn(month) ? dn(month) : last - 35; if (s > dn(month)) s = dn(month); if (s + 35 < last) s = last - 35; return [[s, 8], [s + 8, 7], [s + 15, 7], [s + 22, 7], [s + 29, 7]].map(([a, n]) => Array.from({ length: n }, (_, i) => ds(a + i))); }
root.Model = { GAL, MON, build, calc, forCore, weeks, dn, ds, serial, mStart, mEnd, today, num, onSite };
if (typeof module !== 'undefined') module.exports = root.Model;
})(typeof window !== 'undefined' ? window : globalThis);
