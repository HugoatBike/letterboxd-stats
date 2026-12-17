// Fabrique la web app (web/dist/) : la même interface et le même cœur que l'appli Android, qui tournent
// entièrement dans le navigateur. Seul le réseau change : les pages de Letterboxd passent par le relais
// web/functions/relay.js. Ajoute aussi de quoi l'installer sur l'écran d'accueil (icônes, manifeste).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'web', 'dist');
fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'public'), OUT, { recursive: true, filter: f => !/[\\/]widget\.(html|js|css)$/.test(f) }); // pas de mini-fenêtre widget sur le web
fs.cpSync(path.join(ROOT, 'lib'), path.join(OUT, 'lib'), { recursive: true });

// icônes : carrées et pleines (iOS arrondit lui-même les coins)
const svg = fs.readFileSync(path.join(ROOT, 'public', 'icon.svg'), 'utf8').replace(/rx="14"/, 'rx="0"');
for (const size of [180, 192, 512]) await sharp(Buffer.from(svg), { density: 72 * size / 64 }).resize(size, size).png().toFile(path.join(OUT, `icon-${size}.png`));
fs.writeFileSync(path.join(OUT, 'manifest.webmanifest'), JSON.stringify({
  name: 'Letterboxd Stats', short_name: 'LB Stats', lang: 'fr', start_url: './', scope: './', display: 'standalone',
  background_color: '#0f1317', theme_color: '#0f1317',
  icons: [192, 512].map(s => ({ src: `icon-${s}.png`, sizes: `${s}x${s}`, type: 'image/png' })),
}, null, 2));

const index = path.join(OUT, 'index.html');
let html = fs.readFileSync(index, 'utf8');
const anchor = '<link rel="stylesheet" href="style.css">';
if (!html.includes(anchor)) throw new Error('Point d’insertion introuvable dans index.html');
html = html.replace(anchor, `${anchor}
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="icon-180.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="LB Stats">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<script src="web.js"></script>`);
// dans un fichier : la politique de sécurité du contenu interdit les scripts écrits dans la page
fs.writeFileSync(path.join(OUT, 'web.js'), 'window.LBX_WEB = true; // web app : le cœur tourne dans la page (native.mjs), le réseau passe par le relais\n');
fs.writeFileSync(index, html);
console.log(`web/dist prêt (${fs.readdirSync(OUT, { recursive: true }).length} fichiers)`);
