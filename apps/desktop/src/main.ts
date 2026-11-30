import { appendFileSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  app,
  BrowserWindow,
  dialog,
  Menu,
  nativeImage,
  powerSaveBlocker,
  screen,
  shell,
  Tray,
  utilityProcess,
  type UtilityProcess,
} from 'electron';
import { autoUpdater } from 'electron-updater';
import { displayLabel, pickDisplay } from './displays';
import { runStartupTask, startupMenu, UNREAD, type StartupTaskReading } from './startup-task';

const PORT = Number(process.env.PMP_PORT ?? 4789);
/** Set to use an already-running server (e.g. `npm run dev`) instead of the bundled one. */
const EXTERNAL_URL = process.env.PMP_SERVER_URL;
/** True kiosk mode (no way out without a keyboard shortcut). Off by default while developing. */
const KIOSK = process.env.PMP_KIOSK === '1';
/** Testing only: fetch updates from this folder (laid out like a GitHub release) instead. */
const UPDATE_URL = process.env.PMP_UPDATE_URL;
/** A downloaded update installs during this hour of the night, when nobody is mid-chore. */
const INSTALL_HOUR = Number(process.env.PMP_UPDATE_HOUR ?? 3);
/** An update found this soon after launch installs at once: the kiosk is only just starting. */
const JUST_STARTED_MS = 2 * 60_000;
const CHECK_EVERY_MS = 4 * 60 * 60_000;
/** The registry value name for start-at-login, so the uninstaller can remove it. */
const LOGIN_ITEM_NAME = 'Pocket Money Pal';
/**
 * Installed from the Microsoft Store (MSIX, ADR 0027). The Store updates it, and start at login
 * is the manifest's startup task. Everything else is the same as the NSIS install.
 */
const STORE = process.windowsStore === true;

const startedAt = Date.now();
let server: UtilityProcess | null = null;
let window: BrowserWindow | null = null;
let tray: Tray | null = null;
let baseUrl = '';
let quitting = false;
/** The version of an update that's downloaded and waiting to install. */
let updateReady: string | null = null;
/** Store build: the startup task's state, as last read from Windows. */
let startupTask: StartupTaskReading = UNREAD;
let startupTaskReadAt = 0;

// The Store copy keeps its own data folder, apart from an NSIS install's. MSIX lets a packaged
// app edit files that already exist in %APPDATA% but sends new ones to a private per-package
// folder, so sharing the folder would split one database across two places. Families move with
// backup and restore (ADR 0020). Set before the single-instance lock, which lives in this folder.
if (STORE) app.setPath('userData', join(app.getPath('appData'), 'Pocket Money Pal (Store)'));

// Sounds are part of the game; don't wait for a click before playing them.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => void openWindow());
  app.whenReady().then(start).catch(fail);
}

async function start(): Promise<void> {
  log(`starting v${app.getVersion()}${STORE ? ' (Microsoft Store)' : ''}`);
  baseUrl = EXTERNAL_URL ?? (await startServer());
  createTray();
  initLoginItem();
  screen.on('display-added', updateTrayMenu);
  screen.on('display-removed', updateTrayMenu);
  await openWindow();
  powerSaveBlocker.start('prevent-display-sleep');
  startUpdater();
}

async function startServer(): Promise<string> {
  const serverDir = app.isPackaged
    ? join(process.resourcesPath, 'server')
    : join(__dirname, '../.stage/server');

  server = utilityProcess.fork(join(serverDir, 'server.mjs'), [], {
    serviceName: 'Pocket Money Pal server',
    stdio: 'inherit',
    env: {
      ...process.env,
      PMP_PORT: String(PORT),
      PMP_DB_PATH: join(app.getPath('userData'), 'pmp.db'),
      PMP_APP_VERSION: app.getVersion(),
      // `npm run desktop:dev` gets the movable development clock; a packaged app never does.
      ...(!app.isPackaged && { PMP_DEV_CLOCK: process.env.PMP_DEV_CLOCK ?? '1' }),
    },
  });
  server.on('exit', (code) => {
    server = null;
    if (!quitting) {
      fail(
        new Error(
          `The server stopped unexpectedly (code ${code}).

` +
            `If Pocket Money Pal is already running, close that copy first. ` +
            `Otherwise another program may be using port ${PORT}.`,
        ),
      );
    }
  });

  const url = `http://localhost:${PORT}`;
  await waitForHealth(url);
  return url;
}

