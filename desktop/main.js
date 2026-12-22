// Kompas for the PC: a window onto the live web app (so every web deploy reaches it, with no new
// install), plus its own Microsoft sign-in that lasts months (auth.js). The sign-in is kept on disk,
// encrypted for this Windows user (safeStorage). Set KOMPAS_URL to try a local dev server instead.
const { app, BrowserWindow, ipcMain, safeStorage, session, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const { createAuth } = require('./auth');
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
function openWindow() {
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

  void win.loadURL(START_URL);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });
  app.whenReady().then(() => {
    setPermissions();
    openWindow();
  });
  app.on('window-all-closed', () => app.quit());
}
