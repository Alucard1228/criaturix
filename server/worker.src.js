// Criaturix · servidor (Cloudflare Worker)
// Necesita: un secreto BOT_TOKEN y una base de datos D1 enlazada con el nombre DB.
// Este archivo no contiene ningún secreto: el token se guarda solo en Cloudflare.

const GAME_URL = 'https://alucard1228.github.io/criaturix/';
const GUIDE_URL = GAME_URL + 'guia.html', GUIDE_EN = GAME_URL + 'guide.html';
// ---------- canal oficial: noticias del juego ----------
const CHAN = '@criaturix_oficial', CHAN_KB = { inline_keyboard: [[{ text: '🎮 Jugar a Criaturix', url: 'https://t.me/Criaturix_bot' }]] };
// publica una sola vez por clave; si Telegram falla, se vuelve a intentar en la siguiente vuelta
async function chanPost(env, k, text, photo) {
  const r = await env.DB.prepare('INSERT OR IGNORE INTO cfg (k, v) VALUES (?, ?)').bind('c_' + k, String(Date.now())).run(); if (!r.meta.changes) return false;
  let ok = null; if (photo && text.length <= 1024) ok = await tg(env, 'sendPhoto', { chat_id: CHAN, photo, caption: text, parse_mode: 'HTML', reply_markup: CHAN_KB });
  if (!ok || !ok.ok) ok = await tg(env, 'sendMessage', { chat_id: CHAN, text, parse_mode: 'HTML', reply_markup: CHAN_KB, link_preview_options: { is_disabled: true } });
  if (!ok || !ok.ok) { await env.DB.batch([env.DB.prepare('DELETE FROM cfg WHERE k=?').bind('c_' + k), env.DB.prepare("INSERT OR REPLACE INTO cfg (k, v) VALUES ('c_err', ?)").bind(new Date().toISOString().slice(0, 16) + ' · ' + String((ok && ok.description) || 'sin respuesta de Telegram').slice(0, 200))]); return false; } return true;
}
// novedades y arreglos: se escriben en novedades.json (en la web del juego) y el bot las publica solas en el canal
async function chanNews(env, now, force) {
  // una vez al día (18:00 en Cuba = 23:00 UTC) junta todas las novedades sin publicar de los últimos 7 días en UN solo mensaje, para no saturar el canal.
  // /novedades (solo el dueño) lo publica ya, sin esperar a la hora.
  const day = new Date(now).toISOString().slice(0, 10);
  if (!force) {
    if (new Date(now).getUTCHours() < 23) return null;
    if (await env.DB.prepare('SELECT 1 FROM cfg WHERE k=?').bind('c_nvd_' + day).first()) return null;
    const r0 = await env.DB.prepare("SELECT v FROM cfg WHERE k='nv_t'").first(); if (r0 && now - Number(r0.v) < 600e3) return null;
    await env.DB.prepare("INSERT OR REPLACE INTO cfg (k, v) VALUES ('nv_t', ?)").bind(String(now)).run();
  }
  let L = []; try { const res = await fetch(GAME_URL + 'novedades.json?t=' + now, { cf: { cacheTtl: 0 } }); if (res.ok) L = await res.json(); else return { err: 'No se pudo leer novedades.json (' + res.status + ')' }; } catch (e) { return { err: 'No se pudo leer novedades.json' }; }
  const out = { sent: [], fail: [], done: 0 }, P = [];
  for (const n of (Array.isArray(L) ? L : []).slice().reverse()) { // de la más antigua a la más nueva
    if (!n || !n.id || !n.fecha || now - Date.parse(n.fecha) > 7 * 864e5) continue;
    if (await env.DB.prepare('SELECT 1 FROM cfg WHERE k=?').bind('c_nv_' + n.id).first()) { out.done++; continue; }
    P.push(n);
  }
  if (!P.length) return out;
  const esc = x => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  let t = P.length === 1 ? '' : '🛠️ <b>Novedades del día</b>\n\n';
  t += P.map(n => `${n.icono || '🛠️'} <b>${esc(n.titulo || 'Novedades y arreglos')}</b>\n` + (n.puntos || []).map(x => '• ' + esc(x)).join('\n')).join('\n\n');
  const en = P.flatMap(n => n.en || []); if (en.length) t += '\n\n🇬🇧 ' + en.map(x => esc(x)).join(' · ');
  t += '\n\n¡Gracias por jugar y por avisarnos de los fallos! 💛';
  const key = 'nvd_' + day + (force ? '_' + now : ''), foto = (P.find(n => n.foto) || {}).foto;
  if (await chanPost(env, key, t.slice(0, 4000), foto ? GAME_URL + foto : null)) {
    await env.DB.batch(P.map(n => env.DB.prepare('INSERT OR IGNORE INTO cfg (k, v) VALUES (?, ?)').bind('c_nv_' + n.id, String(now))));
    if (!force) await env.DB.prepare('INSERT OR IGNORE INTO cfg (k, v) VALUES (?, ?)').bind('c_nvd_' + day, String(now)).run();
    out.sent = P.map(n => n.titulo || n.id);
  } else out.fail = P.map(n => n.titulo || n.id);
  return out;
}
// idioma de cada jugador: español si su Telegram está en español; si no, inglés
const isEs = lc => /^es/i.test(lc || '');
const WELCOME = `<b>⚔️ CRIATURIX ⚔️</b>

Colecciona criaturas, hazlas evolucionar y lucha por la gloria en las ligas.

🐉 17 líneas de criaturas de 8 elementos y 6 míticas
🏆 Ligas mensuales, torneo cada fin de semana y jefe mundial los viernes
🎁 Todo se consigue jugando gratis
💎 Premios de temporada para los mejores

📖 En la guía tienes las reglas, los premios, a dónde va cada compra y la hoja de ruta.`;
const WELCOME_EN = `<b>⚔️ CRIATURIX ⚔️</b>

Collect creatures, evolve them and fight for glory in the leagues.

🐉 17 creature lines of 8 elements and 6 mythics
🏆 Monthly leagues, a tournament every weekend and a world boss on Fridays
🎁 Everything can be earned by playing for free
💎 Season prizes for the best players

📖 The guide has the rules, the prizes, where every purchase goes and the roadmap.`;
// Los productos de Stars y sus precios están en core.js (CORE.PACKS): el precio lo decide el servidor, nunca el juego.
const PACKS = CORE.PACKS;
const OWNER = 818929960; // tu cuenta de Telegram: la única con modo administrador
const MAX_ACTS = 60;     // acciones por petición

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};
const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'Content-Type': 'application/json', ...CORS } });

let ready = false;
async function init(env) {
  if (ready) return;
  await env.DB.batch([
    env.DB.prepare('CREATE TABLE IF NOT EXISTS saves (uid INTEGER PRIMARY KEY, data TEXT, ts INTEGER)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS ver (uid INTEGER PRIMARY KEY, v INTEGER DEFAULT 0)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS players (uid INTEGER PRIMARY KEY, name TEXT, tro INTEGER DEFAULT 0, ts INTEGER)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS purchases (charge TEXT PRIMARY KEY, uid INTEGER, pack INTEGER, gems INTEGER, stars INTEGER, ts INTEGER, claimed INTEGER DEFAULT 0)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS players_tro ON players (tro DESC)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS tour (id TEXT, uid INTEGER, name TEXT, best INTEGER, av INTEGER, fr INTEGER, ts INTEGER, PRIMARY KEY (id, uid))'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS cfg (k TEXT PRIMARY KEY, v TEXT)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS boss (id TEXT PRIMARY KEY, hp INTEGER, max INTEGER)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS season_res (szn TEXT, uid INTEGER, name TEXT, tro INTEGER, sg INTEGER, sw INTEGER, wal TEXT, born INTEGER, PRIMARY KEY (szn, uid))'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS payouts (id INTEGER PRIMARY KEY AUTOINCREMENT, szn TEXT, kind TEXT, ref TEXT, uid INTEGER, name TEXT, wal TEXT, ton REAL, tx TEXT, ts INTEGER)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS refs (invitee INTEGER PRIMARY KEY, referrer INTEGER, ok INTEGER DEFAULT 0, ts INTEGER)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS bossdmg (id TEXT, uid INTEGER, name TEXT, dmg INTEGER, av INTEGER, fr INTEGER, ts INTEGER, PRIMARY KEY (id, uid))'),
  ]);
  // columnas nuevas (avatar y marco) en tablas ya creadas: si ya existen, da error y se ignora
  for (const c of ['av', 'fr', 'sg', 'sw', 'born']) { try { await env.DB.prepare(`ALTER TABLE players ADD COLUMN ${c} INTEGER DEFAULT 0`).run(); } catch (e) {} }
  try { await env.DB.prepare('ALTER TABLE players ADD COLUMN wal TEXT DEFAULT \'\'').run(); } catch (e) {}
  for (const c of ['enf INTEGER DEFAULT 0', 'enfs INTEGER DEFAULT 0', 'noti INTEGER DEFAULT 1', 'tz INTEGER', "lang TEXT DEFAULT 'es'"]) { try { await env.DB.prepare(`ALTER TABLE players ADD COLUMN ${c}`).run(); } catch (e) {} }
  // act: un registro por jugador y día jugado (para activos diarios y retención); stg: hasta qué paso ha llegado
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS act (dn INTEGER, uid INTEGER, PRIMARY KEY (dn, uid))').run();
  await env.DB.prepare("INSERT OR IGNORE INTO cfg (k, v) VALUES ('act0', ?)").bind(String(Math.floor(Date.now() / 864e5))).run();
  try { await env.DB.prepare('ALTER TABLE players ADD COLUMN stg INTEGER DEFAULT 0').run(); } catch (e) {}
  try { await env.DB.prepare("ALTER TABLE players ADD COLUMN hist TEXT DEFAULT ''").run(); } catch (e) {} // últimas partidas de ranking, para el perfil público
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS outbox (id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER, text TEXT, ts INTEGER)').run();
  ready = true;
}

