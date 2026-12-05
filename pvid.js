// Reproductor de vídeos con transparencia (color arriba, transparencia abajo), dibujados con WebGL.
// Funciona en cualquier móvil. Uso: const p = PVid(canvas); p.play('cine/boss_idle', true);
(function () {
  window.PVid = function (cv, o) {
    o = o || {};
    var gl = null; try { gl = cv.getContext('webgl', { premultipliedAlpha: true, alpha: true }); } catch (e) {}
    if (!gl) return null;
    var sh = function (t, c) { var x = gl.createShader(t); gl.shaderSource(x, c); gl.compileShader(x); return x; }, pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 p;uniform float f;varying vec2 u;void main(){float x=p.x*.5+.5;u=vec2(f>.5?1.-x:x,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}'));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, 'precision mediump float;uniform sampler2D t;varying vec2 u;void main(){vec3 c=texture2D(t,vec2(u.x,u.y*.5)).rgb;float a=texture2D(t,vec2(u.x,.5+u.y*.5)).r;float e=smoothstep(0.,.07,u.x)*smoothstep(1.,.93,u.x)*smoothstep(0.,.07,u.y);a*=e;c*=e;gl_FragColor=vec4(min(c,vec3(a)),a);}'));
    gl.linkProgram(pr); gl.useProgram(pr);
    var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var lp = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(lp); gl.vertexAttribPointer(lp, 2, gl.FLOAT, false, 0, 0); gl.uniform1f(gl.getUniformLocation(pr, 'f'), o.flip ? 1 : 0);
    var tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(function (k) { gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); });
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    var mk = function () { var v = document.createElement('video'); v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', ''); v.preload = 'auto'; return v; };
    var ext = mk().canPlayType('video/mp4; codecs="avc1.4D401F"') ? '.mp4' : '.webm';
    var vids = {}, cur = null, raf = 0, alive = true, shown = false;
    function vid(base) { if (!vids[base]) { vids[base] = mk(); vids[base].src = base + ext; } return vids[base]; }
    function draw() {
      if (!alive) return;
      if (cur && cur.readyState >= 2 && !document.hidden) {
        try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cur); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); if (!shown) { shown = true; o.onShow && o.onShow(); } } catch (e) { stop(); o.onFail && o.onFail(); return; }
      }
      raf = requestAnimationFrame(draw);
    }
    function stop() { alive = false; cancelAnimationFrame(raf); Object.keys(vids).forEach(function (k) { try { vids[k].pause(); vids[k].removeAttribute('src'); vids[k].load(); } catch (e) {} }); }
    return {
      // devuelve una promesa que se cumple al terminar (o al empezar, si se repite en bucle)
      play: function (base, loop, rate) {
        return new Promise(function (res) {
          if (!alive) return res(false);
          var v = vid(base), prev = cur; v.loop = !!loop; v.playbackRate = rate || 1; try { v.currentTime = 0; } catch (e) {}
          v.onended = function () { res(true); }; v.onerror = function () { o.onFail && o.onFail(); res(false); };
          var p = v.play(); if (p && p.catch) p.catch(function () { o.onFail && o.onFail(); res(false); });
          var go = function () { cur = v; if (prev && prev !== v) try { prev.pause(); } catch (e) {} if (loop) res(true); };
          if (v.readyState >= 2) go(); else v.addEventListener('playing', go, { once: true });
          if (!raf) draw();
        });
      },
      preload: function (base) { vid(base); },
      stop: stop,
    };
  };
})();
