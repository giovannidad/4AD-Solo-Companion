// Sprite pixel art 24×24 disegnati da codice: eroi e mostri in stile fantasy classico.
// Ogni figura si compone con pochi colori piatti; poi si aggiungono in automatico luci, ombre e contorno scuro.
export const L = 24;

// ---------- colori ----------
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const hex = v => '#' + v.map(n => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')).join('');
const mix = (h, a, f) => { const x = rgb(h), y = rgb(a); return hex(x.map((n, i) => n + (y[i] - n) * f)); };
const chiaro = (h, f) => mix(h, '#ffffff', f), scuro = (h, f) => mix(h, '#10081a', f);

// ---------- tela ----------
class Tela {
  constructor() { this.c = new Array(L * L).fill(null); this.id = new Array(L * L).fill(0); this.n = 0; this.det = []; }
  parte() { return ++this.n; }
  px(x, y, c, id) { if (x >= 0 && y >= 0 && x < L && y < L && c) { this.c[y * L + x] = c; this.id[y * L + x] = id ?? this.n; } }
  rect(x, y, w, h, c, id) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, c, id); }
  ell(cx, cy, rx, ry, c, id) { for (let j = Math.floor(cy - ry); j <= Math.ceil(cy + ry); j++) for (let i = Math.floor(cx - rx); i <= Math.ceil(cx + rx); i++) if (((i - cx) / (rx + .35)) ** 2 + ((j - cy) / (ry + .35)) ** 2 <= 1) this.px(i, j, c, id); }
  linea(x0, y0, x1, y1, c, id) { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let i = 0; i <= n; i++) this.px(Math.round(x0 + (x1 - x0) * i / (n || 1)), Math.round(y0 + (y1 - y0) * i / (n || 1)), c, id); }
  fine(x, y, c) { this.det.push([x, y, c]); }
  tri(x0, y0, x1, y1, x2, y2, c, id) {
    const area = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (cx - ax) * (by - ay), A = area(x0, y0, x1, y1, x2, y2);
    for (let j = 0; j < L; j++) for (let i = 0; i < L; i++) { const a = area(x1, y1, x2, y2, i, j) / A, b = area(x2, y2, x0, y0, i, j) / A, d = area(x0, y0, x1, y1, i, j) / A; if (a >= -.04 && b >= -.04 && d >= -.04) this.px(i, j, c, id); }
  }
  /** Figura da una griglia di caratteri: `pal` associa ogni carattere a un colore, lo spazio e il punto sono vuoti. */
  griglia(righe, pal, ox = 0, oy = 0) {
    righe.forEach((r, j) => [...r].forEach((ch, i) => { if (ch === ' ' || ch === '.') return; const c = pal[ch]; if (!c) return; if (ch === ch.toUpperCase() && ch !== ch.toLowerCase() && pal._fine?.includes(ch)) this.fine(ox + i, oy + j, c); else this.px(ox + i, oy + j, c, 1 + (pal._parti?.[ch] ?? 0)); }));
  }
  specchia() { const t = new Tela(); for (let y = 0; y < L; y++) for (let x = 0; x < L; x++) { t.c[y * L + L - 1 - x] = this.c[y * L + x]; t.id[y * L + L - 1 - x] = this.id[y * L + x]; } t.det = this.det.map(([x, y, c]) => [L - 1 - x, y, c]); return t; }
  /** Luci e ombre dai bordi tra parti, poi contorno scuro attorno alla sagoma. */
  rifinisci({ contorno = true, ombre = true } = {}) {
    const o = this.c.slice(), idn = this.id, at = (x, y) => (x < 0 || y < 0 || x >= L || y >= L) ? 0 : (o[y * L + x] ? idn[y * L + x] : 0);
    if (ombre) for (let y = 0; y < L; y++) for (let x = 0; x < L; x++) {
      const k = y * L + x, c = o[k]; if (!c) continue; const q = idn[k]; let r = c;
      if (at(x, y - 1) !== q) r = chiaro(r, .24); else if (at(x, y + 1) !== q) r = scuro(r, .3);
      if (at(x - 1, y) !== q) r = chiaro(r, .08); else if (at(x + 1, y) !== q) r = scuro(r, .16);
      this.c[k] = r;
    }
    for (const [x, y, c] of this.det) if (x >= 0 && y >= 0 && x < L && y < L) this.c[y * L + x] = c;
    if (contorno) {
      const base = this.c.slice();
      for (let y = 0; y < L; y++) for (let x = 0; x < L; x++) {
        if (base[y * L + x]) continue;
        const vic = [[0, 1], [0, -1], [-1, 0], [1, 0]].map(([dx, dy]) => (x + dx < 0 || y + dy < 0 || x + dx >= L || y + dy >= L) ? null : base[(y + dy) * L + x + dx]).find(Boolean);
        if (vic) this.c[y * L + x] = scuro(vic, .62);
      }
    }
    return this;
  }
  disegna(g, x, y, s = 1) { for (let j = 0; j < L; j++) for (let i = 0; i < L; i++) { const c = this.c[j * L + i]; if (c) { g.fillStyle = c; g.fillRect(x + i * s, y + j * s, s, s); } } }
  canvas(s = 1) { const cv = document.createElement('canvas'); cv.width = cv.height = L * s; this.disegna(cv.getContext('2d'), 0, 0, s); return cv; }
}

