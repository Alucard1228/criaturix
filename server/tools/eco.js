// Calcula la tabla de economía (solo medianas y totales, sin datos de jugadores) a partir de la consulta de D1
const fs = require('fs');
const raw = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const rows = (Array.isArray(raw) ? raw[0] : raw).results || [];
const D = 864e5, now = Date.now();
const med = a => { if (!a.length) return 0; a = a.slice().sort((x, y) => x - y); return a[Math.floor(a.length / 2)]; };
const B = [[0, 1], [2, 3], [4, 7], [8, 14], [15, 999]].map(([a, z]) => ({ a, z, n: 0, mx: [], tm: [], co: [], ge: [], es: [], ga: [], gd: [], wr: [], it: [0, 0, 0, 0, 0], ilv: [], ncr: [] }));
let n = 0;
for (const r of rows) {
  let O; try { O = JSON.parse(r.data); } catch (e) { continue; } if (!O || !O.cr || !O.cr.length) continue;
  const dd = Math.floor((now - (r.born || O.born || now)) / D), b = B.find(x => dd >= x.a && dd <= x.z); if (!b) continue; n++; b.n++;
  const lv = O.cr.map(c => c.v | 0).sort((a, c) => c - a), tm = (O.team || []).map(i => (O.cr.find(c => c.i === i) || {}).v | 0).filter(Boolean);
  b.mx.push(lv[0] || 0); b.tm.push(tm.length ? Math.round(tm.reduce((a, c) => a + c, 0) / tm.length) : 0);
  b.co.push(O.coins | 0); b.ge.push(O.gems | 0); b.es.push(O.ess | 0); b.ga.push(O.games | 0); b.gd.push(Math.round((O.games | 0) / Math.max(1, dd + 1))); b.wr.push(O.games ? Math.round(100 * (O.wins | 0) / O.games) : 0); b.ncr.push(O.cr.length);
  (O.items || []).forEach(it => { if (it.r >= 0 && it.r < 5) b.it[it.r]++; });
  const eq = []; O.cr.forEach(c => Object.values(c.eq || {}).forEach(id => { const it = (O.items || []).find(x => x.i === id); if (it) eq.push(it.lv || 1); })); if (eq.length) b.ilv.push(Math.round(eq.reduce((a, c) => a + c, 0) / eq.length));
}
const out = { fecha: new Date().toISOString(), jugadores: n, tramos: B.map(b => ({ dias: `${b.a}-${b.z}`, n: b.n, nivelMax: med(b.mx), nivelEquipo: med(b.tm), monedas: med(b.co), gemas: med(b.ge), esencias: med(b.es), partidas: med(b.ga), partidasDia: med(b.gd), victoriasPct: med(b.wr), criaturas: med(b.ncr), objetos: b.it, nivelObjetos: med(b.ilv) })) };
fs.writeFileSync('eco.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out));
