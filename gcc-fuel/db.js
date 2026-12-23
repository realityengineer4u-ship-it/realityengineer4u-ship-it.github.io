/* Session, data loading, and an outbox that keeps entries safe on the phone until they reach the database. */
(function (root) {
'use strict';
const Mo = root.Model, URL_ = 'https://utigivvtxttfftkwlusg.supabase.co', KEY = 'sb_publishable_X_hKT-8773Ci8uhVtvmZ9Q_PFoIloMq';
const sb = root.supabase.createClient(URL_, KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'gcc-fuel-auth' } });
const ls = { get: k => { try { return JSON.parse(localStorage.getItem('gf:' + k)); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('gf:' + k, JSON.stringify(v)); return true; } catch { return false; } }, del: k => { try { localStorage.removeItem('gf:' + k); } catch { /* storage closed */ } } };
const D = { sb, ls, me: null, projects: [], types: [], prices: [], lists: {}, people: {}, serv: {}, months: {}, M: null, month: null, acts: {}, yr: {}, history: [], transport: [], q: [], fail: [], online: true, busy: false, on: () => {}, bad: () => {} };
const must = r => { if (r.error) throw r.error; return r.data; };
/* PostgREST returns at most 1000 rows a call, so long tables are read in pages */
const all = async (q, n = 1000) => { const out = []; for (let i = 0; ; i += n) { const d = must(await q().range(i, i + n - 1)); out.push(...d); if (d.length < n) return out; } };
const netErr = e => !navigator.onLine || /fetch|network|timeout|load failed|aborted/i.test(e && (e.message || e) || '') && !(e && e.code && /^[0-9A-Z]{5}$/.test(e.code));

