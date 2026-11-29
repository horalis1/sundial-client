import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';

const clientDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const sharedDir = [join(clientDir, 'shared'), join(clientDir, '..', 'shared')].find((dir) => existsSync(join(dir, 'rules.js')));
if (!sharedDir) throw new Error('Could not find the shared folder (rules.js, icons, logo).');

const vendorDir = join(clientDir, 'src', 'vendor');
const iconsDir = join(vendorDir, 'icons');
const pngDir = join(iconsDir, 'png');
const buildDir = join(clientDir, 'build', 'generated');
for (const dir of [vendorDir, iconsDir, pngDir, buildDir]) mkdirSync(dir, { recursive: true });

for (const file of ['rules.js', 'pin.js', 'unlock-code.js']) copyFileSync(join(sharedDir, file), join(vendorDir, file));

writeFileSync(join(vendorDir, 'config.json'), JSON.stringify({ server: process.env.SUNDIAL_SERVER || '' }, null, 2));

const svgs = readdirSync(join(sharedDir, 'icons')).filter((file) => file.endsWith('.svg'));
for (const file of svgs) copyFileSync(join(sharedDir, 'icons', file), join(iconsDir, file));

const renderSvg = (file, size) => new Resvg(readFileSync(join(sharedDir, 'icons', file)), {
  fitTo: { mode: 'width', value: size },
  background: 'rgba(0,0,0,0)',
}).render().asPng();

for (const state of ['normal', 'warning', 'locked', 'offline']) {
  for (const size of [16, 20, 24, 32, 48]) {
    writeFileSync(join(pngDir, `tray-${state}-${size}.png`), renderSvg(`tray-${state}.svg`, size));
  }
}

const logoDir = join(sharedDir, 'logo');
for (const size of [16, 24, 32, 48, 64, 128, 256]) copyFileSync(join(logoDir, `sundial-${size}.png`), join(pngDir, `sundial-${size}.png`));
copyFileSync(join(logoDir, 'sundial-512.png'), join(buildDir, 'icon.png'));
copyFileSync(join(logoDir, 'sundial.ico'), join(buildDir, 'icon.ico'));
