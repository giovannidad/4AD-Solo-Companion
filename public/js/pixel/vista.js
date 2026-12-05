// Vista pixel art della mappa per le avventure scritte: dungeon a quadretti, i veri eroi del gruppo, i mostri dell'incontro, bauli e trappole.
// Legge lo stato del gioco (S) e lo rispecchia con animazioni: non cambia nessuna regola. L'unica azione è aprire una porta con un clic
// (come il pulsante «Apri la porta» del pannello Esplora). Le immagini sono disegnate da codice (vedi sprites.js).
import { S, onChange, ordineMarcia, modificato } from '../state.js';
import { celleDi, porteDi, elementiDi, chiavePorta } from '../modulo.js';
import { toast } from '../util.js';
import { sonoOspite } from '../coop.js';
import * as mappa from '../map2d.js';
import { sprite, idSpriteMostro, GUARDA_DESTRA, DISEGNO_FISSO, haSprite } from './sprites.js';

const T = 16;                                   // pixel per quadretto
const LATI = { n: [0, -1], s: [0, 1], o: [-1, 0], e: [1, 0] };
const VELOCITA = 5.5;                           // quadretti al secondo
const AMBIENTE = 0.55;                          // luce nelle stanze già viste ma non illuminate
const DUR_COLPO = 0.28, DUR_MORTE = 0.45;
const MAX_MOSTRI = 6;                           // quanti mostri si disegnano per gruppo
const hash = (x, y, n = 0) => { let h = (Math.imul(x + 374761393, 668265263) ^ Math.imul(y + 1274126177, 2246822519) ^ Math.imul(n + 97, 3266489917)) >>> 0; h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0; return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
const r = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };

// ---------- scelta dell'aspetto ----------
// Si sceglie all'avvio di ogni avventura scritta e resta salvata con l'avventura (S.adv.modulo.pixel);
// l'ultima scelta fatta (localStorage) è quella proposta la volta successiva e vale per i salvataggi che non ne hanno una.
let pref = false, sceltaOspite = null;
try { pref = localStorage.getItem('fad-pixel') === '1'; } catch { /* predefinito: vista classica */ }
export const preferenza = () => pref;
/** La vista pixel art esiste solo per le avventure scritte (moduli e campagne narrative). */
export const disponibile = () => !!S.adv?.modulo;
export const attiva = () => disponibile() && !!((sonoOspite() ? sceltaOspite : null) ?? S.adv.modulo.pixel ?? pref);
/** Memorizza la scelta da proporre alle prossime avventure. */
export function ricorda(on) {
  pref = !!on; try { localStorage.setItem('fad-pixel', pref ? '1' : '0'); } catch { /* ok */ }
}
/** Cambia l'aspetto dell'avventura in corso. L'ospite di una partita cooperativa lo cambia solo per sé. */
export function scegli(on) {
  if (!disponibile()) return;
  ricorda(on);
  if (sonoOspite()) { sceltaOspite = !!on; aggiorna(); } else { S.adv.modulo.pixel = !!on; modificato('avventura'); }
  document.dispatchEvent(new CustomEvent('pixel-cambiato'));
}

// ---------- tessere (disegnate una volta sola su una tela grande) ----------
const PAV = ['#847c8e', '#7c7486', '#8a8291', '#78707f'], PAVC = ['#6f6979', '#696373', '#756f7e'];
function pavimento(g, x, y, cor) {
  const px = x * T, py = y * T, pal = cor ? PAVC : PAV, grout = cor ? '#4f4959' : '#5c5567';
  const lastre = [[0, 0, 8, 8], [8, 0, 8, 8], [0, 8, 4, 8], [4, 8, 8, 8], [12, 8, 4, 8]];
  lastre.forEach(([a, b, w, h], i) => {
    g.fillStyle = pal[Math.floor(hash(x, y, i) * pal.length)]; g.fillRect(px + a, py + b, w, h);
    g.fillStyle = grout; g.fillRect(px + a + w - 1, py + b, 1, h); g.fillRect(px + a, py + b + h - 1, w, 1);
    g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(px + a, py + b, w - 1, 1);
  });
  for (let i = 0; i < 4; i++) { g.fillStyle = hash(x, y, 20 + i) < 0.5 ? 'rgba(0,0,0,.14)' : 'rgba(255,255,255,.09)'; g.fillRect(px + Math.floor(hash(x, y, 30 + i) * 14), py + Math.floor(hash(x, y, 40 + i) * 14), 1, 1); }
  if (hash(x, y, 50) < 0.1) { g.fillStyle = 'rgba(30,25,38,.55)'; let cx = 3 + Math.floor(hash(x, y, 51) * 8), cy = 2 + Math.floor(hash(x, y, 52) * 4); for (let i = 0; i < 6; i++) { g.fillRect(px + cx, py + cy, 1, 1); cx += hash(x, y, 60 + i) < 0.5 ? 1 : 0; cy += 1; } }
  if (hash(x, y, 70) < 0.07) { g.fillStyle = '#5d7a4a'; for (let i = 0; i < 4; i++) g.fillRect(px + 1 + Math.floor(hash(x, y, 71 + i) * 6), py + 1 + Math.floor(hash(x, y, 80 + i) * 5), 1, 1); }
}

function detriti(g, x, y, vicino) {
  const px = x * T, py = y * T;
  const n = vicino === 1 ? 26 : 9;
  for (let i = 0; i < n; i++) {
    const a = Math.floor(hash(x, y, 100 + i) * T), b = Math.floor(hash(x, y, 140 + i) * T), c = hash(x, y, 180 + i);
    g.fillStyle = c < 0.5 ? '#26212d' : c < 0.85 ? '#332d3b' : '#423b4b'; g.fillRect(px + a, py + b, 2, 1 + (c > .6 ? 1 : 0));
  }
}

const CAP = '#90879c', CAPL = '#b6adc1', SCURO = '#17141b', FACCIA = '#463e50', MALTA = '#322c3b';
function facciaNord(g, x, y) {          // muro visto da davanti sopra la cella (x, y)
  const px = x * T, y0 = y * T - 6;
  g.fillStyle = SCURO; g.fillRect(px, y0 - 1, T, 1);
  g.fillStyle = CAP; g.fillRect(px, y0, T, 3); g.fillStyle = CAPL; g.fillRect(px, y0, T, 1);
  g.fillStyle = FACCIA; g.fillRect(px, y0 + 3, T, 8);
  g.fillStyle = MALTA;
  for (let r = 0; r < 2; r++) { g.fillRect(px, y0 + 7 + r * 0, T, 0); }
  g.fillRect(px, y0 + 6, T, 1); g.fillRect(px, y0 + 10, T, 1);
  for (let j = 0; j < 2; j++) { const off = j ? 4 : 0; for (let a = off; a < T; a += 8) g.fillRect(px + a, y0 + 3 + j * 4, 1, 3); }
  g.fillStyle = 'rgba(255,255,255,.06)'; for (let a = 0; a < T; a += 4) g.fillRect(px + a + 1, y0 + 4, 2, 1);
  g.fillStyle = '#221d29'; g.fillRect(px, y0 + 10, T, 1);
}
function bordoSottile(g, x, y, sopra, sotto) {   // parete vista dall'alto lungo la linea y
  const px = x * T, py = y * T;
  g.fillStyle = SCURO; if (sopra) g.fillRect(px, py - 3, T, 1); if (sotto) g.fillRect(px, py + 2, T, 1);
  g.fillStyle = CAP; g.fillRect(px, py - (sopra ? 2 : 1), T, (sopra ? 2 : 1) + (sotto ? 2 : 1)); g.fillStyle = CAPL; g.fillRect(px, py - 1, T, 1);
}
function bordoVerticale(g, x, y) {
  const px = x * T, py = y * T;
  g.fillStyle = SCURO; g.fillRect(px - 2, py - 2, 1, T + 4); g.fillRect(px + 1, py - 2, 1, T + 4);
  g.fillStyle = CAP; g.fillRect(px - 1, py - 2, 2, T + 4); g.fillStyle = CAPL; g.fillRect(px - 1, py - 2, 1, T + 4);
}
function torcia(g, x, y) {
  const px = x * T + 8, py = y * T - 5;
  g.fillStyle = '#2a2430'; g.fillRect(px - 1, py + 1, 2, 4); g.fillStyle = '#5b4a3a'; g.fillRect(px - 2, py, 4, 2); g.fillStyle = '#7a6046'; g.fillRect(px - 1, py, 2, 1);
}


