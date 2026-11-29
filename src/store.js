import { app, safeStorage } from 'electron';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const DEFAULTS = {
  server: '',
  token: null,
  device: null,
  child: null,
  rules: null,
  pinHash: null,
  usageFromServer: null,
  unsentUsage: {},
  usageOnThisPc: null,
  requests: [],
  seenApps: [],
  appNames: {},
  overrideUntil: 0,
  clockCorrectionMs: 0,
  lastSyncAt: 0,
  clockChangedSinceSync: false,
  warningsShown: { date: null, keys: [] },
  pinFails: { count: 0, until: 0 },
  unlockSecret: null,
  usedCodes: [],
  codeUses: [],
  codeFails: { count: 0, lockouts: 0, until: 0 },
  appearance: { lockColor: '#D9480F', theme: 'system', showLeftOff: true },
};

let state = null;
let file = null;
let saveTimer = null;
let writing = Promise.resolve();

export async function loadState() {
  const dir = app.getPath('userData');
  mkdirSync(dir, { recursive: true });
  file = join(dir, 'state.bin');
  state = structuredClone(DEFAULTS);
  if (existsSync(file)) {
    try {
      const raw = readFileSync(file);
      const startsWithBrace = raw[0] === 0x7b;
      const json = startsWithBrace ? raw.toString('utf8') : (await safeStorage.decryptStringAsync(raw)).result;
      const saved = JSON.parse(json);
      state = { ...state, ...saved, appearance: { ...DEFAULTS.appearance, ...saved.appearance } };
    } catch (err) {
      console.error('Could not read saved state, starting fresh:', err.message);
    }
  }
  return state;
}

export function getState() {
  return state;
}

async function write() {
  const json = JSON.stringify(state);
  const data = (await safeStorage.isAsyncEncryptionAvailable()) ? await safeStorage.encryptStringAsync(json) : Buffer.from(json);
  writeFileSync(`${file}.tmp`, data);
  renameSync(`${file}.tmp`, file);
}

export function saveState({ now = false } = {}) {
  clearTimeout(saveTimer);
  const run = () => {
    writing = writing.then(write).catch((err) => console.error('Saving state failed:', err.message));
    return writing;
  };
  if (now) return run();
  saveTimer = setTimeout(run, 2000);
  return writing;
}

export function resetPairing() {
  const keep = { server: state.server, clockCorrectionMs: state.clockCorrectionMs, appearance: state.appearance };
  state = { ...structuredClone(DEFAULTS), ...keep };
  saveState({ now: true });
  return state;
}
