// Modalità locale (senza server di gioco): service worker per l'uso offline e aggiornamento durante la splash screen.
// In modalità server (PC, Electron) il service worker NON viene registrato e se ne eventualmente rimasto uno viene tolto.
import { h, toast } from './util.js';

const haSw = 'serviceWorker' in navigator;

/** Modalità server: elimina un eventuale service worker (e le sue cache) lasciato da una prova in modalità locale sulla stessa origine. */
export async function pulisciSw() {
  if (!haSw || !window.caches) return;
  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(regs.map(r => r.unregister()));
    for (const k of await caches.keys()) if (k.startsWith('4ad-')) await caches.delete(k);
  } catch { /* ok */ }
}

const attesa = ms => new Promise(r => setTimeout(r, ms));
let ricarica = false;
const ricaricaUnaVolta = () => { if (!ricarica) { ricarica = true; location.reload(); } };

/**
 * Modalità locale, durante la splash screen: registra sw.js (percorso relativo, vale anche in sottocartella), cerca una versione nuova
 * e, se c'è, la scarica mostrando l'avanzamento e la applica ricaricando la pagina. Restituisce true se la pagina sta per ricaricarsi.
 * Senza connessione, o se l'utente sceglie di continuare, parte la versione già in uso: l'aggiornamento si applica al prossimo avvio.
 */
export async function controllaAggiornamenti({ progresso, azione }) {
  if (!haSw) return false;
  // Se l'app è già installata non si aspetta register(): il browser mette in coda la richiesta dietro a un eventuale download
  // della versione nuova partito da solo all'apertura, e la splash resterebbe ferma senza avanzamento fino alla fine.
  let reg = navigator.serviceWorker.controller ? await navigator.serviceWorker.getRegistration().catch(() => null) : null;
  if (reg) navigator.serviceWorker.register('sw.js').catch(() => {});
  else {
    try { reg = await navigator.serviceWorker.register('sw.js'); } catch (e) { console.warn('service worker', e); return false; }
  }
  navigator.serviceWorker.addEventListener('controllerchange', ricaricaUnaVolta);
  avvisaDopo(reg);
  if (!navigator.serviceWorker.controller) return false;   // prima installazione: l'app si salva per l'offline in background
  progresso(0.06, 'Cerco aggiornamenti…');
  if (!reg.waiting && !reg.installing) {
    await Promise.race([reg.update().catch(() => {}), attesa(6000), new Promise(r => reg.addEventListener('updatefound', r, { once: true }))]);
  }
  const nuovo = reg.waiting || reg.installing;
  if (!nuovo) { progresso(0.12, navigator.onLine === false ? 'Senza connessione: avvio la versione salvata' : 'Nessun aggiornamento'); return false; }

  // il nuovo service worker scarica i file e manda l'avanzamento (vedi sw.js)
  const suMessaggio = ev => {
    const d = ev.data; if (d?.tipo !== 'aggiornamento' || !d.totale) return;
    progresso(0.08 + 0.85 * d.fatti / d.totale, `Scarico la versione ${String(d.build).split('-')[0]}… ${d.fatti} di ${d.totale} file`);
  };
  navigator.serviceWorker.addEventListener('message', suMessaggio);
  progresso(0.08, 'Scarico l’aggiornamento…');
  let saltato = false;
  const tSalta = setTimeout(() => azione('Continua senza aggiornare', () => { saltato = true; }), 10000);
  const esito = await new Promise(res => {
    const guarda = () => { if (nuovo.state === 'installed' || nuovo.state === 'activated') res('pronto'); else if (nuovo.state === 'redundant') res('fallito'); };
    nuovo.addEventListener('statechange', guarda); guarda();
    const t = setInterval(() => { if (saltato) { clearInterval(t); res('saltato'); } }, 200);
  });
  clearTimeout(tSalta); azione(); navigator.serviceWorker.removeEventListener('message', suMessaggio);
  if (esito !== 'pronto') { progresso(0.12, esito === 'saltato' ? 'Aggiornamento rimandato al prossimo avvio' : 'Aggiornamento non riuscito: avvio la versione salvata'); return false; }
  progresso(0.96, 'Applico l’aggiornamento…');
  nuovo.postMessage('skipWaiting');
  setTimeout(ricaricaUnaVolta, 4000);   // se il cambio di versione non arriva, si ricarica comunque
  return true;
}

/** Versione nuova trovata mentre si gioca: si propone di ricaricare (senza interrompere la partita). */
function avvisaDopo(reg) {
  reg.addEventListener('updatefound', () => {
    const nuovo = reg.installing;
    nuovo?.addEventListener('statechange', () => {
      if (nuovo.state !== 'installed' || !navigator.serviceWorker.controller || !document.body.classList.contains('pronto')) return;
      const barra = h('div', { class: 'toast warn', style: 'pointer-events:auto' }, 'Aggiornamento disponibile, ricarica. ',
        h('button', { onclick: () => nuovo.postMessage('skipWaiting') }, 'Ricarica'));
      let box = document.getElementById('toasts');
      if (!box) { box = h('div', { id: 'toasts' }); document.body.append(box); }
      box.append(barra);
    });
  });
}

export function avvisoLocale() { toast('Salvataggio sul dispositivo (memoria del browser)'); }
