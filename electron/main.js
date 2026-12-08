// App desktop: splash screen con il controllo degli aggiornamenti (aggiorna.js), poi avvia il server locale e mostra il gioco in una finestra.
const { app, BrowserWindow, Menu, shell, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

const dataDir = path.join(app.getPath('userData'), 'campagne');
fs.mkdirSync(dataDir, { recursive: true });
process.env.FAD_DATA = dataDir;
process.env.PORT = '0'; // porta libera scelta dal sistema

if (!app.requestSingleInstanceLock()) app.quit();

let win, splash, avviando = false;
const ICONA = path.join(__dirname, '..', 'build', 'icon.png');

// ---------------- splash screen: logo, barra di avanzamento e controllo degli aggiornamenti ----------------
let alScegliere = null, salta = false;
function apriSplash() {
  splash = new BrowserWindow({ width: 460, height: 340, frame: false, resizable: false, maximizable: false, fullscreenable: false, show: false, center: true,
    backgroundColor: '#120d09', title: 'Four Against Darkness', icon: ICONA, webPreferences: { contextIsolation: true, sandbox: true, spellcheck: false } });
  splash.webContents.on('will-navigate', (ev, url) => {   // i pulsanti della splash sono collegamenti fad:…
    ev.preventDefault();
    const v = url.replace(/^fad:/, '');
    if (v === 'salta') { salta = true; return; }
    if (alScegliere) alScegliere(v);
  });
  splash.once('ready-to-show', () => splash.show());
  splash.loadFile(path.join(__dirname, 'splash.html'));
  return new Promise(r => splash.webContents.once('did-finish-load', r));
}
const inSplash = codice => { if (splash && !splash.isDestroyed()) splash.webContents.executeJavaScript(codice).catch(() => {}); };
const stato = (frazione, testo) => inSplash(`stato(${JSON.stringify(frazione)}, ${JSON.stringify(testo || '')})`);
const chiedi = versione => new Promise(res => { inSplash(`mostra('nuova', ${JSON.stringify(versione)})`); alScegliere = v => { alScegliere = null; inSplash('mostra()'); res(v); }; });

async function avvia() {
  if (avviando) return; avviando = true;
  await apriSplash();
  stato(0.04, 'Avvio…');
  // gli aggiornamenti si cercano nell'app installata (o, per le prove, con FAD_URL_AGGIORNAMENTI); mai mentre si sviluppa
  if (app.isPackaged || process.env.FAD_URL_AGGIORNAMENTI) {
    let timer = null;
    const cartella = await require('./aggiorna.js').controlla({ stato, chiedi, annullato: () => salta, inizio: () => { timer = setTimeout(() => inSplash("mostra('salta')"), 10000); } });
    clearTimeout(timer); inSplash('mostra()');
    if (cartella) process.env.FAD_CONTENUTI = cartella;
  }
  stato(0.98, 'Preparo il tavolo…');
  const { server } = require(path.join(__dirname, '..', 'server.js'));
  if (!server.listening) await new Promise(r => server.once('listening', r));
  const port = server.address().port;
  win = new BrowserWindow({
    width: 1500, height: 920, minWidth: 1000, minHeight: 640, backgroundColor: '#120d09', title: 'Four Against Darkness', icon: ICONA, show: false,
    webPreferences: { contextIsolation: true, sandbox: true, spellcheck: false, v8CacheOptions: 'bypassHeatCheck' }   // niente correttore ortografico; il codice JavaScript compilato viene messo in cache fin dal primo avvio
  });
  win.once('ready-to-show', () => { win.show(); stato(1); setTimeout(() => { if (splash && !splash.isDestroyed()) splash.close(); splash = null; }, 150); });
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.loadURL(`http://127.0.0.1:${port}/`);
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []),
    { label: 'File', submenu: [
      { label: 'Apri cartella dei salvataggi', click: () => shell.openPath(dataDir) },
      { type: 'separator' }, process.platform === 'darwin' ? { role: 'close' } : { role: 'quit' }] },
    { role: 'editMenu' },
    { label: 'Vista', submenu: [{ role: 'reload' }, { role: 'togglefullscreen' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'resetZoom' }] }
  ]));
}
app.whenReady().then(avvia).catch(e => { dialog.showErrorBox('Errore', String(e)); app.quit(); });
app.on('window-all-closed', () => app.quit());
app.on('second-instance', () => { const w = win || splash; if (w && !w.isDestroyed()) { if (w.isMinimized()) w.restore(); w.focus(); } });

