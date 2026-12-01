// Prototipo: dungeon in pixel art con gli eroi che camminano quadretto per quadretto (nessuna immagine: tutto disegnato da codice).
import { celleDi } from '../js/modulo.js';
import { sprite, idSpriteMostro, GUARDA_DESTRA, DISEGNO_FISSO } from './sprites.js';

const T = 16;                                   // pixel per quadretto
const LATI = { n: [0, -1], s: [0, 1], o: [-1, 0], e: [1, 0] };
const MODULI = [
  ['cartografo-1-il-pozzo-che-non-cera.json', '1 · Il pozzo che non c’era'],
  ['cartografo-2-le-acque-senza-nome.json', '2 · Le acque senza nome'],
  ['cartografo-3-la-biblioteca-dei-passi-perduti.json', '3 · La biblioteca dei passi perduti'],
  ['cartografo-4-il-regno-cucito.json', '4 · Il regno cucito'],
  ['cartografo-5-labisso-sotto-la-mappa.json', '5 · L’abisso sotto la mappa'],
  ['cripta-dei-sussurri.json', 'Cripta dei sussurri'],
  ['fortezza-di-cenere.json', 'Fortezza di cenere']
];
const VELOCITA = 5.5;                           // quadretti al secondo
const AMBIENTE = 0.55;                         // luce nelle zone già viste ma non illuminate

// ---------- numeri casuali ripetibili ----------
const hash = (x, y, n = 0) => { let h = (Math.imul(x + 374761393, 668265263) ^ Math.imul(y + 1274126177, 2246822519) ^ Math.imul(n + 97, 3266489917)) >>> 0; h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0; return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };

// ---------- caricamento e geometria ----------
let D = null;     // dungeon corrente
const cv = document.getElementById('scena'), ctx = cv.getContext('2d');
let scala = innerWidth < 700 ? 2 : 3, vw = 0, vh = 0;

async function carica(file) {
  const m = await (await fetch(`/assets/moduli/${file}`)).json();
  const M = 3, stanze = m.stanze;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const tutte = stanze.map(s => ({ s, celle: celleDi(s) }));
  for (const { celle } of tutte) for (const [x, y] of celle) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const W = x1 - x0 + 1 + 2 * M, H = y1 - y0 + 1 + 2 * M, ox = M - x0, oy = M - y0;
  const stanza = new Int16Array(W * H).fill(-1), corridoio = new Uint8Array(W * H);
  tutte.forEach(({ s, celle }, i) => { for (const [x, y] of celle) { const k = (y + oy) * W + x + ox; stanza[k] = i; if (s.tipo === 'corridoio') corridoio[k] = 1; } });
  const idx = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? -1 : y * W + x;
  const piano = k => k >= 0 && stanza[k] >= 0;
  // porte: chiave del lato "h:colonna,riga-linea" o "v:colonna-linea,riga"
  const porte = new Map();
  for (const p of m.porte || []) {
    const [dx, dy] = LATI[p.lato], x = p.x + ox, y = p.y + oy;
    const orizz = dy !== 0, linea = orizz ? (dy < 0 ? y : y + 1) : (dx < 0 ? x : x + 1);
    const chiave = orizz ? `h:${x},${linea}` : `v:${linea},${y}`;
    porte.set(chiave, { chiave, orizz, x: orizz ? x : linea, y: orizz ? linea : y, segreta: p.tipo === 'segreta', aperta: 0, a: idx(x, y), b: idx(x + dx, y + dy) });
  }
  // lati di parete: dove la cella accanto è un'altra stanza o il vuoto
  const lati = new Map();
  const segna = (chiave, lato) => { const e = lati.get(chiave) || { sotto: false, sopra: false, sx: false, dx: false }; e[lato] = true; lati.set(chiave, e); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = y * W + x; if (!piano(k)) continue;
    for (const [d, [dx, dy]] of Object.entries(LATI)) {
      const n = idx(x + dx, y + dy);
      if (n >= 0 && stanza[n] === stanza[k]) continue;
      if (d === 'n') segna(`h:${x},${y}`, 'sotto'); else if (d === 's') segna(`h:${x},${y + 1}`, 'sopra');
      else if (d === 'o') segna(`v:${x},${y}`, 'dx'); else segna(`v:${x + 1},${y}`, 'sx');
    }
  }
  const passaggio = k => { const out = []; const x = k % W, y = (k / W) | 0; for (const [dx, dy] of Object.values(LATI)) {
    const n = idx(x + dx, y + dy); if (!piano(n)) continue;
    if (stanza[n] === stanza[k]) { out.push(n); continue; }
    const ch = dy ? `h:${x},${dy < 0 ? y : y + 1}` : `v:${dx < 0 ? x : x + 1},${y}`, p = porte.get(ch);
    if (p && !p.segreta) out.push(n);
  } return out; };
  const adiacenze = Array.from({ length: W * H }, (_, k) => piano(k) ? passaggio(k) : []);
  const D2 = { m, W, H, stanza, corridoio, idx, piano, porte, lati, adiacenze, tutte, ox, oy, nome: m.nome };
  D2.torce = trovaTorce(D2);
  D2.luceTorce = new Float32Array(W * H);
  for (const t of D2.torce) {
    const dist = new Map([[t.k, 0]]), coda = [t.k];
    while (coda.length) { const k = coda.shift(); const d = dist.get(k); if (d >= 5) continue; for (const n of adiacenze[k]) if (!dist.has(n)) { dist.set(n, d + 1); coda.push(n); } }
    for (const k of dist.keys()) { const e = Math.hypot((k % W) - t.x, ((k / W) | 0) - t.y); D2.luceTorce[k] = Math.max(D2.luceTorce[k], Math.max(0, 1 - Math.max(0, e - 1) / 3.6) * 0.85); }
  }
  D2.mostri = piazzaMostri(D2);
  piazzaOggetti(D2);
  D2.scoperta = new Uint8Array(W * H); D2.visibile = new Uint8Array(W * H); D2.sporco = true;
  D2.base = disegnaBase(D2);
  return D2;
}


