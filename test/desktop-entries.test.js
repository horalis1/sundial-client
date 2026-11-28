import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  applicationDirs, buildNameIndex, parseDesktopEntry, prettyName,
} from '../src/desktop-entries.js';

test('reads the name and program from a desktop entry', () => {
  const entry = parseDesktopEntry([
    '[Desktop Entry]',
    'Type=Application',
    'Name=Minecraft Launcher',
    'Name[de]=Minecraft-Starter',
    'Exec=env GDK_BACKEND=x11 "/opt/minecraft-launcher/minecraft-launcher" %U',
    'StartupWMClass=MinecraftLauncher',
    '[Desktop Action New]',
    'Name=Something else',
    'Exec=other',
  ].join('\n'));
  assert.equal(entry.name, 'Minecraft Launcher');
  assert.deepEqual(entry.keys.sort(), ['minecraft-launcher', 'minecraftlauncher']);
});

test('flatpak launchers and links are not mapped by their launcher', () => {
  assert.deepEqual(parseDesktopEntry('[Desktop Entry]\nName=Spotify\nExec=/usr/bin/flatpak run com.spotify.Client').keys, []);
  assert.equal(parseDesktopEntry('[Desktop Entry]\nType=Link\nName=Docs\nURL=https://example.com'), null);
});

test('builds an index from application folders, first folder wins', () => {
  const root = mkdtempSync(join(tmpdir(), 'sundial-desktop-'));
  const user = join(root, 'user');
  const system = join(root, 'system');
  mkdirSync(user);
  mkdirSync(system);
  writeFileSync(join(user, 'supertux2.desktop'), '[Desktop Entry]\nName=SuperTux (mine)\nExec=supertux2\n');
  writeFileSync(join(system, 'supertux2.desktop'), '[Desktop Entry]\nName=SuperTux\nExec=/usr/games/supertux2\n');
  writeFileSync(join(system, 'org.gnome.Chess.desktop'), '[Desktop Entry]\nName=Chess\nExec=gnome-chess\n');
  const index = buildNameIndex([user, system, join(root, 'missing')]);
  assert.equal(index.get('supertux2'), 'SuperTux (mine)');
  assert.equal(index.get('gnome-chess'), 'Chess');
  assert.equal(index.get('org.gnome.chess'), 'Chess');
});

test('application folders follow the XDG variables', () => {
  const dirs = applicationDirs({ HOME: '/home/kid', XDG_DATA_DIRS: '/usr/share:/opt/share' });
  assert.equal(dirs[0], join('/home/kid', '.local', 'share', 'applications'));
  assert.ok(dirs.includes(join('/opt/share', 'applications')));
  assert.ok(dirs.includes('/var/lib/snapd/desktop/applications'));
});

test('unknown programs get a readable name', () => {
  assert.equal(prettyName('my-cool_game'), 'My cool game');
});
