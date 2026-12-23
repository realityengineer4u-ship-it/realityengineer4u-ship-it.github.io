/* Site workbook: "<project> Diesel Report", 16 tabs, same layout as the original. */
(function (root) {
'use strict';
const XL = root.XL || require('./xl.js'), Mo = root.Model || require('./model.js'), { colS, colN } = XL, G = Mo.GAL, PM = "'P & M - DAILY REPORT'!", GD = "'GENERATOR - DAILY REPORT'!";
const LAB = ['FILLED DIESEL IN GALLON', 'FILLED DIESEL IN LITRES', 'TIME OF FILLING', 'CUMULATIVE HOUR READING', 'WORKING HOURS', 'CONSUMPTION (LITRES / HR)', 'STAGE', 'PLOT NUMBER'];
const tnum = v => { const s = String(v); return /^\d{1,15}$/.test(s) && !/^0\d/.test(s) ? +s : s; };
const COMMON = 'PROJECT - COMMON';
function make(fflate, tpl, M, p, meta) {
  const B = new XL.Book(tpl, fflate), all = M.live.filter(u => u.project_id === p.id), eq = all.filter(u => !u.gen), gn = all.filter(u => u.gen), W = Mo.weeks(M.month), end = M.end, ser = Mo.serial, price = meta.price(M.month) || 0;
  const last = all.flatMap(u => Object.values(u.f).filter(f => f.gal || f.reading).map(f => f.day).concat(u.car ? [u.car.as_of] : [])).sort().pop() || M.month, elapsed = Mo.dn(last) - Mo.dn(M.month) + 1, after = ser(last) + 1;
  const zones = (p.zones || []).filter(z => z !== COMMON).slice(0, 7).concat(COMMON), title = `${p.id} ${(p.title || p.name || '').trim()}`.trim(), days = []; for (let d = Mo.dn(M.month); d <= Mo.dn(end); d++) days.push(Mo.ds(d));
  const mt = meta.types.filter(t => !t.gen), gt = meta.types.filter(t => t.gen); const extra = (L, us, gen) => { us.forEach(u => { if (u.type && !L.some(t => t.name === u.type)) L.push({ name: u.type, gen }); }); return L; }; extra(mt, eq, false); extra(gt, gn, true);

  /* Ref */
  const R = B.sheet('Ref'), rowOf = {}; const rows = []; R.tpl.forEach((v, k) => rows.push([k, v.c.get(14) && v.c.get(14).v])); R.keep(2);
  const names = meta.toolNames || []; R.set('A1', 1).set('B1', 'DIESEL/GALLON').set('C1', price).set('E2', 'OPTIMUM FE (L/HR)', 'D2'); let r = 3; const mg = [];
  const head = (t, like) => { R.like(r, like); R.set('A' + r, t); mg.push(`A${r}:D${r}`); r++; };
  const list = (L, like, tag) => { const a = r; L.forEach((t, i) => { R.like(r, like); R.set('A' + r, i + 1).set('B' + r, t.name).set('C' + r, t.rate_site ? +t.rate_site : null).set('D' + r, t.rate_site ? `=C${r}/4.28` : 0).set('E' + r, t.optimum ? +t.optimum : null); rowOf[tag + t.name] = r; r++; }); return [a, r - 1]; };
  head('PLANT & MACHINERY(DO NOT EDIT UNIT RATE)', 3); const rm = list(mt, 5, 'm'); head('GENERATOR(DO NOT EDIT UNIT RATE)', 30); const rg = list(gt, 32, 'g'); ['Tank 01', 'Tank 02', 'Tank 03'].forEach(t => { R.like(r, 42); R.set('B' + r, t); r++; }); r += 2; const rz = r; zones.forEach(z => { R.like(r, 48); R.set('B' + r, z); r++; }); const rze = r - 1; R.merges(mg);
  names.forEach((n, i) => R.set('N' + (3 + i), n));

  /* the two daily sheets */
  const daily = (name, us, o) => {
    const S = B.sheet(name), n = Math.max(us.length, 1), x = c => colS(colN(c) + o), zc = ['L', 'V', 'AE', 'AN', 'AW'].map(x), sc = ['U', 'AD', 'AM', 'AV', 'BE'].map(x), wc = [['M', 8], ['W', 7], ['AF', 7], ['AO', 7], ['AX', 7]].map(([c, k]) => Array.from({ length: k }, (_, i) => colS(colN(c) + o + i))), lab = x('J'), prev = x('K'), rem = x('BF'), tot = x('BG'), at = {}, sty = c => c;
    const first = 3, lastR = 2 + 8 * n, T = lastR + 1; S.keep(2); S.set('C1', o ? `DIESEL REPORT FOR GENERATOR CONSTRUCTION OF ${title}` : `DIESEL REPORT FOR PLANT & MACHINERY CONSTRUCTION OF ${title}`);
    W.forEach((w, k) => w.forEach((d, i) => { S.set(wc[k][i] + 2, ser(d)); at[d] = wc[k][i]; }));
    const cols = W.flatMap((w, k) => w.map((d, i) => [d, wc[k][i], k]));
    for (let u = 0; u < n; u++) {
      const q = us[u], a = first + 8 * u; for (let i = 0; i < 8; i++) { S.like(a + i, 3 + i); S.set(lab + (a + i), LAB[i]); }
      S.set('A' + a, u + 1); if (!q) continue;
      const left = o ? [q.own, q.supplier, 'GENERATOR', q.type, tnum(q.reg), q.year, q.make, q.on_hire && ser(q.on_hire), q.off_hire && ser(q.off_hire)] : [q.own, q.supplier, q.type, tnum(q.reg), q.year, q.make, q.on_hire && ser(q.on_hire), q.off_hire && ser(q.off_hire)];
      left.forEach((v, j) => { const c = colS(2 + j); S.set(c + a, v); if (v !== null && v !== undefined && v !== '') for (let i = 1; i < 8; i++) S.set(c + (a + i), `=${c}${a}`); });
      let z0 = q.bef && q.bef.zone || '';
      W.forEach((w, k) => { const by = {}; w.forEach(d => { const f = q.f[d]; if (f && f.zone) by[f.zone] = (by[f.zone] || 0) + (f.gal || .001); }); const z = Object.keys(by).sort((m, l) => by[l] - by[m])[0] || z0 || COMMON; z0 = z; const here = w[0] <= last && w[w.length - 1] >= M.month && Mo.onSite(q, w[0], w[w.length - 1]); if (here) { S.set(zc[k] + a, zones.includes(z) ? z : COMMON); for (let i = 1; i < 8; i++) S.set(zc[k] + (a + i), `=${zc[k]}${a}`); } });
      if (q.car) { S.set(prev + a, +q.car.gallons); S.set(prev + (a + 1), `=${prev}${a}*${G}`); if (+q.car.hours) S.set(prev + (a + 4), +q.car.hours); S.set(rem + a, 'BROUGHT FORWARD TO ' + q.car.as_of.split('-').reverse().join('-')); }
      if (q.prev !== null) S.set(prev + (a + 3), q.prev);
      let pc = q.prev !== null ? prev : null;
      cols.forEach(([d, c]) => { const f = d >= M.month && d <= end ? q.f[d] : null; S.set(c + (a + 1), `=${c}${a}*${G}`);
        if (f) { if (f.gal !== null) S.set(c + a, f.gal); if (f.time) S.set(c + (a + 2), (+f.time.slice(0, 2) * 60 + +f.time.slice(3, 5)) / 1440); if (f.reading !== null) S.set(c + (a + 3), f.reading); if (f.stage) S.set(c + (a + 6), f.stage); if (f.plot) S.set(c + (a + 7), tnum(f.plot)); }
        if (f && f.reading !== null) { S.set(c + (a + 4), pc && !f.reset ? `=${c}${a + 3}-${pc}${a + 3}` : 'no reading'); pc = c; } else S.set(c + (a + 4), 'no reading');
        S.set(c + (a + 5), f && f.hrs > 0 && f.gal ? `=IFERROR(${c}${a + 1}/${c}${a + 4},"")` : null); });
      W.forEach((w, k) => { const c = wc[k], g = i => `${c[0]}${a + i}:${c[c.length - 1]}${a + i}`; S.set(sc[k] + a, `=SUM(${g(0)})`); S.set(sc[k] + (a + 1), `=SUM(${g(1)})`); S.set(sc[k] + (a + 4), `=SUM(${g(4)})`); S.set(sc[k] + (a + 5), `=IFERROR(${sc[k]}${a + 1}/${sc[k]}${a + 4},"No Value")`); });
      const sum = i => '=' + [q.car ? prev : null, ...sc].filter(Boolean).map(c => c + (a + i)).join('+'); S.set(tot + a, sum(0)); S.set(tot + (a + 1), sum(1)); S.set(tot + (a + 3), '=MAX(' + [prev + (a + 3), ...wc.map(c => `${c[0]}${a + 3}:${c[c.length - 1]}${a + 3}`)].join(',') + ')'); S.set(tot + (a + 4), sum(4).replace(prev + (a + 4), +((q.car || {}).hours || 0) ? prev + (a + 4) : '0')); S.set(tot + (a + 5), `=IFERROR(${tot}${a + 1}/${tot}${a + 4},"MISSING VALUE")`);
    }
    const t0 = o ? 75 : 171; S.like(T, t0); S.like(T + 1, t0 + 1); S.set(lab + T, LAB[0]); S.set(lab + (T + 1), LAB[1]); [prev, ...cols.map(c => c[1]), ...sc, tot].forEach(c => { S.set(c + T, `=SUMIFS(${c}$${first}:${c}$${lastR},$${lab}$${first}:$${lab}$${lastR},$${lab}${T})`); S.set(c + (T + 1), `=${c}${T}*${G}`); });
    const m = [o ? 'C1:K1' : 'C1:J1']; for (let u = 0; u < n; u++) m.push(`A${first + 8 * u}:A${first + 8 * u + 7}`); if (!o) m.push(`B${T}:H${T}`, `B${T + 1}:H${T + 1}`); S.merges(m);
    const seq = i => Array.from({ length: n }, (_, u) => first + 8 * u + i), dv = (cs, i, f) => `<dataValidation type="list" allowBlank="1" sqref="${seq(i).flatMap(k => cs.map(c => c.includes(':') ? c.split(':').map(y => y + k).join(':') : c + k)).join(' ')}"><formula1>${f}</formula1></dataValidation>`;
    const v = [dv([o ? 'E' : 'D'], 0, o ? `Ref!$B$${rg[0]}:$B$${rg[1]}` : `Ref!$B$${rm[0]}:$B$${rm[1]}`), dv(wc.map(c => c[0] + ':' + c[c.length - 1]), 6, '&quot;SUBSTRUCTURE,SUPERSTRUCTURE,FINISHES,EXTERNAL WORKS,GENERAL SUPPORT,EXTERNAL SUBCONTRACTOR SUPPORT,MOBILISATION,DEMOBILISATION&quot;'), dv(zc, 0, `Ref!$B$${rz}:$B$${rze}`)];
    S.tailSub(/<dataValidations[\s\S]*?<\/dataValidations>/, `<dataValidations count="${v.length}">${v.join('')}</dataValidations>`).tailSub(/(<conditionalFormatting[\s\S]*<\/conditionalFormatting>)/, `<conditionalFormatting sqref="A3:${tot}${lastR}"><cfRule type="cellIs" dxfId="1" priority="1" operator="lessThan"><formula>0</formula></cfRule></conditionalFormatting>`);
    return { first, lastR, T, at, zc, sc, wc, lab, tot, S };
  };
  const E = daily('P & M - DAILY REPORT', eq, 0), N = daily('GENERATOR - DAILY REPORT', gn, 1), eqR = i => 3 + 8 * i;

  /* zone sheets */
  const zone = (name, D, sh, L, gen) => {
    const S = B.sheet(name), o = gen ? 1 : 0, c0 = gen ? 5 : 4, tcol = gen ? 'E' : 'D', tag = gen ? 'g' : 'm', totals = [], mgs = S.tail.match(/ref="([^"]*)"/g).map(m => m.slice(5, -1)).filter(m => +/\d+/.exec(m)[0] <= 3), full = gen ? L.map(t => t.name).concat('Tank 01', 'Tank 02', 'Tank 03') : L.map(t => t.name); let r = 5; S.keep(4);
    const RG = c => `${sh}$${c}$${D.first}:$${c}$${D.lastR}`; S.set(gen ? 'E1' : 'D1', gen ? `DIESEL REPORT FOR GENERATORS CONSTRUCTION OF ${title}` : `DIESEL REPORT FOR PLANT & MACHINERY CONSTRUCTION OF ${title}`); S.set(gen ? 'A1' : 'C1', null);
    zones.forEach((z, zi) => { const a = r; full.forEach((t, i) => { S.like(r, i ? 6 : 5); S.set('A' + r, i + 1).set('B' + r, `=Ref!$B$${rz + zi}`).set('C' + r, rowOf[tag + t] ? `=Ref!$B$${rowOf[tag + t]}` : t); if (gen) S.set('D' + r, 'GENERATOR');
        const L7 = [[], [], []]; for (let k = 0; k < 5; k++) { const c = j => colS(c0 + 7 * k + j), sf = h => `=SUMIFS(${RG(D.sc[k])},${RG(D.zc[k])},$B${r},${RG(tcol)},$C${r},${RG(D.lab)},${h})`; S.set(c(0) + r, `=COUNTIFS(${RG(tcol)},$C${r},${RG(D.zc[k])},$B${r})/8`).set(c(1) + r, rowOf[tag + t] ? `=${c(0)}${r}*Ref!$D$${rowOf[tag + t]}` : 0).set(c(2) + r, sf('"FILLED DIESEL IN GALLON"')).set(c(3) + r, `=${c(2)}${r}*${G}`).set(c(4) + r, `=${c(2)}${r}*Ref!$C$1`).set(c(5) + r, sf('"WORKING HOURS"')).set(c(6) + r, `=IF(AND(${c(3)}${r}=0,${c(5)}${r}=0),0,IFERROR(${c(3)}${r}/${c(5)}${r},"no working hour"))`); L7[0].push(c(3) + r); L7[1].push(c(5) + r); }
        S.set(colS(c0 + 35) + r, '=' + L7[0].join('+')).set(colS(c0 + 36) + r, `=IFERROR(${colS(c0 + 35)}${r}/(${L7[1].join('+')}),"")`); r++; });
      S.like(r, gen ? 18 : 27); S.set('A' + r, z + ' - WEEKLY TOTAL'); for (let k = 0; k < 5; k++) [1, 2, 3, 4].forEach(j => { const c = colS(c0 + 7 * k + j); S.set(c + r, `=SUM(${c}${a}:${c}${r - 1})`); }); { const c = colS(c0 + 35); S.set(c + r, `=SUM(${c}${a}:${c}${r - 1})`); } mgs.push(`A${r}:${gen ? 'D' : 'C'}${r}`); totals.push(r); r++; });
    S.merges(mgs); return totals;
  };
  const zt = zone('P&M ZONE WISE SUMMARY', E, PM, mt, false), gz = zone('GEN ZONE WISE SUMMARY', N, GD, gt, true);

  /* grand summary: eight zone lines, as in the original */
  { const S = B.sheet('GRAND SUMMARY'); S.keep(36); S.set('C1', `DIESEL REPORT FOR PLANT & MACHINERY CONSTRUCTION OF ${title}`).set('A5', 'GRAND SUMMARY (PLANT AND MACHINERY & GENERATOR)').set('A16', 'PLANT & MACHINERY').set('X16', 'P&M').set('A27', 'GENERATOR').set('X27', 'GENERATOR').set('Z6', null);
    const wk = [3, 7, 11, 15, 19]; [[6, null], [17, zt], [28, gz]].forEach(([a, t]) => { for (let i = 0; i < 8; i++) { const q = a + i, zi = i === 7 ? zones.length - 1 : i < zones.length - 1 ? i : -1; S.set('A' + q, i + 1).set('B' + q, zi < 0 ? null : zones[zi]); wk.forEach((c, k) => [0, 1, 2, 3].forEach(j => { const L = colS(c + j); S.set(L + q, t ? (zi < 0 ? 0 : `='${t === zt ? 'P&M' : 'GEN'} ZONE WISE SUMMARY'!${colS((t === zt ? 5 : 6) + 7 * k + j)}${t[zi]}`) : `=${L}${17 + i}+${L}${28 + i}`); }));
        S.set('W' + q, '=' + wk.map(c => colS(c) + q).join('+')).set('X' + q, '=' + wk.map(c => colS(c + 1) + q).join('+')).set('Y' + q, '=' + wk.map(c => colS(c + 3) + q).join('+')); }
      S.set('A' + (a + 8), 'TOTAL'); for (let c = 3; c <= 25; c++) S.set(colS(c) + (a + 8), `=SUM(${colS(c)}${a}:${colS(c)}${a + 7})`); });
    const bf = all.reduce((s, u) => s + (u.car ? +u.car.gallons : 0), 0); if (bf) S.set('Z14', `Brought forward from before the system: ${+bf.toFixed(1)} gallons, not split by week or zone`); }

  /* store */
  { const S = B.sheet('STORE FUEL ISSUED'), st = M.store.filter(s => s.project_id === p.id), op = M.months[p.id] ? Mo.num(M.months[p.id].opening_stock) : null, zero = eq.concat(gn).filter(u => !u.gal); S.keep(1); let r = 2;
    days.forEach(d => { const s = st.filter(x => x.day === d); S.like(r, 4); const notes = s.map(x => x.note_no).filter(Boolean); S.set('A' + r, ser(d)).set('B' + r, notes.length === 1 ? tnum(notes[0]) : notes.join(' , ')).set('C' + r, s.length ? s.reduce((a, x) => a + x.gallons, 0) : null).set('D' + r, `=${PM}${E.at[d]}${E.T}`).set('E' + r, `=${GD}${N.at[d]}${N.T}`).set('F' + r, `=SUM(D${r}:E${r})`).set('G' + r, s.length ? `=C${r}-F${r}` : null); r++; });
    S.like(r, 33); ['C', 'D', 'E', 'F'].forEach(c => S.set(c + r, `=SUM(${c}2:${c}${r - 1})`)); S.set('G' + r, `=C${r}-F${r}`); if (op !== null) S.set('H3', op).set('I3', 'Opening stock').set('H4', `=G${r}`).set('I4', 'Drawn less filled').set('H5', '=H3+H4').set('I5', 'Total Balance Diesel');
    S.set('K1', `NO FUEL FILLED - ${zero.length} CONFIRM IF NEEDED`); zero.slice(0, 60).forEach((u, i) => S.set('K' + (2 + i), u.supplier).set('L' + (2 + i), u.gen ? 'GENERATOR ' + u.type : u.type).set('M' + (2 + i), tnum(u.reg))); }

  /* tools */
  { const S = B.sheet('MINOR TOOLS TACKLES'); S.keep(1); (meta.tools || []).filter(t => t.project_id === p.id).forEach((t, i) => { const r = 2 + i; S.like(r, Math.min(r, 20)); [t.name, tnum(t.serial), t.code, t.received ? ser(t.received) : null, t.status, tnum(p.id), t.place, t.condition, t.ref, t.stv, t.remark].forEach((v, j) => S.set(colS(1 + j) + r, v)); }); }

  /* use */
  { const S = B.sheet('UTILIZATION'); S.keep(1); eq.forEach((u, i) => { const r = 2 + i, a = eqR(i); S.like(r, 5); S.set('A' + r, u.own).set('B' + r, u.supplier).set('C' + r, u.type).set('D' + r, tnum(u.reg)).set('E' + r, u.first ? ser(u.first) : null).set('F' + r, `=${PM}BG${a}`).set('G' + r, `=${PM}BG${a + 4}`).set('H' + r, u.first ? `=${after}-E${r}` : 0).set('I' + r, `=IFERROR(G${r}/(10*H${r}),0)`); });
    eq.filter(u => u.first && u.hrs > 0 && u.hrs / (10 * (after - ser(u.first))) < .35).forEach((u, i) => { const r = 2 + i, k = 2 + eq.indexOf(u); if (!S.rows.get(r)) S.like(r, 5); 'ABCDEFGHI'.split('').forEach((c, j) => S.set(colS(11 + j) + r, `=${c}${k}`, c + 5)); }); }

  /* daily cost */
  const cost = (name, us, D, sh, gen) => { const S = B.sheet(name); S.keep(4); const n = us.length, e = 4 + Math.max(n, 1); us.forEach((u, i) => { const r = 5 + i, a = eqR(i); S.like(r, 5); S.row(r, 1, gen ? ['GENERATOR', u.type, tnum(u.reg)] : [u.own === 'GCC' ? 'GCC' : u.supplier || 'HIRE', u.type, tnum(u.reg)]); S.set('D' + r, `=${sh}${D.tot}${a}`); days.forEach((d, j) => S.set(colS(5 + j) + r, `=${sh}${D.at[d]}${a}`)); });
    S.set('D1', `=SUM(D5:D${e})`).set('D2', '=D1*Ref!$C$1').set('B2', `=D2/${elapsed}`); for (let j = 0; j < 31; j++) { const c = colS(5 + j), d = days[j]; S.set(c + 1, d ? `=SUM(${c}5:${c}${e})` : null).set(c + 2, d ? `=${c}1*${c}3` : null).set(c + 3, d ? price : null).set(c + 4, d ? ser(d) : null); } S.tailSub(/sqref="E5:AI\d+"/, `sqref="E5:AI${e}"`); };
  cost('EQUIPMENT DAILY COST', eq, E, PM, false); cost('GENERATORS DAILY COST', gn, N, GD, true);

  /* service and head-office feed */
  { const S = B.sheet('SERVICE DUE'); S.keep(1); const own = eq.map((u, i) => [u, i]).filter(x => x[0].own === 'GCC'), g = gn.map((u, i) => [u, i]).filter(x => x[0].own === 'GCC'), no = eq.filter(u => u.gal > 0 && !u.hrs); own.forEach(([u, i], k) => S.set('A' + (2 + k), u.type).set('B' + (2 + k), tnum(u.reg)).set('C' + (2 + k), `=${PM}BG${eqR(i) + 4}`)); g.forEach(([u, i], k) => S.set('E' + (2 + k), 'GENERATOR').set('F' + (2 + k), u.type).set('G' + (2 + k), tnum(u.reg)).set('H' + (2 + k), `=${GD}BH${eqR(i) + 3}`).set('I' + (2 + k), `=${GD}BH${eqR(i) + 4}`)); no.filter(u => u.own === 'GCC').forEach((u, k) => S.set('K' + (2 + k), u.type).set('L' + (2 + k), tnum(u.reg))); no.filter(u => u.own !== 'GCC').forEach((u, k) => S.set('N' + (2 + k), u.supplier).set('O' + (2 + k), u.type).set('P' + (2 + k), tnum(u.reg)));
    const A = B.sheet('ALL_GEN'); A.keep(1); gn.forEach((u, i) => { const r = 2 + i, a = eqR(i); A.like(r, 2); A.row(r, 1, [u.own, u.supplier, 'GENERATOR', u.type, tnum(u.reg)]); A.set('F' + r, u.first ? ser(u.first) : null).set('G' + r, `=${GD}BH${a + 3}`).set('H' + r, `=${GD}BH${a + 4}`).set('I' + r, `=${GD}BH${a}`).set('J' + r, u.first ? `=H${r}/(20*(${after}-F${r}))` : 0); }); }

  /* workings, overview and one-type page */
  const S = B.sheet('calcy'); S.keep(0); S.like(1, 1).like(2, 2).like(3, 3); S.set('A1', 'DATE').set('A2', 'P&M').set('A3', 'GENERATOR'); days.forEach((d, j) => { const c = colS(2 + j); S.set(c + 1, ser(d)).styleOf(c + 1, ['STORE FUEL ISSUED', 'A4']).set(c + 2, `=${PM}${E.at[d]}${E.T}`).set(c + 3, `=${GD}${N.at[d]}${N.T}`); });
  const rng = (sh, c, D) => `${sh}$${c}$3:$${c}$${D.lastR}`; const kva = ['125 KVA', '100 KVA', '80 KVA', '60 KVA', '50 KVA', '30 KVA']; S.row(6, 1, ['GENERATOR', 'FILLED DIESEL IN GALLON', 'COUNT', 'Per generator', 'Per day', null, 'WORKING HOURS', 'G/ Hr', 'Daily hours (Avg)']); kva.forEach((k, i) => { const r = 7 + i, s = h => `=SUMIFS(${rng(GD, 'BH', N)},${rng(GD, 'E', N)},A${r},${rng(GD, 'K', N)},"${h}")`; S.set('A' + r, k).set('B' + r, s(LAB[0])).set('C' + r, `=COUNTIFS(${rng(GD, 'E', N)},A${r})/8`).set('D' + r, `=IFERROR(B${r}/C${r},"")`).set('E' + r, `=B${r}/${elapsed}`).set('G' + r, s(LAB[4])).set('H' + r, `=IFERROR(B${r}/G${r},"")`).set('I' + r, `=IFERROR((G${r}/C${r})/${elapsed},"")`); });
  const ut = [...new Set(eq.map(u => u.type))], ug = [...new Set(gn.map(u => u.type))]; S.row(18, 1, ['Equipment Type', 'GCC', 'HIRE', 'TOTAL', 'FILLED DIESEL IN GALLON', 'FILLED DIESEL IN LITRES', 'WORKING HOURS', 'L/Hr', 'Avg per unit', 'Per unit perday', null, 'GENERATOR', 'FILLED DIESEL IN LITRES', 'WORKING HOURS', 'GCC', 'HIRE', 'TOTAL COUNT', 'Per generator', 'Per day Avg', 'AVG PER GEN/ PER DAY', 'L/ Hr', 'Daily hours (Avg)']);
  const tb = 19 + Math.max(ut.length, ug.length, 14) + 1, Zr = tb, Ir = Zr + 13;
  ut.forEach((t, i) => { const r = 19 + i, s = h => `=SUMIFS(${rng(PM, 'BG', E)},${rng(PM, 'D', E)},$A${r},${rng(PM, 'J', E)},"${h}")`, n = h => `=COUNTIFS(${rng(PM, 'D', E)},$A${r},${rng(PM, 'B', E)},"${h}")/8`; S.set('A' + r, t).set('B' + r, n('GCC')).set('C' + r, n('HIRE')).set('D' + r, `=SUM(B${r}:C${r})`).set('E' + r, s(LAB[0])).set('F' + r, s(LAB[1])).set('G' + r, s(LAB[4])).set('H' + r, `=IFERROR(F${r}/G${r},"")`).set('I' + r, `=IFERROR(G${r}/D${r},"")`).set('J' + r, `=IFERROR(I${r}/${elapsed},"")`); });
  ug.forEach((t, i) => { const r = 19 + i, s = h => `=SUMIFS(${rng(GD, 'BH', N)},${rng(GD, 'E', N)},$L${r},${rng(GD, 'K', N)},"${h}")`, n = h => `=COUNTIFS(${rng(GD, 'E', N)},$L${r},${rng(GD, 'B', N)},"${h}")/8`; S.set('L' + r, t).set('M' + r, s(LAB[1])).set('N' + r, s(LAB[4])).set('O' + r, n('GCC')).set('P' + r, n('HIRE')).set('Q' + r, `=SUM(O${r}:P${r})`).set('R' + r, `=IFERROR(M${r}/Q${r},"")`).set('S' + r, `=M${r}/${elapsed}`).set('T' + r, `=IFERROR(R${r}/${elapsed},"")`).set('U' + r, `=IFERROR(M${r}/N${r},"")`).set('V' + r, `=IFERROR((N${r}/Q${r})/${elapsed},"")`); });
  S.row(Zr, 1, [LAB[0], 'WK1', 'WK2', 'WK3', 'WK4', 'WK5']); for (let i = 0; i < 8; i++) { const r = Zr + 1 + i, z = i < zones.length ? zones[i] : null; if (!z) continue; S.set('A' + r, z); N.sc.forEach((c, k) => S.set(colS(2 + k) + r, `=SUMIFS(${rng(GD, c, N)},${rng(GD, N.zc[k], N)},$A${r},${rng(GD, 'K', N)},$A$${Zr})`)); }
  for (let k = 0; k < 5; k++) S.set(colS(2 + k) + (Zr + 9), `=SUM(${colS(2 + k)}${Zr + 1}:${colS(2 + k)}${Zr + 8})`);
  const cnt = {}; eq.forEach(u => { if (u.hrs > 0) cnt[u.type] = (cnt[u.type] || 0) + 1; }); const pick = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0] || ut[0] || '', one = eq.map((u, i) => [u, i]).filter(x => x[0].type === pick); S.set('A' + Ir, 'By Individual equipment type').row(Ir + 1, 1, ['REG NO', 'SUPPLIER', 'WORKING HOURS', LAB[1], 'L/Hr', 'Site Avg', 'Optimum FE', 'Utilisation']); const I0 = Ir + 2, I1 = I0 + Math.max(one.length, 1) - 1;
  one.forEach(([u, i], k) => { const r = I0 + k, a = eqR(i); S.set('A' + r, String(u.reg)).set('B' + r, u.supplier).set('C' + r, `=${PM}BG${a + 4}`).set('D' + r, `=${PM}BG${a + 1}`).set('E' + r, `=IFERROR(D${r}/C${r},"")`).set('F' + r, `=IFERROR(AVERAGE(E$${I0}:E$${I1}),"")`).set('G' + r, rowOf['m' + pick] ? `=Ref!$E$${rowOf['m' + pick]}` : null).set('H' + r, `=UTILIZATION!I${2 + i}`); }); ut.forEach((t, i) => S.set('AG' + (1 + i), t));
  B.chart(3, x => { let k = 35; x = x.replace(/calcy!\$([A-F])\$34:\$([A-F])\$34/g, `calcy!$$$1$$${Zr}:$$$2$$${Zr}`); for (k = 41; k >= 35; k--) x = x.split('$' + k).join('$@' + (Zr + 1 + k - 35)); x = x.replace(/\$@/g, '$'); const ss = [...x.matchAll(/<c:ser>[\s\S]*?<\/c:ser>/g)].map(m => m[0]); if (ss.length === 7) { const l = ss[6], c = l.replace(/<c:idx val="\d+"\/>/, '<c:idx val="7"/>').replace(/<c:order val="\d+"\/>/, '<c:order val="7"/>').split('$' + (Zr + 7)).join('$' + (Zr + 8)); x = x.replace(l, l + c.replace(/<c:extLst>[\s\S]*?<\/c:extLst>/, '')); } return x; });
  B.chart(4, x => x.replace(/\$([A-G])\$47:\$\1\$48/g, `$$$1$$${Ir + 1}`).replace(/\$([A-G])\$49:\$\1\$64/g, `$$$1$$${I0}:$$$1$$${I1}`));
  { const O = B.sheet('OVERVIEW'), f = `"#,##0.00"`; O.keep(0); O.set('A19', `="P&M - "&TEXT('GRAND SUMMARY'!X25,${f})&" gallons"`).set('A20', `="GENERATOR - "&TEXT('GRAND SUMMARY'!X36,${f})&" gallons"`).set('K2', `="TOTAL COST - "&TEXT('GRAND SUMMARY'!Y14,${f})&" AED"`).set('A31', `="P&M COST - "&TEXT('GRAND SUMMARY'!Y25,${f})&" AED"`).set('A32', `="GENERATOR COST - "&TEXT('GRAND SUMMARY'!Y36,${f})&" AED"`).set('A35', 'GENERATOR').set('A36', LAB[0]).set('A37', 'COUNT'); kva.forEach((k, i) => O.set(colS(2 + i) + 35, k).set(colS(2 + i) + 36, `=calcy!B${7 + i}`).set(colS(2 + i) + 37, `=calcy!C${7 + i}`));
    const Q = B.sheet('EQUIPMENTS'); Q.keep(0); Q.set('A1', pick).row(2, 1, ['REG NO', 'SUPPLIER', 'WORKING HOURS', LAB[1], 'L/Hr', 'Utilisation']); one.slice(0, 18).forEach((x, k) => ['A', 'B', 'C', 'D', 'E', 'H'].forEach((c, j) => Q.set(colS(1 + j) + (3 + k), `=calcy!${c}${I0 + k}`))); Q.row(23, 1, ['Equipment Type', 'GCC', 'HIRE', 'TOTAL']); ut.forEach((t, k) => ['A', 'B', 'C', 'D'].forEach((c, j) => Q.set(colS(1 + j) + (24 + k), `=calcy!${c}${19 + k}`)));
    Q.row(23, 7, ['LOW UTILISATION (< 35%)', 'REG NO', 'WORKING HOURS', 'UTILISATION']); const low = eq.map((u, i) => [u, i]).filter(([u]) => u.first && u.hrs > 0 && u.hrs / (10 * (after - ser(u.first))) < .35); low.forEach(([u, i], k) => Q.set('G' + (24 + k), u.supplier || u.own).set('H' + (24 + k), tnum(u.reg)).set('I' + (24 + k), `=UTILIZATION!G${2 + i}`).set('J' + (24 + k), `=UTILIZATION!I${2 + i}`)); Q.tailSub(/calcy!\$AG:\$AG/g, `calcy!$AG$1:$AG$${Math.max(ut.length, 1)}`); }
  B.chart(1, x => x.replace(/\$AF\$/g, `$${colS(1 + days.length)}$`));
  return B;
}
const fileName = (p, month) => `${p.id} Diesel Report ${Mo.MON[+month.slice(5, 7) - 1]}-${month.slice(2, 4)} ${(p.title || p.name || '').replace(/[^A-Za-z0-9 ]/g, '').trim()}`.trim().replace(/ +/g, ' ') + '.xlsx';
root.ReportSite = { make, fileName };
if (typeof module !== 'undefined') module.exports = root.ReportSite;
})(typeof window !== 'undefined' ? window : globalThis);
