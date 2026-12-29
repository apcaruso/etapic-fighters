// ===== VERSIONI: da lanciare prima di ogni pubblicazione =====
//   node strumenti/versioni.mjs
// Telefoni e browser tengono da parte i file gia' scaricati. Perche' prendano quelli nuovi, ogni indirizzo porta l'impronta
// del file ("?v=1a2b3c4d"): se il file cambia, cambia l'indirizzo. Questo programma riscrive le impronte in js/dati/risorse.js e
// in index.html, e SB.versione, che serve all'online: due telefoni giocano insieme solo se hanno la stessa.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';

const radice = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), mancanti = [];
const leggi = f => fs.readFileSync(path.join(radice, f));
const impronta = dati => crypto.createHash('md5').update(dati).digest('hex').slice(0, 8);
const conImpronta = f => { if (!fs.existsSync(path.join(radice, f))) { mancanti.push(f); return f; } return f + '?v=' + impronta(leggi(f)); };
function riscrivi(f, cambia) {
  const prima = leggi(f).toString('utf8'), dopo = cambia(prima); if (dopo === prima) { console.log('uguale  ', f); return; }
  fs.writeFileSync(path.join(radice, f), dopo); console.log('aggiornato', f);
}
// tutto il codice del gioco, in ordine: da qui nasce la versione per l'online
const codice = dir => fs.readdirSync(path.join(radice, dir), { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : 1)
  .flatMap(v => v.isDirectory() ? codice(dir + '/' + v.name) : v.name.endsWith('.js') ? [dir + '/' + v.name] : []);

const RISORSE = 'js/dati/risorse.js', VERSIONE = /SB\.versione = "\w*"/;
riscrivi(RISORSE, t => {
  t = t.replace(/"((?:immagini|audio)\/[^"?]+)(?:\?v=\w+)?"/g, (_, f) => '"' + conImpronta(f) + '"');
  if (!VERSIONE.test(t)) throw new Error('in ' + RISORSE + ' manca SB.versione');
  const tutto = codice('js').map(f => f === RISORSE ? t.replace(VERSIONE, '') : leggi(f).toString('utf8')).join('\n');
  return t.replace(VERSIONE, 'SB.versione = "' + impronta(tutto) + '"');
});
// per ultimo index.html: deve portare le impronte dei file gia' riscritti
riscrivi('index.html', t => t.replace(/(href|src)="((?:css|js|immagini)\/[^"?]+)(?:\?v=\w+)?"/g, (_, a, f) => a + '="' + conImpronta(f) + '"'));

if (mancanti.length) { console.error('File nominati che non ci sono:\n  ' + [...new Set(mancanti)].join('\n  ')); process.exitCode = 1; }
