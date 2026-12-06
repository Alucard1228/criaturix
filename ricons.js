// Cambia los emojis de recursos por los dibujos del juego, en cualquier texto que aparezca en pantalla.
(function () {
  var base = (function () { try { return document.currentScript.src.replace(/[^/]*$/, ''); } catch (e) { return ''; } })();
  var MAP = { '💰': 'coin', '💎': 'gem', '⚡': 'en', '🏆': 'tro', '🧩': 'frag', '🔷': 'cry', '🔮': 'cry', '⏳': 'time', '📜': 'quest', '❄': 'snow',
    '⭐': 'star', '✨': 'spark', '🎁': 'gift', '⚔': 'swords', '🎄': 'xtree', '🗺': 'map', '🥇': 'gold', '🥈': 'silver', '🥉': 'bronze',
    '🛡': 'shield', '🥚': 'egg', '👑': 'crown', '🔒': 'lock', '📺': 'tv', '🎯': 'target', '🍀': 'clover' };
  var RE = new RegExp('(' + Object.keys(MAP).map(function (k) { return k + '\uFE0F?'; }).join('|') + ')', 'u');
  var css = document.createElement('style');
  css.textContent = 'img.ri{height:1.15em;width:auto;vertical-align:-.22em;margin:0 .06em;display:inline-block;filter:drop-shadow(0 1px 1px #0008)}';
  document.head.appendChild(css);
  function fix(node) {
    if (node.nodeType === 3) {
      var t = node.nodeValue; if (!t || !RE.test(t)) return;
      var p = node.parentNode; if (!p || /^(SCRIPT|STYLE|TEXTAREA|INPUT|OPTION|TITLE)$/.test(p.nodeName)) return;
      var parts = t.split(RE), frag = document.createDocumentFragment();
      for (var i = 0; i < parts.length; i++) {
        var s = parts[i]; if (!s) continue; var k = MAP[s.replace('️', '')];
        if (k) { var im = document.createElement('img'); im.className = 'ri'; im.alt = s; im.src = base + 'ui/r_' + k + '.webp'; frag.appendChild(im); }
        else frag.appendChild(document.createTextNode(s));
      }
      p.replaceChild(frag, node); return;
    }
    if (node.nodeType === 1 && !/^(SCRIPT|STYLE|TEXTAREA|INPUT|SELECT)$/.test(node.nodeName)) {
      var w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, null), list = [], n;
      while ((n = w.nextNode())) if (RE.test(n.nodeValue)) list.push(n);
      list.forEach(fix);
    }
  }
  function start() {
    fix(document.body);
    new MutationObserver(function (ms) { ms.forEach(function (m) { if (m.type === 'characterData') fix(m.target); else m.addedNodes.forEach(fix); }); })
      .observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