// ---------- mostri nelle stanze ----------
const nomeBello = id => { const t = id.replace(/^[a-z]-/, '').replace(/-/g, ' '); return t[0].toUpperCase() + t.slice(1); };
function quanti(voce, i, n) {
  const m = /^(\d+)d(\d+)$/.exec(voce.quantita || '');
  if (m) return Math.min(5, +m[1] + Math.floor(hash(i, n, 3) * (+m[1] * (+m[2] - 1) + 1)));
  if (voce.nome || voce.maggiore) return 1;
  return { infestanti: 3, seguaci: 2, aberranti: 1, boss: 1 }[voce.tabella] ?? 2;
}
function piazzaMostri(D) {
  const out = [], occupate = new Set();
  D.tutte.forEach(({ s }, i) => {
    if (s.tipo === 'corridoio' || s.tipo === 'ingresso') return;
    const voci = (s.contenuto || []).filter(c => c.tipo === 'mostri'); if (!voci.length) return;
    // celle della stanza, scartando quelle accanto a una porta, e ordinate in modo ripetibile
    const celle = []; for (let k = 0; k < D.stanza.length; k++) if (D.stanza[k] === i) celle.push(k);
    const nearPorta = k => { const x = k % D.W, y = (k / D.W) | 0; return [...D.porte.values()].some(p => Math.abs((p.orizz ? p.x + 0.5 : p.x) - (x + 0.5)) < 1.6 && Math.abs((p.orizz ? p.y : p.y + 0.5) - (y + 0.5)) < 1.6); };
    const buone = celle.filter(k => !nearPorta(k)); const cand = (buone.length >= 3 ? buone : celle).map((k, j) => [hash(k % D.W, (k / D.W) | 0, 500 + i), k]).sort((a, b) => a[0] - b[0]).map(a => a[1]);
    voci.forEach((voce, vi) => {
      const sp = idSpriteMostro(voce), n = quanti(voce, i, vi), nome = voce.nome || (voce.id ? nomeBello(voce.id) : 'Mostro');
      const gruppo = [];
      for (let q = 0; q < n; q++) {
        const k = cand.find(c => !occupate.has(c) && ![...occupate].some(o => Math.hypot((o % D.W) - (c % D.W), ((o / D.W) | 0) - ((c / D.W) | 0)) < 1.9)) ?? cand.find(c => !occupate.has(c));
        if (k === undefined) break; occupate.add(k);
        gruppo.push({ id: sp, nome, stanza: i, k, x: (k % D.W) + 0.5, y: ((k / D.W) | 0) + 0.5, capo: !!(voce.maggiore || voce.nome), pv: voce.pv || 1, pvMax: voce.pv || 1, fase: hash(k, i, 9) * 6, guarda: 's', sveglio: 0 });
      }
      out.push(...gruppo);
    });
  });
  return out;
}
const cellaMostri = () => new Set([...D.mostri.map(m => m.k), ...D.bauli.map(b => b.k)]);   // ostacoli: mostri e bauli