// ---------- porte animate ----------
function disegnaPorta(g, p, camX, camY) {
  const px = p.x * T - camX, py = p.y * T - camY, a = p.aperta;
  const pietra = (x, y, w, h) => { g.fillStyle = SCURO; g.fillRect(x - 1, y - 1, w + 2, h + 2); g.fillStyle = CAP; g.fillRect(x, y, w, h); g.fillStyle = CAPL; g.fillRect(x, y, w, 1); };
  if (p.orizz) {
    pietra(px, py - 3, 2, 6); pietra(px + 14, py - 3, 2, 6);
    g.fillStyle = '#2f2a38'; g.fillRect(px + 2, py - 3, 12, 6);
    const w = a > 0.66 ? 2 : a > 0.33 ? 5 : 12;
    g.fillStyle = '#7b4f26'; g.fillRect(px + 2, py - 3, w, 6);
    g.fillStyle = '#5a3716'; for (let i = 2; i < w; i += 3) g.fillRect(px + 2 + i, py - 3, 1, 6);
    g.fillStyle = '#3a3a42'; g.fillRect(px + 2, py - 2, w, 1); g.fillRect(px + 2, py + 1, w, 1);
    if (a < 0.34) { g.fillStyle = '#d6b24a'; g.fillRect(px + 10, py, 1, 1); }
  } else {
    pietra(px - 3, py, 6, 2); pietra(px - 3, py + 14, 6, 2);
    g.fillStyle = '#2f2a38'; g.fillRect(px - 2, py + 2, 4, 12);
    const h = a > 0.66 ? 2 : a > 0.33 ? 5 : 12;
    g.fillStyle = '#7b4f26'; g.fillRect(px - 2, py + 2, 4, h);
    g.fillStyle = '#5a3716'; for (let i = 2; i < h; i += 3) g.fillRect(px - 2, py + 2 + i, 4, 1);
    g.fillStyle = '#3a3a42'; g.fillRect(px - 2, py + 2, 1, h); g.fillRect(px + 1, py + 2, 1, h);
  }
}



// ---------- dungeon costruito dal modulo ----------
let D = null;   // dungeon corrente
function costruisci(def) {
  const M = 3, celle = def.stanze.map(s => celleDi(s));
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const cs of celle) for (const [x, y] of cs) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const W = x1 - x0 + 1 + 2 * M, H = y1 - y0 + 1 + 2 * M, ox = M - x0, oy = M - y0;
  const stanza = new Int16Array(W * H).fill(-1), corridoio = new Uint8Array(W * H), stanzaK = def.stanze.map(() => []);
  def.stanze.forEach((s, i) => { for (const [x, y] of celle[i]) { const k = (y + oy) * W + x + ox; stanza[k] = i; stanzaK[i].push(k); if (s.tipo === 'corridoio') corridoio[k] = 1; } });
  const idx = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? -1 : y * W + x;
  const porte = new Map(), portaPerK = new Map();
  for (const p of def.porte || []) {
    const [dx, dy] = LATI[p.lato], x = p.x + ox, y = p.y + oy, orizz = dy !== 0, linea = orizz ? (dy < 0 ? y : y + 1) : (dx < 0 ? x : x + 1);
    const chiave = orizz ? `h:${x},${linea}` : `v:${linea},${y}`, k = chiavePorta(p);
    const o = { chiave, k, orizz, x: orizz ? x : linea, y: orizz ? linea : y, segreta: p.tipo === 'segreta', aperta: 0, a: idx(x, y), b: idx(x + dx, y + dy) };
    porte.set(chiave, o); portaPerK.set(k, o);
  }
  const d = {
    def, W, H, ox, oy, stanza, corridoio, stanzaK, idx, porte, portaPerK, nome: def.nome, idStanza: new Map(def.stanze.map((s, i) => [s.id, i])),
    visitata: new Uint8Array(def.stanze.length), rivelate: new Set(), lati: new Map(), adiacenze: [], visibile: new Uint8Array(W * H),
    luceTorce: new Float32Array(W * H), torce: [], bauli: [], trappole: [], riservate: new Set(), base: null, firma: ''
  };
  d.piano = k => k >= 0 && stanza[k] >= 0;
  d.vis = k => k >= 0 && stanza[k] >= 0 && d.visitata[stanza[k]] === 1;
  d.bloccata = p => p.segreta && !d.rivelate.has(p.k);
  calcolaAdiacenze(d);
  d.torce = trovaTorce(d);
  piazzaOggetti(d);
  return d;
}
function calcolaAdiacenze(d) {
  const { W, H } = d, passaggio = k => {
    const out = [], x = k % W, y = (k / W) | 0;
    for (const [dx, dy] of Object.values(LATI)) {
      const n = d.idx(x + dx, y + dy); if (!d.piano(n)) continue;
      if (d.stanza[n] === d.stanza[k]) { out.push(n); continue; }
      const ch = dy ? `h:${x},${dy < 0 ? y : y + 1}` : `v:${dx < 0 ? x : x + 1},${y}`, p = d.porte.get(ch);
      if (p && !d.bloccata(p)) out.push(n);
    }
    return out;
  };
  d.adiacenze = Array.from({ length: W * H }, (_, k) => d.piano(k) ? passaggio(k) : []);
}
function trovaTorce(d) {
  const out = [];
  for (let y = 0; y < d.H; y++) for (let x = 0; x < d.W; x++) {
    const k = y * d.W + x; if (!d.piano(k)) continue;
    const dx = d.idx(x, y - 1); if (d.piano(dx) && d.stanza[dx] === d.stanza[k]) continue;   // solo contro un muro nord
    if (d.porte.has(`h:${x},${y}`)) continue;
    if (hash(x, y, 7) < 0.14 && !out.some(t => Math.hypot(t.x - x, t.y - y) < 4)) out.push({ x, y, k });
  }
  return out;
}
const MODELLI_TRAPPOLA = ['Botola', 'Gas velenoso', 'Lance', 'Masso gigante', 'Dardo', 'Tagliola'];
function vicinoPorta(d, k) { const x = k % d.W, y = (k / d.W) | 0; for (const p of d.porte.values()) if (Math.abs((p.orizz ? p.x + 0.5 : p.x) - (x + 0.5)) < 1.6 && Math.abs((p.orizz ? p.y : p.y + 0.5) - (y + 0.5)) < 1.6) return true; return false; }
function piazzaOggetti(d) {
  d.def.stanze.forEach((s, i) => {
    if (s.tipo === 'corridoio') return;
    const els = elementiDi(s), tes = els.some(e => e.tipo === 'tesoro'), tra = els.find(e => e.tipo === 'trappola'); if (!tes && !tra) return;
    const celle = d.stanzaK[i], libere = () => celle.filter(k => !d.riservate.has(k));
    const ordina = (arr, n) => arr.map(k => [hash(k % d.W, (k / d.W) | 0, n + i), k]).sort((a, b) => a[0] - b[0]).map(a => a[1]);
    if (tes) {
      const buone = libere().filter(k => !vicinoPorta(d, k)), alMuro = buone.filter(k => { const n = d.idx(k % d.W, ((k / d.W) | 0) - 1); return !(d.piano(n) && d.stanza[n] === i); });
      const k = ordina(alMuro.length ? alMuro : buone.length ? buone : libere(), 700)[0];
      if (k !== undefined) { d.riservate.add(k); d.bauli.push({ k, x: (k % d.W) + 0.5, y: ((k / d.W) | 0) + 0.5, stanza: i, aperto: false }); }
    }
    if (tra) {
      const buone = libere().filter(k => !vicinoPorta(d, k)), k = ordina(buone.length ? buone : libere(), 800)[0];
      if (k !== undefined) { d.riservate.add(k); d.trappole.push({ k, x: (k % d.W) + 0.5, y: ((k / d.W) | 0) + 0.5, stanza: i, modello: tra.modello || MODELLI_TRAPPOLA[Math.floor(hash(i, 4, 11) * MODELLI_TRAPPOLA.length)], liv: tra.liv, stato: 0, t: 0 }); }
    }
  });
}