// ---------- umanoide ----------
/** Corpo frontale parametrico. Opzioni principali: r (altezza ridotta), w (larghezza in più), pelle, capelli, veste, pantaloni, stivali… */
let CTX = { vista: 'fronte', passo: 0 };   // vista (fronte|dietro|lato) e fase del passo (0 fermo, 1 e 2 falcate)
function umano(o) {
  const V = o.vista || CTX.vista, ps = o.passo ?? CTX.passo, lato = V === 'lato', dietro = V === 'dietro';
  const t = new Tela(), r = o.r || 0, w = o.w || 0, P = o.pelle || '#e6b78e';
  const hy = 3 + r, ty = 10 + r, tH = r ? 4 : 6, ly = ty + tH, lH = 21 - ly + 1;
  const bw = lato ? 6 + w : 8 + 2 * w, bx = lato ? 12 - Math.ceil(bw / 2) : 8 - w;   // busto
  const lung = o.bracciaLunghe ? 2 : 0;
  // mantello dietro
  if (o.mantello && !dietro) { t.parte(); t.rect(bx - 1, ty, bw + 2, tH + (o.abito === 'veste' ? 7 : 6), o.mantello); }
  // gambe
  t.parte();
  const stiv = o.stivali || '#3a2a20', pant = o.pantaloni || '#4a3f58', sp = lato ? (ps === 0 ? 0 : 2) : 0, c0 = bx + Math.floor(bw / 2) - 1;
  const alz = k => (!lato && ((ps === 1 && k === 0) || (ps === 2 && k === 1))) ? 1 : 0;   // gamba sollevata nella vista frontale
  if (lato) {
    const fw = ps === 2 ? -sp : sp;                    // verso cui va la gamba davanti
    if (o.abito === 'veste') { t.rect(bx, ly, bw, lH - 1, o.veste); t.rect(c0 - fw, 20, 3, 2, scuro(stiv, .2)); t.parte(); t.rect(c0 + fw, 21, 3, 1, stiv); }
    else { t.rect(c0 - fw, ly, 3, lH - (sp ? 1 : 0), scuro(pant, .2)); t.rect(c0 - fw, 20 - (sp ? 1 : 0), 3, 2, scuro(stiv, .2)); t.parte(); t.rect(c0 + fw, ly, 3, lH, pant); t.parte(); t.rect(c0 + fw, 20, 3, 2, stiv); }
    if (o.piediGrossi) t.rect(c0 + fw + 3, 20, 2, 2, o.pelle || P);
  } else if (o.abito === 'veste') { t.rect(bx, ly, bw, lH - 1, o.veste); t.rect(bx + 1, 21 - alz(0), 3, 1, stiv); t.rect(bx + bw - 4, 21 - alz(1), 3, 1, stiv); }
  else {
    const gw = 3 + (w ? 1 : 0), xl = 12 - gw - (w ? 1 : 0), xr = 12 + (w ? 1 : 0);
    t.rect(xl, ly, gw, lH - alz(0), pant); t.parte(); t.rect(xr, ly, gw, lH - alz(1), pant);
    t.parte(); t.rect(xl, 20 - alz(0), gw, 2, stiv); t.parte(); t.rect(xr, 20 - alz(1), gw, 2, stiv);
    if (o.piediGrossi) { t.rect(xl - 2, 20 - alz(0), 2, 2, o.pelle || P); t.rect(xr + gw, 20 - alz(1), 2, 2, o.pelle || P); }
  }
  // busto
  t.parte();
  if (o.abito === 'nudo') { t.rect(bx, ty, bw, tH, P); t.rect(bx, ty + 1, bw, 1, scuro(P, .12)); }
  else t.rect(bx, ty, bw, tH + (o.abito === 'veste' ? 0 : 0), o.veste || '#8a5a3a');
  if (o.abito === 'armatura') { t.parte(); t.rect(bx, ty, bw, 3, o.metallo || '#98a2b6'); t.rect(bx - 1, ty, 2, 2, o.metallo || '#98a2b6'); t.rect(bx + bw - 1, ty, 2, 2, o.metallo || '#98a2b6'); }
  if (o.cintura) { t.parte(); t.rect(bx, ly - 1, bw, 1, o.cintura); t.fine(12, ly - 1, o.fibbia || '#e8c850'); }
  if (o.simbolo && !dietro && !lato) t.fine(12, ty + 2, o.simbolo), t.fine(11, ty + 3, o.simbolo), t.fine(12, ty + 3, o.simbolo), t.fine(13, ty + 3, o.simbolo), t.fine(12, ty + 4, o.simbolo);
  if (o.bendaggi) for (let j = ty; j < ty + tH; j += 2) t.rect(bx, j, bw, 1, o.bendaggi);
  if (o.costole) { for (let j = ty + 1; j < ty + tH; j += 2) t.rect(bx + 1, j, bw - 2, 1, o.costole); }
  if (o.mantello && dietro) { t.parte(); t.rect(bx - 1, ty, bw + 2, tH + 4, o.mantello); }
  // braccia
  const ac = o.maniche || (o.abito === 'nudo' ? P : o.veste || '#8a5a3a'), ad = ps === 1 ? 1 : ps === 2 ? -1 : 0;
  let armX = 0;
  if (lato) {
    armX = bx + Math.floor(bw / 2) - 1 + ad; t.parte(); t.rect(armX, ty, 2, tH + 1 + lung, ac); t.parte(); t.rect(armX, ty + tH + 1 + lung, 2, 2, o.mani || P);
  } else {
    t.parte(); t.rect(bx - 2, ty + ad, 2, tH + 1 + lung, ac); t.parte(); t.rect(bx + bw, ty, 2, tH + 1 + lung, ac);
    t.parte(); t.rect(bx - 2, ty + tH + 1 + lung + ad, 2, 2, o.mani || P); t.parte(); t.rect(bx + bw, ty + tH + 1 + lung, 2, 2, o.mani || P);
  }
  // testa
  t.parte(); t.rect(9, hy, 6, 1, P); t.rect(8, hy + 1, 8, 5, P); t.rect(9, hy + 6, 6, 1, P); if (lato) t.px(16, hy + 3, P);
  if (o.orecchie) {
    const lung2 = o.orecchie === 'elfo' ? 3 : o.orecchie === 'goblin' ? 4 : 2;
    t.parte(); for (let i = 0; i < lung2; i++) { t.px(7 - i, hy + 3 - (i > 1 ? 1 : 0), P); t.px(7 - i, hy + 4, P); if (!lato) { t.px(16 + i, hy + 3 - (i > 1 ? 1 : 0), P); t.px(16 + i, hy + 4, P); } }
  }
  // capelli
  const C = o.capelli;
  if (C && !o.elmo && !o.cappuccio) {
    t.parte(); t.rect(8, hy - 1, 8, 2, C); t.rect(7, hy, 1, 4, C); if (!lato) t.rect(16, hy, 1, 4, C);
    if (dietro) t.rect(8, hy + 1, 8, 5, C); else if (lato) t.rect(8, hy + 1, 4, 4, C);
    if (o.lunghi) { if (dietro) t.rect(7, hy + 4, 10, 6, C); else if (lato) t.rect(7, hy + 4, 3, 6, C); else { t.rect(7, hy + 4, 2, 6, C); t.rect(15, hy + 4, 2, 6, C); } }
    if (o.ricci) { t.px(7, hy - 1, C); t.px(16, hy - 1, C); t.px(9, hy - 2, C); t.px(12, hy - 2, C); t.px(14, hy - 2, C); }
    if (o.cresta) { t.rect(11, hy - 3, 2, 3, C); }
  }
  // viso
  const occhi = o.occhi || '#2a1c20';
  const occ = (c, dy = 0) => { if (dietro) return; if (lato) t.fine(13, hy + 3 + dy, c); else { t.fine(10, hy + 3 + dy, c); t.fine(13, hy + 3 + dy, c); } };
  occ(occhi); if (o.occhiGrandi) occ(occhi, -1);
  if (!dietro) {
    const mx = lato ? 14 : 12;
    if (o.bocca !== false) t.fine(mx, hy + 5, o.zanne ? '#f4f0e0' : scuro(P, .35));
    if (o.zanne) { if (lato) t.fine(13, hy + 5, '#f4f0e0'); else { t.fine(10, hy + 5, '#f4f0e0'); t.fine(14, hy + 5, '#f4f0e0'); } }
    if (o.barba) { t.parte(); if (lato) t.rect(11, hy + 5, 5, 2 + (o.barbaLunga ? 3 : 0), o.barba); else { t.rect(9, hy + 5, 6, 2 + (o.barbaLunga ? 3 : 0), o.barba); t.rect(8, hy + 4, 1, 2, o.barba); t.rect(15, hy + 4, 1, 2, o.barba); t.fine(11, hy + 5, scuro(o.barba, .4)); } }
    if (o.maschera) { t.parte(); if (lato) t.rect(11, hy + 4, 5, 3, o.maschera); else t.rect(8, hy + 4, 8, 3, o.maschera); }
  }
  // copricapi
  const E = o.elmo, M = o.metallo || '#98a2b6';
  if (E === 'piumato' || E === 'semplice' || E === 'cornato' || E === 'nano') {
    t.parte(); t.rect(8, hy - 1, 8, 4, M); t.rect(7, hy, 1, 4, M); t.rect(16, hy, 1, 4, M); t.rect(11, hy + 3, 2, 3, scuro(M, .15));
    if (E === 'piumato') { t.parte(); t.rect(11, hy - 4, 2, 3, o.piuma || '#c23a3a'); t.px(13, hy - 3, o.piuma || '#c23a3a'); t.px(10, hy - 3, o.piuma || '#c23a3a'); }
    if (E === 'cornato' || E === 'nano') { t.parte(); const cr = o.corna || '#efe6c8'; t.rect(6, hy - 1, 2, 1, cr); t.rect(5, hy - 2, 1, 2, cr); t.px(4, hy - 3, cr); t.rect(16, hy - 1, 2, 1, cr); t.rect(18, hy - 2, 1, 2, cr); t.px(19, hy - 3, cr); }
    occ(occhi);
  }
  if (E === 'cappuccio') {
    t.parte(); t.rect(7, hy - 1, 10, 3, o.cappuccioColore); t.rect(7, hy, 2, 7, o.cappuccioColore); t.rect(15, hy, 2, 7, o.cappuccioColore); t.rect(8, hy - 2, 8, 1, o.cappuccioColore);
    t.rect(6, hy + 6, 12, 2, o.cappuccioColore);
    occ(o.occhi || '#f0f0f0');
  }
  if (E === 'cappello') {
    const cc = o.cappelloColore;
    t.parte(); t.rect(6, hy + 1, 12, 2, cc); t.rect(8, hy - 1, 8, 2, cc); t.rect(9, hy - 3, 6, 2, cc); t.rect(10, hy - 5, 4, 2, cc); t.rect(11, hy - 7, 3, 2, cc); t.px(14, hy - 8, cc);
    t.parte(); t.rect(8, hy, 8, 1, scuro(cc, .3));
    t.fine(11, hy - 3, '#f4d850'); t.fine(12, hy - 2, '#f4d850');
  }
  if (E === 'cuoio') { t.parte(); t.rect(8, hy - 1, 8, 3, o.cuoio || '#7a5a3a'); t.rect(7, hy, 1, 3, o.cuoio || '#7a5a3a'); t.rect(16, hy, 1, 3, o.cuoio || '#7a5a3a'); }
  if (E === 'fascia') { t.parte(); t.rect(8, hy + 1, 8, 1, o.fascia || '#a83a3a'); }
  if (E === 'corna') { t.parte(); const cr = o.corna || '#efe6c8'; t.rect(6, hy, 2, 1, cr); t.rect(5, hy - 1, 1, 2, cr); t.px(4, hy - 2, cr); t.rect(16, hy, 2, 1, cr); t.rect(18, hy - 1, 1, 2, cr); t.px(19, hy - 2, cr); }
  if (E === 'serpenti') { t.parte(); const sc = o.serpenti || '#4f9a3a'; for (const [x, y] of [[6, hy + 1], [5, hy + 3], [6, hy + 5], [17, hy + 1], [18, hy + 3], [17, hy + 5], [8, hy - 2], [11, hy - 3], [14, hy - 2]]) { t.rect(x, y, 2, 2, sc); } t.fine(6, hy + 1, '#e8d040'); t.fine(18, hy + 3, '#e8d040'); t.fine(11, hy - 3, '#e8d040'); }
  // equipaggiamento
  const AM = o.arma, ax = lato ? armX + 1 : bx + bw + 2;
  if (o.scudo && lato) { t.parte(); t.rect(bx + bw - 1, ty + 1, 3, 7, o.scudo); t.fine(bx + bw, ty + 4, o.scudoSimbolo || '#e8c850'); }
  else if (o.scudo) { t.parte(); t.rect(bx - 6, ty + 1, 5, 7, o.scudo); t.px(bx - 6, ty + 8, o.scudo); t.rect(bx - 5, ty + 2, 3, 5, chiaro(o.scudo, .1)); t.fine(bx - 4, ty + 4, o.scudoSimbolo || '#e8c850'); t.fine(bx - 4, ty + 3, o.scudoSimbolo || '#e8c850'); t.fine(bx - 4, ty + 5, o.scudoSimbolo || '#e8c850'); }
  const mano = ty + tH + 1 + lung;
  const L1 = (x0, y0, x1, y1, c) => { t.parte(); t.linea(x0, y0, x1, y1, c); };
  if (AM === 'spada') { t.parte(); t.rect(ax, mano - 10, 1, 9, '#dfe3ee'); t.rect(ax, mano - 11, 1, 1, '#ffffff'); t.rect(ax - 1, mano - 1, 3, 1, '#c9a43a'); t.rect(ax, mano, 1, 2, '#6a4a2a'); }
  if (AM === 'spadaCorta') { t.parte(); t.rect(ax, mano - 6, 1, 5, '#dfe3ee'); t.rect(ax - 1, mano - 1, 3, 1, '#c9a43a'); t.rect(ax, mano, 1, 1, '#6a4a2a'); }
  if (AM === 'mazza') { t.parte(); t.rect(ax, mano - 7, 1, 8, '#7a5a3a'); t.rect(ax - 1, mano - 10, 3, 4, '#c9ccd6'); t.fine(ax, mano - 9, '#f0f0f0'); }
  if (AM === 'clava') { t.parte(); t.rect(ax, mano - 6, 2, 7, '#8a6a44'); t.rect(ax - 1, mano - 10, 4, 5, '#8a6a44'); t.fine(ax, mano - 9, '#c8a878'); t.fine(ax + 1, mano - 7, '#c8a878'); }
  if (AM === 'bastone') { t.parte(); t.rect(ax, mano - 12, 1, 14, '#7a5a3a'); t.parte(); t.rect(ax - 1, mano - 15, 3, 3, o.gemma || '#6ad8ff'); t.fine(ax, mano - 14, '#ffffff'); }
  if (AM === 'bastoneTeschio') { t.parte(); t.rect(ax, mano - 11, 1, 13, '#5a3a2a'); t.parte(); t.rect(ax - 1, mano - 15, 3, 3, '#e8e2d0'); t.fine(ax - 1, mano - 14, '#20142a'); t.fine(ax + 1, mano - 14, '#20142a'); }
  if (AM === 'pugnale') { t.parte(); t.rect(ax, mano - 4, 1, 4, '#dfe3ee'); t.rect(ax - 1, mano, 3, 1, '#6a4a2a'); }
  if (AM === 'ascia') { t.parte(); t.rect(ax, mano - 10, 1, 12, '#6a4a2a'); t.parte(); t.rect(ax + 1, mano - 10, 3, 4, '#c9ccd6'); t.rect(ax + 2, mano - 11, 2, 1, '#c9ccd6'); t.fine(ax + 2, mano - 9, '#f0f0f0'); }
  if (AM === 'asciaDoppia') { t.parte(); t.rect(ax, mano - 10, 1, 12, '#6a4a2a'); t.parte(); t.rect(ax + 1, mano - 10, 3, 4, '#c9ccd6'); t.rect(ax - 3, mano - 10, 3, 4, '#c9ccd6'); t.fine(ax + 2, mano - 9, '#f0f0f0'); t.fine(ax - 2, mano - 9, '#f0f0f0'); }
  if (AM === 'arco') { t.parte(); t.linea(ax + 1, mano - 10, ax + 3, mano - 5, '#7a5a3a'); t.linea(ax + 3, mano - 5, ax + 1, mano, '#7a5a3a'); t.linea(ax + 1, mano - 10, ax + 1, mano, '#e8e2d0'); }
  if (AM === 'lancia') { t.parte(); t.rect(ax, mano - 14, 1, 16, '#7a5a3a'); t.rect(ax - 1, mano - 17, 3, 3, '#dfe3ee'); t.px(ax, mano - 18, '#ffffff'); }
  if (AM === 'osso') { t.parte(); t.rect(ax, mano - 8, 1, 8, '#e8e2d0'); t.rect(ax - 1, mano - 9, 3, 1, '#e8e2d0'); }
  if (AM === 'spadaRugginosa') { t.parte(); t.rect(ax, mano - 9, 1, 8, '#9a7a66'); t.rect(ax - 1, mano - 1, 3, 1, '#6a4a2a'); t.fine(ax, mano - 7, '#c8a28a'); }
  if (AM === 'asciaMinotauro') { t.parte(); t.rect(ax, mano - 10, 1, 12, '#6a4a2a'); t.parte(); t.rect(ax + 1, mano - 11, 4, 5, '#b9bdc8'); t.rect(ax - 3, mano - 11, 3, 5, '#b9bdc8'); }
  if (AM === 'orbo') { t.parte(); t.ell(ax, mano - 2, 2, 2, '#e2483a'); t.fine(ax - 1, mano - 3, '#ffd0a8'); }
  if (AM === 'fionda') { t.parte(); t.linea(ax, mano, ax + 2, mano - 5, '#8a6a44'); t.px(ax + 2, mano - 6, '#c8c8c8'); }
  return t;
}

