// ===== PREPARAZIONE: quello che serve alla scheda grafica si prepara prima, non a partita iniziata =====
// La prima volta che un materiale compare sullo schermo il telefono deve compilarne lo shader, caricarne geometrie e
// texture e montare la "pipeline": da qualche decina di millisecondi a mezzo secondo, tutti a gioco fermo.
// Qui lo si fa in anticipo e a piccoli passi, mentre si sceglie l'arena o si legge "Entrano in...":
//   1. compila()  consegna tutti gli shader insieme, senza aspettarli: il browser li lavora in parallelo;
//   2. attendi()  chiede ogni tanto se hanno finito;
//   3. comparse() disegna ogni oggetto una volta, anche quelli nascosti, su un francobollo che nessuno vede.
// Se qualcosa non va si gioca lo stesso: Three.js preparera' il pezzo mancante quando serve, come ha sempre fatto.
SB.preparazione = (function () {
  const FERMA = {}, FETTA = 7, ALLA_VOLTA = 20, PAZIENZA = 9000;      // millisecondi di lavoro per passo, oggetti per passo, attesa massima
  let R = null, gl = null, parallela = null;
  const fatti = new WeakMap();                                        // oggetto -> versione del materiale gia' preparata

  function avvia(renderer) {
    R = renderer; gl = R.getContext(); parallela = gl.getExtension('KHR_parallel_shader_compile');
    R.debug.checkShaderErrors = false;                                // rileggere gli errori obbliga ad aspettare ogni shader, uno per uno
  }

  const respiro = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms || 0); }); };
  const materiali = function (o) { return Array.isArray(o.material) ? o.material : [o.material]; };
  const versione = function (o) { return materiali(o).reduce(function (n, m) { return n + m.version + 1; }, 0); };
  // Per il tempo di f gli oggetti sono tutti visibili e senza figli, poi tornano com'erano. (Una copia fatta con Object.create
  // sembra piu' pulita, ma rende l'originale molto piu' lento da leggere, e per sempre: il gioco ne risentirebbe a ogni fotogramma)
  const NESSUNO = [];
  function inMostra(lista, f) {
    const prima = lista.map(function (o) { return [o.visible, o.frustumCulled, o.children]; });
    lista.forEach(function (o) { o.visible = true; o.frustumCulled = false; o.children = NESSUNO; });
    try { f(); } finally { lista.forEach(function (o, i) { o.visible = prima[i][0]; o.frustumCulled = prima[i][1]; o.children = prima[i][2]; }); }
  }

  function daFare(radici) {
    const L = []; radici.forEach(function (r) { if (r) r.traverse(function (o) { if (o.material && o.geometry && fatti.get(o) !== versione(o)) L.push(o); }); }); return L;
  }

  // Three.js, appena creato un programma, ne chiede gli "uniform": la domanda blocca tutto finche' lo shader non e' pronto.
  // Per il tempo di questa funzione la domanda viene interrotta: il programma resta registrato e verra' completato al primo uso.
  function compila(scena, camera, lista) {
    const fine = performance.now() + FETTA; let i = 0;
    scena.traverse = function (f) { while (i < lista.length && performance.now() < fine) { const o = lista[i++], suo = o.material; try { materiali(o).forEach(function (m) { o.material = m; try { f(o); } catch (e) { if (e !== FERMA) throw e; } }); } finally { o.material = suo; } } };
    gl.getProgramParameter = function (p, che) { if (che === gl.ACTIVE_UNIFORMS) throw FERMA; return WebGL2RenderingContext.prototype.getProgramParameter.call(gl, p, che); };
    try { R.compile(scena, camera); } finally { delete scena.traverse; delete gl.getProgramParameter; }
    return lista.slice(i);
  }

  function attendi(entro) {
    const pronti = !parallela || R.info.programs.every(function (p) { return !p.program || p.pronto9 || (p.pronto9 = gl.getProgramParameter(p.program, parallela.COMPLETION_STATUS_KHR)); });
    return pronti || performance.now() > entro ? Promise.resolve() : respiro(30).then(function () { return attendi(entro); });
  }

  // disegna gli oggetti della lista con le luci vere della scena (il numero di luci fa parte dello shader), ombre comprese
  function comparse(scena, camera, lista, dove) {
    const figli = scena.children, auto = scena.autoUpdate, prima = R.getRenderTarget();
    scena.children = figli.filter(function (o) { return o.isLight; }).concat(lista); scena.autoUpdate = false;
    try { R.setRenderTarget(dove); inMostra(lista, function () { R.render(scena, camera); }); } finally { scena.children = figli; scena.autoUpdate = auto; R.setRenderTarget(prima); }
    lista.forEach(function (o) { fatti.set(o, versione(o)); });
  }

  // la tela ha un formato di pixel suo, e la vetrina ci disegna direttamente: qui si prova un lottatore in un solo pixel.
  // Va chiamata dentro un fotogramma, prima di pulire la tela
  function provaSullaTela(scena, camera, radice) {
    const lista = []; radice.traverse(function (o) { if (o.material && o.geometry) lista.push(o); });
    R.setScissor(0, 0, 1, 1); R.setScissorTest(true); try { comparse(scena, camera, lista, null); } catch (e) { console.warn('[preparazione]', e); } R.setScissorTest(false);
  }

  // aspetta che la scheda grafica abbia davvero smaltito il lavoro consegnato
  function smaltito(entro) {
    if (!gl.fenceSync) return Promise.resolve();
    const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
    const guarda = function () { return !s || gl.getSyncParameter(s, gl.SYNC_STATUS) === gl.SIGNALED || performance.now() > entro ? gl.deleteSync(s) : respiro(12).then(guarda); };
    return respiro(4).then(guarda);
  }

  // Prepara tutto quello che sta sotto le radici. "vale" dice se il lavoro serve ancora: se risponde no ci si ferma li'.
  // "piatta": il materiale verra' usato a tutto schermo, senza bordi da lisciare
  function prepara(scena, camera, radici, vale, piatta) {
    if (!R || !gl.fenceSync) return Promise.resolve();
    const entro = performance.now() + PAZIENZA, serve = function () { return !vale || vale(); }; let lista = daFare(radici); const tutti = lista;
    const consegna = function () { if (!serve()) return; lista = compila(scena, camera, lista); return lista.length ? respiro().then(consegna) : attendi(entro); };
    let i = 0; const mostra = function () { const dove = SB.schermo.prova(!piatta); if (!serve() || !dove) return; if (i >= tutti.length) return smaltito(entro); comparse(scena, camera, tutti.slice(i, i += ALLA_VOLTA), dove); return respiro().then(mostra); };
    return Promise.resolve().then(consegna).then(mostra).catch(function (e) { console.warn('[preparazione]', e); });
  }

  return { avvia: avvia, prepara: prepara, provaSullaTela: provaSullaTela, respiro: respiro };
})();
