// Letterboxd Stats — serveur local (Node.js, sans dépendances)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { unzip, parseCSV, parseFilmPage, parseRSS, parseFilmography, parseList } from './lib/parsers.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUB = path.join(ROOT, 'public');
const DATA = process.env.LBX_DATA || path.join(ROOT, 'data');
const LIB_FILE = path.join(DATA, 'library.json');
const META_FILE = path.join(DATA, 'films.json');
const RECO_FILE = path.join(DATA, 'reco.json');
const PORT = +process.env.PORT || 4178;
const URL_APP = `http://localhost:${PORT}/`;
const APP_MODE = process.argv.includes('--app');
fs.mkdirSync(DATA, { recursive: true });
// version = date de modification du code : sert à remplacer un ancien serveur encore ouvert
const VERSION = ['server.mjs', 'lib/parsers.mjs'].map(f => fs.statSync(path.join(ROOT, f)).mtimeMs).join('-');

const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36', 'Accept-Language': 'en-US,en;q=0.9' };

/* ---------- Stockage ---------- */
const load = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const emptyLib = () => ({ username: null, profile: null, importedAt: null, rssSyncedAt: null, films: {}, diary: [], watchlist: [] });
let lib = load(LIB_FILE, emptyLib());
let meta = load(META_FILE, {});
const saveLib = () => fs.writeFileSync(LIB_FILE, JSON.stringify(lib));
const saveMeta = () => fs.writeFileSync(META_FILE, JSON.stringify(meta));

const keyOf = (name, year) => `${String(name).trim().toLowerCase()}|${year || ''}`;
const ensureFilm = (name, year) => {
  const k = keyOf(name, year);
  return lib.films[k] ||= { key: k, name, year: +year || null, uri: null, slug: null, watched: false, addedDate: null, rating: null, liked: false };
};

