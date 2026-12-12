// Logo de Letterboxd Stats : les trois ronds orange / vert / bleu deviennent trois barres d'histogramme
// qui montent. Dessiné sur une grille de 64 unités ; partagé par l'icône PC, l'icône Android et icon.svg.

export const BG = [0x14, 0x18, 0x1c];
const R = 7; // rayon des barres (largeur 14)
export const BARS = [ // centre x, centre du rond du haut, couleur, opacité (superposées comme le logo d'origine)
  { x: 20, top: 38, rgb: [255, 128, 0], a: 1 },
  { x: 32, top: 29, rgb: [0, 224, 84], a: .92 },
  { x: 44, top: 19, rgb: [64, 188, 244], a: .92 },
];
const BASE = 50;              // bas des barres
const LINE = { x0: 11, x1: 53, y: 54, h: 2.4, rgb: [58, 67, 77] }; // ligne de base de l'histogramme
const CORNER = 14;            // coins du fond

const inBar = (X, Y, b) => (Y >= b.top && Y <= BASE && Math.abs(X - b.x) <= R) || (X - b.x) ** 2 + (Y - b.top) ** 2 <= R * R;
const over = (c, rgb, a) => { const A = a + c[3] * (1 - a); return [0, 1, 2].map(i => (rgb[i] * a + c[i] * c[3] * (1 - a)) / A).concat(A); };

// couleur [r, g, b, alpha 0..1] au point (X, Y) en unités de la grille
export function sample(X, Y, { background = true, rounded = true } = {}) {
  let c = [0, 0, 0, 0];
  if (background) {
    const inside = !rounded || (() => {
      const dx = Math.max(CORNER - X, X - (64 - CORNER), 0), dy = Math.max(CORNER - Y, Y - (64 - CORNER), 0);
      return dx * dx + dy * dy <= CORNER * CORNER;
    })();
    if (!inside) return c;
    c = [...BG, 1];
  }
  const h = LINE.h / 2, lx = Math.min(Math.max(X, LINE.x0 + h), LINE.x1 - h); // ligne aux bouts arrondis
  if ((X - lx) ** 2 + (Y - LINE.y) ** 2 <= h * h) c = over(c, LINE.rgb, 1);
  for (const b of BARS) if (inBar(X, Y, b)) c = over(c, b.rgb, b.a);
  return c;
}

// image RGBA (Float32, 0..255) de size × size.
// background : fond arrondi ; scale < 1 : logo réduit autour du centre, fond inchangé (icône adaptative Android)
export function render(size, { scale = 1, background = true, rounded = true } = {}) {
  const px = new Float32Array(size * size * 4), SS = 4, u = 64 / size;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const X = (x + (sx + .5) / SS) * u, Y = (y + (sy + .5) / SS) * u;
      const bg = background ? sample(X, Y, { background: true, rounded }).slice(0, 4) : [0, 0, 0, 0];
      const keepBg = background ? [...BG, bg[3]] : bg; // fond seul (le logo est redessiné à l'échelle)
      const fg = sample((X - 32) / scale + 32, (Y - 32) / scale + 32, { background: false });
      const c = fg[3] ? over(keepBg, fg.slice(0, 3), fg[3]) : keepBg;
      r += c[0] * c[3]; g += c[1] * c[3]; b += c[2] * c[3]; a += c[3];
    }
    const o = (y * size + x) * 4;
    px[o] = a ? r / a : 0; px[o + 1] = a ? g / a : 0; px[o + 2] = a ? b / a : 0; px[o + 3] = a / (SS * SS) * 255;
  }
  return px;
}

// même dessin en SVG
export function svg() {
  const hex = c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
  const bars = BARS.map(b => `<path d="M${b.x - R} ${BASE}V${b.top}a${R} ${R} 0 0 1 ${2 * R} 0V${BASE}Z" fill="${hex(b.rgb)}"${b.a < 1 ? ` opacity="${b.a}"` : ''}/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="${CORNER}" fill="${hex(BG)}"/>`
    + `<rect x="${LINE.x0}" y="${LINE.y - LINE.h / 2}" width="${LINE.x1 - LINE.x0}" height="${LINE.h}" rx="${LINE.h / 2}" fill="${hex(LINE.rgb)}"/>${bars}</svg>\n`;
}
