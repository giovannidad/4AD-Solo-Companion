// Splash screen dell'avvio (#loading in index.html): logo, barra di avanzamento e messaggio. Resta sopra il tavolo finché il gioco non è pronto.
const el = id => document.getElementById(id);

/** Porta la barra a `frazione` (0-1) e, se c'è, mostra il testo. */
export function progresso(frazione, testo) {
  const b = el('loadingBarra'); if (b) b.style.width = `${Math.round(Math.max(0, Math.min(1, frazione)) * 100)}%`;
  if (testo && el('loadingTesto')) el('loadingTesto').textContent = testo;
}
/** Mostra un pulsante sotto la barra (uno solo alla volta); senza argomenti lo toglie. */
export function azione(testo, fn) {
  const box = el('loadingAzioni'); if (!box) return;
  box.replaceChildren();
  if (testo) { const b = document.createElement('button'); b.textContent = testo; b.onclick = fn; box.append(b); }
}
export function errore(testo) { el('loading')?.classList.add('errore'); progresso(1, testo); }
/** Chiude la splash con una dissolvenza. */
export function chiudi() {
  const l = el('loading'); if (!l) return;
  progresso(1); l.classList.add('via'); setTimeout(() => l.remove(), 350);
}