// ---------- eroi (classi base) ----------
const EROI = {
  guerriero: () => umano({ abito: 'armatura', veste: '#a83a3a', metallo: '#9ca6b9', maniche: '#a83a3a', pelle: '#e8b890', capelli: '#5a3a22', elmo: 'piumato', piuma: '#d23a3a', cintura: '#5a3a22', pantaloni: '#4a4a62', stivali: '#3a2a20', arma: 'spada', scudo: '#3a5fb0', scudoSimbolo: '#e8c850', mani: '#9ca6b9' }),
  chierico: () => umano({ abito: 'veste', veste: '#ece8f6', maniche: '#ece8f6', pelle: '#ecc4a0', capelli: '#8a6a3a', cintura: '#e8c850', simbolo: '#e8c850', arma: 'mazza', stivali: '#7a5a3a', mantello: '#c8b24a' }),
  mago: () => umano({ abito: 'veste', veste: '#3f4fb8', maniche: '#3f4fb8', pelle: '#e8c4a0', capelli: '#e8e8f0', barba: '#eeeef4', barbaLunga: true, elmo: 'cappello', cappelloColore: '#4a3aa8', cintura: '#e8c850', arma: 'bastone', stivali: '#3a2a20', gemma: '#6ad8ff' }),
  furfante: () => umano({ abito: 'tunica', veste: '#3a4a3f', maniche: '#3a4a3f', pelle: '#e0b090', elmo: 'cappuccio', cappuccioColore: '#2e3b34', maschera: '#2a3a30', mantello: '#26302a', cintura: '#6a4a2a', pantaloni: '#2e2e3a', stivali: '#2a2018', arma: 'pugnale', occhi: '#f4f4f4' }),
  elfo: () => umano({ abito: 'tunica', veste: '#3f8a52', maniche: '#3f8a52', pelle: '#f0d0ac', capelli: '#e8d78a', lunghi: true, orecchie: 'elfo', cintura: '#8a6a3a', pantaloni: '#6a5a3a', stivali: '#4a3a2a', arma: 'arco', mantello: '#2f6a44' }),
  nano: () => umano({ r: 2, w: 1, abito: 'armatura', veste: '#7a4a2a', metallo: '#8e96a8', maniche: '#7a4a2a', pelle: '#dca47c', barba: '#b5502a', barbaLunga: true, elmo: 'nano', corna: '#efe6c8', cintura: '#4a3320', pantaloni: '#4a3a30', stivali: '#2a2018', arma: 'ascia', mani: '#dca47c' }),
  mezzuomo: () => umano({ r: 4, pelle: '#f0c8a0', capelli: '#6a4426', ricci: true, veste: '#4f8a3f', maniche: '#e8e2c8', abito: 'tunica', pantaloni: '#7a5a3a', stivali: '#f0c8a0', piediGrossi: true, cintura: '#6a4a2a', arma: 'fionda', orecchie: 'mezzo' }),
  barbaro: () => umano({ w: 1, abito: 'nudo', pelle: '#d8a47c', capelli: '#b5502a', lunghi: true, elmo: 'fascia', fascia: '#7a3a2a', pantaloni: '#6a4a2a', stivali: '#5a3a2a', cintura: '#5a3a22', arma: 'asciaDoppia', mantello: '#8a6a44', mani: '#d8a47c' }),
  // supplementi
  arlecchino: () => umano({ abito: 'tunica', veste: '#c43a5a', maniche: '#e8c63a', pelle: '#f0d4b0', capelli: '#2a2030', elmo: 'cappello', cappelloColore: '#c43a5a', pantaloni: '#e8c63a', stivali: '#c43a5a', arma: 'pugnale', cintura: '#2a2030' }),
  assassino: () => umano({ abito: 'tunica', veste: '#2a2a34', maniche: '#2a2a34', pelle: '#d8b090', elmo: 'cappuccio', cappuccioColore: '#1e1e28', maschera: '#14141c', occhi: '#ff5a5a', arma: 'pugnale', pantaloni: '#1e1e28', stivali: '#14141c', cintura: '#7a2a2a' }),
  'elfo-fuoco': () => umano({ abito: 'veste', veste: '#c4561f', maniche: '#c4561f', pelle: '#d9a27a', capelli: '#e8e0c8', lunghi: true, orecchie: 'elfo', elmo: 'cappello', cappelloColore: '#a83a14', arma: 'bastone', gemma: '#ff9a3a', cintura: '#ffd36a', stivali: '#4a2a1a' }),
  tiratore: () => umano({ abito: 'tunica', veste: '#6a5a3a', maniche: '#6a5a3a', pelle: '#e0b090', capelli: '#4a3a2a', elmo: 'cuoio', cuoio: '#7a5a3a', arma: 'arco', mantello: '#4a5a3a', cintura: '#3a2a1a', pantaloni: '#4a3f38', stivali: '#3a2a20' }),
  veterano: () => umano({ w: 1, abito: 'armatura', veste: '#5a6a7a', metallo: '#a8b0c0', maniche: '#5a6a7a', pelle: '#d8a888', capelli: '#8a8a92', elmo: 'semplice', arma: 'lancia', scudo: '#6a4a2a', scudoSimbolo: '#c8c8d0', cintura: '#3a2a1a', pantaloni: '#3a3a48', stivali: '#2a2018' }),
  spadaccino: () => umano({ abito: 'tunica', veste: '#2a5a8a', maniche: '#e8e2c8', pelle: '#e8c0a0', capelli: '#3a2a1a', elmo: 'fascia', fascia: '#c43a3a', arma: 'spada', pantaloni: '#e8e2c8', stivali: '#3a2a1a', cintura: '#c43a3a', mantello: '#c43a3a' }),
  druido: () => umano({ abito: 'veste', veste: '#4f7a3a', maniche: '#4f7a3a', pelle: '#e0b890', capelli: '#7a5a3a', lunghi: true, barba: '#7a5a3a', arma: 'bastone', gemma: '#9be85a', mantello: '#6a4a2a', cintura: '#8a6a3a', stivali: '#4a3a2a' }),
  paladino: () => umano({ w: 1, abito: 'armatura', veste: '#e8e6f0', metallo: '#d8dce8', maniche: '#e8e6f0', pelle: '#ecc4a0', capelli: '#c8a850', elmo: 'semplice', arma: 'spada', scudo: '#e8e6f0', scudoSimbolo: '#d8a828', simbolo: '#e8c850', cintura: '#b88a28', pantaloni: '#c8cad8', stivali: '#6a6a7a', mantello: '#3a5ab0' }),
  demonologo: () => umano({ abito: 'veste', veste: '#5a1f6a', maniche: '#5a1f6a', pelle: '#d4b4a0', capelli: '#1e1424', elmo: 'corna', corna: '#d8d0b8', arma: 'orbo', cintura: '#d8a828', stivali: '#2a1a30', occhi: '#ff5a5a', mantello: '#2a1034' }),
  cambione: () => umano({ abito: 'tunica', veste: '#3a3a52', maniche: '#3a3a52', pelle: '#a8c0a8', capelli: '#2a2a3a', orecchie: 'elfo', arma: 'pugnale', cintura: '#8a8aa8', pantaloni: '#2a2a3a', stivali: '#1e1e2a', occhi: '#ffe05a', mantello: '#22222e' }),
  'chierico-zur': () => umano({ abito: 'veste', veste: '#2a2a3a', maniche: '#2a2a3a', pelle: '#e0c0a8', capelli: '#c8c8d0', elmo: 'cappuccio', cappuccioColore: '#3a3a52', simbolo: '#b8b8c8', arma: 'mazza', cintura: '#8a8aa8', stivali: '#1e1e2a' }),
  'chierico-foryos': () => umano({ abito: 'veste', veste: '#b84a2a', maniche: '#b84a2a', pelle: '#e0b890', capelli: '#3a2a1a', simbolo: '#ffd36a', arma: 'mazza', cintura: '#ffd36a', stivali: '#4a2a1a', mantello: '#e8a83a' }),
  'chierico-elidra': () => umano({ abito: 'veste', veste: '#3a8a8a', maniche: '#3a8a8a', pelle: '#e0c4a8', capelli: '#8ac8c8', lunghi: true, simbolo: '#e8f4f4', arma: 'bastone', gemma: '#7ae8e8', cintura: '#e8f4f4', stivali: '#2a5a5a' }),
  'chierico-korimnos': () => umano({ abito: 'veste', veste: '#6a4a2a', maniche: '#6a4a2a', pelle: '#d8a47c', capelli: '#2a1a0a', simbolo: '#9be85a', arma: 'bastone', gemma: '#9be85a', cintura: '#9be85a', stivali: '#3a2a1a', mantello: '#4f7a3a' }),
  'elfo-silvano': () => umano({ abito: 'tunica', veste: '#5a8a3a', maniche: '#5a8a3a', pelle: '#e8d0a8', capelli: '#c8d878', lunghi: true, orecchie: 'elfo', arma: 'arco', cintura: '#6a4a2a', pantaloni: '#4a5a3a', stivali: '#3a2a1a', mantello: '#3a6a3a' }),
  'guida-terre-selvagge': () => umano({ abito: 'tunica', veste: '#7a6a3a', maniche: '#7a6a3a', pelle: '#d8a47c', capelli: '#3a2a1a', elmo: 'cuoio', cuoio: '#6a5a3a', arma: 'lancia', mantello: '#5a4a2a', cintura: '#3a2a1a', pantaloni: '#4a3f2a', stivali: '#2a2018' }),
  'signore-bestie': () => umano({ w: 1, abito: 'nudo', pelle: '#c89870', capelli: '#5a3a1a', lunghi: true, elmo: 'corna', corna: '#cabd98', arma: 'lancia', pantaloni: '#6a4a2a', stivali: '#4a3a2a', cintura: '#3a2a1a', mantello: '#8a6a44', mani: '#c89870' })
};
EROI['chierico-zur'] = EROI['chierico-zur'];

