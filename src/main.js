import { app } from 'electron';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadState, saveState } from './store.js';
import * as engine from './engine.js';
import * as ui from './ui.js';
import { normalizeServer } from './api.js';
import { initLog } from './log.js';

initLog();

const here = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(1);
const hasFlag = (name) => argv.includes(name);
const flagValue = (name) => {
  const withEquals = argv.find((a) => a.startsWith(`${name}=`));
  if (withEquals) return withEquals.slice(name.length + 1);
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : null;
};

app.setAppUserModelId('com.sundial.client');
app.setName('Sundial');
if (hasFlag('--dev') && flagValue('--user-data')) app.setPath('userData', flagValue('--user-data'));
if (process.platform === 'linux' && process.env.DISPLAY) app.commandLine.appendSwitch('ozone-platform', 'x11');

const LINUX_SYSTEM_AUTOSTART = '/etc/xdg/autostart/sundial.desktop';
const launcherPath = () => process.env.APPIMAGE || process.execPath;

let quitting = false;

function startWatchdog() {
  if (!app.isPackaged && !hasFlag('--watchdog')) return;
  const relaunch = app.isPackaged
    ? { exe: launcherPath(), args: ['--hidden'] }
    : { exe: process.execPath, args: [app.getAppPath(), ...argv.filter((a) => a !== app.getAppPath() && a !== '.')] };
  const script = join(here, 'watchdog.cjs').replace('app.asar', 'app.asar.unpacked');
  const watchdog = spawn(process.execPath, [script, String(process.pid), JSON.stringify(relaunch), process.cwd()], {
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  watchdog.on('exit', () => {
    if (!quitting) setTimeout(startWatchdog, 1000);
  });
  watchdog.unref();
}

function bakedInServer() {
  try {
    const config = JSON.parse(readFileSync(join(here, 'vendor', 'config.json'), 'utf8'));
    return config.server ? normalizeServer(config.server) : '';
  } catch {
    return '';
  }
}

function pairFromCommandLine(state, code) {
  engine.pair({ server: state.server, code, name: os.hostname() }).then((result) => {
    if (!result.ok) {
      console.error('Pairing failed:', result.error);
      ui.showPair(result.error);
    }
  });
}

function startAtSignIn() {
  if (!app.isPackaged) return;
  if (process.platform === 'linux') return writeAutostartEntry();
  app.setLoginItemSettings({ openAtLogin: true, path: process.execPath, args: ['--hidden'] });
}

function writeAutostartEntry() {
  if (existsSync(LINUX_SYSTEM_AUTOSTART)) return;
  const dir = join(process.env.XDG_CONFIG_HOME || join(os.homedir(), '.config'), 'autostart');
  const entry = ['[Desktop Entry]', 'Type=Application', 'Name=Sundial', `Exec="${launcherPath()}" --hidden`,
    'NoDisplay=true', 'X-GNOME-Autostart-enabled=true', ''].join('\n');
  try {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'sundial.desktop'), entry);
  } catch (err) {
    console.error('Could not add Sundial to startup:', err.message);
  }
}

async function startUp() {
  startAtSignIn();
  const state = await loadState();
  const serverFlag = flagValue('--server');
  if (serverFlag) state.server = normalizeServer(serverFlag);
  if (!state.server) state.server = bakedInServer();
  if (hasFlag('--reset')) state.token = null;

  ui.init();
  engine.setUi(ui.uiApi);
  engine.initPowerEvents();
  startWatchdog();

  const pairingCode = flagValue('--pair');
  if (state.token) engine.start(ui.uiApi);
  else if (pairingCode && state.server) pairFromCommandLine(state, pairingCode);
  else if (!hasFlag('--hidden')) ui.showPair();
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (engine.snapshot().paired) ui.openFlyout();
    else ui.showPair();
  });
  app.on('window-all-closed', () => {});
  app.on('before-quit', (e) => {
    if (!quitting) e.preventDefault();
  });
  app.on('session-end', () => {
    quitting = true;
    saveState({ now: true });
  });
  app.whenReady().then(startUp);
}

process.on('uncaughtException', (err) => console.error('Uncaught:', err));
process.on('unhandledRejection', (err) => console.error('Unhandled:', err));
