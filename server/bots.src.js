// ---------- jugadores bot ----------
// Rellenan la clasificación, el torneo y el jefe para que el juego no se vea vacío al principio.
// Viven en la tabla players con uid negativo (-1, -2, ...). Todo lo que hacen se calcula a partir
// de la hora y de una semilla fija, así que cada 5 minutos se recalcula igual y solo se escribe lo que cambió.
// NUNCA cuentan para premios: los puestos que dan premio (gemas o TON) se calculan solo con uid>0.
const BOT_NAMES = ['Kaito_99', 'LunaMaster', 'Rex del Norte', 'SombraZ', 'Mika_Pro', 'ElDragón77', 'Valen', 'Nico.rd', 'xAlexPlayz', 'Mariana G',
  'Dima_K', 'TheRealSanti', 'PaulaBR', 'Juanma', 'Leo 🐉', 'Andrés_23', 'Kira', 'ZeroNinja', 'Camila', 'Benja', 'Ivan_77', 'Sofi★', 'Yahir', 'MaxPower',
  'Ana Luz', 'Diego VZ', 'Hiro', 'Gabo', 'Fer_Gamer', 'Lucas', 'Nadia', 'Tomás_RD', 'darkwolf', 'Pancho', 'Emi', 'Rodri_09', 'Sasha', 'Mateo', 'Vale_xd',
  'Jorge', 'K1ng', 'Abril', 'Oleg', 'Bruno', 'Cata', 'El Profe', 'Toni', 'Mia', 'Samu', 'Dani_ve', 'Kevin', 'Ximena', 'Aleks', 'Pedrito', 'Neo',
  'Lola', 'Chino', 'Rafa_mx', 'Iker', 'Wendy', 'Gus', 'Moni', 'Pipe', 'Ale', 'Joaco', 'Nati', 'Eddy', 'Vlad', 'Marcos', 'Ceci', 'Lucho', 'Ruben', 'Tati',
  'Migue', 'Oscar_cl', 'Fabi', 'Hugo', 'Erika', 'Beto', 'Simón'];