/** Ricalcola ciò che dipende dalle stanze visitate e dalle porte segrete trovate, e ridisegna la tela di base. */
function ricalcola() {
  const st = S.adv.modulo; D.visitata.fill(0);
  for (const id of st.visitate) { const i = D.idStanza.get(id); if (i !== undefined) D.visitata[i] = 1; }
  D.rivelate = new Set(st.rivelate);
  calcolaAdiacenze(D);
  D.lati = new Map();
  const segna = (chiave, lato) => { const e = D.lati.get(chiave) || { sotto: false, sopra: false }; e[lato] = true; D.lati.set(chiave, e); };
  for (let y = 0; y < D.H; y++) for (let x = 0; x < D.W; x++) {
    const k = y * D.W + x; if (!D.vis(k)) continue;
    for (const [dd, [dx, dy]] of Object.entries(LATI)) {
      const n = D.idx(x + dx, y + dy); if (n >= 0 && D.stanza[n] === D.stanza[k]) continue;
      if (dd === 'n') segna(`h:${x},${y}`, 'sotto'); else if (dd === 's') segna(`h:${x},${y + 1}`, 'sopra'); else if (dd === 'o') segna(`v:${x},${y}`, 'dx'); else segna(`v:${x + 1},${y}`, 'sx');
    }
  }
  for (let y = 0; y < D.H; y++) for (let x = 0; x < D.W; x++) {
    const k = y * D.W + x;
    if (D.piano(k)) D.visibile[k] = D.vis(k) ? 1 : 0;
    else { let v = 0; for (let dy = -1; dy <= 1 && !v; dy++) for (let dx = -1; dx <= 1; dx++) if (D.vis(D.idx(x + dx, y + dy))) { v = 1; break; } D.visibile[k] = v; }
  }
  D.luceTorce.fill(0);
  for (const t of D.torce) {
    if (!D.vis(t.k)) continue;
    const dist = new Map([[t.k, 0]]), coda = [t.k];
    for (let i = 0; i < coda.length; i++) { const k = coda[i], dd = dist.get(k); if (dd >= 5) continue; for (const n of D.adiacenze[k]) if (!dist.has(n) && D.vis(n)) { dist.set(n, dd + 1); coda.push(n); } }
    for (const k of dist.keys()) { const e = Math.hypot((k % D.W) - t.x, ((k / D.W) | 0) - t.y); D.luceTorce[k] = Math.max(D.luceTorce[k], Math.max(0, 1 - Math.max(0, e - 1) / 3.6) * 0.85); }
  }
  D.base = disegnaBase(D);
}

function disegnaBase(D) {
  const c = document.createElement('canvas'); c.width = D.W * T; c.height = D.H * T; const g = c.getContext('2d');
  g.fillStyle = '#0b0a0e'; g.fillRect(0, 0, c.width, c.height);
  for (let y = 0; y < D.H; y++) for (let x = 0; x < D.W; x++) {
    const k = y * D.W + x; if (D.vis(k)) continue;
    let vic = 0;
    for (let dy = -2; dy <= 2 && vic !== 1; dy++) for (let dx = -2; dx <= 2; dx++) { if (D.vis(D.idx(x + dx, y + dy))) { vic = Math.max(Math.abs(dx), Math.abs(dy)) <= 1 ? 1 : 2; if (vic === 1) break; } }
    if (vic) detriti(g, x, y, vic);
  }
  for (let y = 0; y < D.H; y++) for (let x = 0; x < D.W; x++) { const k = y * D.W + x; if (D.vis(k)) pavimento(g, x, y, D.corridoio[k]); }
  const chiaveDi = ch => { const [t, rr] = ch.split(':'); const [a, b] = rr.split(',').map(Number); return [t, a, b]; };
  const attivo = ch => { const p = D.porte.get(ch); return !p || D.bloccata(p); };   // lato murato (anche una porta segreta non ancora trovata)
  for (const [ch, e] of D.lati) {
    const [t, a, b] = chiaveDi(ch); if (!attivo(ch)) continue;
    if (t === 'h' && !(e.sotto && !e.sopra)) bordoSottile(g, a, b, e.sopra, e.sotto);
    else if (t === 'v') bordoVerticale(g, a, b);
  }
  for (const [ch, e] of D.lati) { const [t, a, b] = chiaveDi(ch); if (!attivo(ch)) continue; if (t === 'h' && e.sotto && !e.sopra) facciaNord(g, a, b); }
  for (const t of D.torce) if (D.vis(t.k)) torcia(g, t.x, t.y);
  return c;
}

// ---------- eroi, mostri ed effetti ----------
const effetti = [];
let scossa = 0;
function scintille(x, y, col, n, forza = 40, grav = true) {
  for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = forza * (0.4 + Math.random() * 0.8); effetti.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 20, vita: 0.3 + Math.random() * 0.25, col, g: grav }); }
}
const veroi = new Map();    // id dell'eroe -> figura
let mostri = [], sigInc = null, incPrec = null, giro = 0, primo = true;
const cellaDi = f => D.idx(Math.floor(f.x), Math.floor(f.y));
const xy = k => [k % D.W, (k / D.W) | 0];
const cellaFinale = v => v.path.length ? D.idx(v.path[v.path.length - 1][0], v.path[v.path.length - 1][1]) : cellaDi(v);
const spriteEroe = e => [e.culto, e.classe].find(c => c && haSprite(c)) || 'guerriero';
const tessDi = id => S.adv.tessere.find(t => t.id === id);
const stanzaDiTessera = t => (t && t.stanzaModulo !== undefined) ? D.idStanza.get(t.stanzaModulo) : undefined;

