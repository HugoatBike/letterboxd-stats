// Letterboxd Stats — serveur local (Node.js, sans dépendances)
// Toute la logique Letterboxd est dans lib/core.mjs (partagée avec l'appli Android) ;
// ce fichier ne fait que servir l'interface, brancher le cœur sur Node et ouvrir la fenêtre.
// Il tourne aussi dans « Letterboxd Stats.exe » (tools/build-exe.mjs) : l'interface est alors embarquée dans l'exe.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn, execFile } from 'node:child_process';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import sea from 'node:sea';
import { createCore, HttpError, UA } from './lib/core.mjs';

const IN_EXE = sea.isSea();
const ROOT = IN_EXE ? path.dirname(process.execPath) : path.dirname(fileURLToPath(import.meta.url));
const PUB = path.join(ROOT, 'public');
const LIB_DIR = path.join(ROOT, 'lib');
// données : à côté du code en version « dossier », dans %LOCALAPPDATA% en version .exe
const DATA = process.env.LBX_DATA || (IN_EXE ? path.join(process.env.LOCALAPPDATA || ROOT, 'Letterboxd Stats') : path.join(ROOT, 'data'));
const PORT = +process.env.PORT || 4178;
const URL_APP = `http://localhost:${PORT}/`;
const WIDGET_MODE = process.argv.includes('--widget');
const APP_MODE = (IN_EXE && !process.argv.includes('--server')) || process.argv.includes('--app') || WIDGET_MODE; // --server : sans fenêtre
const NO_WINDOW = process.argv.includes('--updated'); // relancé après une mise à jour : la fenêtre déjà ouverte se recharge seule
const openStart = () => WIDGET_MODE ? openWidget() : openWindow();
fs.mkdirSync(DATA, { recursive: true });
// version = date de modification du code : sert à remplacer un ancien serveur encore ouvert
const VERSION = IN_EXE ? 'exe-' + fs.statSync(process.execPath).mtimeMs
  : ['server.mjs', 'lib/core.mjs', 'lib/parsers.mjs'].map(f => fs.statSync(path.join(ROOT, f)).mtimeMs).join('-');
const sleep = ms => new Promise(r => setTimeout(r, ms));
// numéro de version de l'exe, fixé à la construction (tools/build-exe.mjs)
const APP_VERSION = typeof __LBX_VERSION__ === 'string' ? __LBX_VERSION__ : null;

/* ---------- Branchement du cœur sur Node ---------- */
const FILES = { library: 'library.json', films: 'films.json', reco: 'reco.json', top500: 'top500.json', popular: 'popular.json', upcoming: 'upcoming.json', friends: 'friends.json', prefs: 'prefs.json', offline: 'offline.json', sagas: 'sagas.json' };
const store = {
  load: (name, d) => { try { return JSON.parse(fs.readFileSync(path.join(DATA, FILES[name]), 'utf8')); } catch { return d; } },
  // écrit à côté puis remplace : une coupure en pleine écriture n'abîme pas les données
  save: (name, obj) => {
    const f = path.join(DATA, FILES[name]), text = JSON.stringify(obj);
    try { fs.writeFileSync(f + '.tmp', text); fs.renameSync(f + '.tmp', f); }
    catch { fs.writeFileSync(f, text); } // fichier tenu par un antivirus, par exemple
  },
  remove: name => fs.rmSync(path.join(DATA, FILES[name]), { force: true }),
};
// langue des messages : celle choisie dans l'interface (préférences du cœur)
const L = (fr, en) => store.load('prefs', {}).lang === 'en' ? en : fr;
async function nodeHttp(url, { redirect = 'follow', binary = false, headers = UA } = {}) {
  const r = await fetch(url, { headers, redirect });
  const body = binary ? new Uint8Array(await r.arrayBuffer()) : await r.text();
  return { status: r.status, ok: r.ok, url: r.url, location: r.headers.get('location'), type: r.headers.get('content-type'), body };
}
// affiches gardées pour le hors ligne : un fichier par affiche (nom tiré de son adresse), avec l'adresse dans un index
const POSTERS = path.join(DATA, 'affiches'), POSTER_INDEX = path.join(POSTERS, 'index.json');
const EXT = { 'image/png': '.png', 'image/webp': '.webp' };
let posterIndex = null; // adresse → nom du fichier
const pIndex = () => posterIndex ||= (() => { try { return JSON.parse(fs.readFileSync(POSTER_INDEX, 'utf8')); } catch { return {}; } })();
const pSave = () => fs.writeFileSync(POSTER_INDEX, JSON.stringify(posterIndex));
const blobs = {
  get: async url => {
    const name = pIndex()[url]; if (!name) return null;
    try { return { type: Object.keys(EXT).find(t => name.endsWith(EXT[t])) || 'image/jpeg', bytes: fs.readFileSync(path.join(POSTERS, name)) }; } catch { return null; }
  },
  put: async (url, { type, bytes }) => {
    fs.mkdirSync(POSTERS, { recursive: true });
    const name = crypto.createHash('sha1').update(url).digest('hex').slice(0, 20) + (EXT[String(type).split(';')[0]] || '.jpg');
    fs.writeFileSync(path.join(POSTERS, name), bytes);
    pIndex()[url] = name; pSave();
  },
  del: async url => { const name = pIndex()[url]; if (!name) return; fs.rmSync(path.join(POSTERS, name), { force: true }); delete posterIndex[url]; pSave(); },
  keys: async () => Object.keys(pIndex()),
  stats: async () => { let n = 0, bytes = 0; for (const name of Object.values(pIndex())) { try { bytes += fs.statSync(path.join(POSTERS, name)).size; n++; } catch { } } return { n, bytes }; },
};

