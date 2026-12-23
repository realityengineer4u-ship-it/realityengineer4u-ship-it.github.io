/* Sign-in, navigation and events */
(function (root) {
'use strict';
const D = root.D, Mo = root.Model, { $, $$, esc, say, dlg, shut, val, busy, U, V, C, H, SUB, pick } = root.X;
const TABS = () => [['enter', 'Enter'], ['month', 'Month'], ['units', 'Units'], ['service', 'Service'], ['overview', 'Overview'], ['projects', 'Projects'], ['actions', 'Follow-up'], ['types', 'Burn by type'], ['suppliers', 'Suppliers'], D.fleet() && ['transport', 'Transport'], ['tools', 'Tools'], D.admin() && ['reports', 'Excel reports'], D.admin() && ['admin', 'Admin']].filter(Boolean).sort((a, b) => D.admin() ? rank(a[0]) - rank(b[0]) : 0);
const rank = k => ['overview', 'projects', 'actions', 'enter', 'month', 'units', 'service', 'types', 'suppliers', 'transport', 'tools', 'reports', 'admin'].indexOf(k);
const view = () => { const h = location.hash.slice(1); return h.startsWith('p-') || TABS().some(t => t[0] === h) ? h : D.admin() || D.me.role === 'viewer' ? 'overview' : 'enter'; };
H.go = h => { if (location.hash === '#' + h) H.render(); else location.hash = h; };
let ro;
H.render = keep => {
  if (!D.M) return; const v = view(), base = v.startsWith('p-') ? 'projects' : v; $('#tabs').innerHTML = TABS().map(([k, l]) => `<a href="#${k}"${k === base ? ' aria-current="page"' : ''}>${l}</a>`).join('');
  try { $('#main').innerHTML = v.startsWith('p-') ? H.project(v.slice(2)) : V[v](); } catch (e) { console.error(e); $('#main').innerHTML = '<section class="band"><h1>This page did not open</h1><p>Reload the page. Your saved entries are safe.</p></section>'; }
  if (!keep) scrollTo(0, 0); const c = $('#tabs [aria-current]'), b = $('#tabs'); if (c) b.scrollLeft = c.offsetLeft - b.clientWidth / 2 + c.offsetWidth / 2;
  if (ro) ro.disconnect(); let w = 0; ro = new ResizeObserver(() => { const n = $('#main').clientWidth; if (n !== w) { w = n; H.draw(); } }); ro.observe($('#main'));
};
addEventListener('hashchange', () => { shut(); if (D.me && D.M) H.render(); });
D.bad = t => say(t, 12000);
D.on = () => { const n = D.q.length, b = $('#sync'); b.className = 'sync' + (n || !D.online || D.fail.length ? ' wait' : ''); b.textContent = D.fail.length ? `${D.fail.length} not accepted` : n ? D.online && D.busy ? 'Saving' : `${n} waiting` : D.online ? 'Saved' : 'Offline'; };
C.sync = async () => { const L = D.fail, uname = o => { const u = D.M && D.M.units.find(u => u.id === (o.row || {}).unit_id); return u ? u.reg : 'Store'; }; D.flush(); dlg(`<h2>${esc(D.me.name)}</h2><p class="dim">${esc(D.me.email)}</p><p style="margin-top:14px">${D.q.length ? `${D.q.length} entries are kept on this device and will be sent when the connection returns.` : 'Everything you entered is saved in the database.'}</p>${L.length ? `<h3 style="margin-top:20px">Not accepted</h3>${L.map(f => `<p style="border-top:1px solid var(--line);padding:8px 0">${esc(uname(f.o))}, ${esc(f.o.row.day || '')}: ${f.o.row.gallons ?? ''} gallons${f.o.row.reading ? ', meter ' + f.o.row.reading : ''}. ${esc(f.why)}</p>`).join('')}<button data-clearfail>Clear this list</button>` : ''}<h3 style="margin-top:26px">Change your password</h3><form class="form" data-form="pw"><label>New password<input type="password" name="password" autocomplete="new-password" minlength="8" maxlength="72" required></label><div style="align-self:end"><button>Change password</button></div></form><button data-out>${D.q.length ? 'Sign out and lose waiting entries' : 'Sign out'}</button>`); };
C.clearfail = () => { D.fail = []; D.ls.set('f:' + D.uid, []); D.on(); shut(); };
C.out = t => busy(t, async () => { if (D.q.length && !t.dataset.sure) { await D.flush(); if (D.q.length) { t.dataset.sure = 1; t.textContent = 'Press again to sign out'; return; } } await D.out(); });
SUB.pw = (f, b) => busy(b, async () => { D.must(await D.sb.auth.updateUser({ password: val(f).password })); shut(); say('Password changed.'); });

/* ---- gate ---- */
const gate = (mode, msg) => { $('#top').hidden = $('#nav').hidden = true; $('#main').innerHTML = `<div class="gate"><h1>GCC Fuel</h1><p class="dim" style="margin-top:8px">Diesel, meters and equipment for every project.</p>${mode === 'pending' ? `<h2 style="margin-top:28px">Waiting for approval</h2><p style="margin:10px 0 18px">The administrator needs to approve ${esc(D.me.email)} and choose your projects. Open this page again after that.</p><div class="row"><button class="go" data-again>Check again</button><button data-out>Sign out</button></div>` : mode === 'blocked' ? '<p style="margin:24px 0">This account is blocked. Ask the administrator.</p><button data-out>Sign out</button>' : mode === 'join' ? `<form class="form" data-form="join"><label>Full name<input name="name" autocomplete="name" required minlength="2" maxlength="120"></label><label>Email<input name="email" type="email" autocomplete="username" required></label><label>Mobile<input name="phone" type="tel" autocomplete="tel" maxlength="30"></label><label>Your project<input name="wanted" maxlength="120" placeholder="380 Ayala"></label><label>Choose a password<input name="password" type="password" autocomplete="new-password" required minlength="8" maxlength="72"></label><details><summary>I have a setup code</summary><label style="margin-top:10px">Setup code<input name="code" autocomplete="off" maxlength="60"></label></details><p class="warn" id="g-m" role="alert">${esc(msg || '')}</p><button class="go">Register</button></form><button class="lnk" data-gate="in">I already have an account</button>` : `<form class="form" data-form="signin"><label>Email<input name="email" type="email" autocomplete="username" required></label><label>Password<input name="password" type="password" autocomplete="current-password" required></label><p class="warn" id="g-m" role="alert">${esc(msg || '')}</p><button class="go">Sign in</button></form><button class="lnk" data-gate="join">Register a new account</button><p class="dim s" style="margin-top:22px">Forgot the password? The administrator can set a new one for you.</p>`}</div>`; };
C.gate = t => gate(t.dataset.gate); C.again = t => busy(t, boot);
const bad = t => { $('#g-m').textContent = t; };
SUB.signin = (f, b) => busy(b, async () => { const v = val(f), r = await D.sb.auth.signInWithPassword({ email: v.email.toLowerCase(), password: new FormData(f).get('password') }); if (r.error) return bad(D.netErr(r.error) ? 'No connection. Try again when you are online.' : /rate|many/i.test(r.error.message) ? 'Too many attempts. Wait a minute and try again.' : 'The email or password is not right.'); await boot(); });
SUB.join = (f, b) => busy(b, async () => { const v = val(f), pw = new FormData(f).get('password'), r = await D.fn({ action: 'signup', ...v, password: pw }); if (!r.ok) return bad({ email: 'Enter a valid email.', password: 'Use 8 to 72 characters for the password.', name: 'Enter your full name.', code: 'That setup code is not valid or was already used.', exists: 'This email is already registered. Sign in instead.', busy: 'Too many registrations at once. Try again in an hour.' }[r.why] || 'Registration did not work. Try again.'); const s = await D.sb.auth.signInWithPassword({ email: v.email.toLowerCase(), password: pw }); if (s.error) return gate('in', 'Registered. Sign in now.'); await boot(); });

async function boot() {
  try {
    const m = await D.start(); if (!m) return gate('in'); if (m.role === 'pending' || m.role === 'blocked') return gate(m.role);
    $('#main').innerHTML = '<p class="band dim">Loading entries</p>'; await D.refs(); await D.load(Mo.mStart(Mo.today())); try { await H.ready(); } catch (e) { if (!D.netErr(e)) throw e; }
    pick(); $('#top').hidden = $('#nav').hidden = false; $('#who').textContent = m.name; D.on(); H.render(); D.flush();
  } catch (e) { console.error(e); $('#main').innerHTML = `<section class="band"><h1>The system did not open</h1><p style="margin:10px 0 16px">${esc(root.X.why(e))}</p><div class="row"><button class="go" data-reload>Try again</button><button data-out>Sign out</button></div></section>`; }
}
C.reload = () => location.reload();
/* fresh figures when someone returns to the page, unless they are typing */
let seen = Date.now(); document.addEventListener('visibilitychange', async () => { if (document.visibilityState !== 'visible' || !D.M || Date.now() - seen < 12e4 || D.q.length || $('#dlg').open || /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return; seen = Date.now(); try { await D.load(D.month, true); await D.year(D.month.slice(0, 4), true); await D.actions(); H.render(true); } catch { /* keep what is on screen */ } });

document.addEventListener('click', e => {
  if (e.target === $('#dlg')) return shut(); const t = e.target.closest('button,[data-go],[data-met]'); if (!t) return; const d = t.dataset;
  if (d.close !== undefined) { shut(); if (SUB.after) { SUB.after = false; H.render(true); } return; } if (d.go) { shut(); return H.go(d.go); } if (d.met) { Object.assign(U, { at: { none: 'blind', bad: 'meter' }[d.met] || '', ap: '', as: 'open' }); return H.go(d.met === 'none' || d.met === 'bad' ? 'actions' : 'types'); }
  if (d.seg) { U[d.seg] = d.v; if (d.seg === 'adm') { SUB.members = SUB.aud = null; } return H.render(true); } for (const k in d) if (C[k]) { Promise.resolve(C[k](t)).catch(x => say(root.X.why(x))); return; }
});
$('#dlg').addEventListener('close', () => { if (SUB.after) { SUB.after = false; H.render(true); } });
document.addEventListener('submit', e => { const f = e.target.closest('[data-form]'); if (!f) return; e.preventDefault(); const k = f.dataset.form === 'veh' ? 'vehf' : f.dataset.form; SUB[k](f, e.submitter || f.querySelector('button.go,button')); });
const base = D.load; D.load = async (m, fresh) => { const ch = m !== D.month, r = await base(m, fresh); if (ch) { SUB.veh = null; try { await H.ready(); } catch { /* offline: totals of other months are missing */ } } return r; };
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
boot();
})(window);