D.fn = async body => { const { data: { session } } = await sb.auth.getSession(); const r = await fetch(URL_ + '/functions/v1/account', { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json', ...(session ? { Authorization: 'Bearer ' + session.access_token } : {}) }, body: JSON.stringify(body) }); return r.json(); };
D.start = async () => {
  const { data: { session } } = await sb.auth.getSession(); if (!session) return D.me = null;
  D.uid = session.user.id; D.q = ls.get('q:' + D.uid) || []; D.fail = ls.get('f:' + D.uid) || [];
  try { const m = must(await sb.from('members').select('*').eq('id', D.uid).maybeSingle()); D.me = m; if (!m) { await sb.auth.signOut(); return null; } ls.set('me', m); }
  catch (e) { if (!netErr(e)) throw e; D.online = false; const m = ls.get('me'); D.me = m && m.id === D.uid ? m : null; }
  return D.me;
};
D.refs = async () => {
  try {
    const [p, t, pr, l, pe, sv] = await Promise.all([sb.from('projects').select('*').order('id'), sb.from('types').select('*').order('sort'), sb.from('prices').select('*').order('month'), sb.from('lists').select('*'), sb.rpc('people'), sb.rpc('last_services')]);
    const R = { projects: must(p), types: must(t), prices: must(pr), lists: Object.fromEntries(must(l).map(x => [x.key, x.items])), people: Object.fromEntries(must(pe).map(x => [x.id, x.name])), serv: Object.fromEntries(must(sv).map(x => [x.unit_id, x])) };
    Object.assign(D, R); D.online = true; ls.set('refs:' + D.uid, R);
  } catch (e) { const R = ls.get('refs:' + D.uid); if (!netErr(e) || !R) throw e; Object.assign(D, R); D.online = false; }
};
const blank = () => ({ units: [], carried: [], fills: [], before: [], store: [], months: [], done: [] });
D.load = async (month, fresh) => {
  D.month = month; if (D.months[month] && !fresh) return build();
  try { const r = must(await sb.rpc('month_data', { m: month })); D.months[month] = r; D.online = true; if (month === Mo.mStart(Mo.today())) ls.set('m:' + D.uid, { month, r }); }
  catch (e) { if (!netErr(e)) throw e; D.online = false; const c = ls.get('m:' + D.uid); if (!D.months[month]) D.months[month] = c && c.month === month ? c.r : c ? { ...blank(), units: c.r.units } : blank(); }
  D.q.forEach(o => apply(o)); return build();
};
const build = () => { D.M = Mo.build(D.months[D.month], D.month); return D.M; };
D.rebuild = build;
D.year = async (y, fresh) => {
  if (D.yr[y] && !fresh) return D.yr[y];
  const [h, t, tr] = await Promise.all([sb.from('history').select('*').gte('month', y + '-01-01').lte('month', y + '-12-31').limit(1000), sb.rpc('year_totals', { y: +y }), sb.from('transport').select('*').gte('month', y + '-01-01').lte('month', y + '-12-31').limit(1000)]);
  return D.yr[y] = { history: must(h), totals: must(t), transport: must(tr) };
};
D.actions = async () => { const r = await all(() => sb.from('actions').select('*').like('id', '%@' + D.month.slice(0, 7)).order('id')); D.acts = Object.fromEntries(r.map(a => [a.id, a])); };

/* ---- outbox ---- */
const FI = { gallons: 2, reading: 3, reset: 4, at_time: 5, zone: 6, stage: 7, plot: 8, note: 9 };
function apply(o) {
  const mon = Mo.mStart(o.row.day), r = D.months[mon]; if (!r) return;
  if (o.t === 'fills') { let i = r.fills.findIndex(f => f[0] === o.row.unit_id && f[1] === o.row.day); if (o.op === 'del') { if (i >= 0) r.fills.splice(i, 1); return; } const a = [o.row.unit_id, o.row.day, null, null, false, null, '', '', '', '', D.uid, new Date().toISOString()]; Object.entries(FI).forEach(([k, n]) => a[n] = o.row[k] ?? (n > 5 ? '' : n === 4 ? false : null)); if (i >= 0) r.fills[i] = a; else r.fills.push(a); }
  if (o.t === 'store') { const i = r.store.findIndex(s => s.cid === o.row.cid); if (o.op === 'del') { if (i >= 0) r.store.splice(i, 1); } else if (i >= 0) Object.assign(r.store[i], o.row); else r.store.push({ ...o.row }); return; }
  if (o.t === 'day_done') { const i = r.done.findIndex(x => x.project_id === o.row.project_id && x.day === o.row.day); if (o.op === 'del') { if (i >= 0) r.done.splice(i, 1); } else if (i < 0) r.done.push({ ...o.row, by_user: D.uid, at: new Date().toISOString() }); }
}
const keep = () => { const ok = ls.set('q:' + D.uid, D.q); ls.set('f:' + D.uid, D.fail); if (!ok) D.bad('This phone has no storage left. Stay online until your entries are saved.'); };
D.put = o => { const i = D.q.findIndex(x => x.key === o.key && !x.sending); if (i >= 0) D.q[i] = o; else D.q.push(o); keep(); apply(o); build(); D.on(); D.flush(); };
D.flush = async () => {
  if (D.busy || !D.q.length || !D.uid) return; D.busy = true; D.on();
  try {
    while (D.q.length) {
      const o = D.q[0]; o.sending = true; let e = null;
      try {
        const T = sb.from(o.t), k = o.t === 'fills' ? { unit_id: o.row.unit_id, day: o.row.day } : o.t === 'store' ? { cid: o.row.cid } : { project_id: o.row.project_id, day: o.row.day };
        e = (o.op === 'del' ? await T.delete().match(k) : await T.upsert(o.row, { onConflict: Object.keys(k).join(',') })).error;
      } catch (x) { e = x; }
      if (e && (netErr(e) || e.status >= 500 || /JWT|token/i.test(e.message || ''))) { delete o.sending; D.online = navigator.onLine && !netErr(e); break; }
      D.q.shift(); D.online = true;
      if (e) { D.fail.push({ o, why: e.code === '42501' || /row-level/.test(e.message) ? 'You do not have permission to enter for this project.' : e.code === '23514' ? 'The number is outside the allowed range.' : e.message }); D.fail = D.fail.slice(-30); keep(); D.bad(D.fail[D.fail.length - 1].why); if (o.row.day) { const m = Mo.mStart(o.row.day); delete D.months[m]; if (m === D.month) await D.load(m, true); } }
      keep(); D.on();
    }
  } finally { D.busy = false; D.q.forEach(o => delete o.sending); D.on(); }
};
D.out = async () => { const u = D.uid; await sb.auth.signOut(); ['me', 'refs:' + u, 'm:' + u, 'q:' + u, 'f:' + u].forEach(ls.del); location.hash = ''; location.reload(); };
addEventListener('online', () => { D.online = true; D.on(); D.flush(); }); addEventListener('offline', () => { D.online = false; D.on(); }); setInterval(() => D.flush(), 20000);

/* ---- permissions and small lookups ---- */
D.admin = () => D.me && D.me.role === 'admin';
D.edits = p => D.me && (D.me.role === 'admin' || D.me.role === 'site' && (D.me.projects.includes('ALL') || D.me.projects.includes(p)));
D.fleet = () => D.me && (D.me.role === 'admin' || D.me.transport); D.fleetEdit = () => D.me && (D.me.role === 'admin' || D.me.role === 'site' && D.me.transport);
D.proj = id => D.projects.find(p => p.id === id) || { id, name: '', title: '', zones: [] };
D.type = n => D.types.find(t => t.name === n) || {}; D.price = m => { const p = D.prices.find(p => p.month === m) || D.prices.filter(p => p.month < m && p.site_gal).pop(); return p && p.site_gal ? +p.site_gal : null; };
D.closed = (p, m) => { const x = (D.months[m] || blank()).months.find(k => k.project_id === p); return !!(x && x.closed); };
D.must = must; D.all = all; D.netErr = netErr; root.D = D;
})(window);
