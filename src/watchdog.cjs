const { spawn } = require('node:child_process');

const pid = Number(process.argv[2]);
const relaunch = JSON.parse(process.argv[3] || '{}');
const cwd = process.argv[4] || process.cwd();

function alive(p) {
  try {
    process.kill(p, 0);
    return true;
  } catch (err) {
    return err.code === 'EPERM';
  }
}

const timer = setInterval(() => {
  if (alive(pid)) return;
  clearInterval(timer);
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  try {
    const child = spawn(relaunch.exe, relaunch.args || [], { cwd, env, detached: true, stdio: 'ignore', windowsHide: false });
    child.unref();
  } catch {}
  setTimeout(() => process.exit(0), 500);
}, 1500);