/* ---------- Import de l'export officiel ---------- */
function importExport(zipBuf) {
  const files = unzip(zipBuf);
  const pick = suffix => {
    const name = Object.keys(files).find(n => !/(^|\/)(deleted|orphaned)\//.test(n) && (n === suffix || n.endsWith('/' + suffix)));
    return name && files[name] ? parseCSV(files[name].toString('utf8')) : null;
  };
  const watched = pick('watched.csv'), diary = pick('diary.csv');
  if (!watched && !diary) throw new Error("Aucun fichier diary.csv / watched.csv dans ce ZIP. Utilise l'export de Letterboxd (Settings → Data → Export).");

  const keepRss = lib.diary.filter(e => e.source === 'rss');
  const oldFilms = lib.films;
  lib.films = {}; lib.diary = []; lib.watchlist = [];

  const profile = pick('profile.csv');
  if (profile?.[0]) { lib.profile = profile[0]; lib.username = profile[0].Username || lib.username; }

  for (const r of watched || []) {
    const f = ensureFilm(r.Name, r.Year);
    f.watched = true; f.uri = r['Letterboxd URI'] || f.uri; f.addedDate = r.Date || null;
  }
  for (const r of pick('ratings.csv') || []) {
    const f = ensureFilm(r.Name, r.Year);
    f.rating = +r.Rating || null; f.uri ||= r['Letterboxd URI']; f.watched = true;
  }
  for (const r of pick('likes/films.csv') || []) {
    const f = ensureFilm(r.Name, r.Year); f.liked = true; f.uri ||= r['Letterboxd URI'];
  }
  const reviews = pick('reviews.csv') || [];
  const revIdx = new Map(reviews.map(r => [keyOf(r.Name, r.Year) + '@' + (r['Watched Date'] || r.Date), r]));
  for (const r of diary || []) {
    const k = keyOf(r.Name, r.Year);
    const f = ensureFilm(r.Name, r.Year);
    f.watched = true;
    if (!f.uri) { f.uri = r['Letterboxd URI']; f.uriIsEntry = true; }
    const wd = r['Watched Date'] || r.Date;
    const rev = revIdx.get(k + '@' + wd);
    lib.diary.push({
      key: k, watchedDate: wd, loggedDate: r.Date, rating: +r.Rating || null,
      rewatch: r.Rewatch === 'Yes', tags: r.Tags ? r.Tags.split(',').map(t => t.trim()).filter(Boolean) : [],
      review: rev?.Review || null, source: 'export',
    });
  }
  for (const r of pick('watchlist.csv') || []) {
    lib.watchlist.push({ key: keyOf(r.Name, r.Year), name: r.Name, year: +r.Year || null, uri: r['Letterboxd URI'], date: r.Date });
  }
  // conserve les slugs déjà résolus
  for (const [k, f] of Object.entries(lib.films)) if (oldFilms[k]?.slug) f.slug = oldFilms[k].slug;
  // ré-ajoute les entrées RSS plus récentes que l'export
  const seen = new Set(lib.diary.map(e => e.key + '@' + e.watchedDate));
  for (const e of keepRss) if (!seen.has(e.key + '@' + e.watchedDate)) { lib.diary.push(e); const f = oldFilms[e.key]; if (f) lib.films[e.key] ||= f; }
  lib.diary.sort((a, b) => a.watchedDate.localeCompare(b.watchedDate));
  lib.importedAt = new Date().toISOString();
  saveLib();
  return { films: Object.keys(lib.films).length, diary: lib.diary.length, watchlist: lib.watchlist.length };
}

/* ---------- Synchronisation RSS (pseudo) ---------- */
async function syncRSS(username) {
  username = String(username || '').trim().replace(/^@/, '').replace(/^https?:\/\/letterboxd\.com\//, '').replace(/\/.*$/, '').toLowerCase();
  if (!/^[a-z0-9_]+$/.test(username)) throw new Error('Pseudo Letterboxd invalide.');
  const r = await fetch(`https://letterboxd.com/${username}/rss/`, { headers: UA });
  if (r.status === 404) throw new Error(`Le profil « ${username} » est introuvable.`);
  if (!r.ok) throw new Error(`Letterboxd a répondu ${r.status}.`);
  const items = parseRSS(await r.text());
  if (lib.username && lib.username.toLowerCase() !== username && lib.importedAt) {
    throw new Error(`Les données importées appartiennent à « ${lib.username} ». Réinitialise avant de changer de compte.`);
  }
  lib.username = lib.username || username;
  const seen = new Map(lib.diary.map(e => [e.key + '@' + e.watchedDate, e]));
  let added = 0;
  for (const it of items) {
    const f = ensureFilm(it.name, it.year);
    f.watched = true;
    if (!f.slug) { f.slug = it.slug; delete f.failed; }
    if (it.rating) f.rating = it.rating;
    if (it.liked) f.liked = true;
    const id = f.key + '@' + it.watchedDate;
    const ex = seen.get(id);
    if (ex) { if (it.review && !ex.review) ex.review = it.review; continue; }
    const e = { key: f.key, watchedDate: it.watchedDate, loggedDate: it.date, rating: it.rating, rewatch: it.rewatch, tags: [], review: it.review, liked: it.liked, source: 'rss' };
    lib.diary.push(e); seen.set(id, e); added++;
  }
  lib.diary.sort((a, b) => a.watchedDate.localeCompare(b.watchedDate));
  lib.rssSyncedAt = new Date().toISOString();
  saveLib();
  return { added, total: items.length };
}

/* ---------- Enrichissement (fiches film) ---------- */
const status = { running: false, done: 0, total: 0, failed: 0, current: null };
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function get(url, opts = {}) {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const r = await fetch(url, { headers: UA, ...opts });
      if (r.status === 429 || r.status >= 500) { await r.arrayBuffer().catch(() => { }); await sleep(2000 * (attempt + 1)); continue; }
      return r;
    } catch { await sleep(1500 * (attempt + 1)); }
  }
  throw new Error('réseau');
}