// ---------- bauli e trappole ----------
const MODELLI_TRAPPOLA = ['Botola', 'Gas velenoso', 'Lance', 'Masso gigante', 'Dardo', 'Tagliola'];
function piazzaOggetti(D) {
  D.bauli = []; D.trappole = [];
  const occ = new Set(D.mostri.map(m => m.k));
  const vicinoPorta = k => { const x = k % D.W, y = (k / D.W) | 0; return [...D.porte.values()].some(p => Math.abs((p.orizz ? p.x + 0.5 : p.x) - (x + 0.5)) < 1.6 && Math.abs((p.orizz ? p.y : p.y + 0.5) - (y + 0.5)) < 1.6); };
  D.tutte.forEach(({ s }, i) => {
    if (s.tipo === 'corridoio') return;
    const tes = (s.contenuto || []).filter(c => c.tipo === 'tesoro'), tra = (s.contenuto || []).find(c => c.tipo === 'trappola');
    if (!tes.length && !tra) return;
    const celle = []; for (let k = 0; k < D.stanza.length; k++) if (D.stanza[k] === i) celle.push(k);
    const liberi = () => celle.filter(k => !occ.has(k));
    const ordina = (arr, n) => arr.map(k => [hash(k % D.W, (k / D.W) | 0, n + i), k]).sort((a, b) => a[0] - b[0]).map(a => a[1]);
    if (tes.length) {
      const buone = liberi().filter(k => !vicinoPorta(k)), alMuro = buone.filter(k => { const e = D.lati.get(`h:${k % D.W},${(k / D.W) | 0}`); return e && e.sotto && !e.sopra; });
      const k = ordina(alMuro.length ? alMuro : buone.length ? buone : liberi(), 700)[0];
      if (k !== undefined) { occ.add(k); D.bauli.push({ k, x: (k % D.W) + 0.5, y: ((k / D.W) | 0) + 0.5, stanza: i, voci: tes, aperto: 0 }); }
    }
    if (tra) {
      // due passi dentro dalla porta d'ingresso, così scatta quando il gruppo entra
      const porte = [...D.porte.values()].filter(p => !p.segreta && (D.stanza[p.a] === i) !== (D.stanza[p.b] === i));
      let k;
      if (porte.length) {
        const p = ordina(porte.map(q => D.stanza[q.a] === i ? q.a : q.b), 800)[0], dist = new Map([[p, 0]]), coda = [p];
        for (let q = 0; q < coda.length; q++) for (const n of D.adiacenze[coda[q]]) if (D.stanza[n] === i && !dist.has(n)) { dist.set(n, dist.get(coda[q]) + 1); coda.push(n); }
        k = ordina([...dist].filter(([c, d]) => d === 2 && !occ.has(c)).map(a => a[0]), 810)[0];
      }
      if (k === undefined) k = ordina(liberi(), 820)[0];
      if (k !== undefined) { occ.add(k); const modello = tra.modello || MODELLI_TRAPPOLA[Math.floor(hash(i, 4, 11) * MODELLI_TRAPPOLA.length)]; D.trappole.push({ k, x: (k % D.W) + 0.5, y: ((k / D.W) | 0) + 0.5, stanza: i, modello, liv: tra.liv, stato: 0, t: 0 }); }
    }
  });
}
function testoBottino(b) {
  const out = [];
  for (const v of b.voci) {
    for (const f of v.fisso || []) out.push(f.tipo === 'oro' ? `${f.valore} p.o.` : f.tipo === 'gemma' ? `gemma (${f.valore} p.o.)` : f.tipo === 'gioiello' ? `gioiello (${f.valore} p.o.)` : f.testo || f.tipo);
    if (v.tira) out.push(`${1 + Math.floor(Math.random() * 6) + (v.mod || 0)} p.o. (tiro casuale)`);
  }
  return out.join('; ') || 'niente di valore';
}
const avvisoEl = document.getElementById('avviso'); let avvisoT = null;
function avviso(html, sec = 4.5) { avvisoEl.innerHTML = html; avvisoEl.style.display = ''; clearTimeout(avvisoT); avvisoT = setTimeout(() => { avvisoEl.style.display = 'none'; }, sec * 1000); }