function bfs(a, b, bl = new Set()) {
  if (a === b) return [];
  const prec = new Map([[a, -1]]), coda = [a];
  for (let i = 0; i < coda.length; i++) { const k = coda[i]; if (k === b) break; for (const n of D.adiacenze[k]) if (!prec.has(n) && !bl.has(n)) { prec.set(n, k); coda.push(n); } }
  if (!prec.has(b)) return null;
  const out = []; for (let k = b; k !== a; k = prec.get(k)) out.push(k); return out.reverse();
}
const cellaMostri = () => new Set(mostri.filter(m => m.morte == null).map(m => m.k));
function escluse(tranne) { const s = new Set(D.riservate); for (const m of mostri) s.add(m.k); for (const v of veroi.values()) if (v !== tranne) s.add(cellaFinale(v)); return s; }
/** Le prime `n` celle libere della stanza `si`, in ordine di distanza da `da` (a passi, anche attraverso le porte). */
function celleLibere(si, n, da, escl, soloStanza = false) {
  const start = da ?? D.stanzaK[si][0], vis = new Set([start]), coda = [start], out = [];
  for (let i = 0; i < coda.length && out.length < n; i++) {
    const k = coda[i]; if (D.stanza[k] === si && !escl.has(k)) out.push(k);
    for (const q of D.adiacenze[k]) if (!vis.has(q) && (!soloStanza || D.stanza[q] === si)) { vis.add(q); coda.push(q); }
  }
  return out;
}
const ruotaVerso = (f, dx, dy) => { f.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'e' : 'o') : (dy > 0 ? 's' : 'n'); };
function lancio(v, m) {   // l'eroe (o il mostro) scatta verso il bersaglio
  const dx = m.x - v.x, dy = m.y - v.y, d = Math.hypot(dx, dy) || 1;
  if (v.def !== undefined || v.spr !== undefined) ruotaVerso(v, dx, dy);
  v.atk = { t: 0, dx: dx / d, dy: dy / d };
}
const eroiIn = si => [...veroi.values()].filter(v => v.stanza === si);

function sincEroi() {
  const lista = ordineMarcia().filter(e => e.stato !== 'morto' && !e.svanito), ids = new Set(lista.map(e => e.id));
  for (const [id, v] of [...veroi]) if (!ids.has(id)) { scintille(v.x * T, v.y * T - 8, '#8a8494', 10, 30, false); veroi.delete(id); }
  lista.forEach((e, i) => {
    const si = stanzaDiTessera(tessDi(e.posizione || S.adv.stanzaCorrente)); if (si === undefined) return;
    let v = veroi.get(e.id);
    if (!v) {
      v = { id: e.id, spr: spriteEroe(e), x: 0, y: 0, dir: 's', walk: 0, moving: false, path: [], delay: 0, stanza: si, pv: e.pv, atk: null, ferito: 0, nome: e.nome };
      const k = celleLibere(si, 1, null, escluse(null), true)[0] ?? D.stanzaK[si][0]; [v.x, v.y] = xy(k).map(c => c + 0.5); veroi.set(e.id, v);
    } else if (v.stanza !== si) {   // il gruppo passa in un'altra stanza: gli eroi ci camminano attraverso la porta
      v.stanza = si; const da = cellaFinale(v), k = celleLibere(si, 1, da, escluse(v))[0];
      if (k !== undefined) { const p = bfs(da, k, cellaMostri()) || bfs(da, k); if (p) { if (!v.path.length) v.delay = i * 0.24; v.path.push(...p.map(xy)); } }
    }
    v.spr = spriteEroe(e); v.nome = e.nome; v.pvMax = e.pvMax;
    if (!primo && e.pv < v.pv) {   // ferito: lampeggia e il mostro più vicino scatta verso di lui
      v.ferito = 0.6; effetti.push({ x: v.x * T + 4, y: v.y * T - 12, vy: -18, vita: 0.9, testo: `-${v.pv - e.pv}`, col: '#ff6a5a' });
      const vicino = mostri.filter(m => m.morte == null && m.stanza === v.stanza).sort((a, b) => Math.hypot(a.x - v.x, a.y - v.y) - Math.hypot(b.x - v.x, b.y - v.y))[0]; if (vicino) lancio(vicino, v);
    } else if (!primo && e.pv > v.pv) effetti.push({ x: v.x * T + 4, y: v.y * T - 12, vy: -16, vita: 0.9, testo: `+${e.pv - v.pv}`, col: '#7ddc7a' });
    v.pv = e.pv;
  });
}

