const { app, BrowserWindow, protocol, net, session } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const DIST = path.join(__dirname, 'dist');
protocol.registerSchemesAsPrivileged([{ scheme: 'game', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

app.whenReady().then(() => {
  protocol.handle('game', (req) => {
    const name = decodeURIComponent(new URL(req.url).pathname);
    const file = path.join(DIST, name === '/' ? 'index.html' : name);
    if (!file.startsWith(DIST + path.sep)) return new Response('Not allowed', { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });
  // The game may use the microphone and lock the mouse. Nothing else.
  const allowed = ['media', 'pointerLock', 'fullscreen'];
  const ours = (url) => typeof url === 'string' && url.startsWith('game://app');
  session.defaultSession.setPermissionRequestHandler((wc, what, done, d) => done(allowed.includes(what) && ours(wc.getURL()) && !d.mediaTypes?.includes('video')));
  session.defaultSession.setPermissionCheckHandler((_wc, what, origin) => allowed.includes(what) && ours(origin));
  const win = new BrowserWindow({
    width: 1280, height: 760, minWidth: 900, minHeight: 600, backgroundColor: '#0a1018', autoHideMenuBar: true, title: "Don't Laugh",
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false },
  });
  win.removeMenu();
  win.webContents.on('before-input-event', (_e, i) => { if (i.type === 'keyDown' && i.key === 'F11') win.setFullScreen(!win.isFullScreen()); });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.loadURL('game://app/');
});
app.on('window-all-closed', () => app.quit());