function trovaTorce(D) {
  const out = [];
  for (let y = 0; y < D.H; y++) for (let x = 0; x < D.W; x++) {
    const k = y * D.W + x; if (!D.piano(k)) continue;
    const e = D.lati.get(`h:${x},${y}`); if (!e || !e.sotto || e.sopra || D.porte.has(`h:${x},${y}`)) continue;
    if (hash(x, y, 7) < 0.14 && !out.some(t => Math.hypot(t.x - x, t.y - y) < 4)) out.push({ x, y, k });
  }
  return out;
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

function disegnaBase(D) {
  const c = document.createElement('canvas'); c.width = D.W * T; c.height = D.H * T; const g = c.getContext('2d');
  g.fillStyle = '#0b0a0e'; g.fillRect(0, 0, c.width, c.height);
  for (let y = 0; y < D.H; y++) for (let x = 0; x < D.W; x++) {
    const k = y * D.W + x; if (D.piano(k)) continue;
    let vic = 0;
    for (let dy = -2; dy <= 2 && vic !== 1; dy++) for (let dx = -2; dx <= 2; dx++) { if (D.piano(D.idx(x + dx, y + dy))) { vic = Math.max(Math.abs(dx), Math.abs(dy)) <= 1 ? 1 : 2; if (vic === 1) break; } }
    if (vic) detriti(g, x, y, vic);
  }
  for (let y = 0; y < D.H; y++) for (let x = 0; x < D.W; x++) { const k = y * D.W + x; if (D.piano(k)) pavimento(g, x, y, D.corridoio[k]); }
  const chiaveDi = (ch) => { const [t, r] = ch.split(':'); const [a, b] = r.split(',').map(Number); return [t, a, b]; };
  const attivo = (ch) => { const p = D.porte.get(ch); return !p || p.segreta; };   // lato murato (anche una porta segreta)
  // pareti sottili e verticali prima, facce dei muri davanti per ultime
  for (const [ch, e] of D.lati) {
    const [t, a, b] = chiaveDi(ch); if (!attivo(ch)) continue;
    if (t === 'h' && !(e.sotto && !e.sopra)) bordoSottile(g, a, b, e.sopra, e.sotto);
    else if (t === 'v') bordoVerticale(g, a, b);
  }
  for (const [ch, e] of D.lati) {
    const [t, a, b] = chiaveDi(ch); if (!attivo(ch)) continue;
    if (t === 'h' && e.sotto && !e.sopra) facciaNord(g, a, b);
  }
  // le porte lasciano il passaggio libero: il lato resta aperto e si disegna con l'animazione
  for (const t of D.torce) torcia(g, t.x, t.y);
  return c;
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

// ---------- eroi ----------
const CLASSI = [{ id: 'guerriero' }, { id: 'chierico' }, { id: 'mago' }, { id: 'furfante' }].map(c => ({ ...c }));
const r = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };
const tele = new Map();
function telaSprite(id, dir, passo) {
  const vista = dir === 's' ? 'fronte' : dir === 'n' ? 'dietro' : 'lato', specchiata = dir === 'o';
  const k = `${id}|${vista}|${passo}|${specchiata}`; if (tele.has(k)) return tele.get(k);
  const c = sprite(id, vista, passo).canvas(1);
  let out = c;
  if (specchiata) { out = document.createElement('canvas'); out.width = out.height = c.width; const g2 = out.getContext('2d'); g2.translate(c.width, 0); g2.scale(-1, 1); g2.drawImage(c, 0, 0); }
  tele.set(k, out); return out;
}
function disegnaEroe(g, h, x, y, t) {   // (x, y): piedi al centro
  // passo: 4 fasi (fermo, falcata 1, fermo, falcata 2); il corpo scende di un pixel a gambe aperte
  const mov = h.moving, fase = mov ? Math.floor(h.walk * 2.2) % 4 : 0, passo = fase === 1 ? 1 : fase === 3 ? 2 : 0, su = mov && passo === 0 ? 1 : 0;
  r(g, 'rgba(0,0,0,.38)', x - 6, y - 2, 12, 2); r(g, 'rgba(0,0,0,.25)', x - 5, y - 3, 10, 1);
  const lancio = h.atk ? Math.sin(Math.min(1, h.atk.t / DUR_COLPO) * Math.PI) * 5 : 0;
  const tela = telaSprite(h.def.id, h.dir, passo), px = Math.round(x - 12 + (h.atk ? h.atk.dx * lancio : 0)), py = Math.round(y - 23 - su + (h.atk ? h.atk.dy * lancio * 0.6 : 0));
  g.drawImage(tela, px, py);
  if (h.ferito > 0 && Math.floor(h.ferito * 16) % 2) { g.globalAlpha = .65; g.drawImage(tintaRossa(tela), px, py); g.globalAlpha = 1; }
}


// ---------- mostri ----------
const teleM = new Map();
function telaMostro(id, specchiata, lampo) {
  const k = id + (specchiata ? '|o' : '') + (lampo ? '|f' : ''); if (teleM.has(k)) return teleM.get(k);
  const c = sprite(id).canvas(1); let out = c;
  if (specchiata) { out = document.createElement('canvas'); out.width = out.height = c.width; const g2 = out.getContext('2d'); g2.translate(c.width, 0); g2.scale(-1, 1); g2.drawImage(c, 0, 0); }
  if (lampo) { const f = document.createElement('canvas'); f.width = f.height = out.width; const g3 = f.getContext('2d'); g3.drawImage(out, 0, 0); g3.globalCompositeOperation = 'source-in'; g3.fillStyle = '#fff'; g3.fillRect(0, 0, f.width, f.height); out = f; }
  teleM.set(k, out); return out;
}
function disegnaMostro(g, m, x, y, t) {
  const bob = Math.floor(t * 1.8 + m.fase) % 2 ? 1 : 0, svegli = m.sveglio ? 1 : 0;
  // di profilo le creature guardano a sinistra (millepiedi a destra): si specchiano verso l'eroe più vicino
  const specchia = DISEGNO_FISSO(m.id) && ((m.guarda === 'e') !== GUARDA_DESTRA.has(m.id));
  r(g, 'rgba(0,0,0,.38)', x - 6, y - 2, 12, 2); r(g, 'rgba(0,0,0,.25)', x - 5, y - 3, 10, 1);
  const morente = m.morte != null, a = morente ? Math.max(0, m.morte / 0.45) : 1, tremo = m.lampo > 0 ? (Math.floor(t * 40) % 2 ? 1 : -1) : 0;
  g.globalAlpha = a;
  g.drawImage(telaMostro(m.id, specchia, m.lampo > 0 || (morente && Math.floor(t * 20) % 2)), Math.round(x - 12 + tremo), Math.round(y - 23 + (svegli ? -bob : 0) + (morente ? (1 - a) * 6 : 0)));
  g.globalAlpha = 1;
  if (!morente && m.pvMax > 1) {   // barra dei punti vita
    const w = 12, ey = Math.round(y - 25); r(g, '#17141b', x - w / 2 - 1, ey - 1, w + 2, 4); r(g, '#5a1a1a', x - w / 2, ey, w, 2); r(g, '#d8483a', x - w / 2, ey, Math.max(1, Math.round(w * m.pv / m.pvMax)), 2);
  }
  if (svegli && !morente) {  // punto esclamativo
    const ey = Math.round(y - 29 - (Math.floor(t * 5) % 2));
    r(g, '#17141b', x - 2, ey - 1, 4, 9); r(g, '#f2c230', x - 1, ey, 2, 5); r(g, '#f2c230', x - 1, ey + 6, 2, 1);
  }
}
function aggiornaMostri() {
  const stanzeEroi = new Set(eroi.map(h => D.stanza[cellaDi(h)]));
  for (const m of D.mostri) {
    m.sveglio = stanzeEroi.has(m.stanza) ? 1 : 0;
    let dm = 1e9, vx = 0; for (const h of eroi) { const d = Math.hypot(h.x - m.x, h.y - m.y); if (d < dm) { dm = d; vx = h.x - m.x; } }
    if (dm < 7) m.guarda = vx >= 0 ? 'e' : 'o';
  }
}
function testoStanza() {
  const capo = eroi[0], i = D.stanza[cellaDi(capo)]; if (i < 0) return '';
  const s = D.tutte[i].s, nel = D.mostri.filter(m => m.stanza === i);
  const conta = new Map(); for (const m of nel) conta.set(m.nome, (conta.get(m.nome) || 0) + 1);
  const elenco = [...conta].map(([n, q]) => q > 1 ? `${n} ×${q}` : n).join(', ');
  const aveva = (s.contenuto || []).some(c => c.tipo === 'mostri'), bau = D.bauli.find(b => b.stanza === i && !b.aperto);
  return `<b>${s.nome || ''}</b>${elenco ? ` — ⚔ ${elenco}` : aveva ? ' — ✓ ripulita' : ''}${bau && !elenco ? ' — 💰 un baule' : ''}`;
}

// ---------- combattimento al clic ----------
let bers = null; const attacco = { t: 0, i: 0 }, effetti = [];
const DUR_COLPO = 0.28, DUR_MORTE = 0.45;
function scintille(x, y, col, n, forza = 40, grav = true) {
  for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = forza * (0.4 + Math.random() * 0.8); effetti.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 20, vita: 0.3 + Math.random() * 0.25, col, g: grav }); }
}
function colpisci(h, m) {
  const dx = m.x - h.x, dy = m.y - h.y, d = Math.hypot(dx, dy) || 1;
  h.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'e' : 'o') : (dy > 0 ? 's' : 'n');
  h.atk = { t: 0, dx: dx / d, dy: dy / d };
  const px = m.x * T, py = m.y * T - 6;
  if (Math.random() < 0.2) { effetti.push({ x: px, y: py - 8, vx: 0, vy: -14, vita: 0.7, testo: 'manca', col: '#c8c8d8' }); return; }
  m.pv--; m.lampo = 0.16; m.guarda = dx > 0 ? 'o' : 'e';
  scintille(px, py, '#f2c230', 6); scintille(px, py, '#d8483a', 4);
  effetti.push({ x: px + 4, y: py - 10, vx: 0, vy: -18, vita: 0.7, testo: '-1', col: '#ff6a5a' });
  if (m.pv <= 0) { m.morte = DUR_MORTE; scintille(px, py + 2, '#8a8494', 12, 30, false); bers = null; }
}
function combatti(dt) {
  for (const e of effetti) { e.vita -= dt; e.x += (e.vx || 0) * dt; e.y += (e.vy || 0) * dt; if (e.g) e.vy += 120 * dt; }
  for (let i = effetti.length - 1; i >= 0; i--) if (effetti[i].vita <= 0) effetti.splice(i, 1);
  for (const h of eroi) if (h.atk) { h.atk.t += dt; if (h.atk.t > DUR_COLPO) h.atk = null; }
  for (const m of D.mostri) { if (m.lampo > 0) m.lampo -= dt; if (m.morte != null) m.morte -= dt; }
  if (D.mostri.some(m => m.morte != null && m.morte <= 0)) D.mostri = D.mostri.filter(m => !(m.morte != null && m.morte <= 0));
  if (!bers) return;
  if (!D.mostri.includes(bers) || bers.morte != null) { bers = null; return; }
  if (eroi.some(h => h.moving || h.delay > 0)) return;
  const vicini = eroi.filter(h => Math.hypot(h.x - bers.x, h.y - bers.y) < 2.3);
  if (!vicini.length) { bers = null; return; }
  attacco.t -= dt; if (attacco.t > 0) return;
  attacco.t = 0.4; colpisci(vicini[attacco.i++ % vicini.length], bers);
}
function disegnaEffetti(g, cx, cy) {
  for (const e of effetti) {
    const x = Math.round(e.x - cx), y = Math.round(e.y - cy);
    if (e.testo) { g.font = 'bold 8px monospace'; g.textAlign = 'center'; g.fillStyle = '#17141b'; g.fillText(e.testo, x + 1, y + 1); g.fillStyle = e.col; g.globalAlpha = Math.min(1, e.vita * 3); g.fillText(e.testo, x, y); g.globalAlpha = 1; }
    else { g.fillStyle = e.col; g.globalAlpha = Math.min(1, e.vita * 4); g.fillRect(x, y, 2, 2); g.globalAlpha = 1; }
  }
}
function mostroSotto(wx, wy) {   // mostro disegnato sotto il punto (pixel del mondo)
  let best = null, bd = 1e9;
  for (const m of D.mostri) {
    if (m.morte != null || luceEroi[m.k] > 7.5) continue;
    const cx = m.x * T, base = m.y * T + 6;
    if (wx >= cx - 9 && wx <= cx + 9 && wy >= base - 22 && wy <= base + 2) { const d = Math.abs(wx - cx) + Math.abs(wy - (base - 8)); if (d < bd) { bd = d; best = m; } }
  }
  return best;
}

