import { app } from 'electron';
import { appendFileSync, mkdirSync, renameSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { format } from 'node:util';

export function initLog() {
  const dir = app.getPath('userData');
  mkdirSync(dir, { recursive: true });
  const file = join(dir, 'sundial.log');
  try {
    if (statSync(file).size > 1024 * 1024) renameSync(file, `${file}.old`);
  } catch {}
  for (const level of ['log', 'warn', 'error']) {
    const orig = console[level].bind(console);
    console[level] = (...args) => {
      try {
        appendFileSync(file, `${new Date().toISOString()} ${level.toUpperCase()} ${format(...args)}\n`);
      } catch {}
      orig(...args);
    };
  }
  return file;
}
