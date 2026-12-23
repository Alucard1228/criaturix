
// ---------- clanes ----------
// Un clan sirve para Criaturix y para la Aldea. Guerra diaria contra un clan de poder parecido (copas sumadas),
// donaciones de energía, misiones semanales y ranking semanal. Los premios llegan por el buzón (cinbox) al abrir el juego.
const CL = CORE.CLAN;
let clanReady = false;
async function clanInit(env) {
  if (clanReady) return;
  await env.DB.batch([
    env.DB.prepare('CREATE TABLE IF NOT EXISTS clans (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE COLLATE NOCASE, descr TEXT, emb INTEGER DEFAULT 0, mint INTEGER DEFAULT 0, typ INTEGER DEFAULT 0, link TEXT DEFAULT \'\', lead INTEGER, n INTEGER DEFAULT 0, pow INTEGER DEFAULT 0, wk INTEGER DEFAULT 0, wkp INTEGER DEFAULT 0, ts INTEGER)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS cmem (uid INTEGER PRIMARY KEY, cid INTEGER, role INTEGER DEFAULT 0, ts INTEGER)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS cmem_cid ON cmem (cid)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS creq (cid INTEGER, uid INTEGER, ts INTEGER, PRIMARY KEY (cid, uid))'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS cdon (id INTEGER PRIMARY KEY AUTOINCREMENT, cid INTEGER, uid INTEGER, need INTEGER, got INTEGER DEFAULT 0, ts INTEGER)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS cwar (day TEXT, cid INTEGER, opp INTEGER, oname TEXT, oemb INTEGER, roster TEXT, ostars INTEGER DEFAULT 0, res INTEGER, PRIMARY KEY (day, cid))'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS catk (day TEXT, uid INTEGER, n INTEGER, cid INTEGER, tgt INTEGER, stars INTEGER DEFAULT 0, ts INTEGER, PRIMARY KEY (day, uid, n))'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS cmis (wk INTEGER, cid INTEGER, k TEXT, v INTEGER DEFAULT 0, done INTEGER DEFAULT 0, PRIMARY KEY (wk, cid, k))'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS cinbox (id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER, c INTEGER DEFAULT 0, g INTEGER DEFAULT 0, en INTEGER DEFAULT 0, t TEXT, ts INTEGER)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS cinbox_uid ON cinbox (uid, id)'),
  ]);
  try { await env.DB.prepare('ALTER TABLE clans ADD COLUMN bot INTEGER DEFAULT 0').run(); } catch (e) {}
  clanReady = true;
}
const cErr = (m, st = 400) => json({ error: m }, st);
const ROLE = ['Miembro', 'Colíder', 'Líder'];
const now0 = () => Date.now();

// premios del buzón: monedas, gemas y energía (de guerras, misiones, ranking y regalos de compañeros)
async function applyInbox(env, uid, S, notes) {
  await clanInit(env);
  const r = await env.DB.prepare('SELECT id, c, g, en, t FROM cinbox WHERE uid=? AND id>? ORDER BY id LIMIT 30').bind(uid, S.inbx | 0).all();
  for (const x of r.results || []) { S.inbx = x.id; S.coins += x.c | 0; S.gems += x.g | 0;
    if (x.en) { CORE.energy(S, Date.now()); S.en = Math.min(CORE.EN_MAX + 5, S.en + x.en); }
    if (x.t) notes.push(x.t); }
}
const inbox = (env, uid, c, g, en, t, now) => env.DB.prepare('INSERT INTO cinbox (uid, c, g, en, t, ts) VALUES (?,?,?,?,?,?)').bind(uid, c | 0, g | 0, en | 0, t, now);

async function myClan(env, uid) { return env.DB.prepare('SELECT m.role, m.ts AS mts, c.* FROM cmem m JOIN clans c ON c.id=m.cid WHERE m.uid=?').bind(uid).first(); }
async function members(env, cid) {
  const r = await env.DB.prepare('SELECT m.uid, m.role, m.ts, p.name, p.tro, p.av, p.fr, p.ts AS seen FROM cmem m LEFT JOIN players p ON p.uid=m.uid WHERE m.cid=? ORDER BY m.role DESC, p.tro DESC').bind(cid).all();
  return r.results || [];
}
async function clanRecount(env, cid) {
  await env.DB.prepare('UPDATE clans SET n=(SELECT COUNT(*) FROM cmem WHERE cid=?), pow=(SELECT COALESCE(SUM(p.tro),0) FROM cmem m JOIN players p ON p.uid=m.uid WHERE m.cid=?) WHERE id=?').bind(cid, cid, cid).run();
}