// ---------- disegno di bauli e trappole ----------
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
let scossa = 0;
const tinte = new WeakMap();
function tintaRossa(c) {
  if (tinte.has(c)) return tinte.get(c);
  const f = document.createElement('canvas'); f.width = c.width; f.height = c.height; const g2 = f.getContext('2d'); g2.drawImage(c, 0, 0); g2.globalCompositeOperation = 'source-in'; g2.fillStyle = '#ff3a2a'; g2.fillRect(0, 0, f.width, f.height); tinte.set(c, f); return f;
}
const nomeEroe = h => { const t = h.def.id; return t[0].toUpperCase() + t.slice(1); };
function scattaTrappola(tr, h) {
  tr.stato = 1; tr.t = 0; tr.vittima = h;
  const px = tr.x * T, py = tr.y * T - 2, m = tr.modello;
  if (/gas/i.test(m)) for (let i = 0; i < 18; i++) effetti.push({ x: px + (Math.random() - .5) * 12, y: py, vx: (Math.random() - .5) * 18, vy: -6 - Math.random() * 14, vita: 0.9 + Math.random() * 0.6, col: i % 2 ? '#6aaa3a' : '#a6dc5a' });
  else if (/masso/i.test(m)) { scintille(px, py, '#8a8494', 14, 50); scossa = 0.3; }
  else if (/botola/i.test(m)) scintille(px, py, '#3a3040', 10, 30);
  else scintille(px, py, '#d8d4e0', 10, 55);
  avviso(`<b>Trappola!</b> ${tr.modello}${tr.liv ? ` (liv. ${tr.liv})` : ''} — ${nomeEroe(h)} è colpito`);
}
function azioni(dt) {
  if (scossa > 0) scossa -= dt;
  for (const h of eroi) if (h.ferito > 0) h.ferito -= dt;
  for (const tr of D.trappole) {
    if (tr.stato === 0) {
      const h = eroi.find(q => Math.hypot(q.x - tr.x, q.y - tr.y) < 0.45); if (h) scattaTrappola(tr, h);
    } else if (tr.stato === 1) {
      tr.t += dt;
      if (tr.t >= 0.2 && !tr.colpito) {
        tr.colpito = true; tr.vittima.ferito = 0.6; effetti.push({ x: tr.vittima.x * T + 4, y: tr.vittima.y * T - 12, vx: 0, vy: -18, vita: 0.8, testo: '-1', col: '#ff6a5a' });
      }
      if (tr.t > 0.8) tr.stato = 2;
    }
  }
  if (daAprire) {
    if (eroi.some(h => h.moving || h.delay > 0)) return;
    const b = daAprire; daAprire = null;
    if (eroi.some(h => Math.hypot(h.x - b.x, h.y - b.y) < 2.3) && !b.aperto) {
      b.aperto = 1; scintille(b.x * T, b.y * T - 6, '#f4d850', 14, 35); scintille(b.x * T, b.y * T - 6, '#fff0a0', 6, 25);
      avviso(`<b>Tesoro:</b> ${testoBottino(b)}`);
    }
  }
}
let daAprire = null;
function bauleSotto(wx, wy) {
  for (const b of D.bauli) { const cx = b.x * T, base = b.y * T + 6; if (D.visibile[b.k] && wx >= cx - 9 && wx <= cx + 9 && wy >= base - 15 && wy <= base + 2) return b; }
  return null;
}