const BOT_TZ = [-6, -5, -5, -4, -4, -3, -3, 1, 1, 1, 2, 3, 0];
const BOT_RESET = [null, 300, 600, 1200, 2200]; // igual que CORE.SZN[liga].reset
const BOT_MAX = 80;
function bHash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function bRnd(s) { let a = bHash(s); return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const H = 36e5, DAY = 864e5;
const dayStart = t => Math.floor(t / DAY) * DAY;
const monthStart = t => { const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); };
// rasgos fijos de cada bot
function botBase(i, from) {
  const r = bRnd('bot' + i), name = BOT_NAMES[i % BOT_NAMES.length];
  const cap = Math.round(150 + 1900 * Math.pow(r(), 2.2)); // copas a las que tiende: casi todos entre Bronce y Oro, pocos en Diamante
  const tz = BOT_TZ[Math.floor(r() * BOT_TZ.length)], spd = 1 + Math.floor(r() * 3); // sesiones al día
  const join = from + (r() < .55 ? -Math.floor(r() * 6) : Math.floor(r() * 22)) * DAY + Math.floor(r() * 20) * H; // unos ya estaban, otros llegan poco a poco
  const av = r() < .7 ? Math.floor(r() * 4) : 4 + Math.floor(r() * 4), novato = r() < .3;
  return { i, uid: -(i + 1), name, cap, tz, spd, join, av, novato };
}
// sesiones de un día: horas locales entre las 10 y las 23
function botSessions(B, d) {
  const r = bRnd(`s${B.i}:${d}`), k = Math.max(0, B.spd + Math.floor(r() * 3) - 1), out = [];
  for (let j = 0; j < k; j++) out.push(d + (10 + r() * 13 - B.tz) * H);
  return out.sort((a, b) => a - b);
}
// copas en el momento t de una temporada que empezó en t0 con tro copas
function botRun(B, t0, t, tro) {
  let last = 0, sg = 0, sw = 0;
  for (let d = dayStart(t0); d <= t; d += DAY) for (const s of botSessions(B, d)) {
    if (s < t0 || s > t) continue; last = s; const r = bRnd(`f${B.i}:${s}`), n = 2 + Math.floor(r() * 4);
    for (let k = 0; k < n; k++) { const p = Math.max(.15, Math.min(.85, .5 + (B.cap - tro) / 800)); sg++;
      if (r() < p) { tro += 18 + Math.floor(r() * 5); sw++; } else tro -= Math.min(tro, 13 + Math.floor(r() * 5)); }
  }
  return { tro, last, sg, sw };
}
function botLeague(t) { let i = 0; [0, 300, 800, 1600, 3000].forEach((m, j) => { if (t >= m) i = j; }); return i; }
function botNow(B, now) {
  if (now < B.join) return null;
  const m0 = monthStart(now); let tro = 0, maxLg = 0;
  if (B.join < m0) { const pm = monthStart(m0 - 1), prev = botRun(B, Math.max(pm, B.join), m0 - 1, 0); maxLg = botLeague(prev.tro); const rs = BOT_RESET[maxLg]; tro = rs != null && prev.tro > rs ? rs : prev.tro; }
  const R = botRun(B, Math.max(m0, B.join), now, tro); maxLg = Math.max(maxLg, botLeague(R.tro));
  const fr = B.novato ? 0 : [1, 2, 3, 4, 5][maxLg];
  return { uid: B.uid, name: B.name, tro: R.tro, ts: R.last || B.join, av: B.av, fr, sg: R.sg, sw: R.sw, born: B.join };
}
// torneo: algunos bots juegan 1-3 intentos de 10 combates durante el fin de semana
function botTour(B, id, now) {
  const r = bRnd(`t${B.i}:${id}`); if (r() > .6) return null;
  const t0 = Date.parse(id + 'T00:00:00Z'), p = Math.max(.3, Math.min(.7, .3 + B.cap / 2600)), runs = 1 + Math.floor(r() * 3); let best = null;
  for (let k = 0; k < runs; k++) { const at = t0 + Math.floor(r() * 2) * DAY + (10 + r() * 13 - B.tz) * H; let w = 0; for (let f = 0; f < 10; f++) if (r() < p) w++;
    if (at <= now && at < t0 + 2 * DAY) best = Math.max(best ?? 0, w); }
  return best;
}
// jefe: 3 ataques repartidos en el viernes; plan() da el total previsto para fijar la vida del jefe
function botBoss(B, id, now) {
  const r = bRnd(`b${B.i}:${id}`); if (r() > .7) return { plan: 0, done: 0 };
  const t0 = Date.parse(id + 'T00:00:00Z'); let plan = 0, done = 0;
  for (let k = 0; k < 3; k++) { const at = t0 + (9 + r() * 14 - B.tz) * H, dmg = Math.round(250 + B.cap * .45 + r() * 250);
    if (at >= t0 + DAY || at < t0) continue; plan += dmg; if (at <= now) done += dmg; }
  return { plan, done };
}
async function botCount(env) { const c = await env.DB.prepare("SELECT v FROM cfg WHERE k='bots'").first(); return c ? Math.max(0, Math.min(BOT_MAX, c.v | 0)) : 40; }
async function botFrom(env, now) {
  let f = await env.DB.prepare("SELECT v FROM cfg WHERE k='bots_from'").first(); if (f) return +f.v;
  await env.DB.prepare("INSERT OR IGNORE INTO cfg (k, v) VALUES ('bots_from', ?)").bind(String(now)).run(); return now;
}
async function botList(env, now) { const n = await botCount(env); if (!n) return []; const from = await botFrom(env, now); return Array.from({ length: n }, (_, i) => botBase(i, from)); }
// vida extra del jefe = el daño que harán los bots, para que los jugadores reales tengan que hacer lo mismo que sin bots
async function botBossPlan(env, id, now) { if (String(id).startsWith('test-')) return 0; return (await botList(env, now)).reduce((m, B) => m + botBoss(B, id, now).plan, 0); }
// cada 5 minutos: pone al día copas, torneo y daño al jefe de los bots
async function botsTick(env) {
  await init(env);
  const now = Date.now(), n = await botCount(env);
  const q = [env.DB.prepare('DELETE FROM players WHERE uid<?').bind(-n)]; // si se bajó el número, fuera los que sobran
  const bots = n ? await botList(env, now) : [];
  const cur = new Map(((await env.DB.prepare('SELECT uid, tro, ts FROM players WHERE uid<0').all()).results || []).map(x => [x.uid, x]));
  for (const B of bots) { const s = botNow(B, now); if (!s) continue; const c = cur.get(B.uid); if (c && c.tro === s.tro && c.ts === s.ts) continue;
    q.push(env.DB.prepare("INSERT INTO players (uid, name, tro, ts, av, fr, sg, sw, wal, born, enf, noti, lang) VALUES (?,?,?,?,?,?,?,?,'',?,0,0,'es') ON CONFLICT(uid) DO UPDATE SET name=excluded.name, tro=excluded.tro, ts=excluded.ts, av=excluded.av, fr=excluded.fr, sg=excluded.sg, sw=excluded.sw")
      .bind(s.uid, s.name, s.tro, s.ts, s.av, s.fr, s.sg, s.sw, s.born)); }
  const tid = CORE.tourId(now);
  if (tid) { const have = new Map(((await env.DB.prepare('SELECT uid, best FROM tour WHERE id=? AND uid<0').bind(tid).all()).results || []).map(x => [x.uid, x.best]));
    for (const B of bots) { const s = botNow(B, now); if (!s) continue; const best = botTour(B, tid, now); if (best == null || have.get(B.uid) === best) continue;
      q.push(env.DB.prepare('INSERT INTO tour (id, uid, name, best, av, fr, ts) VALUES (?,?,?,?,?,?,?) ON CONFLICT(id, uid) DO UPDATE SET best=excluded.best, ts=excluded.ts').bind(tid, B.uid, B.name, best, s.av, s.fr, now)); } }
  const bid = CORE.bossId(now);
  if (bid) { await bossRow(env, bid, now); const have = new Map(((await env.DB.prepare('SELECT uid, dmg FROM bossdmg WHERE id=? AND uid<0').bind(bid).all()).results || []).map(x => [x.uid, x.dmg]));
    for (const B of bots) { const s = botNow(B, now); if (!s) continue; const { done } = botBoss(B, bid, now), add = done - (have.get(B.uid) || 0); if (add <= 0) continue;
      q.push(env.DB.prepare('UPDATE boss SET hp=MAX(0, hp-?) WHERE id=?').bind(add, bid),
        env.DB.prepare('INSERT INTO bossdmg (id, uid, name, dmg, av, fr, ts) VALUES (?,?,?,?,?,?,?) ON CONFLICT(id, uid) DO UPDATE SET dmg=excluded.dmg, ts=excluded.ts').bind(bid, B.uid, B.name, done, s.av, s.fr, now)); } }
  for (let i = 0; i < q.length; i += 50) await env.DB.batch(q.slice(i, i + 50));
}