// guerra del día: si el clan aún no tiene rival hoy, se busca un clan libre de poder parecido;
// si no hay ninguno, el rival es un clan de jugadores de copas parecidas (sus equipos de verdad)
const NAMES_A = ['Garras', 'Colmillos', 'Alas', 'Escamas', 'Rugidos', 'Llamas', 'Sombras', 'Truenos', 'Raíces', 'Cristales'];
const NAMES_B = ['del Norte', 'Salvajes', 'Eternas', 'de Hierro', 'del Alba', 'Feroces', 'Ocultas', 'de Plata', 'Indomables', 'del Volcán'];
async function ensureWar(env, C, now) {
  const day = CORE.clanDay(now);
  let w = await env.DB.prepare('SELECT * FROM cwar WHERE day=? AND cid=?').bind(day, C.id).first(); if (w) return w;
  await clanRecount(env, C.id); const me = await env.DB.prepare('SELECT * FROM clans WHERE id=?').bind(C.id).first();
  const mine = await members(env, C.id);
  // 1) otro clan de verdad sin guerra hoy, con poder parecido
  const near = bot => env.DB.prepare('SELECT * FROM clans WHERE id<>? AND n>0 AND COALESCE(bot,0)=? AND id NOT IN (SELECT cid FROM cwar WHERE day=?) ORDER BY ABS(pow-?) LIMIT 1').bind(C.id, bot, day, me.pow).first();
  const win = x => x && Math.abs(x.pow - me.pow) <= Math.max(600, me.pow * .35);
  let cand = me.bot ? null : await near(0); if (!win(cand)) cand = me.bot ? null : await near(1);
  if (win(cand)) {
    const theirs = await members(env, cand.id);
    const used = new Set([...mine, ...theirs].map(m => m.uid)), base = l => l.slice(0, CL.max).map(m => ({ u: m.uid, n: String(m.name || 'Jugador').slice(0, 24), t: m.tro | 0 }));
    const rMine = await padRoster(env, base(mine), warSize(theirs.length), used, mine.map(m => m.tro)), rTheirs = await padRoster(env, base(theirs), warSize(mine.length), used, theirs.map(m => m.tro));
    const a = await env.DB.prepare('INSERT OR IGNORE INTO cwar (day, cid, opp, oname, oemb, roster) VALUES (?,?,?,?,?,?)').bind(day, cand.id, me.id, me.name, me.emb, JSON.stringify(rMine)).run();
    if (a.meta.changes) {
      await env.DB.prepare('INSERT OR IGNORE INTO cwar (day, cid, opp, oname, oemb, roster) VALUES (?,?,?,?,?,?)').bind(day, me.id, cand.id, cand.name, cand.emb, JSON.stringify(rTheirs)).run();
      return env.DB.prepare('SELECT * FROM cwar WHERE day=? AND cid=?').bind(day, me.id).first();
    }
  }
  // 2) clan rival de jugadores sueltos: uno por cada miembro, con copas parecidas a las suyas
  const used = new Set(mine.map(m => m.uid)), ros = [];
  for (const m of mine.slice(0, CL.max)) {
    const t = m.tro | 0; let pick = null;
    for (const wd of [100, 300, 1000, 1e6]) {
      const r = await env.DB.prepare('SELECT p.uid, p.name, p.tro FROM players p WHERE p.tro BETWEEN ? AND ? AND (p.uid<0 OR EXISTS (SELECT 1 FROM saves s WHERE s.uid=p.uid)) ORDER BY RANDOM() LIMIT 8').bind(t - wd, t + wd).all();
      pick = (r.results || []).find(x => !used.has(x.uid)); if (pick) break;
    }
    if (!pick) pick = { uid: -1e9 - ros.length, name: 'Guerrero', tro: t };
    used.add(pick.uid); ros.push({ u: pick.uid, n: String(pick.name || 'Jugador').slice(0, 24), t: pick.tro | 0 });
  }
  await padRoster(env, ros, warSize(mine.length), used, mine.map(m => m.tro));
  const r2 = Math.abs(hash32(C.id + day)), oname = NAMES_A[r2 % 10] + ' ' + NAMES_B[(r2 >> 4) % 10];
  await env.DB.prepare('INSERT OR IGNORE INTO cwar (day, cid, opp, oname, oemb, roster) VALUES (?,?,?,?,?,?)').bind(day, C.id, 0, oname, (r2 >> 8) % CL.EMB, JSON.stringify(ros)).run();
  return env.DB.prepare('SELECT * FROM cwar WHERE day=? AND cid=?').bind(day, C.id).first();
}
// el equipo del rival de guerra: el suyo de verdad si es un jugador; si es inventado, uno parecido al tuyo (siempre el mismo ese día)
function seeded(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
async function clanOpp(env, uid, S, t, day) {
  if (t.u > 0) { const row = await env.DB.prepare('SELECT data FROM saves WHERE uid=?').bind(t.u).first(); let O = null; try { O = row && JSON.parse(row.data); } catch (e) {}
    if (O && O.cr && O.cr.length) return { name: O.name || t.n, tro: O.tro | 0, ...CORE.teamSnap(O) }; }
  const f = CORE.genFoe(S, seeded(hash32(day + ':' + uid + ':' + t.u)), { bot: 1, name: t.n, tro: t.t });
  return { name: f.name, tro: f.tro, team: f.team, items: [] };
}
function hash32(s) { s = String(s); let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }
// estrellas de un clan en una guerra: la mejor de cada rival atacado
async function warStars(env, day, cid) {
  const r = await env.DB.prepare('SELECT tgt, MAX(stars) AS s FROM catk WHERE day=? AND cid=? GROUP BY tgt').bind(day, cid).all();
  const per = {}; let tot = 0; for (const x of r.results || []) { per[x.tgt] = x.s; tot += x.s; } return { per, tot };
}
// estrellas del clan rival inventado: según lo fuerte que sea el clan y un poco de suerte (siempre igual para ese día)
// estrellas del clan bot: entre el 35 % y el 80 % de las que podría sacar el clan de verdad con sus ataques
function botStars(w, n) { const ros = JSON.parse(w.roster || '[]'), r = Math.abs(hash32('b' + w.cid + w.day)), cap = Math.min(ros.length, CL.atk * Math.max(2, n | 0)); return Math.round(cap * 3 * (0.35 + (r % 100) / 100 * 0.45)); }
// rivales de una guerra: al menos CL.wmin (o el doble de los miembros), para que los clanes pequeños siempre tengan a quién atacar
const warSize = m => Math.min(CL.max, Math.max(CL.wmin || 10, m * 2));
async function padRoster(env, R, T, used, refs) {
  for (let k = 0; R.length < T && k < 60; k++) {
    const t = refs.length ? refs[R.length % refs.length] | 0 : (R.length ? R[R.length % R.length].t | 0 : 0); let pk = null;
    for (const wd of [100, 300, 1000, 1e6]) { const r = await env.DB.prepare('SELECT uid, name, tro FROM players WHERE tro BETWEEN ? AND ? AND (uid<0 OR EXISTS (SELECT 1 FROM saves s WHERE s.uid=players.uid)) ORDER BY RANDOM() LIMIT 12').bind(t - wd, t + wd).all(); pk = (r.results || []).find(x => !used.has(x.uid)); if (pk) break; }
    if (!pk) pk = { uid: -1e9 - R.length - k * 100, name: 'Guerrero', tro: t };
    used.add(pk.uid); R.push({ u: pk.uid, n: String(pk.name || 'Jugador').slice(0, 24), t: pk.tro | 0 });
  }
  return R;
} // entre el 35 % y el 80 % de las estrellas posibles

// cierre de las guerras de ayer y del ranking de la semana pasada (lo hace la tarea de cada 5 minutos)
async function clanTick(env, now) {
  await clanInit(env);
  await botClans(env, now).catch(e => console.log('botclans', e));
  const yday = CORE.clanDay(now - 864e5);
  const done = await env.DB.prepare("SELECT v FROM cfg WHERE k='cw_res'").first();
  if (!done || done.v < yday) {
    const ws = await env.DB.prepare('SELECT * FROM cwar WHERE day<=? AND res IS NULL LIMIT 200').bind(yday).all(); const q = [];
    const BOTC = new Set(((await env.DB.prepare('SELECT id FROM clans WHERE bot=1').all()).results || []).map(x => x.id));
    for (const w of ws.results || []) {
      if (BOTC.has(w.cid)) { q.push(env.DB.prepare('UPDATE cwar SET res=1 WHERE day=? AND cid=?').bind(w.day, w.cid)); continue; } // lo cierra la fila de su rival
      const my = (await warStars(env, w.day, w.cid)).tot, op = w.opp && !BOTC.has(w.opp) ? (await warStars(env, w.day, w.opp)).tot : botStars(w, ((await env.DB.prepare('SELECT n FROM clans WHERE id=?').bind(w.cid).first()) || {}).n);
      if (BOTC.has(w.opp)) q.push(env.DB.prepare('UPDATE clans SET wkp=CASE WHEN wk=? THEN wkp ELSE 0 END+?, wk=? WHERE id=?').bind(CORE.clanWk(now - 864e5), op + (op > my ? 15 : op === my ? 5 : 0), CORE.clanWk(now - 864e5), w.opp));
      const res = my > op ? 2 : my === op ? 1 : 0, P = CL.war[['l', 'd', 'w'][res]];
      q.push(env.DB.prepare('UPDATE cwar SET res=?, ostars=? WHERE day=? AND cid=?').bind(res, op, w.day, w.cid));
      const at = await env.DB.prepare('SELECT DISTINCT uid FROM catk WHERE day=? AND cid=?').bind(w.day, w.cid).all();
      const txt = `${['😞 Tu clan perdió', '🤝 Tu clan empató', '🏆 ¡Tu clan ganó'][res]} la guerra contra ${w.oname} (${my}⭐ a ${op}⭐)${res === 2 ? '!' : ''} +${P[0]} monedas · +${P[1]} gemas`;
      for (const a of at.results || []) q.push(inbox(env, a.uid, P[0], P[1], 0, txt, now));
      q.push(env.DB.prepare('UPDATE clans SET wkp=CASE WHEN wk=? THEN wkp ELSE 0 END+?, wk=? WHERE id=?').bind(CORE.clanWk(now - 864e5), my + [0, 1, 3][res] * 5, CORE.clanWk(now - 864e5), w.cid));
    }
    // los clanes de bots que no lucharon contra jugadores también suman puntos (sus guerras entre ellos), para que haya rivalidad en el ranking
    for (const id of BOTC) { const r = Math.abs(hash32('p' + id + yday)); if (!(ws.results || []).some(w => w.opp === id && w.day === yday)) q.push(env.DB.prepare('UPDATE clans SET wkp=CASE WHEN wk=? THEN wkp ELSE 0 END+?, wk=? WHERE id=?').bind(CORE.clanWk(now - 864e5), 8 + r % 30, CORE.clanWk(now - 864e5), id)); }
    q.push(env.DB.prepare("INSERT OR REPLACE INTO cfg (k, v) VALUES ('cw_res', ?)").bind(yday));
    for (let i = 0; i < q.length; i += 50) await env.DB.batch(q.slice(i, i + 50));
  }
  // ranking semanal: el lunes se pagan los premios de la semana anterior
  const lw = CORE.clanWk(now) - 1, wd = await env.DB.prepare("SELECT v FROM cfg WHERE k='cw_wk'").first();
  if (!wd || +wd.v < lw) {
    const top = await env.DB.prepare('SELECT id, name, wkp FROM clans WHERE wk=? AND wkp>0 ORDER BY wkp DESC LIMIT 10').bind(lw).all(); const q = [];
    (top.results || []).forEach((c, i) => q.push(env.DB.prepare('INSERT INTO cinbox (uid, c, g, en, t, ts) SELECT uid, 0, ?, 0, ?, ? FROM cmem WHERE cid=?')
      .bind(CL.wk[Math.min(i, 3)], `🏅 Tu clan quedó ${i + 1}º en el ranking semanal de clanes: +${CL.wk[Math.min(i, 3)]} gemas`, now, c.id)));
    q.push(env.DB.prepare("INSERT OR REPLACE INTO cfg (k, v) VALUES ('cw_wk', ?)").bind(String(lw)));
    await env.DB.batch(q);
  }
}

// clanes de bots: los bots se agrupan solos en clanes de poder variado, más cuantos más clanes de jugadores haya,
// para que desde el principio haya rivales en las guerras y en el ranking. Están cerrados: no se puede entrar en ellos.
async function botClans(env, now) {
  const day = CORE.clanDay(now), d = await env.DB.prepare("SELECT v FROM cfg WHERE k='cw_bots'").first(); if (d && d.v === day) return;
  await env.DB.prepare('DELETE FROM cmem WHERE uid<0 AND uid NOT IN (SELECT uid FROM players WHERE uid<0)').run();
  const real = (await env.DB.prepare('SELECT n, pow FROM clans WHERE COALESCE(bot,0)=0 AND n>0').all()).results || [];
  const bots = (await env.DB.prepare('SELECT uid, tro FROM players WHERE uid<0 AND uid NOT IN (SELECT uid FROM cmem) ORDER BY tro').all()).results || [];
  const have = (await env.DB.prepare('SELECT id, n FROM clans WHERE bot=1').all()).results || [], all = have.length + bots.length / 5;
  const target = Math.max(4, Math.min(Math.floor((have.reduce((m, c) => m + c.n, 0) + bots.length) / 4), real.length * 2 + 2));
  const med = real.length ? real.map(c => c.n).sort((a, b) => a - b)[Math.floor(real.length / 2)] : 5, r = seeded(hash32('bc' + day));
  // los clanes de bots que se quedaron sin gente se rellenan; luego se crean los que falten
  for (const c of have) { while (c.n < 4 && bots.length) { const b = bots.splice(Math.floor(r() * bots.length), 1)[0]; await env.DB.prepare('INSERT OR IGNORE INTO cmem (uid, cid, role, ts) VALUES (?,?,0,?)').bind(b.uid, c.id, now).run(); c.n++; } await clanRecount(env, c.id); }
  for (let k = have.length; k < target && bots.length >= 4; k++) {
    const size = Math.max(4, Math.min(10, med + Math.floor(r() * 3) - 1, bots.length)), st = Math.floor(r() * Math.max(1, bots.length - size)), mem = bots.splice(st, size);
    let name = null; for (let t = 0; t < 30 && !name; t++) { const n = NAMES_A[Math.floor(r() * 10)] + ' ' + NAMES_B[Math.floor(r() * 10)]; if (!(await env.DB.prepare('SELECT 1 FROM clans WHERE name=?').bind(n).first())) name = n; }
    if (!name) name = 'Clan ' + (100 + Math.floor(r() * 900));
    const ins = await env.DB.prepare('INSERT INTO clans (name, descr, emb, mint, typ, lead, n, ts, bot) VALUES (?,?,?,0,2,?,?,?,1)').bind(name, 'Clan rival', Math.floor(r() * CL.EMB), mem[0].uid, mem.length, now).run();
    const cid = ins.meta.last_row_id; await env.DB.batch(mem.map((b, i) => env.DB.prepare('INSERT OR IGNORE INTO cmem (uid, cid, role, ts) VALUES (?,?,?,?)').bind(b.uid, cid, i ? 0 : 2, now))); await clanRecount(env, cid);
  }
  await env.DB.prepare("INSERT OR REPLACE INTO cfg (k, v) VALUES ('cw_bots', ?)").bind(day).run();
}

// misiones semanales: suma lo que hacen los miembros; al completarla, premio para todo el clan
async function misAdd(env, cid, k, v, now) {
  if (!(v > 0)) return; const wk = CORE.clanWk(now), m = CL.mis.find(x => x.k === k); if (!m) return;
  await env.DB.prepare('INSERT INTO cmis (wk, cid, k, v) VALUES (?,?,?,?) ON CONFLICT(wk, cid, k) DO UPDATE SET v=v+excluded.v').bind(wk, cid, k, v).run();
  const C = await env.DB.prepare('SELECT n FROM clans WHERE id=?').bind(cid).first(); const goal = CORE.clanGoal(m, C ? C.n : 5);
  const r = await env.DB.prepare('UPDATE cmis SET done=1 WHERE wk=? AND cid=? AND k=? AND done=0 AND v>=?').bind(wk, cid, k, goal).run();
  if (r.meta.changes) await env.DB.prepare('INSERT INTO cinbox (uid, c, g, en, t, ts) SELECT uid, ?, ?, 0, ?, ? FROM cmem WHERE cid=?')
    .bind(m.c, m.g, `🎯 Misión de clan cumplida: «${m.n}» +${m.c} monedas · +${m.g} gemas`, now, cid).run();
}

// antes de las acciones: comprueba ataques de guerra y regalos, y prepara el rival
async function clanPre(env, uid, S, acts, now) {
  const ctx = {};
  const fa = acts.find(x => x && x.a === 'fightStart' && Array.isArray(x.args) && x.args[0] === 'clan');
  const ga = acts.find(x => x && x.a === 'clanGive' && Array.isArray(x.args));
  if (!fa && !ga) return ctx;
  await clanInit(env); const C = await myClan(env, uid); if (!C) { ctx.clanErr = 'No estás en ningún clan'; return ctx; }
  if (fa) {
    const tgt = Math.trunc(+fa.args[1]), w = await ensureWar(env, C, now), ros = JSON.parse(w.roster || '[]'), t = ros.find(x => x.u === tgt);
    const used = await env.DB.prepare('SELECT COUNT(*) AS n FROM catk WHERE day=? AND uid=?').bind(w.day, uid).first();
    if (t && used.n < CL.atk) {
      const opp = await clanOpp(env, uid, S, t, w.day);
      ctx.clan = { w: w.day, c: C.id, t: tgt, n: used.n + 1, opp };
    } else ctx.clanErr = !t ? 'Ese rival no está en esta guerra' : `Ya has usado tus ${CL.atk} ataques de guerra de hoy`;
  }
  if (ga) { const rid = Math.trunc(+ga.args[0]), d = await env.DB.prepare('SELECT * FROM cdon WHERE id=? AND cid=?').bind(rid, C.id).first();
    if (d && d.uid !== uid && d.got < d.need && now - d.ts < 864e5) ctx.don = rid; }
  return ctx;
}
// después de las acciones: guarda ataques, estrellas, regalos y progreso de misiones
async function clanPost(env, user, S, acts, res, now) {
  const uid = user.id; let C = null;
  const getC = async () => C || (C = await (clanInit(env).then(() => myClan(env, uid))));
  for (let i = 0; i < res.length; i++) { const r = res[i], a = acts[i]; if (!r || !r.ok || !r.r) continue; const x = r.r;
    if (a && a.a === 'fightStart' && x.clan) await env.DB.prepare('INSERT OR IGNORE INTO catk (day, uid, n, cid, tgt, stars, ts) VALUES (?,?,?,?,?,0,?)').bind(x.clan.w, uid, x.clan.n, x.clan.c, x.clan.t, now).run();
    if (x.clan && x.clan.st != null) { // la misión de estrellas solo cuenta las estrellas nuevas para el clan (mejora sobre el mejor ataque a ese rival)
      const rw = await env.DB.prepare('SELECT tgt FROM catk WHERE day=? AND uid=? AND n=?').bind(x.clan.w, uid, x.clan.n).first();
      const prev = rw ? await env.DB.prepare('SELECT MAX(stars) AS s FROM catk WHERE day=? AND cid=? AND tgt=?').bind(x.clan.w, x.clan.c, rw.tgt).first() : null;
      await env.DB.prepare('UPDATE catk SET stars=MAX(stars,?) WHERE day=? AND uid=? AND n=?').bind(x.clan.st, x.clan.w, uid, x.clan.n).run();
      const gain = Math.max(0, x.clan.st - ((prev && prev.s) | 0)); if (gain) await misAdd(env, x.clan.c, 'star', gain, now); }
    if (a && a.a === 'fightEnd' && x.win && !x.clan && !x.boss) { const c = await getC(); if (c) await misAdd(env, c.id, 'win', 1, now); }
    if (x.boss && x.boss.dmg > 0) { const c = await getC(); if (c) await misAdd(env, c.id, 'boss', x.boss.dmg, now); }
    if (x.don) { const d = await env.DB.prepare('UPDATE cdon SET got=got+1 WHERE id=? AND got<need').bind(x.don).run();
      const row = await env.DB.prepare('SELECT uid FROM cdon WHERE id=?').bind(x.don).first();
      if (d.meta.changes && row) await inbox(env, row.uid, 0, 0, 1, `⚡ ${String(S.name || 'Un compañero').slice(0, 24)} te ha regalado 1 de energía`, now).run(); }
  }
}

// /api/clan: todo lo del clan (ver, buscar, fundar, unirse, salir, roles, peticiones, guerra)
async function clanApi(env, user, body) {
  await clanInit(env);
  const uid = user.id, now = now0(), op = String(body.op || 'me'), owner = uid === OWNER;
  const C = await myClan(env, uid);
  const loadS = async () => (await loadState(env, user, owner, now)).S;
  const isLead = C && C.role >= 1, isBoss = C && C.role === 2;
  const nameOk = n => { n = CORE.cleanName(n, 20); if (n.length < 3) throw new Error('El nombre del clan necesita al menos 3 letras'); return n; };
  try {
    if (op === 'list') { // clanes para unirse: los de poder más parecido al tuyo, o buscando por nombre
      const qy = CORE.cleanName(body.q || '', 20), me = await env.DB.prepare('SELECT tro FROM players WHERE uid=?').bind(uid).first(), t = me ? me.tro : 0;
      const r = qy ? await env.DB.prepare('SELECT id, name, emb, n, pow, mint, typ FROM clans WHERE name LIKE ? ORDER BY pow DESC LIMIT 30').bind('%' + qy + '%').all()
        : await env.DB.prepare('SELECT id, name, emb, n, pow, mint, typ FROM clans WHERE n<? AND typ<2 AND mint<=? ORDER BY ABS(pow/MAX(n,1)-?) LIMIT 30').bind(CL.max, t, t).all();
      return json({ list: r.results || [] });
    }
    if (op === 'top') { // ranking semanal de clanes
      const wk = CORE.clanWk(now), r = await env.DB.prepare('SELECT id, name, emb, n, pow, wkp FROM clans WHERE wk=? AND wkp>0 ORDER BY wkp DESC LIMIT 30').bind(wk).all();
      const r2 = await env.DB.prepare('SELECT id, name, emb, n, pow FROM clans ORDER BY pow DESC LIMIT 30').all();
      return json({ week: r.results || [], pow: r2.results || [], left: (CORE.clanWk(now) + 1) * 7 * 864e5 + 4 * 864e5 - now });
    }
    if (op === 'view') { const id = Math.trunc(+body.id), c = await env.DB.prepare('SELECT id, name, descr, emb, n, pow, mint, typ FROM clans WHERE id=?').bind(id).first();
      if (!c) return cErr('Ese clan ya no existe'); const mem = (await members(env, id)).map(m => ({ name: m.name, tro: m.tro, role: m.role, av: m.av, fr: m.fr }));
      return json({ clan: c, mem }); }
    if (op === 'create') {
      if (C) return cErr('Ya estás en un clan'); const S = await loadS();
      if ((S.tro | 0) < CL.tro && !owner) return cErr(`Necesitas ${CL.tro} copas para fundar un clan`);
      if (!(S.clanTk > 0) && !owner) return cErr('Para fundar un clan primero compra el permiso con estrellas', 402);
      const name = nameOk(body.name), descr = CORE.cleanName(body.descr || '', 120), emb = Math.max(0, Math.min(CL.EMB - 1, body.emb | 0)), mint = Math.max(0, Math.min(5000, body.mint | 0)), typ = Math.max(0, Math.min(2, body.typ | 0));
      if (await env.DB.prepare('SELECT 1 FROM clans WHERE name=?').bind(name).first()) return cErr('Ya hay un clan con ese nombre');
      // gasta el permiso en la partida (con reintentos por si cambia a la vez)
      for (let k = 0; k < 4; k++) { const L = await loadState(env, user, owner, now);
        if (!(L.S.clanTk > 0)) { if (owner) break; return cErr('Para fundar un clan primero compra el permiso con estrellas', 402); }
        L.S.clanTk--; if (await saveState(env, user, L.S, L.v, now)) break; if (k === 3) return cErr('Ocupado, inténtalo otra vez', 503); }
      const r = await env.DB.prepare('INSERT INTO clans (name, descr, emb, mint, typ, lead, n, ts) VALUES (?,?,?,?,?,?,1,?)').bind(name, descr, emb, mint, typ, uid, now).run();
      const cid = r.meta.last_row_id; await env.DB.prepare('INSERT OR REPLACE INTO cmem (uid, cid, role, ts) VALUES (?,?,2,?)').bind(uid, cid, now).run(); await clanRecount(env, cid);
      return json({ ok: true, id: cid });
    }
    if (op === 'join') {
      if (C) return cErr('Primero sal de tu clan'); const id = Math.trunc(+body.id), c = await env.DB.prepare('SELECT * FROM clans WHERE id=?').bind(id).first();
      if (!c) return cErr('Ese clan ya no existe'); if (c.n >= CL.max) return cErr('El clan está lleno');
      const me = await env.DB.prepare('SELECT tro FROM players WHERE uid=?').bind(uid).first(); if ((me ? me.tro : 0) < c.mint) return cErr(`Este clan pide ${c.mint} copas`);
      if (c.typ === 2) return cErr('Este clan está cerrado');
      if (c.typ === 1) { await env.DB.prepare('INSERT OR REPLACE INTO creq (cid, uid, ts) VALUES (?,?,?)').bind(id, uid, now).run(); return json({ ok: true, req: 1 }); }
      await env.DB.prepare('INSERT OR REPLACE INTO cmem (uid, cid, role, ts) VALUES (?,?,0,?)').bind(uid, id, now).run(); await env.DB.prepare('DELETE FROM creq WHERE uid=?').bind(uid).run(); await clanRecount(env, id);
      return json({ ok: true });
    }
    if (!C) { // sin clan: lo básico para la pantalla de buscar/fundar
      const S = await loadS(), rq = await env.DB.prepare('SELECT c.id, c.name FROM creq r JOIN clans c ON c.id=r.cid WHERE r.uid=?').bind(uid).all();
      return json({ clan: null, tk: S.clanTk | 0, tro: S.tro | 0, reqs: rq.results || [] });
    }
    if (op === 'leave') {
      await env.DB.prepare('DELETE FROM cmem WHERE uid=?').bind(uid).run();
      const rest = await members(env, C.id);
      if (!rest.length) { await env.DB.batch([env.DB.prepare('DELETE FROM clans WHERE id=?').bind(C.id), env.DB.prepare('DELETE FROM creq WHERE cid=?').bind(C.id), env.DB.prepare('DELETE FROM cdon WHERE cid=?').bind(C.id)]); return json({ ok: true }); }
      if (C.role === 2) { const nx = rest.slice().sort((a, b) => b.role - a.role || a.ts - b.ts)[0]; await env.DB.prepare('UPDATE cmem SET role=2 WHERE uid=?').bind(nx.uid).run(); await env.DB.prepare('UPDATE clans SET lead=? WHERE id=?').bind(nx.uid, C.id).run(); }
      await clanRecount(env, C.id); return json({ ok: true });
    }
    if (op === 'kick' || op === 'promote' || op === 'demote') {
      const t = Math.trunc(+body.uid), m = await env.DB.prepare('SELECT * FROM cmem WHERE uid=? AND cid=?').bind(t, C.id).first();
      if (!m || t === uid) return cErr('Ese jugador no está en tu clan');
      if (op === 'kick') { if (!isLead || m.role >= C.role) return cErr('No puedes expulsar a ese jugador'); await env.DB.prepare('DELETE FROM cmem WHERE uid=?').bind(t).run(); await clanRecount(env, C.id); }
      if (op === 'promote') { if (!isBoss) return cErr('Solo el líder puede dar cargos');
        if (m.role === 1) { // pasar el liderazgo
          await env.DB.batch([env.DB.prepare('UPDATE cmem SET role=2 WHERE uid=?').bind(t), env.DB.prepare('UPDATE cmem SET role=1 WHERE uid=?').bind(uid), env.DB.prepare('UPDATE clans SET lead=? WHERE id=?').bind(t, C.id)]);
        } else await env.DB.prepare('UPDATE cmem SET role=1 WHERE uid=?').bind(t).run(); }
      if (op === 'demote') { if (!isBoss || m.role !== 1) return cErr('Solo el líder puede quitar cargos'); await env.DB.prepare('UPDATE cmem SET role=0 WHERE uid=?').bind(t).run(); }
      return json({ ok: true });
    }
    if (op === 'accept' || op === 'reject') {
      if (!isLead) return cErr('Solo el líder y los colíderes'); const t = Math.trunc(+body.uid);
      const rq = await env.DB.prepare('SELECT 1 FROM creq WHERE cid=? AND uid=?').bind(C.id, t).first(); if (!rq) return cErr('Esa petición ya no está');
      await env.DB.prepare('DELETE FROM creq WHERE cid=? AND uid=?').bind(C.id, t).run();
      if (op === 'accept') { if (C.n >= CL.max) return cErr('El clan está lleno'); if (await env.DB.prepare('SELECT 1 FROM cmem WHERE uid=?').bind(t).first()) return cErr('Ya se ha unido a otro clan');
        await env.DB.prepare('INSERT INTO cmem (uid, cid, role, ts) VALUES (?,?,0,?)').bind(t, C.id, now).run(); await env.DB.prepare('DELETE FROM creq WHERE uid=?').bind(t).run(); await clanRecount(env, C.id); }
      return json({ ok: true });
    }
    if (op === 'edit') {
      if (!isBoss) return cErr('Solo el líder puede cambiar el clan');
      const descr = CORE.cleanName(body.descr || '', 120), emb = Math.max(0, Math.min(CL.EMB - 1, body.emb | 0)), mint = Math.max(0, Math.min(5000, body.mint | 0)), typ = Math.max(0, Math.min(2, body.typ | 0));
      let link = String(body.link || '').trim().slice(0, 80); if (link && !/^https:\/\/t\.me\/[A-Za-z0-9_+\/-]+$/.test(link)) return cErr('El enlace tiene que ser de Telegram (https://t.me/...)');
      await env.DB.prepare('UPDATE clans SET descr=?, emb=?, mint=?, typ=?, link=? WHERE id=?').bind(descr, emb, mint, typ, link, C.id).run(); return json({ ok: true });
    }
    if (op === 'scout') { // ver el equipo de un rival de la guerra antes de atacarle
      const w = await ensureWar(env, C, now), t = JSON.parse(w.roster || '[]').find(x => x.u === Math.trunc(+body.t)); if (!t) return cErr('Ese rival no está en esta guerra');
      const S = await loadS(); if (!CORE.fightTeam(S).length) return cErr('Primero elige tu equipo'); return json({ foe: CORE.genFoe(S, Math.random, await clanOpp(env, uid, S, t, w.day)) });
    }
    if (op === 'askEn') { // pedir energía a los compañeros (una petición abierta cada 8 horas)
      const last = await env.DB.prepare('SELECT ts FROM cdon WHERE uid=? ORDER BY ts DESC LIMIT 1').bind(uid).first();
      if (last && now - last.ts < 8 * 3600e3) return cErr('Puedes pedir energía cada 8 horas');
      await env.DB.prepare('INSERT INTO cdon (cid, uid, need, ts) VALUES (?,?,3,?)').bind(C.id, uid, now).run(); return json({ ok: true });
    }
    // op 'me': todo lo de mi clan
    await clanRecount(env, C.id);
    const c = await env.DB.prepare('SELECT * FROM clans WHERE id=?').bind(C.id).first(), mem = await members(env, C.id); let w = await ensureWar(env, C, now);
    // si el clan creció hoy o la guerra tiene pocos rivales, se añaden más (mínimo CL.wmin)
    { const R = JSON.parse(w.roster || '[]'), T = warSize(mem.length); if (R.length < T) { const used = new Set([...R.map(x => x.u), ...mem.map(m => m.uid)]);
      await padRoster(env, R, T, used, mem.map(m => m.tro));
      await env.DB.prepare('UPDATE cwar SET roster=? WHERE day=? AND cid=?').bind(JSON.stringify(R), w.day, C.id).run(); w = { ...w, roster: JSON.stringify(R) }; } }
    const ros = JSON.parse(w.roster || '[]'), mine = await warStars(env, w.day, C.id), oc = w.opp ? await env.DB.prepare('SELECT bot FROM clans WHERE id=?').bind(w.opp).first() : null, obot = !w.opp || (oc && oc.bot === 1), theirs = obot ? null : await warStars(env, w.day, w.opp);
    const atk = await env.DB.prepare('SELECT uid, n, tgt, stars FROM catk WHERE day=? AND cid=?').bind(w.day, C.id).all();
    const myAtk = (atk.results || []).filter(x => x.uid === uid).length;
    const prev = await env.DB.prepare('SELECT day, oname, ostars, res FROM cwar WHERE cid=? AND res IS NOT NULL ORDER BY day DESC LIMIT 1').bind(C.id).first();
    const prevMy = prev ? (await warStars(env, prev.day, C.id)).tot : 0;
    const wk = CORE.clanWk(now), mis = await env.DB.prepare('SELECT k, v, done FROM cmis WHERE wk=? AND cid=?').bind(wk, C.id).all();
    const dons = await env.DB.prepare('SELECT d.id, d.uid, d.need, d.got, d.ts, p.name FROM cdon d JOIN cmem m ON m.uid=d.uid AND m.cid=d.cid LEFT JOIN players p ON p.uid=d.uid WHERE d.cid=? AND d.got<d.need AND d.ts>? ORDER BY d.ts DESC LIMIT 20').bind(C.id, now - 864e5).all();
    const reqs = isLead ? await env.DB.prepare('SELECT r.uid, p.name, p.tro FROM creq r LEFT JOIN players p ON p.uid=r.uid WHERE r.cid=? ORDER BY r.ts').bind(C.id).all() : { results: [] };
    const bid = CORE.bossId ? CORE.bossId(now) : null; let bossDmg = 0;
    if (bid) { const b = await env.DB.prepare('SELECT COALESCE(SUM(d.dmg),0) AS s FROM bossdmg d JOIN cmem m ON m.uid=d.uid WHERE d.id=? AND m.cid=?').bind(bid, C.id).first(); bossDmg = b ? b.s : 0; }
    const pos = c.wk === wk && c.wkp > 0 ? (await env.DB.prepare('SELECT COUNT(*) AS n FROM clans WHERE wk=? AND wkp>?').bind(wk, c.wkp).first()).n + 1 : null;
    return json({
      clan: { id: c.id, name: c.name, descr: c.descr, emb: c.emb, mint: c.mint, typ: c.typ, link: c.link, n: c.n, pow: c.pow, wkp: c.wk === wk ? c.wkp : 0, pos },
      me: { uid, role: C.role, atk: CL.atk - myAtk }, mem: mem.map(m => ({ uid: m.uid, name: m.name || 'Jugador', tro: m.tro | 0, role: m.role, av: m.av | 0, fr: m.fr | 0, on: m.seen && now - m.seen < 864e5 ? 1 : 0, atk: (atk.results || []).filter(x => x.uid === m.uid).length })),
      war: { day: w.day, oname: w.oname, oemb: w.oemb, bot: obot ? 1 : 0, my: mine.tot, op: theirs ? theirs.tot : null, ends: (Math.floor(now / 864e5) + 1) * 864e5 - now,
        ros: ros.map(x => ({ u: x.u, n: x.n, t: x.t, st: mine.per[x.u] || 0 })) },
      prev: prev ? { oname: prev.oname, my: prevMy, op: prev.ostars, res: prev.res } : null,
      mis: CL.mis.map(m => { const x = (mis.results || []).find(y => y.k === m.k) || { v: 0, done: 0 }; return { k: m.k, n: m.n, v: x.v, goal: CORE.clanGoal(m, c.n), done: x.done, c: m.c, g: m.g }; }),
      dons: (dons.results || []).map(d => ({ id: d.id, uid: d.uid, name: d.name || 'Jugador', need: d.need, got: d.got })), reqs: reqs.results || [], boss: bossDmg,
    });
  } catch (e) { return cErr(e.message || 'Error'); }
}
