// Impronta del «guscio» dell'app desktop: i file che un aggiornamento scaricato dal sito NON può sostituire
// (la cartella electron/, il server e la cooperativa). Se l'impronta pubblicata coincide con quella dell'app installata,
// il nuovo contenuto del gioco (public/, assets/, regole) si può applicare da solo; altrimenti serve il pacchetto nuovo.
// La usano sia tools/prepara-statico.js (che la scrive in versione.json) sia l'app desktop.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function impronta(root) {
  const el = fs.readdirSync(path.join(root, 'electron')).filter(f => !f.startsWith('.')).sort().map(f => `electron/${f}`);
  const h = crypto.createHash('sha1');
  // senza i ritorni a capo «\r»: su Windows git può scrivere i file con CRLF, ma il contenuto è lo stesso
  for (const rel of [...el, 'server.js', 'coop.js']) { h.update(rel); h.update(fs.readFileSync(path.join(root, rel), 'utf8').replace(/\r/g, '')); }
  return h.digest('hex').slice(0, 12);
}
module.exports = { impronta };
