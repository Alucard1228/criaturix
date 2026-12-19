// Música y efectos de sonido de Criaturix. Si hay archivos en sfx/ (mp3) se usan esos; si no, se generan en el navegador.
// Uso: SFX.play('hit'), SFX.music('menu' | 'battle' | null). Los ajustes se guardan en el dispositivo.
(function () {
  if (window.parent !== window) { try { if (window.parent.SFX) { window.SFX = window.parent.SFX; return; } } catch (e) {} }
  var AC = window.AudioContext || window.webkitAudioContext, ctx = null, master, sfxBus, musBus, comp;
  var st = { sfx: true, mus: true }; try { st.sfx = localStorage.getItem('sfx') !== '0'; st.mus = localStorage.getItem('mus') !== '0'; } catch (e) {}
  var want = null, cur = null, timer = null, step = 0, nextT = 0, hidden = false;
  function init() {
    if (ctx || !AC) return ctx; try { ctx = new AC(); } catch (e) { return null; }
    comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 6; comp.connect(ctx.destination);
    master = ctx.createGain(); master.gain.value = 1.4; master.connect(comp);
    sfxBus = ctx.createGain(); sfxBus.gain.value = st.sfx ? 1 : 0; sfxBus.connect(master);
    musBus = ctx.createGain(); musBus.gain.value = st.mus ? .3 : 0; musBus.connect(master);
    return ctx;
  }
  // el navegador solo deja sonar después de un toque del jugador
  function unlock() { init(); if (ctx && ctx.state === 'suspended') ctx.resume(); if (want && !cur) startMusic(want); }
  ['pointerdown', 'touchstart', 'keydown'].forEach(function (e) { window.addEventListener(e, unlock, { passive: true, capture: true }); });
  document.addEventListener('visibilitychange', function () { hidden = document.hidden; if (!ctx) return; if (hidden) ctx.suspend(); else ctx.resume(); });
  var noiseBuf = null;
  function noise() { if (noiseBuf) return noiseBuf; var n = ctx.sampleRate, b = ctx.createBuffer(1, n, n), d = b.getChannelData(0); for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; return (noiseBuf = b); }
  function env(g, t, a, peak, dec) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); }
  function tone(type, f0, f1, t, dur, vol, bus, a) {
    var o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env(g, t, a || .005, vol, dur); o.connect(g); g.connect(bus || sfxBus); o.start(t); o.stop(t + dur + .05);
  }
  function hiss(t, dur, vol, ftype, f0, f1, q, bus) {
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise(); s.loop = true;
    f.type = ftype || 'bandpass'; f.frequency.setValueAtTime(f0, t); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur); f.Q.value = q || 1;
    env(g, t, .01, vol, dur); s.connect(f); f.connect(g); g.connect(bus || sfxBus); s.start(t, Math.random()); s.stop(t + dur + .05);
  }
  var N = function (m) { return 440 * Math.pow(2, (m - 69) / 12); };
  function arp(notes, t, gap, type, vol, dur) { notes.forEach(function (m, i) { tone(type || 'triangle', N(m), 0, t + i * gap, dur || .25, vol || .3); }); }
  var LAST = {};
  var S = {
    tap: function (t) { tone('sine', 900, 600, t, .05, .12); },
    hit: function (t) { tone('sine', 160, 50, t, .14, .7); hiss(t, .09, .35, 'lowpass', 2400, 600); },
    crit: function (t) { tone('square', 220, 60, t, .18, .35); hiss(t, .16, .45, 'bandpass', 3000, 800, 1.5); tone('sine', 1400, 2200, t + .02, .12, .15); },
    heal: function (t) { arp([72, 76, 79, 84], t, .06, 'sine', .22, .3); },
    shield: function (t) { tone('triangle', 520, 780, t, .3, .2); tone('sine', 1040, 1560, t, .3, .1); },
    ko: function (t) { tone('sawtooth', 300, 60, t, .45, .2); hiss(t, .4, .2, 'lowpass', 1200, 200); },
    fire: function (t) { hiss(t, .45, .5, 'bandpass', 400, 2600, .8); tone('sawtooth', 90, 60, t, .3, .15); },
    water: function (t) { for (var i = 0; i < 5; i++) tone('sine', 500 + Math.random() * 500, 1200 + Math.random() * 600, t + i * .05, .07, .18); hiss(t, .35, .2, 'lowpass', 900, 300); },
    plant: function (t) { hiss(t, .3, .3, 'highpass', 3000, 6000, .7); tone('triangle', 300, 520, t, .2, .15); },
    elec: function (t) { tone('square', 1800, 200, t, .18, .18); hiss(t, .22, .35, 'highpass', 4000, 1500, 2); tone('sawtooth', 70, 70, t, .25, .12); },
    earth: function (t) { tone('sine', 90, 35, t, .4, .8); hiss(t, .35, .4, 'lowpass', 500, 120); },
    ice: function (t) { arp([88, 91, 95], t, .04, 'sine', .14, .25); hiss(t, .3, .25, 'highpass', 6000, 9000, 3); },
    light: function (t) { arp([79, 83, 86, 91], t, .05, 'sine', .18, .4); },
    shadow: function (t) { tone('sawtooth', 180, 90, t, .45, .18); hiss(t, .45, .25, 'bandpass', 300, 150, 4); },
    ult: function (t) { hiss(t, 1.1, .35, 'bandpass', 200, 4000, 1.2); tone('sawtooth', 55, 110, t, 1.1, .2); tone('sine', 220, 880, t + .6, .5, .15); },
    boom: function (t) { tone('sine', 120, 30, t, .7, .9); hiss(t, .7, .6, 'lowpass', 2000, 100); },
    coin: function (t) { tone('square', N(88), 0, t, .08, .12); tone('square', N(93), 0, t + .07, .18, .12); },
    reward: function (t) { arp([72, 76, 79, 84, 88], t, .07, 'triangle', .25, .35); hiss(t + .3, .5, .08, 'highpass', 7000, 9000, 1); },
    level: function (t) { arp([67, 72, 76, 79], t, .07, 'square', .12, .2); tone('triangle', N(84), 0, t + .3, .45, .25); },
    evolve: function (t) { hiss(t, 1.2, .25, 'bandpass', 300, 5000, 1); tone('sine', 110, 440, t, 1.2, .2); arp([72, 76, 79, 84, 88, 91], t + 1.2, .08, 'triangle', .28, .5); },
    win: function (t) { arp([72, 76, 79], t, .12, 'square', .14, .2); arp([84, 84], t + .4, .14, 'square', .16, .3); tone('triangle', N(88), 0, t + .75, .8, .3); tone('triangle', N(76), 0, t + .75, .8, .2); },
    lose: function (t) { arp([67, 64, 60], t, .22, 'triangle', .22, .35); tone('triangle', N(55), 0, t + .66, .8, .2); },
    error: function (t) { tone('square', 180, 140, t, .14, .12); tone('square', 140, 110, t + .12, .16, .12); },
    open: function (t) { hiss(t, .25, .3, 'bandpass', 800, 3000, 1); arp([76, 83, 88], t + .2, .06, 'triangle', .22, .3); },
  };
  // ---------- sonidos de verdad: si existe sfx/<nombre>.mp3 se usa ese archivo; si no, el sonido generado ----------
  var FILES = ['tap', 'hit', 'crit', 'heal', 'shield', 'ko', 'fire', 'water', 'plant', 'elec', 'earth', 'ice', 'light', 'shadow', 'ult', 'boom', 'coin', 'reward', 'level', 'evolve', 'win', 'lose', 'error', 'open', 'music_menu', 'music_battle'];
  var VOL = { tap: .5, hit: .8, crit: .9, coin: .6, error: .6, open: .7 }, BUF = {}, base = '';
  try { var sc = document.currentScript && document.currentScript.src; if (sc) base = sc.replace(/sfx\.js.*$/, ''); } catch (e) {}
  var loading = false;
  function loadFiles() {
    if (loading || !ctx) return; loading = true;
    // de uno en uno: primero la música que toca ahora, luego los efectos y al final la otra música
    var q = FILES.filter(function (k) { return k.indexOf('music_') !== 0; });
    var m1 = 'music_' + (want || 'menu'), m2 = m1 === 'music_menu' ? 'music_battle' : 'music_menu';
    q.unshift(m1); q.push(m2);
    (function next() {
      var k = q.shift(); if (!k) return;
      fetch(base + 'sfx/' + k + '.mp3').then(function (r) { if (!r.ok) throw 0; return r.arrayBuffer(); })
        .then(function (a) { return new Promise(function (ok, ko) { ctx.decodeAudioData(a, ok, ko); }); })
        .then(function (b) { BUF[k] = b; if (k === 'music_' + want && st.mus && !musSrc) startMusic(want); })
        .catch(function () {}).then(next);
    })();
  }
  function playBuf(k, t) { var src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = BUF[k]; g.gain.value = VOL[k] || 1; src.connect(g); g.connect(sfxBus); src.start(t); }
  function play(k) {
    if (!st.sfx || hidden || !(S[k] || BUF[k])) return; if (!init() || ctx.state !== 'running') return; loadFiles();
    var now = ctx.currentTime; if (LAST[k] && now - LAST[k] < .045) return; LAST[k] = now;
    try { if (BUF[k]) playBuf(k, now + .005); else S[k](now + .005); } catch (e) {}
  }
  // ---------- música: dos bucles tranquilos (menú y combate) ----------
  var SONGS = {
    menu: { bpm: 92, bass: [45, 45, 41, 41, 43, 43, 40, 40], chords: [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 55, 59]], mel: [69, -1, 72, 71, 69, -1, 67, -1, 65, -1, 69, 67, 65, 64, -1, -1, 67, -1, 71, 72, 74, -1, 72, 71, 69, -1, 67, 64, 69, -1, -1, -1], wave: 'triangle' },
    battle: { bpm: 132, bass: [40, 40, 40, 43, 45, 45, 47, 43], chords: [[52, 55, 59], [55, 59, 62], [57, 60, 64], [55, 59, 62]], mel: [76, 74, 76, -1, 79, -1, 76, 74, 72, 71, 72, -1, 74, -1, -1, -1, 76, 74, 76, -1, 81, -1, 79, 76, 74, 72, 71, -1, 71, -1, -1, -1], wave: 'square' },
  };
  var musSrc = null, musG = null;
  function startMusic(k) {
    stopMusic(); if (!k || !st.mus || !init()) return; cur = k; loadFiles();
    var b = BUF['music_' + k];
    if (b) { // música de verdad en bucle, con entrada suave
      musSrc = ctx.createBufferSource(); musG = ctx.createGain(); musSrc.buffer = b; musSrc.loop = true;
      musG.gain.setValueAtTime(0.0001, ctx.currentTime); musG.gain.exponentialRampToValueAtTime(1.6, ctx.currentTime + 1.2);
      musSrc.connect(musG); musG.connect(musBus); musSrc.start(); return;
    }
    // si la música todavía se está descargando, silencio hasta que llegue (sin la música generada antigua)
  }
  function stopMusic() {
    if (timer) clearInterval(timer); timer = null; cur = null;
    if (musSrc) { var s0 = musSrc, g0 = musG; try { g0.gain.setValueAtTime(g0.gain.value, ctx.currentTime); g0.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + .5); s0.stop(ctx.currentTime + .55); } catch (e) {} musSrc = musG = null; }
  }
  function sched() {
    if (!ctx || ctx.state !== 'running' || !cur) return; var s = SONGS[cur], dt = 60 / s.bpm / 2;
    while (nextT < ctx.currentTime + .25) {
      var i = step % 32, bar = Math.floor(step / 8) % 4;
      if (i % 4 === 0) tone('triangle', N(s.bass[Math.floor(i / 4)]), 0, nextT, dt * 3.2, .5, musBus, .01);
      if (i % 8 === 0) s.chords[bar].forEach(function (m) { tone('sine', N(m), 0, nextT, dt * 7.5, .14, musBus, .08); });
      var m = s.mel[i]; if (m > 0) tone(s.wave, N(m), 0, nextT, dt * 1.6, s.wave === 'square' ? .09 : .2, musBus, .01);
      if (cur === 'battle' && i % 2 === 0) hiss(nextT, .05, i % 4 === 0 ? .25 : .1, 'highpass', 7000, 0, 1, musBus);
      if (cur === 'battle' && i % 8 === 4) hiss(nextT, .12, .3, 'bandpass', 1800, 900, 1, musBus);
      if (cur === 'battle' && i % 8 === 0) tone('sine', 120, 45, nextT, .18, .7, musBus);
      nextT += dt; step++;
    }
  }
  window.SFX = {
    play: play, _rec: function () { init(); return { ctx: ctx, out: comp }; },
    music: function (k) { want = k || null; if (want === cur) return; if (!want) { stopMusic(); return; } if (ctx && ctx.state === 'running') startMusic(want); else stopMusic(); },
    get sfx() { return st.sfx; }, get mus() { return st.mus; },
    setSfx: function (v) { st.sfx = !!v; try { localStorage.setItem('sfx', v ? '1' : '0'); } catch (e) {} if (sfxBus) sfxBus.gain.value = v ? 1 : 0; if (v) play('tap'); },
    setMus: function (v) { st.mus = !!v; try { localStorage.setItem('mus', v ? '1' : '0'); } catch (e) {} if (musBus) musBus.gain.value = v ? .3 : 0; if (v && want) startMusic(want); if (!v) stopMusic(); },
  };
})();
