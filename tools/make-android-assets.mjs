// Génère les images sources de l'appli Android (assets/*.png) : icône, icône adaptative, écran de lancement.
// Dessin du logo (tools/logo.mjs), sans dépendance. Usage : node tools/make-android-assets.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { render } from './logo.mjs';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets');
fs.mkdirSync(OUT, { recursive: true });
function png(size, px) {
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = b => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const l = Buffer.alloc(4); l.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size * 4; x++) raw[y * (size * 4 + 1) + 1 + x] = Math.round(px[y * size * 4 + x]);
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const save = (name, size, opts) => { fs.writeFileSync(path.join(OUT, name), png(size, render(size, opts))); console.log('assets/' + name); };
save('icon-only.png', 1024, { rounded: false }); // Android découpe lui-même la forme de l'icône
// icône adaptative : premier plan transparent, logo réduit pour tenir dans la zone sûre (~61 % du centre)
save('icon-foreground.png', 1024, { background: false, scale: .68 });
save('icon-background.png', 1024, { rounded: false, scale: 0 }); // fond seul
// écran de lancement : logo petit au centre d'un fond uni
save('splash.png', 1366, { rounded: false, scale: .2 });
save('splash-dark.png', 1366, { rounded: false, scale: .2 });