function schiera(si) {   // gli eroi si dispongono attorno ai mostri
  const vivi = mostri.filter(m => m.morte == null && m.stanza === si); if (!vivi.length) return;
  const hs = eroiIn(si), occ = new Set(escluse(null)); let ordine = 0;
  const cand = celleLibere(si, hs.length + 4, vivi[0].k, occ, true).filter(k => !vivi.some(m => m.k === k));
  for (const v of hs) {
    const k = cand[ordine++]; if (k === undefined) break;
    const da = cellaFinale(v), p = bfs(da, k, cellaMostri()); if (p && p.length) { if (!v.path.length) v.delay = ordine * 0.18; v.path.push(...p.map(xy)); }
  }
}
function creaMostri(inc, si) {
  const spr = idSpriteMostro({ id: inc.id, nome: inc.nome, tag: inc.tag, maggiore: !inc.minore }), n = inc.minore ? Math.min(MAX_MOSTRI, Math.max(1, inc.n)) : 1;
  const hs = eroiIn(si); let cx = 0, cy = 0;
  for (const v of hs) { const [x, y] = xy(cellaFinale(v)); cx += x; cy += y; } if (hs.length) { cx /= hs.length; cy /= hs.length; }
  const cand = D.stanzaK[si].filter(k => !D.riservate.has(k) && !vicinoPorta(D, k)).sort((a, b) => Math.hypot(xy(b)[0] - cx, xy(b)[1] - cy) - Math.hypot(xy(a)[0] - cx, xy(a)[1] - cy));
  const ancora = cand[0] ?? D.stanzaK[si][0], celle = celleLibere(si, n, ancora, escluse(null), true);
  mostri = celle.map((k, i) => ({ id: spr, nome: inc.nome, stanza: si, k, x: xy(k)[0] + 0.5, y: xy(k)[1] + 0.5, capo: !inc.minore, pv: inc.pv, pvMax: inc.pvMax, fase: hash(k, i, 9) * 6, guarda: 's', nuovo: 1.4, morte: null, lampo: 0, atk: null }));
  schiera(si);
}
function colpoAMostro(m, danno) {
  m.lampo = 0.16; const px = m.x * T, py = m.y * T - 6; scintille(px, py, '#f2c230', 6); scintille(px, py, '#d8483a', 4);
  if (danno) effetti.push({ x: px + 4, y: py - 10, vy: -18, vita: 0.8, testo: `-${danno}`, col: '#ff6a5a' });
  const hs = eroiIn(m.stanza).sort((a, b) => Math.hypot(a.x - m.x, a.y - m.y) - Math.hypot(b.x - m.x, b.y - m.y)); if (hs.length) lancio(hs[giro++ % Math.min(2, hs.length)], m);
}
function uccidi(m) { colpoAMostro(m, 0); m.morte = DUR_MORTE; scintille(m.x * T, m.y * T - 2, '#8a8494', 12, 30, false); }
function sincIncontro() {
  const inc = S.adv.incontro, att = !!inc && inc.stato !== 'finito';
  const si = att ? stanzaDiTessera(tessDi(inc.tessera || S.adv.stanzaCorrente)) : undefined;
  const sig = att && si !== undefined ? `${inc.tabella}|${inc.id}|${inc.nome}|${inc.nIniziale}|${si}` : null;
  if (sig !== sigInc) {   // incontro nuovo, oppure finito: i mostri rimasti escono di scena
    const resto = mostri.filter(m => m.morte == null);
    if (resto.length && incPrec && !primo) uccidi(resto[0]);
    for (const m of resto) if (m.morte == null) m.morte = DUR_MORTE + Math.random() * 0.25;
    sigInc = sig; incPrec = null;
    if (sig && !primo) creaMostri(inc, si); else if (sig) { creaMostri(inc, si); for (const m of mostri) m.nuovo = 0; }
  } else if (sig) {
    const vivi = mostri.filter(m => m.morte == null), voluti = inc.minore ? Math.min(MAX_MOSTRI, Math.max(0, inc.n)) : 1;
    if (incPrec && (inc.n < incPrec.n || inc.pv < incPrec.pv) && vivi.length) {
      if (vivi.length > voluti) uccidi(vivi[vivi.length - 1]); else colpoAMostro(vivi[0], Math.max(0, incPrec.pv - inc.pv));
    }
    mostri.filter(m => m.morte == null).forEach(m => { m.pv = inc.pv; m.pvMax = inc.pvMax; });
  }
  if (sig) incPrec = { n: inc.n, pv: inc.pv };
  mostri = mostri.filter(m => m.morte == null || m.morte > -1);
}
function sincOggetti() {
  const stanzaInc = sigInc ? D.idStanza.get(tessDi(S.adv.incontro.tessera || S.adv.stanzaCorrente)?.stanzaModulo) : undefined;
  for (const b of D.bauli) {
    const ap = D.visitata[b.stanza] === 1 && stanzaInc !== b.stanza;
    if (ap && !b.aperto && !primo) { scintille(b.x * T, b.y * T - 6, '#f4d850', 14, 35); scintille(b.x * T, b.y * T - 6, '#fff0a0', 6, 25); }
    b.aperto = ap;
  }
  for (const tr of D.trappole) {
    if (tr.stato === 0 && D.visitata[tr.stanza] === 1) {
      if (primo) tr.stato = 2;
      else {
        tr.stato = 1; tr.t = 0; const px = tr.x * T, py = tr.y * T - 2, m = tr.modello;
        if (/gas/i.test(m)) for (let i = 0; i < 18; i++) effetti.push({ x: px + (Math.random() - 0.5) * 12, y: py, vx: (Math.random() - 0.5) * 18, vy: -6 - Math.random() * 14, vita: 0.9 + Math.random() * 0.6, col: i % 2 ? '#6aaa3a' : '#a6dc5a' });
        else if (/masso/i.test(m)) { scintille(px, py, '#8a8494', 14, 50); scossa = 0.3; }
        else scintille(px, py, /botola/i.test(m) ? '#3a3040' : '#d8d4e0', 10, 45);
      }
    }
  }
}
/** Allinea le figure sullo schermo allo stato del gioco (eroi, mostri dell'incontro, bauli e trappole). */
function sincronizza() {
  if (!attiva()) return;
  const def = S.adv.modulo.def;
  if (!D || D.def !== def) { D = costruisci(def); veroi.clear(); mostri = []; sigInc = null; incPrec = null; primo = true; D.firma = ''; }
  const st = S.adv.modulo, firma = `${st.visitate.join(',')}|${st.rivelate.join(',')}`;
  if (firma !== D.firma) { D.firma = firma; ricalcola(); }
  sincEroi(); sincIncontro(); sincOggetti();
  primo = false;
}