// ---------- mostri umanoidi ----------
const MOSTRI_U = {
  'goblin': () => umano({ r: 4, pelle: '#6aa84f', orecchie: 'goblin', occhi: '#f4e040', veste: '#7a5a3a', abito: 'tunica', maniche: '#7a5a3a', pantaloni: '#5a4a3a', stivali: '#3a2a20', arma: 'pugnale', zanne: true, cintura: '#3a2a1a' }),
  'goblin-sciamanti': () => umano({ r: 4, pelle: '#6aa84f', orecchie: 'goblin', occhi: '#f4e040', veste: '#5a2a7a', abito: 'veste', maniche: '#5a2a7a', arma: 'bastoneTeschio', zanne: true, cintura: '#c8a838', elmo: 'cappuccio', cappuccioColore: '#4a1f68' }),
  'hobgoblin': () => umano({ pelle: '#c9743a', orecchie: 'goblin', occhi: '#f4e040', zanne: true, abito: 'armatura', veste: '#8a2a2a', metallo: '#6a6a78', maniche: '#8a2a2a', elmo: 'cuoio', cuoio: '#5a3a2a', arma: 'spadaCorta', scudo: '#5a3a2a', scudoSimbolo: '#c8a838', pantaloni: '#3a3a42', stivali: '#2a2018' }),
  'orchi': () => umano({ w: 1, pelle: '#5f8f3f', orecchie: 'orco', occhi: '#ff6a3a', zanne: true, abito: 'tunica', veste: '#5a3a2a', maniche: '#5f8f3f', mani: '#5f8f3f', arma: 'ascia', capelli: '#1e1e14', pantaloni: '#4a3a2a', stivali: '#2a2018', cintura: '#2a1a10' }),
  'orco-bruto': () => umano({ w: 2, pelle: '#4f7a34', orecchie: 'orco', occhi: '#ff4a2a', zanne: true, abito: 'armatura', veste: '#3a2a22', metallo: '#6a6a72', maniche: '#4f7a34', mani: '#4f7a34', arma: 'clava', elmo: 'cornato', corna: '#d8d0b8', pantaloni: '#3a2a22', stivali: '#1e1810', cintura: '#1e1410' }),
  'troll': () => umano({ w: 2, bracciaLunghe: true, pelle: '#7f9570', orecchie: 'orco', occhi: '#f4e060', zanne: true, abito: 'nudo', arma: 'clava', capelli: '#3a4a3a', pantaloni: '#5a4a3a', stivali: '#5a4a3a', cintura: '#4a3a2a', mani: '#7f9570' }),
  'ogre': () => umano({ w: 2, pelle: '#c19564', occhi: '#2a1c20', zanne: true, abito: 'nudo', arma: 'clava', capelli: '#3a2a1a', pantaloni: '#7a5a3a', stivali: '#5a3a2a', cintura: '#3a2a1a', bracciaLunghe: true, mani: '#c19564' }),
  'scheletri-zombi': () => umano({ pelle: '#e6dfc8', mani: '#e6dfc8', abito: 'nudo', costole: '#8a8470', occhi: '#20142a', occhiGrandi: true, bocca: false, arma: 'spadaRugginosa', pantaloni: '#d8d0b8', stivali: '#cfc7ae', maniche: '#e6dfc8', elmo: 'cuoio', cuoio: '#6a5a4a' }),
  'zombi': () => umano({ pelle: '#8fa584', mani: '#8fa584', abito: 'tunica', veste: '#5a5348', maniche: '#5a5348', pantaloni: '#3e3a40', stivali: '#2a2420', capelli: '#3a3a2a', occhi: '#e8e8a0', occhiGrandi: true, bracciaLunghe: true }),
  'mummia': () => umano({ pelle: '#d9cfa4', mani: '#d9cfa4', abito: 'nudo', bendaggi: '#a89c74', maniche: '#d9cfa4', pantaloni: '#d9cfa4', stivali: '#d9cfa4', occhi: '#6af0d8', occhiGrandi: true, bocca: false, elmo: 'fascia', fascia: '#a89c74', bracciaLunghe: true }),
  'medusa': () => umano({ abito: 'veste', veste: '#3f7a3a', maniche: '#3f7a3a', pelle: '#7fb86a', elmo: 'serpenti', serpenti: '#3f9a3a', occhi: '#f4e040', occhiGrandi: true, cintura: '#e8c850', stivali: '#2a4a2a', arma: 'pugnale' }),
  'signore-caos': () => umano({ w: 1, abito: 'veste', veste: '#2a1438', maniche: '#2a1438', pelle: '#b84a4a', elmo: 'corna', corna: '#d8d0b8', occhi: '#ffe05a', occhiGrandi: true, arma: 'orbo', mantello: '#4a1a5a', cintura: '#e8c850', zanne: true, stivali: '#14081c', bracciaLunghe: true, mani: '#b84a4a' }),
  'minotauro': () => umano({ w: 1, pelle: '#8a5a3a', abito: 'nudo', elmo: 'corna', corna: '#efe6c8', capelli: '#5a3a22', occhi: '#ff5a3a', occhiGrandi: true, zanne: true, arma: 'asciaMinotauro', pantaloni: '#5a3a2a', stivali: '#3a2418', cintura: '#3a2a1a', mani: '#8a5a3a', orecchie: 'orco' }),
  'gremlin': () => umano({ r: 5, pelle: '#8a8fb8', orecchie: 'goblin', occhi: '#ff5a5a', occhiGrandi: true, zanne: true, abito: 'nudo', pantaloni: '#6a6f98', stivali: '#6a6f98', mani: '#8a8fb8', arma: 'pugnale', capelli: '#4a4f78' })
};