// ---------- gruppo e movimento ----------
const eroi = [];
function bfs(a, b, libero = true) {
  if (a === b) return [];
  const bl = libero ? cellaMostri() : new Set(), prec = new Map([[a, -1]]), coda = [a];
  for (let i = 0; i < coda.length; i++) { const k = coda[i]; if (k === b) break; for (const n of D.adiacenze[k]) if (!prec.has(n) && !bl.has(n)) { prec.set(n, k); coda.push(n); } }
  if (!prec.has(b)) return null;
  const out = []; for (let k = b; k !== a; k = prec.get(k)) out.push(k); return out.reverse();
}
function cellaDi(h) { return D.idx(Math.floor(h.x), Math.floor(h.y)); }
function vaiA(dest) {
  if (!D.piano(dest)) return;
  // il capo va nel quadretto toccato, gli altri nei quadretti liberi più vicini (anche oltre una porta se serve)
  const bl = cellaMostri(); if (bl.has(dest)) { const c0 = cellaDi(eroi[0]), dd = k => Math.hypot((k % D.W) - (c0 % D.W), ((k / D.W) | 0) - ((c0 / D.W) | 0)); dest = [...D.adiacenze[dest]].filter(n => !bl.has(n)).sort((u, v) => dd(u) - dd(v))[0] ?? dest; }
  const ordine = [dest], vis = new Set([dest]);
  for (let i = 0; i < ordine.length && ordine.length < eroi.length + 6; i++) for (const n of D.adiacenze[ordine[i]]) if (!vis.has(n) && !bl.has(n)) { vis.add(n); ordine.push(n); }
  eroi.forEach((h, i) => {
    const p = bfs(cellaDi(h), ordine[i] ?? dest) || bfs(cellaDi(h), ordine[i] ?? dest, false); if (!p) return;
    h.path = p.map(k => [k % D.W, (k / D.W) | 0]); h.delay = i * 0.24;
  });
}
function avanza(h, dt) {
  if (h.delay > 0) { h.delay -= dt; return; }
  let resto = VELOCITA * dt;
  while (resto > 1e-6 && h.path.length) {
    const [tx, ty] = h.path[0], dx = tx + 0.5 - h.x, dy = ty + 0.5 - h.y, d = Math.hypot(dx, dy);
    if (d < 1e-6) { h.path.shift(); continue; }
    const m = Math.min(d, resto); h.x += dx / d * m; h.y += dy / d * m; resto -= m; h.walk += m;
    h.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'e' : 'o') : (dy > 0 ? 's' : 'n');
    if (m >= d - 1e-6) h.path.shift();
  }
  h.moving = h.path.length > 0;
}