// ---------- disegno di eroi, mostri, bauli ----------
const tele = new Map();
function telaSprite(id, dir, passo) {
  const vista = dir === 's' ? 'fronte' : dir === 'n' ? 'dietro' : 'lato', specchiata = dir === 'o';
  const k = `${id}|${vista}|${passo}|${specchiata}`; if (tele.has(k)) return tele.get(k);
  const c = sprite(id, vista, passo).canvas(1); let out = c;
  if (specchiata) { out = document.createElement('canvas'); out.width = out.height = c.width; const g2 = out.getContext('2d'); g2.translate(c.width, 0); g2.scale(-1, 1); g2.drawImage(c, 0, 0); }
  tele.set(k, out); return out;
}
function barraPV(g, x, y, pv, pvMax, col = '#d8483a') { const w = 12; r(g, '#17141b', x - w / 2 - 1, y - 1, w + 2, 4); r(g, '#5a1a1a', x - w / 2, y, w, 2); r(g, col, x - w / 2, y, Math.max(pv > 0 ? 1 : 0, Math.round(w * Math.max(0, pv) / Math.max(1, pvMax))), 2); }
function disegnaEroe(g, v, x, y) {
  const mov = v.moving, fase = mov ? Math.floor(v.walk * 2.2) % 4 : 0, passo = fase === 1 ? 1 : fase === 3 ? 2 : 0, su = mov && passo === 0 ? 1 : 0;
  r(g, 'rgba(0,0,0,.38)', x - 6, y - 2, 12, 2); r(g, 'rgba(0,0,0,.25)', x - 5, y - 3, 10, 1);
  const lan = v.atk ? Math.sin(Math.min(1, v.atk.t / DUR_COLPO) * Math.PI) * 5 : 0;
  const tela = telaSprite(v.spr, v.dir, passo), px = Math.round(x - 12 + (v.atk ? v.atk.dx * lan : 0)), py = Math.round(y - 23 - su + (v.atk ? v.atk.dy * lan * 0.6 : 0));
  g.drawImage(tela, px, py);
  if (v.ferito > 0 && Math.floor(v.ferito * 16) % 2) { g.globalAlpha = 0.65; g.drawImage(tintaRossa(tela), px, py); g.globalAlpha = 1; }
  if (v.pvMax > 0 && v.pv < v.pvMax) barraPV(g, x, y - 26, v.pv, v.pvMax, '#58b858');
}
const teleM = new Map();
function telaMostro(id, specchiata, lampo) {
  const k = id + (specchiata ? '|o' : '') + (lampo ? '|f' : ''); if (teleM.has(k)) return teleM.get(k);
  const c = sprite(id).canvas(1); let out = c;
  if (specchiata) { out = document.createElement('canvas'); out.width = out.height = c.width; const g2 = out.getContext('2d'); g2.translate(c.width, 0); g2.scale(-1, 1); g2.drawImage(c, 0, 0); }
  if (lampo) { const f = document.createElement('canvas'); f.width = f.height = out.width; const g3 = f.getContext('2d'); g3.drawImage(out, 0, 0); g3.globalCompositeOperation = 'source-in'; g3.fillStyle = '#fff'; g3.fillRect(0, 0, f.width, f.height); out = f; }
  teleM.set(k, out); return out;
}
function disegnaMostro(g, m, x, y, t) {
  const bob = Math.floor(t * 1.8 + m.fase) % 2 ? 1 : 0, morente = m.morte != null, a = morente ? Math.max(0, m.morte / DUR_MORTE) : 1;
  const specchia = DISEGNO_FISSO(m.id) && ((m.guarda === 'e') !== GUARDA_DESTRA.has(m.id));
  const tremo = m.lampo > 0 ? (Math.floor(t * 40) % 2 ? 1 : -1) : 0, lan = m.atk ? Math.sin(Math.min(1, m.atk.t / DUR_COLPO) * Math.PI) * 5 : 0;
  r(g, 'rgba(0,0,0,.38)', x - 6, y - 2, 12, 2); r(g, 'rgba(0,0,0,.25)', x - 5, y - 3, 10, 1);
  g.globalAlpha = a;
  g.drawImage(telaMostro(m.id, specchia, m.lampo > 0 || (morente && Math.floor(t * 20) % 2)), Math.round(x - 12 + tremo + (m.atk ? m.atk.dx * lan : 0)), Math.round(y - 23 - (m.nuovo > 0 ? bob : 0) + (morente ? (1 - a) * 6 : 0) + (m.atk ? m.atk.dy * lan * 0.6 : 0)));
  g.globalAlpha = 1;
  if (!morente && m.pvMax > 1 && m.capo) barraPV(g, x, y - 25, m.pv, m.pvMax);
  if (m.nuovo > 0 && !morente) { const ey = Math.round(y - 29 - (Math.floor(t * 5) % 2)); r(g, '#17141b', x - 2, ey - 1, 4, 9); r(g, '#f2c230', x - 1, ey, 2, 5); r(g, '#f2c230', x - 1, ey + 6, 2, 1); }
}
function disegnaBaule(g, x, y, ap) {
  const bx = Math.round(x) - 7, by = Math.round(y) - 12;
  r(g, 'rgba(0,0,0,.35)', bx, by + 11, 14, 2);
  r(g, '#2a1a10', bx, by + 4, 14, 8); r(g, '#8a5a2a', bx + 1, by + 7, 12, 4); r(g, '#6a4220', bx + 1, by + 9, 12, 1);
  if (ap) {
    r(g, '#3a2410', bx + 1, by + 4, 12, 3);
    r(g, '#2a1a10', bx, by - 2, 14, 5); r(g, '#a06a30', bx + 1, by - 1, 12, 3);
    r(g, '#f4d850', bx + 3, by + 5, 2, 1); r(g, '#f4d850', bx + 7, by + 4, 3, 1); r(g, '#fff0a0', bx + 9, by + 5, 1, 1);
  } else {
    r(g, '#a06a30', bx + 1, by + 4, 12, 4); r(g, '#c88a48', bx + 1, by + 4, 12, 1);
    r(g, '#c8b050', bx + 3, by + 4, 2, 8); r(g, '#c8b050', bx + 9, by + 4, 2, 8); r(g, '#e8d060', bx + 6, by + 7, 2, 3); r(g, '#2a1a10', bx + 7, by + 8, 1, 1);
  }
}
function disegnaTrappola(g, tr, cx, cy) {   // segno rimasto dopo lo scatto
  const x = Math.round(tr.x * T - cx), y = Math.round(tr.y * T - cy), m = tr.modello;
  if (/botola/i.test(m)) { r(g, '#3a3040', x - 6, y - 5, 12, 10); r(g, '#0c0a10', x - 5, y - 4, 10, 8); r(g, '#7a5a30', x - 5, y - 4, 10, 2); }
  else if (/gas/i.test(m)) { g.globalAlpha = .45; r(g, '#6aaa3a', x - 6, y - 3, 12, 6); r(g, '#8ac84a', x - 3, y - 5, 6, 4); g.globalAlpha = 1; }
  else if (/lance/i.test(m)) { for (const [a, b] of [[-5, -4], [1, -4], [-5, 1], [1, 1]]) { r(g, '#17141b', x + a, y + b, 4, 4); r(g, '#8a8494', x + a + 1, y + b + 1, 2, 2); } }
  else if (/masso/i.test(m)) { r(g, '#4a4552', x - 6, y - 2, 12, 6); r(g, '#6a6470', x - 5, y - 4, 7, 5); r(g, '#85808f', x - 3, y - 5, 4, 2); r(g, '#5a5462', x + 2, y - 1, 5, 4); }
  else if (/dardo/i.test(m)) { r(g, '#17141b', x - 1, y - 1, 3, 3); r(g, '#8a8494', x - 5, y, 6, 1); r(g, '#c23a3a', x - 6, y - 1, 2, 3); }
  else { r(g, '#17141b', x - 6, y - 3, 12, 7); r(g, '#8a8494', x - 5, y - 2, 10, 1); r(g, '#8a8494', x - 5, y + 2, 10, 1); for (let a = -4; a < 5; a += 2) { r(g, '#b8b2c4', x + a, y - 1, 1, 1); r(g, '#b8b2c4', x + a, y + 1, 1, 1); } }
}

const tinte = new WeakMap();
function tintaRossa(c) {
  if (tinte.has(c)) return tinte.get(c);
  const f = document.createElement('canvas'); f.width = c.width; f.height = c.height; const g2 = f.getContext('2d'); g2.drawImage(c, 0, 0); g2.globalCompositeOperation = 'source-in'; g2.fillStyle = '#ff3a2a'; g2.fillRect(0, 0, f.width, f.height); tinte.set(c, f); return f;
}


// ---------- movimento ----------
function avanza(h, dt) {
  if (h.delay > 0) { h.delay -= dt; return; }
  let resto = VELOCITA * dt;
  while (resto > 1e-6 && h.path.length) {
    const [tx, ty] = h.path[0], dx = tx + 0.5 - h.x, dy = ty + 0.5 - h.y, d = Math.hypot(dx, dy);
    if (d < 1e-6) { h.path.shift(); continue; }
    const m = Math.min(d, resto); h.x += dx / d * m; h.y += dy / d * m; resto -= m; h.walk += m; ruotaVerso(h, dx, dy);
    if (m >= d - 1e-6) h.path.shift();
  }
  h.moving = h.path.length > 0;
}

// ---------- luce e nebbia ----------
let luceEroi = null, luceVuoto = null;
function aggiornaLuce() {
  const n = D.W * D.H; if (!luceEroi || luceEroi.length !== n) { luceEroi = new Float32Array(n); luceVuoto = new Uint8Array(n); }
  luceEroi.fill(99); luceVuoto.fill(0);
  for (const h of veroi.values()) {
    const k0 = cellaDi(h), dist = new Map([[k0, 0]]), coda = [k0];
    for (let i = 0; i < coda.length; i++) { const k = coda[i], d = dist.get(k); if (d >= 10) continue; for (const nn of D.adiacenze[k]) if (!dist.has(nn) && D.vis(nn)) { dist.set(nn, d + 1); coda.push(nn); } }
    for (const k of dist.keys()) {
      const e = Math.hypot((k % D.W) + 0.5 - h.x, ((k / D.W) | 0) + 0.5 - h.y); if (e > 8.5) continue;
      if (e < luceEroi[k]) luceEroi[k] = e;
      const x = k % D.W, y = (k / D.W) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const q = D.idx(x + dx, y + dy); if (q >= 0 && !D.piano(q)) luceVuoto[q] = 1; }
    }
  }
}