// ---------- mostri dei supplementi (varianti e nuove forme) ----------
Object.assign(MOSTRI_U, {
  'golem': () => umano({ w: 2, pelle: '#8c8c96', mani: '#8c8c96', abito: 'nudo', occhi: '#ffb03a', occhiGrandi: true, bocca: false, bracciaLunghe: true, pantaloni: '#74747e', stivali: '#5e5e68', cintura: '#5e5e68' }),
  'golem-corallo': () => umano({ w: 2, pelle: '#e8826e', mani: '#e8826e', abito: 'nudo', occhi: '#40e8d8', occhiGrandi: true, bocca: false, bracciaLunghe: true, pantaloni: '#c8604e', stivali: '#a84a3a', cintura: '#f0a090', capelli: '#f0a090', ricci: true }),
  'ghoul': () => umano({ pelle: '#8a9a86', mani: '#8a9a86', abito: 'nudo', costole: '#5a6a56', occhi: '#ffe05a', occhiGrandi: true, zanne: true, bracciaLunghe: true, pantaloni: '#4a4a42', stivali: '#3a3a32', capelli: '#2a2a22' }),
  're-ghoul': () => umano({ w: 1, pelle: '#7a8a76', mani: '#7a8a76', abito: 'veste', veste: '#3a1a4a', maniche: '#3a1a4a', mantello: '#5a1030', elmo: 'cornato', metallo: '#d8b038', corna: '#d8b038', occhi: '#ff5a3a', occhiGrandi: true, zanne: true, bracciaLunghe: true, arma: 'spada', cintura: '#d8b038' }),
  'accolito': () => umano({ abito: 'veste', veste: '#7a1f2a', maniche: '#7a1f2a', pelle: '#d8b090', elmo: 'cappuccio', cappuccioColore: '#5a1420', occhi: '#f4f4f4', cintura: '#d8a828', arma: 'pugnale', stivali: '#2a1a1a' }),
  'fanatico': () => umano({ w: 1, abito: 'tunica', veste: '#6a4a3a', maniche: '#6a4a3a', pelle: '#d8a47c', elmo: 'fascia', fascia: '#a83a3a', occhi: '#ff5a3a', occhiGrandi: true, zanne: true, arma: 'ascia', pantaloni: '#4a3a30', stivali: '#2a2018' }),
  'schiavista': () => umano({ w: 1, abito: 'armatura', veste: '#5a3a2a', metallo: '#6a5a4a', maniche: '#5a3a2a', pelle: '#c89870', capelli: '#2a1a10', elmo: 'cuoio', cuoio: '#3a2a1a', arma: 'clava', cintura: '#2a1a10', pantaloni: '#3a3028', stivali: '#1e1810' }),
  'nano-oscuro': () => umano({ r: 2, w: 1, abito: 'armatura', veste: '#3a3a52', metallo: '#6a6a84', maniche: '#3a3a52', pelle: '#8a8aa6', barba: '#2a2a3a', barbaLunga: true, elmo: 'nano', corna: '#9a9ab0', occhi: '#ffe05a', cintura: '#22222e', pantaloni: '#2e2e3e', stivali: '#1a1a26', arma: 'ascia', mani: '#8a8aa6' }),
  'nano-posseduto': () => umano({ r: 2, w: 1, abito: 'armatura', veste: '#7a4a2a', metallo: '#8e96a8', maniche: '#7a4a2a', pelle: '#9aa88a', barba: '#6a4a2a', barbaLunga: true, elmo: 'nano', occhi: '#ff3a3a', occhiGrandi: true, cintura: '#4a3320', pantaloni: '#4a3a30', stivali: '#2a2018', arma: 'ascia', mani: '#9aa88a' }),
  'sirena': () => umano({ abito: 'veste', veste: '#2a8a8a', maniche: '#2a8a8a', pelle: '#8ad0d0', capelli: '#2a9a8a', lunghi: true, orecchie: 'elfo', cintura: '#e8f4f4', arma: 'lancia', stivali: '#1a6a6a' }),
  'uomo-pesce': () => umano({ pelle: '#5a9aa8', mani: '#5a9aa8', abito: 'nudo', occhi: '#f4e040', occhiGrandi: true, zanne: true, orecchie: 'orco', arma: 'lancia', pantaloni: '#3a6a78', stivali: '#3a6a78', cintura: '#2a4a58', capelli: '#2a6a7a', cresta: true, ricci: false }),
  'zombi-annegato': () => umano({ pelle: '#6a8a96', mani: '#6a8a96', abito: 'tunica', veste: '#3a4a52', maniche: '#3a4a52', pantaloni: '#2a343a', stivali: '#1e2428', capelli: '#2a4a3a', occhi: '#e8f0a0', occhiGrandi: true, bracciaLunghe: true }),
  'cecaelia': () => umano({ abito: 'veste', veste: '#5a3a8a', maniche: '#5a3a8a', pelle: '#9a7ac0', elmo: 'serpenti', serpenti: '#b06ad8', occhi: '#ffe05a', occhiGrandi: true, cintura: '#e8c850', stivali: '#3a2a5a' }),
  'vampiro': () => umano({ abito: 'veste', veste: '#1e1224', maniche: '#1e1224', pelle: '#ece4ec', capelli: '#14081a', mantello: '#7a1028', occhi: '#ff3a3a', zanne: true, cintura: '#7a1028', stivali: '#14081a', simbolo: '#c82030' }),
  'uomo-capra': () => umano({ w: 1, pelle: '#8a6a44', abito: 'nudo', elmo: 'corna', corna: '#efe6c8', capelli: '#4a3a22', occhi: '#f4e040', barba: '#4a3a22', arma: 'lancia', pantaloni: '#5a4a32', stivali: '#2a2018', mani: '#8a6a44', orecchie: 'orco' }),
  'uomo-formica': () => umano({ pelle: '#5a2a1a', mani: '#5a2a1a', abito: 'armatura', veste: '#4a2214', metallo: '#6a3a24', maniche: '#4a2214', orecchie: 'goblin', occhi: '#ffe05a', occhiGrandi: true, arma: 'lancia', pantaloni: '#3a1a10', stivali: '#2a1208', bocca: false }),
  'coboldo': () => umano({ r: 4, pelle: '#b8603a', orecchie: 'goblin', occhi: '#f4e040', zanne: true, abito: 'tunica', veste: '#5a3a2a', maniche: '#5a3a2a', pantaloni: '#3a2a22', stivali: '#2a2018', arma: 'pugnale', capelli: '#3a2a22' }),
  'brounie': () => umano({ r: 4, pelle: '#c8a070', abito: 'tunica', veste: '#6a4a2a', maniche: '#6a4a2a', barba: '#8a5a2a', barbaLunga: true, elmo: 'cuoio', cuoio: '#5a3a1a', pantaloni: '#4a3a2a', stivali: '#2a2018', arma: 'clava', occhi: '#2a1c20' }),
  'goblin-irsuto': () => umano({ r: 4, pelle: '#6a7a3a', orecchie: 'goblin', occhi: '#f4e040', capelli: '#5a3a22', ricci: true, zanne: true, abito: 'tunica', veste: '#5a4a32', maniche: '#5a4a32', pantaloni: '#3a3226', stivali: '#2a2018', arma: 'pugnale' }),
  'scheletro-corazzato': () => umano({ pelle: '#e6dfc8', mani: '#e6dfc8', abito: 'armatura', veste: '#8a8470', metallo: '#7a8094', maniche: '#e6dfc8', occhi: '#40e8c8', occhiGrandi: true, bocca: false, arma: 'spada', pantaloni: '#d8d0b8', stivali: '#cfc7ae', elmo: 'semplice', scudo: '#5a5a6a', scudoSimbolo: '#c8c8d0' }),
  'minotauro-zombi': () => umano({ w: 1, pelle: '#7a9078', abito: 'nudo', costole: '#4a5a48', elmo: 'corna', corna: '#cfc7a8', occhi: '#ffe05a', occhiGrandi: true, zanne: true, arma: 'asciaMinotauro', pantaloni: '#4a4a40', stivali: '#2a2a22', mani: '#7a9078', orecchie: 'orco', bracciaLunghe: true }),
  'vampiro-minore': () => umano({ abito: 'tunica', veste: '#2a1a30', maniche: '#2a1a30', pelle: '#e0d8e0', capelli: '#1a1020', mantello: '#4a1428', occhi: '#ff3a3a', zanne: true, cintura: '#7a1028', stivali: '#14081a' })
});

