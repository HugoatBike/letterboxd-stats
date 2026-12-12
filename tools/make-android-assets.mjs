// Génère les images sources de l'appli Android (assets/*.png) : icône, icône adaptative, écran de lancement.
// Dessin direct des trois ronds du logo, sans dépendance. Usage : node tools/make-android-assets.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets');
fs.mkdirSync(OUT, { recursive: true });
const BG = [0x14, 0x18, 0x1c];
const DOTS = [[255, 128, 0, 1], [0, 224, 84, .92], [64, 188, 244, .92]]; // orange, vert, bleu (comme icon.svg)

// image RGBA ; dots : centre du rond du milieu (cx, cy), rayon r, écart entre centres gap
function render(size, { bg, cx = size / 2, cy = size / 2, r, gap, round = 0 }) {
  const px = new Float32Array(size * size * 4);
  const SS = 4; // sur-échantillonnage pour des bords lisses
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let acc = [0, 0, 0, 0];
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const X = x + (sx + .5) / SS, Y = y + (sy + .5) / SS;
      let c = [0, 0, 0, 0];
      if (bg) {
        const inside = !round || (() => { // carré à coins arrondis
          const dx = Math.max(round - X, X - (size - round), 0), dy = Math.max(round - Y, Y - (size - round), 0);
          return dx * dx + dy * dy <= round * round;
        })();
        if (inside) c = [...bg, 1];
      }
      DOTS.forEach(([R, G, B, A], i) => {
        const dx = X - (cx + (i - 1) * gap), dy = Y - cy;
        if (dx * dx + dy * dy <= r * r) { // « par-dessus » avec opacité
          const a = A + c[3] * (1 - A);
          c = [(R * A + c[0] * c[3] * (1 - A)) / a, (G * A + c[1] * c[3] * (1 - A)) / a, (B * A + c[2] * c[3] * (1 - A)) / a, a];
        }
      });
      acc = [acc[0] + c[0] * c[3], acc[1] + c[1] * c[3], acc[2] + c[2] * c[3], acc[3] + c[3]];
    }
    const n = SS * SS, a = acc[3] / n, o = (y * size + x) * 4;
    px[o] = a ? acc[0] / acc[3] : 0; px[o + 1] = a ? acc[1] / acc[3] : 0; px[o + 2] = a ? acc[2] / acc[3] : 0; px[o + 3] = a * 255;
  }
  return px;
}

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
const S = 1024, u = S / 64; // icon.svg est dessinée sur 64 unités
save('icon-only.png', S, { bg: BG, r: 10 * u, gap: 14 * u });
// icône adaptative Android : le logo doit tenir dans la zone sûre (~61 % du centre)
save('icon-foreground.png', S, { r: 10 * u * .62, gap: 14 * u * .62 });
save('icon-background.png', S, { bg: BG, r: 0, gap: 0 });
// écran de lancement
save('splash.png', 1366, { bg: BG, r: 46, gap: 64 });
save('splash-dark.png', 1366, { bg: BG, r: 46, gap: 64 });
