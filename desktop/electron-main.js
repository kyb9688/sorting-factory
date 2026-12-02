// MONOLITH CRUSHER — Steam desktop wrapper (Electron).
// Loads the exact same static build that GitHub Pages serves, from ./app.
// `npm run sync` copies ../../index.html, ../../styles.css and ../../src into ./app first.

const { app, BrowserWindow, shell } = require('electron');
const path = require('path');

// Set SF_WINDOWED=1 to start in a 1600x900 window instead of borderless fullscreen.
const startWindowed = !!process.env.SF_WINDOWED;

function createWindow() {
  const win = new BrowserWindow({
    width: 1600,
    height: 900,
    minWidth: 960,
    minHeight: 540,
    backgroundColor: '#07080a',
    show: false,
    frame: false,
    autoHideMenuBar: true,
    fullscreen: !startWindowed,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
      backgroundThrottling: false
    }
  });

  win.loadFile(path.join(__dirname, 'app', 'index.html'));
  win.once('ready-to-show', () => win.show());

  // Keep the game inside the app; anything external opens in the desktop browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  // F11 / Alt+Enter toggles borderless fullscreen; Alt+F4 quits as usual.
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11' || (input.alt && input.key === 'Enter')) {
      event.preventDefault();
      win.setFullScreen(!win.isFullScreen());
    }
  });

  return win;
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