// ---------- mostri non umanoidi (griglie) ----------
const GR = {
  ratti: { pal: { g: '#8a7f8c', d: '#5a4f5e', p: '#e0a0a8', w: '#f4f0f0', e: '#ff4a4a', E: '#ff4a4a', _fine: 'E' }, ox: 2, oy: 8, r: [
    '              dd    ',
    '   pg        dggd   ',
    '  pggggggggggggd    ',
    ' pgEgggggggggggg    ',
    ' wgggggggggggggg  p ',
    '  wggggggggggggg ppp',
    '   dggggggggggg  pp ',
    '    dd  dd  dd ppp  ',
    '    d   dd   d      ']},
  pipistrelli: { pal: { g: '#6a5a78', d: '#3e3248', p: '#b88aa8', w: '#f4f0f0', E: '#ff4a4a', _fine: 'E' }, ox: 1, oy: 6, r: [
    '  d              d  ',
    ' dgd            dgd ',
    ' dggd   gggg   dggd ',
    'dggggd gggggg dggggd',
    'dgggggdgEggEgdgggggd',
    'dgdgggdgggggdgggdgd ',
    ' d dggdgwggwgdggd d ',
    '     dggggggggd     ',
    '      d gddg d      ',
    '        d  d        ']},
  'rane': { pal: { g: '#6aa05a', d: '#3e6a38', p: '#e8e0b0', w: '#f4f0f0', r: '#c43a3a', E: '#ffe040', _fine: 'E' }, ox: 2, oy: 8, r: [
    '    gg      gg      ',
    '   gEgg    ggEg     ',
    '   gggggggggggg     ',
    '  gggggggggggggg    ',
    '  gwggggggggggwg    ',
    '  ggrrrrrrrrrggg    ',
    ' dgggpppppppgggdd   ',
    ' dggpppppppppggg    ',
    'ddg dggggggggd gdd  ',
    'dd  dd      dd  dd  ']},
  'ratti-scheletrici': { pal: { g: '#e6dfc8', d: '#8a8470', E: '#40e8c8', e: '#20142a', _fine: 'E' }, ox: 2, oy: 8, r: [
    '              dd    ',
    '   gg        dggd   ',
    '  gggggggggggggd    ',
    ' gEgdgdgdgdgdgg     ',
    ' ggdggggggggggg  g  ',
    '  gdgdgdgdgdgg  g g ',
    '   dggggggggg  g g  ',
    '    gd  gd  gd g    ',
    '    g   g   g       ']},
  fungoidi: { pal: { c: '#c43a3a', p: '#f4e8d8', s: '#e8d8b8', d: '#8a6a4a', w: '#f4f0f0', E: '#20142a', _fine: 'E' }, ox: 3, oy: 3, r: [
    '      cccccccc      ',
    '    ccccwcccccccc   ',
    '   ccwwccccccwwccc  ',
    '  cccwwcccccccwwccc ',
    '  cccccccwwcccccccc ',
    '   ccccccwwccccccc  ',
    '    dddddddddddd    ',
    '      ssssssss      ',
    '      sEssssEs      ',
    '      ssssssss      ',
    '       ssppss       ',
    '       ssssss       ',
    '     d sssssss d    ',
    '    dd sssssss dd   ',
    '       dd  dd       ',
    '      ddd  ddd      ']},
  ragno: { pal: { g: '#3a2f48', d: '#1e1828', r: '#c43a3a', E: '#ff3a3a', l: '#5a4a6a', w: '#e8e2d0', _fine: 'E' }, ox: 0, oy: 4, r: [
    '  l                  l  ',
    '   l      gggg      l   ',
    ' l  l    gEggEg    l  l ',
    '  l  l  ggggggggg l  l  ',
    '   l  lgggggrrgggg l l  ',
    '  lllllgggrrrrgggglll   ',
    '   l  lgggrrrrrrggg l l ',
    '  l  l ggggrrrrggg  l  l',
    ' l  l   ggggrrggg    l l',
    ' l l     gggggggg    l  ',
    '  l       dggggd        ']},
};

GR.serpente = { pal: { g: '#4f9a4a', d: '#2e6a2e', p: '#d8e0a0', E: '#ffe040', r: '#d03a3a', _fine: 'E' }, ox: 2, oy: 9, r: [
  '                    ',
  '  gg                ',
  ' gEggg     gggggg   ',
  ' rggggg  ggggggggg  ',
  '   ggggggggg   ggg  ',
  '    dppgggg    ggg  ',
  '       dddd  gggg   ',
  '         dggggd     ']};
