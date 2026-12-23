/* Shared helpers */
(function (root) {
'use strict';
const D = root.D, Mo = root.Model, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n0 = n => Math.round(n || 0).toLocaleString('en-US'), n1 = n => (+(+n || 0).toFixed(1)).toLocaleString('en-US'), n2 = n => (+(+n || 0).toFixed(2)).toLocaleString('en-US');
const aed = n => { const a = Math.abs(n); return 'AED ' + (a >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : a >= 1e4 ? n0(n / 1e3) + 'k' : n0(n)); };
const M3 = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'], M9 = ['January','February','March','April','May','June','July','August','September','October','November','December'], WD = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const dt = s => s ? +s.slice(8, 10) + ' ' + M3[+s.slice(5, 7) - 1] : '', dty = s => s ? dt(s) + ' ' + s.slice(0, 4) : '', wd = s => WD[new Date(s + 'T00:00:00Z').getUTCDay()], mon = s => M9[+s.slice(5, 7) - 1] + ' ' + s.slice(0, 4);
const when = t => { if (!t) return ''; const d = new Date(new Date(t).getTime() + 4 * 36e5).toISOString(); return dt(d) + ', ' + d.slice(11, 16); };
const cap = s => { s = String(s ?? '').toLowerCase(); return s.charAt(0).toUpperCase() + s.slice(1).replace('kva', 'kVA').replace(/ tm$/, ' TM'); }, ty = a => a.gen ? cap(a.type) + ' generator' : cap(a.type);
const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '0%', pname = p => { p = typeof p === 'string' ? D.proj(p) : p; const n = D.proj(p.id).name; return p.id + (n ? ' ' + n.split(' ').map(w => /^(CW|\d)/.test(w) ? w : cap(w)).join(' ') : ''); };
const opt = (v, l, c) => `<option value="${esc(v)}"${String(v) === String(c ?? '') ? ' selected' : ''}>${esc(l)}</option>`;
const say = (t, ms) => { const n = $('#note'); n.textContent = t; n.hidden = false; clearTimeout(say.t); say.t = setTimeout(() => n.hidden = true, ms || 6000); };
const seg = (k, o, v) => `<span class="seg">${o.map(([x, l]) => `<button data-seg="${k}" data-v="${x}" aria-pressed="${v === x}">${l}</button>`).join('')}</span>`;
const dlg = html => { const d = $('#dlg'); $('#dbody').innerHTML = '<div class="row" style="justify-content:flex-end"><button data-close>Close</button></div>' + html; if (!d.open) d.showModal(); d.scrollTop = 0; }, shut = () => { if ($('#dlg').open) $('#dlg').close(); };
const val = f => Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, String(v).trim()])), numOr = v => v === '' || v === undefined ? null : +v;
const why = e => e && e.code === '42501' ? 'You do not have permission for that.' : D.netErr(e) ? 'No connection. This change needs internet, so try again when you are online.' : e && e.code === '23505' ? 'That entry already exists.' : e && e.message || 'It did not work. Try again.';
const busy = async (b, fn) => { if (b && b.disabled) return; if (b) b.disabled = true; try { return await fn(); } catch (e) { say(why(e), 9000); } finally { if (b) b.disabled = false; } };
const down = (bytes, name, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: type || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };
const csv = (rows, name) => down('\ufeff' + rows.map(r => r.map(c => { let s = String(c ?? ''); if (/^[=+\-@\t]/.test(s) && isNaN(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\n'), name, 'text/csv');
const U = { proj: '', day: Mo.today(), q: '', f: '', mg: 'gal', uq: '', uf: 'on', at: '', ap: '', as: 'open', ashow: 40, unit: 'aed', tm: 'lph', sv: '', tq: '', kind: '', met: '', sort: 'gal', show: 60 };
const mine = () => D.projects.filter(p => p.active), pick = () => { const L = mine(), e = L.filter(p => D.edits(p.id)); if (!L.some(p => p.id === U.proj)) { const s = D.ls.get('proj'); U.proj = (L.find(p => p.id === s) || e[0] || L[0] || {}).id || ''; } return U.proj; };
const projSel = (id, c, all) => `<select id="${id}" aria-label="Project">${all ? opt('', 'All projects', c) : ''}${mine().map(p => opt(p.id, pname(p), c)).join('')}</select>`;
const tip = $('#tip');
document.addEventListener('pointermove', e => { const t = e.target.closest && e.target.closest('[data-t]'); if (!t) { tip.hidden = true; return; } tip.textContent = t.dataset.t; tip.hidden = false; const w = tip.offsetWidth, h = tip.offsetHeight; tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, e.clientX + 14)) + 'px'; tip.style.top = (e.clientY + h + 24 > innerHeight ? e.clientY - h - 12 : e.clientY + 16) + 'px'; });
document.addEventListener('scroll', () => tip.hidden = true, true);
root.X = { $, $$, esc, n0, n1, n2, aed, M3, M9, dt, dty, wd, mon, when, cap, ty, pct, pname, opt, say, seg, dlg, shut, val, numOr, why, busy, down, csv, U, mine, pick, projSel, V: {}, C: {}, H: {}, SUB: {} };
})(window);