// ---------- comprobar que la petición viene de verdad de Telegram ----------
const enc = new TextEncoder();
async function hmac(key, msg) {
  const k = await crypto.subtle.importKey('raw', typeof key === 'string' ? enc.encode(key) : key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
}
const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
async function userFrom(initData, env) {
  if (!initData) return null;
  const p = new URLSearchParams(initData), hash = p.get('hash');
  if (!hash) return null;
  p.delete('hash');
  const dcs = [...p.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join('\n');
  const secret = await hmac('WebAppData', env.BOT_TOKEN);
  if (hex(await hmac(secret, dcs)) !== hash) return null;
  const age = Date.now() / 1000 - Number(p.get('auth_date') || 0);
  if (age > 7 * 86400) return null;
  try { const u = JSON.parse(p.get('user')); u.start_param = p.get('start_param') || ''; return u; } catch (e) { return null; }
}

// vídeo de bienvenida: Telegram lo descarga una vez y luego reutilizamos su file_id
let VID_ID = null;
async function tg(env, method, body) {
  const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  return r.json();
}
async function webhookSecret(env) { return hex(await hmac('criaturix-webhook', env.BOT_TOKEN)).slice(0, 48); }

// ---------- mensajes que llegan al bot ----------
async function onUpdate(u, env) {
  if (u.pre_checkout_query) {
    const q = u.pre_checkout_query;
    let ok = false;
    try { const p = JSON.parse(q.invoice_payload); ok = !!PACKS[p.p] && PACKS[p.p].s === q.total_amount && p.u === q.from.id; } catch (e) {}
    await tg(env, 'answerPreCheckoutQuery', ok ? { pre_checkout_query_id: q.id, ok: true } : { pre_checkout_query_id: q.id, ok: false, error_message: 'Este pago ya no es válido. Vuelve a intentarlo desde la Tienda.' });
    return;
  }
  const m = u.message;
  if (!m) return;
  if (m.successful_payment) {
    const sp = m.successful_payment;
    let p = {};
    try { p = JSON.parse(sp.invoice_payload); } catch (e) {}
    const pk = PACKS[p.p];
    if (pk) {
      await env.DB.prepare('INSERT OR IGNORE INTO purchases (charge, uid, pack, gems, stars, ts) VALUES (?,?,?,?,?,?)')
        .bind(sp.telegram_payment_charge_id, m.from.id, p.p, pk.g, sp.total_amount, Date.now()).run();
      await tg(env, 'sendMessage', { chat_id: m.chat.id, text: isEs(m.from.language_code) ? `¡Gracias por tu compra! «${pk.t}» ya está en el juego. 💎` : 'Thanks for your purchase! It is already in the game. 💎' });
    }
    return;
  }
  const t = (m.text || '').split('@')[0];
  const es = isEs(m.from && m.from.language_code), GU = es ? GUIDE_URL : GUIDE_EN, W = es ? WELCOME : WELCOME_EN;
  const play = { inline_keyboard: [[{ text: es ? '🎮 Jugar a Criaturix' : '🎮 Play Criaturix', web_app: { url: GAME_URL } }], [{ text: es ? '📖 Guía del juego' : '📖 Game guide', url: GU }, { text: es ? '📢 Canal oficial' : '📢 Official channel', url: 'https://t.me/criaturix_oficial' }]] };
  const hello = async extra => { const cap = W + (extra || ''); let r = await tg(env, 'sendVideo', { chat_id: m.chat.id, video: VID_ID || GAME_URL + 'promo/trailer.mp4', thumbnail: GAME_URL + 'promo/trailer.jpg', width: 720, height: 1280, supports_streaming: true, caption: cap, parse_mode: 'HTML', reply_markup: play });
    if (r.ok && r.result && r.result.video) VID_ID = r.result.video.file_id;
    if (!r.ok) r = await tg(env, 'sendPhoto', { chat_id: m.chat.id, photo: GAME_URL + 'bg/banner.jpg', caption: cap, parse_mode: 'HTML', reply_markup: play }); if (!r.ok) await tg(env, 'sendMessage', { chat_id: m.chat.id, text: W + (extra || ''), parse_mode: 'HTML', reply_markup: play }); };
  if (t.split(' ')[0] === '/start' && /^ref_/.test(t.split(' ')[1] || '')) { await addRef(env, m.from.id, t.split(' ')[1].slice(4), Date.now());
    await hello(es ? '\n\n🤝 <b>¡Un amigo te ha invitado!</b> Juega 3 días y los dos ganaréis 100 gemas.' : '\n\n🤝 <b>A friend invited you!</b> Play 3 days and you will both get 100 gems.'); return; }
  if (t.split(' ')[0] === '/start') {
    await addSrc(env, m.from.id, t.split(' ')[1], Date.now());
    await hello();
  } else if (m.from.id === OWNER && /^\/(aviso|arreglado)(\s|$)/.test(t)) {
    // /aviso <texto>: los jugadores ven un aviso de problema en el juego · /arreglado <texto>: aviso verde 48 h · /aviso off: quitarlo
    const ok = t.startsWith('/arreglado'), txt = t.replace(/^\/\S+\s*/, '').trim().slice(0, 160);
    if (!ok && (txt === 'off' || txt === '')) { await env.DB.prepare("DELETE FROM cfg WHERE k='aviso'").run(); await tg(env, 'sendMessage', { chat_id: OWNER, text: '✅ Aviso quitado del juego.' }); }
    else { await env.DB.prepare('INSERT OR REPLACE INTO cfg (k, v) VALUES (?, ?)').bind('aviso', JSON.stringify({ t: txt || 'Ya está solucionado. ¡Gracias por la paciencia!', kind: ok ? 'ok' : 'warn', ts: Date.now() })).run();
      await tg(env, 'sendMessage', { chat_id: OWNER, text: ok ? '✅ Aviso verde puesto en el juego (48 horas).' : '⚠️ Aviso de problema puesto en el juego. Cuando esté arreglado escribe /arreglado y lo que se arregló.' }); }
  } else if (m.from.id === OWNER && m.chat.type === 'private' && (/^\/canal(\s|$)/.test(t) || /^\/canal(\s|$)/.test(m.caption || ''))) {
    // /canal <texto>: publica en el canal oficial (también con una foto: mándala con el texto /canal ... como pie)
    const txt = (m.text || m.caption || '').replace(/^\/canal\s*/, '').trim();
    if (!txt && !m.photo) { await tg(env, 'sendMessage', { chat_id: OWNER, text: 'Escribe /canal y el texto a publicar. Para publicar con foto, manda la foto con «/canal texto» como pie.' }); return; }
    const r = m.photo ? await tg(env, 'sendPhoto', { chat_id: CHAN, photo: m.photo[m.photo.length - 1].file_id, caption: txt.slice(0, 1024), reply_markup: CHAN_KB })
      : await tg(env, 'sendMessage', { chat_id: CHAN, text: txt.slice(0, 4000), reply_markup: CHAN_KB });
    await tg(env, 'sendMessage', { chat_id: OWNER, text: r && r.ok ? '✅ Publicado en el canal.' : '❌ No se pudo publicar en el canal.' });
  } else if (m.from.id === OWNER && m.chat.type === 'private' && t === '/novedades') {
    // /novedades: publica ya en el canal todo lo pendiente de novedades.json y dice cómo ha ido
    const r = await chanNews(env, Date.now(), true), e = await env.DB.prepare("SELECT v FROM cfg WHERE k='c_err'").first();
    const txt = !r ? 'Nada que hacer.' : r.err ? '❌ ' + r.err : `📢 Novedades en el canal\n✅ Publicadas ahora: ${r.sent.length ? r.sent.join(' · ') : 'ninguna'}\n📌 Ya estaban publicadas: ${r.done}` + (r.fail.length ? `\n❌ No se pudieron publicar: ${r.fail.join(' · ')}\nMotivo: ${e ? e.v : 'desconocido'}\n(Comprueba que el bot sigue siendo administrador del canal con permiso para publicar.)` : '');
    await tg(env, 'sendMessage', { chat_id: OWNER, text: txt });
  } else if (t === '/guia' || t === '/guide') {
    await tg(env, 'sendMessage', { chat_id: m.chat.id, text: es ? '📖 Guía oficial de Criaturix: reglas, premios, transparencia y hoja de ruta.' : '📖 Official Criaturix guide: rules, prizes, transparency and roadmap.', reply_markup: { inline_keyboard: [[{ text: es ? '📖 Abrir la guía' : '📖 Open the guide', url: GU }], [{ text: es ? '🎮 Jugar' : '🎮 Play', web_app: { url: GAME_URL } }]] } });
  } else if (t === '/paysupport') {
    await tg(env, 'sendMessage', { chat_id: m.chat.id, text: es ? 'Si tienes algún problema con un pago, escribe aquí qué pasó y la fecha, y te ayudaremos lo antes posible.' : 'If you have a problem with a payment, write here what happened and the date, and we will help you as soon as possible.' });
  } else if (t === '/terms') {
    await tg(env, 'sendMessage', { chat_id: m.chat.id, text: es ? 'Las gemas son contenido digital del juego, sin valor en dinero y no reembolsables salvo error. Comprar es opcional: todo el juego se puede jugar gratis.' : 'Gems are digital in-game content, with no money value and non-refundable except in case of error. Buying is optional: the whole game can be played for free.' });
  } else if (t === '/privacidad' || t === '/privacy') {
    await tg(env, 'sendMessage', { chat_id: m.chat.id, text: es ? '🔒 Política de privacidad de Criaturix:' : '🔒 Criaturix privacy policy:', reply_markup: { inline_keyboard: [[{ text: es ? '🔒 Abrir' : '🔒 Open', url: GAME_URL + 'privacidad.html' + (es ? '' : '#en') }]] } });
  } else if (m.chat.type === 'private' && m.from.id === OWNER && m.reply_to_message && /· ID (\d+)/.test(m.reply_to_message.text || '')) {
    // el dueño responde (deslizar → Responder) a la línea "↑ De … · ID 123": el bot se lo manda a ese jugador
    const to = +(m.reply_to_message.text.match(/· ID (\d+)/)[1]);
    const r = m.text ? await tg(env, 'sendMessage', { chat_id: to, text: '💬 Soporte de Criaturix:\n\n' + m.text }) : await tg(env, 'copyMessage', { chat_id: to, from_chat_id: m.chat.id, message_id: m.message_id });
    await tg(env, 'sendMessage', { chat_id: OWNER, text: r && r.ok ? '✅ Respuesta enviada.' : '❌ No se pudo enviar (puede que el jugador haya bloqueado el bot).' });
  } else if (m.chat.type === 'private' && m.from.id !== OWNER && (m.text || m.photo || m.document) && !(m.text || '').startsWith('/')) {
    // mensajes de los jugadores (soporte, borrar datos, pagos): se reenvían al dueño,
    // salvo los muy cortos o sin sentido (p. ej. "bdbd") y como mucho 5 por jugador cada hora, para no llenarte de spam
    const txt = (m.text || '').trim(), junk = m.text && (txt.length < 6 || txt.split(/\s+/).length < 2 && !/[?¿]/.test(txt));
    const k = 'sup:' + m.from.id, h = Math.floor(Date.now() / 3600e3);
    const row = await env.DB.prepare('SELECT v FROM cfg WHERE k=?').bind(k).first();
    let c = { h, n: 0 }; try { if (row) { const o = JSON.parse(row.v); if (o.h === h) c = o; } } catch (e) {}
    if (junk) {
      await tg(env, 'sendMessage', { chat_id: m.chat.id, text: es ? '¡Hola! 👋 Para jugar pulsa el botón de abajo o escribe /start.\nSi necesitas ayuda, escribe tu duda en un mensaje (por ejemplo: "No me llegaron las gemas de mi compra") y te responderemos.' : 'Hi! 👋 To play, tap the button below or type /start.\nIf you need help, write your question in one message (for example: "I did not get the gems from my purchase") and we will reply.' });
    } else if (c.n >= 5) {
      await tg(env, 'sendMessage', { chat_id: m.chat.id, text: es ? 'Ya hemos recibido tus mensajes. Te responderemos lo antes posible 🙏' : 'We already got your messages. We will reply as soon as possible 🙏' });
    } else {
      c.n++; await env.DB.prepare('INSERT OR REPLACE INTO cfg (k, v) VALUES (?, ?)').bind(k, JSON.stringify(c)).run();
      await tg(env, 'forwardMessage', { chat_id: OWNER, from_chat_id: m.chat.id, message_id: m.message_id });
      await tg(env, 'sendMessage', { chat_id: OWNER, text: `↑ De ${m.from.first_name || ''} ${m.from.username ? '@' + m.from.username : ''} · ID ${m.from.id}\n(Para responderle, responde a ESTE mensaje)` });
      await tg(env, 'sendMessage', { chat_id: m.chat.id, text: es ? '📩 ¡Mensaje recibido! Te responderemos lo antes posible.' : '📩 Message received! We will reply as soon as possible.' });
    }
  }
}

// ---------- partida oficial ----------
const rnd = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
const plain = r => { try { return JSON.parse(JSON.stringify(r ?? null)); } catch (e) { return null; } };
// de dónde llega cada jugador nuevo (enlaces con ?start=algo, p. ej. ?start=adsgram para el anuncio de AdsGram)
async function addSrc(env, uid, p, now) {
  p = String(p || '').toLowerCase(); if (!/^[a-z0-9_]{2,24}$/.test(p) || /^ref_/.test(p)) return;
  try { await env.DB.prepare('CREATE TABLE IF NOT EXISTS srcs (uid INTEGER PRIMARY KEY, src TEXT, ts INTEGER)').run();
    const known = await env.DB.prepare('SELECT 1 FROM saves WHERE uid=?').bind(uid).first(); if (known) return;
    await env.DB.prepare('INSERT OR IGNORE INTO srcs (uid, src, ts) VALUES (?,?,?)').bind(uid, p, now).run(); } catch (e) {}
}
async function loadState(env, user, owner, now) {
  const row = await env.DB.prepare('SELECT s.data AS data, COALESCE(v.v,0) AS v FROM saves s LEFT JOIN ver v ON v.uid=s.uid WHERE s.uid=?').bind(user.id).first();
  let S = null; if (row && row.data) { try { S = JSON.parse(row.data); } catch (e) {} }
  const isNew = !S || S.v !== 1; if (isNew) S = CORE.fresh(now);
  if (isNew && /^ref_/.test(user.start_param || '')) await addRef(env, user.id, user.start_param.slice(4), now);
  else if (isNew && user.start_param) await addSrc(env, user.id, user.start_param, now);
  if (!S.name) S.name = String(user.first_name || 'Jugador').slice(0, 24);
  if (!S.salt) S.salt = Math.floor(rnd() * 1e9).toString(36);
  if (!S.born) S.born = now;
  if (!owner) { S.adm = false; S.freeEn = false; }
  CORE.expInit(S); CORE.energy(S, now);
  return { S, v: isNew && !row ? -1 : (row ? row.v : 0) };
}
// guarda solo si nadie la ha cambiado mientras tanto (por ejemplo, desde otro dispositivo)
async function saveState(env, user, S, v, now) {
  const d = JSON.stringify(S), tro = Math.max(0, S.tro | 0), name = String(S.name || 'Jugador').slice(0, 24);
  if (v < 0) {
    const r = await env.DB.batch([
      env.DB.prepare('INSERT OR IGNORE INTO saves (uid, data, ts) VALUES (?,?,?)').bind(user.id, d, now),
      env.DB.prepare('INSERT OR IGNORE INTO ver (uid, v) VALUES (?,1)').bind(user.id),
    ]);
    if (!r[0].meta.changes) return false;
    await newPlayerAlert(env, user);
  } else {
    const r = await env.DB.prepare('INSERT INTO ver (uid, v) VALUES (?, ?) ON CONFLICT(uid) DO UPDATE SET v=v+1 WHERE v=?').bind(user.id, v + 1, v).run();
    if (!r.meta.changes) return false;
    await env.DB.prepare('UPDATE saves SET data=?, ts=? WHERE uid=?').bind(d, now, user.id).run();
  }
  const P = S.prof || {};
  if (S.tour && S.tour.best != null) await env.DB.prepare('INSERT INTO tour (id, uid, name, best, av, fr, ts) VALUES (?,?,?,?,?,?,?) ON CONFLICT(id, uid) DO UPDATE SET best=MAX(best, excluded.best), name=excluded.name, av=excluded.av, fr=excluded.fr, ts=excluded.ts').bind(S.tour.id, user.id, name, S.tour.best, P.av | 0, P.fr | 0, now).run();
  // enf: cuándo se llena la energía (0 = ya está llena) para el aviso del bot
  const enf = S.en >= CORE.EN_MAX ? 0 : (S.enTs || now) + (CORE.EN_MAX - S.en) * CORE.EN_MS;
  // paso del embudo: 1 eligió criatura, 2 primer combate, 3 tutorial hecho, 4 cinco combates, 5 primera evolución
  const st = S.st || {}, fight = st.fight || S.games || 0;
  const stg = (st.evo || 0) >= 1 ? 5 : fight >= 5 ? 4 : S.tut === 99 ? 3 : fight >= 1 ? 2 : (S.cr || []).length ? 1 : 0;
  await env.DB.batch([
    env.DB.prepare('INSERT INTO players (uid, name, tro, ts, av, fr, sg, sw, wal, born, enf, noti, tz, lang, stg, hist) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(uid) DO UPDATE SET hist=excluded.hist, name=excluded.name, tro=excluded.tro, ts=excluded.ts, av=excluded.av, fr=excluded.fr, sg=excluded.sg, sw=excluded.sw, wal=excluded.wal, born=excluded.born, enf=excluded.enf, noti=excluded.noti, tz=excluded.tz, lang=excluded.lang, stg=MAX(stg, excluded.stg)')
      .bind(user.id, name, tro, now, P.av | 0, P.fr | 0, S.sg | 0, S.sw | 0, S.wal || '', S.born || now, enf, S.noti === 0 ? 0 : 1, S.tz == null ? null : S.tz | 0, S.lang === 'en' || S.lang === 'es' ? S.lang : (isEs(user.language_code) ? 'es' : 'en'), stg, JSON.stringify(S.hist || [])),
    env.DB.prepare('INSERT OR IGNORE INTO act (dn, uid) VALUES (?, ?)').bind(Math.floor(now / 864e5), user.id)]);
  return true;
}
// Emparejamiento: un jugador real de tu misma liga, con copas parecidas y un equipo de poder parecido.
// Si no hay ninguno, el juego usa un bot igualado a tu equipo.
async function pickOpp(env, uid, S, now, skip) {
  // Rival: a veces un jugador real de tu liga y, el resto, un jugador bot. Nunca uno de tus últimos rivales.
  const L = CORE.LEAGUE, li = CORE.league(S), lo = L[li].m, hi = (L[li + 1] ? L[li + 1].m : 1e9) - 1;
  const myPow = CORE.teamPow(S, CORE.fightTeam(S)); if (!myPow) return null;
  const recent = new Set([...(S.rop || []), skip || ''].filter(Boolean));
  if (Math.random() < 0.35) for (const w of [80, 200]) {
    const r = await env.DB.prepare('SELECT uid FROM players WHERE uid<>? AND uid>0 AND tro BETWEEN ? AND ? AND ts>? ORDER BY RANDOM() LIMIT 6')
      .bind(uid, Math.max(lo, S.tro - w), Math.min(hi, S.tro + w), now - 14 * 864e5).all();
    for (const p of r.results || []) {
      const row = await env.DB.prepare('SELECT data FROM saves WHERE uid=?').bind(p.uid).first(); if (!row) continue;
      let O; try { O = JSON.parse(row.data); } catch (e) { continue; }
      if (!O || !O.cr || !O.cr.length || recent.has(O.name)) continue;
      const sn = CORE.teamSnap(O), pow = CORE.teamPow({ items: sn.items }, sn.team);
      if (pow >= myPow * .8 && pow <= myPow * 1.25) return { name: O.name, tro: O.tro | 0, ...sn };
    }
  }
  for (const w of [150, 400, 1500]) {
    const r = await env.DB.prepare('SELECT name, tro FROM players WHERE uid<0 AND tro BETWEEN ? AND ? ORDER BY RANDOM() LIMIT 8').bind(S.tro - w, S.tro + w).all();
    const b = (r.results || []).find(x => !recent.has(x.name)); if (b) return { bot: 1, name: b.name, tro: b.tro };
  }
  return null;
}
// invitaciones: guarda quién invitó a un jugador nuevo
// aviso al administrador cada vez que entra un jugador nuevo
async function newPlayerAlert(env, user) {
  try {
    if (user.id === OWNER) return;
    const c = await env.DB.prepare('SELECT COUNT(*) AS n FROM saves').first(), n = c ? c.n : 0;
    const rf = await env.DB.prepare('SELECT p.name AS name FROM refs r LEFT JOIN players p ON p.uid=r.referrer WHERE r.invitee=?').bind(user.id).first();
    const nm = [user.first_name, user.last_name].filter(Boolean).join(' ') || 'Sin nombre';
    const txt = `🆕 Nuevo jugador en Criaturix\n👤 ${nm}${user.username ? ' (@' + user.username + ')' : ''}\n🆔 ${user.id}${user.language_code ? ' · 🌐 ' + user.language_code : ''}` +
      (rf ? `\n🤝 Invitado por ${rf.name || 'otro jugador'}` : '') + `\n👥 Ya sois ${n} jugadores`;
    await tg(env, 'sendMessage', { chat_id: OWNER, text: txt, disable_notification: false });
  } catch (e) { console.log('aviso nuevo jugador', e.message); }
}
async function addRef(env, invitee, code, now) {
  const by = CORE.refUid(code); if (!by || by === invitee) return;
  const has = await env.DB.prepare('SELECT uid FROM saves WHERE uid=?').bind(invitee).first(); if (has) return; // solo jugadores nuevos
  await env.DB.prepare('INSERT OR IGNORE INTO refs (invitee, referrer, ok, ts) VALUES (?,?,0,?)').bind(invitee, by, now).run();
}
async function refRewards(env, uid, S, notes) {
  if (S.refBy == null) { const r = await env.DB.prepare('SELECT referrer FROM refs WHERE invitee=?').bind(uid).first(); S.refBy = r ? r.referrer : 0; }
  if (S.refBy && !S.refOk && (S.dn || 0) >= CORE.REF_DAYS) { S.refOk = 1; S.gems += CORE.REF_GEMS; notes.push(`🤝 +${CORE.REF_GEMS} gemas por jugar ${CORE.REF_DAYS} días tras aceptar la invitación de un amigo`);
    await env.DB.prepare('UPDATE refs SET ok=1 WHERE invitee=?').bind(uid).run(); }
  const c = await env.DB.prepare('SELECT COUNT(*) AS n FROM refs WHERE referrer=? AND ok=1').bind(uid).first(), n = c ? c.n : 0, prev = S.refN || 0;
  if (n > prev) { const add = (n - prev) * CORE.REF_GEMS; S.gems += add; notes.push(`🤝 +${add} gemas: ${n - prev === 1 ? 'un amigo tuyo ya juega' : (n - prev) + ' amigos tuyos ya juegan'}`);
    if (prev < CORE.REF_BIG && n >= CORE.REF_BIG) { const o = S.own = S.own || { av: [], fr: [] }; o.ar = o.ar || []; if (!o.ar.includes(3)) o.ar.push(3); S.ess = (S.ess || 0) + 50; notes.push('🎉 ¡5 amigos! Arena «Templo celeste» y 50 esencias míticas'); }
    S.refN = n; }
  S.refAll = (await env.DB.prepare('SELECT COUNT(*) AS n FROM refs WHERE referrer=?').bind(uid).first() || {}).n || 0;
}
// jefe mundial: crea su vida del día (según jugadores activos) y resta el daño de cada ataque
async function bossRow(env, id, now) {
  let b = await env.DB.prepare('SELECT hp, max FROM boss WHERE id=?').bind(id).first(); if (b) return b;
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM players WHERE ts>? AND uid>0').bind(now - 7 * 864e5).first();
  const max = Math.max(15000, ((n && n.n) || 0) * 2000) + await botBossPlan(env, id, now);
  await env.DB.prepare('INSERT OR IGNORE INTO boss (id, hp, max) VALUES (?,?,?)').bind(id, max, max).run();
  return await env.DB.prepare('SELECT hp, max FROM boss WHERE id=?').bind(id).first();
}
async function bossHits(env, user, S, res, now) {
  const P = S.prof || {};
  for (const r of res) { const b = r.ok && r.r && r.r.boss; if (!b || !(b.dmg > 0)) continue;
    await bossRow(env, b.id, now);
    await env.DB.prepare('UPDATE boss SET hp=MAX(0, hp-?) WHERE id=?').bind(b.dmg, b.id).run();
    await env.DB.prepare('INSERT INTO bossdmg (id, uid, name, dmg, av, fr, ts) VALUES (?,?,?,?,?,?,?) ON CONFLICT(id, uid) DO UPDATE SET dmg=dmg+excluded.dmg, name=excluded.name, av=excluded.av, fr=excluded.fr, ts=excluded.ts')
      .bind(b.id, user.id, String(S.name || 'Jugador').slice(0, 24), b.dmg, P.av | 0, P.fr | 0, now).run(); }
}
// fin de temporada (cada mes) y premios del torneo cuando ya ha terminado
async function seasonAndTour(env, uid, S, now, notes) {
  if (CORE.seasonRoll(S, now) && S.sznRew) { notes.push(`🏁 Fin de temporada: ${S.sznRew.t}`); const R = S.sznRew;
    await env.DB.prepare('INSERT OR REPLACE INTO season_res (szn, uid, name, tro, sg, sw, wal, born) VALUES (?,?,?,?,?,?,?,?)').bind(R.id, uid, String(S.name || 'Jugador').slice(0, 24), R.from | 0, R.sg | 0, R.sw | 0, S.wal || '', S.born || now).run(); }
  const cur = CORE.tourId(now, S);
  for (const T of [S.tourOld, S.tour]) {
    if (!T || T.paid || T.best == null || T.id === cur) continue;
    const r = await env.DB.prepare('SELECT COUNT(*) AS n FROM tour WHERE id=? AND best>? AND uid>0').bind(T.id, T.best).first();
    T.paid = 1; notes.push('🏆 ' + CORE.tourPrize(S, (r ? r.n : 0) + 1, T.best));
  }
  if (S.tourOld && S.tourOld.paid) delete S.tourOld;
  const curB = CORE.bossId(now, S);
  for (const T of [S.bossOld, S.boss]) {
    if (!T || T.paid || !(T.dmg > 0) || T.id === curB) continue;
    const b = await env.DB.prepare('SELECT hp FROM boss WHERE id=?').bind(T.id).first();
    const r = await env.DB.prepare('SELECT COUNT(*) AS n FROM bossdmg WHERE id=? AND dmg>? AND uid>0').bind(T.id, T.dmg).first();
    T.paid = 1; notes.push('🐉 ' + CORE.bossPrize(S, (r ? r.n : 0) + 1, !!b && b.hp <= 0, T.dmg, rnd));
  }
  if (S.bossOld && S.bossOld.paid) delete S.bossOld;
}
// gemas compradas con Stars: se apuntan dentro de la partida para no darlas nunca dos veces
async function applyPurchases(env, uid, S) {
  // claimed=1: compras entregadas con la versión anterior del juego
  const r = await env.DB.prepare('SELECT charge, pack FROM purchases WHERE uid=? AND claimed=0 ORDER BY ts').bind(uid).all();
  S.paid = S.paid || []; const notes = [];
  for (const p of r.results || []) if (!S.paid.includes(p.charge)) { S.paid.push(p.charge); const n = CORE.grantPack(S, p.pack, rnd); if (n) notes.push('💎 ' + n); }
  return notes;
}

// ---------- rutas ----------
// tarea programada (día 1 de cada mes): guarda las copas finales de todos antes de que empiece la nueva temporada
async function monthSnapshot(env) {
  await init(env); const now = Date.now(), szn = CORE.bpId(now - 864e5);
  await env.DB.prepare('INSERT OR IGNORE INTO season_res (szn, uid, name, tro, sg, sw, wal, born) SELECT ?, uid, name, tro, sg, sw, wal, born FROM players WHERE uid>0 ORDER BY tro DESC LIMIT 200').bind(szn).run();
}
// ---------- avisos del bot (cada 5 minutos) ----------
// Solo a jugadores con los avisos activados, y solo entre las 9:00 y las 22:59 de su hora local.
const PLAY_KB = { inline_keyboard: [[{ text: '🎮 Jugar', web_app: { url: GAME_URL } }]] }, PLAY_KB_EN = { inline_keyboard: [[{ text: '🎮 Play', web_app: { url: GAME_URL } }]] };
const NOTE_OFF = '\n\n<i>Puedes desactivar estos avisos en tu Perfil.</i>', NOTE_OFF_EN = '\n\n<i>You can turn off these notifications in your Profile.</i>';
const LOCAL_OK = `(CAST((? + COALESCE(p.tz, 0) * 60000) / 3600000 AS INTEGER) % 24) BETWEEN 9 AND 22`;
async function notify(env) {
  await init(env); const now = Date.now(), d = new Date(now), active = now - 14 * 864e5;
  // anuncios generales: se preparan una sola vez y salen poco a poco según la hora de cada jugador
  const once = async (k, text, en) => {
    const r = await env.DB.prepare('INSERT OR IGNORE INTO cfg (k, v) VALUES (?, ?)').bind('n_' + k, String(now)).run();
    if (r.meta.changes) await env.DB.batch([
      env.DB.prepare("INSERT INTO outbox (uid, text, ts) SELECT uid, ?, ? FROM players WHERE uid>0 AND noti=1 AND ts>? AND COALESCE(lang,'es')<>'en'").bind(text, now, active),
      env.DB.prepare("INSERT INTO outbox (uid, text, ts) SELECT uid, ?, ? FROM players WHERE uid>0 AND noti=1 AND ts>? AND lang='en'").bind('EN:' + en, now, active)]);
  };
  const w = d.getUTCDay(), today = CORE.day(now), last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  if (w === 5 && CORE.bossId(now)) await once('boss' + today, `🌋 <b>¡El ${CORE.BOSS_NAME} ha despertado!</b>\nHoy es el jefe mundial: todos atacamos al mismo jefe. Tienes ${CORE.BOSS_ATT} ataques y los que más daño hagan se llevan premio.`, `🌋 <b>The Magma Golem has woken up!</b>\nToday is the world boss: we all attack the same boss. You have ${CORE.BOSS_ATT} attacks and those who deal the most damage win prizes.`);
  if (w === 6) await once('tour' + today, `🏆 <b>¡Empieza el torneo del fin de semana!</b>\nSábado y domingo: ${CORE.T_FIGHTS} combates para hacer tu mejor marca. Los mejores ganan premio.`, `🏆 <b>The weekend tournament starts!</b>\nSaturday and Sunday: ${CORE.T_FIGHTS} battles to set your best score. The best win prizes.`);
  if (today === CORE.day(CORE.EV.from)) await once('ev-start', '🎄 <b>¡Empieza la Navidad mágica en Criaturix!</b>\nHasta el 6 de enero: abre un regalo cada día, gana copos de nieve combatiendo y cámbialos por el avatar, el marco y la arena de Navidad.', '🎄 <b>Magical Christmas starts in Criaturix!</b>\nUntil January 6: open a gift every day, earn snowflakes by battling and trade them for the Christmas avatar, frame and arena.');
  if (today.endsWith('-12-25') && now < CORE.EV.to) await once('ev-25' + today, '🎁 <b>¡Feliz Navidad!</b>\nHoy el regalo diario es especial: 40 copos, 100 gemas y 10 esencias. ¡Entra a abrirlo!', "🎁 <b>Merry Christmas!</b>\nToday's daily gift is special: 40 snowflakes, 100 gems and 10 essences. Come and open it!");
  if (today === CORE.day(CORE.EV.to - 864e5)) await once('ev-end', '⏳ <b>Hoy es el último día de la Navidad mágica</b>\nAbre tu último regalo. Tienes hasta el 9 de enero para gastar tus copos de nieve en la tienda del evento.', '⏳ <b>Today is the last day of Magical Christmas</b>\nOpen your last gift. You have until January 9 to spend your snowflakes in the event shop.');
  if (d.getUTCDate() === last) await once('szn' + today, '⏳ <b>La temporada termina hoy.</b>\nÚltima oportunidad para subir de liga y completar el pase de batalla antes del reinicio.', '⏳ <b>The season ends today.</b>\nLast chance to move up a league and complete the battle pass before the reset.');
  // avisos de la Temporada 1: uno por semana hasta que empieza, y el día del inicio
  const S1T = '\n\n<b>Premios en dinero (pagados en TON) para el top 3:</b>\nLiga Leyenda: 20 $ · 12 $ · 8 $\nLiga Diamante: 5 $ · 3 $ · 2 $\n\nAdemás de los premios normales de liga. Mira el podio en el Ranking.';
  const S1E = '\n\n<b>Cash prizes (paid in TON) for the top 3:</b>\nLegend league: $20 · $12 · $8\nDiamond league: $5 · $3 · $2\n\nOn top of the normal league rewards. Check the podium in the Ranking.';
  if (today === '2026-12-18') await once('s1-a', '<b>¡La Temporada 1 de Criaturix empieza el 1 de enero!</b>\nQuedan 2 semanas: sube de liga, evoluciona a tu equipo y prepárate para competir.' + S1T, '<b>Criaturix Season 1 starts on January 1!</b>\n2 weeks to go: climb the leagues, evolve your team and get ready to compete.' + S1E);
  if (today === '2026-12-25') await once('s1-b', '<b>Queda 1 semana para la Temporada 1</b>\nEl 1 de enero empieza la primera temporada oficial con premios en dinero para los mejores.' + S1T, '<b>1 week until Season 1</b>\nOn January 1 the first official season starts, with cash prizes for the best.' + S1E);
  if (today === '2027-01-01') await once('s1-c', '<b>¡Empieza la Temporada 1!</b>\nDesde hoy hasta el 31 de enero, los 3 primeros de Leyenda y de Diamante ganan dinero. ¡A por el podio!' + S1T, '<b>Season 1 starts now!</b>\nFrom today until January 31, the top 3 in Legend and Diamond win money. Go for the podium!' + S1E);
  await chanNews(env, now).catch(e => console.log('news', e)); // las novedades del día salen juntas, una vez al día
  if (d.getUTCHours() >= 13) {
    const B = GAME_URL + 'bg/banner.jpg';
    if (w === 5) await chanPost(env, 'boss' + today, `🌋 <b>¡Hoy es viernes de jefe mundial!</b>\nEl ${CORE.BOSS_NAME} ha despertado. Todos atacamos al mismo jefe: tienes ${CORE.BOSS_ATT} ataques y los que más daño hagan se llevan premio.\n\n🇬🇧 World boss Friday: everyone attacks the same boss. The top damage dealers win prizes.`, B);
    if (w === 6) await chanPost(env, 'tour' + today, `🏆 <b>¡Empieza el torneo del fin de semana!</b>\nSábado y domingo: ${CORE.T_FIGHTS} combates para hacer tu mejor marca. Los mejores ganan premio.\n\n🇬🇧 The weekend tournament starts: ${CORE.T_FIGHTS} battles to set your best score.`, B);
    if (w === 0) await chanPost(env, 'tour-end' + today, '⏳ <b>Último día del torneo</b>\nHoy termina el torneo del fin de semana. ¡Aún estás a tiempo de mejorar tu marca!\n\n🇬🇧 Last day of the weekend tournament.', null);
    if (d.getUTCDate() === last - 3) await chanPost(env, 'bp-pre' + today, '📜 <b>En 4 días llega un pase de batalla nuevo</b>\nEl día 1 se reinicia la temporada: pase nuevo con premios nuevos, ligas de nuevo y más gemas, cofres y criaturas por subir de nivel. ¡Termina el pase actual antes de que acabe!\n\n🇬🇧 A new battle pass arrives in 4 days. Finish the current one before it ends!', B);
    if (d.getUTCDate() === last) await chanPost(env, 'szn' + today, '⏳ <b>La temporada termina hoy</b>\nÚltima oportunidad para subir de liga y completar el pase de batalla antes del reinicio.\n\n🇬🇧 The season ends today: last chance to climb and finish the battle pass.', B);
    if (d.getUTCDate() === 1) await chanPost(env, 'bp-new' + today, '🎉 <b>¡Nueva temporada y nuevo pase de batalla!</b>\nYa está aquí: sube niveles combatiendo y completando misiones para ganar gemas, cofres y premios exclusivos.\n\n🇬🇧 New season and new battle pass are here!', B);
    if (today === '2026-12-25') await chanPost(env, 's1-b', '<b>Queda 1 semana para la Temporada 1</b>\nEl 1 de enero empieza la primera temporada oficial con premios en dinero para los mejores.' + S1T, GAME_URL + 'cine/temporada1.jpg');
    if (today === '2026-12-29') await chanPost(env, 's1-reset', '<b>⚠️ Importante: el 1 de enero todos empezamos de cero</b>\nPara que la Temporada 1 sea justa, ese día todas las partidas vuelven a empezar: criaturas en nivel 1 y en Cría, monedas, objetos y trofeos desde cero. Lo que compraste con estrellas de Telegram se conserva (gemas, criaturas míticas y legendarias de pack, marcos, VIP).\n\n<b>Novedades de la temporada:</b>\n• Las criaturas suben de nivel combatiendo (ya no con monedas)\n• Cada 10 niveles se despiertan con esencias\n• Las runas y esferas valen por su rareza; solo la mascota sube de nivel\n• Los guardianes de la historia dan objetos épicos y legendarios\n• Los objetos repetidos se cambian solos por monedas o gemas' + S1T, GAME_URL + 'cine/temporada1.jpg');
    if (today === '2027-01-01') await chanPost(env, 's1-c', '<b>¡Empieza la Temporada 1!</b>\nDesde hoy hasta el 31 de enero, los 3 primeros de Leyenda y de Diamante ganan dinero. ¡A por el podio!' + S1T, GAME_URL + 'cine/temporada1.jpg');
  }
  await env.DB.prepare('DELETE FROM outbox WHERE ts<?').bind(now - 20 * 3600e3).run();
  const sent = [], blocked = [], done = [];
  const send = async (uid, text, lang) => {
    try {
      const en = lang === 'en' || text.startsWith('EN:'); if (text.startsWith('EN:')) text = text.slice(3);
      const r = await tg(env, 'sendMessage', { chat_id: uid, text: text + (en ? NOTE_OFF_EN : NOTE_OFF), parse_mode: 'HTML', reply_markup: en ? PLAY_KB_EN : PLAY_KB });
      if (r.ok) return true; if (r.error_code === 403 || r.error_code === 400) blocked.push(uid);
    } catch (e) {}
    return false;
  };
  // energía llena: jugadores activos en los últimos 3 días
  const en = (await env.DB.prepare(`SELECT p.uid, p.lang FROM players p WHERE p.noti=1 AND p.enf>0 AND p.enf<=? AND p.enf>? AND p.enf>COALESCE(p.enfs,0) AND p.ts>? AND ${LOCAL_OK} LIMIT 15`)
    .bind(now, now - 18 * 3600e3, now - 3 * 864e5, now).all()).results || [];
  for (const r of en) { await send(r.uid, r.lang === 'en' ? '⚡ <b>Your energy is full!</b>\nYour creatures are ready to fight.' : `⚡ <b>¡Tu energía está llena!</b>\nTus criaturas están listas para combatir.`, r.lang); sent.push(r.uid); }
  const ob = (await env.DB.prepare(`SELECT o.id, o.uid, o.text FROM outbox o JOIN players p ON p.uid=o.uid WHERE p.noti=1 AND ${LOCAL_OK} ORDER BY o.id LIMIT 30`).bind(now).all()).results || [];
  for (const r of ob) { await send(r.uid, r.text); done.push(r.id); }
  const q = [], ids = a => a.map(Number).join(',');
  if (sent.length) q.push(env.DB.prepare(`UPDATE players SET enfs=enf WHERE uid IN (${ids(sent)})`));
  if (done.length) q.push(env.DB.prepare(`DELETE FROM outbox WHERE id IN (${ids(done)})`));
  if (blocked.length) q.push(env.DB.prepare(`UPDATE players SET noti=0 WHERE uid IN (${ids(blocked)})`), env.DB.prepare(`DELETE FROM outbox WHERE uid IN (${ids(blocked)})`));
  if (q.length) await env.DB.batch(q);
  return { en: sent.length, out: done.length, blocked: blocked.length };
}
export default {
  async scheduled(ev, env, ctx) { ctx.waitUntil(ev.cron === '0 0 1 * *' ? monthSnapshot(env) : Promise.all([notify(env), botsTick(env).catch(e => console.log('bots', e)), clanTick(env, Date.now()).catch(e => console.log('clan', e))])); },
  async fetch(req, env) {
    const url = new URL(req.url), path = url.pathname;
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
    if (!env.BOT_TOKEN || !env.DB) return json({ error: 'Falta configurar BOT_TOKEN o la base de datos DB' }, 500);
    await init(env);

    // Telegram avisa aquí de los pagos y mensajes
    if (path === '/tg' && req.method === 'POST') {
      if (req.headers.get('X-Telegram-Bot-Api-Secret-Token') !== await webhookSecret(env)) return new Response('no', { status: 403 });
      try { await onUpdate(await req.json(), env); } catch (e) {}
      return new Response('ok');
    }

    // Se abre una vez en el navegador para conectar el bot con este servidor
    if (path === '/setup') {
      const a = await tg(env, 'setWebhook', { url: `${url.origin}/tg`, secret_token: await webhookSecret(env), allowed_updates: ['message', 'pre_checkout_query'] });
      const b = await tg(env, 'setMyCommands', { language_code: 'es', commands: [
        { command: 'start', description: 'Abrir el juego' },
        { command: 'guia', description: 'Guía del juego, premios y hoja de ruta' },
        { command: 'paysupport', description: 'Ayuda con pagos' },
        { command: 'terms', description: 'Condiciones' },
      ] });
      await tg(env, 'setMyCommands', { commands: [
        { command: 'start', description: 'Open the game' },
        { command: 'guide', description: 'Game guide, prizes and roadmap' },
        { command: 'paysupport', description: 'Payment help' },
        { command: 'terms', description: 'Terms' },
      ] });
      const me = await tg(env, 'getMe', {});
      return json({ conectado: !!(a.ok && b.ok), bot: me.ok ? '@' + me.result.username : null, detalle: a.description });
    }

    if (path === '/' ) return json({ juego: 'Criaturix', estado: 'funcionando' });

    if (path === '/api/top') {
      // ?lg=0..4 → solo los jugadores de esa liga (para el podio por ligas)
      const lg = parseInt(url.searchParams.get('lg'), 10), L = CORE.LEAGUE;
      const r = lg >= 0 && lg < L.length
        ? await env.DB.prepare('SELECT name, tro, av, fr FROM players WHERE tro >= ? AND tro < ? ORDER BY tro DESC LIMIT 50').bind(L[lg].m, lg + 1 < L.length ? L[lg + 1].m : 1e9).all()
        : await env.DB.prepare('SELECT name, tro, av, fr FROM players ORDER BY tro DESC LIMIT 50').all();
      const b = await env.DB.prepare("SELECT v FROM cfg WHERE k='bote'").first();
      return json({ top: r.results, bote: b ? b.v : '' });
    }
    if (path === '/api/hist') { // perfil público de un jugador del ranking (por liga y puesto, sin enseñar su id de Telegram)
      const lg = parseInt(url.searchParams.get('lg'), 10), i = parseInt(url.searchParams.get('i'), 10), L = CORE.LEAGUE;
      if (!(i >= 0 && i < 50)) return json({ error: 'Jugador no encontrado' });
      const r = lg >= 0 && lg < L.length
        ? await env.DB.prepare('SELECT name, tro, av, fr, hist FROM players WHERE tro >= ? AND tro < ? ORDER BY tro DESC LIMIT 1 OFFSET ?').bind(L[lg].m, lg + 1 < L.length ? L[lg + 1].m : 1e9, i).first()
        : await env.DB.prepare('SELECT name, tro, av, fr, hist FROM players ORDER BY tro DESC LIMIT 1 OFFSET ?').bind(i).first();
      if (!r) return json({ error: 'Jugador no encontrado' });
      let h = []; try { h = JSON.parse(r.hist || '[]'); } catch (e) { }
      return json({ name: r.name, tro: r.tro, av: r.av | 0, fr: r.fr | 0, hist: Array.isArray(h) ? h.slice(0, CORE.HIST_N) : [] });
    }
    if (path === '/api/status') {
      // aviso de estado del juego para los jugadores (lo pone el dueño con /aviso o /arreglado en el bot)
      const a = await env.DB.prepare("SELECT v FROM cfg WHERE k='aviso'").first();
      let v = null; try { v = a ? JSON.parse(a.v) : null; } catch (e) {}
      if (v && v.kind === 'ok' && Date.now() - v.ts > 48 * 3600e3) v = null;
      return json({ aviso: v });
    }

    if (req.method !== 'POST') return json({ error: 'ruta desconocida' }, 404);
    let body = {};
    try { body = await req.json(); } catch (e) {}
    const user = await userFrom(body.initData, env);
    if (!user) return json({ error: 'no autorizado' }, 401);
    const uid = user.id;

    // ayuda y soporte desde el juego: le llega al dueño por el bot y puede responder desde ahí
    if (path === '/api/support') {
      const txt = String(body.text || '').trim().slice(0, 1000), cat = String(body.cat || 'Otro').slice(0, 30);
      if (txt.length < 8) return json({ error: 'Cuéntanos un poco más (al menos una frase).' }, 400);
      const k = 'sup:' + uid, h = Math.floor(Date.now() / 3600e3);
      const row = await env.DB.prepare('SELECT v FROM cfg WHERE k=?').bind(k).first();
      let c = { h, n: 0 }; try { if (row) { const o2 = JSON.parse(row.v); if (o2.h === h) c = o2; } } catch (e) {}
      if (c.n >= 5) return json({ error: 'Ya hemos recibido tus mensajes. Te responderemos lo antes posible.' }, 429);
      c.n++; await env.DB.prepare('INSERT OR REPLACE INTO cfg (k, v) VALUES (?, ?)').bind(k, JSON.stringify(c)).run();
      const pl = await env.DB.prepare('SELECT name, tro FROM players WHERE uid=?').bind(uid).first().catch(() => null);
      let r = null; try { r = await tg(env, 'sendMessage', { chat_id: OWNER, text: `🆘 Soporte desde el juego · ${cat}\n\n${txt}\n\n↑ De ${user.first_name || ''} ${user.username ? '@' + user.username : ''}${pl ? ' · ' + pl.name + ' · ' + pl.tro + ' trofeos' : ''} · ID ${uid}\n(Para responderle, responde a ESTE mensaje)` }); } catch (e) {}
      if (!r || !r.ok) return json({ error: 'No se pudo enviar ahora mismo. Inténtalo en unos minutos o escribe directamente al bot.' }, 502);
      return json({ ok: true });
    }

    // la partida oficial: la guarda y la cambia solo el servidor
    if (path === '/api/state' || path === '/api/act') {
      const owner = uid === OWNER, acts = path === '/api/act' && Array.isArray(body.acts) ? body.acts.slice(0, MAX_ACTS) : [];
      for (let attempt = 0; attempt < 4; attempt++) {
        const now = Date.now(), { S, v } = await loadState(env, user, owner, now);
        const notes = await applyPurchases(env, uid, S);
        const g0 = S.gems | 0, e0 = S.ess | 0, c0 = S.coins | 0;
        await seasonAndTour(env, uid, S, now, notes);
        // 1 de enero: empieza la Temporada 1 y todos vuelven a empezar (se guarda una copia de la partida anterior por si hiciera falta)
        if (now >= CORE.S1.from && !S.s1 && v >= 0) {
          await env.DB.prepare('CREATE TABLE IF NOT EXISTS saves_s0 (uid INTEGER PRIMARY KEY, data TEXT, ts INTEGER)').run();
          await env.DB.prepare('INSERT OR IGNORE INTO saves_s0 (uid, data, ts) VALUES (?,?,?)').bind(uid, JSON.stringify(S), now).run();
          const N = CORE.s1Reset(S, now); N.gems += Math.max(0, (S.gems | 0) - g0); N.ess = (N.ess | 0) + Math.max(0, (S.ess | 0) - e0); N.coins += Math.max(0, (S.coins | 0) - c0);
          Object.keys(S).forEach(k => delete S[k]); Object.assign(S, N); CORE.expInit(S); CORE.energy(S, now);
          notes.push('🏁 ¡Empieza la Temporada 1! Todos empezamos de cero en igualdad: elige tu criatura y a por los premios en TON. Lo que compraste con estrellas sigue siendo tuyo.');
          // los 10 mejores de la Beta: VIP, pase premium y regalo (el ranking se fija con las copas de diciembre, una sola vez)
          if (uid !== OWNER) { try {
            const snap = await env.DB.prepare("INSERT OR IGNORE INTO cfg (k, v) VALUES ('betaSnap', ?)").bind(String(now)).run();
            if (snap.meta.changes) await env.DB.prepare("INSERT OR IGNORE INTO season_res (szn, uid, name, tro, sg, sw, wal, born) SELECT '2026-12', uid, name, tro, sg, sw, wal, born FROM players WHERE uid>0 ORDER BY tro DESC LIMIT 200").run();
            const me = await env.DB.prepare("SELECT tro FROM season_res WHERE szn='2026-12' AND uid=?").bind(uid).first();
            if (me && me.tro > 0) { const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM season_res WHERE szn='2026-12' AND uid>0 AND uid<>? AND tro>?").bind(OWNER, me.tro).first();
              const g = CORE.betaGift(S, (r ? r.n : 0) + 1, now, rnd); if (g) notes.push(g); }
          } catch (e) { } }
        }
        await refRewards(env, uid, S, notes);
        await applyInbox(env, uid, S, notes);
        const cctx = await clanPre(env, uid, S, acts, now);
        const again = acts.some(x => x && x.a === 'foe' && Array.isArray(x.args) && x.args[0]), skip = again && S.fight && S.fight.foe && S.fight.foe.real ? S.fight.foe.name : null;
        const opp = acts.some(x => x && (x.a === 'foe' || x.a === 'fightStart')) ? await pickOpp(env, uid, S, now, skip) : null;
        // misión "únete al canal": se comprueba con Telegram (el bot tiene que ser administrador del canal; si no puede comprobarlo, se da por buena)
        let tgMember;
        if (acts.some(x => x && x.a === 'socClaim' && Array.isArray(x.args) && x.args[0] === 'tg')) {
          try { const m = await tg(env, 'getChatMember', { chat_id: '@criaturix_oficial', user_id: uid }); if (m && m.ok) tgMember = ['creator', 'administrator', 'member', 'restricted'].includes(m.result.status); } catch (e) {}
        }
        const res = [];
        const done = Array.isArray(S.aid) ? S.aid : (S.aid = []); // últimas acciones hechas: si llegan repetidas (reintento tras cortarse la conexión) no se repiten
        for (const x of acts) {
          const id = x && typeof x.id === 'string' ? x.id.slice(0, 24) : null, hit = id && done.find(d => d[0] === id);
          if (hit) { res.push(hit[1]); continue; }
          let r;
          try { r = { ok: 1, r: plain(CORE.apply(S, String(x.a), x.args, { now, rnd, owner, opp, tgMember, ...cctx })) }; }
          catch (e) { r = { err: e.game ? e.message : 'Error' }; if (!e.game) console.log(e.stack); }
          res.push(r); if (id) { done.push([id, CORE.RANDOM[x.a] || !r.ok ? r : { ok: 1 }]); if (done.length > 40) done.splice(0, done.length - 40); }
        }
        if (!owner) { S.adm = false; S.freeEn = false; }
        const ok = (res.some(r => r.ok) || notes.length || v < 0) ? await saveState(env, user, S, v, now) : true;
        if (ok) { await bossHits(env, user, S, res, now); try { await clanPost(env, user, S, acts, res, now); } catch (e) { console.log('clan', e.stack); } return json({ S, res, notes, now }); }
      }
      return json({ error: 'ocupado, inténtalo otra vez' }, 503);
    }

    if (path === '/api/clan') return clanApi(env, user, body);

    // aldea: copia de seguridad en la nube (la aldea se juega en el móvil; aquí se guarda para no perderla al cambiar de dispositivo)
    if (path === '/api/aldea') {
      await env.DB.prepare('CREATE TABLE IF NOT EXISTS aldea (uid INTEGER PRIMARY KEY, data TEXT, ts INTEGER, tro INTEGER DEFAULT 0)').run();
      if (body.op === 'put') {
        const d = typeof body.d === 'string' ? body.d : ''; if (!d || d.length > 300000) return json({ error: 'Aldea demasiado grande' }, 400);
        let O = null; try { O = JSON.parse(d); } catch (e) {} if (!O || !Array.isArray(O.b)) return json({ error: 'Aldea no válida' }, 400);
        const ts = Math.min(Date.now(), Math.trunc(+O.ts || 0)) || Date.now();
        const old = await env.DB.prepare('SELECT ts FROM aldea WHERE uid=?').bind(user.id).first();
        if (old && old.ts > ts) return json({ ok: 1, stale: 1 });
        await env.DB.prepare('INSERT INTO aldea (uid, data, ts, tro) VALUES (?,?,?,?) ON CONFLICT(uid) DO UPDATE SET data=excluded.data, ts=excluded.ts, tro=excluded.tro').bind(user.id, d, ts, Math.max(0, Math.trunc(+O.tro || 0))).run();
        return json({ ok: 1 });
      }
      const row = await env.DB.prepare('SELECT data, ts FROM aldea WHERE uid=?').bind(user.id).first();
      return json({ d: row ? row.data : null, ts: row ? row.ts : 0 });
    }

    // clasificación del torneo de este fin de semana
    if (path === '/api/tour') {
      const id = String(body.id || '').slice(0, 20);
      const r = await env.DB.prepare('SELECT name, best, av, fr FROM tour WHERE id=? ORDER BY best DESC, ts ASC LIMIT 50').bind(id).all();
      const me = await env.DB.prepare('SELECT best FROM tour WHERE id=? AND uid=?').bind(id, uid).first();
      let pos = null; if (me) { const c = await env.DB.prepare('SELECT COUNT(*) AS n FROM tour WHERE id=? AND best>?').bind(id, me.best).first(); pos = c.n + 1; }
      const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM tour WHERE id=?').bind(id).first();
      return json({ top: r.results, pos, n: n ? n.n : 0 });
    }
    // estado del jefe mundial y clasificación de daño
    if (path === '/api/boss') {
      const id = String(body.id || '').slice(0, 20), b = await bossRow(env, id, Date.now());
      const r = await env.DB.prepare('SELECT name, dmg, av, fr FROM bossdmg WHERE id=? ORDER BY dmg DESC LIMIT 20').bind(id).all();
      const me = await env.DB.prepare('SELECT dmg FROM bossdmg WHERE id=? AND uid=?').bind(id, uid).first();
      let pos = null; if (me) { const c = await env.DB.prepare('SELECT COUNT(*) AS n FROM bossdmg WHERE id=? AND dmg>?').bind(id, me.dmg).first(); pos = c.n + 1; }
      const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM bossdmg WHERE id=?').bind(id).first();
      return json({ hp: b.hp, max: b.max, top: r.results, pos, n: n ? n.n : 0 });
    }
    // estadísticas del juego para el dueño (sin contar sus propias compras de prueba)
    if (path === '/api/adm/stats') {
      if (uid !== OWNER) return json({ error: 'Solo el administrador' }, 403);
      const now = Date.now(), D = 864e5, d0 = Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), new Date(now).getUTCDate());
      const one = async (q, ...b) => (await env.DB.prepare(q).bind(...b).first()) || {};
      const [tot, act1, act7, new1, new7, ret, games, buy1, buy7, buyAll, ref, refNew7, noti] = await Promise.all([
        one('SELECT COUNT(*) AS n FROM players WHERE uid>0'),
        one('SELECT COUNT(*) AS n FROM players WHERE uid>0 AND ts>=?', d0),
        one('SELECT COUNT(*) AS n FROM players WHERE uid>0 AND ts>=?', now - 7 * D),
        one('SELECT COUNT(*) AS n FROM players WHERE uid>0 AND born>=?', d0),
        one('SELECT COUNT(*) AS n FROM players WHERE uid>0 AND born>=?', now - 7 * D),
        // de los que empezaron hace 1-15 días, cuántos volvieron a jugar al menos un día después
        one('SELECT COUNT(*) AS n, SUM(CASE WHEN ts>=born+?' + ' THEN 1 ELSE 0 END) AS back FROM players WHERE uid>0 AND born>0 AND born<? AND born>=?', D, now - D, now - 15 * D),
        one('SELECT SUM(sg) AS g, SUM(sw) AS w FROM players WHERE uid>0'),
        one('SELECT COUNT(*) AS n, COALESCE(SUM(stars),0) AS s FROM purchases WHERE ts>=? AND uid<>?', d0, OWNER),
        one('SELECT COUNT(*) AS n, COALESCE(SUM(stars),0) AS s FROM purchases WHERE ts>=? AND uid<>?', now - 7 * D, OWNER),
        one('SELECT COUNT(*) AS n, COALESCE(SUM(stars),0) AS s, COUNT(DISTINCT uid) AS u FROM purchases WHERE uid<>?', OWNER),
        one('SELECT COUNT(*) AS n, SUM(ok) AS ok FROM refs'),
        one('SELECT COUNT(*) AS n FROM refs r JOIN players p ON p.uid=r.invitee WHERE p.born>=?', now - 7 * D),
        one('SELECT COUNT(*) AS n FROM players WHERE uid>0 AND noti=1'),
      ]);
      await env.DB.prepare('CREATE TABLE IF NOT EXISTS srcs (uid INTEGER PRIMARY KEY, src TEXT, ts INTEGER)').run();
      const srcs = ((await env.DB.prepare('SELECT r.src AS s, COUNT(*) AS n, SUM(CASE WHEN EXISTS (SELECT 1 FROM saves v WHERE v.uid=r.uid) THEN 1 ELSE 0 END) AS p, SUM(CASE WHEN pl.ts>=pl.born+? THEN 1 ELSE 0 END) AS b FROM srcs r LEFT JOIN players pl ON pl.uid=r.uid WHERE r.ts>=? GROUP BY r.src ORDER BY n DESC LIMIT 8').bind(D, now - 7 * D).all()).results || []).map(x => ({ s: x.s, n: x.n | 0, p: x.p | 0, b: x.b | 0 }));
      // aldea: cuántos la juegan y si vuelven
      await env.DB.prepare('CREATE TABLE IF NOT EXISTS aldea (uid INTEGER PRIMARY KEY, data TEXT, ts INTEGER, tro INTEGER DEFAULT 0)').run();
      const al = await env.DB.prepare("SELECT COUNT(*) AS tot, SUM(CASE WHEN ts>=? THEN 1 ELSE 0 END) AS a1, SUM(CASE WHEN ts>=? THEN 1 ELSE 0 END) AS a7, SUM(CASE WHEN COALESCE(json_extract(data,'$.nd'),1)>=2 THEN 1 ELSE 0 END) AS ret, SUM(CASE WHEN COALESCE(json_extract(data,'$.na'),0)>=1 THEN 1 ELSE 0 END) AS atk, COALESCE(SUM(COALESCE(json_extract(data,'$.na'),0)),0) AS na FROM aldea WHERE uid<>?").bind(now - D, now - 7 * D, OWNER).first();
      const alTh = ((await env.DB.prepare("SELECT json_extract(j.value,'$.lv') AS lv, COUNT(*) AS n FROM aldea a, json_each(a.data,'$.b') j WHERE a.uid<>? AND json_extract(j.value,'$.t')='ayto' GROUP BY lv ORDER BY lv").bind(OWNER).all()).results || []).map(x => [x.lv | 0, x.n | 0]);
      const aldea = { tot: al.tot | 0, a1: al.a1 | 0, a7: al.a7 | 0, ret: al.ret | 0, atk: al.atk | 0, na: al.na | 0, th: alTh };
      const days = (await env.DB.prepare('SELECT CAST((born-?)/? AS INTEGER) AS d, COUNT(*) AS n FROM players WHERE uid>0 AND born>=? GROUP BY d').bind(d0 - 13 * D, D, d0 - 13 * D).all()).results || [];
      const top = (await env.DB.prepare('SELECT name, tro, sg FROM players WHERE uid>0 ORDER BY tro DESC LIMIT 5').all()).results || [];
      const series = Array.from({ length: 14 }, (_, i) => ({ d: CORE.day(d0 - (13 - i) * D), nw: (days.find(x => x.d === i) || {}).n || 0 }));
      // activos por día, retención real (día 1 y día 7) y embudo de los nuevos de los últimos 30 días
      const dn0 = Math.floor(now / D), DN = 'CAST(p.born/' + D + ' AS INTEGER)';
      const dauR = (await env.DB.prepare('SELECT dn, COUNT(*) AS n FROM act WHERE uid>0 AND dn>=? GROUP BY dn').bind(dn0 - 13).all()).results || [];
      const dau = Array.from({ length: 14 }, (_, i) => ({ d: CORE.day((dn0 - 13 + i) * D), n: (dauR.find(x => x.dn === dn0 - 13 + i) || {}).n || 0 }));
      // solo cuentan los que empezaron después de activar este registro (antes no se guardaban los días)
      const act0 = +((await one("SELECT v FROM cfg WHERE k='act0'")).v || dn0);
      const rt = async k => one(`SELECT COUNT(*) AS n, SUM(CASE WHEN a.uid IS NULL THEN 0 ELSE 1 END) AS b FROM players p LEFT JOIN act a ON a.uid=p.uid AND a.dn=${DN}+${k} WHERE p.uid>0 AND p.born>0 AND ${DN}+${k}<=? AND p.born>=?`, dn0 - 1, Math.max(now - 45 * D, act0 * D));
      const [d1, d7, fun] = await Promise.all([rt(1), rt(7), one('SELECT COUNT(*) AS n, SUM(stg>=1) AS s1, SUM(stg>=2) AS s2, SUM(stg>=3) AS s3, SUM(stg>=4) AS s4, SUM(stg>=5) AS s5 FROM players WHERE uid>0 AND born>=?', now - 30 * D)]);
      const bots = await botCount(env);
      // economía: lo que han conseguido los jugadores reales según los días que llevan jugando (para equilibrar niveles y objetos)
      const eco = { n: 0, b: [[0, 1], [2, 3], [4, 7], [8, 14], [15, 999]].map(([a, z]) => ({ a, z, n: 0, mx: [], tm: [], co: [], ge: [], es: [], gd: [], wr: [], it: [0, 0, 0, 0, 0], ilv: [] })) };
      const rows = (await env.DB.prepare('SELECT s.data AS data, p.born AS born FROM saves s JOIN players p ON p.uid=s.uid WHERE p.uid>0 AND p.uid<>? AND p.ts>=? ORDER BY p.ts DESC LIMIT 400').bind(OWNER, now - 14 * D).all()).results || [];
      for (const r of rows) { let O; try { O = JSON.parse(r.data); } catch (e) { continue; } if (!O || !O.cr || !O.cr.length) continue;
        const dd = Math.floor((now - (r.born || O.born || now)) / D), B = eco.b.find(x => dd >= x.a && dd <= x.z); if (!B) continue; eco.n++; B.n++;
        const lv = O.cr.map(c => c.v | 0).sort((a, b) => b - a), tm = (O.team || []).map(i => (O.cr.find(c => c.i === i) || {}).v | 0).filter(Boolean);
        B.mx.push(lv[0] || 0); B.tm.push(tm.length ? Math.round(tm.reduce((a, b) => a + b, 0) / tm.length) : 0); B.co.push(O.coins | 0); B.ge.push(O.gems | 0); B.es.push(O.ess | 0); B.gd.push(Math.round((O.games | 0) / Math.max(1, dd + 1))); B.wr.push(O.games ? Math.round(100 * (O.wins | 0) / O.games) : 0);
        (O.items || []).forEach(it => { if (it.r >= 0 && it.r < 5) B.it[it.r]++; }); const eq = []; O.cr.forEach(c => Object.values(c.eq || {}).forEach(id => { const it = (O.items || []).find(x => x.i === id); if (it) eq.push(it.lv || 1); })); if (eq.length) B.ilv.push(Math.round(eq.reduce((a, b) => a + b, 0) / eq.length)); }
      const med = a => { if (!a.length) return 0; a = a.slice().sort((x, y) => x - y); return a[Math.floor(a.length / 2)]; };
      eco.b = eco.b.map(B => ({ a: B.a, z: B.z, n: B.n, mx: med(B.mx), tm: med(B.tm), co: med(B.co), ge: med(B.ge), es: med(B.es), gd: med(B.gd), wr: med(B.wr), it: B.it, ilv: med(B.ilv) }));
      return json({ aldea, srcs, eco, dau, d1n: d1.n | 0, d1b: d1.b | 0, d7n: d7.n | 0, d7b: d7.b | 0, fun: [fun.n | 0, fun.s1 | 0, fun.s2 | 0, fun.s3 | 0, fun.s4 | 0, fun.s5 | 0], bots, tot: tot.n | 0, act1: act1.n | 0, act7: act7.n | 0, new1: new1.n | 0, new7: new7.n | 0, retN: ret.n | 0, retB: ret.back | 0,
        games: games.g | 0, wins: games.w | 0, buy1, buy7, buyAll, refs: ref.n | 0, refsOk: ref.ok | 0, refNew7: refNew7.n | 0, noti: noti.n | 0, series, top });
    }
    // prueba de avisos: te manda un aviso a ti y dice cuántos quedan en cola (solo el dueño)
    if (path === '/api/adm/notify') {
      if (uid !== OWNER) return json({ error: 'Solo el administrador' }, 403);
      const r = await tg(env, 'sendMessage', { chat_id: uid, text: '🔔 <b>Prueba de avisos</b>\nAsí verán los jugadores los avisos del bot.' + NOTE_OFF, parse_mode: 'HTML', reply_markup: PLAY_KB });
      const q = await env.DB.prepare('SELECT COUNT(*) AS n FROM outbox').first(), on = await env.DB.prepare('SELECT COUNT(*) AS n FROM players WHERE noti=1').first();
      return json({ ok: !!r.ok, err: r.ok ? '' : r.description, queue: q ? q.n : 0, on: on ? on.n : 0 });
    }
    // ---------- premios en TON (solo el dueño) ----------
    if (path === '/api/adm/prizes') {
      if (uid !== OWNER) return json({ error: 'Solo el administrador' }, 403);
      const szn = /^\d{4}-\d{2}$/.test(body.szn) ? body.szn : CORE.bpId(Date.now() - 20 * 864e5), like = szn + '%', tlike = 'test-' + szn + '%';
      if (szn === CORE.bpId(Date.now())) // temporada en curso: vista previa con las copas de ahora
        await env.DB.prepare('INSERT OR REPLACE INTO season_res (szn, uid, name, tro, sg, sw, wal, born) SELECT ?, uid, name, tro, sg, sw, wal, born FROM players WHERE uid>0 ORDER BY tro DESC LIMIT 50').bind(szn).run();
      const pl = 'p.wal AS wal, p.born AS born, p.sg AS sg, p.sw AS sw';
      const ley = (await env.DB.prepare('SELECT r.uid, r.name, r.tro, r.sg, r.sw, COALESCE(NULLIF(p.wal,\'\'), r.wal) AS wal, r.born FROM season_res r LEFT JOIN players p ON p.uid=r.uid WHERE r.szn=? AND r.tro>=? ORDER BY r.tro DESC LIMIT 10').bind(szn, CORE.LEAGUE[CORE.LEAGUE.length - 1].m).all()).results;
      const tids = (await env.DB.prepare('SELECT DISTINCT id FROM tour WHERE id LIKE ? OR id LIKE ? ORDER BY id').bind(like, tlike).all()).results.map(x => x.id);
      const tours = []; for (const id of tids) tours.push({ id, top: (await env.DB.prepare(`SELECT t.uid, t.name, t.best AS score, ${pl} FROM tour t LEFT JOIN players p ON p.uid=t.uid WHERE t.id=? AND t.uid>0 ORDER BY t.best DESC, t.ts ASC LIMIT 3`).bind(id).all()).results });
      const bids = (await env.DB.prepare('SELECT DISTINCT id FROM bossdmg WHERE id LIKE ? OR id LIKE ? ORDER BY id').bind(like, tlike).all()).results.map(x => x.id);
      const bosses = []; for (const id of bids) bosses.push({ id, top: (await env.DB.prepare(`SELECT b.uid, b.name, b.dmg AS score, ${pl} FROM bossdmg b LEFT JOIN players p ON p.uid=b.uid WHERE b.id=? AND b.uid>0 ORDER BY b.dmg DESC LIMIT 3`).bind(id).all()).results });
      const dup = (await env.DB.prepare("SELECT wal FROM players WHERE wal<>'' GROUP BY wal HAVING COUNT(*)>1").all()).results.map(x => x.wal);
      const paid = (await env.DB.prepare('SELECT kind, ref, uid, name, ton, tx, ts FROM payouts WHERE szn=? ORDER BY ts').bind(szn).all()).results;
      return json({ szn, now: Date.now(), ley, tours, bosses, dup, paid });
    }
    if (path === '/api/adm/bots') {
      if (uid !== OWNER) return json({ error: 'Solo el administrador' }, 403);
      const n = Math.max(0, Math.min(BOT_MAX, body.n | 0));
      await env.DB.prepare("INSERT OR REPLACE INTO cfg (k, v) VALUES ('bots', ?)").bind(String(n)).run();
      const tid = CORE.tourId(Date.now()); if (tid) await env.DB.prepare('DELETE FROM tour WHERE id=? AND uid<?').bind(tid, -n).run();
      await botsTick(env); return json({ ok: true, bots: n });
    }
    if (path === '/api/adm/paid') {
      if (uid !== OWNER) return json({ error: 'Solo el administrador' }, 403);
      const szn = String(body.szn || ''), tx = String(body.tx || '').slice(0, 2000), items = Array.isArray(body.items) ? body.items.slice(0, 50) : [];
      for (const it of items) {
        const ton = Math.max(0, Math.min(10000, Number(it.ton) || 0)), u = Number(it.uid) | 0; if (!ton || !u) continue;
        await env.DB.prepare('INSERT INTO payouts (szn, kind, ref, uid, name, wal, ton, tx, ts) VALUES (?,?,?,?,?,?,?,?,?)').bind(szn, String(it.kind || ''), String(it.ref || ''), u, String(it.name || '').slice(0, 24), String(it.wal || ''), ton, tx, Date.now()).run();
        try { const pl = await env.DB.prepare('SELECT lang FROM players WHERE uid=?').bind(u).first(), en = pl && pl.lang === 'en';
          await tg(env, 'sendMessage', { chat_id: u, text: en ? `🏆 Congratulations! You received a ${ton} TON prize from Criaturix (${it.label || 'season ' + szn}). It is already in your connected wallet.` : `🏆 ¡Enhorabuena! Has recibido ${ton} TON de premio de Criaturix (${it.label || 'temporada ' + szn}). Ya está en tu cartera conectada.` }); } catch (e) {}
      }
      return json({ ok: true });
    }
    // ajustes que solo puede cambiar el dueño (por ejemplo, el bote de la temporada)
    if (path === '/api/cfg') {
      if (uid !== OWNER) return json({ error: 'Solo el administrador' }, 403);
      const k = String(body.k || ''); if (!['bote'].includes(k)) return json({ error: 'ajuste no válido' }, 400);
      await env.DB.prepare('INSERT INTO cfg (k, v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').bind(k, String(body.v || '').slice(0, 120)).run();
      return json({ ok: true });
    }
    if (path === '/api/rank') {
      const me = await env.DB.prepare('SELECT tro FROM players WHERE uid=?').bind(uid).first();
      if (!me) return json({ pos: null });
      const r = await env.DB.prepare('SELECT COUNT(*) AS n FROM players WHERE tro > ?').bind(me.tro).first();
      return json({ pos: r.n + 1 });
    }

    if (path === '/api/invoice') {
      const i = Number(body.pack), pk = PACKS[i];
      if (!pk) return json({ error: 'pack no existe' }, 400);
      if (pk.once || pk.pass || pk.myth || pk.vip || pk.ev) { const { S } = await loadState(env, user, uid === OWNER, Date.now());
        if (pk.once && S.bought && S.bought[pk.k]) return json({ error: 'Ya has comprado este pack' }, 400);
        if (pk.szn != null && CORE.bpSeason(Date.now()) !== pk.szn) return json({ error: 'Este pack ya no está disponible' }, 400);
        if (pk.ev && !CORE.evOn(Date.now(), S)) return json({ error: 'Este pack solo está disponible durante el evento' }, 400);
        if (pk.pass && S.bp && S.bp.id === CORE.bpId(Date.now()) && S.bp.prem) return json({ error: 'Ya tienes el pase premium de este mes' }, 400);
        if (pk.myth && !CORE.MYTHS.some(l => !S.cr.some(c => c.l === l))) return json({ error: 'Ya tienes todas las míticas' }, 400);
        if (pk.vip && CORE.isVip(S, Date.now() + 2 * 864e5)) return json({ error: 'Ya eres del Club VIP: se renueva solo cada mes' }, 400); }
      if (pk.xp || pk.chest) { const { S } = await loadState(env, user, uid === OWNER, Date.now()); if (!S.s1) return json({ error: 'Disponible desde la Temporada 1 (1 de enero)' }, 400); }
      if (pk.clan) { const { S } = await loadState(env, user, uid === OWNER, Date.now()); if (S.clanTk > 0) return json({ error: 'Ya tienes el permiso: funda tu clan desde la pantalla Clan' }, 400);
        if ((S.tro | 0) < CORE.CLAN.tro) return json({ error: `Necesitas ${CORE.CLAN.tro} copas para fundar un clan` }, 400); }
      const r = await tg(env, 'createInvoiceLink', {
        title: `Criaturix · ${pk.t}`,
        description: pk.xp ? `${pk.xp.toLocaleString('es')} puntos de experiencia para repartir entre tus criaturas desde Equipo.` : pk.chest ? (pk.chest[4] === 100 ? 'Un objeto legendario al azar: runa, esfera o mascota.' : 'Un objeto épico (80 %) o legendario (20 %) al azar: runa, esfera o mascota.') : pk.clan ? 'Permiso para fundar tu propio clan: guerras diarias, misiones en equipo y ranking semanal.' : pk.once ? 'Oferta única: 300 gemas, 60 fragmentos, 1 cristal de evolución y un objeto épico.' : pk.pass ? `Ruta premium del pase de este mes${pk.lv ? ` y ${pk.lv} niveles de regalo` : ''}.` : pk.myth ? 'Una criatura mítica que aún no tengas y 300 gemas.' : pk.vip ? 'Club VIP: 20 gemas cada día, un hueco más de expedición, doble de puntos del pase en misiones y marco VIP. Se renueva cada mes; puedes cancelarlo cuando quieras.' : `${pk.g} gemas (el doble si es tu primera compra de este pack).`,
        payload: JSON.stringify({ u: uid, p: i, n: Date.now() }),
        currency: 'XTR',
        prices: [{ label: pk.t, amount: pk.s }],
        ...(pk.sub ? { subscription_period: 2592000 } : {}),
      });
      if (!r.ok) return json({ error: r.description || 'no se pudo crear el pago' }, 500);
      return json({ link: r.result });
    }

    return json({ error: 'ruta desconocida' }, 404);
  },
};