GR.pesce = { pal: { g: '#5a8ab8', d: '#3a5a88', p: '#c8dff0', w: '#f4f0f0', E: '#ffe040', _fine: 'E' }, ox: 2, oy: 8, r: [
  '       dd           ',
  '     ggggggg    g   ',
  '  gggggEggggg  ggg  ',
  ' gggwwggggggggggggg ',
  '  ggggpppggggggggg  ',
  '    ggggggggg  ggg  ',
  '       dd        g  ']};
GR.melma = { pal: { g: '#9aa2ae', d: '#6a7280', w: '#e8eef4', E: '#20142a', _fine: 'E' }, ox: 2, oy: 8, r: [
  '       gggggg       ',
  '     ggwwgggggg     ',
  '    gggwggggggggg   ',
  '   gggEgggggEgggg   ',
  '   ggggggggggggggg  ',
  '  gggggggggggggggg  ',
  ' ggggggggggggggggggg',
  '  dddddddddddddddd  ']};
const pesceCon = g => ({ ...GR.pesce, pal: { ...GR.pesce.pal, g, d: mix(g, '#10081a', .3) } });
GR.anguille = { ...GR.serpente, pal: { ...GR.serpente.pal, g: '#7aa03a', d: '#4a6a22', p: '#e8e0a0' } };
GR['pesci-carnivori'] = pesceCon('#c85a4a'); GR.barracuda = pesceCon('#9aa8b8');
GR.vespe = { ...GR.pipistrelli, pal: { ...GR.pipistrelli.pal, g: '#e8c030', d: '#3a2a10', p: '#2a2010' } };
GR.uccelli = { ...GR.pipistrelli, pal: { ...GR.pipistrelli.pal, g: '#8a6a4a', d: '#5a3e28', p: '#d8c8a0', E: '#ffe040' } };
GR['teschi-volanti'] = { ...GR.pipistrelli, pal: { ...GR.pipistrelli.pal, g: '#e6dfc8', d: '#8a8470', p: '#b8b0a0', E: '#40e8c8' } };
const PROC = {
  millepiedi: () => {
    const t = new Tela(), n = 11, P = i => [17.5 - i * 1.5, 12 + Math.round(Math.sin(i * 0.75) * 3.5)];
    t.parte(); for (let i = 1; i < n; i++) { const [x, y] = P(i); const xi = Math.round(x); t.linea(xi, y - 1, xi - 1, y - 4, '#6a3410'); t.linea(xi, y + 1, xi - 1, y + 4, '#6a3410'); }
    for (let i = n - 1; i >= 1; i--) { const [x, y] = P(i); t.parte(); t.ell(x, y, 1.8, 2, i % 2 ? '#e8a040' : '#b4561e'); }
    const [hx, hy] = P(0);
    t.parte(); t.linea(hx + 1, hy - 2, hx + 3, hy - 6, '#6a3410'); t.linea(hx - 1, hy - 2, hx - 2, hy - 6, '#6a3410');
    t.parte(); t.ell(hx + 1, hy, 2.6, 2.6, '#d4602a');
    t.parte(); t.linea(hx + 3, hy + 1, hx + 4, hy + 4, '#3a1a08'); t.linea(hx + 1, hy + 2, hx + 2, hy + 5, '#3a1a08');
    t.fine(hx + 2, hy - 1, '#ffe040'); t.fine(hx, hy - 1, '#ffe040');
    return t;
  },
  ferrofago: () => {
    const t = new Tela(), m = '#7a8294', r = '#b8602a';
    t.parte(); t.rect(6, 17, 2, 4, '#4a5262'); t.rect(10, 17, 2, 4, '#4a5262'); t.rect(15, 17, 2, 4, '#4a5262'); t.rect(19, 17, 2, 4, '#4a5262');
    t.parte(); t.ell(13, 13, 7, 4, m); t.parte(); t.ell(12, 12, 4, 2, r); t.px(16, 14, r); t.px(9, 14, r);
    t.parte(); t.ell(5, 14, 3, 3, '#8a92a6'); t.px(2, 16, '#c43a3a');
    t.parte(); t.linea(4, 11, 2, 5, '#aab4c8'); t.linea(6, 11, 6, 4, '#aab4c8'); t.rect(1, 3, 2, 3, '#e8802a'); t.rect(5, 2, 2, 3, '#e8802a');
    t.parte(); t.linea(19, 11, 21, 7, '#6a7284'); t.ell(21, 5, 1.6, 2.2, '#c06a30');
    t.fine(4, 13, '#ff9a3a'); t.fine(6, 13, '#ff9a3a'); t.fine(3, 16, '#f4f0f0'); t.fine(5, 16, '#f4f0f0');
    return t;
  },
  chimera: () => {
    const t = new Tela(), l = '#c8903a';
    t.parte(); t.tri(9, 11, 15, 2, 20, 12, '#3f7a3a'); t.tri(11, 11, 14, 4, 17, 11, '#2e5a2e');
    t.parte(); t.rect(6, 17, 2, 4, '#9a6a22'); t.rect(10, 17, 2, 4, '#9a6a22'); t.rect(15, 17, 2, 4, '#9a6a22'); t.rect(19, 17, 2, 4, '#9a6a22');
    t.parte(); t.ell(13, 14, 7, 4, l);
    t.parte(); t.linea(19, 12, 22, 9, '#5a9a3a'); t.linea(22, 9, 21, 5, '#5a9a3a'); t.ell(20, 4, 2, 1.6, '#5a9a3a'); t.px(22, 4, '#ff6a3a');
    t.parte(); t.ell(5, 12, 4.4, 4.4, '#7a3e18'); t.parte(); t.ell(5, 13, 2.8, 2.8, '#d8a050'); t.px(5, 15, '#f4e0c0');
    t.parte(); t.ell(11, 8, 2, 2, '#ece4d0'); t.linea(10, 6, 9, 3, '#8a7a5a'); t.linea(12, 6, 13, 3, '#8a7a5a');
    t.fine(4, 12, '#2a1810'); t.fine(7, 12, '#2a1810'); t.fine(10, 8, '#2a1810'); t.fine(12, 8, '#2a1810'); t.fine(5, 15, '#c43a3a'); t.fine(21, 4, '#ffe040');
    return t;
  },
  catoblepa: () => {
    const t = new Tela(), g = '#74664e', d = '#4a3e2e';
    t.parte(); t.rect(9, 16, 3, 6, d); t.rect(19, 16, 3, 6, d);
    t.parte(); t.ell(14, 12, 8, 5, g); t.parte(); t.ell(14, 15, 6, 2, '#8c7c60');
    t.parte(); t.rect(12, 17, 3, 5, '#5a4e3a'); t.rect(17, 17, 3, 5, '#5a4e3a');
    t.parte(); t.rect(9, 21, 3, 1, '#20180e'); t.rect(19, 21, 3, 1, '#20180e'); t.rect(12, 21, 3, 1, '#20180e'); t.rect(17, 21, 3, 1, '#20180e');
    t.parte(); t.ell(11, 8, 4, 3, '#3a2e22'); for (let x = 8; x < 20; x += 2) t.px(x, 6 - (x % 4 ? 0 : 1), '#3a2e22');
    t.parte(); t.linea(21, 9, 22, 14, d); t.linea(22, 9, 22, 13, d); t.ell(22, 16, 1, 1.6, '#3a2e22');
    t.parte(); for (const o of [-1, 0, 1]) t.linea(9 + o, 10, 5 + o, 17, '#8c7c62');
    t.parte(); t.ell(4, 19, 3.4, 2.8, '#a8987a'); t.rect(1, 20, 5, 2, '#c8b898');
    t.parte(); t.rect(1, 21, 1, 2, '#f0ead8'); t.rect(5, 21, 1, 2, '#f0ead8');
    t.parte(); t.linea(6, 17, 8, 15, '#d8d0b8');
    t.fine(3, 18, '#ff5a2a'); t.fine(5, 18, '#ff5a2a'); t.fine(2, 20, '#3a2e22'); t.fine(4, 20, '#3a2e22');
    return t;
  },
  'piccolo-drago': () => {
    const t = new Tela(), g = '#4f9a4a';
    t.parte(); t.tri(8, 12, 0, 3, 3, 17, '#2e6a2e'); t.tri(16, 12, 23, 3, 20, 17, '#2e6a2e'); t.parte(); t.tri(8, 12, 1, 5, 5, 15, '#3f8a3a'); t.tri(16, 12, 22, 5, 18, 15, '#3f8a3a');
    t.parte(); t.linea(16, 20, 20, 21, g); t.linea(20, 21, 22, 18, g); t.px(22, 17, '#e8d890');
    t.parte(); t.ell(12, 15, 5, 5.4, g); t.parte(); t.ell(12, 16, 3, 4, '#e8d890');
    t.parte(); t.rect(8, 19, 3, 3, '#3f8a3a'); t.rect(13, 19, 3, 3, '#3f8a3a');
    t.parte(); t.ell(12, 8, 4, 3.4, g); t.parte(); t.rect(10, 9, 5, 3, '#6aba5a'); t.px(11, 10, '#2a1810'); t.px(13, 10, '#2a1810');
    t.parte(); t.linea(8, 6, 6, 2, '#efe6c8'); t.linea(16, 6, 18, 2, '#efe6c8'); t.px(5, 1, '#efe6c8'); t.px(19, 1, '#efe6c8');
    t.fine(10, 7, '#ffe040'); t.fine(14, 7, '#ffe040'); t.fine(12, 11, '#ff7a2a'); t.fine(12, 12, '#ffb03a');
    return t;
  }
};
function dagriglia(id) { const g = GR[id]; const t = new Tela(); const pal = { ...g.pal }; pal._parti = Object.fromEntries('gdlmyrpwsch'.split('').map((c, i) => [c, i % 4])); t.griglia(g.r, pal, g.ox, g.oy); return t; }