async function resolveSlug(f) {
  if (f.slug) return f.slug;
  if (!f.uri) return null;
  const r = await get(f.uri, { redirect: 'manual' });
  await r.arrayBuffer().catch(() => { });
  const loc = r.headers.get('location') || '';
  const m = loc.match(/\/film\/([^/]+)\//);
  return m ? m[1] : null;
}

async function enrichOne(f) {
  const slug = await resolveSlug(f);
  if (!slug) throw new Error('slug');
  f.slug = slug;
  if (meta[slug]) return;
  const url = `https://letterboxd.com/film/${slug}/`;
  const r = await get(url);
  const html = await r.text();
  if (!r.ok) throw new Error('HTTP ' + r.status);
  meta[slug] = parseFilmPage(html, url);
}

let rerun = false;
async function runEnrich() {
  if (status.running) { rerun = true; return; }
  Object.assign(status, { running: true, done: 0, total: 0, failed: 0, current: null });
  do {
    rerun = false;
    const queue = [
      ...Object.values(lib.films).filter(f => f.watched),
      ...lib.watchlist,
    ].filter(f => !(f.slug && meta[f.slug]) && !f.failed);
    status.total = status.done + queue.length;
    let n = 0;
    const worker = async () => {
      while (queue.length) {
        const f = queue.shift();
        status.current = f.name;
        try { await enrichOne(f); } catch { status.failed++; f.failed = true; }
        status.done++;
        if (++n % 15 === 0) { saveMeta(); saveLib(); }
        await sleep(250);
      }
    };
    await Promise.all(Array.from({ length: 4 }, worker));
    saveMeta(); saveLib();
  } while (rerun);
  status.running = false; status.current = null;
}

/* ---------- Recommandations : collecte des candidats ---------- */
let reco = load(RECO_FILE, { builtAt: null, candidates: [] });
const recoStatus = { running: false, phase: '', done: 0, total: 0, error: null };

async function fetchMeta(slug) {
  const url = `https://letterboxd.com/film/${slug}/`;
  const r = await get(url);
  const html = await r.text();
  if (!r.ok) throw new Error('HTTP ' + r.status);
  meta[slug] = parseFilmPage(html, url);
  return meta[slug];
}

async function pool(items, phase, fn, conc = 4) {
  Object.assign(recoStatus, { phase, done: 0, total: items.length });
  const q = items.slice();
  await Promise.all(Array.from({ length: conc }, async () => {
    while (q.length) {
      const it = q.shift();
      try { await fn(it); } catch { }
      recoStatus.done++;
      await sleep(250);
    }
  }));
  saveMeta();
}

async function buildReco() {
  if (recoStatus.running) return;
  Object.assign(recoStatus, { running: true, error: null, phase: 'Analyse de tes notes', done: 0, total: 0 });
  try {
    // notes : note actuelle du film, sinon dernière note du journal
    const lastRating = {};
    for (const e of lib.diary) if (e.rating) lastRating[e.key] = e.rating;
    const watched = Object.values(lib.films).filter(f => f.watched);
    const rated = watched.map(f => ({ f, r: f.rating ?? lastRating[f.key] ?? null })).filter(x => x.r && x.f.slug);
    if (rated.length < 5) throw new Error('Il faut au moins 5 films notés pour te proposer des films.');
    const mean = rated.reduce((s, x) => s + x.r, 0) / rated.length;
    const watchedSlugs = new Set(watched.map(f => f.slug).filter(Boolean));
    const watchedKeys = new Set(watched.map(f => f.key));

    // 1. films « graines » : tes films les mieux notés
    const lastSeen = {};
    for (const e of lib.diary) lastSeen[e.key] = e.watchedDate;
    const seeds = rated.filter(x => x.r >= Math.max(4, mean + 0.5))
      .sort((a, b) => b.r - a.r || String(lastSeen[b.f.key] || '').localeCompare(String(lastSeen[a.f.key] || '')))
      .slice(0, 45);
    await pool(seeds.filter(s => !meta[s.f.slug] || meta[s.f.slug].v !== 2), 'Lecture de tes films préférés', s => fetchMeta(s.f.slug));

    const cand = new Map();
    const add = (slug, src) => {
      if (!slug || watchedSlugs.has(slug)) return;
      const c = cand.get(slug) || cand.set(slug, { slug, sources: [] }).get(slug);
      if (!c.sources.some(x => x.type === src.type && x.from === src.from && x.name === src.name)) c.sources.push(src);
    };
    for (const s of seeds) for (const sim of meta[s.f.slug]?.similar || []) add(sim, { type: 'similar', from: s.f.slug, name: s.f.name, rating: s.r });

    // 2. tes réalisateurs préférés (au moins 2 films notés, au-dessus de ta moyenne)
    const dirs = new Map();
    for (const x of rated) for (const d of meta[x.f.slug]?.directorLinks || []) {
      const o = dirs.get(d.slug) || dirs.set(d.slug, { ...d, rs: [] }).get(d.slug); o.rs.push(x.r);
    }
    const favDirs = [...dirs.values()].map(d => ({ ...d, avg: d.rs.reduce((a, b) => a + b, 0) / d.rs.length }))
      .filter(d => d.rs.length >= 2 && d.avg >= mean + 0.3)
      .sort((a, b) => b.avg - a.avg || b.rs.length - a.rs.length).slice(0, 10);
    await pool(favDirs, 'Filmographies de tes réalisateurs préférés', async d => {
      const r = await get(`https://letterboxd.com/director/${d.slug}/`);
      const html = await r.text();
      if (r.ok) for (const s of parseFilmography(html).slice(0, 40)) add(s, { type: 'director', name: d.name, avg: +d.avg.toFixed(2), n: d.rs.length });
    }, 3);

    // 3. ta watchlist
    for (const w of lib.watchlist) if (w.slug) add(w.slug, { type: 'watchlist' });

    // 4. fiches des candidats (les plus recommandés d'abord, plafonné)
    const score = c => c.sources.length * 10 + Math.max(0, ...c.sources.map(s => s.rating || s.avg || 0));
    const ranked = [...cand.values()].sort((a, b) => score(b) - score(a));
    const keep = ranked.filter(c => c.sources.some(s => s.type === 'watchlist')).concat(ranked.filter(c => !c.sources.some(s => s.type === 'watchlist')).slice(0, 320));
    await pool(keep.filter(c => !meta[c.slug]), 'Fiches des films à te proposer', c => fetchMeta(c.slug));

    reco = {
      builtAt: new Date().toISOString(),
      candidates: keep.filter(c => {
        const m = meta[c.slug];
        return m && !watchedKeys.has(`${String(m.title).trim().toLowerCase()}|${m.year || ''}`);
      }),
    };
    fs.writeFileSync(RECO_FILE, JSON.stringify(reco));
  } catch (e) {
    recoStatus.error = e.message;
  }
  Object.assign(recoStatus, { running: false, phase: '' });
}

/* ---------- Top 500 officiel (pour la roue) ---------- */
const TOP_FILE = path.join(DATA, 'top500.json');
let topLoading = null;
async function getTop500(force) {
  const cached = load(TOP_FILE, null);
  if (cached && !force && Date.now() - cached.fetchedAt < 7 * 864e5) return cached;
  topLoading ||= (async () => {
    const films = [];
    for (let p = 1; p <= 6; p++) {
      const r = await get(`https://letterboxd.com/official/list/letterboxds-top-500-films/page/${p}/`);
      const page = parseList(await r.text());
      if (!r.ok || !page.length) break;
      films.push(...page);
    }
    if (films.length < 100) { if (cached) return cached; throw new Error('Impossible de récupérer le Top 500 de Letterboxd pour le moment.'); }
    const seen = new Set();
    const top = { fetchedAt: Date.now(), films: films.filter(f => !seen.has(f.slug) && seen.add(f.slug)).map((f, i) => ({ rank: i + 1, ...f })) };
    fs.writeFileSync(TOP_FILE, JSON.stringify(top));
    return top;
  })().finally(() => { topLoading = null; });
  return topLoading;
}

/* ---------- HTTP ---------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); };
const body = req => new Promise((ok, ko) => { const c = []; req.on('data', d => c.push(d)); req.on('end', () => ok(Buffer.concat(c))); req.on('error', ko); });
let lastPing = Date.now();
const imgCache = new Map();

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, URL_APP);
  try {
    if (u.pathname.startsWith('/api/')) {
      lastPing = Date.now();
      // n'accepte les requêtes que depuis l'appli elle-même
      const origin = req.headers.origin;
      if (req.method === 'POST' && origin && origin !== URL_APP.slice(0, -1)) return json(res, 403, { error: 'origine refusée' });
      switch (`${req.method} ${u.pathname}`) {
        case 'GET /api/state': {
          const slugs = new Set([...Object.values(lib.films), ...lib.watchlist].map(f => f.slug).concat(reco.candidates.map(c => c.slug)).filter(Boolean));
          const m = {}; for (const s of slugs) if (meta[s]) m[s] = meta[s];
          return json(res, 200, { lib, meta: m, status, reco, recoStatus });
        }
        case 'GET /api/status': return json(res, 200, { ...status, reco: recoStatus });
        case 'POST /api/reco': buildReco(); return json(res, 200, recoStatus);
        case 'GET /api/top500': return json(res, 200, await getTop500(u.searchParams.has('refresh')));
        case 'GET /api/film': {
          const slug = u.searchParams.get('slug') || '';
          if (!/^[a-z0-9-]+$/.test(slug)) return json(res, 400, { error: 'film invalide' });
          if (!meta[slug] || meta[slug].description === undefined) { await fetchMeta(slug); saveMeta(); }
          return json(res, 200, meta[slug]);
        }
        case 'GET /api/img': {
          // relais des affiches Letterboxd : permet de les dessiner dans une image exportable (même origine)
          let src; try { src = new URL(u.searchParams.get('u') || ''); } catch { return json(res, 400, { error: 'image invalide' }); }
          if (src.protocol !== 'https:' || !/(^|\.)ltrbxd\.com$/.test(src.hostname)) return json(res, 400, { error: 'image refusée' });
          let hit = imgCache.get(src.href);
          if (!hit) {
            const r = await get(src.href);
            if (!r.ok) return json(res, 502, { error: 'image indisponible' });
            hit = { type: r.headers.get('content-type') || 'image/jpeg', buf: Buffer.from(await r.arrayBuffer()) };
            imgCache.set(src.href, hit);
            if (imgCache.size > 200) imgCache.delete(imgCache.keys().next().value);
          }
          res.writeHead(200, { 'Content-Type': hit.type, 'Cache-Control': 'max-age=86400' });
          return res.end(hit.buf);
        }
        case 'GET /api/ping': return json(res, 200, { ok: true });
        case 'GET /api/version': return json(res, 200, { version: VERSION, app: 'letterboxd-stats' });
        case 'POST /api/shutdown': {
          json(res, 200, { ok: true });
          saveLib(); saveMeta();
          return setTimeout(() => process.exit(0), 200);
        }
        case 'POST /api/import': {
          const result = importExport(await body(req));
          runEnrich();
          return json(res, 200, result);
        }
        case 'POST /api/rss': {
          const { username } = JSON.parse((await body(req)).toString() || '{}');
          const result = await syncRSS(username);
          runEnrich();
          return json(res, 200, result);
        }
        case 'POST /api/enrich': {
          if (u.searchParams.get('retry')) for (const f of [...Object.values(lib.films), ...lib.watchlist]) delete f.failed;
          runEnrich(); return json(res, 200, status);
        }
        case 'POST /api/reset': {
          if (status.running) return json(res, 409, { error: 'Enrichissement en cours, réessaie dans un instant.' });
          if (recoStatus.running) return json(res, 409, { error: 'Calcul des recommandations en cours, réessaie dans un instant.' });
          lib = emptyLib(); saveLib();
          reco = { builtAt: null, candidates: [] }; fs.rmSync(RECO_FILE, { force: true });
          return json(res, 200, { ok: true });
        }
      }
      return json(res, 404, { error: 'inconnu' });
    }
    let p = path.normalize(path.join(PUB, decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname)));
    if (!p.startsWith(PUB) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end('404'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    fs.createReadStream(p).pipe(res);
  } catch (e) {
    json(res, 400, { error: e.message });
  }
});

/* ---------- Fenêtre d'application ---------- */
function openWindow() {
  const candidates = [
    process.env['ProgramFiles(x86)'] + '\\Microsoft\\Edge\\Application\\msedge.exe',
    process.env.ProgramFiles + '\\Microsoft\\Edge\\Application\\msedge.exe',
    process.env.ProgramFiles + '\\Google\\Chrome\\Application\\chrome.exe',
    process.env.LOCALAPPDATA + '\\Google\\Chrome\\Application\\chrome.exe',
  ];
  const exe = candidates.find(c => c && fs.existsSync(c));
  if (exe) {
    spawn(exe, [`--app=${URL_APP}`, '--window-size=1480,940', `--user-data-dir=${path.join(DATA, 'window-profile')}`, '--no-first-run'], { detached: true, stdio: 'ignore' }).unref();
  } else {
    spawn('cmd', ['/c', 'start', '', URL_APP], { detached: true, stdio: 'ignore' }).unref();
  }
}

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
  if (APP_MODE) openWindow();
  setTimeout(() => process.exit(0), 500);
});
server.on('listening', () => {
  console.log(`Letterboxd Stats → ${URL_APP}`);
  if (APP_MODE) {
    openWindow();
    // s'arrête tout seul quand la fenêtre est fermée (plus de ping) et qu'aucun travail n'est en cours
    setInterval(() => { if (!status.running && !recoStatus.running && Date.now() - lastPing > 60000) { saveLib(); saveMeta(); process.exit(0); } }, 10000);
  }
});
server.listen(PORT, '127.0.0.1');
