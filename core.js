// Criaturix · núcleo de reglas.
// Este mismo archivo lo usan el juego (navegador) y el servidor (Cloudflare).
// Todo lo que cambia la partida está aquí, para que el servidor pueda comprobarlo.
// No usa Math.random ni Date.now: recibe ctx = {now, rnd, owner} para que el servidor decida el azar y la hora.
var CORE = (function () {
  'use strict';
  // ---------- datos ----------
  const LINES = [
    { e: 'fire', b: 0, r: 'atk', n: ['Drakón', 'Pyrodrake', 'Infernyx'] }, { e: 'fire', b: 3, r: 'tank', n: ['Ignibug', 'Escarabrasa', 'Magmatitán'] }, { e: 'fire', b: 6, r: 'fast', n: ['Pyrito', 'Flamhawk', 'Fénixar'] },
    { e: 'water', b: 0, r: 'bal', n: ['Tiburex', 'Marekor', 'Abyssor'] }, { e: 'water', b: 3, r: 'tank', n: ['Pulpín', 'Krakenor', 'Leviakraken'] }, { e: 'water', b: 6, r: 'atk', n: ['Ajolín', 'Mareaxol', 'Reyajolote'] },
    { e: 'plant', b: 0, r: 'bal', n: ['Espinox', 'Thornvald', 'Sylvarok'] }, { e: 'plant', b: 3, r: 'tank', n: ['Hongui', 'Micelor', 'Reyhongo'] }, { e: 'plant', b: 6, r: 'atk', n: ['Pandi', 'Pandabú', 'Pandamaestro'] },
    { e: 'elec', b: 0, r: 'fast', n: ['Voltcub', 'Tormentus', 'Fulgorex'] }, { e: 'elec', b: 3, r: 'atk', n: ['Kangú', 'Voltikanga', 'Truenoboxer'] },
    { e: 'earth', b: 0, r: 'tank', n: ['Rocabú', 'Peñadón', 'Titanorr'] }, { e: 'earth', b: 3, r: 'bal', n: ['Tortuguí', 'Cristortuga', 'Gaiaroca'] },
    { e: 'ice', b: 0, r: 'tank', n: ['Yetín', 'Gélidor', 'Glaciaxx'] }, { e: 'ice', b: 3, r: 'fast', n: ['Escarchi', 'Glaciwyrm', 'Frostdragón'] },
    { e: 'light', b: 0, r: 'bal', n: ['Lumi', 'Solaris', 'Celestion'] }, { e: 'shadow', b: 0, r: 'fast', n: ['Umbrit', 'Nocturnix', 'Abyssar'] },
    // míticas: misma fuerza máxima, pero una definitiva única (MSK) y otro aspecto
    { e: 'light', r: 'bal', myth: 1, n: ['Solín', 'Grifoluz', 'Emperador Solar'] }, { e: 'shadow', r: 'fast', myth: 1, n: ['Kitsu', 'Kitsurai', 'Nuevecolas'] },
    { e: 'water', r: 'tank', myth: 1, n: ['Coralín', 'Arrecifor', 'Leviatán de Coral'] }, { e: 'ice', r: 'tank', myth: 1, n: ['Mamutín', 'Colmillo Helado', 'Mamutrón'] },
    { e: 'elec', r: 'fast', myth: 1, n: ['Chispilobo', 'Tormentolobo', 'Fenrayo'] }, { e: 'plant', r: 'bal', myth: 1, n: ['Cervín', 'Musgociervo', 'Ciervalia'] },
    // nuevas normales (siempre al final: las partidas guardadas usan el número de línea)
    { e: 'earth', b: 6, r: 'atk', n: ['Topillo', 'Excavadón', 'Titán Topo'] }, { e: 'elec', b: 6, r: 'fast', n: ['Chispardilla', 'Voltardilla', 'Tronardilla'] },
    { e: 'light', b: 3, r: 'atk', n: ['Lucerito', 'Farolino', 'Faroláureo'] }, { e: 'shadow', b: 3, r: 'atk', n: ['Murcielín', 'Noctuvela', 'Vampiro Umbral'] },
    { e: 'ice', b: 6, r: 'bal', n: ['Pingüi', 'Pingüicero', 'Emperador Glacial'] },
    // épicas: solo salen en el cofre de criaturas; +10 % de estadísticas
    { e: 'fire', b: 9, r: 'fast', ep: 1, n: ['Potrillama', 'Corcel Ígneo', 'Pegaso Volcánico'] }, { e: 'water', b: 9, r: 'tank', ep: 1, n: ['Krakenito', 'Tentaclón', 'Kraken Abisal'] },
    { e: 'plant', b: 9, r: 'atk', ep: 1, n: ['Mantisita', 'Mantiespada', 'Mantis Samurái'] }, { e: 'elec', b: 9, r: 'atk', ep: 1, n: ['Tigrichispa', 'Tigrón Voltio', 'Tigre Raijin'] },
    // legendarias de edición limitada: solo en su temporada (szn); +20 % y técnica secreta
    { e: 'ice', r: 'fast', leg: 1, szn: 1, n: ['Aurín', 'Aurorave', 'Fénix Aurora'] }, { e: 'fire', r: 'atk', leg: 1, szn: 1, n: ['Chispón', 'Petardragón', 'Dragón Pirotecnia'] }];
  const NORMAL = LINES.map((_, i) => i).filter(i => !LINES[i].myth && !LINES[i].ep && !LINES[i].leg), MYTHS = LINES.map((_, i) => i).filter(i => LINES[i].myth);
  const EPICS = LINES.map((_, i) => i).filter(i => LINES[i].ep), LEGS = LINES.map((_, i) => i).filter(i => LINES[i].leg);
  // rareza de cada criatura: 0 común · 2 épica · 3 mítica · 4 legendaria (la 1, rara, es una común que sale ya evolucionada)
  const tierOf = l => LINES[l].leg ? 4 : LINES[l].myth ? 3 : LINES[l].ep ? 2 : 0, TIER_MUL = [1, 1, 1.1, 1.15, 1.2];
  const CR_RAR = ['Común', 'Rara', 'Épica', 'Mítica', 'Legendaria'], CR_ODDS = [70, 20, 8, 1.8, .2], CR_PITY = 30, CR_PRICE = 300, CR_PRICE10 = 2700;
  const ESS_CRAFT = 100;
  const EL = { fire: 'Fuego', water: 'Agua', plant: 'Planta', elec: 'Rayo', earth: 'Tierra', ice: 'Hielo', light: 'Luz', shadow: 'Sombra' };
  const ELS = Object.keys(EL);
  const BASE = { fire: { hp: 120, atk: 30, def: 14, spd: 22 }, water: { hp: 150, atk: 22, def: 22, spd: 15 }, plant: { hp: 135, atk: 25, def: 18, spd: 19 }, elec: { hp: 115, atk: 28, def: 13, spd: 26 }, earth: { hp: 165, atk: 24, def: 26, spd: 11 }, ice: { hp: 140, atk: 26, def: 20, spd: 16 }, light: { hp: 130, atk: 25, def: 19, spd: 20 }, shadow: { hp: 118, atk: 29, def: 15, spd: 24 } };
  const ROLE = { bal: { hp: 1, atk: 1, def: 1, spd: 1 }, atk: { hp: .95, atk: 1.12, def: .95, spd: 1 }, tank: { hp: 1.15, atk: .92, def: 1.15, spd: .9 }, fast: { hp: .92, atk: 1.02, def: .92, spd: 1.15 } };
  const SMUL = [1, 1.7, 2.6], LMIN = [1, 15, 30], LMAX = [15, 30, 50];
  const RAR = ['Común', 'Poco común', 'Raro', 'Épico', 'Legendario'];
  const ITEM = { rune: 'Runa', orb: 'Esfera', pet: 'Mascota' }, TYPES = ['rune', 'orb', 'pet'];
  const IBON = [.04, .08, .13, .19, .27], PBON = [.03, .06, .09, .13, .18], ANY_I = .02, ANY_P = .015;
  const CAP = [10, 20, 30, 40, 50];
  const EN_MAX = 10, EN_MS = 2 * 3600e3;
  const LEAGUE = [{ n: 'Bronce', m: 0, c: '#c87a3a', i: '🥉' }, { n: 'Plata', m: 300, c: '#c8d0da', i: '🥈' }, { n: 'Oro', m: 800, c: '#ffd23f', i: '🥇' }, { n: 'Diamante', m: 1600, c: '#7fdcff', i: '💠' }, { n: 'Leyenda', m: 3000, c: '#c06bff', i: '👑' }];
  const PRICE = { egg: 120, box: 50, cry: 150, frag: 40, en: 30 };
  // productos que se pagan con Telegram Stars (s = Stars). Los de gemas dan el doble la primera vez.
  const PACKS = [
    { k: 'g1', s: 50, g: 100, t: '100 gemas' },
    { k: 'g2', s: 250, g: 550, t: '550 gemas' },
    { k: 'g3', s: 500, g: 1200, t: '1.200 gemas' },
    { k: 'g4', s: 1000, g: 2600, t: '2.600 gemas' },
    { k: 'start', s: 100, g: 300, frags: 60, cry: 1, item: 3, once: 1, t: 'Pack de inicio' },
    { k: 'myth', s: 300, g: 300, myth: 1, t: 'Pack mítico' },
    { k: 'pass', s: 300, g: 0, pass: 1, t: 'Pase premium' },
    { k: 'pass10', s: 600, g: 0, pass: 1, lv: 10, t: 'Pase premium + 10 niveles' },
    { k: 'vip', s: 150, g: 0, vip: 1, sub: 1, t: 'Club VIP (1 mes)' },
    { k: 'xmas', s: 250, g: 600, cp: 150, fr: 8, once: 1, ev: 1, t: 'Pack de Navidad' },
    { k: 'drg', s: 450, g: 500, leg: 33, szn: 1, once: 1, t: 'Pack Dragón Pirotecnia' },
    { k: 'clan', s: 100, g: 0, clan: 1, t: 'Fundar un clan' },
    { k: 'xp1', s: 25, g: 0, xp: 1500, t: 'Poción de experiencia' },
    { k: 'xp2', s: 75, g: 0, xp: 5000, t: 'Gran poción de experiencia' },
    { k: 'chE', s: 60, g: 0, chest: [0, 0, 0, 80, 20], t: 'Cofre épico' },
    { k: 'chL', s: 200, g: 0, chest: [0, 0, 0, 0, 100], t: 'Cofre legendario' }];
  // ---------- sistema de la Temporada 1 (cuentas con S.s1) ----------
  // las criaturas suben solo con experiencia de combate; cada 10 niveles se despiertan con esencias;
  // runas y esferas no suben de nivel (solo la mascota); Épico y Legendario solo de cofres con estrellas o de los guardianes de la historia;
  // un objeto repetido se cambia solo por monedas (Común, Poco común) o gemas (Raro o mejor)
  const XP_NEED = v => 60 + 15 * v, AWAKE = { 10: 5, 20: 10, 30: 20, 40: 30 }, DUP_PAY = [{ c: 60 }, { c: 120 }, { g: 15 }, { g: 40 }, { g: 100 }];
  const XP_GAIN = { win: 40, loss: 20, boss: 30, clan: 30 };
  let LASTDUP = null; // repetidos convertidos en la última acción (se devuelven al juego para avisar)
  // ---------- clanes ----------
  // max: miembros · tro: copas para fundar · atk: ataques de guerra al día · don: regalos de energía al día
  // war: premio de la guerra diaria [monedas, gemas] a los que atacaron (gana / empate / pierde) · wk: gemas del ranking semanal por puesto (1º, 2º, 3º, del 4º al 10º)
  // mis: misiones semanales del clan (objetivo = per × miembros, mínimo 5 miembros), premio a todos los del clan
  const CLAN = { max: 30, tro: 300, atk: 2, don: 5, wmin: 10, war: { w: [300, 15], d: [200, 10], l: [100, 5] }, wk: [200, 120, 80, 30],
    mis: [{ k: 'win', n: 'Ganad combates', per: 10, c: 200, g: 15 }, { k: 'boss', n: 'Daño al jefe del viernes', per: 3000, c: 200, g: 15 }, { k: 'star', n: 'Estrellas en las guerras', per: 3, c: 250, g: 20 }],
    EMB: 12 }; // escudos de clan: clan/e0.webp … clan/e11.webp
  const clanDay = now => new Date(now).toISOString().slice(0, 10);
  const clanWk = now => Math.floor((Math.floor(now / 864e5) - 4) / 7); // semanas de lunes a domingo (hora UTC)
  const clanGoal = (m, n) => m.per * Math.max(5, n | 0);
  // oferta del día (con gemas): una distinta cada día, igual para todos
  const OFFERS = [
    { k: 'evo', t: 'Pack de evolución', d: '80 fragmentos y 1 cristal de evolución', p: 150, was: 230, give: { frags: 80, cry: 1 } },
    { k: 'boost', t: 'Energía y monedas', d: 'Energía llena y 1.500 monedas', p: 60, was: 100, give: { en: 1, coins: 1500 } },
    { k: 'rare', t: 'Cofre brillante', d: 'Un objeto raro o mejor', p: 120, was: 200, give: { item: [0, 0, 70, 25, 5] } },
    { k: 'coins', t: 'Saco de monedas', d: '4.000 monedas', p: 90, was: 150, give: { coins: 4000 } },
    { k: 'cry2', t: 'Doble cristal', d: '2 cristales de evolución', p: 220, was: 300, give: { cry: 2 } }];
  // mercado con monedas: 6 cosas al día, distintas para cada jugador
  // perfil: avatares y marcos
  const AVATARS = [{ n: 'Explorador' }, { n: 'Llama' }, { n: 'Marea' }, { n: 'Flor' }, { n: 'Chispa', g: 80 }, { n: 'Montaraz', g: 80 }, { n: 'Sombra', g: 80 }, { n: 'Caballera', g: 80 }, { n: 'Navideño', ev: 1 }];
  const FRAMES = [{ n: 'Novato' }, { n: 'Bronce' }, { n: 'Plata', lg: 1 }, { n: 'Oro', lg: 2 }, { n: 'Diamante', lg: 3 }, { n: 'Leyenda', lg: 4 }, { n: 'VIP', vip: 1 }, { n: 'Fuego', g: 250 }, { n: 'Navidad', ev: 1 }, { n: 'Pionero', pio: 1 }, { n: 'Top 1 Beta', bt: 1 }, { n: 'Top 2 Beta', bt: 2 }, { n: 'Top 3 Beta', bt: 3 }];
  const ARENAS = [{ k: 'arena', n: 'Coliseo' }, { k: 'arena_volcano', n: 'Volcán', g: 250 }, { k: 'arena_ice', n: 'Glaciar', g: 250 }, { k: 'arena_temple', n: 'Templo celeste', g: 450, lg: 2 }, { k: 'arena_abyss', n: 'Abismo', g: 700, lg: 3 }, { k: 'arena_xmas', n: 'Aldea nevada', ev: 1 }, { k: 'arena_sea', n: 'Mar Abisal', g: 400 }, { k: 'arena_forest', n: 'Bosque Ancestral', g: 400 }, { k: 'arena_storm', n: 'Pico de la Tormenta', g: 450 }, { k: 'arena_mine', n: 'Mina de Cristal', g: 450 }, { k: 'arena_social', n: 'Coliseo de las Estrellas', soc: 1 }];
  const ST_AR = ['arena_volcano', 'arena_sea', 'arena_forest', 'arena_storm', 'arena_mine', 'arena_ice', 'arena_temple', 'arena_abyss'];
  // ---------- pase de batalla: uno por mes, 30 niveles ----------
  const BP_LV = 30, BP_XP = 450, BP_LVL_GEMS = 50;
  const BP_PTS = { win: 30, loss: 10, exp: 20, task: 150 };
  function bpReward(lv, prem, szn) {
    if (!prem) {
      if (lv === 5) return { item: [0, 60, 40, 0, 0], t: 'Objeto poco común o raro' };
      if (lv === 10) return { av: 4, t: 'Avatar «Chispa»' };
      if (lv === 15) return { ess: 10, t: '10 esencias míticas' };
      if (lv === 20) return { cry: 1, t: '1 cristal de evolución' };
      if (lv === 25) return { ess: 20, t: '20 esencias míticas' };
      if (lv === 30) return { ar: 1, t: 'Arena «Volcán»' };
      return lv % 3 === 0 ? { en: 1, t: 'Energía llena' } : lv % 2 ? { coins: 300, t: '300 monedas' } : { frags: 15, t: '15 fragmentos' };
    }
    if (lv === 5) return { item: [0, 0, 0, 100, 0], t: 'Objeto épico' };
    if (lv === 10) return { fr: 7, t: 'Marco «Fuego»' };
    if (lv === 15) return { cry: 2, egg: 1, t: '2 cristales y 1 huevo' };
    if (lv === 20) return { ar: 2, t: 'Arena «Glaciar»' };
    if (lv === 25) return { item: [0, 0, 0, 0, 100], t: 'Objeto legendario' };
    if (lv === 30) return szn === 1 ? { leg: 32, t: 'Aurín (Fénix Aurora), legendaria' } : { myth: 17, t: 'Solín, criatura mítica' };
    return lv % 3 === 0 ? { item: [0, 0, 100, 0, 0], t: 'Objeto raro' } : { gems: 50, t: '50 gemas' };
  }
  const bpId = now => day(now).slice(0, 7);
  function bpEnd(now) { const d = new Date(now); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1); }
  // diciembre de 2026 es la Beta (0); la Temporada 1 empieza en enero de 2027
  function bpSeason(now) { const d = new Date(now); return Math.max(0, (d.getUTCFullYear() - 2027) * 12 + d.getUTCMonth() + 1); }
  const sznName = n => n ? `Temporada ${n}` : 'Temporada Beta';
  function bpInit(S, now) { const id = bpId(now); if (!S.bp || S.bp.id !== id) S.bp = { id, xp: 0, prem: 0, f: [], p: [] }; return S.bp; }
  const bpLevel = bp => Math.min(BP_LV, Math.floor(bp.xp / BP_XP));
  function bpAdd(S, now, k) { evAdd(S, now, k); const bp = bpInit(S, now); bp.xp = Math.min(BP_LV * BP_XP, bp.xp + (BP_PTS[k] || 0) * (k === 'task' && isVip(S, now) ? 2 : 1)); }
  function grantReward(S, r, rnd) {
    if (r.coins) S.coins += r.coins; if (r.gems) S.gems += r.gems; if (r.frags) S.frags += r.frags; if (r.cry) S.crystals += r.cry; if (r.ess) S.ess = (S.ess || 0) + r.ess;
    if (r.en) { S.en = Math.max(S.en, EN_MAX); }
    let it = null; if (r.item) it = addItem(S, pick(TYPES, rnd), pick(ELS, rnd), randRarity(rnd, r.item), 1); // lo que promete el premio se cumple también en la Temporada 1
    if (r.egg) { const have = new Set(S.cr.map(c => c.l)), free = NORMAL.filter(i => !have.has(i)); if (free.length) addCreature(S, pick(free, rnd), 0, 1); else S.frags += 40; }
    const o = own(S); if (r.av != null && !o.av.includes(r.av)) o.av.push(r.av); if (r.fr != null && !o.fr.includes(r.fr)) o.fr.push(r.fr); if (r.ar != null) { o.ar = o.ar || []; if (!o.ar.includes(r.ar)) o.ar.push(r.ar); }
    if (r.myth != null) { if (S.cr.some(c => c.l === r.myth)) S.ess = (S.ess || 0) + 100; else addCreature(S, r.myth, 0, 1); }
    if (r.leg != null) { if (S.cr.some(c => c.l === r.leg)) S.ess = (S.ess || 0) + 200; else addCreature(S, r.leg, 0, 1); }
    return it ? it.i : null;
  }
  // ---------- ligas: divisiones y fin de temporada (cada mes) ----------
  const DIVN = ['III', 'II', 'I'];
  function division(S, t) { t = t ?? S.tro; const li = league(S, t); if (li >= LEAGUE.length - 1) return { li, d: -1, name: LEAGUE[li].n }; const lo = LEAGUE[li].m, hi = LEAGUE[li + 1].m, d = Math.min(2, Math.floor((t - lo) / ((hi - lo) / 3))); return { li, d, name: `${LEAGUE[li].n} ${DIVN[d]}` }; }
  const divKey = (S, t) => { const v = division(S, t); return v.li * 3 + Math.max(0, v.d); };
  const SZN = [
    { coins: 500, gems: 20, reset: null },
    { coins: 1500, gems: 50, reset: 300 },
    { coins: 3000, gems: 120, item: [0, 0, 0, 100, 0], reset: 600 },
    { coins: 6000, gems: 250, ess: 20, reset: 1200 },
    { coins: 8000, gems: 400, ess: 40, reset: 2200 }];
  // al empezar un mes nuevo: premios según la liga en la que terminaste y bajada de copas
  function seasonRoll(S, now) {
    const id = day(now).slice(0, 7); if (!S.szn) { S.szn = id; return false; } if (S.szn === id) return false;
    const li = league(S), R = SZN[li], parts = [];
    S.coins += R.coins; S.gems += R.gems; parts.push(`${R.coins.toLocaleString('es')} monedas`, `${R.gems} gemas`);
    if (R.ess) { S.ess = (S.ess || 0) + R.ess; parts.push(`${R.ess} esencias míticas`); }
    if (R.item) { const r = seedR('szn' + S.szn + (S.salt || '')), it = addItem(S, TYPES[Math.floor(r() * 3)], ELS[Math.floor(r() * ELS.length)], 3, 1); parts.push('un objeto épico'); }
    if (S.szn === '2026-12') { const pi = FRAMES.findIndex(f => f.pio); if (!own(S).fr.includes(pi)) own(S).fr.push(pi); S.gems += 200; parts.push('marco «Pionero» y 200 gemas por jugar la Beta'); }
    const before = S.tro; if (R.reset != null && S.tro > R.reset) S.tro = R.reset;
    S.sznRew = { id: S.szn, li, t: parts.join(' · '), from: before, to: S.tro, sg: S.sg || 0, sw: S.sw || 0 }; S.sg = 0; S.sw = 0; S.szn = id; S.bestDiv = divKey(S); return true;
  }
  // ---------- torneo de fin de semana (sábado y domingo, hora UTC) ----------
  const T_FIGHTS = 10, T_EXTRA = 50;
  function tourId(now, S) {
    if (S && S.adm && S.tourTest) return 'test-' + day(now);
    const d = new Date(now), w = d.getUTCDay(); if (w === 6) return day(now); if (w === 0) return day(now - 864e5); return null;
  }
  function tourNext(now) { const d = new Date(now), w = d.getUTCDay(), add = (6 - w + 7) % 7 || 7; return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + add); }
  function tourEnd(now) { const d = new Date(now), w = d.getUTCDay(); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + (w === 6 ? 2 : 1)); }
  function tourInit(S, now) { const id = tourId(now, S); if (!id) return null; if (!S.tour || S.tour.id !== id) { const old = S.tour && !S.tour.paid && S.tour.best != null ? S.tour : null; if (old) S.tourOld = old; S.tour = { id, runs: 0, best: null, run: null }; } return S.tour; }
  // premio según el puesto final (lo calcula el servidor con la clasificación)
  function tourPrize(S, rank, best) {
    const parts = [], cups = S.cups = S.cups || { g: 0, s: 0, b: 0 }; let g = 0, e = 0, c = 100 * (best || 0);
    if (rank === 1) { g = 300; e = 30; cups.g++; parts.push('🏆 Copa de oro'); } else if (rank <= 10) { g = 150; e = 15; cups.s++; parts.push('🥈 Copa de plata'); } else if (rank <= 50) { g = 60; e = 5; cups.b++; parts.push('🥉 Copa de bronce'); }
    S.gems += g; S.ess = (S.ess || 0) + e; S.coins += c; if (g) parts.push(`${g} gemas`); if (e) parts.push(`${e} esencias`); if (c) parts.push(`${c} monedas`);
    return `Torneo: quedaste ${rank}.º${parts.length ? ' · ' + parts.join(' · ') : ''}`;
  }
  // ---------- jefe mundial (los viernes, hora UTC) ----------
  const BOSS_ATT = 3, BOSS_ROUNDS = 6, BOSS_NAME = 'Golem de Magma';
  // el viernes del jefe va por la hora de Cuba (UTC-5): de 00:00 a 24:00 del viernes allí (antes iba por UTC y acababa el viernes a las 19:00 en Cuba)
  const BOSS_TZ = 5 * 36e5, BOSS_TZ_FROM = Date.UTC(2026, 11, 26, 5);
  const bossT = now => now >= BOSS_TZ_FROM ? now - BOSS_TZ : now, bossZ = now => now >= BOSS_TZ_FROM ? BOSS_TZ : 0;
  function bossId(now, S) { if (S && S.adm && S.bossTest) return 'test-' + day(now); const t = bossT(now); return new Date(t).getUTCDay() === 5 ? day(t) : null; }
  function bossNext(now) { const t = Math.max(bossT(now), BOSS_TZ_FROM - BOSS_TZ), d = new Date(t), w = d.getUTCDay(), add = (5 - w + 7) % 7 || 7; return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + add) + BOSS_TZ; }
  function bossEnd(now) { const t = bossT(now), d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1) + bossZ(now); }
  function bossInit(S, now) { const id = bossId(now, S); if (!id) return null; if (!S.boss || S.boss.id !== id) { if (S.boss && !S.boss.paid && S.boss.dmg > 0) S.bossOld = S.boss; S.boss = { id, att: 0, dmg: 0, best: 0 }; } return S.boss; }
  // el jefe pega en proporción a la vida de tu equipo (para que aguantes las 6 rondas), pero su defensa es fija: cuanto más fuerte tu equipo, más daño haces
  function bossFoe(S) {
    const my = fightTeam(S).slice(0, 3), n = Math.max(1, my.length), hp = my.reduce((m, c) => m + stats(S, c).hp, 0) / n, sp = Math.max(...my.map(c => stats(S, c).spd), 10);
    const atk = Math.round(hp * .2 / (1.15 * 60 / (60 + my.reduce((m, c) => m + stats(S, c).def, 0) / n)));
    return { name: BOSS_NAME, tro: 0, boss: 1, items: [], team: [{ l: 0, s: 2, v: 99, eq: {}, boss: { n: BOSS_NAME, k: 'fire', lv: 99, hp: 9999999, ref: Math.round(hp * 3), atk, def: 60, spd: sp + 4, rounds: BOSS_ROUNDS } }] };
  }
  function bossPrize(S, rank, dead, dmg, rnd) {
    const parts = []; let g = 0, e = 0; const c = Math.min(5000, Math.round(dmg / 4));
    if (rank === 1) { g = 300; e = 30; } else if (rank <= 10) { g = 150; e = 15; } else if (rank <= 100) { g = 50; e = 5; }
    if (dead) { g += 100; const it = addItem(S, pick(TYPES, rnd), pick(ELS, rnd), 3, 1); parts.push('cofre de victoria: objeto épico'); }
    S.coins += c; S.gems += g; S.ess = (S.ess || 0) + e; parts.unshift(`${c.toLocaleString('es')} monedas`); if (g) parts.push(`${g} gemas`); if (e) parts.push(`${e} esencias`);
    return `Jefe mundial: ${dead ? '¡derrotado entre todos!' : 'sobrevivió esta vez'} · quedaste ${rank}.º en daño · ${parts.join(' · ')}`;
  }
  // ---------- nombres puestos por el jugador (equipo y criaturas) ----------
  const BAD = /(puta|puto|mierda|cabr[oó]n|pendej|maric|polla|co[ñn]o|verga|culer|zorra|joder|hitler|nazi|fuck|shit|bitch|dick|cunt|nigg|fag|porn|sex)/i;
  function cleanName(x, max) { return String(x || '').replace(/[<>&"'`\\\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g, '').replace(/\s+/g, ' ').trim().slice(0, max); }
  function checkName(x, max) { const n = cleanName(x, max + 1); if (n.length > max) throw E(`Máximo ${max} caracteres`); if (n && n.length < 2) throw E('Mínimo 2 caracteres'); if (BAD.test(n.replace(/[^a-zñáéíóú]/gi, ''))) throw E('Ese nombre no está permitido'); return n; }

  // ---------- logros: retos de largo plazo con premio por cada escalón ----------
  function stInit(S) { if (!S.st) S.st = { win: S.wins || 0, fight: S.games || 0 }; return S.st; }
  function stAdd(S, k, n) { const st = stInit(S); st[k] = (st[k] || 0) + (n || 1); }
  const ACH = [
    { k: 'win', i: '⚔️', t: 'Gana # combates', g: [10, 50, 200, 1000], r: [{ gems: 10 }, { gems: 25 }, { gems: 50 }, { gems: 120 }] },
    { k: 'fight', i: '🎮', t: 'Juega # combates', g: [25, 100, 500], r: [{ coins: 500 }, { coins: 1500 }, { coins: 4000 }] },
    { k: 'tmax', i: '🏆', t: 'Llega a # trofeos', g: [300, 800, 1600, 3000], r: [{ gems: 20 }, { gems: 50 }, { gems: 100, ess: 10 }, { gems: 200, ess: 20 }] },
    { k: 'col', i: '📖', t: 'Ten # criaturas distintas', g: [6, 12, 17], r: [{ gems: 20 }, { gems: 50 }, { gems: 100 }] },
    { k: 'myth', i: '✨', t: 'Ten # criaturas míticas', t1: 'Ten 1 criatura mítica', g: [1, 3, 6], r: [{ ess: 10 }, { ess: 20 }, { ess: 40 }] },
    { k: 'evo', i: '🧬', t: 'Evoluciona criaturas # veces', g: [3, 10, 30], r: [{ frags: 50 }, { frags: 120 }, { frags: 300 }] },
    { k: 'final', i: '👑', t: 'Ten # criaturas en forma final', t1: 'Ten 1 criatura en forma final', g: [1, 5, 12], r: [{ cry: 1 }, { cry: 2 }, { cry: 3 }] },
    { k: 'lvl', i: '⬆️', t: 'Sube # niveles a tus criaturas', g: [50, 250, 1000], r: [{ coins: 1000 }, { coins: 3000 }, { coins: 8000 }] },
    { k: 'expClaim', i: '🗺️', t: 'Completa # expediciones', g: [10, 50, 200], r: [{ gems: 10 }, { gems: 25 }, { gems: 60 }] },
    { k: 'chest', i: '🎁', t: 'Abre # cofres diarios', g: [7, 30, 100], r: [{ gems: 15 }, { gems: 40 }, { gems: 100 }] },
    { k: 'item', i: '💍', t: 'Mejora o vende # objetos', g: [10, 50, 150], r: [{ coins: 800 }, { coins: 2500 }, { coins: 6000 }] },
    { k: 'tour', i: '🥇', t: 'Juega # torneos', t1: 'Juega 1 torneo', g: [1, 5, 20], r: [{ ess: 5 }, { ess: 10 }, { ess: 20 }] },
    { k: 'boss', i: '🌋', t: 'Ataca # veces al jefe mundial', g: [3, 15, 50], r: [{ coins: 1000 }, { coins: 3000 }, { gems: 50 }] },
    { k: 'ref', i: '🤝', t: 'Invita a # amigos que jueguen', t1: 'Invita a 1 amigo que juegue', g: [1, 3, 10], r: [{ gems: 30 }, { gems: 80 }, { gems: 250 }] }];
  function achVal(S, k) {
    const st = stInit(S);
    if (k === 'tmax') { st.tmax = Math.max(st.tmax || 0, S.tro || 0); return st.tmax; }
    if (k === 'col') return new Set(S.cr.filter(c => !LINES[c.l].myth).map(c => c.l)).size;
    if (k === 'myth') return new Set(S.cr.filter(c => LINES[c.l].myth).map(c => c.l)).size;
    if (k === 'final') return S.cr.filter(c => c.s === 2).length;
    if (k === 'ref') return S.refN || 0;
    return st[k] || 0;
  }
  const achDone = (S, a) => (S.ach && S.ach[a.k]) | 0;
  const achReady = (S, a) => { const d = achDone(S, a); return d < a.g.length && achVal(S, a.k) >= a.g[d]; };
  const achTxt = (a, g) => g === 1 && a.t1 ? a.t1 : a.t.replace('#', g.toLocaleString('es'));
  const achCount = S => ACH.filter(a => achReady(S, a)).length;
  // misiones permanentes de redes sociales: una vez cada una; al completarlas todas, fondo de batalla exclusivo
  const SOCIAL = [
    { k: 'tg', n: 'Únete al canal oficial de Telegram', b: 'Telegram', u: 'https://t.me/criaturix_oficial' },
    { k: 'yt', n: 'Suscríbete al canal de YouTube', b: 'YouTube', u: 'https://youtube.com/@criaturix_bot' },
    { k: 'ig', n: 'Síguenos en Instagram', b: 'Instagram', u: 'https://www.instagram.com/criaturix_game' },
    { k: 'x', n: 'Síguenos en X', b: 'X', u: 'https://x.com/Criaturix_game' },
    { k: 'fb', n: 'Síguenos en Facebook', b: 'Facebook', u: 'https://www.facebook.com/profile.php?id=61597355496712' }];
  const SOC_GEMS = 50, SOC_WAIT = 8000;
  const socInit = S => { if (!S.soc) S.soc = { go: {}, ok: [] }; S.soc.go = S.soc.go || {}; S.soc.ok = S.soc.ok || []; return S.soc; };
  const socAll = S => !!S.soc && SOCIAL.every(x => (S.soc.ok || []).includes(x.k));
  const socLeft = S => SOCIAL.filter(x => !(S.soc && (S.soc.ok || []).includes(x.k))).length;
  const rewTxt = r => [r.gems && `${r.gems} gemas`, r.coins && `${r.coins} monedas`, r.frags && `${r.frags} fragmentos`, r.cry && `${r.cry} cristal${r.cry > 1 ? 'es' : ''}`, r.ess && `${r.ess} esencias míticas`].filter(Boolean).join(' · ');

  // ---------- evento de Navidad (15 de diciembre - 6 de enero, hora UTC) ----------
  // Temporada 1 (enero de 2027): premios en dinero (dólares, pagados en TON) para el top 3 de Leyenda y Diamante
  const S1 = { from: Date.UTC(2027, 0, 1), to: Date.UTC(2027, 1, 1), usd: { 4: [20, 12, 8], 3: [5, 3, 2] } };
  const EV = { id: 'xmas26', n: 'Navidad mágica', from: Date.UTC(2026, 11, 15), to: Date.UTC(2027, 0, 7) };
  const EV_PTS = { win: 3, loss: 1, exp: 2, task: 5 }, EV_GIFT = 15;
  // regalo diario: cada día uno distinto; el 25 de diciembre y el 1 de enero, regalo grande
  function evGiftOf(now) {
    const d = day(now); if (d.endsWith('-12-25')) return { cp: 40, gems: 100, ess: 10, t: '¡Regalo de Navidad! 40 copos · 100 gemas · 10 esencias' };
    if (d.endsWith('-01-01')) return { cp: 40, gems: 60, cry: 1, t: '¡Feliz año! 40 copos · 60 gemas · 1 cristal' };
    if (d.endsWith('-01-06')) return { cp: 30, gems: 50, ess: 10, t: '¡Reyes! 30 copos · 50 gemas · 10 esencias' };
    const R = [{ coins: 400, t: '400 monedas' }, { frags: 20, t: '20 fragmentos' }, { gems: 15, t: '15 gemas' }, { ess: 4, t: '4 esencias míticas' }, { en: 1, t: 'Energía llena' }, { coins: 600, t: '600 monedas' }, { gems: 25, t: '25 gemas' }];
    const r = R[((Math.floor((now - EV.from) / 864e5) % R.length) + R.length) % R.length]; return { cp: EV_GIFT, ...r, t: `${EV_GIFT} copos · ${r.t}` };
  }
  const EV_SHOP = [
    { k: 'av', n: 'Avatar «Navideño»', c: 200, av: 8, max: 1 },
    { k: 'fr', n: 'Marco «Navidad»', c: 250, fr: 8, max: 1 },
    { k: 'ar', n: 'Arena «Aldea nevada»', c: 400, ar: 5, max: 1 },
    { k: 'gems', n: '50 gemas', c: 60, gems: 50, max: 5 },
    { k: 'ess', n: '10 esencias míticas', c: 70, ess: 10, max: 5 },
    { k: 'cry', n: '1 cristal de evolución', c: 80, cry: 1, max: 3 },
    { k: 'egg', n: 'Huevo de criatura nueva', c: 120, egg: 1, max: 2 }];
  // skins de Navidad: solo cambian el aspecto; se compran con copos (durante el evento) o con gemas
  const SKINS = [
    { k: 'xm_drakon', l: 0, s: 0, n: 'Drakón navideño', c: 150, g: 150 },
    { k: 'xm_tiburex', l: 3, s: 0, n: 'Tiburex navideño', c: 150, g: 150 },
    { k: 'xm_espinox', l: 6, s: 0, n: 'Espinox navideño', c: 150, g: 150 },
    { k: 'xm_infernyx', l: 0, s: 2, n: 'Infernyx navideño', c: 250, g: 250 },
    { k: 'xm_abyssor', l: 3, s: 2, n: 'Abyssor navideño', c: 250, g: 250 },
    { k: 'xm_sylvarok', l: 6, s: 2, n: 'Sylvarok navideño', c: 250, g: 250 }];
  const skinOf = c => { const d = c && c.sk && SKINS.find(x => x.k === c.sk); return d && d.l === c.l && d.s === c.s ? d.k : null; };
  const evOn = (now, S) => (now >= EV.from && now < EV.to) || !!(S && S.adm && S.evTest);
  function evInit(S, now) { if (!S.ev || S.ev.id !== EV.id) S.ev = { id: EV.id, cp: 0, gd: '', got: {} }; return S.ev; }
  function evAdd(S, now, k) { if (!evOn(now, S) || !EV_PTS[k]) return; evInit(S, now).cp += EV_PTS[k]; }
  // ---------- Club VIP y amigos ----------
  const VIP_GEMS = 20, REF_GEMS = 100, REF_DAYS = 3, REF_BIG = 5;
  const isVip = (S, now) => (S.vip || 0) > now;
  const refCode = uid => (uid * 7 + 13).toString(36);
  const refUid = code => { const n = parseInt(String(code || ''), 36); return n > 13 && (n - 13) % 7 === 0 ? (n - 13) / 7 : 0; };
  const MK_N = 6, MK_REFRESH = 20, MK_IPRICE = [400, 1100, 3000, 8000, 20000], PITY = 10;
  // anuncios recompensados: máximo por día
  const ADS = { en: 5, coins: 10, exp: 6, dbl: 5 }, AD_EN = 2, AD_TASK = 5;
  const ZONES = { fire: 'Volcán Rugiente', water: 'Cueva Marina', plant: 'Bosque Susurrante', elec: 'Torre de la Tormenta', earth: 'Minas de Cristal', ice: 'Picos Helados', light: 'Templo del Alba', shadow: 'Ruinas Sombrías' };
  const DURS = [2, 4, 6], SMB = [1, 1.25, 1.5], MAST_MAX = 10;
  const TASKS = [{ k: 'win', n: 3, t: 'Gana 3 combates' }, { k: 'fight', n: 5, t: 'Juega 5 combates' }, { k: 'expSend', n: 2, t: 'Manda 2 expediciones' }, { k: 'expClaim', n: 2, t: 'Recoge 2 expediciones' }, { k: 'lvl', n: 3, t: 'Sube 3 niveles a tus criaturas' }, { k: 'chest', n: 1, t: 'Abre el cofre diario' }, { k: 'win', n: 5, t: 'Gana 5 combates' }, { k: 'item', n: 1, t: 'Evoluciona o vende un objeto' }];
  const FOES = ['Kaito_99', 'LunaMaster', 'Rex del Norte', 'SombraZ', 'Mika_Pro', 'ElDragón77'];
  const STORY_N = 3;

  // rueda de elementos y poderes
  const BEATS = { fire: ['ice', 'plant'], ice: ['plant', 'earth'], plant: ['earth', 'water'], earth: ['water', 'elec'], water: ['elec', 'fire'], elec: ['fire', 'ice'], light: ['shadow'], shadow: ['light'] };
  const SK = {
    fire: [{ n: 'Garra ígnea', d: 'Golpe de fuego a un rival.', t: 'one', p: 1, cd: 0 },
      { n: 'Llamarada', d: 'Gran daño y quema 2 turnos.', t: 'one', p: 1.6, cd: 2, fx: 'burn' },
      { n: 'Erupción', d: 'Un volcán lanza lava sobre todos los rivales.', t: 'all', p: 1.15, cd: 4 },
      { n: 'Furia del Rey Dragón', d: 'Lluvia de cristales de magma: daño enorme a todos y los quema.', t: 'all', p: 1.8, cd: 5, fx: 'burn' }],
    water: [{ n: 'Mordisco', d: 'Mordisco a un rival.', t: 'one', p: 1, cd: 0 },
      { n: 'Muro de agua', d: 'Escudo para todo tu equipo.', t: 'shieldAll', p: .22, cd: 3 },
      { n: 'Tsunami', d: 'Una ola gigante daña a todos y cura un poco a tu equipo.', t: 'all', p: .95, cd: 4, heal: .12 },
      { n: 'Abismo Eterno', d: 'Un remolino abisal arrasa a los rivales y protege a tu equipo.', t: 'all', p: 1.5, cd: 5, shield: .25 }],
    plant: [{ n: 'Latigazo', d: 'Látigo de lianas a un rival.', t: 'one', p: 1, cd: 0 },
      { n: 'Espinas venenosas', d: 'Daño y veneno 3 turnos.', t: 'one', p: 1.2, cd: 2, fx: 'poison' },
      { n: 'Floración', d: 'Brota una flor sobre cada aliado y lo cura mucho.', t: 'healAll', p: .3, cd: 4 },
      { n: 'Juicio del Bosque', d: 'Raíces de espinas brotan bajo los rivales: daño, veneno y curación.', t: 'all', p: 1.4, cd: 5, fx: 'poison', heal: .15 }],
    elec: [{ n: 'Zarpazo eléctrico', d: 'Zarpazo cargado de chispas a un rival.', t: 'one', p: 1, cd: 0 },
      { n: 'Descarga', d: 'Un rayo cae sobre un rival y lo aturde: pierde su próximo turno.', t: 'one', p: 1.3, cd: 3, fx: 'stun' },
      { n: 'Cadena de rayos', d: 'Un rayo salta de rival en rival.', t: 'all', p: 1.05, cd: 4 },
      { n: 'Juicio del Trueno', d: 'Una tormenta descarga rayos sobre todos: daño enorme y puede aturdirlos.', t: 'all', p: 1.6, cd: 5, fx: 'stun', ch: .5 }],
    earth: [{ n: 'Embestida', d: 'Carga con todo su peso contra un rival.', t: 'one', p: 1, cd: 0 },
      { n: 'Muro de roca', d: 'Levanta un muro: escudo grande para sí mismo.', t: 'self', p: .45, cd: 3 },
      { n: 'Terremoto', d: 'La tierra se abre bajo todos los rivales.', t: 'all', p: 1.1, cd: 4 },
      { n: 'Furia del Titán', d: 'Puños de roca salen del suelo: daño masivo y escudo para tu equipo.', t: 'all', p: 1.55, cd: 5, shield: .2 }],
    ice: [{ n: 'Mordisco helado', d: 'Mordisco de hielo a un rival.', t: 'one', p: 1, cd: 0 },
      { n: 'Fragmento de hielo', d: 'Daño y lo ralentiza: actuará el último.', t: 'one', p: 1.3, cd: 2, fx: 'slow' },
      { n: 'Ventisca', d: 'Un tornado de nieve daña y ralentiza a todos.', t: 'all', p: 1, cd: 4, fx: 'slow' },
      { n: 'Cero Absoluto', d: 'Congela a todos los rivales: pierden su próximo turno.', t: 'all', p: 1.2, cd: 5, fx: 'stun', ch: 1 }],
    light: [{ n: 'Golpe radiante', d: 'Puñetazo de luz a un rival.', t: 'one', p: 1, cd: 0 },
      { n: 'Rayo sagrado', d: 'Un haz de luz cae del cielo. Muy fuerte contra Sombra.', t: 'one', p: 1.5, cd: 2 },
      { n: 'Bendición', d: 'Cura a tu equipo y le quita quemaduras, venenos y maldiciones.', t: 'healAll', p: .22, cd: 4, cleanse: 1 },
      { n: 'Amanecer Celestial', d: 'Un sol alado arrasa a los rivales y cura mucho a tu equipo.', t: 'all', p: 1.3, cd: 5, heal: .25 }],
    shadow: [{ n: 'Garra sombría', d: 'Zarpazo de sombra a un rival.', t: 'one', p: 1, cd: 0 },
      { n: 'Maldición', d: 'Daño y lo maldice: recibe un 30% más de daño 2 turnos.', t: 'one', p: 1.1, cd: 3, fx: 'curse' },
      { n: 'Drenaje', d: 'Roba la vida de un rival y se cura.', t: 'one', p: 1.45, cd: 4, drain: .6 },
      { n: 'Eclipse', d: 'La luz se apaga: daño a todos los rivales y roba su vida.', t: 'all', p: 1.4, cd: 5, drain: .35 }]
  };
  // definitivas únicas de las míticas (sustituyen a la 4.ª técnica)
  const MSK = {
    light: { n: 'Resurrección Solar', d: 'Daño de luz a todos los rivales y revive a un aliado caído con el 30 % de vida (una vez por combate). Si no hay ninguno, cura un 20 % a tu equipo.', t: 'all', p: 1.45, cd: 5, my: 'revive' },
    shadow: { n: 'Ilusión de Nueve Colas', d: 'Daño a todos y crea una ilusión: el próximo ataque que reciba falla y se lo devuelve al atacante.', t: 'all', p: 1.1, cd: 5, my: 'mirror' },
    water: { n: 'Marea Viva', d: 'Daño a todos y tu equipo se cura un 10 % al empezar cada uno de sus 3 próximos turnos.', t: 'all', p: 1.2, cd: 5, my: 'regen' },
    ice: { n: 'Glaciar Eterno', d: 'Daño a todos y los congela: pierden su próximo turno, y el rival más fuerte, dos.', t: 'all', fx: 'stun', ch: 1, p: 1.05, cd: 5, my: 'glacier' },
    elec: { n: 'Relámpago Doble', d: 'Daño a todos y vuelve a actuar justo después.', t: 'all', p: 1.95, cd: 5, my: 'double' },
    fire: { n: 'Gran Pirotecnia', d: 'Fuegos artificiales sobre todos los rivales: daño enorme y los quema.', t: 'all', p: 1.9, cd: 5, fx: 'burn', ch: 1 },
    plant: { n: 'Raíces Eternas', d: 'Daño a todos, los envenena, cura un 15 % a tu equipo y ninguno puede bajar de 1 de vida hasta su próximo turno.', t: 'all', p: 1.85, cd: 5, fx: 'poison', heal: .15, my: 'roots' },
  };
  // técnica propia de cada línea (sustituye a la 2.ª técnica del elemento). v = cómo se dibuja en el combate
  // mecánicas: hits (varios golpes), exec (+60 % si el rival tiene menos del 40 % de vida), pierce (atraviesa escudos),
  // dodge (esquiva el próximo ataque), heal/shield en un ataque a un rival = para sí mismo, ch = probabilidad del efecto
  const SIG = [
    { n: 'Mordisco de magma', d: 'Colmillos de lava que lo queman 2 turnos. Si el rival tiene menos del 40 % de vida, hace un 60 % más.', t: 'one', p: 1.6, cd: 2, exec: 1, fx: 'burn', v: { k: 'slash', s: 'fire_claw' } },
    { n: 'Coraza de brasas', d: 'Embiste con su caparazón al rojo: daño, lo quema y se protege con un escudo.', t: 'one', p: 1.05, cd: 3, fx: 'burn', shield: .2, v: { k: 'rise', s: 'fire_volcano' } },
    { n: 'Plumas ígneas', d: 'Tres plumas de fuego seguidas que lo queman 2 turnos.', t: 'one', p: .58, hits: 3, fx: 'burn', cd: 2, v: { k: 'spot', s: 'sig_plumas' } },
    { n: 'Frenesí del tiburón', d: 'Mordisco salvaje que le roba vida al rival.', t: 'one', p: 1.35, cd: 2, drain: .4, v: { k: 'slash', s: 'water_jaws' } },
    { n: 'Abrazo de tentáculos', d: 'Atrapa al rival en un remolino: daño, lo ralentiza y se protege con un escudo.', t: 'one', p: 1.05, cd: 3, fx: 'slow', shield: .2, v: { k: 'spot', s: 'water_vortex' } },
    { n: 'Chorro a presión', d: 'Un géiser que atraviesa los escudos.', t: 'one', p: 1.55, cd: 2, pierce: 1, v: { k: 'rise', s: 'water_geyser' } },
    { n: 'Espina perforante', d: 'Atraviesa los escudos y envenena 3 turnos.', t: 'one', p: 1.25, cd: 2, fx: 'poison', pierce: 1, v: { k: 'slash', s: 'plant_whip' } },
    { n: 'Esporas curativas', d: 'Cura a tu equipo y le quita quemaduras, venenos y maldiciones.', t: 'healAll', p: .12, cd: 3, cleanse: 1, v: { k: 'heal', s: 'plant_lotus' } },
    { n: 'Combo de bambú', d: 'Dos golpes de bambú seguidos.', t: 'one', p: .8, hits: 2, cd: 2, v: { k: 'slash', s: 'plant_whip' } },
    { n: 'Chispazo veloz', d: 'Un rayo rapidísimo que aturde al rival: pierde su próximo turno.', t: 'one', p: 1.35, cd: 3, fx: 'stun', v: { k: 'rise', s: 'elec_bolt' } },
    { n: 'Uno-dos eléctrico', d: 'Dos puñetazos cargados de electricidad.', t: 'one', p: .98, hits: 2, cd: 2, v: { k: 'slash', s: 'elec_claw' } },
    { n: 'Derrumbe', d: 'Le cae una lluvia de rocas encima: daño y lo ralentiza.', t: 'one', p: 1.25, cd: 2, fx: 'slow', v: { k: 'spot', s: 'earth_rocks' } },
    { n: 'Caparazón de cristal', d: 'Cristales que protegen con un escudo a todo tu equipo.', t: 'shieldAll', p: .16, cd: 3, v: { k: 'guard', s: 'earth_wall' } },
    { n: 'Abrazo glacial', d: 'Lo encierra en hielo: daño, puede congelarlo y se protege con un escudo.', t: 'one', p: .95, cd: 3, fx: 'stun', ch: .25, shield: .15, v: { k: 'spot', s: 'ice_block' } },
    { n: 'Granizo cortante', d: 'Tres esquirlas de hielo seguidas que lo ralentizan.', t: 'one', p: .46, hits: 3, cd: 2, fx: 'slow', v: { k: 'proj', s: 'ice_shard' } },
    { n: 'Destello curativo', d: 'Un destello de luz que daña al rival y cura a quien lo lanza.', t: 'one', p: 1.2, cd: 2, heal: .14, v: { k: 'spot', s: 'light_star' } },
    { n: 'Paso sombrío', d: 'Ataca desde las sombras, lo maldice y se esconde: esquiva el próximo ataque que reciba.', t: 'one', p: 1.25, cd: 3, fx: 'curse', dodge: 1, v: { k: 'spot', s: 'sig_sombra' } },
    { n: 'Garra del sol', d: 'Zarpazo de luz ardiente: daño y quema 2 turnos.', t: 'one', p: 1.35, cd: 2, fx: 'burn', v: { k: 'slash', s: 'light_star' } },
    { n: 'Fuego fatuo', d: 'Llamas fantasma que atraviesan escudos y lo maldicen 2 turnos.', t: 'one', p: 1.25, cd: 3, fx: 'curse', pierce: 1, v: { k: 'spot', s: 'shadow_curse' } },
    { n: 'Arrecife protector', d: 'Un arrecife de coral protege a todo tu equipo con un escudo.', t: 'shieldAll', p: .18, cd: 3, v: { k: 'guard', s: 'water_vortex' } },
    { n: 'Pisotón glaciar', d: 'Pisotón que hiela el suelo: mucho daño y a veces lo congela.', t: 'one', p: 1.3, cd: 3, fx: 'stun', ch: .25, v: { k: 'spot', s: 'ice_block' } },
    { n: 'Colmillo voltaico', d: 'Mordisco eléctrico que a veces aturde. Si el rival tiene menos del 40 % de vida, hace un 60 % más.', t: 'one', p: 1.55, cd: 2, exec: 1, fx: 'stun', ch: .5, v: { k: 'slash', s: 'elec_claw' } },
    { n: 'Brote sanador', d: 'Flores que curan mucho a tu equipo y le quitan los efectos malos.', t: 'healAll', p: .18, cd: 3, cleanse: 1, v: { k: 'heal', s: 'plant_lotus' } },
    { n: 'Garra perforadora', d: 'Cava bajo el rival y le golpea atravesando escudos.', t: 'one', p: 1.5, cd: 2, pierce: 1, v: { k: 'rise', s: 'earth_fist' } },
    { n: 'Planeo chispeante', d: 'Ataca planeando y queda en el aire: esquiva el próximo ataque que reciba.', t: 'one', p: 1.1, cd: 3, dodge: 1, v: { k: 'rise', s: 'elec_bolt' } },
    { n: 'Farol cegador', d: 'Una luz cegadora: daño y la mitad de las veces lo aturde.', t: 'one', p: 1.2, cd: 3, fx: 'stun', ch: .5, v: { k: 'spot', s: 'light_star' } },
    { n: 'Mordisco vampírico', d: 'Muerde y se cura con la mitad del daño que hace.', t: 'one', p: 1.35, cd: 2, drain: .5, v: { k: 'slash', s: 'shadow_claw' } },
    { n: 'Tobogán de hielo', d: 'Se desliza a toda velocidad sobre el hielo: daño y lo ralentiza.', t: 'one', p: 1.35, cd: 2, fx: 'slow', v: { k: 'proj', s: 'ice_shard' } },
    { n: 'Galope de fuego', d: 'Dos coces de fuego seguidas que queman 2 turnos.', t: 'one', p: .85, hits: 2, cd: 2, fx: 'burn', v: { k: 'slash', s: 'fire_claw' } },
    { n: 'Ocho tentáculos', d: 'Cuatro latigazos de tentáculo seguidos que lo ralentizan.', t: 'one', p: .4, hits: 4, cd: 2, fx: 'slow', v: { k: 'spot', s: 'sig_tentaculos' } },
    { n: 'Corte samurái', d: 'Un corte limpio. Si el rival tiene menos del 40 % de vida, hace un 60 % más.', t: 'one', p: 1.6, cd: 2, exec: 1, v: { k: 'slash', s: 'sig_samurai' } },
    { n: 'Zarpa del trueno', d: 'Atraviesa los escudos y a veces lo aturde.', t: 'one', p: 1.45, cd: 2, fx: 'stun', ch: .4, pierce: 1, v: { k: 'slash', s: 'elec_claw' } },
    { n: 'Pluma aurora', d: 'Una pluma de hielo y aurora: daño, lo ralentiza y cura a quien la lanza.', t: 'one', p: 1.4, cd: 2, fx: 'slow', heal: .1, v: { k: 'proj', s: 'ice_shard' } },
    { n: 'Cohete festivo', d: 'Tres cohetes de fuegos artificiales seguidos que lo queman.', t: 'one', p: .56, hits: 3, cd: 2, fx: 'burn', v: { k: 'spot', s: 'sig_cohete' } }];
  // definitiva propia de una legendaria (si no, usa la mítica de su elemento)
  const LMSK = { 32: { n: 'Aurora Boreal', d: 'Una aurora helada cae sobre todos los rivales: mucho daño, los ralentiza y cura a tu equipo.', t: 'all', p: 1.5, cd: 5, fx: 'slow', heal: .18 } };
  // técnicas propias de los 8 guardianes del modo historia (1.ª, 2.ª y definitiva)
  const GSK = [
    [{ n: 'Puño de Magma', d: 'Un puñetazo de roca fundida: mucho daño y quema. Si el rival está débil, hace un 60 % más.', t: 'one', p: 1.75, cd: 2, exec: 1, fx: 'burn', v: { k: 'slash', s: 'fire_claw' } },
     { n: 'Erupción Rugiente', d: 'El volcán estalla bajo todos los rivales: daño y puede quemarlos.', t: 'all', p: 1.25, cd: 3, fx: 'burn', ch: .6, v: { k: 'rise', s: 'fire_volcano' } },
     { n: 'Corazón del Volcán', d: 'Lluvia de lava sobre todos: daño enorme, los quema y se cubre con un escudo de roca.', t: 'all', p: 1.9, cd: 5, fx: 'burn', ch: 1, shield: .2, v: { k: 'rise', s: 'fire_volcano' } }],
    [{ n: 'Colmillos Abisales', d: 'Dos mordiscos desde las profundidades que atraviesan los escudos.', t: 'one', p: .9, hits: 2, pierce: 1, cd: 2, v: { k: 'slash', s: 'water_jaws' } },
     { n: 'Maremoto', d: 'Una ola gigante arrasa a todos los rivales y los ralentiza.', t: 'all', p: 1.2, cd: 3, fx: 'slow', ch: .8, v: { k: 'rise', s: 'water_geyser' } },
     { n: 'Remolino del Leviatán', d: 'Un remolino enorme daña a todos, protege a su equipo y lo cura.', t: 'all', p: 1.55, cd: 5, shield: .25, heal: .15, v: { k: 'spot', s: 'water_vortex' } }],
    [{ n: 'Látigo Milenario', d: 'Lianas antiguas que envenenan al rival y le roban vida.', t: 'one', p: 1.45, cd: 2, fx: 'poison', heal: .2, v: { k: 'slash', s: 'plant_whip' } },
     { n: 'Savia Ancestral', d: 'La savia del bosque cura mucho a todo su equipo.', t: 'healAll', p: .32, cd: 4, v: { k: 'heal', s: 'plant_lotus' } },
     { n: 'Ira del Bosque', d: 'Raíces gigantes brotan bajo los rivales: daño enorme, veneno y curación.', t: 'all', p: 1.75, cd: 5, fx: 'poison', ch: 1, heal: .18, v: { k: 'spot', s: 'sig_tentaculos' } }],
    [{ n: 'Garra de Trueno', d: 'Tres zarpazos eléctricos seguidos a un rival.', t: 'one', p: .7, hits: 3, cd: 2, v: { k: 'slash', s: 'elec_claw' } },
     { n: 'Tormenta del Grifo', d: 'Rayos sobre todos los rivales: daño y puede aturdirlos.', t: 'all', p: 1.15, cd: 4, fx: 'stun', ch: .4, v: { k: 'rise', s: 'elec_bolt' } },
     { n: 'Cielo Desatado', d: 'El cielo entero descarga sobre los rivales: daño enorme y aturde a la mitad.', t: 'all', p: 1.85, cd: 5, fx: 'stun', ch: .5, v: { k: 'rise', s: 'elec_bolt' } }],
    [{ n: 'Puño Sísmico', d: 'Un golpe de roca que aplasta al rival y lo aturde.', t: 'one', p: 1.4, cd: 3, fx: 'stun', v: { k: 'rise', s: 'earth_fist' } },
     { n: 'Muralla de Cañones', d: 'Levanta un muro de roca que protege a todo su equipo.', t: 'shieldAll', p: .3, cd: 4, v: { k: 'guard', s: 'earth_wall' } },
     { n: 'Derrumbe', d: 'Rocas gigantes caen sobre todos los rivales: daño enorme que atraviesa los escudos.', t: 'all', p: 1.8, cd: 5, pierce: 1, v: { k: 'spot', s: 'earth_rocks' } }],
    [{ n: 'Carámbano Gigante', d: 'Un pico de hielo enorme: mucho daño y ralentiza al rival.', t: 'one', p: 1.6, cd: 2, fx: 'slow', v: { k: 'proj', s: 'ice_shard' } },
     { n: 'Ventisca Polar', d: 'Una tormenta de nieve daña y ralentiza a todos los rivales.', t: 'all', p: 1.15, cd: 3, fx: 'slow', ch: 1, v: { k: 'spot', s: 'ice_block' } },
     { n: 'Invierno Eterno', d: 'Congela a todos los rivales: daño y pierden su próximo turno.', t: 'all', p: 1.35, cd: 5, fx: 'stun', ch: .7, v: { k: 'spot', s: 'ice_block' } }],
    [{ n: 'Zarpazo Solar', d: 'Garras de luz que hacen un 60 % más si el rival está débil.', t: 'one', p: 1.6, cd: 2, exec: 1, v: { k: 'slash', s: 'light_star' } },
     { n: 'Halo Protector', d: 'Un halo de luz protege a todo su equipo y lo cura.', t: 'shieldAll', p: .25, cd: 4, heal: .12, v: { k: 'guard', s: 'light_star' } },
     { n: 'Juicio del Sol', d: 'Un rayo de sol cae sobre todos los rivales: daño enorme y su equipo se cura.', t: 'all', p: 1.8, cd: 5, heal: .2, v: { k: 'spot', s: 'light_star' } }],
    [{ n: 'Garra Umbría', d: 'Un zarpazo de sombra que maldice al rival: recibe más daño.', t: 'one', p: 1.45, cd: 2, fx: 'curse', v: { k: 'slash', s: 'shadow_claw' } },
     { n: 'Velo de Sombras', d: 'Daño a todos y los maldice.', t: 'all', p: 1.1, cd: 3, fx: 'curse', ch: .8, v: { k: 'spot', s: 'shadow_curse' } },
     { n: 'Eclipse del Dragón', d: 'La oscuridad lo cubre todo: daño enorme a todos, los maldice y se vuelve esquivo.', t: 'all', p: 1.9, cd: 5, fx: 'curse', ch: 1, dodge: 1, v: { k: 'spot', s: 'sig_sombra' } }]];
  const skill = (u, j) => (j > 0 && u.gd != null && GSK[u.gd] && GSK[u.gd][j - 1]) || (j === 3 && u.myth && (LMSK[u.l] || MSK[u.k])) || (j === 1 && SIG[u.l]) || SK[u.k][j];
  const UNLOCK = 20, MAX_ROUNDS = 60;

  // ---------- utilidades ----------
  function E(msg) { const e = new Error(msg); e.game = true; return e; }
  const day = now => new Date(now).toISOString().slice(0, 10);
  const pick = (a, rnd) => a[Math.floor(rnd() * a.length)];
  const rint = (n, rnd) => Math.floor(rnd() * n);
  function seedR(str) { let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507), h = Math.imul(h ^ (h >>> 13), 3266489909), (h ^= h >>> 16) >>> 0) / 4294967296); }
  // generador con semilla para el combate (mismo resultado en el juego y en el servidor)
  function mulberry(a) { a = a >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function randRarity(rnd, w) { w = w || [60, 25, 10, 4, 1]; let x = rnd() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < w.length; i++) { if ((x -= w[i]) < 0) return i; } return 0; }

  // ---------- partida ----------
  // premios del calendario de entrada (día 1 a 7)
  function dailyPrize(n) { n = Math.max(1, Math.min(7, n | 0)); return { c: 80 + n * 30, g: n === 7 ? 50 : n >= 3 ? 5 + n : 0, f: 2 + n, e: n === 7 ? 12 : 2 }; }
  function fresh(now) { return { v: 1, s1: now >= S1.from ? 1 : undefined, coins: 300, gems: 60, crystals: 0, frags: 10, tro: 0, en: EN_MAX, enTs: now, cr: [], items: [], team: [], nid: 1, daily: '', streak: 0, wins: 0, games: 0, name: '', exp: null }; }
  const cr = (S, id) => S.cr.find(c => c.i === id);
  const item = (S, id) => id == null ? undefined : S.items.find(x => x.i === id);
  function itemBonus(it) { if (!it) return 0; const lv = it.lv || 1; if (it.e === 'any') return it.t === 'pet' ? ANY_P : ANY_I; return it.t === 'pet' ? PBON[it.r] + .0015 * (lv - 1) : IBON[it.r] + .002 * (lv - 1); }
  // equilibrio por línea (vida y ataque), ajustado con simulaciones para que ninguna criatura domine
  const BAL = {"0":[0.984,1.028,1.122],"1":[0.951,0.951,1.023],"2":[1.009,1.032,1.173],"3":[1.077,1.012,1.002],"4":[0.943,0.902,0.969],"5":[1.07,0.981,0.935],"6":[1.131,1.112,0.982],"7":[1.159,1.088,0.77],"8":[1.153,1.165,1.037],"9":[0.911,1.014,1.123],"10":[0.946,1.013,1.125],"11":[0.952,0.982,1.055],"12":[0.976,0.962,0.996],"13":[1.051,1.029,0.863],"14":[1.154,1.17,1.06],"15":[1.109,1.001,0.951],"16":[0.912,0.93,1.056],"17":[0.996,0.969,0.884],"18":[1.047,0.992,1.034],"19":[0.884,0.834,0.809],"20":[1.034,1.026,0.877],"21":[0.868,0.954,1.029],"22":[1.14,1.06,0.79],"23":[1.003,1.012,1.045],"24":[1.043,1.074,1.166],"25":[1.084,1.043,0.977],"26":[1.018,1.004,1.144],"27":[1.133,1.119,0.989],"28":[0.895,0.963,1.032],"29":[0.875,0.83,0.834],"30":[1.015,1.01,0.902],"31":[0.866,0.909,1.043],"32":[1.005,0.955,0.907],"33":[0.839,0.852,0.952]};
  function stats(S, c) {
    const L = LINES[c.l], b = BASE[L.e], r = ROLE[L.r], m = SMUL[c.s] * (1 + (c.v - LMIN[c.s]) * .035), tm = TIER_MUL[tierOf(c.l)], q = (BAL[c.l] && BAL[c.l][c.s]) || 1;
    const eq = c.eq || {}, ka = 1 + itemBonus(item(S, eq.rune)), kd = 1 + itemBonus(item(S, eq.orb)), ks = 1 + itemBonus(item(S, eq.pet));
    return { hp: Math.round(b.hp * r.hp * m * kd * tm * q), atk: Math.round(b.atk * r.atk * m * ka * tm * q), def: Math.round(b.def * r.def * m * kd * tm), spd: Math.round(b.spd * r.spd * m * ks) };
  }
  function power(S, c) { const s = stats(S, c); return Math.round(s.hp * .6 + s.atk * 4 + s.def * 3 + s.spd * 2.5); }
  function league(S, t) { t = t ?? S.tro; let i = 0; LEAGUE.forEach((L, j) => { if (t >= L.m) i = j; }); return i; }
  function energy(S, now) { if (S.en < EN_MAX) { const g = Math.floor((now - S.enTs) / EN_MS); if (g > 0) { S.en = Math.min(EN_MAX, S.en + g); S.enTs = S.en >= EN_MAX ? now : S.enTs + g * EN_MS; } } else S.enTs = now; return S.en; }
  const mem = x => x.cids || (x.cid != null ? [x.cid] : []);
  const busy = (S, id) => !!(S.exp && (S.exp.act || []).some(x => x && mem(x).includes(id)));
  function addItem(S, t, e, r, hi) {
    if (S.s1) { if (!hi && e !== 'any') r = Math.min(r, 2); // Épico y Legendario: solo cofres con estrellas y guardianes de la historia
      const old = S.items.find(x => x.t === t && x.e === e && x.r === r);
      if (old) { const P = DUP_PAY[e === 'any' ? 0 : r]; if (P.c) S.coins += P.c; if (P.g) S.gems += P.g; const tx = P.c ? `+${P.c} monedas` : `+${P.g} gemas`; (LASTDUP = LASTDUP || []).push(tx); old.dupT = undefined; return Object.assign(Object.create(null), old, { dupT: tx }); } }
    const it = { i: S.nid++, t, e, r }; S.items.push(it); return it; }
  // experiencia de combate para las criaturas (Temporada 1): sube niveles hasta el siguiente tope (evolución o despertar)
  const lvCap = c => { let m = LMAX[c.s]; for (const v of [10, 20, 30, 40]) if (c.v >= v && !(c.aw || []).includes(v)) { m = Math.min(m, v); break; } return Math.min(m, LMAX[c.s]); };
  function crXp(S, c, x) { if (!c || !(x >= 0)) return 0; c.xp = (c.xp | 0) + Math.round(x); let up = 0; while (c.v < lvCap(c) && c.xp >= XP_NEED(c.v)) { c.xp -= XP_NEED(c.v); c.v++; up++; } if (c.v >= lvCap(c)) c.xp = Math.min(c.xp, XP_NEED(c.v)); return up; }
  function teamXp(S, x, out) { if (!S.s1) return; const ups = []; (S.team || []).forEach(id => { const c = cr(S, id); const u = crXp(S, c, x); if (u) ups.push(`${c.nick || LINES[c.l].n[c.s]} sube a Nv ${c.v}`); }); if (out) { out.push(`+${x} de experiencia`); ups.forEach(t => out.push('⬆️ ' + t)); } }
  // ---------- cofre de criaturas ----------
  // rareza al azar; sin legendaria de temporada su probabilidad pasa a mítica; min = rareza mínima (garantía)
  function crRoll(rnd, hasLeg, min) {
    const o = CR_ODDS.slice(); if (!hasLeg) { o[3] += o[4]; o[4] = 0; } for (let i = 0; i < (min || 0); i++) o[i] = 0;
    let x = rnd() * o.reduce((a, b) => a + b, 0); for (let i = 0; i < o.length; i++) { if ((x -= o[i]) < 0 && o[i] > 0) return i; } return o.findLastIndex(v => v > 0);
  }
  // si ya la tienes, compensa: común 30 fragmentos · rara 80 · épica 150 · mítica 100 esencias · legendaria 200
  function crGive(S, t, rnd, legs) {
    const has = l => S.cr.some(c => c.l === l);
    if (t === 3 || t === 4) { const pool = (t === 4 ? legs : MYTHS).filter(l => !has(l)); if (!pool.length) { const e = t === 4 ? 200 : 100; S.ess = (S.ess || 0) + e; return { t, l: pick(t === 4 ? legs : MYTHS, rnd), dup: `+${e} esencias míticas` }; }
      const l = pick(pool, rnd); addCreature(S, l, 0, 1); return { t, l, s: 0 }; }
    const l = pick(t === 2 ? EPICS : NORMAL, rnd), st = t === 1 ? 1 : 0;
    if (has(l)) { const f = [30, 80, 150][t]; S.frags += f; return { t, l, s: st, dup: `+${f} fragmentos` }; }
    addCreature(S, l, st, LMIN[st]); return { t, l, s: st };
  }
  function addCreature(S, l, s, v) { const c = { i: S.nid++, l, s: s || 0, v: v || 1, eq: {} }; S.cr.push(c); return c; }
  const lvlCost = c => 30 + c.v * 20;
  const evoReq = c => c.s === 0 ? { v: 15, frags: 40, coins: 500, crystals: 0 } : c.s === 1 ? { v: 30, frags: 120, coins: 1500, crystals: 1 } : null;
  const canLevel = (S, c) => c.v < LMAX[c.s] && S.coins >= lvlCost(c);
  function canEvolve(S, c) { const q = evoReq(c); return !!q && c.v >= q.v && S.frags >= q.frags && S.coins >= q.coins && S.crystals >= q.crystals; }
  const itNeed = it => 20 + 10 * (it.lv || 1);
  function addXp(it, x) { if (!it || it.e === 'any') return 0; it.lv = it.lv || 1; const cap = CAP[it.r]; if (it.lv >= cap) { it.xp = 0; return 0; } it.xp = (it.xp || 0) + x; let up = 0; while (it.lv < cap && it.xp >= itNeed(it)) { it.xp -= itNeed(it); it.lv++; up++; } if (it.lv >= cap) it.xp = 0; return up; }
  const evoCost = it => [300, 800, 2000, 5000][it.r];
  const copies = (S, it) => S.items.filter(x => x.i !== it.i && x.t === it.t && x.e === it.e && x.r === it.r);
  function itemEvo(S, it) { if (!it || it.e === 'any' || it.r >= 4) return null; const cps = copies(S, it).length, atCap = (it.lv || 1) >= CAP[it.r], need = atCap ? 1 : 2, cost = evoCost(it); return { need, have: cps, cost, atCap, ok: cps >= need && S.coins >= cost }; }
  function sellPrice(it) { if (!it) return 0; if (it.e === 'any') return 15; return [25, 70, 200, 550, 1500][it.r] + 5 * ((it.lv || 1) - 1); }
  const unequipAll = (S, it) => S.cr.forEach(c => { if (c.eq && c.eq[it.t] === it.i) delete c.eq[it.t]; });

  // ---------- expediciones ----------
  function expInit(S) { if (!S.exp) S.exp = {}; const e = S.exp; if (!e.act) { e.act = (e.slots || []).filter(Boolean).map(x => ({ ...x })); delete e.slots; delete e.zones; } e.mast = e.mast || {}; e.daily = e.daily || null; e.spDone = e.spDone || ''; }
  const expAct = S => (S.exp && S.exp.act) || [];
  const expSlots = (S, now) => (league(S) >= 1 ? 3 : 2) + (isVip(S, now || Date.now()) ? 1 : 0);
  const actIn = (S, z) => expAct(S).find(x => x.z === z && !x.sp);
  const spAct = S => expAct(S).find(x => x.sp);
  const mast = (S, z) => (S.exp && S.exp.mast[z]) || { lv: 1, xp: 0 };
  const mastNeed = lv => 10 * lv;
  function addMast(S, z, x) { const m = S.exp.mast[z] || (S.exp.mast[z] = { lv: 1, xp: 0 }); if (m.lv >= MAST_MAX) return 0; m.xp += x; let up = 0; while (m.lv < MAST_MAX && m.xp >= mastNeed(m.lv)) { m.xp -= mastNeed(m.lv); m.lv++; up++; } if (m.lv >= MAST_MAX) m.xp = 0; return up; }
  const avgPow = S => S.cr.length ? S.cr.reduce((m, c) => m + power(S, c), 0) / S.cr.length : 300;
  function zoneReq(S, z, now) {
    const r = seedR(day(now) + z); if (r() < .5) return null; const t = r();
    if (t < .4) return { k: 'el', e: z, n: 2, txt: `Lleva al menos 2 criaturas de ${EL[z]}` };
    if (t < .75) { const p = Math.round(avgPow(S) * 2 / 50) * 50; return { k: 'pow', p, txt: `Poder del grupo de ${p.toLocaleString('es')} o más` }; }
    return { k: 'fin', txt: 'Lleva una criatura en forma final' };
  }
  function reqMet(S, q, cs) { if (!q) return false; if (q.k === 'el') return cs.filter(c => LINES[c.l].e === q.e).length >= q.n; if (q.k === 'pow') return cs.reduce((m, c) => m + power(S, c), 0) >= q.p; if (q.k === 'fin') return cs.some(c => c.s === 2); return false; }
  function spZone(now) { const r = seedR('sp' + day(now)); return ELS[Math.floor(r() * ELS.length)]; }
  const spReq = S => Math.round(avgPow(S) * 2.4 / 50) * 50;
  function expGain(z, h, c) { const L = LINES[c.l], m = SMB[c.s] * (1 + c.v / 100) * (L.e === z ? 1.3 : 1); return { coins: Math.round(55 * h * m), frags: Math.round(1.5 * h * m) }; }
  function groupGain(S, z, h, cs, extra) { const n = cs.length; if (!n) return { coins: 0, frags: 0 }; const k = [1, 1.45, 1.9][n - 1] / n * (1 + .05 * (mast(S, z).lv - 1)) * (extra || 1); let c0 = 0, f0 = 0; cs.forEach(c => { const g = expGain(z, h, c); c0 += g.coins; f0 += g.frags; }); return { coins: Math.round(c0 * k), frags: Math.round(f0 * k) }; }
  const expLeft = (x, now) => Math.max(0, x.start + x.h * 3600e3 - now);
  const rushCost = (x, now) => Math.max(3, Math.ceil(expLeft(x, now) / 60e3 / 12) * (x.sp ? 2 : 1));
  const findExp = (S, key) => key === 'sp' ? spAct(S) : actIn(S, key);

  // ---------- misiones diarias ----------
  function dailyInit(S, now) {
    expInit(S); const d = day(now);
    if (!S.exp.daily || S.exp.daily.day !== d) {
      const r = seedR('d' + d + (S.name || '')), pool = [...TASKS], tasks = [], seen = new Set();
      while (tasks.length < 3) { const t = pool[Math.floor(r() * pool.length)]; if (seen.has(t.k)) continue; seen.add(t.k); tasks.push({ k: t.k, n: t.n, t: t.t, p: 0, done: false, got: false }); }
      S.exp.daily = { day: d, tasks, chest: false };
    }
  }
  function track(S, now, k, n) { stAdd(S, k, n || 1); dailyInit(S, now); S.exp.daily.tasks.forEach(t => { if (t.k === k && !t.done) { t.p = Math.min(t.n, t.p + (n || 1)); if (t.p >= t.n) t.done = true; } }); }
  function adUse(S, now, k) { const d = day(now); if (!S.ads || S.ads.d !== d) S.ads = { d, en: 0, coins: 0, exp: 0, dbl: 0 }; if ((S.ads[k] || 0) >= ADS[k]) throw E('Has visto todos los anuncios de hoy. Vuelve mañana.'); S.ads[k] = (S.ads[k] || 0) + 1;
    dailyInit(S, now); S.exp.daily.adn = (S.exp.daily.adn || 0) + 1; } // cada anuncio visto cuenta para la misión fija de anuncios
  const offerToday = now => OFFERS[Math.floor(seedR('o' + day(now))() * OFFERS.length)];
  function market(S, now) {
    const d = day(now), n = S.mk && S.mk.d === d ? S.mk.n : 0, r = seedR('m' + d + (S.salt || '') + ':' + n), out = [];
    for (let i = 0; i < MK_N; i++) {
      const x = i < 4 ? 0 : r();
      if (x < .6) { const rr = Math.min(S.s1 ? 2 : 4, randRarity(r, [55, 32, 11, 2, 0])), // en la Temporada 1 el mercado no ofrece épicos (no se podrían entregar)
         e = ELS[Math.floor(r() * ELS.length)], t = TYPES[Math.floor(r() * 3)]; out.push({ k: 'item', t, e, r: rr, p: MK_IPRICE[rr] }); }
      else if (x < .88) out.push({ k: 'frag', n: 20, p: 700 });
      else out.push({ k: 'cry', n: 1, p: 6000 });
    }
    return out;
  }
  const own = S => (S.own = S.own || { av: [], fr: [] });
  const avOk = (S, i) => !!AVATARS[i] && ((!AVATARS[i].g && !AVATARS[i].ev) || own(S).av.includes(i));
  const frOk = (S, i, now) => { const f = FRAMES[i]; if (f && f.vip) return isVip(S, now || Date.now()); if (!f || f.soon) return false; if (f.ev || f.pio || f.bt) return own(S).fr.includes(i); if (f.lg) return (S.maxLg || 0) >= f.lg || league(S) >= f.lg; return !f.g || own(S).fr.includes(i); };
  const arOk = (S, i) => { const a = ARENAS[i]; if (!a) return false; if (a.ev) return (own(S).ar || []).includes(i); if (a.soc) return socAll(S); if (!a.g) return true; return (own(S).ar || []).includes(i) || (!!a.lg && ((S.maxLg || 0) >= a.lg || league(S) >= a.lg)); };
  const mkGot = (S, now) => (S.mk && S.mk.d === day(now)) ? S.mk.got : [];
  // da el contenido de un pack pagado con Stars (lo llama el servidor al confirmarse el pago)
  function grantPack(S, i, rnd) {
    const p = PACKS[i]; if (!p) return null; S.bought = S.bought || {};
    const first = !p.once && !p.myth && p.leg == null && !p.pass && !p.vip && !S.bought[p.k], g = p.g * (first ? 2 : 1); S.bought[p.k] = (S.bought[p.k] || 0) + 1;
    S.gems += g; const parts = g ? [`+${g} gemas${first ? ' (¡doble por primera compra!)' : ''}`] : [];
    if (p.vip) { S.vip = Math.max(Date.now(), S.vip || 0) + 30 * 864e5; parts.push('Club VIP activo 30 días más'); }
    if (p.pass) { const bp = bpInit(S, Date.now()); bp.prem = 1; if (p.lv) bp.xp = Math.min(BP_LV * BP_XP, bp.xp + p.lv * BP_XP); parts.push('Ruta premium activada' + (p.lv ? ` y +${p.lv} niveles` : '')); }
    if (p.leg != null) { if (S.cr.some(c => c.l === p.leg)) { S.ess = (S.ess || 0) + 200; parts.push('+200 esencias míticas'); } else { addCreature(S, p.leg, 0, 1); parts.push(`¡${LINES[p.leg].n[0]}, criatura legendaria!`); } }
    if (p.myth) { const free = MYTHS.filter(l => !S.cr.some(c => c.l === l)); if (free.length) { const l = pick(free, rnd); addCreature(S, l, 0, 1); parts.push(`¡${LINES[l].n[0]}, criatura mítica!`); } else { S.ess = (S.ess || 0) + 100; parts.push('+100 esencias míticas'); } }
    if (p.cp) { evInit(S, Date.now()).cp += p.cp; parts.push(`+${p.cp} copos de nieve`); }
    if (p.fr != null && !own(S).fr.includes(p.fr)) { own(S).fr.push(p.fr); parts.push(`marco «${FRAMES[p.fr].n}»`); }
    if (p.clan) { S.clanTk = (S.clanTk | 0) + 1; parts.push('Ya puedes fundar tu clan'); }
    if (p.xp) { S.xpb = (S.xpb | 0) + p.xp; parts.push(`+${p.xp.toLocaleString('es')} de experiencia para repartir entre tus criaturas`); }
    if (p.chest) { const r = randRarity(rnd, p.chest), e = S.cr.length && rnd() < .5 ? LINES[S.cr[0].l].e : pick(ELS, rnd), it = addItem(S, pick(TYPES, rnd), e, r, 1); parts.push(it.dupT ? `objeto ${RAR[r].toLowerCase()} repetido: ${it.dupT}` : `${ITEM[it.t]} ${RAR[it.r].toLowerCase()} de ${EL[it.e]}`); }
    if (p.frags) { S.frags += p.frags; parts.push(`+${p.frags} fragmentos`); }
    if (p.cry) { S.crystals += p.cry; parts.push(`+${p.cry} cristal`); }
    if (p.item != null) { const e = S.cr.length ? LINES[S.cr[0].l].e : pick(ELS, rnd), it = addItem(S, pick(TYPES, rnd), e, p.item, 1); parts.push(`${ITEM[it.t]} ${RAR[it.r].toLowerCase()} de ${EL[it.e]}`); }
    return `${p.t}: ${parts.join(' · ')}. ¡Gracias por tu compra!`;
  }
  // la misión de anuncios cuenta para el cofre: hecha, o sin anuncios disponibles hoy (2 intentos fallidos o límite diario agotado)
  const adOk = (S, now) => { const d = S.exp && S.exp.daily; if (!d) return false; return (d.adn || 0) >= AD_TASK || (d.adnf || 0) >= 2 || (adsLeft(S, now, 'coins') + adsLeft(S, now, 'en')) === 0; };
  const adsLeft = (S, now, k) => (!S.ads || S.ads.d !== day(now)) ? ADS[k] : Math.max(0, ADS[k] - (S.ads[k] || 0));

  // ---------- combate ----------
  const mult = (a, t) => BEATS[a.k].includes(t.k) ? 1.5 : BEATS[t.k].includes(a.k) ? .75 : 1;
  const est = (a, t, p) => a.atk * p * (60 / (60 + t.def)) * mult(a, t) * (t.curse ? 1.3 : 1);
  const unlocked = (u, j) => j < 2 || u.gd != null || (j === 2 && u.lvl >= UNLOCK) || (j === 3 && u.s === 2);
  function fightTeam(S) { let t = S.team.map(i => cr(S, i)).filter(c => c && !busy(S, c.i)); if (!t.length) t = S.cr.filter(c => !busy(S, c.i)).slice(0, 3); return t; }
  // firma del equipo: si cambia el equipo o su equipamiento, el rival se vuelve a sortear
  function teamSig(S) { return fightTeam(S).map(c => [c.i, c.s, c.v, (c.eq || {}).rune, (c.eq || {}).orb, (c.eq || {}).pet].join('.')).join('|'); }
  const teamPow = (S, cs) => cs.reduce((m, c) => m + power(S, c), 0);
  // Rival: un jugador real de tu liga (lo busca el servidor y llega en ctx.opp) o, si no hay, un bot igualado a tu equipo
  // ---------- MODO HISTORIA: 8 capítulos (uno por zona) de 5 combates; el 5.º es el guardián ----------
  const ST_CH = ['fire', 'water', 'plant', 'elec', 'earth', 'ice', 'light', 'shadow'], ST_K = 5, ST_N = ST_CH.length * ST_K;
  function storyFoe(i) {
    i = Math.max(0, Math.min(ST_N - 1, i | 0)); const c = Math.floor(i / ST_K), k = i % ST_K, el = ST_CH[c], boss = k === ST_K - 1;
    let pool = NORMAL.filter(l => LINES[l].e === el); if (pool.length < 3) pool = pool.concat(NORMAL.filter(l => LINES[l].e === ST_CH[(c + 1) % ST_CH.length]));
    const lead = boss ? (MYTHS.find(l => LINES[l].e === el) ?? EPICS.find(l => LINES[l].e === el) ?? pool[0]) : null;
    const n = boss || c > 0 ? 3 : Math.min(3, 1 + k), base = Math.round(1 + c * 7 + k * 1.5), team = [];
    const mk = (l, v) => { v = Math.max(1, Math.min(50, v)); const st = v >= LMIN[2] ? 2 : v >= LMIN[1] ? 1 : 0; return { l, s: st, v, eq: {}, pw: c < 6 ? +(1 + Math.min(c, 4) * .03).toFixed(2) : 1 }; };
    const GN = ['Magmadón', 'Leviamar', 'Ancestrón', 'Tronagrifo', 'Excavatitán', 'Yetiglaz', 'Leonsol', 'Umbradrako'];
    if (lead != null) team.push({ ...mk(lead, base + 3), gd: c, nick: GN[c], pw: c === 0 ? .8 : c < 6 ? +(1.15 + Math.min(c, 4) * .03).toFixed(2) : 1 });
    for (let j = 0; team.length < n; j++) { const l = pool[(k + j) % pool.length]; if (l !== lead) team.push(mk(l, base)); }
    const DE = { fire: 'del', water: 'de la', plant: 'del', elec: 'de la', earth: 'de las', ice: 'de los', light: 'del', shadow: 'de las' };
    return { name: boss ? `Guardián ${DE[el]} ${ZONES[el]}` : ZONES[el], tro: 0, story: i, items: [], team };
  }
  // premio por pasar un combate de la historia por primera vez (además del premio normal de ganar)
  function storyPrize(i) { const c = Math.floor(i / ST_K), boss = i % ST_K === ST_K - 1; return boss ? { c: 300 + c * 100, g: 25 + c * 5, cr: 1 } : { c: 80 + c * 40, g: 5 }; }
  // últimos rivales (para no repetir siempre el mismo)
  function noteOpp(S) { const n = S.fight && S.fight.foe && S.fight.foe.name; if (n) S.rop = [n, ...(S.rop || []).filter(x => x !== n)].slice(0, 6); }
  function genFoe(S, rnd, opp) {
    if (opp && opp.team && opp.team.length) return { name: String(opp.name || 'Jugador').slice(0, 24), tn: opp.tn ? cleanName(opp.tn, 20) : undefined, tro: opp.tro | 0, real: 1, team: opp.team.map(c => ({ ...c, nick: c.nick ? cleanName(c.nick, 14) : undefined })), items: opp.items || [] };
    const my = fightTeam(S), n = Math.max(1, Math.min(3, my.length));
    const gear = my.some(c => c.eq && (c.eq.rune || c.eq.orb || c.eq.pet)) ? 1 : 0; // el bot no lleva objetos: lo compensa con un nivel
    const idx = NORMAL.slice(); for (let i = idx.length - 1; i > 0; i--) { const j = rint(i + 1, rnd);[idx[i], idx[j]] = [idx[j], idx[i]]; }
    const used = new Set(), team = [];
    for (const l of idx) {
      if (team.length === n) break; if (used.has(LINES[l].e)) continue; used.add(LINES[l].e);
      const ref = my[team.length] || { s: 0, v: 1 }, s = ref.s;
      const v = Math.max(LMIN[s], Math.min(LMAX[s], ref.v + gear + rint(3, rnd) - 1));
      team.push({ l, s, v, eq: {} });
    }
    if (opp && opp.bot) return { name: String(opp.name).slice(0, 24), tro: Math.max(0, opp.tro | 0), team, items: [] };
    return { name: pick(FOES, rnd), tro: Math.max(0, S.tro + rint(61, rnd) - 30), team, items: [] };
  }
  // copia del equipo de un jugador para usarlo como rival
  const SYN_BONUS = .05;
  function synergy(ks) { return ks.length === 3 && ks.every(k => k) && new Set(ks).size === 3; }
  function teamSnap(S) { const cs = fightTeam(S).slice(0, 3), items = []; cs.forEach(c => TYPES.forEach(t => { const it = item(S, (c.eq || {})[t]); if (it) items.push(JSON.parse(JSON.stringify(it))); })); return { team: cs.map(c => ({ l: c.l, s: c.s, v: c.v, nick: c.nick || undefined, eq: JSON.parse(JSON.stringify(c.eq || {})) })), items, tn: S.teamName || undefined }; }
  // Motor de combate: mismo resultado en el juego y en el servidor con la misma semilla y las mismas decisiones
  function Battle(S, myCs, foeTeam, seed, foeItems) {
    const rnd = mulberry(seed), B = this; B.rnd = rnd; B.round = 1; B.order = null; B.oi = 0; B.done = false; B.win = null;
    const FS = { items: foeItems || [] }, mk = (c, side, i) => { if (c.boss) { const b = c.boss; return { k: b.k, l: -1, boss: true, dotRef: b.ref, myth: false, s: 2, side, i, name: b.n, lvl: b.lv, hp: b.hp, max: b.hp, atk: b.atk, def: b.def, spd: b.spd, cd: [0, 0, 2, 3], burn: 0, poison: 0, shield: 0, stun: 0, frz: false, slow: 0, curse: 0, regen: 0, mirror: 0, roots: 0 }; }
      const L = LINES[c.l], st = stats(side === 'me' ? S : FS, c), pw = side === 'foe' && c.pw ? Math.max(.5, Math.min(2.2, c.pw)) : 1; if (pw !== 1) { st.hp = Math.round(st.hp * pw); st.atk = Math.round(st.atk * pw); st.def = Math.round(st.def * pw); } return { k: L.e, l: c.l, myth: !!(L.myth || L.leg), s: c.s, side, i, gd: c.gd, sk: skinOf(c), name: c.nick || L.n[c.s], lvl: c.v, hp: st.hp, max: st.hp, atk: st.atk, def: st.def, spd: st.spd + Math.floor(rnd() * 3), cd: [0, 0, 2, 3], burn: 0, poison: 0, shield: 0, stun: 0, frz: false, slow: 0, curse: 0, regen: 0, mirror: 0, roots: 0 }; };
    B.units = []; myCs.forEach((m, i) => B.units.push(mk(m, 'me', i))); foeTeam.forEach((t, i) => B.units.push(mk(t, 'foe', i)));
    // sinergia: 3 criaturas de elementos distintos en un bando → +5% de vida y ataque (vale igual para los dos bandos)
    B.syn = {}; ['me', 'foe'].forEach(sd => { const us = B.units.filter(u => u.side === sd); if (synergy(us.map(u => u.boss ? null : u.k))) { B.syn[sd] = true; us.forEach(u => { u.hp = u.max = Math.round(u.max * (1 + SYN_BONUS)); u.atk = Math.round(u.atk * (1 + SYN_BONUS)); }); } });
    B.maxR = (foeTeam[0] && foeTeam[0].boss && foeTeam[0].boss.rounds) || MAX_ROUNDS;
  }
  Battle.prototype.alive = function (side) { return this.units.filter(u => u.side === side && u.hp > 0); };
  Battle.prototype.check = function () { const me = this.alive('me').length, fo = this.alive('foe').length; if (me && fo) return false; this.done = true; this.win = !!me; return true; };
  Battle.prototype.ko = function (t) { if (t.hp <= 0 && !t.ko) { t.ko = true; t.burn = t.poison = t.shield = t.stun = t.slow = t.curse = t.regen = t.mirror = t.roots = 0; return true; } return false; };
  // empieza el turno del siguiente: daño por estados y aturdimiento. Devuelve qué ha pasado.
  Battle.prototype.next = function () {
    if (this.done) return null;
    if (this.again) { const u = this.again; this.again = null; if (u.hp > 0) return { u, round: this.round, act: true, again: true }; }
    for (;;) {
      if (!this.order || this.oi >= this.order.length) {
        if (this.order) this.round++;
        if (this.round > this.maxR) { this.done = true; this.win = false; return null; }
        this.order = this.units.filter(u => u.hp > 0).sort((a, b) => b.spd * (b.slow ? .01 : 1) - a.spd * (a.slow ? .01 : 1)); this.oi = 0;
        this.newRound = true;
      }
      const u = this.order[this.oi++]; if (u.hp <= 0) continue;
      const ev = { u, round: this.round, newRound: !!this.newRound }; this.newRound = false;
      if (u.roots) u.roots = 0;
      if (u.regen) { const h = Math.min(Math.round(u.max * .1), u.max - u.hp); u.hp += h; u.regen--; ev.regen = { v: h, hp: u.hp }; }
      let d = 0, why = '';
      const ref = u.dotRef || u.max;
      if (u.burn) { d += Math.round(ref * .08); u.burn--; why = 'quemadura'; }
      if (u.poison) { d += Math.round(ref * .06); u.poison--; why = why ? 'quemadura y veneno' : 'veneno'; }
      if (u.curse) u.curse--; if (u.slow) u.slow--;
      if (d) { u.hp = Math.max(u.roots ? 1 : 0, u.hp - d); ev.dot = { d, why, hp: u.hp }; if (this.ko(u)) { ev.ko = true; ev.over = this.check(); return ev; } }
      if (u.stun) { const fz = u.frz; u.stun--; if (!u.stun) u.frz = false; u.cd = u.cd.map(c => Math.max(0, c - 1)); ev.stun = { fz }; return ev; }
      ev.act = true; return ev;
    }
  };
  // decisión válida: si no lo es, decide la IA
  // el guardián de la historia está protegido por sus guardaespaldas: no se le puede atacar hasta que caigan
  Battle.prototype.prot = function (u) { return u.gd != null && this.units.some(v => v.side === u.side && v !== u && v.gd == null && v.hp > 0); };
  Battle.prototype.valid = function (u, j, ti) {
    if (!(j >= 0 && j < 4) || u.cd[j] || !unlocked(u, j)) return null;
    const s = skill(u, j); if (s.t !== 'one') return { j, t: null };
    const t = this.units[ti]; if (!t || t.side === u.side || t.hp <= 0 || this.prot(t)) return null; return { j, t };
  };
  Battle.prototype.ai = function (a) {
    const foes = this.units.filter(u => u.side !== a.side && u.hp > 0 && !this.prot(u)), allies = this.units.filter(u => u.side === a.side && u.hp > 0);
    let best = { v: -1 };
    const fxv = (s, t, d) => { if (t.hp <= d) return 0; if (s.fx === 'burn') return t.max * .08 * 2; if (s.fx === 'poison') return t.max * .06 * 3; if (s.fx === 'stun') return t.stun ? 0 : t.atk * 1.4 * (s.ch ?? 1); if (s.fx === 'slow') return t.slow ? 0 : t.spd * .5; if (s.fx === 'curse') return t.curse ? 0 : t.max * .12; return 0; };
    [0, 1, 2, 3].forEach(j => {
      const s = skill(a, j); if (a.cd[j] || !unlocked(a, j)) return;
      if (s.t === 'one') foes.forEach(t => { const d = est(a, t, s.p * (s.hits || 1) * (s.exec && t.hp / t.max < .4 ? 1.6 : 1)) * (t.dodge ? .2 : 1); let v = Math.min(d, t.hp + (s.pierce ? 0 : t.shield)); if (s.heal) v += Math.min(a.max * s.heal, a.max - a.hp) * .8; if (s.shield) v += a.max * s.shield * (a.shield ? .2 : .6); if (s.dodge && !a.dodge) v += a.max * .15; if (s.ch != null) v -= fxv(s, t, d) * (1 - s.ch); if (d >= t.hp + t.shield) v += 60 + t.atk; v += fxv(s, t, d); if (s.drain) v += Math.min(d * s.drain, a.max - a.hp) * .8; v += (1 - t.hp / t.max) * 10; if (v > best.v) best = { v, j, t }; });
      if (s.t === 'all') { let v = 0, tot = 0; foes.forEach(t => { const d = est(a, t, s.p); tot += Math.min(d, t.hp); v += Math.min(d, t.hp) + (d >= t.hp ? 40 : 0) + fxv(s, t, d); });
        if (s.my === 'revive') v += this.units.some(u => u.side === a.side && u.hp <= 0) && !a.revUsed ? 250 : 0;
        if (s.my === 'mirror') v += a.atk * 1.2; if (s.my === 'regen') v += allies.reduce((m, u) => m + Math.min(u.max * .3, u.max - u.hp + u.max * .1), 0) * .6;
        if (s.my === 'glacier') v += Math.max(...foes.map(t => t.atk)) * 2.5; if (s.my === 'double') v += tot * .8; if (s.my === 'roots') v += allies.filter(u => u.hp / u.max < .35).length * 80 + 20; if (s.shield) v += a.max * s.shield * allies.length * .5; if (s.heal) allies.forEach(u => v += Math.min(u.max * s.heal, u.max - u.hp) * .8); if (s.drain) v += Math.min(tot * s.drain, a.max - a.hp) * .8; if (v > best.v) best = { v, j, t: null }; }
      if (s.t === 'healAll') { let v = 0; allies.forEach(u => { v += Math.min(u.max * s.p, u.max - u.hp) * (u.hp / u.max < .4 ? 1.6 : 1); if (s.cleanse) v += (u.burn || u.poison ? u.max * .12 : 0) + (u.curse ? u.max * .1 : 0) + (u.slow ? 10 : 0); }); if (v > best.v) best = { v, j, t: null }; }
      if (s.t === 'self') { const v = s.dodge ? (a.dodge ? 0 : a.max * .22 * (.4 + (1 - a.hp / a.max))) : a.max * s.p * (.25 + (1 - a.hp / a.max) * 1.3) * (a.shield ? .25 : 1); if (v > best.v) best = { v, j, t: null }; }
      if (s.t === 'shieldAll') { const hurt = allies.reduce((m, u) => m + (1 - u.hp / u.max), 0) / allies.length; const v = a.max * s.p * allies.length * (.35 + hurt) * (allies.some(u => u.shield) ? .3 : 1); if (v > best.v) best = { v, j, t: null }; }
    });
    const j = best.j ?? 0, s = skill(a, j);
    return { j, t: s.t === 'one' ? (best.t || foes[0]) : null };
  };
  // usa un poder. Devuelve todo lo que ha pasado para poder animarlo.
  Battle.prototype.use = function (a, j, t) {
    const rnd = this.rnd, s = skill(a, j), foes = this.units.filter(u => u.side !== a.side && u.hp > 0 && !this.prot(u)), allies = this.units.filter(u => u.side === a.side && u.hp > 0);
    a.cd = a.cd.map((c, i) => i === j ? s.cd : Math.max(0, c - 1));
    const R = { a, j, s, t, hits: [], heals: [], shields: [], fx: [], kos: [], my: [] };
    const hit = (t, p, pierce) => {
      if (t.dodge) { t.dodge = 0; const h = { t, d: 0, crit: false, m: 1, abs: 0, hp: t.hp, miss: 1 }; R.hits.push(h); return h; }
      const m = mult(a, t), crit = rnd() < .12; let d = Math.max(1, Math.round(est(a, t, p) * (crit ? 1.5 : 1) * (.9 + rnd() * .2)));
      if (t.mirror) { t.mirror = 0; const v = a; let rd = d; if (v.roots) rd = Math.min(rd, v.hp - 1); v.hp = Math.max(0, v.hp - rd); const h = { t: v, d: rd, crit, m, abs: 0, hp: v.hp, mir: t }; R.hits.push(h); if (this.ko(v)) R.kos.push(v); return { ...h, d: 0 }; }
      let abs = 0; if (t.shield && !pierce) { abs = Math.min(t.shield, d); t.shield -= abs; d -= abs; }
      if (t.roots && t.hp - d < 1) d = Math.max(0, t.hp - 1);
      t.hp = Math.max(0, t.hp - d); const h = { t, d, crit, m, abs, hp: t.hp }; R.hits.push(h); return h; };
    const heal = (u, v) => { const real = Math.min(v, u.max - u.hp); u.hp += real; R.heals.push({ u, v: real, hp: u.hp }); };
    const fx = (t, f, frz) => { if (t.boss && f === 'stun') return; if (f === 'stun') { t.stun = 1; t.frz = !!frz; } else if (f === 'slow') t.slow = 2; else if (f === 'curse') t.curse = 2; if (f === 'stun' || f === 'slow' || f === 'curse') R.fx.push({ t, f, frz: !!frz }); };
    if (s.t === 'one') {
      const pm = s.exec && t.hp / t.max < .4 ? 1.6 : 1; let dsum = 0;
      for (let k = 0; k < (s.hits || 1); k++) { if (t.hp <= 0 || a.hp <= 0) break; dsum += hit(t, s.p * pm, s.pierce).d; }
      if (t.hp > 0 && (s.ch == null || rnd() < s.ch)) { if (s.fx === 'burn') t.burn = 2; if (s.fx === 'poison') t.poison = 3; fx(t, s.fx); }
      if (s.drain) heal(a, Math.round(dsum * s.drain));
      if (s.heal && a.hp > 0) heal(a, Math.round(a.max * s.heal));
      if (s.shield && a.hp > 0) { const v = Math.round(a.max * s.shield); a.shield = Math.max(a.shield, v); R.shields.push({ u: a, v }); }
      if (s.dodge && a.hp > 0) { a.dodge = 1; R.my.push({ k: 'dodge', u: a }); }
      if (pm > 1) R.my.push({ k: 'exec', u: t });
      if (this.ko(t)) R.kos.push(t);
    } else if (s.t === 'all') {
      const tot = foes.map(f => { const r = hit(f, s.p).d; if (s.fx === 'burn') f.burn = 2; if (s.fx === 'poison') f.poison = 3; if (f.hp > 0 && rnd() < (s.ch ?? 1)) fx(f, s.fx, a.k === 'ice'); return r; });
      if (s.drain) heal(a, Math.round(tot.reduce((m, x) => m + x, 0) * s.drain));
      if (s.shield) { const v = Math.round(a.max * s.shield); allies.forEach(u => { u.shield = Math.max(u.shield, v); R.shields.push({ u, v }); }); }
      if (s.heal) allies.forEach(u => heal(u, Math.round(u.max * s.heal)));
      foes.forEach(f => { if (this.ko(f)) R.kos.push(f); });
      // efectos únicos de las míticas
      if (s.my === 'revive' && !a.revUsed) { const dead = this.units.find(u => u.side === a.side && u.hp <= 0); if (dead) { a.revUsed = true; dead.hp = Math.round(dead.max * .3); dead.ko = false; dead.cd = [0, 0, 2, 3]; R.my.push({ k: 'revive', u: dead, hp: dead.hp }); } else allies.forEach(u => heal(u, Math.round(u.max * .2))); }
      else if (s.my === 'revive') allies.forEach(u => heal(u, Math.round(u.max * .2)));
      if (s.my === 'mirror' && a.hp > 0) { a.mirror = 1; R.my.push({ k: 'mirror', u: a }); }
      if (s.my === 'regen') allies.forEach(u => { if (u.hp > 0) { u.regen = 3; R.my.push({ k: 'regen', u }); } });
      if (s.my === 'glacier') { const al = this.units.filter(u => u.side !== a.side && u.hp > 0 && !u.boss); if (al.length) { const t2 = al.reduce((m, u) => u.atk > m.atk ? u : m, al[0]); t2.stun = 2; t2.frz = true; R.fx.push({ t: t2, f: 'stun', frz: true }); } }
      if (s.my === 'double' && a.hp > 0) { this.again = a; R.my.push({ k: 'double', u: a }); }
      if (s.my === 'roots') allies.forEach(u => { if (u.hp > 0) { u.roots = 1; R.my.push({ k: 'roots', u }); } });
    } else if (s.t === 'self') { if (s.dodge) { a.dodge = 1; R.my.push({ k: 'dodge', u: a }); } else { const v = Math.round(a.max * s.p); a.shield = Math.max(a.shield, v); R.shields.push({ u: a, v }); } }
    else if (s.t === 'healAll') { allies.forEach(u => { if (s.cleanse) { u.burn = u.poison = u.curse = u.slow = u.stun = 0; } heal(u, Math.round(u.max * s.p)); }); }
    else if (s.t === 'shieldAll') { const v = Math.round(a.max * s.p); allies.forEach(u => { u.shield = Math.max(u.shield, v); R.shields.push({ u, v }); }); }
    R.over = this.check();
    return R;
  };
  // repite un combate entero con las decisiones del jugador (lo usa el servidor para comprobar el resultado)
  function simulate(S, myCs, foeTeam, seed, choices, foeItems) {
    const B = new Battle(S, myCs, foeTeam, seed, foeItems); let ci = 0;
    for (let guard = 0; guard < 5000 && !B.done; guard++) {
      const ev = B.next(); if (!ev) break; if (!ev.act) continue;
      const u = ev.u; let c = null;
      if (u.side === 'me' && choices && ci < choices.length) { const ch = choices[ci++] || {}; c = B.valid(u, +ch.j, +ch.t); }
      if (!c) c = B.ai(u);
      B.use(u, c.j, c.t);
    }
    if (!B.done) { B.done = true; B.win = false; }
    return B;
  }

  // ---------- historial de partidas (solo combates de ranking contra jugadores) ----------
  const HIST_N = 10;
  const histCr = c => [c.l | 0, c.s | 0, c.v | 0, c.sk && SKINS.some(x => x.k === c.sk && x.l === c.l && x.s === c.s) ? c.sk : 0];
  function histAdd(S, h) {
    S.hist = [{ w: h.w, d: h.d | 0, tu: h.tu | 0, n: h.n, m: (h.m || []).slice(0, 3).map(histCr), o: (h.o || []).slice(0, 3).map(histCr), t: h.t }, ...(S.hist || [])].slice(0, HIST_N);
  }
  function histSum(H) { H = H || []; const w = H.filter(h => h.w).length; let r = 0; for (const h of H) { if (h.w) r++; else break; } return { w, l: H.length - w, pct: H.length ? Math.round(w / H.length * 100) : 0, streak: r }; }

  // ---------- premios de combate ----------
  function reward(S, win, ctx, foeTro, tour) {
    const adj = foeTro == null ? 0 : Math.max(-5, Math.min(5, Math.round((foeTro - S.tro) / 25)));
    const rnd = ctx.rnd, now = ctx.now; S.dbl = 0; S.games++; if (!tour) { S.sg = (S.sg || 0) + 1; if (win) S.sw = (S.sw || 0) + 1; } track(S, now, 'fight'); if (win) track(S, now, 'win'); bpAdd(S, now, win ? 'win' : 'loss');
    const out = []; const lg = league(S);
    { const px = win ? 15 : 6; let ups = 0; S.team.forEach(id => { const c = cr(S, id); if (c && c.eq) TYPES.forEach(t => { if (S.s1 && t !== 'pet') return; const it = item(S, c.eq[t]); if (it) ups += addXp(it, px); }); }); if (ups) out.push(S.s1 ? `¡Tu mascota sube ${ups} ${ups === 1 ? 'nivel' : 'niveles'}!` : `¡Tus objetos suben ${ups} ${ups === 1 ? 'nivel' : 'niveles'}!`); }
    teamXp(S, win ? XP_GAIN.win : XP_GAIN.loss, out);
    if (win) {
      S.wins++; const c = 60 + rint(41, rnd) + lg * 20, f = 3 + rint(4, rnd); S.dbl = c;
      if (!tour) { const t = Math.max(8, 18 + rint(5, rnd) + adj); S.tro += t; S.maxLg = Math.max(S.maxLg || 0, league(S)); out.push(`+${t} trofeos`);
        const k = divKey(S); if (S.bestDiv == null) S.bestDiv = k; else if (k > S.bestDiv) { S.bestDiv = k; S.coins += 100; S.gems += 5; out.push(`¡Subes a ${division(S).name}! +100 monedas · +5 gemas`); } }
      S.coins += c; S.frags += f; out.push(`+${c} monedas`, `+${f} fragmentos`);
      if (rnd() < .5) { S.gems += 2; out.push('+2 gemas'); }
      if (rnd() < .35) { const any = rnd() < .5, it = addItem(S, pick(TYPES, rnd), any ? 'any' : pick(ELS, rnd), any ? 0 : randRarity(rnd, [70, 24, 5, 1, 0])); out.push(it.dupT ? `${ITEM[it.t]} repetido: ${it.dupT}` : any ? `${ITEM[it.t]} universal` : `${ITEM[it.t]} ${RAR[it.r].toLowerCase()} de ${EL[it.e]}`); }
      if (rnd() < .04) { S.crystals++; out.push('+1 cristal de evolución'); }
      if (rnd() < .2) { S.ess = (S.ess || 0) + 1; out.push('+1 esencia mítica'); }
    } else { S.maxLg = Math.max(S.maxLg || 0, league(S)); if (!tour) { const t = Math.min(S.tro, Math.max(6, 13 + rint(5, rnd) + adj)); S.tro -= t; if (t > 0) out.push(`−${t} trofeos`); } S.coins += 20; S.frags += 1; out.push('+20 monedas', '+1 fragmento'); }
    return out;
  }

  // ---------- reinicio de la Temporada 1 (1 de enero) ----------
  // todos empiezan de cero en igualdad; solo se conserva lo comprado con estrellas de Telegram
  // regalo de la Temporada 1 para los 10 mejores del ranking de la Beta (por copas al terminar diciembre)
  const BETA_TOP = 10, BETA_GIFT = [
    { to: 1, gems: 300, pass: 1 },
    { to: 3, gems: 200, pass: 1 },
    { to: 5, gems: 100, vip: 1 },
    { to: 10, gems: 100 }];
  function betaGift(S, pos, now, rnd) {
    if (!(pos >= 1 && pos <= BETA_TOP) || S.betaGift) return '';
    const G = BETA_GIFT.find(g => pos <= g.to), parts = [];
    S.betaGift = pos;
    if (G.vip) { S.vip = Math.max(now, S.vip || 0) + 30 * 864e5; parts.push('Club VIP 30 días'); }
    if (G.pass) { const bp = bpInit(S, now); bp.prem = 1; parts.push('pase de batalla premium'); }
    const fi = FRAMES.findIndex(f => f.bt === pos); if (fi >= 0) { if (!own(S).fr.includes(fi)) own(S).fr.push(fi); if (S.prof) S.prof.fr = fi; parts.push(`marco exclusivo «${FRAMES[fi].n}»`); }
    S.gems += G.gems; parts.push(`${G.gems} gemas`); if (G.ess) { S.ess = (S.ess || 0) + G.ess; parts.push(`${G.ess} esencias míticas`); }
    for (let i = 0; i < (G.leg || 0); i++) { const it = addItem(S, pick(TYPES, rnd), pick(ELS, rnd), 4, 1); parts.push(`objeto legendario (${ITEM[it.t]} de ${EL[it.e]})`); }
    for (let i = 0; i < (G.epi || 0); i++) { const it = addItem(S, pick(TYPES, rnd), pick(ELS, rnd), 3, 1); parts.push(`objeto épico (${ITEM[it.t]} de ${EL[it.e]})`); }
    return `🎖️ ¡Terminaste la Beta en el puesto ${pos} del ranking! Regalo de la Temporada 1: ${parts.join(' · ')}.`;
  }
  function s1Reset(S, now) {
    const B = S.bought || {}, N = fresh(now); N.s1 = 1; N.s1r = now;
    for (const k of ['name', 'teamName', 'salt', 'born', 'lang', 'noti', 'tz', 'wal', 'paid', 'bought', 'vip', 'ev', 'aid', 'clanTk', 'inbx', 'soc', 'refN']) if (S[k] !== undefined) N[k] = S[k];
    N.tut = 99; N.xpb = S.xpb | 0;
    // gemas compradas: se devuelven todas (con el doble de la primera compra de cada pack)
    let g = 0; PACKS.forEach(p => { const n = B[p.k] | 0; if (!n || !p.g) return; const dbl = !p.once && !p.myth && p.leg == null && !p.pass && !p.vip; g += p.g * n + (dbl ? p.g : 0); }); N.gems += g;
    // criaturas compradas: las míticas del pack mítico (tantas como packs) y la legendaria del pack del dragón, en Cría y nivel 1
    const keep = []; const myths = (S.cr || []).filter(c => MYTHS.includes(c.l)).sort((a, b) => a.i - b.i).slice(0, B.myth | 0).map(c => c.l);
    keep.push(...myths); PACKS.forEach(p => { if (p.leg != null && B[p.k] && (S.cr || []).some(c => c.l === p.leg)) keep.push(p.leg); });
    N.keepCr = keep;
    // marcos de los packs comprados
    const fr = [0]; PACKS.forEach(p => { if (p.fr != null && B[p.k]) fr.push(p.fr); }); N.own = { av: [0], fr, ar: [] }; N.prof = { av: (S.prof && S.prof.av) | 0, fr: fr.includes(S.prof && S.prof.fr) ? S.prof.fr : 0, ar: 0 };
    if (!(N.own.av.includes(N.prof.av))) N.prof.av = 0;
    if (B.start) { N.frags += 60; N.crystals += 1; N.keepIt = 3; }
    return N;
  }

  // ---------- acciones (lo único que puede cambiar la partida) ----------
  // RANDOM: necesitan el azar del servidor. El resto el juego las aplica al momento y el servidor las repite.
  const RANDOM = { clanGive: 1, socClaim: 1, crChest: 1, evGift: 1, evBuy: 1, starter: 1, daily: 1, buy: 1, offer: 1, bpClaim: 1, expClaim: 1, chest: 1, foe: 1, fightStart: 1, fightEnd: 1, adm: 1 };
  const A = {
    starter(S, [l], ctx) {
      if (S.cr.length) throw E('Ya tienes criaturas'); if (![0, 3, 6].includes(l)) throw E('Criatura no válida');
      const rnd = ctx.rnd, a = addCreature(S, l, 0, 5);
      const others = NORMAL.filter(i => LINES[i].e !== LINES[l].e && LINES[i].e !== 'light' && LINES[i].e !== 'shadow');
      for (let i = others.length - 1; i > 0; i--) { const j = rint(i + 1, rnd);[others[i], others[j]] = [others[j], others[i]]; }
      const g1 = others[0], g2 = others.find(i => LINES[i].e !== LINES[g1].e);
      const b1 = addCreature(S, g1, 0, 3), b2 = addCreature(S, g2, 0, 3);
      const it = addItem(S, 'pet', LINES[l].e, 0); a.eq = { pet: it.i }; addItem(S, 'rune', LINES[l].e, 0);
      const u1 = addItem(S, 'rune', 'any', 0), u2 = addItem(S, 'orb', 'any', 0), u3 = addItem(S, 'pet', 'any', 0); b1.eq = { rune: u1.i, pet: u3.i }; b2.eq = { orb: u2.i };
      S.team = [a.i, b1.i, b2.i]; if (Array.isArray(S.keepCr)) { S.keepCr.forEach(k => { if (!S.cr.some(c => c.l === k)) addCreature(S, k, 0, 1); }); delete S.keepCr; } if (S.keepIt != null) { addItem(S, pick(TYPES, rnd), LINES[l].e, S.keepIt, 1); delete S.keepIt; } return { l, g1, g2 };
    },
    awaken(S, [id], ctx) { if (!S.s1) throw E('Aún no disponible'); const c = cr(S, id); if (!c) throw E('Criatura no válida'); const v = [10, 20, 30, 40].find(x => c.v === x && !(c.aw || []).includes(x)); if (v == null) throw E('Esta criatura no necesita despertar ahora');
      if ((S.ess | 0) < AWAKE[v]) throw E(`Necesitas ${AWAKE[v]} esencias para despertarla`); S.ess -= AWAKE[v]; (c.aw = c.aw || []).push(v); crXp(S, c, 0); track(S, ctx.now, 'lvl'); return true; },
    useXp(S, [id, n]) { if (!S.s1) throw E('Aún no disponible'); const c = cr(S, id); if (!c) throw E('Criatura no válida'); n = Math.max(1, Math.min(S.xpb | 0, Math.floor(+n) || 0)); if (!(S.xpb > 0) || !n) throw E('No tienes pociones de experiencia');
      if (c.v >= lvCap(c)) throw E(c.v >= LMAX[c.s] && c.s < 2 ? 'Primero evoluciónala' : c.v >= 50 ? 'Ya está al nivel máximo' : 'Primero despiértala con esencias');
      const need = (() => { let t = -(c.xp | 0), v = c.v; while (v < lvCap(c)) { t += XP_NEED(v); v++; } return Math.max(0, t); })(); n = Math.min(n, need); S.xpb -= n; const up = crXp(S, c, n); return { up, used: n }; },
    levelUp(S, [id], ctx) { if (S.s1) throw E('Ahora las criaturas suben de nivel combatiendo'); const c = cr(S, id); if (!c || !canLevel(S, c)) throw E('No se puede subir de nivel'); S.coins -= lvlCost(c); c.v++; track(S, ctx.now, 'lvl'); return true; },
    evolve(S, [id]) { const c = cr(S, id); if (!c || !canEvolve(S, c)) throw E('No se puede evolucionar'); const q = evoReq(c); S.frags -= q.frags; S.coins -= q.coins; S.crystals -= q.crystals; c.s++; stAdd(S, 'evo'); return true; },
    equip(S, [cid, itemId]) {
      const c = cr(S, cid), it = item(S, itemId); if (!c || !it) throw E('No existe');
      if (it.e !== 'any' && it.e !== LINES[c.l].e) throw E('Ese objeto es de otro elemento');
      unequipAll(S, it); c.eq = c.eq || {}; c.eq[it.t] = itemId; return true;
    },
    unequip(S, [cid, t]) { const c = cr(S, cid); if (c && c.eq) delete c.eq[t]; return true; },
    setTeam(S, [ids]) { if (!Array.isArray(ids)) throw E('Equipo no válido'); const u = []; ids.forEach(i => { if (cr(S, i) && !busy(S, i) && !u.includes(i)) u.push(i); }); S.team = u.slice(0, 3); return true; },
    evolveItem(S, [id], ctx) {
      if (S.s1) throw E('Los objetos ya no se juntan: la rareza se consigue en cofres, misiones y guardianes');
      const it = item(S, id), q = itemEvo(S, it); if (!q || !q.ok) throw E('No se puede evolucionar');
      const used = x => S.cr.some(c => c.eq && c.eq[x.t] === x.i);
      const cps = copies(S, it).sort((a, b) => used(a) - used(b) || (a.lv || 1) - (b.lv || 1) || a.i - b.i).slice(0, q.need);
      cps.forEach(x => { unequipAll(S, x); S.items = S.items.filter(y => y.i !== x.i); });
      S.coins -= q.cost; it.r++; it.xp = it.xp || 0; track(S, ctx.now, 'item'); return true;
    },
    sellItem(S, [id], ctx) { const it = item(S, id); if (!it) throw E('No existe'); const p = sellPrice(it); unequipAll(S, it); S.items = S.items.filter(x => x.i !== id); S.coins += p; track(S, ctx.now, 'item'); return p; },
    daily(S, _, ctx) {
      const now = ctx.now, rnd = ctx.rnd, td = day(now); if (S.daily === td) throw E('Ya has abierto el cofre de hoy');
      // calendario semanal: días 1 a 7 seguidos; el 7.º trae premio grande y luego vuelve a empezar
      track(S, now, 'chest'); const y = day(now - 864e5); S.streak = S.daily === y ? (S.streak % 7) + 1 : 1; S.daily = td;
      const P = dailyPrize(S.streak), c = P.c, g = P.g; S.coins += c; S.gems += g; S.frags += P.f; S.ess = (S.ess || 0) + P.e;
      const anyI = S.streak < 3 && rnd() < .5, it = addItem(S, pick(TYPES, rnd), anyI ? 'any' : pick(ELS, rnd), anyI ? 0 : randRarity(rnd, S.streak >= 7 ? [30, 40, 20, 8, 2] : [65, 25, 8, 2, 0]));
      return { it: it.i, c, g, f: P.f, e: P.e, d: S.streak };
    },
    ad(S, [k], ctx) {
      if (k === 'en') { adUse(S, ctx.now, 'en'); energy(S, ctx.now); S.en = Math.min(EN_MAX, S.en + AD_EN); return `+${AD_EN} energía`; }
      if (k === 'coins') { adUse(S, ctx.now, 'coins'); S.coins += 30; return '+30 monedas'; }
      if (k === 'dbl') { const c = S.dbl | 0; if (!c) throw E('No hay premio que duplicar'); adUse(S, ctx.now, 'dbl'); S.dbl = 0; S.coins += c; return `+${c} monedas extra`; }
      throw E('Anuncio no válido');
    },
    crChest(S, [n], ctx) {
      n = n === 10 ? 10 : 1; const cost = n === 10 ? CR_PRICE10 : CR_PRICE; if (S.gems < cost) throw E('No tienes gemas suficientes'); S.gems -= cost;
      const rnd = ctx.rnd, szn = bpSeason(ctx.now), legs = LEGS.filter(l => LINES[l].szn === szn), out = [];
      for (let k = 0; k < n; k++) {
        S.cpity = (S.cpity || 0) + 1; let t = crRoll(rnd, legs.length, 0);
        if (t < 2 && S.cpity >= CR_PITY) t = crRoll(rnd, legs.length, 2);
        if (t >= 2) S.cpity = 0; out.push(crGive(S, t, rnd, legs));
      }
      return out;
    },
    buy(S, [k], ctx) {
      const p = PRICE[k]; if (!p) throw E('No existe'); if (S.gems < p) throw E('No tienes gemas suficientes'); S.gems -= p; const rnd = ctx.rnd;
      if (k === 'egg') { const have = new Set(S.cr.map(c => c.l)), free = NORMAL.filter(i => !have.has(i)); if (!free.length) { S.frags += 40; return { all: 1 }; } const l = pick(free, rnd); addCreature(S, l, 0, 1); return { l }; }
      if (k === 'box') { S.pity = (S.pity || 0) + 1; let r = randRarity(rnd); if (S.s1) r = Math.min(r, 2); let hi = 0; if (r < 3 && S.pity >= PITY) { r = rnd() < .15 ? 4 : 3; hi = 1; } if (r >= 3) S.pity = 0; const it = addItem(S, pick(TYPES, rnd), pick(ELS, rnd), r, hi); return { it: it.i, lucky: r >= 3 }; } // el cofre n.º 10 siempre da épico o legendario, como promete la tienda
      if (k === 'cry') { S.crystals++; return {}; }
      if (k === 'frag') { S.frags += 40; return {}; }
      if (k === 'en') { S.en = EN_MAX; S.enTs = ctx.now; return {}; }
    },
    offer(S, _, ctx) {
      const o = offerToday(ctx.now), d = day(ctx.now); if (S.offer === d) throw E('Ya has comprado la oferta de hoy'); if (S.gems < o.p) throw E('No tienes gemas suficientes');
      S.gems -= o.p; S.offer = d; const g = o.give, out = {};
      if (g.frags) S.frags += g.frags; if (g.cry) S.crystals += g.cry; if (g.coins) S.coins += g.coins; if (g.en) { S.en = EN_MAX; S.enTs = ctx.now; }
      if (g.item) { const it = addItem(S, pick(TYPES, ctx.rnd), pick(ELS, ctx.rnd), randRarity(ctx.rnd, g.item), 1); out.it = it.i; }
      return out;
    },
    mkBuy(S, [i], ctx) {
      const d = day(ctx.now), list = market(S, ctx.now), o = list[i]; if (!o) throw E('No existe');
      if (!S.mk || S.mk.d !== d) S.mk = { d, n: 0, got: [] }; if (S.mk.got.includes(i)) throw E('Ya lo has comprado'); if (S.coins < o.p) throw E('No tienes monedas suficientes');
      S.coins -= o.p; S.mk.got.push(i); let it = null;
      if (o.k === 'item') it = addItem(S, o.t, o.e, o.r); else if (o.k === 'frag') S.frags += o.n; else if (o.k === 'cry') S.crystals += o.n;
      return it ? it.i : true;
    },
    setProf(S, [av, fr]) {
      if (!avOk(S, av)) throw E('Ese avatar aún no es tuyo'); if (!frOk(S, fr)) throw E('Ese marco aún no es tuyo');
      S.prof = { ...(S.prof || {}), av, fr }; return true;
    },
    buyAv(S, [i]) { const a = AVATARS[i]; if (!a || !a.g) throw E('No se puede comprar'); if (own(S).av.includes(i)) throw E('Ya es tuyo'); if (S.gems < a.g) throw E('No tienes gemas suficientes'); S.gems -= a.g; own(S).av.push(i); S.prof = { ...(S.prof || { fr: 0 }), av: i }; return true; },
    buyFr(S, [i]) { const f = FRAMES[i]; if (!f || !f.g) throw E('No se puede comprar'); if (own(S).fr.includes(i)) throw E('Ya es tuyo'); if (S.gems < f.g) throw E('No tienes gemas suficientes'); S.gems -= f.g; own(S).fr.push(i); S.prof = { ...(S.prof || { av: 0 }), fr: i }; return true; },
    socGo(S, [k], ctx) { const x = SOCIAL.find(y => y.k === k); if (!x) throw E('No existe'); const o = socInit(S); if (!o.ok.includes(k) && !o.go[k]) o.go[k] = ctx.now; return true; },
    socClaim(S, [k], ctx) {
      const x = SOCIAL.find(y => y.k === k); if (!x) throw E('No existe'); const o = socInit(S); if (o.ok.includes(k)) throw E('Ya has recogido este premio');
      if (k === 'tg') { if (ctx.tgMember === false) throw E('Aún no estás en el canal. Únete y vuelve a intentarlo.'); }
      else if (!o.go[k] || ctx.now - o.go[k] < SOC_WAIT) throw E('Primero abre el enlace y síguenos');
      o.ok.push(k); S.gems += SOC_GEMS; const all = socAll(S); if (all) { const i = ARENAS.findIndex(a => a.soc); if (i >= 0) S.prof = { ...(S.prof || { av: 0, fr: 0 }), ar: i }; }
      return { gems: SOC_GEMS, all };
    },
    setArena(S, [i]) { if (!arOk(S, i)) throw E('Esa arena aún no es tuya'); S.prof = { ...(S.prof || { av: 0, fr: 0 }), ar: i }; return true; },
    buyAr(S, [i]) { const a = ARENAS[i]; if (!a || !a.g) throw E('No se puede comprar'); if (arOk(S, i)) throw E('Ya es tuya'); if (S.gems < a.g) throw E('No tienes gemas suficientes'); S.gems -= a.g; const o = own(S); o.ar = o.ar || []; o.ar.push(i); S.prof = { ...(S.prof || { av: 0, fr: 0 }), ar: i }; return true; },
    // crea una mítica con 100 esencias míticas
    mythCraft(S, [l]) { if (!LINES[l] || !LINES[l].myth) throw E('No existe'); if (S.cr.some(c => c.l === l)) throw E('Ya la tienes'); if ((S.ess || 0) < ESS_CRAFT) throw E(`Necesitas ${ESS_CRAFT} esencias míticas`); S.ess -= ESS_CRAFT; addCreature(S, l, 0, 1); return true; },
    bpClaim(S, [lv, prem], ctx) {
      const bp = bpInit(S, ctx.now); lv = lv | 0; const k = prem ? 'p' : 'f';
      if (lv < 1 || lv > BP_LV || bpLevel(bp) < lv) throw E('Aún no has llegado a ese nivel'); if (prem && !bp.prem) throw E('Necesitas el pase premium');
      if (bp[k].includes(lv)) throw E('Ya lo has recogido'); bp[k].push(lv); const r = bpReward(lv, !!prem, bpSeason(ctx.now)); return { it: grantReward(S, r, ctx.rnd), t: r.t };
    },
    bpBuyLvl(S, _, ctx) { const bp = bpInit(S, ctx.now); if (bpLevel(bp) >= BP_LV) throw E('Ya estás en el nivel máximo'); if (S.gems < BP_LVL_GEMS) throw E('No tienes gemas suficientes'); S.gems -= BP_LVL_GEMS; bp.xp = (bpLevel(bp) + 1) * BP_XP; return true; },
    tJoin(S, _, ctx) {
      const T = tourInit(S, ctx.now); if (!T) throw E('El torneo es el sábado y el domingo'); if (T.run) throw E('Ya estás dentro: termina tus combates');
      if (T.runs >= 1) { if (S.gems < T_EXTRA) throw E('No tienes gemas suficientes'); S.gems -= T_EXTRA; }
      T.runs++; T.run = { n: 0, w: 0 }; stAdd(S, 'tour'); return true;
    },
    sznSeen(S) { if (S.sznRew) S.sznRew.seen = 1; return true; },
    // cartera TON para recibir premios (dirección en formato 0:hex que da TON Connect); vacía = desconectar
    achClaim(S, [k]) {
      const a = ACH.find(x => x.k === k); if (!a) throw E('Ese logro no existe'); if (!achReady(S, a)) throw E('Aún no has completado este logro');
      const d = achDone(S, a), r = a.r[d]; S.ach = S.ach || {}; S.ach[k] = d + 1; grantReward(S, r, () => 0); return rewTxt(r); },
    setTeamName(S, [n]) { S.teamName = checkName(n, 20) || undefined; return true; },
    setNick(S, [id, n]) { const c = cr(S, id); if (!c) throw E('Criatura no válida'); c.nick = checkName(n, 14) || undefined; return true; },
    setLang(S, [l]) { if (l !== 'es' && l !== 'en') throw E('Idioma no válido'); S.lang = l; return true; },
    setNoti(S, [on]) { S.noti = on ? 1 : 0; return true; },
    setTz(S, [m]) { m = Math.round(Number(m)); if (!isFinite(m) || m < -840 || m > 840) throw E('Zona horaria no válida'); S.tz = m; return true; },
    setWallet(S, [a]) { a = String(a || ''); if (a && !/^-?[01]:[0-9a-fA-F]{64}$/.test(a)) throw E('Dirección de cartera no válida'); S.wal = a.toLowerCase(); return true; },
    // tutorial: paso actual y premio único al terminarlo
    tutStep(S, [n]) { n = n | 0; if (n < 0 || n > 50) throw E('Paso no válido'); if (S.tut !== 99) S.tut = n; return true; },
    tutDone(S) { if (S.tutPaid) { S.tut = 99; return 0; } S.tutPaid = 1; S.tut = 99; S.gems += 100; return 100; },
    evGift(S, _, ctx) {
      if (!evOn(ctx.now, S)) throw E('El evento no está activo'); const ev = evInit(S, ctx.now), d = day(ctx.now); if (ev.gd === d) throw E('Ya has abierto el regalo de hoy. ¡Vuelve mañana!');
      ev.gd = d; const r = evGiftOf(ctx.now); ev.cp += r.cp; grantReward(S, { ...r, cp: 0 }, ctx.rnd); return r.t; },
    evBuy(S, [k], ctx) {
      if (!evOn(ctx.now, S) && ctx.now >= EV.to + 3 * 864e5) throw E('La tienda del evento está cerrada');
      const ev = evInit(S, ctx.now), it = EV_SHOP.find(x => x.k === k); if (!it) throw E('Ese artículo no existe');
      const n = ev.got[k] || 0; if (n >= it.max) throw E(it.max === 1 ? 'Ya es tuyo' : 'Ya has comprado todos los de este evento');
      if (it.av != null && own(S).av.includes(it.av) || it.fr != null && own(S).fr.includes(it.fr) || it.ar != null && (own(S).ar || []).includes(it.ar)) throw E('Ya es tuyo');
      if (ev.cp < it.c) throw E('No tienes copos suficientes'); ev.cp -= it.c; ev.got[k] = n + 1;
      const o = own(S); if (it.av != null) o.av.push(it.av); if (it.fr != null) o.fr.push(it.fr); if (it.ar != null) { o.ar = o.ar || []; o.ar.push(it.ar); }
      grantReward(S, { gems: it.gems, ess: it.ess, cry: it.cry, egg: it.egg }, ctx.rnd); return it.n; },
    skinBuy(S, [k, cur], ctx) {
      const d = SKINS.find(x => x.k === k); if (!d) throw E('Esa skin no existe');
      const o = own(S); o.sk = o.sk || []; if (o.sk.includes(k)) throw E('Ya es tuya');
      if (cur === 'cp') { if (!evOn(ctx.now, S) && ctx.now >= EV.to + 3 * 864e5) throw E('La tienda del evento está cerrada'); const ev = evInit(S, ctx.now); if (ev.cp < d.c) throw E('No tienes copos suficientes'); ev.cp -= d.c; }
      else { if (S.gems < d.g) throw E('No tienes gemas suficientes'); S.gems -= d.g; }
      o.sk.push(k); return d.n; },
    skinSet(S, [id, k], ctx) {
      const c = cr(S, id); if (!c) throw E('Esa criatura no existe');
      if (!k) { delete c.sk; return null; }
      const d = SKINS.find(x => x.k === k); if (!d || !(own(S).sk || []).includes(k)) throw E('No tienes esa skin');
      if (d.l !== c.l || d.s !== c.s) throw E('Esa skin es para ' + LINES[d.l].n[d.s]);
      c.sk = k; return k; },
    vipDaily(S, _, ctx) { if (!isVip(S, ctx.now)) throw E('Solo para el Club VIP'); const d = day(ctx.now); if (S.vipDay === d) throw E('Ya has recogido las gemas de hoy'); S.vipDay = d; S.gems += VIP_GEMS; return VIP_GEMS; },
    mkRefresh(S, _, ctx) {
      const d = day(ctx.now); if (S.gems < MK_REFRESH) throw E('No tienes gemas suficientes');
      if (!S.mk || S.mk.d !== d) S.mk = { d, n: 0, got: [] }; S.gems -= MK_REFRESH; S.mk.n++; S.mk.got = []; return true;
    },
    expSend(S, [z, h, ids, sp], ctx) {
      const now = ctx.now; expInit(S);
      if (!ZONES[z] || !DURS.includes(h) || !Array.isArray(ids) || !ids.length || ids.length > 3) throw E('Expedición no válida');
      const u = [...new Set(ids)]; if (u.length !== ids.length || u.some(id => !cr(S, id) || busy(S, id))) throw E('Alguna criatura no está disponible');
      if (sp) { if (z !== spZone(now) || S.exp.spDone === day(now) || spAct(S) || h !== 4) throw E('La expedición dorada no está disponible'); }
      else { if (actIn(S, z)) throw E('Ya hay una expedición en esa zona'); if (expAct(S).filter(x => !x.sp).length >= expSlots(S, now)) throw E('No hay hueco libre'); }
      const cs = u.map(id => cr(S, id)), q = sp ? { k: 'pow', p: spReq(S) } : zoneReq(S, z, now), met = reqMet(S, q, cs);
      if (sp && !met) throw E('Al grupo le falta poder');
      if (!S.team.filter(t => !u.includes(t)).length && S.cr.filter(c => !busy(S, c.i) && !u.includes(c.i)).length === 0) throw E('Deja al menos una criatura para combatir');
      S.exp.act.push({ z, cids: u, h, start: now, met: !sp && met, sp: !!sp }); if (sp) S.exp.spDone = day(now);
      S.team = S.team.filter(t => !u.includes(t)); track(S, now, 'expSend'); return true;
    },
    expRush(S, [key], ctx) { const x = findExp(S, key); if (!x) throw E('No existe'); if (expLeft(x, ctx.now) <= 0) return true; const c = rushCost(x, ctx.now); if (S.gems < c) throw E('No tienes gemas suficientes'); S.gems -= c; x.start = ctx.now - x.h * 3600e3; return true; },
    expAd(S, [key], ctx) { const x = findExp(S, key); if (!x) throw E('No existe'); adUse(S, ctx.now, 'exp'); x.start -= 30 * 60e3; return true; },
    expClaim(S, [key], ctx) {
      const now = ctx.now, rnd = ctx.rnd, x = findExp(S, key); if (!x || expLeft(x, now) > 0) throw E('Todavía no ha vuelto');
      const cs = mem(x).map(id => cr(S, id)).filter(Boolean);
      const g = groupGain(S, x.z, x.h, cs, (x.met ? 1.5 : 1) * (x.sp ? 2.5 : 1)); S.coins += g.coins; S.frags += g.frags;
      cs.forEach(m => { if (m.eq) TYPES.forEach(t => { if (S.s1 && t !== 'pet') return; const it = item(S, m.eq[t]); if (it) addXp(it, 6 * x.h); }); if (S.s1) crXp(S, m, 20 * x.h); });
      const mu = addMast(S, x.z, x.h * cs.length * (x.sp ? 2 : 1)), ml = mast(S, x.z).lv; const out = { g, mu, ml, z: x.z, sp: !!x.sp, h: x.h, cids: mem(x), story: rint(STORY_N, rnd) };
      const pi = (x.h === 6 ? .3 : x.h === 4 ? .15 : .05) * (1 + .25 * (cs.length - 1)) + .02 * (ml - 1);
      if (x.sp || rnd() < pi || (x.h === 2 && rnd() < .2)) { const any = !x.sp && (x.h === 2 || rnd() < .3), it = addItem(S, pick(TYPES, rnd), any ? 'any' : (rnd() < .6 + .03 * ml ? x.z : pick(ELS, rnd)), any ? 0 : randRarity(rnd, x.sp ? [0, 40, 40, 18, 2] : x.h === 6 ? [50, 32, 14, 4, 0] : [65, 27, 7, 1, 0])); out.it = it.i; }
      if (rnd() < (x.sp ? .6 : x.h === 6 ? .06 : x.h === 4 ? .02 : 0)) { S.crystals++; out.cry = 1; }
      if (x.sp) { out.gems = 10 + rint(11, rnd); S.gems += out.gems; }
      S.exp.act = S.exp.act.filter(y => y !== x); if (!S.team.length) S.team = cs.slice(0, 3).map(m => m.i); track(S, now, 'expClaim'); bpAdd(S, now, 'exp');
      return out;
    },
    // si no hay anuncios para este jugador (pasa en algunos países), la misión de anuncios no le bloquea el cofre
    adNoFill(S, _, ctx) { dailyInit(S, ctx.now); const d = S.exp.daily; d.adnf = Math.min(9, (d.adnf || 0) + 1); return d.adnf; },
    claimAds(S, _, ctx) { dailyInit(S, ctx.now); const d = S.exp.daily; if ((d.adn || 0) < AD_TASK || d.adg) throw E('Misión no completada'); d.adg = true; S.coins += 200; S.gems += 10; return true; },
    claimTask(S, [i], ctx) { dailyInit(S, ctx.now); const t = S.exp.daily.tasks[i]; if (!t || !t.done || t.got) throw E('Misión no completada'); t.got = true; S.coins += 150; S.gems += 5; bpAdd(S, ctx.now, 'task'); return true; },
    chest(S, _, ctx) { dailyInit(S, ctx.now); const d = S.exp.daily, rnd = ctx.rnd; if (d.chest || !d.tasks.every(t => t.got)) throw E('Completa las 3 misiones'); if (!adOk(S, ctx.now)) throw E('Completa también la misión de anuncios'); d.chest = true; S.frags += 15; S.gems += 10; S.ess = (S.ess || 0) + 3; const it = addItem(S, pick(TYPES, rnd), pick(ELS, rnd), randRarity(rnd, [40, 38, 17, 5, 0])); return { it: it.i }; },
    // combate: el rival lo sortea el servidor; la victoria la comprueba repitiendo el combate
    foe(S, [again], ctx) {
      let lost = null; if (S.fight && S.fight.seed) { lost = A.fightEnd(S, [[], true], ctx).out; } // abandonar un combate empezado cuenta como derrota
      const sig = teamSig(S); if (again || !S.fight || S.fight.sig !== sig || S.fight.foe.boss) S.fight = { foe: genFoe(S, ctx.rnd, ctx.opp), sig }; noteOpp(S); return { foe: S.fight.foe, lost };
    },
    fightStart(S, [mode, si], ctx) {
      const tour = mode === true || mode === 'tour', bossM = mode === 'boss', story = mode === 'story', clanM = mode === 'clan';
      if (clanM && !(ctx.clan && ctx.clan.opp)) throw E(ctx.clanErr || 'La guerra de clanes solo funciona con conexión');
      if (story) { si = si | 0; if (si < 0 || si >= ST_N) throw E('Combate no válido'); if (si > (S.sto | 0)) throw E('Primero gana el combate anterior'); }
      const now = ctx.now; let lost = null;
      if (S.fight && S.fight.seed) { lost = A.fightEnd(S, [[], true], ctx).out; } // combate anterior sin terminar: cuenta como derrota
      const my = fightTeam(S); if (!my.length) throw E('No tienes criaturas para combatir');
      let T = null, BS = null; if (bossM) { BS = bossInit(S, now); if (!BS) throw E('El jefe mundial aparece los viernes'); if (BS.att >= BOSS_ATT) throw E('Ya has usado tus 3 ataques de hoy'); }
      else if (tour) { T = tourInit(S, now); if (!T || !T.run) throw E('Entra al torneo para combatir'); if (T.run.n >= T_FIGHTS) throw E('Ya has hecho los 10 combates de esta entrada'); }
      else if (story && si === (S.sto | 0)) { /* historia: los combates nuevos no gastan energía */ }
      else if (clanM) { /* guerra de clanes: tiene sus propios ataques diarios, no gasta energía */ }
      else if (!(S.adm && S.freeEn && ctx.owner)) { if (energy(S, now) < 1) throw E('Sin energía: recarga en la Tienda o espera'); if (S.en === EN_MAX) S.enTs = now; S.en--; }
      const sig = teamSig(S); if (clanM) S.fight = { foe: genFoe(S, ctx.rnd, ctx.clan.opp), sig: 'clan' }; else if (story) S.fight = { foe: storyFoe(si), sig: 'story' }; else if (BS) { S.fight = { foe: bossFoe(S), sig: 'boss' }; BS.att++; } else if (!S.fight || S.fight.sig !== sig || S.fight.foe.boss) S.fight = { foe: genFoe(S, ctx.rnd, ctx.opp), sig }; if (!story && !BS && !clanM) noteOpp(S);
      S.fight.boss = BS ? BS.id : null; S.fight.story = story ? si : null; S.fight.free = story && si === (S.sto | 0) ? 1 : 0;
      S.fight.seed = 1 + Math.floor(ctx.rnd() * 2147483646); S.fight.team = my.map(c => c.i); S.fight.t = now; S.fight.tour = T ? T.id : null;
      S.fight.clan = clanM ? { w: ctx.clan.w, c: ctx.clan.c, t: ctx.clan.t, n: ctx.clan.n } : null;
      // foto del equipo al empezar: lo que cambie durante el combate no cuenta
      const its = []; my.forEach(c => TYPES.forEach(t => { const it = item(S, (c.eq || {})[t]); if (it) its.push(JSON.parse(JSON.stringify(it))); }));
      S.fight.snap = { cr: JSON.parse(JSON.stringify(my)), items: its };
      return { foe: S.fight.foe, seed: S.fight.seed, team: S.fight.team, lost, clan: S.fight.clan || undefined };
    },
    fightEnd(S, [choices, quit], ctx) {
      const F = S.fight; if (!F || !F.seed) throw E('No hay combate en curso');
      const snap = F.snap || { cr: [], items: [] };
      if (F.boss) { // ataque al jefe: cuenta el daño hecho en las 6 rondas
        const Bt = quit || !snap.cr.length ? null : simulate(snap, snap.cr, F.foe.team, F.seed, Array.isArray(choices) ? choices.slice(0, 2000) : [], []);
        const bu = Bt && Bt.units.find(u => u.boss), dmg = bu ? bu.max - bu.hp : 0; S.fight = null;
        const B0 = S.boss && S.boss.id === F.boss ? S.boss : null; if (B0) { B0.dmg += dmg; B0.best = Math.max(B0.best || 0, dmg); }
        const c = Math.min(600, Math.round(dmg / 8)); S.coins += c; S.games++; track(S, ctx.now, 'fight'); stAdd(S, 'boss'); bpAdd(S, ctx.now, 'loss'); const xo = []; teamXp(S, XP_GAIN.boss, xo);
        return { win: false, boss: { dmg, id: F.boss }, out: [`Daño al jefe: ${dmg.toLocaleString('es')}`, `+${c} monedas`, ...xo] };
      }
      if (F.clan) { // guerra de clanes: estrellas según las criaturas tuyas que siguen en pie (sin trofeos)
        const Bt = quit || !snap.cr.length ? null : simulate(snap, snap.cr, F.foe.team, F.seed, Array.isArray(choices) ? choices.slice(0, 2000) : [], F.foe.items), win = !!(Bt && Bt.win);
        let st = 0; if (win) { const mine = Bt.units.filter(u => u.side === 'me'), al = mine.filter(u => u.hp > 0).length; st = al >= mine.length ? 3 : al >= 2 ? 2 : 1; }
        S.fight = null; const c = 40 + st * 30; S.coins += c; S.games++; track(S, ctx.now, 'fight'); if (win) track(S, ctx.now, 'win'); bpAdd(S, ctx.now, win ? 'win' : 'loss'); const xo = []; teamXp(S, XP_GAIN.clan + st * 10, xo);
        return { win, clan: { ...F.clan, st }, out: [win ? `${'⭐'.repeat(st)} ${st} ${st === 1 ? 'estrella' : 'estrellas'} para tu clan` : 'Sin estrellas esta vez', `+${c} monedas`, ...xo] };
      }
      const Bt = !quit && snap.cr.length > 0 ? simulate(snap, snap.cr, F.foe.team, F.seed, Array.isArray(choices) ? choices.slice(0, 2000) : [], F.foe.items) : null, win = !!(Bt && Bt.win);
      if (F.story != null) { // historia: sin trofeos; la primera vez da premio extra y abre el siguiente combate
        const si = F.story; S.fight = null; const out = F.free && !win ? [] : reward(S, win, ctx, null, true); let st = null;
        if (win && si === (S.sto | 0)) { const P = storyPrize(si); S.sto = si + 1; S.coins += P.c; S.gems += P.g; st = { first: 1, n: S.sto };
          out.unshift(`¡Primera victoria! +${P.c} monedas · +${P.g} gemas`);
          if (P.cr) { const g = crGive(S, crRoll(ctx.rnd, false, 1), ctx.rnd, LEGS); st.cr = g; out.unshift(`¡Criatura ${CR_RAR[g.t].toLowerCase()} de premio!${g.dup ? ' (repetida: ' + g.dup + ')' : ''}`); }
          if (S.s1 && si % ST_K === ST_K - 1) { const ch = Math.floor(si / ST_K), it = addItem(S, pick(TYPES, ctx.rnd), ST_CH[ch], ch >= 4 ? 4 : 3, 1); st.it = it.i; out.unshift(it.dupT ? `Objeto del guardián repetido: ${it.dupT}` : `¡Premio del guardián: ${ITEM[it.t]} ${RAR[it.r].toLowerCase()} de ${EL[it.e]}!`); } }
        return { win, out, story: st || { n: S.sto | 0 } };
      }
      const ft = F.foe.tro, tid = F.tour, t0 = S.tro; S.fight = null; const out = reward(S, win, ctx, ft, !!tid);
      if (!tid) histAdd(S, { w: win ? 1 : 0, d: S.tro - t0, tu: Bt ? Bt.round : 0, n: String(F.foe.name || 'Rival').slice(0, 24), m: snap.cr, o: F.foe.team, t: ctx.now });
      let tr = null; if (tid && S.tour && S.tour.id === tid && S.tour.run) { const R = S.tour.run; R.n++; if (win) R.w++; tr = { n: R.n, w: R.w };
        if (R.n >= T_FIGHTS) { S.tour.best = Math.max(S.tour.best ?? 0, R.w); S.tour.run = null; tr.done = 1; out.push(`Torneo: ${R.w} victorias de ${T_FIGHTS}`); } }
      return { win, out, tr };
    },
    // regalar 1 de energía a un compañero de clan que la ha pedido (el servidor comprueba la petición)
    clanGive(S, [rid], ctx) {
      if (!ctx.don) throw E('Esta petición ya no está disponible'); const now = ctx.now; energy(S, now);
      if (S.en < 1) throw E('No te queda energía para regalar'); const d = clanDay(now); if (!S.cdon || S.cdon.d !== d) S.cdon = { d, n: 0 };
      if (S.cdon.n >= CLAN.don) throw E(`Ya has regalado ${CLAN.don} veces hoy`);
      if (S.en === EN_MAX) S.enTs = now; S.en--; S.cdon.n++; S.coins += 25; return { don: ctx.don, out: ['+25 monedas por ayudar a tu clan'] };
    },
    // panel de administrador: solo la cuenta del dueño
    adm(S, [a, x, y], ctx) {
      if (!ctx.owner) throw E('Solo el administrador');
      const now = ctx.now;
      if (a === 'on') S.adm = true; if (a === 'off') { S.adm = false; S.freeEn = false; }
      if (a === 'free') S.freeEn = !!x;
      if (a === 'tour') S.tourTest = !!x;
      if (a === 'boss') S.bossTest = !!x;
      if (a === 'ev') S.evTest = !!x; if (a === 'evcp') evInit(S, now).cp += 500;
      if (a === 'coins') S.coins += 10000; if (a === 'gems') S.gems += 1000; if (a === 'frags') S.frags += 200; if (a === 'cry') S.crystals += 10; if (a === 'en') { S.en = EN_MAX; S.enTs = now; } if (a === 'tro') S.tro += 500;
      if (a === 'expnow') expAct(S).forEach(e => { e.start = now - e.h * 3600e3; });
      if (a === 'all') { const have = new Set(S.cr.map(c => c.l)); LINES.forEach((_, l) => { if (!have.has(l)) addCreature(S, l, 0, 1); }); }
      if (a === 'max') S.cr.forEach(c => { c.s = 2; c.v = 50; });
      if (a === 'cria') S.cr.forEach(c => { c.s = 0; c.v = 1; });
      if (a === 'items') { const have = new Set(S.items.map(i => i.t + i.e + i.r)); ELS.forEach(e => TYPES.forEach(t => { for (let r = 0; r < 5; r++) if (!have.has(t + e + r)) addItem(S, t, e, r, 1); })); TYPES.forEach(t => addItem(S, t, 'any', 0)); }
      if (a === 'stage') { const c = cr(S, x); if (c) { c.s = Math.max(0, Math.min(2, +y)); c.v = Math.max(LMIN[c.s], Math.min(LMAX[c.s], c.v)); } }
      if (a === 'level') { const c = cr(S, x), v = Math.max(1, Math.min(50, +y)); if (c) { c.s = v >= 30 ? Math.max(c.s, 2) : v >= 15 ? Math.max(c.s, 1) : c.s; c.v = Math.max(LMIN[c.s], Math.min(LMAX[c.s], v)); } }
      if (a === 's1') { const N = s1Reset(S, now); Object.keys(S).forEach(k => delete S[k]); Object.assign(S, N, { adm: true }); expInit(S); return true; } // probar ya el sistema de la Temporada 1
      if (a === 'reset') { const n = S.name; Object.keys(S).forEach(k => delete S[k]); Object.assign(S, fresh(now), { name: n }); }
      return true;
    },
  };
  // aplica una acción; si no es válida lanza un error y la partida no cambia
  function apply(S, name, args, ctx) {
    const f = A[name]; if (!f || !Object.prototype.hasOwnProperty.call(A, name)) throw E('Acción desconocida');
    if (!S.exp) expInit(S); stInit(S);
    if (ctx && ctx.now) { seasonRoll(S, ctx.now); const d = day(ctx.now); if (S.dl !== d) { S.dl = d; S.dn = (S.dn || 0) + 1; } }
    const snap = JSON.stringify(S);
    LASTDUP = null; try { const r = f(S, Array.isArray(args) ? args : [], ctx); if (LASTDUP && r && typeof r === 'object' && !Array.isArray(r)) r.dup = LASTDUP; return r; }
    catch (e) { const o = JSON.parse(snap); Object.keys(S).forEach(k => delete S[k]); Object.assign(S, o); throw e; }
  }

  return {
    synergy, SYN_BONUS,
    adOk, s1Reset, betaGift, histSum, HIST_N, BETA_TOP, BETA_GIFT, XP_NEED, AWAKE, DUP_PAY, lvCap, crXp, CLAN, clanDay, clanWk, clanGoal, LINES, SIG, GSK, LMSK, NORMAL, MYTHS, EPICS, LEGS, tierOf, TIER_MUL, CR_RAR, CR_ODDS, CR_PITY, CR_PRICE, CR_PRICE10, ESS_CRAFT, MSK, skill, EL, ELS, BASE, ROLE, SMUL, LMIN, LMAX, RAR, ITEM, TYPES, IBON, PBON, ANY_I, ANY_P, CAP, EN_MAX, EN_MS, AD_EN, ADS, AD_TASK, est, mult, LEAGUE, PRICE, PACKS, OFFERS, AVATARS, FRAMES, ARENAS, VIP_GEMS, REF_GEMS, REF_DAYS, REF_BIG, BOSS_ATT, BOSS_ROUNDS, BOSS_NAME, SZN, T_FIGHTS, T_EXTRA, BP_LV, BP_XP, BP_LVL_GEMS, BP_PTS, MK_N, MK_REFRESH, PITY, ADS, ZONES, DURS, MAST_MAX, TASKS, BEATS, SK, UNLOCK, RANDOM,
    day, seedR, mulberry, fresh, cr, item, itemBonus, stats, power, league, energy, mem, busy, lvlCost, evoReq, canLevel, canEvolve, itNeed, addXp, evoCost, copies, itemEvo, sellPrice,
    SKINS, skinOf, ST_AR, BAL, S1, SOCIAL, SOC_GEMS, SOC_WAIT, socAll, socLeft, dailyPrize, storyFoe, storyPrize, ST_CH, ST_K, ST_N, expInit, expAct, expSlots, actIn, spAct, mast, mastNeed, zoneReq, reqMet, spZone, spReq, groupGain, expGain, expLeft, rushCost, findExp, dailyInit, adsLeft, avOk, frOk, arOk, isVip, cleanName, ACH, achTxt, achVal, achDone, achReady, achCount, rewTxt, EV, EV_PTS, EV_SHOP, evOn, evInit, evGiftOf, refCode, refUid, bossId, bossNext, bossEnd, bossInit, bossFoe, bossPrize, division, divKey, seasonRoll, tourId, tourNext, tourEnd, tourInit, tourPrize, bpReward, bpId, bpEnd, bpSeason, sznName, bpInit, bpLevel, offerToday, market, mkGot, grantPack,
    mult, est, unlocked, fightTeam, teamSig, genFoe, teamSnap, teamPow, Battle, simulate, apply, A
  };
})();
if (typeof module !== 'undefined') module.exports = CORE;