/* ---------- Sauvegardes automatiques ---------- */
// L'interface les prépare (journal, fiches, records des jeux…) ; ici on ne fait que les ranger.
const BACKUPS = path.join(DATA, 'sauvegardes'), BACKUP_KEEP = 10;
const BACKUP_NAME = /^sauvegarde-\d{4}-\d{2}-\d{2}-\d{6}\.lbxs$/;
const backups = {
  list: () => { try { return fs.readdirSync(BACKUPS).filter(n => BACKUP_NAME.test(n)).sort().reverse().map(name => ({ name, size: fs.statSync(path.join(BACKUPS, name)).size })); } catch { return []; } },
  save: (name, bytes) => {
    if (!BACKUP_NAME.test(name) || bytes[0] !== 0x1f || bytes[1] !== 0x8b) throw new HttpError(400, L('sauvegarde invalide', 'invalid backup'));
    fs.mkdirSync(BACKUPS, { recursive: true });
    const f = path.join(BACKUPS, name);
    fs.writeFileSync(f + '.tmp', bytes); fs.renameSync(f + '.tmp', f);
    for (const old of backups.list().slice(BACKUP_KEEP)) fs.rmSync(path.join(BACKUPS, old.name), { force: true });
    return { ok: true };
  },
  read: name => { if (!BACKUP_NAME.test(name)) throw new HttpError(400, L('sauvegarde invalide', 'invalid backup')); try { return fs.readFileSync(path.join(BACKUPS, name)); } catch { throw new HttpError(404, L('Sauvegarde introuvable.', 'Backup not found.')); } },
  clear: () => { for (const b of backups.list()) fs.rmSync(path.join(BACKUPS, b.name), { force: true }); return { ok: true }; },
};
let core; // prêt avant l'ouverture du port (voir la fin du fichier)

