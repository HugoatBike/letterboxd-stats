// Génère public/icon.ico (3 cercles façon Letterboxd), sans dépendance.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icon.ico');

function image(S) {
  const px = new Uint8Array(S * S * 4);
  const circles = [[0.28, [255, 128, 0]], [0.5, [0, 224, 84]], [0.72, [64, 188, 244]]];
  const R = S * 0.16, bg = [20, 24, 28], rad = S * 0.22;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let acc = [0, 0, 0, 0];
    for (let sy = 0; sy < 4; sy++) for (let sx = 0; sx < 4; sx++) {
      const X = x + (sx + .5) / 4, Y = y + (sy + .5) / 4;
      // carré arrondi
      const dx = Math.max(rad - X, X - (S - rad), 0), dy = Math.max(rad - Y, Y - (S - rad), 0);
      if (dx * dx + dy * dy > rad * rad) continue;
      let c = bg;
      for (const [cx, col] of circles) if ((X - cx * S) ** 2 + (Y - S / 2) ** 2 <= R * R) c = col;
      acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2]; acc[3] += 255;
    }
    const i = ((S - 1 - y) * S + x) * 4; // BMP : de bas en haut, BGRA
    const n = 16;
    px[i] = acc[2] / n; px[i + 1] = acc[1] / n; px[i + 2] = acc[0] / n; px[i + 3] = acc[3] / n;
    if (acc[3]) { const a = acc[3] / 255; px[i] = acc[2] / a; px[i + 1] = acc[1] / a; px[i + 2] = acc[0] / a; }
  }
  const hdr = Buffer.alloc(40);
  hdr.writeUInt32LE(40, 0); hdr.writeInt32LE(S, 4); hdr.writeInt32LE(S * 2, 8);
  hdr.writeUInt16LE(1, 12); hdr.writeUInt16LE(32, 14);
  const mask = Buffer.alloc(Math.ceil(S / 32) * 4 * S);
  return Buffer.concat([hdr, Buffer.from(px), mask]);
}

const sizes = [16, 32, 48, 256];
const imgs = sizes.map(image);
const head = Buffer.alloc(6 + 16 * sizes.length);
head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
let off = head.length;
sizes.forEach((s, i) => {
  const e = 6 + i * 16;
  head[e] = s === 256 ? 0 : s; head[e + 1] = s === 256 ? 0 : s;
  head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
  head.writeUInt32LE(imgs[i].length, e + 8); head.writeUInt32LE(off, e + 12);
  off += imgs[i].length;
});
fs.writeFileSync(out, Buffer.concat([head, ...imgs]));
console.log('Icône écrite :', out);