// ---------- luce e nebbia ----------
let luceEroi = null, luceVuoto = null;
function aggiornaLuce() {
  const n = D.W * D.H; if (!luceEroi) { luceEroi = new Float32Array(n); luceVuoto = new Uint8Array(n); }
  luceEroi.fill(99); luceVuoto.fill(0);
  let nuove = false;
  for (const h of eroi) {
    const k0 = cellaDi(h), dist = new Map([[k0, 0]]), coda = [k0];
    for (let i = 0; i < coda.length; i++) {
      const k = coda[i], d = dist.get(k); if (d >= 10) continue;
      for (const nn of D.adiacenze[k]) if (!dist.has(nn)) { dist.set(nn, d + 1); coda.push(nn); }
    }
    for (const k of dist.keys()) {
      const e = Math.hypot((k % D.W) + 0.5 - h.x, ((k / D.W) | 0) + 0.5 - h.y);
      if (e > 8.5) continue;
      if (e < luceEroi[k]) luceEroi[k] = e;
      if (e <= 6.5 && !D.scoperta[k]) { D.scoperta[k] = 1; nuove = true; }
      const x = k % D.W, y = (k / D.W) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const q = D.idx(x + dx, y + dy); if (q >= 0 && !D.piano(q)) luceVuoto[q] = 1; }
    }
  }
  if (nuove || D.sporco) {
    D.sporco = false;
    for (let y = 0; y < D.H; y++) for (let x = 0; x < D.W; x++) {
      const k = y * D.W + x;
      if (D.piano(k)) D.visibile[k] = D.scoperta[k];
      else { let v = 0; for (let dy = -1; dy <= 1 && !v; dy++) for (let dx = -1; dx <= 1; dx++) { const q = D.idx(x + dx, y + dy); if (q >= 0 && D.scoperta[q]) { v = 1; break; } } D.visibile[k] = v; }
    }
  }
}

// ---------- ciclo di disegno ----------
let cam = { x: 0, y: 0 }, tAvanti = 0, nebbiaOn = true, ultimoTesto = null;
const infoEl = document.getElementById('info');
function disegna(t, dt) {
  const g = ctx;
  for (const h of eroi) avanza(h, dt);
  aggiornaLuce(); combatti(dt); azioni(dt);
  const capo = eroi[0];
  const bx = D.W * T, by = D.H * T;
  const tx = capo.x * T - vw / 2, ty = capo.y * T - vh / 2;
  cam.x += (tx - cam.x) * Math.min(1, dt * 5); cam.y += (ty - cam.y) * Math.min(1, dt * 5);
  const sc = scossa > 0 ? Math.round((Math.random() - .5) * 3) : 0, sd = scossa > 0 ? Math.round((Math.random() - .5) * 3) : 0;
  const cx = Math.round(bx <= vw ? (bx - vw) / 2 : Math.max(0, Math.min(bx - vw, cam.x))) + sc, cy = Math.round(by <= vh ? (by - vh) / 2 : Math.max(0, Math.min(by - vh, cam.y))) + sd;
  g.fillStyle = '#0b0a0e'; g.fillRect(0, 0, vw, vh);
  g.drawImage(D.base, cx, cy, vw, vh, 0, 0, vw, vh);
  // porte
  for (const p of D.porte.values()) {
    if (p.segreta) continue;
    const vicino = eroi.some(h => Math.hypot(h.x - (p.orizz ? p.x + 0.5 : p.x), h.y - (p.orizz ? p.y : p.y + 0.5)) < 1.45);
    p.aperta += ((vicino ? 1 : 0) - p.aperta) * Math.min(1, dt * 9);
    const ka = p.a, kb = p.b; if (!D.visibile[ka] && !D.visibile[kb]) continue;
    disegnaPorta(g, p, cx, cy);
  }
  // fiamme delle torce
  for (const o of D.torce) {
    if (!D.visibile[o.k]) continue;
    const f = Math.floor(t * 8 + o.x * 3) % 3, px = o.x * T + 8 - cx, py = o.y * T - 8 - cy;
    r(g, '#ff7a1f', px - 1, py + 1 - (f === 1 ? 1 : 0), 2, 3 + (f === 1 ? 1 : 0)); r(g, '#ffd36a', px, py + 2 - (f === 1 ? 1 : 0), 1, 2); if (f === 2) r(g, '#ffb03a', px - 1, py, 1, 1);
  }
  for (const tr of D.trappole) if (tr.stato > 0 && D.visibile[tr.k]) disegnaTrappola(g, tr, cx, cy);
  for (const b of D.bauli) if (D.visibile[b.k]) disegnaBaule(g, b.x * T - cx, b.y * T + 6 - cy, b.aperto);
  // eroi e mostri, dal fondo in su (i mostri si vedono solo dove arriva la luce degli eroi)
  aggiornaMostri();
  const figure = [...eroi.map(h => ({ h })), ...D.mostri.filter(m => luceEroi[m.k] <= 7.5).map(m => ({ m }))];
  figure.sort((a, b) => (a.h || a.m).y - (b.h || b.m).y).forEach(({ h, m }) => h ? disegnaEroe(g, h, Math.round(h.x * T - cx), Math.round(h.y * T + 6 - cy), t) : disegnaMostro(g, m, Math.round(m.x * T - cx), Math.round(m.y * T + 6 - cy), t));
  disegnaEffetti(g, cx, cy);
  const tt = testoStanza(); if (tt !== ultimoTesto) { ultimoTesto = tt; infoEl.innerHTML = tt; infoEl.style.display = tt ? '' : 'none'; }
  // luce: blocchi da 4 pixel con sfumatura a gradini
  if (nebbiaOn) {
    const B = 4, x0 = Math.floor(cx / B), y0 = Math.floor(cy / B), x1 = Math.ceil((cx + vw) / B), y1 = Math.ceil((cy + vh) / B);
    const sfarfalla = 0.92 + 0.08 * Math.sin(t * 9);
    for (let by2 = y0; by2 < y1; by2++) for (let bx2 = x0; bx2 < x1; bx2++) {
      const wx = bx2 * B + B / 2, wy = by2 * B + B / 2, kx = Math.floor(wx / T), ky = Math.floor(wy / T), k = D.idx(kx, ky);
      let a = 1;
      if (k >= 0 && D.visibile[k]) {
        let L = 0;
        if (D.piano(k) ? luceEroi[k] < 90 : luceVuoto[k]) {
          let dm = 99; for (const h of eroi) dm = Math.min(dm, Math.hypot(wx / T - h.x, wy / T - h.y));
          L = Math.max(0, Math.min(1, 1 - (dm - 3.2) / 5.4));
        }
        L = Math.max(L, D.luceTorce[k] * sfarfalla);
        a = 1 - (AMBIENTE + (1 - AMBIENTE) * L); a = Math.round(a * 8) / 8;
      }
      if (a > 0.02) { g.fillStyle = `rgba(7,5,13,${a})`; g.fillRect(bx2 * B - cx, by2 * B - cy, B, B); }
    }
  }
  cam._cx = cx; cam._cy = cy;
}

