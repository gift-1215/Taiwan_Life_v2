import { readFile, writeFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
const sharp = createRequire(import.meta.url)(process.env.SHARP_MODULE || 'sharp');
const svg = await readFile('public/icon.svg');
if (existsSync('ios/App/App/Assets.xcassets')) {
  await sharp(svg).resize(1024, 1024).flatten({ background: '#e9eddf' }).png().toFile('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png');
  const logo = await sharp(svg).resize(330, 330).png().toBuffer();
  const splash = await sharp({ create: { width: 2732, height: 2732, channels: 3, background: '#edf0e7' } }).composite([{ input: logo, gravity: 'center' }]).png().toBuffer();
  for (const name of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) await writeFile(`ios/App/App/Assets.xcassets/Splash.imageset/${name}`, splash);
}
const sizes = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
if (existsSync('android/app/src/main/res')) {
  for (const [density, size] of Object.entries(sizes)) {
    const folder = `android/app/src/main/res/mipmap-${density}`;
    if (!existsSync(folder)) continue;
    for (const name of await readdir(folder)) {
      if (!name.endsWith('.png')) continue;
      await sharp(svg).resize(name.includes('foreground') ? size * 2.25 : size, name.includes('foreground') ? size * 2.25 : size).flatten({ background: '#e9eddf' }).png().toFile(`${folder}/${name}`);
    }
  }
}
console.log('Native app icons and launch screens generated.');
