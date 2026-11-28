import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

const onLinuxDesktop = process.platform === 'linux' && Boolean(process.env.DISPLAY);
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

test('finds the focused X11 window, lists it, and closes it', { skip: !onLinuxDesktop && 'needs Linux with an X11 display' }, async () => {
  const tracker = await import('../src/tracker.js');
  assert.equal(tracker.sessionType(), 'x11');

  const term = spawn('xterm', ['-title', 'sundial-test-window', '-e', 'sleep', '60'], { stdio: 'ignore' });
  const exited = once(term, 'exit');
  try {
    let fg = null;
    for (let i = 0; i < 60 && (fg?.pid !== term.pid || fg.title !== 'sundial-test-window'); i++) {
      await wait(250);
      fg = tracker.foregroundApp();
    }
    assert.ok(fg, 'no focused window was found');
    assert.equal(fg.pid, term.pid);
    assert.equal(fg.key, 'xterm');
    assert.equal(fg.title, 'sundial-test-window');

    const running = await tracker.runningProcesses();
    assert.ok(running.some((p) => p.pid === term.pid && p.key === 'xterm'), 'xterm is missing from the process list');
    assert.ok(running.every((p) => Number.isInteger(p.pid) && typeof p.key === 'string'));

    assert.equal(typeof await tracker.friendlyName(fg.path), 'string');

    await tracker.killPids([term.pid]);
    await Promise.race([exited, wait(5000).then(() => { throw new Error('xterm was not closed'); })]);
  } finally {
    term.kill('SIGKILL');
  }
});

test('a window that disappears does not crash the tracker', { skip: !onLinuxDesktop && 'needs Linux with an X11 display' }, async () => {
  const tracker = await import('../src/tracker.js');
  for (let i = 0; i < 20; i++) {
    const term = spawn('xterm', ['-e', 'true'], { stdio: 'ignore' });
    const exited = once(term, 'exit');
    await wait(50 + i * 10);
    tracker.foregroundApp();
    await exited;
    tracker.foregroundApp();
  }
});
