import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';

const REFRESH_MS = 10 * 60000;

let cache = null;
let cachedAt = 0;

export function applicationDirs(env = process.env) {
  const home = env.HOME || homedir();
  const dataHome = env.XDG_DATA_HOME || join(home, '.local', 'share');
  const dataDirs = (env.XDG_DATA_DIRS || '/usr/local/share:/usr/share').split(':').filter(Boolean);
  const roots = [
    dataHome,
    ...dataDirs,
    join(dataHome, 'flatpak', 'exports', 'share'),
    '/var/lib/flatpak/exports/share',
  ];
  const dirs = roots.map((root) => join(root, 'applications'));
  dirs.push('/var/lib/snapd/desktop/applications');
  return [...new Set(dirs)];
}

function execProgram(exec) {
  const tokens = exec.match(/"[^"]*"|\S+/g) || [];
  for (const raw of tokens) {
    const token = raw.replace(/^"|"$/g, '');
    if (token === 'env' || /^[A-Za-z_][A-Za-z0-9_]*=/.test(token)) continue;
    if (token === 'flatpak' || token.startsWith('/usr/bin/flatpak')) return null;
    return basename(token).toLowerCase();
  }
  return null;
}

export function parseDesktopEntry(text) {
  let inMain = false;
  const entry = {};
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed.startsWith('[')) {
      inMain = trimmed === '[Desktop Entry]';
      continue;
    }
    if (!inMain) continue;
    const eq = trimmed.indexOf('=');
    if (eq < 0) continue;
    const key = trimmed.slice(0, eq).trim();
    if (!(key in entry)) entry[key] = trimmed.slice(eq + 1).trim();
  }
  if (!entry.Name || entry.Type === 'Link') return null;
  const keys = new Set();
  if (entry.Exec) keys.add(execProgram(entry.Exec));
  if (entry.TryExec) keys.add(basename(entry.TryExec).toLowerCase());
  if (entry.StartupWMClass) keys.add(entry.StartupWMClass.toLowerCase());
  keys.delete(null);
  return { name: entry.Name, keys: [...keys] };
}

export function buildNameIndex(dirs = applicationDirs()) {
  const index = new Map();
  for (const dir of dirs) {
    if (!existsSync(dir)) continue;
    let files = [];
    try {
      files = readdirSync(dir).filter((f) => f.endsWith('.desktop'));
    } catch {
      continue;
    }
    for (const file of files) {
      let parsed = null;
      try {
        parsed = parseDesktopEntry(readFileSync(join(dir, file), 'utf8'));
      } catch {
        continue;
      }
      if (!parsed) continue;
      const fileKey = file.slice(0, -'.desktop'.length).toLowerCase();
      for (const key of [...parsed.keys, fileKey]) {
        if (!index.has(key)) index.set(key, parsed.name);
      }
    }
  }
  return index;
}

export function prettyName(key) {
  const words = String(key).replace(/[-_.]+/g, ' ').trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : String(key);
}

export function desktopName(key) {
  if (!cache || Date.now() - cachedAt > REFRESH_MS) {
    cache = buildNameIndex();
    cachedAt = Date.now();
  }
  return cache.get(key) || prettyName(key);
}
