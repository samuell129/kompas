// Gives the Kompas web app its sign-in bridge (src/auth/desktopAuth.ts reads window.kompasDesktop).
// main.js answers only pages of Kompas itself.
const { contextBridge, ipcRenderer } = require('electron');

const call = (method, arg) => ipcRenderer.invoke('kompas:auth', method, arg);

contextBridge.exposeInMainWorld('kompasDesktop', {
  auth: {
    isSignedIn: () => call('isSignedIn'),
    signIn: () => call('signIn'),
    signOut: () => call('signOut'),
    getAccessToken: (forceRefresh) => call('getAccessToken', forceRefresh === true),
    getAccountId: () => call('getAccountId'),
  },
  window: {
    setTitleBar: (symbolColor) => ipcRenderer.send('kompas:titlebar', String(symbolColor)),
  },
  reminders: {
    set: (list) => ipcRenderer.send('kompas:reminders', list),
    test: (one) => ipcRenderer.send('kompas:reminder-test', one),
    onOpen: (cb) => {
      const listener = (_e, path) => cb(path);
      ipcRenderer.on('kompas:open', listener);
      return () => ipcRenderer.removeListener('kompas:open', listener);
    },
  },
  onDeviceCode: (cb) => {
    const listener = (_e, code, uri) => cb(code, uri);
    ipcRenderer.on('kompas:code', listener);
    return () => ipcRenderer.removeListener('kompas:code', listener);
  },
});