let ultimo = 0;
function ciclo(ms) { const t = ms / 1000, dt = Math.min(0.05, t - ultimo); ultimo = t; if (D) disegna(t, dt); requestAnimationFrame(ciclo); }

// ---------- interfaccia ----------
function misura() {
  vw = Math.ceil(innerWidth / scala); vh = Math.ceil(innerHeight / scala);
  cv.width = vw; cv.height = vh; cv.style.width = `${vw * scala}px`; cv.style.height = `${vh * scala}px`;
}
async function apri(file) {
  D = null; D = await carica(file); luceEroi = null;
  const ing = D.tutte.findIndex(({ s }) => s.tipo === 'ingresso'), ii = ing >= 0 ? ing : 0;
  const celle = []; for (let k = 0; k < D.stanza.length; k++) if (D.stanza[k] === ii) celle.push(k);
  const k0 = celle[0], ord = [k0], vis = new Set([k0]);
  for (let i = 0; i < ord.length; i++) for (const n of D.adiacenze[k0 === ord[i] ? ord[i] : ord[i]]) if (!vis.has(n)) { vis.add(n); ord.push(n); }
  eroi.length = 0;
  CLASSI.forEach((def, i) => { const k = ord[i % ord.length]; eroi.push({ def, x: (k % D.W) + 0.5, y: ((k / D.W) | 0) + 0.5, dir: 's', walk: 0, moving: false, path: [], delay: 0 }); });
  cam.x = eroi[0].x * T - vw / 2; cam.y = eroi[0].y * T - vh / 2;
  document.title = `${D.nome || 'Dungeon'} – pixel art`;
}
const sel = document.getElementById('modulo');
MODULI.forEach(([f, n]) => sel.append(new Option(n, f)));
sel.onchange = () => apri(sel.value);
document.getElementById('piu').onclick = () => { scala = Math.min(8, scala + 1); misura(); };
document.getElementById('meno').onclick = () => { scala = Math.max(1, scala - 1); misura(); };
document.getElementById('nebbia').onchange = e => { nebbiaOn = e.target.checked; };
cv.addEventListener('pointerdown', ev => {
  if (!D) return;
  const rc = cv.getBoundingClientRect(), x = (ev.clientX - rc.left) / scala + (cam._cx || 0), y = (ev.clientY - rc.top) / scala + (cam._cy || 0);
  const b = bauleSotto(x, y);
  if (b && !mostroSotto(x, y)) {
    if (b.aperto) { avviso('Baule già svuotato.', 2); return; }
    if (D.mostri.some(q => q.stanza === b.stanza)) { avviso('Prima devi sconfiggere i mostri di questa stanza.', 3); return; }
    bers = null; daAprire = b; vaiA(b.k); return;
  }
  daAprire = null;
  const m = mostroSotto(x, y);
  if (m) { bers = m; attacco.t = 0; attacco.i = 0; vaiA(m.k); } else { bers = null; vaiA(D.idx(Math.floor(x / T), Math.floor(y / T))); }
});
addEventListener('resize', misura);
misura();
const iniziale = new URLSearchParams(location.search).get('m');
if (iniziale && MODULI.some(m => m[0] === iniziale)) sel.value = iniziale;
apri(sel.value);
requestAnimationFrame(ciclo);
window.pixel = { get D() { return D; }, eroi, vaiA, bfs };