// ---------- API ----------
export const ELENCO_EROI = [
  ['guerriero', 'Guerriero'], ['chierico', 'Chierico'], ['mago', 'Mago'], ['furfante', 'Furfante'], ['elfo', 'Elfo'], ['nano', 'Nano'], ['mezzuomo', 'Mezzuomo'], ['barbaro', 'Barbaro']
];
export const ELENCO_EROI_EXTRA = [
  ['arlecchino', 'Arlecchino'], ['assassino', 'Assassino'], ['elfo-fuoco', 'Elfo del fuoco'], ['tiratore', 'Tiratore'], ['veterano', 'Veterano'], ['spadaccino', 'Spadaccino'],
  ['druido', 'Druido'], ['paladino', 'Paladino'], ['demonologo', 'Demonologo'], ['cambione', 'Cambione'], ['chierico-zur', 'Chierico di Zur'], ['chierico-foryos', 'Chierico di Foryos'],
  ['chierico-elidra', 'Chierico di Elidra'], ['chierico-korimnos', 'Chierico di Korimnos'], ['elfo-silvano', 'Elfo silvano'], ['guida-terre-selvagge', 'Guida delle terre selvagge'], ['signore-bestie', 'Signore delle bestie']
];
export const ELENCO_MOSTRI = [
  ['ratti', 'Ratti'], ['pipistrelli', 'Pipistrelli vampiro'], ['goblin-sciamanti', 'Goblin sciamanti'], ['millepiedi', 'Millepiedi giganti'], ['rane', 'Rane vampiro'], ['ratti-scheletrici', 'Ratti scheletrici'],
  ['scheletri-zombi', 'Scheletri'], ['zombi', 'Zombi'], ['goblin', 'Goblin'], ['hobgoblin', 'Hobgoblin'], ['orchi', 'Orchi'], ['troll', 'Troll'], ['fungoidi', 'Fungoidi'],
  ['minotauro', 'Minotauro'], ['ferrofago', 'Ferrofago'], ['chimera', 'Chimera'], ['catoblepa', 'Catoblepa'], ['ragno', 'Ragno gigante'], ['gremlin', 'Gremlin'],
  ['mummia', 'Mummia'], ['orco-bruto', 'Orco bruto'], ['ogre', 'Ogre'], ['medusa', 'Medusa'], ['signore-caos', 'Signore del caos'], ['piccolo-drago', 'Piccolo drago']
];
export const ELENCO_MOSTRI_EXTRA = ['golem', 'golem-corallo', 'ghoul', 're-ghoul', 'accolito', 'fanatico', 'schiavista', 'nano-oscuro', 'nano-posseduto', 'sirena', 'uomo-pesce', 'zombi-annegato', 'cecaelia', 'vampiro', 'vampiro-minore', 'uomo-capra', 'uomo-formica', 'coboldo', 'brounie', 'goblin-irsuto', 'scheletro-corazzato', 'minotauro-zombi', 'serpente', 'anguille', 'pesce', 'pesci-carnivori', 'barracuda', 'melma', 'vespe', 'uccelli', 'teschi-volanti'].map(i => [i, i.replace(/-/g, ' ')]);
const cache = new Map();
/** Sprite pronto (con luci, ombre e contorno). `vista`: 'fronte' | 'dietro' | 'lato' (guarda a destra); `passo`: 0 fermo, 1 e 2 le due falcate.
 *  Le creature non umanoidi hanno una sola immagine. */
export function sprite(id, vista = 'fronte', passo = 0) {
  const umanoide = !!(EROI[id] || MOSTRI_U[id]);
  const k = umanoide ? `${id}|${vista}|${passo}` : id;
  if (cache.has(k)) return cache.get(k);
  let t;
  if (umanoide) { CTX = { vista, passo }; try { t = (EROI[id] || MOSTRI_U[id])(); } finally { CTX = { vista: 'fronte', passo: 0 }; } }
  else if (PROC[id]) t = PROC[id](); else if (GR[id]) t = dagriglia(id); else return null;
  t.rifinisci(); cache.set(k, t); return t;
}

export const haSprite = id => !!(EROI[id] || MOSTRI_U[id] || PROC[id] || GR[id]);

/** Sprite da usare per un mostro di un modulo (id del modulo, voce della stanza). */
const ALIAS = {
  ratti: 'ratti', goblin: 'goblin', fungoidi: 'fungoidi', 'goblin-sciamanti': 'goblin-sciamanti', ragno: 'ragno', pipistrelli: 'pipistrelli',
  'q-pesci-carnivori': 'pesci-carnivori', 'q-sirene': 'sirena', 'q-barracuda': 'barracuda', 'q-golem-di-corallo': 'golem-corallo', 'q-zombi-annegati': 'zombi-annegato', 'q-cecaelia': 'cecaelia', 'q-anguille-elettriche': 'anguille', 'q-uomini-pesce': 'uomo-pesce',
  'd-ragni': 'ragno', 'd-scheletri-corazzati': 'scheletro-corazzato', 'd-nani-posseduti': 'nano-posseduto', 'd-uccelli': 'uccelli', 'd-golem': 'golem', 'd-uomini-capra': 'uomo-capra', 'd-serpenti': 'serpente', 'd-schiavisti': 'schiavista', 'd-maestri-hobgoblin': 'hobgoblin',
  'c-ratti': 'ratti', 'c-accoliti': 'accolito', 'c-bestie': 'catoblepa', 'c-chimera': 'chimera', 'c-fanatici': 'fanatico', 'c-serpenti': 'serpente', 'c-melma-grigia': 'melma', 'c-vespe': 'vespe', 'c-ratti-uomini': 'goblin-irsuto',
  'a-coboldi-ghoul': 'coboldo', 'a-funghi-stridenti': 'fungoidi', 'a-ghoul': 'ghoul', 'a-goblin-irsuti': 'goblin-irsuto', 'a-pantera-distorcente': 'catoblepa', 'a-serpente-costrittore': 'serpente', 'a-nani-oscuri': 'nano-oscuro', 'a-uomini-formica': 'uomo-formica', 'a-vampiro-minore': 'vampiro-minore', 'a-brounie': 'brounie', 'a-minotauro-zombie': 'minotauro-zombi', 'a-teschi-volanti': 'teschi-volanti', 'a-re-ghoul': 're-ghoul'
};
export function idSpriteMostro(voce) {
  if (voce.id) { if (ALIAS[voce.id]) return ALIAS[voce.id]; if (haSprite(voce.id)) return voce.id; }
  const nome = (voce.nome || '').toLowerCase(), tag = voce.tag || [];
  if (/drago/.test(nome)) return 'piccolo-drago'; if (/ragno/.test(nome)) return 'ragno'; if (/goblin/.test(nome)) return 'hobgoblin';
  if (tag.includes('costrutto')) return 'golem'; if (tag.includes('non-morto')) return tag.includes('umanoide') ? 'mummia' : 'ghoul';
  if (tag.includes('demone') || tag.includes('caos')) return 'signore-caos'; if (tag.includes('acquatico')) return 'medusa'; if (tag.includes('animale')) return 'catoblepa';
  return 'orco-bruto';
}
/** Le creature disegnate di profilo guardano a sinistra, tranne queste. */
export const GUARDA_DESTRA = new Set(['millepiedi']);
export const DISEGNO_FISSO = id => !(EROI[id] || MOSTRI_U[id]);