/* ---------- HTTP ---------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8' };
const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); };
const body = req => new Promise((ok, ko) => { const c = []; req.on('data', d => c.push(d)); req.on('end', () => ok(Buffer.concat(c))); req.on('error', ko); });
let lastPing = Date.now();
// Pages ouvertes (fenêtre, widget) : chacune se signale à l'ouverture puis toutes les 15 s (/api/ping?c=<id>)
// et dit au revoir en se fermant (/api/bye). Sans page ouverte, l'appli s'arrête aussitôt (voir la fin du fichier).
const clients = new Map(); // id de la page → dernier signe de vie
let seenClient = false, lastBye = 0;

// noms acceptés pour le serveur : une page piégée qui ferait pointer son propre domaine vers ce PC
// (« DNS rebinding ») arrive avec son nom à elle, et ne peut donc rien lire
const HOSTS_OK = new Set([`localhost:${PORT}`, `127.0.0.1:${PORT}`]);

const server = http.createServer(async (req, res) => {
  if (!HOSTS_OK.has(String(req.headers.host || '').toLowerCase())) { res.writeHead(403, { 'Content-Type': 'text/plain' }); return res.end('Forbidden'); }
  const u = new URL(req.url, URL_APP);
  try {
    if (u.pathname.startsWith('/api/')) {
      lastPing = Date.now();
      const cid = (u.searchParams.get('c') || '').slice(0, 64);
      if (cid && u.pathname === '/api/ping') { clients.set(cid, Date.now()); seenClient = true; }
      // n'accepte les requêtes que depuis l'appli elle-même
      const origin = req.headers.origin;
      if (req.method === 'POST' && origin && origin !== URL_APP.slice(0, -1)) return json(res, 403, { error: L('origine refusée', 'origin refused') });
      if (u.pathname === '/api/version') return json(res, 200, { version: VERSION, app: 'letterboxd-stats' });
      if (req.method === 'POST' && u.pathname === '/api/bye') { if (cid) clients.delete(cid); lastBye = Date.now(); return json(res, 200, { ok: true }); }
      if (req.method === 'POST' && u.pathname === '/api/shutdown') {
        json(res, 200, { ok: true });
        await core.flush();
        return setTimeout(() => process.exit(0), 200);
      }
      if (u.pathname === '/api/update') return json(res, 200, req.method === 'POST' ? await installUpdate() : await checkUpdate());
      if (req.method === 'POST' && u.pathname === '/api/open') { openWindow(); return json(res, 200, { ok: true }); }
      if (req.method === 'POST' && u.pathname === '/api/open-widget') { openWidget(); return json(res, 200, { ok: true }); }
      if (req.method === 'POST' && u.pathname === '/api/open-link') { openLink(JSON.parse((await body(req)).toString() || '{}').url); return json(res, 200, { ok: true }); }
      if (u.pathname === '/api/img') {
        const img = await core.poster(u.searchParams.get('u') || '', { cached: u.searchParams.has('cached') });
        res.writeHead(200, { 'Content-Type': img.type, 'Cache-Control': 'max-age=86400' });
        return res.end(img.bytes);
      }
      if (u.pathname === '/api/backups') {
        if (req.method !== 'POST') return json(res, 200, { where: BACKUPS, files: backups.list() });
        return json(res, 200, backups.save(u.searchParams.get('name') || '', await body(req)));
      }
      if (u.pathname === '/api/backups/file') { const b = backups.read(u.searchParams.get('name') || ''); res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store' }); return res.end(b); }
      if (req.method === 'POST' && u.pathname === '/api/backups/clear') return json(res, 200, backups.clear());
      let payload;
      if (req.method === 'POST') {
        const raw = await body(req);
        payload = u.pathname === '/api/import' || u.pathname === '/api/friend/import' ? new Uint8Array(raw) : JSON.parse(raw.toString() || '{}');
      }
      return json(res, 200, await core.handle(req.method, u.pathname, u.searchParams, payload));
    }
    // fichiers de l'interface (public/) et module commun (lib/, utilisé par l'appli Android)
    if (IN_EXE) {
      const key = u.pathname === '/' ? 'public/index.html' : u.pathname.startsWith('/lib/') ? u.pathname.slice(1) : 'public' + u.pathname;
      let asset; try { asset = sea.getAsset(decodeURIComponent(key)); } catch { res.writeHead(404); return res.end('404'); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(key)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
      return res.end(Buffer.from(asset));
    }
    const base = u.pathname.startsWith('/lib/') ? ROOT : PUB;
    let p = path.normalize(path.join(base, decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname)));
    if (!(p.startsWith(PUB + path.sep) || p.startsWith(LIB_DIR + path.sep)) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end('404'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    fs.createReadStream(p).pipe(res);
  } catch (e) {
    json(res, e instanceof HttpError ? e.code : 400, { error: e.message });
  }
});

/* ---------- Mise à jour de l'exe ---------- */
// La dernière version est publiée dans les Releases GitHub (workflow windows.yml), avec un petit version.json.
const RELEASE = process.env.LBX_UPDATE_URL || 'https://github.com/HugoatBike/letterboxd-stats/releases/download/windows/'; // variable : tests
const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
let updateInfo = null, updating = false;
async function checkUpdate() {
  if (!IN_EXE || !APP_VERSION) return { exe: false, available: false };
  if (!updateInfo || Date.now() - updateInfo.at > 3600e3) {
    try {
      const r = await fetch(RELEASE + 'version.json', { headers: UA });
      const latest = r.ok ? String((await r.json()).version || '') : '';
      updateInfo = { at: Date.now(), latest: /^\d+\.\d+\.\d+$/.test(latest) ? latest : null };
    } catch { return { exe: true, current: APP_VERSION, available: false, error: 'hors ligne' }; }
  }
  return { exe: true, current: APP_VERSION, latest: updateInfo.latest, available: !!updateInfo.latest && newer(updateInfo.latest, APP_VERSION) };
}
// Windows ne laisse pas remplacer un exe en cours d'exécution, mais il laisse le renommer :
// l'ancien devient « .old », le nouveau prend sa place et démarre, puis l'ancien s'arrête.
async function installUpdate() {
  const info = await checkUpdate();
  if (!info.available) throw new HttpError(409, L('Pas de nouvelle version.', 'No new version.'));
  if (updating) throw new HttpError(409, L('Mise à jour déjà en cours.', 'Update already in progress.'));
  updating = true;
  const exe = process.execPath, fresh = exe + '.new', old = exe + '.old';
  try {
    const r = await fetch(RELEASE + 'Letterboxd-Stats.exe', { headers: UA });
    if (!r.ok) throw new Error(L('téléchargement impossible (HTTP ', 'download failed (HTTP ') + r.status + ')');
    const bytes = Buffer.from(await r.arrayBuffer());
    if (bytes.length < 10e6 || bytes.toString('latin1', 0, 2) !== 'MZ') throw new Error(L('fichier téléchargé invalide', 'invalid downloaded file'));
    fs.writeFileSync(fresh, bytes);
    fs.rmSync(old, { force: true });
    fs.renameSync(exe, old);
    try { fs.renameSync(fresh, exe); } catch (e) { fs.renameSync(old, exe); throw e; }
  } catch (e) {
    updating = false;
    fs.rmSync(fresh, { force: true });
    throw new HttpError(500, L(`Mise à jour impossible : ${e.code === 'EPERM' || e.code === 'EACCES' ? "le dossier de l'exe est protégé en écriture" : e.message}. Télécharge la nouvelle version à la main.`, `Update failed: ${e.code === 'EPERM' || e.code === 'EACCES' ? "the exe's folder is write-protected" : e.message}. Download the new version by hand.`));
  }
  await core.flush();
  // le nouvel exe arrête celui-ci (version différente) puis reprend le port ; la fenêtre se recharge toute seule
  spawn(exe, ['--updated', ...(WIDGET_MODE ? ['--widget'] : [])], { detached: true, stdio: 'ignore' }).unref();
  return { ok: true, version: info.latest };
}
if (IN_EXE) setTimeout(() => { try { fs.rmSync(process.execPath + '.old', { force: true }); } catch { } }, 8000); // reste d'une mise à jour

