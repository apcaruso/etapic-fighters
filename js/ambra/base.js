// ===== AMBRA: i pezzi in comune del ragazzo e della bici, presi dal gioco "Ambra" (AMBERBOUND) =====
// Da qui nascono i corpi di tutti i lottatori: ragazzo.js fa il corpo, sartoria.js i vestiti, bici.js la bicicletta,
// e js/grafica/corpi.js li trasforma in Genos, Herzeg e tutti gli altri. "(fase N)" nei commenti e' la fase di sviluppo di Ambra.
window.PZ = window.PZ || {};

// il giallo della felpa e della bici (preso dal videoclip: non cambiarlo)
PZ.CONFIG = { colori: { giallo: 0xe4ff1a } };

PZ.ps1 = (function () {
  // Valore casuale legato a un punto dello spazio: stesso punto = stesso valore (così la roccia non si spacca)
  function hash(x, y, z) {
    const s = Math.sin(Math.round(x * 100) * 12.9898 + Math.round(y * 100) * 78.233 + Math.round(z * 100) * 37.719) * 43758.5453;
    return s - Math.floor(s);
  }

  // Alone luminoso a fasce (usato per la luna e il lampione). r, g, b da 0 a 255
  function alone(r, g, b, fasce) {
    const lato = 128;
    const c = document.createElement('canvas');
    c.width = c.height = lato;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(lato, lato);
    for (let y = 0; y < lato; y++) {
      for (let x = 0; x < lato; x++) {
        const d = Math.hypot(x + 0.5 - lato / 2, y + 0.5 - lato / 2) / (lato / 2);
        let a = Math.max(0, 1 - d);
        a = a * a;                                       // (fase 130) sfumato: prima era a fasce ("fasce" non si usa più)
        const k = (y * lato + x) * 4;
        img.data[k] = r; img.data[k + 1] = g; img.data[k + 2] = b; img.data[k + 3] = Math.min(255, Math.floor(a * 255 + ((x * 7 + y * 13) % 16) / 16));
      }
    }
    ctx.putImageData(img, 0, 0);
    return new THREE.CanvasTexture(c);
  }

  return { hash: hash, alone: alone };
})();

// del motore grafico di AMBERBOUND qui serve solo sapere se c'e' WebGL 2
PZ.grafica={gl2:function(){return this._g},conosci:function(r){this._g=!!r.capabilities.isWebGL2},_g:false};

// ---------- (fase 133) di che cosa sono fatti i personaggi ----------
// PZ.materia(materiale, tipo) aggiunge a un materiale normale cio' che lo rende credibile, senza cambiarne forma e colori:
//   'stoffa'   trama di maglia (si vede solo da vicino) e un filo di luce sui bordi, come la peluria di una felpa
//   'pelle'    bordo di luce morbido
//   'vernice'  il telaio della bici: lucido, riflette il cielo e i lampioni
//   'metallo'  come la vernice, piu' freddo e deciso
// Sui telefoni senza WebGL 2 non fa niente: restano i materiali di prima.
PZ.camG = { value: new THREE.Vector3() };        // dov'e' la telecamera (la aggiorna vista.js a ogni disegno)
PZ.bordoM = { value: new THREE.Color(0.2, 0.15, 0.08) };        // il colore del filo di luce sui bordi
PZ.materia = function (m, tipo) {
  if (!m || !tipo || !PZ.grafica || !PZ.grafica.gl2()) return m;
  const prima = m.onBeforeCompile, chiave = m.customProgramCacheKey ? m.customProgramCacheKey() : '';
  m.userData.materia = tipo;
  m.extensions = Object.assign({}, m.extensions, { derivatives: true });
  const S = ['vec3 nM = cross(dFdx(vWM), dFdy(vWM)); float lM = dot(nM, nM); nM = lM > 1e-24 ? nM * inversesqrt(lM) : vec3(0.0, 1.0, 0.0); vec3 vM = normalize(uCamM - vWM); if (dot(nM, vM) < 0.0) nM = -nM; float boM = 1.0 - clamp(dot(nM, vM), 0.0, 1.0), suM = 0.35 + 0.65 * clamp(nM.y * 0.7 + 0.4, 0.0, 1.0);'];
  if (tipo === 'stoffa') {
    // maglia: righe a V sfalsate, che svaniscono con la distanza (da lontano sarebbero solo sfarfallio)
    S.push('#ifdef USE_MAP\n float vicM = 1.0 - smoothstep(1.4, 3.6, distance(uCamM, vWM)); if (vicM > 0.0) { vec2 kM = vUv * vec2(104.0, 84.0); float rM = abs(fract(kM.x) - 0.5) * 2.0; float mM = 0.5 + 0.5 * sin((kM.y + rM * 0.55) * 6.2832); gl_FragColor.rgb *= 1.0 + vicM * (0.34 * mM * (1.0 - 0.5 * rM) - 0.17); }\n#endif');
    S.push('gl_FragColor.rgb += uBordoM * suM * (0.95 * pow(boM, 4.5) + 0.03 * boM);');
  } else if (tipo === 'pelle') S.push('gl_FragColor.rgb += uBordoM * suM * 0.4 * pow(boM, 3.0);');
  else {
    // riflesso semplice: chiaro in alto, scuro in basso, e la striscia di luce che corre sui tubi
    S.push('vec3 rM = reflect(-vM, nM); float ciM = smoothstep(-0.2, 0.9, rM.y), stM = pow(clamp(dot(rM, normalize(vec3(-0.3, 0.8, -0.45))), 0.0, 1.0), 24.0); gl_FragColor.rgb += uBordoM * (ciM * (0.10 + 0.5 * pow(boM, 3.0)) + ' + (tipo === 'metallo' ? '2.2' : '1.5') + ' * stM);');
  }
  m.onBeforeCompile = function (sh, r) {
    if (prima) prima.call(this, sh, r);
    sh.uniforms.uCamM = PZ.camG; sh.uniforms.uBordoM = PZ.bordoM;
    sh.vertexShader = 'varying vec3 vWM; varying vec3 vLM;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvLM = transformed; { vec4 pM = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n pM = instanceMatrix * pM;\n#endif\n vWM = (modelMatrix * pM).xyz; }');
    sh.fragmentShader = 'uniform vec3 uCamM, uBordoM; varying vec3 vWM; varying vec3 vLM;\n' + 
      sh.fragmentShader.replace('#include <fog_fragment>', S.join('\n') + '\n#include <fog_fragment>');
  };
  m.customProgramCacheKey = function () { return chiave + '|materia-' + tipo; };
  return m;
};
