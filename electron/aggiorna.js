// Aggiornamento del gioco all'avvio dell'app desktop (durante la splash screen).
// Il sito pubblicato (GitHub Pages) contiene la versione più recente del gioco: versione.json, elenco-file.json e tutti i file.
// - Se la versione pubblicata è più nuova e il «guscio» è lo stesso (vedi impronta.js), si scaricano i file in
//   <dati utente>/contenuti/<build>/, si controlla l'impronta SHA-1 di ognuno e il server li usa al posto di quelli del programma.
// - Se il guscio è cambiato serve il pacchetto nuovo: si propone di scaricarlo dalla pagina delle release.
// - Senza connessione, o se qualcosa va storto, si avvia la versione già installata. I salvataggi non vengono mai toccati.
const { app, net, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { impronta } = require('./impronta.js');

const SITO = (process.env.FAD_URL_AGGIORNAMENTI || 'https://giovannidad.github.io/4AD-Solo-Companion/').replace(/\/?$/, '/');
const PAGINA_RELEASE = 'https://github.com/giovannidad/4AD-Solo-Companion/releases/latest';
const RADICE = path.join(app.getPath('userData'), 'contenuti');
const ATTIVO = path.join(RADICE, 'attivo.json');
const IN_PARALLELO = 6;

/** Confronto fra versioni «1.22.1»: 1, 0 o -1. */
function confronta(a, b) {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return Math.sign(d); }
  return 0;
}
const leggiJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const sha1 = b => crypto.createHash('sha1').update(b).digest('hex');

async function scarica(url, ms = 20000) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await net.fetch(url, { signal: ctl.signal, cache: 'no-store' });
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    return Buffer.from(await r.arrayBuffer());
  } finally { clearTimeout(t); }
}

/** Aggiornamento già scaricato e ancora valido (più nuovo del programma installato e con lo stesso guscio), oppure null. */
function giaScaricato(guscio) {
  const a = leggiJson(ATTIVO);
  if (a && a.guscio === guscio && confronta(a.versione, app.getVersion()) > 0 && fs.existsSync(path.join(RADICE, a.cartella, 'index.html'))) return a;
  return null;
}
/** Toglie le cartelle che non servono più (aggiornamenti vecchi o scaricati a metà). */
function pulisci(tieni) {
  try { for (const d of fs.readdirSync(RADICE)) if (d !== 'attivo.json' && d !== tieni) fs.rmSync(path.join(RADICE, d), { recursive: true, force: true }); } catch { /* cartella assente */ }
}

/**
 * Controlla e applica l'aggiornamento. `ui` = { stato(frazione, testo), chiedi(versione) -> Promise<'scarica'|'dopo'>, inizio(), annullato() }.
 * Restituisce la cartella con il gioco da usare, oppure null per usare i file del programma.
 */
async function controlla(ui) {
  const guscio = impronta(path.join(__dirname, '..'));
  const att = giaScaricato(guscio);
  if (!att) { pulisci(null); fs.rmSync(ATTIVO, { force: true }); }
  const attuale = att ? att.versione : app.getVersion(), cartella = () => (att ? path.join(RADICE, att.cartella) : null);

  ui.stato(0.08, 'Cerco aggiornamenti…');
  let remoto;
  try { remoto = JSON.parse((await scarica(SITO + 'versione.json', 6000)).toString('utf8')); }
  catch { ui.stato(0.9, 'Nessuna connessione: avvio la versione installata'); return cartella(); }
  if (!remoto?.versione || confronta(remoto.versione, attuale) <= 0) { ui.stato(0.9, `Versione ${attuale}: è la più recente`); return cartella(); }
  if (remoto.guscio !== guscio) {   // cambia anche il programma: l'aggiornamento non si può applicare da qui
    ui.stato(0.9, `È uscita la versione ${remoto.versione}`);
    if (await ui.chiedi(remoto.versione) === 'scarica') shell.openExternal(PAGINA_RELEASE);
    return cartella();
  }

  const tmp = path.join(RADICE, `${remoto.build}.parziale`), dest = path.join(RADICE, remoto.build);
  try {
    ui.stato(0.1, `Scarico la versione ${remoto.versione}…`); ui.inizio();
    const elenco = JSON.parse((await scarica(SITO + 'elenco-file.json')).toString('utf8'));
    if (elenco.build !== remoto.build || !elenco.hash || !Array.isArray(elenco.file)) throw new Error('elenco dei file non valido');
    fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
    const coda = [...elenco.file]; let fatti = 0;
    const lavora = async () => {
      for (let rel; (rel = coda.shift()) !== undefined;) {
        if (ui.annullato()) throw new Error('annullato');
        const out = path.resolve(tmp, rel);
        if (!out.startsWith(tmp + path.sep) || !elenco.hash[rel]) throw new Error(`file non previsto: ${rel}`);
        const b = await scarica(SITO + rel.split('/').map(encodeURIComponent).join('/'));
        if (sha1(b) !== elenco.hash[rel]) throw new Error(`file danneggiato: ${rel}`);
        fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, b);
        fatti++; ui.stato(0.1 + 0.85 * fatti / elenco.file.length, `Scarico la versione ${remoto.versione}… ${fatti} di ${elenco.file.length} file`);
      }
    };
    await Promise.all(Array.from({ length: IN_PARALLELO }, lavora));
    fs.writeFileSync(path.join(tmp, 'versione.json'), JSON.stringify(remoto));
    fs.rmSync(dest, { recursive: true, force: true }); fs.renameSync(tmp, dest);
    fs.writeFileSync(ATTIVO, JSON.stringify({ versione: remoto.versione, build: remoto.build, guscio, cartella: remoto.build }));
    pulisci(remoto.build);
    ui.stato(0.97, `Aggiornato alla versione ${remoto.versione}`);
    return dest;
  } catch (e) {
    fs.rmSync(tmp, { recursive: true, force: true });
    if (!ui.annullato()) console.error('aggiornamento', e);
    ui.stato(0.9, ui.annullato() ? 'Aggiornamento rimandato al prossimo avvio' : 'Aggiornamento non riuscito: avvio la versione installata');
    return cartella();
  }
}

module.exports = { controlla, confronta };
