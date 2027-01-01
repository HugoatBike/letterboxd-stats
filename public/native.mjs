// Appli Android (Capacitor) et web app : il n'y a pas de serveur Node.
// Ce module fait tourner le même cœur (lib/core.mjs) directement dans l'appli et répond
// aux appels api() de app.js. Sur PC, il ne fait rien.
// Web app (window.LBX_WEB) : le réseau passe par le relais web/functions/relay.js, rien de natif.
//   - réseau : CapacitorHttp (requêtes natives Android, sans les restrictions CORS du navigateur)
//   - stockage : IndexedDB de l'appli
//   - image « Mon année » : partage Android (Filesystem + Share)
// Mode test sur PC : ?native=1 dans l'URL (navigateur lancé avec --disable-web-security).

const TEST = new URLSearchParams(location.search).has('native');
const WEB = !!window.LBX_WEB;
if (window.LBX_NATIVE || TEST || WEB) {
  try { await setup(); }
  catch (e) { window.LBX_BOOT_ERROR = e; console.error(e); }
  finally { window.lbxReadyResolve?.(); }
}

async function setup() {
  const { createCore, UA } = await import('./lib/core.mjs');
  // plugins Capacitor (scripts ajoutés par tools/build-www.mjs), sinon registre natif
  const CP = window.Capacitor?.Plugins || {};
  const P = {
    CapacitorHttp: window.capacitorExports?.CapacitorHttp || CP.CapacitorHttp,
    Share: window.capacitorShare?.Share || CP.Share,
    Filesystem: window.capacitorFilesystemPluginCapacitor?.Filesystem || CP.Filesystem,
    Browser: window.capacitorBrowser?.Browser || CP.Browser,
    App: window.capacitorApp?.App || CP.App,
  };
  if (TEST) delete P.CapacitorHttp; // test sur PC : pas de réseau natif
  document.documentElement.classList.add('native');

  /* ---------- réseau ---------- */
  const header = (h, k) => { for (const [n, v] of Object.entries(h || {})) if (n.toLowerCase() === k) return v; return null; };
  const b64ToBytes = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  async function http(url, { binary = false, headers = UA } = {}) {
    if (WEB) {
      // Wikidata accepte les autres sites ; Letterboxd non : relais
      const direct = url.startsWith('https://query.wikidata.org/') || url.startsWith('https://www.wikidata.org/w/api.php?');
      const r = await fetch(direct ? url : 'relay?u=' + encodeURIComponent(url), direct ? { headers: { Accept: headers.Accept || '*/*' } } : {});
      const status = direct ? r.status : +r.headers.get('x-status');
      if (!status) throw new Error(L('relais indisponible', 'relay unavailable')); // le relais lui-même a refusé ou ne répond pas
      return { status, ok: status >= 200 && status < 300, url: r.headers.get('x-final-url') || r.url, location: null, type: r.headers.get('content-type'), body: binary ? new Uint8Array(await r.arrayBuffer()) : await r.text() };
    }
    if (P.CapacitorHttp) {
      const r = await P.CapacitorHttp.request({ url, method: 'GET', headers, responseType: binary ? 'blob' : 'text', connectTimeout: 15000, readTimeout: url.startsWith('https://query.wikidata.org/') ? 60000 : 30000 }); // Wikidata peut prendre jusqu'à une minute
      const body = binary ? b64ToBytes(r.data) : typeof r.data === 'string' ? r.data : JSON.stringify(r.data);
      // les redirections (liens courts boxd.it) sont suivies : r.url donne l'adresse finale
      return { status: r.status, ok: r.status >= 200 && r.status < 300, url: r.url || url, location: null, type: header(r.headers, 'content-type'), body };
    }
    const r = await fetch(url); // mode test sur PC
    return { status: r.status, ok: r.ok, url: r.url, location: null, type: r.headers.get('content-type'), body: binary ? new Uint8Array(await r.arrayBuffer()) : await r.text() };
  }

  /* ---------- stockage ---------- */
  const db = await new Promise((ok, ko) => {
    const r = indexedDB.open('letterboxd-stats', 2);
    r.onupgradeneeded = () => { // v2 : affiches gardées pour le hors ligne
      if (!r.result.objectStoreNames.contains('kv')) r.result.createObjectStore('kv');
      if (!r.result.objectStoreNames.contains('img')) r.result.createObjectStore('img');
    };
    r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
  });
  const tx = (mode, fn, name = 'kv') => new Promise((ok, ko) => {
    const t = db.transaction(name, mode), req = fn(t.objectStore(name));
    t.oncomplete = () => ok(req.result); t.onerror = () => ko(t.error);
  });
  const store = {
    load: async (k, d) => (await tx('readonly', s => s.get(k))) ?? d,
    save: (k, v) => tx('readwrite', s => s.put(v, k)),
    remove: k => tx('readwrite', s => s.delete(k)),
  };
  navigator.storage?.persist?.(); // demande à Android de ne pas vider ces données
  // affiches gardées : { type, bytes } par adresse
  const blobs = {
    get: async k => (await tx('readonly', s => s.get(k), 'img')) || null,
    put: (k, v) => tx('readwrite', s => s.put({ type: v.type, bytes: v.bytes }, k), 'img'),
    del: k => tx('readwrite', s => s.delete(k), 'img'),
    keys: () => tx('readonly', s => s.getAllKeys(), 'img'),
    stats: async () => { const all = await tx('readonly', s => s.getAll(), 'img'); return { n: all.length, bytes: all.reduce((t, v) => t + (v?.bytes?.length || 0), 0) }; },
  };

  const inflateRaw = async bytes => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  const core = await createCore({ http, store, inflateRaw, blobs });

  /* ---------- nouvelle version ? ---------- */
  // l'appli compare son numéro à celui publié sur GitHub
  const REPO = 'https://github.com/HugoatBike/letterboxd-stats/releases/';
  async function checkUpdate() {
    if (WEB) return {}; // la web app est toujours à jour : chaque ouverture charge la dernière version
    const current = TEST ? new URLSearchParams(location.search).get('v') : (await P.App?.getInfo?.().catch(() => null))?.version;
    if (!/^\d+\.\d+\.\d+$/.test(current || '')) return { phone: true, available: false };
    let latest = null;
    try { const r = await http(REPO + 'download/android/version.json'); if (r.ok) latest = String(JSON.parse(r.body).version || ''); } catch { }
    if (!/^\d+\.\d+\.\d+$/.test(latest || '')) return { phone: true, current, available: false };
    const n = v => v.split('.').reduce((s, x) => s * 1e5 + +x, 0);
    return { phone: true, current, latest, available: n(latest) > n(current), page: REPO + 'tag/android' };
  }

  // l'appli télécharge la nouvelle version, puis Android demande de confirmer l'installation
  const plugin = name => { const r = window.capacitorExports?.registerPlugin || window.Capacitor?.registerPlugin; return !TEST && r ? r(name) : null; };
  const updater = plugin('AppUpdater');
  if (updater) window.LBX_INSTALL_UPDATE = async onProgress => {
    const l = await updater.addListener('progress', p => onProgress(p.percent));
    try { await updater.install(); } finally { l.remove(); }
  };

  /* ---------- sauvegardes automatiques ---------- */
  // rangées dans Documents : elles survivent à la désinstallation de l'appli. Si Android refuse
  // (anciennes versions), elles restent dans l'espace privé de l'appli.
  const BK_DIR = 'Letterboxd Stats', BK_KEEP = 10, BK_NAME = /^sauvegarde-[\d-]+\.lbxs$/;
  const toB64 = blob => new Promise((ok, ko) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(',')[1]); fr.onerror = () => ko(fr.error); fr.readAsDataURL(blob); });
  if (P.Filesystem && !TEST) window.LBX_BACKUPS = {
    async list() {
      const files = [];
      for (const directory of ['DOCUMENTS', 'DATA']) {
        const r = await P.Filesystem.readdir({ path: BK_DIR, directory }).catch(() => ({ files: [] }));
        for (const f of r.files) if (BK_NAME.test(f.name)) files.push({ name: f.name, size: f.size, directory });
      }
      files.sort((a, b) => a.name < b.name ? 1 : -1);
      return { where: files[0]?.directory === 'DATA' ? L('la mémoire privée de l’appli', 'the app’s private storage') : `Documents/${BK_DIR}`, files };
    },
    async save(name, blob) {
      const data = await toB64(blob), put = directory => P.Filesystem.writeFile({ path: `${BK_DIR}/${name}`, data, directory, recursive: true });
      try { await put('DOCUMENTS'); } catch { await put('DATA'); }
      for (const f of (await this.list()).files.slice(BK_KEEP)) await P.Filesystem.deleteFile({ path: `${BK_DIR}/${f.name}`, directory: f.directory }).catch(() => {});
    },
    async read(name) {
      const f = (await this.list()).files.find(x => x.name === name);
      if (!f) throw new Error(L('Sauvegarde introuvable.', 'Backup not found.'));
      const r = await P.Filesystem.readFile({ path: `${BK_DIR}/${name}`, directory: f.directory });
      return new Blob([b64ToBytes(r.data)]);
    },
    async clear() { for (const f of (await this.list()).files) await P.Filesystem.deleteFile({ path: `${BK_DIR}/${f.name}`, directory: f.directory }); },
  };

  /* ---------- api() de app.js ---------- */
  window.LOCAL_API = async (path, opts = {}) => {
    const u = new URL('/api/' + path, location.origin);
    if (u.pathname === '/api/update') return checkUpdate();
    let body;
    if (opts.body instanceof ArrayBuffer) body = new Uint8Array(opts.body);
    else if (typeof opts.body === 'string') body = JSON.parse(opts.body || '{}');
    const res = await core.handle(opts.method || 'GET', u.pathname, u.searchParams, body);
    return structuredClone(res); // l'interface reçoit une copie, comme avec le serveur PC
  };

  // affiches pour l'image « Mon année » : téléchargées en natif, servies en blob: (même origine → exportable)
  const imgCache = new Map();
  window.LBX_IMG = async url => {
    if (!imgCache.has(url)) imgCache.set(url, core.poster(url).then(p => URL.createObjectURL(new Blob([p.bytes], { type: p.type }))));
    return imgCache.get(url);
  };
  // hors ligne : seulement l'affiche gardée sur l'appareil
  window.LBX_IMG_CACHED = async url => URL.createObjectURL(await core.poster(url, { cached: true }).then(p => new Blob([p.bytes], { type: p.type })));

  // enregistrer / partager un fichier : image « Mon année », fichier de transfert vers le PC
  window.LBX_SHARE_FILE = WEB ? async (blob, name, title) => {
    // menu de partage (iPhone : « Enregistrer dans Fichiers », Photos…), sinon téléchargement
    const file = new File([blob], name, { type: blob.type || 'application/octet-stream' });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  } : async (blob, name, title) => {
    if (!P.Filesystem || !P.Share) throw new Error('partage indisponible');
    const b64 = await new Promise(ok => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); });
    const { uri } = await P.Filesystem.writeFile({ path: name, data: b64, directory: 'CACHE' });
    await P.Share.share({ title, files: [uri] });
  };
  window.LBX_SAVE_IMAGE = (blob, name) => window.LBX_SHARE_FILE(blob, name, L('Mon année en films', 'My year in film'));

  // widget de l'écran d'accueil : l'appli lui envoie un résumé à chaque actualisation
  const widget = plugin('WidgetBridge');
  window.LBX_REMINDER = plugin('StreakReminder'); // rappel du soir : get(), set({ on, hour, minute })
  window.LBX_WIDGET_UPDATE = d => {
    if (widget) widget.update({ data: JSON.stringify(d) }).catch(() => {});
  };

  // liens externes (Letterboxd…) : ouverts dans le navigateur du téléphone
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="http"]');
    if (!a || TEST || WEB) return; // web : les liens s'ouvrent normalement, dans un nouvel onglet
    e.preventDefault();
    if (P.Browser) P.Browser.open({ url: a.href }); else location.href = a.href;
  }, true);

  // enregistre tout quand l'appli passe en arrière-plan
  P.App?.addListener?.('pause', () => core.flush());
  if (WEB) document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') core.flush(); });
}
