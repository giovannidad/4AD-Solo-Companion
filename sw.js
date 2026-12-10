// Service worker (solo modalità locale / PWA): app disponibile offline. Non viene mai registrato quando c'è il server di gioco.
// Cache versionata: il valore di BUILD è sostituito da tools/prepara-statico.js con versione + impronta dei file.
// Strategia: cache first con aggiornamento in background. Una nuova versione si installa (tutta o niente) mandando l'avanzamento alla pagina e
// si attiva quando la pagina lo chiede (all'avvio, dalla splash screen, oppure con «Ricarica» se è arrivata durante la partita).
const BUILD = '1.24.3-56ccbb3c';
const CACHE = '4ad-' + BUILD;
const BASE = ['./', 'index.html', 'manifest.webmanifest', 'css/style.css', 'js/main.js',
  'vendor/three/three.module.min.js', 'vendor/cannon-es/cannon-es.js', 'icone/icona-192.png', 'icone/icona-512.png'];
const url = p => new URL(p, self.registration.scope).href;
const INDEX = url('index.html');

// avanzamento del download, per la barra della splash screen (pwa.js)
async function avanzamento(fatti, totale) {
  for (const cl of await self.clients.matchAll({ includeUncontrolled: true, type: 'window' })) cl.postMessage({ tipo: 'aggiornamento', build: BUILD, fatti, totale });
}
async function precarica() {
  const c = await caches.open(CACHE);
  let altri = [];
  try { const r = await fetch(url('elenco-file.json'), { cache: 'no-store' }); if (r.ok) altri = ((await r.json()).file || []).filter(p => !BASE.includes(p)); } catch { /* nessun elenco: si impara a mano a mano */ }
  const totale = BASE.length + altri.length; let fatti = 0;
  avanzamento(0, totale);
  await c.addAll(BASE.map(p => new Request(url(p), { cache: 'reload' })));   // indispensabili: se mancano l'installazione fallisce
  fatti = BASE.length; avanzamento(fatti, totale);
  // Tutti i file servono per l'uso offline: ciascuno si riprova una volta e, se ne manca anche uno (connessione caduta a metà),
  // l'installazione fallisce. Così resta attiva la versione precedente, completa, e l'aggiornamento si ritenta al prossimo avvio.
  const prendi = p => c.add(new Request(url(p), { cache: 'reload' }));
  let mancanti = 0;
  await Promise.all(altri.map(p => prendi(p).catch(() => prendi(p)).catch(() => { mancanti++; })
    .then(() => { fatti++; if (fatti % 8 === 0 || fatti === totale) avanzamento(fatti, totale); })));
  if (mancanti) { await caches.delete(CACHE); throw new Error(`aggiornamento incompleto: ${mancanti} file non scaricati`); }
}
self.addEventListener('install', e => e.waitUntil(precarica()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('4ad-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); });

async function rispondi(req) {
  const c = await caches.open(CACHE);
  const chiave = req.mode === 'navigate' ? INDEX : req;
  const salvata = await c.match(chiave, { ignoreSearch: true });
  const rete = fetch(req.mode === 'navigate' ? INDEX : req.url, { cache: 'no-cache' }).then(r => { if (r.ok && r.status === 200) c.put(chiave, r.clone()); return r; });
  if (salvata) { rete.catch(() => {}); return salvata; }   // aggiornamento in background, risposta subito dalla cache
  return rete;
}
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== self.location.origin || u.pathname.includes('/api/')) return;
  if (u.pathname.endsWith('/sw.js') || u.pathname.endsWith('/elenco-file.json') || u.pathname.endsWith('/versione.json')) return;
  e.respondWith(rispondi(r).catch(() => Response.error()));
});
