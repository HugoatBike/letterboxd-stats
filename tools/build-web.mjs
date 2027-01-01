// Fabrique la web app (web/dist/) : la même interface et le même cœur que l'appli Android, qui tournent
// entièrement dans le navigateur. Seul le réseau change : les pages de Letterboxd passent par le relais
// web/functions/relay.js. Ajoute aussi de quoi l'installer sur l'écran d'accueil (icônes, manifeste).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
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
fs.writeFileSync(path.join(OUT, 'web.js'), `window.LBX_WEB = true; // web app : le cœur tourne dans la page (native.mjs), le réseau passe par le relais
// hors ligne : sw.js garde une copie de l'appli, qui s'ouvre alors même sans réseau
if ('serviceWorker' in navigator) addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () { }); });
`);
fs.writeFileSync(index, html);

// Service worker : le réseau d'abord (la web app reste toujours à jour), sa copie quand il n'y a pas de réseau.
// Seulement les fichiers de l'appli : ni le relais, ni les autres sites.
const files = fs.readdirSync(OUT, { recursive: true, withFileTypes: true }).filter(d => d.isFile())
  .map(d => path.relative(OUT, path.join(d.parentPath || d.path, d.name)).split(path.sep).join('/'));
const hash = crypto.createHash('sha1');
for (const f of files.sort()) hash.update(f).update(fs.readFileSync(path.join(OUT, f)));
fs.writeFileSync(path.join(OUT, 'sw.js'), `// Letterboxd Stats (web app) : copie de l'appli pour l'ouvrir sans réseau. Fichier créé par tools/build-web.mjs.
const CACHE = 'lbx-${hash.digest('hex').slice(0, 12)}';
const FILES = ${JSON.stringify(['./', ...files.filter(f => f !== 'index.html')])}; // index.html : servi à l'adresse ./ (Cloudflare redirige index.html)
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('lbx-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('/relay')) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      // réseau lent : la copie après 5 s
      const r = await Promise.race([fetch(e.request), new Promise((_, ko) => setTimeout(ko, 5000, new Error('lent')))]);
      if (r.ok && !u.search) cache.put(e.request, r.clone());
      return r;
    } catch (err) {
      const hit = await cache.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' && await cache.match('./'));
      if (hit) return hit;
      throw err;
    }
  })());
});
`);
console.log(`web/dist prêt (${fs.readdirSync(OUT, { recursive: true }).length} fichiers)`);
