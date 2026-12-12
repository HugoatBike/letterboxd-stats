// Génère public/icon.ico et public/icon.svg à partir du logo (tools/logo.mjs), sans dépendance.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { render, svg } from './logo.mjs';

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icon.ico');

function image(S) {
  const src = render(S), px = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const o = (y * S + x) * 4, i = ((S - 1 - y) * S + x) * 4; // BMP : de bas en haut, BGRA
    px[i] = Math.round(src[o + 2]); px[i + 1] = Math.round(src[o + 1]); px[i + 2] = Math.round(src[o]); px[i + 3] = Math.round(src[o + 3]);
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
fs.writeFileSync(path.join(path.dirname(out), 'icon.svg'), svg());
console.log('SVG écrit : public/icon.svg');