/* ---------- Fenêtre d'application ---------- */
function browserExe() {
  const candidates = [
    process.env['ProgramFiles(x86)'] + '\\Microsoft\\Edge\\Application\\msedge.exe',
    process.env.ProgramFiles + '\\Microsoft\\Edge\\Application\\msedge.exe',
    process.env.ProgramFiles + '\\Google\\Chrome\\Application\\chrome.exe',
    process.env.LOCALAPPDATA + '\\Google\\Chrome\\Application\\chrome.exe',
  ];
  return candidates.find(c => c && fs.existsSync(c));
}
function openApp(url, size, profile) {
  const exe = browserExe();
  if (exe) spawn(exe, [`--app=${url}`, `--window-size=${size}`, `--user-data-dir=${path.join(DATA, profile)}`, '--no-first-run'], { detached: true, stdio: 'ignore' }).unref();
  else spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
}
// lien externe : navigateur par défaut de Windows (pas celui de la fenêtre). Sans passer par cmd, qui interpréterait l'adresse.
function openLink(link) {
  let url; try { url = new URL(link); } catch { throw new HttpError(400, 'lien invalide'); }
  if (!/^https?:$/.test(url.protocol)) throw new HttpError(400, 'lien invalide');
  spawn('rundll32', ['url.dll,FileProtocolHandler', url.href], { detached: true, stdio: 'ignore' }).on('error', e => console.error(e.message)).unref();
}
// À l'arrêt : les fenêtres de l'appli sont des navigateurs à part (profils window-profile et widget-profile).
// Edge peut en laisser tourner des processus en arrière-plan : on arrête ceux-là, et seulement ceux-là
// (jamais le navigateur personnel, qui n'utilise pas ces profils).
function closeAppBrowsers() {
  if (process.platform !== 'win32') return Promise.resolve();
  const dirs = ['window-profile', 'widget-profile'].map(p => path.join(DATA, p).replace(/'/g, "''"));
  const match = dirs.map(d => `$_.CommandLine.Contains('${d}')`).join(' -or ');
  const ps = `Get-CimInstance Win32_Process -Filter "Name='msedge.exe' or Name='chrome.exe'" | Where-Object { $_.CommandLine -and (${match}) } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`;
  return new Promise(ok => execFile('powershell', ['-NoProfile', '-NonInteractive', '-Command', ps], { timeout: 10000, windowsHide: true }, () => ok()));
}
let quitting = false;
async function quitApp() {
  if (quitting) return;
  quitting = true;
  try { await core.flush(); } catch { } // ce qui a été récupéré est gardé ; une synchro interrompue reprend au prochain lancement
  await sleep(1500); // laisse le navigateur se fermer de lui-même
  await closeAppBrowsers();
  process.exit(0);
}
const openWindow = () => openApp(URL_APP, '1480,940', 'window-profile');
// widget : profil séparé, pour que la petite taille de fenêtre soit respectée
const openWidget = () => openApp(URL_APP + 'widget.html', '400,290', 'widget-profile');

// Un serveur tourne déjà sur le port : si c'est une ancienne version de l'appli, on la remplace.
async function replaceOldServer() {
  let v = null;
  try { const r = await fetch(URL_APP + 'api/version'); if (r.ok) v = await r.json(); } catch { }
  if (v?.version === VERSION) return false; // même version : on la réutilise
  if (v?.app === 'letterboxd-stats') {
    await fetch(URL_APP + 'api/shutdown', { method: 'POST', headers: { Origin: URL_APP.slice(0, -1) } }).catch(() => { });
  } else {
    // très ancienne version sans /api/shutdown : on l'arrête seulement si c'est bien node + server.mjs
    const { execFileSync } = await import('node:child_process');
    try {
      const pid = execFileSync('powershell', ['-NoProfile', '-Command', `(Get-NetTCPConnection -LocalPort ${PORT} -State Listen).OwningProcess`]).toString().trim().split(/\s+/)[0];
      const cmd = execFileSync('powershell', ['-NoProfile', '-Command', `(Get-CimInstance Win32_Process -Filter "ProcessId=${+pid}").CommandLine`]).toString();
      if (!/node(\.exe)?"?\s.*server\.mjs/i.test(cmd)) return false; // autre programme : on n'y touche pas
      process.kill(+pid);
    } catch { return false; }
  }
  for (let i = 0; i < 20; i++) { await sleep(250); try { await fetch(URL_APP + 'api/ping'); } catch { return true; } }
  return false;
}

server.on('error', async e => {
  if (e.code !== 'EADDRINUSE') throw e;
  if (!server._retried && await replaceOldServer()) { server._retried = true; console.log('Ancienne version arrêtée, redémarrage.'); return server.listen(PORT, '127.0.0.1'); }
  console.log('Déjà lancé : ouverture de la fenêtre.');
  if (APP_MODE && !NO_WINDOW) openStart();
  setTimeout(() => process.exit(0), 500);
});
server.on('listening', () => {
  console.log(`Letterboxd Stats → ${URL_APP}`);
  if (APP_MODE) {
    if (!NO_WINDOW) openStart();
    // s'arrête dès que plus aucune fenêtre n'est ouverte, même pendant une synchronisation
    setInterval(() => {
      const now = Date.now();
      for (const [c, t] of clients) if (now - t > 45000) clients.delete(c); // page disparue sans dire au revoir (plantage)
      // 4 s de calme après la dernière fermeture : un simple rechargement de la page ne ferme pas l'appli.
      // Page d'une ancienne version (sans identifiant) : l'ancienne règle, une minute sans nouvelles.
      const closed = seenClient ? !clients.size && now - lastPing > 4000 && now - lastBye > 4000 : now - lastPing > 60000;
      if (closed) quitApp();
    }, 1000);
  }
});
createCore({ http: nodeHttp, store, blobs, inflateRaw: async b => new Uint8Array(zlib.inflateRawSync(b)) })
  .then(c => { core = c; server.listen(PORT, '127.0.0.1'); });
