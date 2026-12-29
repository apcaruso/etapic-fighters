// ===== SCHERMO: dal 3D all'immagine finale. Sfondo, pozzanghere che riflettono i lottatori, bagliore, colore da cinema. =====
// Se il telefono non ce la fa (o manca WebGL 2) si torna al disegno diretto: il gioco si vede sempre.
SB.schermo = (function () {
  let R, T = null, provino = null, scenaQ, camQ, quad, ma = {}, attivo = false, W = 0, H = 0;
  const VS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
  const fa = function (un, fs) { return new THREE.ShaderMaterial({ uniforms: un, vertexShader: VS, fragmentShader: 'precision highp float;varying vec2 u;\n' + fs, depthTest: false, depthWrite: false }); };
  function avvia(r) {
    R = r; scenaQ = new THREE.Scene(); camQ = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; scenaQ.add(quad);
    const ex = R.extensions; attivo = !!R.capabilities.isWebGL2 && !!(ex.get('EXT_color_buffer_float') || ex.get('EXT_color_buffer_half_float'));
    ma.luci = fa({ t: { value: null }, p: { value: new THREE.Vector2() } }, 'uniform sampler2D t;uniform vec2 p;vec4 k(vec2 o){vec4 c=texture2D(t,u+o*p);c.rgb=clamp(c.rgb,0.,6.);float l=max(c.r,max(c.g,c.b));c.rgb*=smoothstep(.86,1.25,l);return vec4(c.rgb/(1.+l*.5),1./(1.+l*.5));}void main(){vec4 s=k(vec2(-1.))+k(vec2(1.,-1.))+k(vec2(-1.,1.))+k(vec2(1.));gl_FragColor=vec4(s.rgb/s.a,1.);}');
    ma.sfoca = fa({ t: { value: null }, d: { value: new THREE.Vector2() } }, 'uniform sampler2D t;uniform vec2 d;void main(){vec3 c=texture2D(t,u).rgb*.227;c+=(texture2D(t,u+d*1.385).rgb+texture2D(t,u-d*1.385).rgb)*.316;c+=(texture2D(t,u+d*3.23).rgb+texture2D(t,u-d*3.23).rgb)*.0703;gl_FragColor=vec4(c,1.);}');
    ma.fine = fa({ f: { value: null }, s: { value: null }, b1: { value: null }, b2: { value: null }, m: { value: null }, r: { value: new THREE.Vector4() }, v0: { value: 0.1 }, t: { value: 0 }, urto: { value: 0 }, luce: { value: 0 }, asp: { value: 1 }, film: { value: 0 }, bn: { value: 0 }, pend: { value: 0 }, ombre: { value: new THREE.Color() } },
      'uniform sampler2D f,s,b1,b2,m;uniform vec4 r;uniform float v0,t,urto,luce,asp,film,bn,pend;uniform vec3 ombre;' +
      'float caso(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}' +
      'void main(){vec2 d=u-.5;float r2=dot(d,d);vec4 L=texture2D(s,u);vec3 g=texture2D(f,u).rgb;' +
      'if(urto>.001){vec2 o=d*urto;L.r=texture2D(s,u-o).r;L.b=texture2D(s,u+o).b;g.r=texture2D(f,u-o).r;g.b=texture2D(f,u+o).b;}' +
      // pavimento bagnato: i lottatori specchiati sotto i piedi, piu' nitidi dentro le pozzanghere
      'float v9=v0+pend*(u.x-.5),h=v9-u.y;if(h>0.&&v0>-.5){vec2 q=r.xy+u*r.zw;float a=film>.5?texture2D(f,u).a:texture2D(m,q).r;float on=sin(q.y*420.+t*1.7+sin(q.x*60.)*2.)*.5+sin(q.y*950.-t*2.3+q.x*90.)*.3;float x=u.x+on*(.0012+h*.010)*(1.2-a);float y=v9+h*.92+on*h*.03,z=.0015+h*mix(.085,.018,a);' +
      'vec4 R=texture2D(s,vec2(x,y))*.30+(texture2D(s,vec2(x+z*.35,y+z))+texture2D(s,vec2(x-z*.35,y-z)))*.22+(texture2D(s,vec2(x-z*.5,y+z*2.))+texture2D(s,vec2(x+z*.5,max(v9,y-z*2.))))*.13;' +
      'float k=(1.-film*.45)*mix(.30,.74,a)*smoothstep(.0,.012,h)*exp(-h*2.1);g=g*(1.-min(R.a,1.)*k)+R.rgb*k;g+=texture2D(b2,vec2(x,y)).rgb*mix(.16,.5,a)*exp(-h*2.);}' +
      'vec3 c=g*(1.-clamp(L.a,0.,1.))+L.rgb+texture2D(b1,u).rgb*.55+texture2D(b2,u).rgb*.75;' +
      'c=max(c,0.);vec3 alto=.74+.26*(1.-exp(-(c-.74)/.34));c=mix(c,alto,step(.74,c));float l=dot(c,vec3(.299,.587,.114));c+=ombre*(1.-smoothstep(0.,.32,l));c=mix(vec3(l),c,1.06);' +
      'c=mix(c,c*c*(3.-2.*c),.12);c*=1.-(.34+luce*.16)*smoothstep(.10,.55,r2);if(bn>.5){float l=dot(c,vec3(.32,.5,.18));l=smoothstep(.0,1.12,l*.94);l*=.86+.14*sin(u.y*520.);l*=.96+.04*sin(t*47.);l+=(caso(gl_FragCoord.xy*.5+fract(t)*37.)-.5)*.09;c=vec3(l)*vec3(.97,.985,1.03);}c+=(caso(gl_FragCoord.xy+fract(t)*61.7)-.5)*.024;gl_FragColor=vec4(c,1.);}');
  }
  function libera() { if (T) Object.keys(T).forEach(function (k) { T[k].dispose(); }); T = null; }
  // i due strati di un fotogramma: colori piu' ampi di quelli dello schermo (servono al bagliore) e bordi lisci
  const FORMATO = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
  function strato(w, h) { const t = new THREE.WebGLMultisampleRenderTarget(w, h, Object.assign({ depthBuffer: true, stencilBuffer: true }, FORMATO)); t.samples = 4; return t; }
  function misura(w, h) {
    W = Math.max(2, Math.round(w)); H = Math.max(2, Math.round(h)); libera(); if (!attivo) return;
    const p = function (k) { return new THREE.WebGLRenderTarget(Math.max(2, W >> k), Math.max(2, H >> k), Object.assign({ depthBuffer: false, stencilBuffer: false }, FORMATO)); };
    try { T = { fondo: strato(W, H), scena: strato(W, H), a1: p(2), b1: p(2), a2: p(4), b2: p(4) }; } catch (e) { attivo = false; T = null; return; }
    R.setRenderTarget(T.scena); const gl = R.getContext(); if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { attivo = false; libera(); } R.setRenderTarget(null);
  }
  function passo(m, dove) { quad.material = m; R.setRenderTarget(dove || null); R.render(scenaQ, camQ); }
  // dietro() disegna sfondo e passanti, davanti() i lottatori su trasparente
  function disegna(dietro, davanti, X) {
    if (!attivo || !T) { R.setRenderTarget(null); R.clear(); dietro(); R.clearDepth(); davanti(); return; }
    try {
      R.setRenderTarget(T.fondo); R.setClearColor(0x000000, 1); R.clear(); dietro();
      R.setRenderTarget(T.scena); R.setClearColor(0x000000, 0); R.clear(); davanti();
      ma.luci.uniforms.t.value = T.scena.texture; ma.luci.uniforms.p.value.set(1.5 / W, 1.5 / H); passo(ma.luci, T.a1);
      const f = function (da, a, x, y, n) { ma.sfoca.uniforms.t.value = da.texture; ma.sfoca.uniforms.d.value.set(x / n.width, y / n.height); passo(ma.sfoca, a); };
      f(T.a1, T.b1, 1, 0, T.a1); f(T.b1, T.a1, 0, 1, T.a1); f(T.a1, T.a2, 1.4, 0, T.a1); f(T.a2, T.b2, 0, 1.3, T.a2); f(T.b2, T.a2, 1.3, 0, T.a2); f(T.a2, T.b2, 2.6, 0, T.a2); f(T.b2, T.a2, 0, 2.6, T.a2);
      const U = ma.fine.uniforms; U.f.value = T.fondo.texture; U.s.value = T.scena.texture; U.b1.value = T.a1.texture; U.b2.value = T.a2.texture; U.m.value = X.mappa; U.r.value.copy(X.rett); U.v0.value = X.v0; U.film.value = X.film || 0; U.bn.value = X.bn || 0; U.pend.value = X.pend || 0; U.t.value = X.t % 100; U.urto.value = X.urto; U.luce.value = X.luce; U.asp.value = W / H; U.ombre.value.copy(X.ombre); passo(ma.fine, null);
    } catch (e) { console.warn('[schermo]', e); attivo = false; R.setRenderTarget(null); }
  }
  return { avvia: avvia, misura: misura, disegna: disegna, semplice: function () { attivo = false; libera(); }, get attivo() { return attivo && !!T; }, get provino() { return provino || (attivo ? provino = strato(4, 4) : null); } };
})();