async function waitForHealth(url: string, timeoutMs = 20_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${url}/api/health`);
      if (res.ok) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Server did not become healthy at ${url}`);
}

/** Shows the kiosk window, opening it again if it was closed (the server kept running). */
async function openWindow(): Promise<void> {
  if (!baseUrl) return; // still starting
  if (window) {
    if (window.isMinimized()) window.restore();
    window.show();
    window.focus();
    return;
  }
  window = createKioskWindow();
  await window.loadURL(`${baseUrl}/kiosk`);
}

function kioskDisplay(): Electron.Display {
  return pickDisplay(screen.getAllDisplays(), screen.getPrimaryDisplay(), {
    envIndex: process.env.PMP_DISPLAY,
    savedId: readPrefs().kioskDisplayId,
  });
}

function createKioskWindow(): BrowserWindow {
  const target = kioskDisplay();

  const win = new BrowserWindow({
    ...target.bounds,
    fullscreen: true,
    kiosk: KIOSK,
    autoHideMenuBar: true,
    backgroundColor: '#ffffff',
    title: 'Pocket Money Pal',
    icon: iconPath(),
    webPreferences: { contextIsolation: true, sandbox: true },
  });
  win.on('closed', () => (window = null));
  return win;
}

// ---------------------------------------------------------------------------
// Tray: Open, Restart, Kiosk screen, Unpair all phones, Quit. Closing the window leaves the server running for the phones.

function iconPath(): string {
  return join(__dirname, '../assets/icon.png');
}

function createTray(): void {
  const icon = nativeImage.createFromPath(iconPath()).resize({ width: 16, height: 16 });
  tray = new Tray(icon);
  tray.setToolTip('Pocket Money Pal');
  tray.on('click', () => void openWindow());
  // Store build: the user can change the startup task in Windows, so re-read it when the mouse
  // comes near the icon.
  if (STORE) {
    tray.on('mouse-move', () => {
      if (Date.now() - startupTaskReadAt > 30_000) void readStartupTask();
    });
  }
  updateTrayMenu();
}

function updateTrayMenu(): void {
  if (!tray) return;
  const startAtLogin = STORE
    ? startupMenu(startupTask)
    : {
        checked: app.isPackaged && app.getLoginItemSettings().executableWillLaunchAtLogin,
        enabled: app.isPackaged,
      };
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: `Pocket Money Pal v${app.getVersion()}`, enabled: false },
      ...(updateReady
        ? [{ label: `Restart to update to v${updateReady}`, click: installUpdate }]
        : []),
      { type: 'separator' },
      { label: 'Open', click: () => void openWindow() },
      { label: 'Restart', click: restart },
      { type: 'separator' },
      screenMenu(),
      {
        label: 'Start when Windows starts',
        type: 'checkbox',
        checked: startAtLogin.checked,
        enabled: startAtLogin.enabled,
        click: (item) => (STORE ? void changeStartupTask() : setStartAtLogin(item.checked)),
      },
      { type: 'separator' },
      { label: 'Unpair all phones…', click: () => void unpairAllPhones() },
      { type: 'separator' },
      { label: 'Quit', click: () => app.quit() },
    ]),
  );
}