// ---------- ciclo di disegno ----------
let host, mapHost, cv, ctx, info, vw = 0, vh = 0, scala = 3, scalaUtente = 0, raf = 0, ultimo = 0, libera = false, stanzaCam = -2;
const cam = { x: 0, y: 0, ok: false };
let cx0 = 0, cy0 = 0;
function uscitePossibili() {
  if (!D || (S.adv.incontro && S.adv.incontro.stato !== 'finito')) return [];
  const cur = tessDi(S.adv.stanzaCorrente); if (!cur || cur.stanzaModulo === undefined) return [];
  return porteDi(D.def, cur.stanzaModulo).filter(p => p.tipo !== 'segreta' || D.rivelate.has(p.k)).map(u => ({ u, p: D.portaPerK.get(u.k) })).filter(x => x.p);
}
function disegna(t, dt) {
  const g = ctx;
  for (const v of veroi.values()) { avanza(v, dt); if (v.atk && (v.atk.t += dt) > DUR_COLPO) v.atk = null; if (v.ferito > 0) v.ferito -= dt; }
  for (const m of mostri) { if (m.lampo > 0) m.lampo -= dt; if (m.morte != null) m.morte -= dt; if (m.nuovo > 0) m.nuovo -= dt; if (m.atk && (m.atk.t += dt) > DUR_COLPO) m.atk = null; if (m.morte == null) { let dm = 1e9, vx = 0; for (const v of veroi.values()) { const d = Math.hypot(v.x - m.x, v.y - m.y); if (d < dm) { dm = d; vx = v.x - m.x; } } if (dm < 9) m.guarda = vx >= 0 ? 'e' : 'o'; } }
  for (const e of effetti) { e.vita -= dt; e.x += (e.vx || 0) * dt; e.y += (e.vy || 0) * dt; if (e.g) e.vy += 120 * dt; }
  for (let i = effetti.length - 1; i >= 0; i--) if (effetti[i].vita <= 0) effetti.splice(i, 1);
  for (const tr of D.trappole) if (tr.stato === 1 && (tr.t += dt) > 0.8) tr.stato = 2;
  if (scossa > 0) scossa -= dt;
  aggiornaLuce();
  // camera: segue il gruppo finché l'utente non la sposta; torna a seguirlo quando cambia stanza
  const capo = [...veroi.values()][0], corr = tessDi(S.adv.stanzaCorrente), sc = stanzaDiTessera(corr) ?? -1;
  if (sc !== stanzaCam) { stanzaCam = sc; libera = false; }
  const bx = D.W * T, by = D.H * T;
  if (!libera && capo) {
    const hs = [...veroi.values()]; let mx = 0, my = 0; for (const h of hs) { mx += h.x; my += h.y; } mx = mx / hs.length * T; my = my / hs.length * T;
    const tx = mx - vw / 2, ty = my - vh / 2;
    if (!cam.ok) { cam.x = tx; cam.y = ty; cam.ok = true; } else { cam.x += (tx - cam.x) * Math.min(1, dt * 5); cam.y += (ty - cam.y) * Math.min(1, dt * 5); }
  }
  const sx = scossa > 0 ? Math.round((Math.random() - 0.5) * 3) : 0, sy = scossa > 0 ? Math.round((Math.random() - 0.5) * 3) : 0;
  const cx = cx0 = Math.round(cam.x) + sx, cy = cy0 = Math.round(cam.y) + sy;
  g.fillStyle = '#0b0a0e'; g.fillRect(0, 0, vw, vh);
  g.drawImage(D.base, cx, cy, vw, vh, 0, 0, vw, vh);
  for (const p of D.porte.values()) {   // porte animate (si aprono quando un eroe è vicino)
    if (D.bloccata(p) || (!D.vis(p.a) && !D.vis(p.b))) continue;
    const vicino = [...veroi.values()].some(h => Math.hypot(h.x - (p.orizz ? p.x + 0.5 : p.x), h.y - (p.orizz ? p.y : p.y + 0.5)) < 1.45);
    p.aperta += ((vicino ? 1 : 0) - p.aperta) * Math.min(1, dt * 9);
    disegnaPorta(g, p, cx, cy);
  }
  for (const o of D.torce) {   // fiamme
    if (!D.vis(o.k)) continue;
    const f = Math.floor(t * 8 + o.x * 3) % 3, px = o.x * T + 8 - cx, py = o.y * T - 8 - cy;
    r(g, '#ff7a1f', px - 1, py + 1 - (f === 1 ? 1 : 0), 2, 3 + (f === 1 ? 1 : 0)); r(g, '#ffd36a', px, py + 2 - (f === 1 ? 1 : 0), 1, 2); if (f === 2) r(g, '#ffb03a', px - 1, py, 1, 1);
  }
  for (const tr of D.trappole) if (tr.stato > 0 && D.vis(tr.k)) disegnaTrappola(g, tr, cx, cy);
  for (const b of D.bauli) if (D.vis(b.k)) disegnaBaule(g, b.x * T - cx, b.y * T + 6 - cy, b.aperto);
  // figure dal fondo in su; i mostri si vedono solo dove arriva la luce degli eroi
  const figure = [...veroi.values()].map(h => ({ h })).concat(mostri.filter(m => luceEroi[m.k] <= 7.5 || m.morte != null).map(m => ({ m })));
  figure.sort((a, b) => (a.h || a.m).y - (b.h || b.m).y).forEach(({ h, m }) => h ? disegnaEroe(g, h, Math.round(h.x * T - cx), Math.round(h.y * T + 6 - cy)) : disegnaMostro(g, m, Math.round(m.x * T - cx), Math.round(m.y * T + 6 - cy), t));
  // porte da cui il gruppo può proseguire: rombo dorato che pulsa
  for (const { u, p } of uscitePossibili()) {
    const px = (p.orizz ? p.x * T + 8 : p.x * T) - cx, py = (p.orizz ? p.y * T : p.y * T + 8) - cy, su = Math.floor(t * 3) % 2, nuova = !S.adv.modulo.visitate.includes(u.verso);
    const col = nuova ? '#f2c230' : '#9a9ab0'; r(g, '#17141b', px - 3, py - 14 - su, 6, 6); r(g, col, px - 2, py - 13 - su, 4, 4); r(g, '#fff4b0', px - 1, py - 12 - su, 1, 1);
  }
  for (const e of effetti) {
    const x = Math.round(e.x - cx), y = Math.round(e.y - cy);
    if (e.testo) { g.font = 'bold 8px monospace'; g.textAlign = 'center'; g.fillStyle = '#17141b'; g.fillText(e.testo, x + 1, y + 1); g.fillStyle = e.col; g.globalAlpha = Math.min(1, e.vita * 3); g.fillText(e.testo, x, y); g.globalAlpha = 1; }
    else { g.fillStyle = e.col; g.globalAlpha = Math.min(1, e.vita * 4); g.fillRect(x, y, 2, 2); g.globalAlpha = 1; }
  }
  if (mappa.nebbia.attiva) {   // luce: blocchi da 4 pixel con sfumatura a gradini
    const B = 4, x0 = Math.floor(cx / B), y0 = Math.floor(cy / B), x1 = Math.ceil((cx + vw) / B), y1 = Math.ceil((cy + vh) / B), sfarfalla = 0.92 + 0.08 * Math.sin(t * 9), hs = [...veroi.values()];
    for (let by2 = y0; by2 < y1; by2++) for (let bx2 = x0; bx2 < x1; bx2++) {
      const wx = bx2 * B + B / 2, wy = by2 * B + B / 2, k = D.idx(Math.floor(wx / T), Math.floor(wy / T));
      let a = 1;
      if (k >= 0 && D.visibile[k]) {
        let L = 0;
        if (D.piano(k) ? luceEroi[k] < 90 : luceVuoto[k]) { let dm = 99; for (const h of hs) dm = Math.min(dm, Math.hypot(wx / T - h.x, wy / T - h.y)); L = Math.max(0, Math.min(1, 1 - (dm - 3.2) / 5.4)); }
        L = Math.max(L, D.luceTorce[k] * sfarfalla); a = 1 - (AMBIENTE + (1 - AMBIENTE) * L); a = Math.round(a * 8) / 8;
      }
      if (a > 0.02) { g.fillStyle = `rgba(7,5,13,${a})`; g.fillRect(bx2 * B - cx, by2 * B - cy, B, B); }
    }
  }
  const nome = corr?.nome || ''; if (nome !== info._t) { info._t = nome; info.textContent = nome; info.style.display = nome ? '' : 'none'; }
}
function ciclo(ms) {
  raf = 0; if (!attiva()) return;
  const t = ms / 1000, dt = Math.min(0.05, t - ultimo); ultimo = t;
  if (D && D.base) disegna(t, dt);
  raf = requestAnimationFrame(ciclo);
}

