// Traducción del juego: si el jugador no usa Telegram en español, todo lo que aparece en pantalla se pasa al inglés.
// Funciona con un diccionario (i18n_en.js). Los números y los nombres de criaturas se respetan: «Ganas 30 monedas» → «You get 30 coins».
(function () {
  var P = null; try { if (window.parent && window.parent !== window && window.parent.I18N) P = window.parent.I18N; } catch (e) {}
  function detect() {
    try { var s = localStorage.getItem('lang'); if (s === 'es' || s === 'en') return s; } catch (e) {}
    try { var q = new URLSearchParams(location.search).get('lang'); if (q === 'es' || q === 'en') return q; } catch (e) {}
    var lc = '';
    try { lc = (window.Telegram && Telegram.WebApp && Telegram.WebApp.initDataUnsafe && Telegram.WebApp.initDataUnsafe.user && Telegram.WebApp.initDataUnsafe.user.language_code) || ''; } catch (e) {}
    if (!lc) lc = (navigator.language || 'es');
    return /^es/i.test(lc) ? 'es' : 'en';
  }
  var LANG = P ? P.lang : detect();
  var I = window.I18N = { lang: LANG, t: function (s) { return s; }, set: function (l) { try { localStorage.setItem('lang', l); } catch (e) {} location.reload(); }, miss: {} };
  if (LANG !== 'en') return;
  document.documentElement.lang = 'en';
  var EN = window.I18N_EN || (P && P.EN) || {}, RX = window.I18N_RX || (P && P.RX) || [];
  I.EN = EN; I.RX = RX;
  // nombres propios (criaturas) que no se traducen: se cambian por @ al buscar en el diccionario
  var NAMES = null;
  function names() {
    if (NAMES) return NAMES;
    var C = window.CORE || (window.parent && window.parent.CORE); if (!C || !C.LINES) return null;
    var a = []; C.LINES.forEach(function (L) { L.n.forEach(function (n) { a.push(n); }); }); if (C.BOSS_NAME) a.push(C.BOSS_NAME);
    a.sort(function (x, y) { return y.length - x.length; });
    NAMES = new RegExp('(' + a.map(function (n) { return n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|') + ')', 'g');
    return NAMES;
  }
  var NUM = /\d+(?:[.,:]\d+)*(?:\s?%)?/g;
  function fmtNum(n) { return /^\d{1,3}(\.\d{3})+$/.test(n) ? n.replace(/\./g, ',') : n; }
  var cache = {};
  // ordinales en inglés: 1st, 2nd, 3rd, 4th, 11th…
  function ordFix(t) { return t.replace(/\b(\d+)(st|nd|rd|th)\b/g, function (m, n) { var k = +n % 100, d = +n % 10; return n + ((k > 10 && k < 14) ? 'th' : d === 1 ? 'st' : d === 2 ? 'nd' : d === 3 ? 'rd' : 'th'); }); }
  function tr(s) {
    if (!s) return s;
    var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s), core = m[2]; if (!core || !/[A-Za-zÁÉÍÓÚáéíóúñÑ¿¡]/.test(core)) return s;
    if (cache.hasOwnProperty(core)) { var c = cache[core]; return c == null ? s : m[1] + c + m[3]; }
    var out = look(core); if (out != null) out = ordFix(out); cache[core] = out;
    return out == null ? s : m[1] + out + m[3];
  }
  function look(core) {
    if (EN.hasOwnProperty(core)) return EN[core];
    var nums = [], nm = [], re = names();
    var k = core.replace(NUM, function (x) { nums.push(x); return '#'; });
    if (re) k = k.replace(re, function (x) { nm.push(x); return '@'; });
    var r = EN[k];
    if (r != null) { var i = 0, j = 0; return r.replace(/#/g, function () { return fmtNum(nums[i++] || ''); }).replace(/@/g, function () { return nm[j++] || ''; }); }
    // sin los emojis o símbolos del principio y del final
    var pm = /^([^A-Za-zÁÉÍÓÚáéíóúñÑ¿¡#@]+)?([\s\S]*?)([^A-Za-zÁÉÍÓÚáéíóúñÑ#@.!?)»]+)?$/.exec(k);
    if (pm && (pm[1] || pm[3]) && EN[pm[2]] != null) { var i2 = 0, j2 = 0; return ((pm[1] || '') + EN[pm[2]] + (pm[3] || '')).replace(/#/g, function () { return fmtNum(nums[i2++] || ''); }).replace(/@/g, function () { return nm[j2++] || ''; }); }
    for (var q = 0; q < RX.length; q++) { var x = RX[q]; if (x[0].test(core)) return core.replace(x[0], typeof x[1] === 'function' ? x[1] : x[1]).replace(/\{t:([^}]*)\}/g, function (_, a) { var y = look(a); return y == null ? a : y; }); }
    I.miss[k] = (I.miss[k] || 0) + 1; return null;
  }
  I.t = tr;
  var seen = new WeakMap(), SKIP = /^(SCRIPT|STYLE|TEXTAREA|INPUT|SELECT|OPTION|CODE)$/;
  function node(n) {
    if (n.nodeType === 3) {
      var v = n.nodeValue; if (!v || seen.get(n) === v) return;
      var p = n.parentNode; if (!p || SKIP.test(p.nodeName) || (p.closest && p.closest('[data-notr]'))) return;
      var t = tr(v); seen.set(n, t); if (t !== v) n.nodeValue = t; return;
    }
    if (n.nodeType !== 1 || SKIP.test(n.nodeName)) return;
    attrs(n); var all = n.querySelectorAll ? n.querySelectorAll('[aria-label],[title],[placeholder]') : []; for (var i = 0; i < all.length; i++) attrs(all[i]);
    var w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT, null), list = [], x; while ((x = w.nextNode())) list.push(x); list.forEach(node);
  }
  function attrs(e) { ['aria-label', 'title', 'placeholder'].forEach(function (a) { var v = e.getAttribute && e.getAttribute(a); if (v) { var t = tr(v); if (t !== v) e.setAttribute(a, t); } }); }
  function start() {
    node(document.body); if (document.title) document.title = tr(document.title);
    new MutationObserver(function (ms) { ms.forEach(function (m) { if (m.type === 'characterData') node(m.target); else if (m.type === 'attributes') attrs(m.target); else m.addedNodes.forEach(node); }); })
      .observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['aria-label', 'title', 'placeholder'] });
  }
  // ventanas de Telegram y del navegador
  try {
    var W = window.Telegram && Telegram.WebApp;
    if (W) {
      ['showAlert', 'showConfirm'].forEach(function (f) { var o = W[f]; if (o) W[f] = function (msg) { var a = [].slice.call(arguments); a[0] = tr(String(msg)); return o.apply(W, a); }; });
      if (W.showPopup) { var op = W.showPopup; W.showPopup = function (p) { var a = [].slice.call(arguments); if (p) { p = Object.assign({}, p); if (p.title) p.title = tr(p.title); if (p.message) p.message = tr(p.message); if (p.buttons) p.buttons = p.buttons.map(function (b) { return b.text ? Object.assign({}, b, { text: tr(b.text) }) : b; }); a[0] = p; } return op.apply(W, a); }; }
    }
  } catch (e) {}
  var oc = window.confirm, oa = window.alert; window.confirm = function (m) { return oc.call(window, tr(String(m))); }; window.alert = function (m) { return oa.call(window, tr(String(m))); };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