/** Tray > Kiosk screen: one choice per connected screen, remembered for next time. */
function screenMenu(): Electron.MenuItemConstructorOptions {
  const displays = screen.getAllDisplays();
  const primary = screen.getPrimaryDisplay();
  const current = kioskDisplay();
  return {
    label: 'Kiosk screen',
    enabled: !process.env.PMP_DISPLAY,
    submenu: displays.map((display, index) => ({
      label: displayLabel(display, index, display.id === primary.id),
      type: 'radio' as const,
      checked: display.id === current.id,
      click: () => void moveKiosk(display.id),
    })),
  };
}

async function moveKiosk(displayId: number): Promise<void> {
  writePrefs({ kioskDisplayId: displayId });
  log(`kiosk screen: ${displayId}`);
  updateTrayMenu();
  if (window) {
    window.destroy();
    window = null;
  }
  await openWindow();
}

/**
 * Tray > Unpair all phones… (ADR 0030): for lost phones, or one paired in the wrong browser.
 * The server does the work (ADR 0001); this only asks first and calls it. Electron's main
 * process counts as the PC and sends no `Origin`, which the route requires.
 */
async function unpairAllPhones(): Promise<void> {
  const { response } = await dialog.showMessageBox({
    type: 'warning',
    title: 'Unpair all phones',
    message: 'Unpair every parent phone?',
    detail:
      'Every paired phone stops working with Pocket Money Pal straight away, including any ' +
      'that are lost. Nothing else changes: quests, points and money stay as they are.\n\n' +
      'To pair a phone again, open the Pocket Money Pal: Parents app on it and scan the code on ' +
      'the kids’ screen. On an iPhone, scan it with the camera and open it in Safari. Then pair ' +
      'any other phones from that one.',
    buttons: ['Unpair all phones', 'Cancel'],
    defaultId: 1,
    cancelId: 1,
    noLink: true,
  });
  if (response !== 0) return;
  try {
    const res = await fetch(`${baseUrl}/api/devices/unpair-all`, { method: 'POST' });
    if (!res.ok) throw new Error(`The server said ${res.status}.`);
    const { revoked } = (await res.json()) as { revoked: number };
    log(`unpaired ${revoked} phone(s) from the tray`);
    await dialog.showMessageBox({
      type: 'info',
      title: 'Unpair all phones',
      message:
        revoked === 0
          ? 'No phones were paired.'
          : `Unpaired ${revoked === 1 ? '1 phone' : `${revoked} phones`}.`,
      detail: 'The kids’ screen now shows a QR code. Scan it with a phone to pair it again.',
      noLink: true,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    log(`unpair all failed: ${message}`);
    dialog.showErrorBox('Couldn’t unpair the phones', message);
  }
}

function restart(): void {
  log('restarting from the tray');
  app.relaunch();
  app.quit();
}

// ---------------------------------------------------------------------------
// Start at login: on by default, turned off from the tray. Only the installed app registers.
// The NSIS install uses the Run key; the Store build, its manifest's startup task.

interface Prefs {
  loginItemInitialised?: boolean;
  /** Electron's id of the screen picked in the tray. */
  kioskDisplayId?: number;
}

function prefsFile(): string {
  return join(app.getPath('userData'), 'desktop.json');
}

function readPrefs(): Prefs {
  try {
    return JSON.parse(readFileSync(prefsFile(), 'utf8')) as Prefs;
  } catch {
    return {};
  }
}

function writePrefs(changes: Prefs): void {
  writeFileSync(prefsFile(), JSON.stringify({ ...readPrefs(), ...changes }, null, 2));
}

function initLoginItem(): void {
  if (!app.isPackaged) return;
  if (STORE) return void initStartupTask();
  if (readPrefs().loginItemInitialised) return;
  setStartAtLogin(true);
  writePrefs({ loginItemInitialised: true });
}

function setStartAtLogin(on: boolean): void {
  app.setLoginItemSettings({ openAtLogin: on, name: LOGIN_ITEM_NAME });
  log(`start at login: ${on ? 'on' : 'off'}`);
  updateTrayMenu();
}

/** Store build: Windows installs the startup task disabled, so ask for it once (on by default). */
async function initStartupTask(): Promise<void> {
  await readStartupTask();
  if (startupTask.task === 'unknown' || readPrefs().loginItemInitialised) return;
  if (startupTask.task === 'Disabled') await changeStartupTask();
  writePrefs({ loginItemInitialised: true });
}

/** Store build: the tray checkbox was clicked (or first run turns it on). */
async function changeStartupTask(): Promise<void> {
  const action = startupMenu(startupTask).onClick;
  if (action === 'open-settings') {
    // Only the user may change it now, in Settings > Apps > Startup.
    log('start at login: opening Settings');
    await shell.openExternal('ms-settings:startupapps');
  } else {
    startupTask = await runStartupTask(action, log);
    startupTaskReadAt = Date.now();
    log(`start at login: ${describe(startupTask)}`);
  }
  updateTrayMenu();
}

async function readStartupTask(): Promise<void> {
  startupTaskReadAt = Date.now();
  const reading = await runStartupTask('read', log);
  if (describe(reading) === describe(startupTask)) return;
  startupTask = reading;
  log(`start at login: ${describe(reading)}`);
  updateTrayMenu();
}

function describe({ task, registry }: StartupTaskReading): string {
  return `${task} (Windows: ${registry ?? 'none'})`;
}

// ---------------------------------------------------------------------------
// Auto-update from GitHub Releases: download in the background, install overnight.
// Not in the Store build: the Store updates it, and "Restart to update" never shows.

function startUpdater(): void {
  if (!app.isPackaged || STORE) return;
  autoUpdater.logger = { info: log, warn: log, error: log, debug: () => undefined };
  if (UPDATE_URL) autoUpdater.setFeedURL({ provider: 'generic', url: UPDATE_URL });
  autoUpdater.autoDownload = true;
  autoUpdater.disableWebInstaller = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('update-downloaded', (info) => {
    updateReady = info.version;
    updateTrayMenu();
    if (Date.now() - startedAt < JUST_STARTED_MS) installUpdate();
  });
  autoUpdater.on('error', (err) => log(`update failed: ${err.message}`));

  const check = () =>
    autoUpdater.checkForUpdates().catch((err: Error) => log(`update check: ${err.message}`));
  void check();
  setInterval(check, CHECK_EVERY_MS);
  setInterval(() => {
    if (updateReady && new Date().getHours() === INSTALL_HOUR) installUpdate();
  }, 5 * 60_000);
}

function installUpdate(): void {
  log(`installing v${updateReady}`);
  quitting = true;
  // Silent, then start the new version.
  autoUpdater.quitAndInstall(true, true);
}

// ---------------------------------------------------------------------------

app.on('before-quit', (event) => {
  quitting = true;
  // Let the server let go of the port and the database before the app (or an update) goes.
  if (server) {
    event.preventDefault();
    const running = server;
    running.once('exit', () => app.quit());
    running.kill();
  }
});
// The tray keeps the app (and the server for the phones) running with no window open.
app.on('window-all-closed', () => undefined);

let failed = false;

function fail(error: unknown): void {
  // The server dying also ends the wait for it: say so once.
  if (failed) return;
  failed = true;
  const message = error instanceof Error ? error.message : String(error);
  log(`failed: ${message}`);
  dialog.showErrorBox('Pocket Money Pal could not start', message);
  app.exit(1);
}

/** A small log next to the database, mostly for updates. */
function log(message: string): void {
  try {
    const file = join(app.getPath('userData'), 'desktop.log');
    if ((statSync(file, { throwIfNoEntry: false })?.size ?? 0) > 1_000_000) writeFileSync(file, '');
    appendFileSync(file, `${new Date().toISOString()} ${message}\n`);
  } catch {
    // logging must never stop the app
  }
}