// ---------- interfaccia ----------
function misura() {
  const w = host.clientWidth || innerWidth, hh = host.clientHeight || innerHeight;
  if (!scalaUtente) scala = Math.max(2, Math.min(5, Math.round(Math.min(w, hh) / (T * 10))));
  vw = Math.ceil(w / scala); vh = Math.ceil(hh / scala); cv.width = vw; cv.height = vh; cv.style.width = `${vw * scala}px`; cv.style.height = `${vh * scala}px`;
}
function cambiaScala(delta, px = vw * scala / 2, py = vh * scala / 2) {
  const n = Math.max(1, Math.min(8, scala + delta)); if (n === scala) return;
  const wx = px / scala + cam.x, wy = py / scala + cam.y; scalaUtente = n; scala = n; misura(); cam.x = wx - px / scala; cam.y = wy - py / scala; libera = true;
}
/** Pulsanti «Adatta», «−» e «+» della barra sopra la mappa. */
export function setView(nome) {
  if (!attiva() || !D) return;
  if (nome === 'in') cambiaScala(1); else if (nome === 'out') cambiaScala(-1);
  else {   // adatta: tutte le stanze già visitate
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let k = 0; k < D.W * D.H; k++) if (D.vis(k)) { const [x, y] = xy(k); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    if (x0 === Infinity) return;
    const w = host.clientWidth || innerWidth, hh = host.clientHeight || innerHeight;
    scalaUtente = Math.max(1, Math.min(6, Math.floor(Math.min(w / ((x1 - x0 + 3) * T), hh / ((y1 - y0 + 3) * T))))); scala = scalaUtente; misura();
    cam.x = ((x0 + x1 + 1) / 2) * T - vw / 2; cam.y = ((y0 + y1 + 1) / 2) * T - vh / 2; libera = true;
  }
}
async function clic(px, py) {
  const wx = px / scala + cx0, wy = py / scala + cy0;
  for (const { u, p } of uscitePossibili()) {
    const cx = p.orizz ? p.x * T + 8 : p.x * T, cy = p.orizz ? p.y * T : p.y * T + 8;
    if (Math.hypot(wx - cx, wy - cy) < 14) {
      if (sonoOspite()) { toast('Solo chi ospita la partita può aprire le porte.', 'warn'); return; }
      try { await (await import('../modulo-gioco.js')).attraversa(u); } catch (e) { console.error(e); toast(String(e.message || e), 'warn'); }
      return;
    }
  }
}
function collegaInput() {
  const punti = new Map(); let inizio = null, dist0 = 0, ruota = 0;
  const pos = ev => { const b = cv.getBoundingClientRect(); return [ev.clientX - b.left, ev.clientY - b.top]; };
  cv.addEventListener('pointerdown', ev => {
    cv.setPointerCapture(ev.pointerId); punti.set(ev.pointerId, pos(ev));
    if (punti.size === 1) { const [x, y] = pos(ev); inizio = { x, y, cx: cam.x, cy: cam.y, mosso: false }; }
    else { inizio = null; const [a, b] = [...punti.values()]; dist0 = Math.hypot(a[0] - b[0], a[1] - b[1]); }
  });
  cv.addEventListener('pointermove', ev => {
    if (!punti.has(ev.pointerId)) return; punti.set(ev.pointerId, pos(ev));
    if (punti.size === 1 && inizio) {
      const [x, y] = pos(ev), dx = x - inizio.x, dy = y - inizio.y;
      if (!inizio.mosso && Math.hypot(dx, dy) > 6) inizio.mosso = true;
      if (inizio.mosso) { libera = true; cam.x = inizio.cx - dx / scala; cam.y = inizio.cy - dy / scala; }
    } else if (punti.size === 2) {
      const [a, b] = [...punti.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (d > dist0 * 1.3) { cambiaScala(1, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); dist0 = d; } else if (d < dist0 * 0.77) { cambiaScala(-1, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); dist0 = d; }
    }
  });
  const fine = ev => { const era = punti.size === 1 && inizio && !inizio.mosso && ev.type === 'pointerup'; const p = pos(ev); punti.delete(ev.pointerId); if (era) { clic(p[0], p[1]); } if (!punti.size) inizio = null; };
  cv.addEventListener('pointerup', fine); cv.addEventListener('pointercancel', fine);
  cv.addEventListener('wheel', ev => { ev.preventDefault(); const t = Date.now(); if (t - ruota < 90) return; ruota = t; const [x, y] = pos(ev); cambiaScala(ev.deltaY < 0 ? 1 : -1, x, y); }, { passive: false });
  cv.addEventListener('pointermove', ev => { if (punti.size) return; const [px, py] = pos(ev), wx = px / scala + cx0, wy = py / scala + cy0; cv.style.cursor = uscitePossibili().some(({ p }) => Math.hypot(wx - (p.orizz ? p.x * T + 8 : p.x * T), wy - (p.orizz ? p.y * T : p.y * T + 8)) < 14) ? 'pointer' : 'grab'; });
}
function aggiorna() {
  if (!cv) return;
  const on = attiva();
  cv.style.display = on ? '' : 'none'; info.style.display = on && info.textContent ? '' : 'none';
  mapHost.style.visibility = on ? 'hidden' : ''; mapHost.style.pointerEvents = on ? 'none' : '';
  document.body.classList.toggle('pixel-attivo', on);
  if (on) { if (!vw) misura(); sincronizza(); if (!raf) { ultimo = performance.now() / 1000; raf = requestAnimationFrame(ciclo); } }
}
/** Crea la vista accanto alla mappa classica. `wrap` è il contenitore del tavolo, `mapa` la mappa classica. */
export function init(wrap, mapa) {
  host = wrap; mapHost = mapa;
  cv = document.createElement('canvas'); cv.id = 'pixelView'; ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false;
  info = document.createElement('div'); info.id = 'pixelInfo';
  mapa.after(cv, info); collegaInput();
  new ResizeObserver(() => { if (attiva()) misura(); }).observe(wrap);
  onChange(aggiorna);
  document.addEventListener('campagna-aperta', () => { D = null; veroi.clear(); mostri = []; sigInc = null; cam.ok = false; libera = false; aggiorna(); });
  aggiorna();
}
/** Per le prove: fotografia dello stato interno della vista. */
export const diagnosi = () => ({ D, eroi: [...veroi.values()], mostri, effetti, cam, scala, vw, vh, libera });
