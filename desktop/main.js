// Kompas for the PC: a window onto the live web app (so every web deploy reaches it, with no new
// install), plus its own Microsoft sign-in that lasts months (auth.js). The sign-in is kept on disk,
// encrypted for this Windows user (safeStorage). Set KOMPAS_URL to try a local dev server instead.
const { app, BrowserWindow, ipcMain, Notification, safeStorage, session, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const { createAuth } = require('./auth');
const { createRinger, readReminder } = require('./ringer');
const { createRules } = require('./rules');

const START_URL = process.env.KOMPAS_URL || 'https://samuell129.github.io/kompas/';
const { isKompas, open, permits } = createRules(START_URL);

// ----- the saved sign-in -----
const signInFile = () => path.join(app.getPath('userData'), 'sign-in.bin');
let memory = null; // used only if Windows can't encrypt (then the sign-in lasts until the app closes)
const store = {
  async read() {
    if (!safeStorage.isEncryptionAvailable()) return memory;
    try {
      return JSON.parse(safeStorage.decryptString(fs.readFileSync(signInFile())));
    } catch {
      return null;
    }
  },
  async write(s) {
    if (!safeStorage.isEncryptionAvailable()) {
      memory = s;
      return;
    }
    fs.writeFileSync(signInFile(), safeStorage.encryptString(JSON.stringify(s)));
  },
  async clear() {
    memory = null;
    fs.rmSync(signInFile(), { force: true });
  },
};
const auth = createAuth({ fetch, store });

const METHODS = new Set(['isSignedIn', 'signIn', 'signOut', 'getAccessToken', 'getAccountId']);
ipcMain.handle('kompas:auth', async (e, method, arg) => {
  if (!isKompas(e.senderFrame?.url ?? '') || !METHODS.has(method)) {
    return { ok: false, kind: 'error', message: 'Not allowed' };
  }
  try {
    const value =
      method === 'signIn'
        ? await auth.signIn((code, uri) => e.sender.send('kompas:code', code, uri))
        : method === 'getAccessToken'
          ? await auth.getAccessToken(arg === true)
          : await auth[method]();
    return { ok: true, value: value ?? null };
  } catch (err) {
    return { ok: false, kind: err.kind ?? 'error', message: err.message ?? String(err) };
  }
});

// ----- the window -----
const COLOUR = /^#[0-9a-f]{3,8}$|^rgba?\([\d\s.,%]+\)$/i;
ipcMain.on('kompas:titlebar', (e, symbolColor) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  if (!w || !isKompas(e.senderFrame?.url ?? '') || !COLOUR.test(symbolColor)) return;
  w.setTitleBarOverlay({ color: '#00000000', symbolColor, height: 32 });
});

// ----- reminders: Kompas gives the list, the app rings while it runs, also minimized -----
const shown = new Set(); // kept, or a click on one could be lost
function ring(r) {
  const n = new Notification({ title: r.title, body: r.body, icon: path.join(__dirname, 'build', 'icon.png') });
  shown.add(n);
  n.on('click', () => {
    shown.delete(n);
    openPage(r.path);
  });
  n.on('failed', (_e, error) => console.error('Reminder not shown:', error));
  n.show();
}
const ringer = createRinger({ ring });
const fromKompas = (e) => isKompas(e.senderFrame?.url ?? '');
ipcMain.on('kompas:reminders', (e, list) => {
  if (fromKompas(e)) ringer.set(list);
});
ipcMain.on('kompas:reminder-test', (e, one) => {
  const r = fromKompas(e) && readReminder(one);
  if (r) ring(r);
});

/** Shows a page in the main window. An open Kompas goes there by itself; loading it again could lose what is being written. */
function openPage(page) {
  if (!win || win.isDestroyed()) return openWindow(new URL(page.slice(1), START_URL).href);
  if (win.isMinimized()) win.restore();
  win.focus();
  if (isKompas(win.webContents.getURL())) win.webContents.send('kompas:open', page);
  else void win.loadURL(new URL(page.slice(1), START_URL).href);
}

const stateFile = () => path.join(app.getPath('userData'), 'window.json');
function readState() {
  try {
    return JSON.parse(fs.readFileSync(stateFile(), 'utf8'));
  } catch {
    return { width: 1280, height: 860 };
  }
}

// ----- rules for every window, also those Kompas opens itself -----
// Links out of Kompas open in the default browser; Kompas pages and opened files stay in the app.
app.on('web-contents-created', (_e, contents) => {
  contents.setWindowOpenHandler(({ url }) => {
    const where = open(url);
    if (where === 'inside') return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true } };
    if (where === 'browser') void shell.openExternal(url);
    return { action: 'deny' };
  });
  contents.on('will-navigate', (e, url) => {
    const where = open(url);
    if (where === 'inside') return;
    e.preventDefault();
    if (where === 'browser') void shell.openExternal(url);
  });
  contents.on('will-attach-webview', (e) => e.preventDefault());
});

function setPermissions() {
  session.defaultSession.setPermissionRequestHandler((contents, permission, done, details) =>
    done(permits(permission, details.requestingUrl ?? contents?.getURL() ?? '')),
  );
  session.defaultSession.setPermissionCheckHandler((contents, permission, origin, details) =>
    permits(permission, details.requestingUrl ?? contents?.getURL() ?? origin),
  );
}

let win = null;
function openWindow(url = START_URL) {
  const state = readState();
  win = new BrowserWindow({
    x: state.x,
    y: state.y,
    width: state.width,
    height: state.height,
    minWidth: 380,
    minHeight: 500,
    title: 'Kompas',
    icon: path.join(__dirname, 'build', 'icon.png'),
    autoHideMenuBar: true,
    backgroundColor: '#f2f2f7',
    // No Windows title bar: Kompas draws a 32 px strip in its own colours (src/ui/DesktopBar.web.tsx) and
    // Windows draws only minimize, maximize and close over it, see-through, in the colour Kompas asks for.
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#00000000', symbolColor: '#1d1d1f', height: 32 },
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  if (state.maximized) win.maximize();

  const save = () => {
    if (!win || win.isMinimized()) return;
    fs.writeFileSync(stateFile(), JSON.stringify({ ...win.getNormalBounds(), maximized: win.isMaximized() }));
  };
  win.on('close', save);

  // No network on the very first start (before the web app is kept for offline use): say so.
  win.webContents.on('did-fail-load', (_e, code, _desc, url, isMain) => {
    if (isMain && code !== -3 && isKompas(url)) void win.loadFile(path.join(__dirname, 'offline.html'), { query: { url: START_URL } });
  });

  void win.loadURL(url);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!win || win.isDestroyed()) return openWindow();
    if (win.isMinimized()) win.restore();
    win.focus();
  });
  app.whenReady().then(() => {
    // Windows shows notifications only for an app it can name: the installer gives its shortcut this same id.
    app.setAppUserModelId(app.isPackaged ? 'io.github.samuell129.kompas' : process.execPath);
    setPermissions();
    openWindow();
    setInterval(ringer.tick, 5000);
  });
  app.on('window-all-closed', () => app.quit());
}
