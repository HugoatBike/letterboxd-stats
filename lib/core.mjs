// Cœur de Letterboxd Stats, commun au serveur PC (Node) et à l'appli Android.
// L'environnement fournit trois choses :
//   http(url, { redirect, binary })  → { status, ok, url, location, type, body }  (body : texte, ou Uint8Array si binary)
//   store.load(nom, défaut) / store.save(nom, objet) / store.remove(nom)   (peuvent être asynchrones)
//   inflateRaw(Uint8Array) → Promise<Uint8Array>                          (décompression des ZIP)
// et, en option, blobs : get(clé) / put(clé, { type, bytes }) / del(clé) / keys() / stats() → { n, bytes }
//   (affiches gardées pour le hors ligne)
import { unzip, parseCSV, parseFilmPage, parseRSS, parseList, decode } from './parsers.mjs';

// l'appli se présente pour ce qu'elle est (pas de faux navigateur), avec l'adresse du projet
export const UA_NAME = 'LetterboxdStats (+https://github.com/HugoatBike/letterboxd-stats)';
export const UA = { 'User-Agent': UA_NAME, 'Accept-Language': 'en-US,en;q=0.9' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const emptyLib = () => ({ username: null, profile: null, importedAt: null, rssSyncedAt: null, films: {}, diary: [], watchlist: [] });
const keyOf = (name, year) => `${String(name).trim().toLowerCase()}|${year || ''}`;

export class HttpError extends Error { constructor(code, msg) { super(msg); this.code = code; } }
// pas de réseau du tout (appareil hors ligne) : rien à reprocher au film demandé
export class NetError extends Error { constructor(msg) { super(msg); this.net = true; } }

export async function createCore({ http, store, inflateRaw, blobs = null }) {
  let lib = await store.load('library', emptyLib());
  let meta = await store.load('films', {});
  let reco = await store.load('reco', { builtAt: null, candidates: [] });
  const saveLib = () => store.save('library', lib);
  const saveMeta = () => store.save('films', meta);
  let friends = await store.load('friends', {});
  const saveFriends = () => store.save('friends', friends);
  let prefs = await store.load('prefs', {});
  // messages dans la langue de l'interface (réglée par la page dans les préférences)
  const L = (fr, en) => prefs.lang === 'en' ? en : fr;

  const ensureFilm = (name, year) => {
    const k = keyOf(name, year);
    return lib.films[k] ||= { key: k, name, year: +year || null, uri: null, slug: null, watched: false, addedDate: null, rating: null, liked: false };
  };

  // requête avec quelques nouvelles tentatives si Letterboxd limite le débit
  // (une requête qui échoue deux fois sans réponse : pas de réseau, inutile d'insister)
  async function get(url, opts = {}) {
    let fails = 0;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const r = await http(url, opts);
        if (r.status === 429 || r.status >= 500) { await sleep(2000 * (attempt + 1)); continue; }
        return r;
      } catch { if (++fails >= 2) break; await sleep(1500); }
    }
    if (fails >= 2) throw new NetError(L('Pas de connexion à Internet.', 'No Internet connection.'));
    throw new Error(L('Pas de connexion à Letterboxd.', 'No connection to Letterboxd.'));
  }

  /* ---------- Import de l'export officiel ---------- */
  async function exportTables(bytes) {
    const files = await unzip(bytes, inflateRaw);
    const utf8 = new TextDecoder();
    return suffix => {
      const name = Object.keys(files).find(n => !/(^|\/)(deleted|orphaned)\//.test(n) && (n === suffix || n.endsWith('/' + suffix)));
      return name && files[name] ? parseCSV(utf8.decode(files[name])) : null;
    };
  }

  async function importExport(bytes) {
    const pick = await exportTables(bytes);
    const watched = pick('watched.csv'), diary = pick('diary.csv');
    if (!watched && !diary) throw new Error(L("Aucun fichier diary.csv / watched.csv dans ce ZIP. Utilise l'export de Letterboxd (Settings → Data → Export).", 'No diary.csv / watched.csv file in this ZIP. Use the Letterboxd export (Settings → Data → Export).'));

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
    await saveLib();
    return { films: Object.keys(lib.films).length, diary: lib.diary.length, watchlist: lib.watchlist.length };
  }

  /* ---------- Synchronisation RSS (pseudo) ---------- */
  const cleanUser = u => {
    u = String(u || '').trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?letterboxd\.com\//, '').replace(/\/.*$/, '').toLowerCase();
    if (!/^[a-z0-9_]+$/.test(u)) throw new Error(L('Pseudo Letterboxd invalide.', 'Invalid Letterboxd username.'));
    return u;
  };
  async function fetchRSS(username) {
    const r = await http(`https://letterboxd.com/${username}/rss/`);
    if (r.status === 404) throw new Error(L(`Le profil « ${username} » est introuvable.`, `The profile “${username}” cannot be found.`));
    if (!r.ok) throw new Error(L(`Letterboxd a répondu ${r.status}.`, `Letterboxd answered ${r.status}.`));
    return parseRSS(r.body);
  }

  async function syncRSS(username) {
    username = cleanUser(username);
    const items = await fetchRSS(username);
    if (lib.username && lib.username.toLowerCase() !== username && lib.importedAt) {
      throw new Error(L(`Les données importées appartiennent à « ${lib.username} ». Réinitialise avant de changer de compte.`, `The imported data belongs to “${lib.username}”. Reset before switching accounts.`));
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
    await saveLib();
    return { added, total: items.length };
  }

  /* ---------- Amis : comparaison ---------- */
  // Un ami se lit par son flux RSS (ses derniers films) ou par son export ZIP (tout son historique).
  // Ses films sont gardés à part, dans « friends » ; chaque nouvelle lecture complète les précédentes.
  const isMe = u => lib.username && u === lib.username.toLowerCase();
  const friendFilm = (films, name, year) => {
    const k = keyOf(name, year);
    return films[k] ||= { key: k, name, year: +year || null, uri: null, slug: null, rating: null, liked: false };
  };

  async function friendFromRSS(username) {
    username = cleanUser(username);
    if (isMe(username)) throw new Error(L("C'est ton propre pseudo : entre celui d'un ami.", "That's your own username: enter a friend's."));
    const items = await fetchRSS(username);
    const fr = friends[username] ||= { id: username, username, name: null, source: 'rss', films: {}, watchlist: [], diary: 0 };
    let added = 0;
    for (const it of items) {
      if (!fr.films[keyOf(it.name, it.year)]) added++;
      const f = friendFilm(fr.films, it.name, it.year);
      f.slug ||= it.slug;
      if (it.rating) f.rating = it.rating;
      if (it.liked) f.liked = true;
    }
    fr.rssAt = fr.updatedAt = new Date().toISOString();
    await saveFriends();
    return { id: username, added, total: items.length };
  }

  async function friendFromExport(bytes) {
    const pick = await exportTables(bytes);
    const profile = pick('profile.csv')?.[0];
    const username = String(profile?.Username || '').toLowerCase();
    if (!username) throw new Error(L("Ce fichier n'est pas un export Letterboxd (profile.csv manquant).", 'This file is not a Letterboxd export (profile.csv missing).'));
    if (isMe(username)) throw new Error(L("C'est ton propre export : choisis celui de ton ami.", "That's your own export: choose your friend's."));
    const old = friends[username]?.films || {};
    const films = {};
    for (const r of pick('watched.csv') || []) friendFilm(films, r.Name, r.Year).uri = r['Letterboxd URI'] || null;
    for (const r of pick('ratings.csv') || []) { const f = friendFilm(films, r.Name, r.Year); f.rating = +r.Rating || null; f.uri ||= r['Letterboxd URI']; }
    for (const r of pick('likes/films.csv') || []) { const f = friendFilm(films, r.Name, r.Year); f.liked = true; f.uri ||= r['Letterboxd URI']; }
    const diary = pick('diary.csv') || [];
    for (const r of diary) { const f = friendFilm(films, r.Name, r.Year); f.uri ||= r['Letterboxd URI']; if (!f.rating && +r.Rating) f.rating = +r.Rating; }
    // garde les fiches déjà trouvées, et les films vus depuis via le RSS
    for (const [k, f] of Object.entries(old)) { if (films[k]) films[k].slug ||= f.slug; else films[k] = f; }
    friends[username] = {
      id: username, username, name: [profile['Given Name'], profile['Family Name']].filter(Boolean).join(' ') || null,
      source: 'zip', films, watchlist: (pick('watchlist.csv') || []).map(r => keyOf(r.Name, r.Year)), diary: diary.length,
      zipAt: new Date().toISOString(), rssAt: friends[username]?.rssAt || null, updatedAt: new Date().toISOString(),
    };
    await saveFriends();
    return { id: username, films: Object.keys(films).length };
  }

  // fiches (affiche, résumé) des films à montrer : ses coups de cœur que tu n'as pas vus
  async function friendEnrich(id) {
    const fr = friends[id];
    if (!fr) throw new HttpError(404, L('ami inconnu', 'unknown friend'));
    const mine = new Set(Object.values(lib.films).filter(f => f.watched).map(f => f.key));
    const todo = Object.values(fr.films)
      .filter(f => !mine.has(f.key) && (f.rating >= 4 || f.liked) && !(f.slug && meta[f.slug]) && !f.failed && (f.slug || f.uri))
      .sort((a, b) => (b.rating || 4.2) - (a.rating || 4.2)).slice(0, 30);
    let n = 0;
    await Promise.all(Array.from({ length: 2 }, async () => {
      while (todo.length) {
        const f = todo.shift();
        try { await enrichOne(f); n++; } catch (e) { if (e.net) { todo.length = 0; break; } f.failed = true; }
        await sleep(250);
      }
    }));
    await saveMeta(); await saveFriends();
    return { fetched: n };
  }

  function friendsState() {
    const slugs = new Set();
    for (const fr of Object.values(friends)) for (const f of Object.values(fr.films)) if (f.slug) slugs.add(f.slug);
    const m = {}; for (const s of slugs) if (meta[s]) m[s] = meta[s];
    return { friends, meta: m };
  }

  /* ---------- Transfert entre appareils ---------- */
  // Fusionne la bibliothèque d'un autre appareil : la plus récemment importée sert de base,
  // puis on ajoute ce que l'autre a en plus (entrées RSS, films, slugs déjà trouvés).
  function mergeLib(a, b) {
    const empty = x => !x?.username && !Object.keys(x?.films || {}).length;
    if (empty(b)) return a;
    if (empty(a)) return b;
    if (a.username && b.username && a.username.toLowerCase() !== b.username.toLowerCase()) {
      throw new Error(L(`Ce fichier contient le compte « ${b.username} », pas « ${a.username} ». Efface d'abord tes données (⚙) pour le charger.`, `This file holds the account “${b.username}”, not “${a.username}”. Erase your data first (⚙) to load it.`));
    }
    const [base, other] = String(b.importedAt || '') > String(a.importedAt || '') ? [b, a] : [a, b];
    const out = JSON.parse(JSON.stringify(base));
    for (const [k, f] of Object.entries(other.films)) {
      if (!out.films[k]) out.films[k] = f;
      else if (!out.films[k].slug && f.slug) out.films[k].slug = f.slug;
    }
    const seen = new Set(out.diary.map(e => e.key + '@' + e.watchedDate));
    for (const e of other.diary) if (!seen.has(e.key + '@' + e.watchedDate)) { out.diary.push(e); seen.add(e.key + '@' + e.watchedDate); }
    out.diary.sort((x, y) => x.watchedDate.localeCompare(y.watchedDate));
    out.username ||= other.username; out.profile ||= other.profile;
    out.rssSyncedAt = [a.rssSyncedAt, b.rssSyncedAt].filter(Boolean).sort().pop() || null;
    return out;
  }

  async function restore(data) {
    if (!data || typeof data !== 'object' || !data.lib || typeof data.lib.films !== 'object' || !Array.isArray(data.lib.diary)) throw new HttpError(400, L('Fichier de transfert invalide.', 'Invalid transfer file.'));
    if (status.running || recoStatus.running) throw new HttpError(409, L('Une récupération est en cours, réessaie dans un instant.', 'Loading in progress, try again in a moment.'));
    const before = Object.keys(lib.films).length;
    lib = mergeLib(lib, { ...emptyLib(), ...data.lib, watchlist: data.lib.watchlist || [] });
    for (const [s, m] of Object.entries(data.meta || {})) if (!meta[s] || (m.v || 0) > (meta[s].v || 0)) meta[s] = m;
    for (const [id, fr] of Object.entries(data.friends || {})) {
      if (!friends[id] || String(fr.updatedAt || '') > String(friends[id].updatedAt || '')) friends[id] = fr;
    }
    await saveLib(); await saveMeta(); await saveFriends();
    return { films: Object.keys(lib.films).length, added: Object.keys(lib.films).length - before, diary: lib.diary.length, friends: Object.keys(friends).length };
  }

  /* ---------- Enrichissement (fiches film) ---------- */
  const status = { running: false, done: 0, total: 0, failed: 0, current: null };

  async function resolveSlug(f) {
    if (f.slug) return f.slug;
    if (!f.uri) return null;
    // lien court boxd.it : la redirection mène à la fiche du film
    const r = await get(f.uri, { redirect: 'manual' });
    const m = (r.location || r.url || '').match(/\/film\/([^/]+)\//);
    return m ? m[1] : null;
  }

  async function fetchMeta(slug) {
    const url = `https://letterboxd.com/film/${slug}/`;
    const r = await get(url);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    meta[slug] = parseFilmPage(r.body, url);
    return meta[slug];
  }

  async function enrichOne(f) {
    const slug = await resolveSlug(f);
    if (!slug) throw new Error('slug');
    f.slug = slug;
    // fiche à relire : absente, ou d'avant la distribution complète (v3) pour un film vu
    if (!meta[slug] || (f.watched && (meta[slug].v || 0) < 3)) await fetchMeta(slug);
  }

  let rerun = false;
  async function runEnrich() {
    if (status.running) { rerun = true; return; }
    Object.assign(status, { running: true, done: 0, total: 0, failed: 0, current: null, offline: false });
    try {
      do {
        rerun = false;
        const queue = [...Object.values(lib.films).filter(f => f.watched), ...lib.watchlist].filter(f => !(f.slug && meta[f.slug] && (!f.watched || (meta[f.slug].v || 0) >= 3)) && !f.failed);
        status.total = status.done + queue.length;
        let n = 0;
        const worker = async () => {
          while (queue.length) {
            const f = queue.shift();
            status.current = f.name;
            try { await enrichOne(f); } catch (e) {
              if (e.net) { queue.length = 0; status.offline = true; break; } // hors ligne : on reprendra plus tard
              status.failed++; f.failed = true;
            }
            status.done++;
            if (++n % 15 === 0) { await saveMeta(); await saveLib(); }
            await sleep(250);
          }
        };
        await Promise.all(Array.from({ length: 2 }, worker));
        await saveMeta(); await saveLib();
      } while (rerun);
    } finally { status.running = false; status.current = null; }
  }

  /* ---------- Sorties à venir (calendrier) ---------- */
  // Wikidata : films qui ont une adresse Letterboxd (P6127) et une date de sortie connue au jour près (P577,
  // précision 11), du début du mois en cours à un an plus tard. Une date par pays quand Wikidata la précise
  // (qualificatif P291) : l'appli affiche la date française si elle existe. Seulement des films nouveaux :
  // un film déjà sorti quelque part avant le début du mois (festival compris) est écarté. Gardé un jour.
  let upLoading = null;
  async function getUpcoming(force) {
    const cached = await store.load('upcoming', null);
    if (cached?.v === 2 && !force && Date.now() - cached.fetchedAt < 864e5) return cached;
    upLoading ||= (async () => {
      const now = new Date(), start = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1));
      const at = m => new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + m, 1)).toISOString().slice(0, 10);
      // partir de la date principale (wdt, indexée) rend la requête rapide : une dizaine de secondes
      const part = (a, b) => wikidata(`SELECT ?s ?date ?fr ?links ?en ?mul ?frl WHERE {
        ?f wdt:P577 ?td. FILTER(?td >= "${a}T00:00:00Z"^^xsd:dateTime && ?td < "${b}T00:00:00Z"^^xsd:dateTime)
        ?f wdt:P6127 ?s; wikibase:sitelinks ?links; p:P577 ?st.
        ?st psv:P577 ?tv. ?tv wikibase:timePrecision 11; wikibase:timeValue ?date.
        FILTER(?date >= "${a}T00:00:00Z"^^xsd:dateTime && ?date < "${b}T00:00:00Z"^^xsd:dateTime)
        OPTIONAL { ?st pq:P291 ?place. BIND(?place = wd:Q142 AS ?fr) }
        OPTIONAL { ?f rdfs:label ?en. FILTER(LANG(?en) = "en") }
        OPTIONAL { ?f rdfs:label ?mul. FILTER(LANG(?mul) = "mul") }
        OPTIONAL { ?f rdfs:label ?frl. FILTER(LANG(?frl) = "fr") }
      }`);
      let rows;
      let old;
      try {
        rows = (await part(at(0), at(13))).filter(r => /^[a-z0-9-]+$/.test(r.s.value));
        // deuxième requête, rapide : ceux qui ont déjà une date de sortie plus ancienne, n'importe où
        const slugs = [...new Set(rows.map(r => r.s.value))];
        old = new Set(slugs.length ? (await wikidata(`SELECT DISTINCT ?s WHERE { VALUES ?s { ${slugs.map(s => '"' + s + '"').join(' ')} } ?f wdt:P6127 ?s; p:P577/ps:P577 ?d. FILTER(?d < "${at(0)}T00:00:00Z"^^xsd:dateTime) }`)).map(r => r.s.value) : []);
      } catch (e) { if (cached) return cached; throw e; }
      const films = new Map();
      for (const r of rows) {
        const slug = r.s.value; if (old.has(slug)) continue;
        const title = r.en?.value || r.mul?.value || r.frl?.value || slug.replace(/-/g, ' ');
        const f = films.get(slug) || films.set(slug, { slug, title, links: +r.links.value || 0, dates: [] }).get(slug);
        const d = r.date.value.slice(0, 10), fr = r.fr?.value === 'true';
        const same = f.dates.find(x => x.d === d);
        if (same) same.fr ||= fr; else f.dates.push({ d, fr });
      }
      for (const f of films.values()) f.dates.sort((x, y) => x.d.localeCompare(y.d));
      const up = { v: 2, fetchedAt: Date.now(), from: at(0), films: [...films.values()].sort((a, b) => b.links - a.links) };
      await store.save('upcoming', up);
      return up;
    })().finally(() => { upLoading = null; });
    return upLoading;
  }

  /* ---------- Tes sagas ---------- */
  // Wikidata : les séries de films (P179, « fait partie de la série », limitée aux séries de films Q24856) dont tu as
  // vu au moins un film, avec tous leurs films qui ont une adresse Letterboxd. Sans les courts métrages (Q24862)
  // ni les versions longues ; les très grandes collections (plus de 40 films) sont laissées de côté.
  let sagaLoading = null;
  const SAGA_MAX = 40;
  async function getSagas(force) {
    const seen = [...new Set(Object.values(lib.films).filter(f => f.watched && f.slug).map(f => f.slug))].filter(s => /^[a-z0-9-]+$/.test(s)).sort();
    const sig = seen.length + ':' + seen.reduce((h, s) => { for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }, 7);
    const cached = await store.load('sagas', null);
    // à jour : mêmes films vus, et moins d'une semaine (une nouvelle sortie peut s'ajouter à une saga)
    if (cached?.v === 1 && !force && cached.sig === sig && Date.now() - cached.fetchedAt < 7 * 864e5) return cached;
    if (!seen.length) return { v: 1, fetchedAt: Date.now(), sig, series: [] };
    sagaLoading ||= (async () => {
      const chunks = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
      const series = new Map();
      try {
        const ids = new Set();
        for (const part of chunks(seen, 250)) {
          const rows = await wikidata(`SELECT DISTINCT ?series WHERE { VALUES ?s { ${part.map(s => '"' + s + '"').join(' ')} }
            ?f wdt:P6127 ?s; wdt:P179 ?series. ?series wdt:P31/wdt:P279* wd:Q24856. }`);
          for (const r of rows) ids.add(r.series.value.split('/').pop());
        }
        for (const part of chunks([...ids], 50)) {
          const rows = await wikidata(`SELECT ?series ?sen ?smul ?sfr ?s ?ord ?date ?en ?mul ?fr WHERE {
            VALUES ?series { ${part.map(x => 'wd:' + x).join(' ')} }
            ?f p:P179 ?st. ?st ps:P179 ?series. ?f wdt:P6127 ?s.
            FILTER NOT EXISTS { ?f wdt:P31 wd:Q24862 }
            OPTIONAL { ?st pq:P1545 ?ord } OPTIONAL { ?f wdt:P577 ?date }
            OPTIONAL { ?f rdfs:label ?en. FILTER(LANG(?en) = "en") } OPTIONAL { ?f rdfs:label ?mul. FILTER(LANG(?mul) = "mul") } OPTIONAL { ?f rdfs:label ?fr. FILTER(LANG(?fr) = "fr") }
            OPTIONAL { ?series rdfs:label ?sen. FILTER(LANG(?sen) = "en") } OPTIONAL { ?series rdfs:label ?smul. FILTER(LANG(?smul) = "mul") } OPTIONAL { ?series rdfs:label ?sfr. FILTER(LANG(?sfr) = "fr") }
          }`);
          for (const r of rows) {
            const slug = r.s.value;
            if (!/^[a-z0-9-]+$/.test(slug) || /-extended(-(version|edition|cut))?$/.test(slug)) continue;
            const id = r.series.value.split('/').pop();
            const s = series.get(id) || series.set(id, { id, name: { en: r.sen?.value || r.smul?.value || r.sfr?.value || id, fr: r.sfr?.value || r.sen?.value || r.smul?.value || id }, films: new Map() }).get(id);
            const f = s.films.get(slug) || s.films.set(slug, { slug, title: r.en?.value || r.mul?.value || r.fr?.value || slug, date: null, ord: null }).get(slug);
            const d = r.date?.value?.slice(0, 10);
            if (d && /^\d{4}-/.test(d) && (!f.date || d < f.date)) f.date = d; // la première sortie
            const o = parseFloat(r.ord?.value); if (!isNaN(o) && f.ord == null) f.ord = o;
          }
        }
      } catch (e) { if (cached) return cached; throw e; }
      // dans l'ordre de sortie (le numéro dans la série départage)
      const out = [...series.values()].map(s => ({ ...s, films: [...s.films.values()].sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999') || (a.ord ?? 1e9) - (b.ord ?? 1e9)) }))
        .filter(s => s.films.length >= 2 && s.films.length <= SAGA_MAX);
      const res = { v: 1, fetchedAt: Date.now(), sig, series: out };
      await store.save('sagas', res);
      return res;
    })().finally(() => { sagaLoading = null; });
    return sagaLoading;
  }

  /* ---------- Fiche d'un réalisateur ou d'un acteur ---------- */
  // filmographie lue sur Letterboxd, avec les fiches des films (affiche, note du public…) pour la prédiction
  const persons = new Map();
  let personPagesClosed = 0; // Letterboxd protège parfois ces pages : inutile d'insister pendant quelques heures
  const ROLES = { director: { prop: 'P57', names: 'directors', links: 'directorLinks' }, actor: { prop: 'P161', names: 'actors', links: 'actorLinks' } };
  const plain = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
  const nameKey = t => plain(t).split('-').sort().join('-'); // « Nakadai Tatsuya » = « Tatsuya Nakadai »

  const WIKI_HEADERS = { 'User-Agent': UA_NAME, Accept: 'application/sparql-results+json' };
  async function wikidata(query) {
    const r = await get('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(query), { headers: WIKI_HEADERS });
    if (!r.ok) throw new HttpError(502, L('La recherche de filmographies ne répond pas (HTTP ', 'The filmography search does not respond (HTTP ') + r.status + L('). Réessaie dans un instant.', '). Try again in a moment.'));
    return JSON.parse(r.body).results.bindings;
  }

  // films déjà connus de l'appli où cette personne est créditée
  function knownFilms(type, slug, name) {
    const R = ROLES[type], key = nameKey(name || slug);
    const out = [];
    for (const m of Object.values(meta)) {
      const hit = (m[R.links] || []).find(l => l.slug === slug)?.name || (m[R.names] || []).find(n => nameKey(n) === key)
        || (type === 'actor' && (m.cast || []).find(c => c[1] === slug || nameKey(c[0]) === key)?.[0]); // petits rôles compris
      if (hit) out.push({ m, name: hit });
    }
    return out.sort((x, y) => (y.m.ratingCount || 0) - (x.m.ratingCount || 0));
  }

  // une personne tapée à la main, absente des films connus : accents oubliés et petites fautes acceptés
  async function wikiSearch(name, type) {
    const roles = Object.entries(ROLES).filter(([t]) => !type || t === type).map(([t, r]) => `(wdt:${r.prop} "${t}")`).join(' ');
    const rows = await wikidata(`SELECT ?p ?n ?t (COUNT(DISTINCT ?s) AS ?c) WHERE { SERVICE wikibase:mwapi { bd:serviceParam wikibase:endpoint "www.wikidata.org"; wikibase:api "EntitySearch"; mwapi:search "${name.replace(/[^\p{L}\p{N} .'-]/gu, ' ')}"; mwapi:language "fr". ?p wikibase:apiOutputItem mwapi:item. } VALUES (?w ?t) { ${roles} } ?f ?w ?p; wdt:P6127 ?s. OPTIONAL { ?p rdfs:label ?n FILTER(LANG(?n) = "fr") } } GROUP BY ?p ?n ?t ORDER BY DESC(?c) LIMIT 1`);
    return rows[0] ? { id: rows[0].p.value, name: rows[0].n?.value || name, type: rows[0].t.value } : null;
  }

  // Recherche d'un film par son titre, pour la barre de recherche : la page de recherche de Letterboxd refuse les applis,
  // mais Wikidata connaît l'adresse Letterboxd (P6127) de presque tous les films, et leurs titres dans toutes les langues.
  // Deux appels rapides à l'API de Wikidata (le service SPARQL est bien plus lent pour ça) : chercher, puis lire les fiches trouvées.
  async function searchFilms(q) {
    q = String(q || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (q.length < 2) return [];
    const lang = prefs.lang === 'en' ? 'en' : 'fr';
    const call = async p => {
      const r = await http('https://www.wikidata.org/w/api.php?' + new URLSearchParams({ ...p, format: 'json', origin: '*' }), { headers: { 'User-Agent': UA_NAME, Accept: 'application/json' } });
      if (!r.ok) throw new HttpError(502, L('La recherche de films ne répond pas (HTTP ', 'The film search does not respond (HTTP ') + r.status + ').');
      return JSON.parse(r.body);
    };
    const ids = ((await call({ action: 'wbsearchentities', search: q, language: lang, uselang: lang, type: 'item', limit: 50 })).search || [])
      .map(x => x.id).filter(id => /^Q\d+$/.test(id));
    if (!ids.length) return [];
    const ents = (await call({ action: 'wbgetentities', ids: ids.join('|'), props: 'claims|labels', languages: `${lang}|en|mul` })).entities || {};
    const out = [], seen = new Set();
    for (const id of ids) {
      const c = ents[id]?.claims || {}, slug = c.P6127?.[0]?.mainsnak?.datavalue?.value;
      if (typeof slug !== 'string' || !/^[a-z0-9-]+$/.test(slug) || seen.has(slug)) continue;
      seen.add(slug);
      const years = (c.P577 || []).map(x => +String(x.mainsnak?.datavalue?.value?.time || '').slice(1, 5)).filter(Boolean);
      const lb = ents[id].labels || {};
      out.push({ slug, title: (lb[lang] || lb.en || lb.mul)?.value || slug.replace(/-/g, ' '), year: years.length ? Math.min(...years) : null });
      if (out.length >= 8) break;
    }
    return out;
  }

  // filmographie d'après Wikidata, qui connaît l'adresse Letterboxd des films (propriété P6127)
  async function wikiFilms(type, slug, name) {
    const { prop } = ROLES[type], known = knownFilms(type, slug, name);
    name = known[0]?.name || name || slug.replace(/-/g, ' ');
    const key = nameKey(name);
    let who = [];
    if (known.length) { // la bonne personne est celle créditée sur un film déjà connu : pas de confusion entre homonymes
      const rows = await wikidata(`SELECT DISTINCT ?p ?n WHERE { VALUES ?s { ${known.slice(0, 5).map(k => `"${k.m.slug}"`).join(' ')} } ?f wdt:P6127 ?s; wdt:${prop} ?p. ?p rdfs:label|skos:altLabel ?n. FILTER(LANG(?n) IN ("en","fr","mul")) }`);
      who = rows.filter(r => nameKey(r.n.value) === key).map(r => r.p.value);
      const all = [...new Set(rows.map(r => r.p.value))];
      if (!who.length && type === 'director' && all.length === 1) who = all; // nom écrit autrement, mais seul cinéaste de ces films
    } else {
      const hit = await wikiSearch(name, type);
      if (hit) { who = [hit.id]; name = hit.name; }
    }
    who = [...new Set(who)].filter(u => /^http:\/\/www\.wikidata\.org\/entity\/Q\d+$/.test(u));
    const films = new Map(known.map(k => [k.m.slug, { slug: k.m.slug, name: k.m.title, year: k.m.year }]));
    if (who.length) {
      const rows = await wikidata(`SELECT ?s (SAMPLE(?t) AS ?title) (MIN(YEAR(?d)) AS ?year) (MAX(?k) AS ?links) WHERE { VALUES ?p { ${who.map(u => `<${u}>`).join(' ')} } ?f wdt:${prop} ?p; wdt:P6127 ?s; wikibase:sitelinks ?k. OPTIONAL { ?f rdfs:label ?t. FILTER(LANG(?t) IN ("en","mul")) } OPTIONAL { ?f wdt:P577 ?d } } GROUP BY ?s ORDER BY DESC(?links)`);
      for (const r of rows) {
        const s = r.s.value;
        if (/^[a-z0-9-]+$/.test(s) && !films.has(s)) films.set(s, { slug: s, name: r.title?.value || s.replace(/-/g, ' '), year: r.year ? +r.year.value : null });
      }
    }
    if (!films.size) throw new HttpError(404, L(`Aucun film trouvé pour ${name}. Vérifie l'orthographe, ou choisis un nom dans la liste.`, `No films found for ${name}. Check the spelling, or pick a name from the list.`));
    return { name, films: [...films.values()] };
  }

  // la page Letterboxd si elle est accessible, sinon Wikidata
  async function filmography(type, slug, name) {
    if (Date.now() - personPagesClosed > 6 * 3600e3) {
      const r = await get(`https://letterboxd.com/${type}/${slug}/`);
      const films = r.ok ? parseList(r.body) : [];
      if (films.length) return { name: decode((r.body.match(/<meta property="og:title" content="Films (?:directed by|starring) ([^"]*)"/) || [])[1] || '') || null, films };
      if (r.status === 403) personPagesClosed = Date.now();
    }
    return wikiFilms(type, slug, name);
  }

  // type « auto » : nom tapé à la main, on cherche s'il est surtout cinéaste ou interprète
  async function person(type, slug, asked) {
    if (type === 'auto' && asked) {
      const [d, a] = ['director', 'actor'].map(t => knownFilms(t, slug, asked).length);
      if (d || a) type = d >= a ? 'director' : 'actor';
      else {
        const hit = await wikiSearch(asked, null);
        if (!hit) throw new HttpError(404, L(`Aucun film trouvé pour ${asked}. Vérifie l'orthographe, ou choisis un nom dans la liste.`, `No films found for ${asked}. Check the spelling, or pick a name from the list.`));
        type = hit.type; asked = hit.name; slug = plain(hit.name);
      }
    }
    if (!/^(director|actor)$/.test(type) || !/^[a-z0-9-]+$/.test(slug)) throw new HttpError(400, L('personne invalide', 'invalid person'));
    const id = `${type}/${slug}`, cached = persons.get(id);
    if (cached && Date.now() - cached.at < 6 * 3600e3) return cached.data;
    const found = await filmography(type, slug, asked), name = found.name;
    let films = found.films.slice(0, 300);
    const missing = films.filter(f => !meta[f.slug]).slice(0, 150); // dans l'ordre reçu (les plus connus d'abord)
    const gone = new Set();
    let n = 0;
    await Promise.all(Array.from({ length: 2 }, async () => {
      while (missing.length) {
        const f = missing.shift();
        try { await fetchMeta(f.slug); } catch (e) { if (/404/.test(e.message)) gone.add(f.slug); }
        if (++n % 20 === 0) await saveMeta();
        await sleep(250);
      }
    }));
    if (n) await saveMeta();
    const seen = new Set(); // une ancienne adresse et la nouvelle mènent au même film
    films = films.filter(f => { const t = meta[f.slug]?.tmdbId, k = t ? 't' + t : f.slug; return !gone.has(f.slug) && !seen.has(k) && seen.add(k); });
    const data = { type, slug, name, films, meta: Object.fromEntries(films.filter(f => meta[f.slug]).map(f => [f.slug, meta[f.slug]])) };
    persons.set(id, { at: Date.now(), data });
    return data;
  }

  /* ---------- Recommandations : collecte des candidats ---------- */
  const recoStatus = { running: false, phase: '', done: 0, total: 0, error: null };

  async function pool(items, phase, fn, conc = 2) {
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
    await saveMeta();
  }

  async function buildReco() {
    if (recoStatus.running) return;
    Object.assign(recoStatus, { running: true, error: null, phase: L('Analyse de tes notes', 'Analysing your ratings'), done: 0, total: 0 });
    try {
      // notes : note actuelle du film, sinon dernière note du journal
      const lastRating = {};
      for (const e of lib.diary) if (e.rating) lastRating[e.key] = e.rating;
      const watched = Object.values(lib.films).filter(f => f.watched);
      const rated = watched.map(f => ({ f, r: f.rating ?? lastRating[f.key] ?? null })).filter(x => x.r && x.f.slug);
      if (rated.length < 5) throw new Error(L('Il faut au moins 5 films notés pour te proposer des films.', 'At least 5 rated films are needed to suggest films.'));
      const mean = rated.reduce((s, x) => s + x.r, 0) / rated.length;
      const watchedSlugs = new Set(watched.map(f => f.slug).filter(Boolean));
      const watchedKeys = new Set(watched.map(f => f.key));

      // 1. films « graines » : tes films les mieux notés
      const lastSeen = {};
      for (const e of lib.diary) lastSeen[e.key] = e.watchedDate;
      const seeds = rated.filter(x => x.r >= Math.max(4, mean + 0.5))
        .sort((a, b) => b.r - a.r || String(lastSeen[b.f.key] || '').localeCompare(String(lastSeen[a.f.key] || '')))
        .slice(0, 45);
      await pool(seeds.filter(s => !meta[s.f.slug] || (meta[s.f.slug].v || 0) < 2), L('Lecture de tes films préférés', 'Reading your favourite films'), s => fetchMeta(s.f.slug));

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
      await pool(favDirs, L('Filmographies de tes réalisateurs préférés', 'Filmographies of your favourite directors'), async d => {
        const { films } = await filmography('director', d.slug, d.name).catch(() => ({ films: [] }));
        for (const { slug: s } of films.slice(0, 40)) add(s, { type: 'director', name: d.name, avg: +d.avg.toFixed(2), n: d.rs.length });
      }, 3);

      // 3. ta watchlist
      for (const w of lib.watchlist) if (w.slug) add(w.slug, { type: 'watchlist' });

      // 4. fiches des candidats (les plus recommandés d'abord, plafonné)
      const score = c => c.sources.length * 10 + Math.max(0, ...c.sources.map(s => s.rating || s.avg || 0));
      const ranked = [...cand.values()].sort((a, b) => score(b) - score(a));
      const keep = ranked.filter(c => c.sources.some(s => s.type === 'watchlist')).concat(ranked.filter(c => !c.sources.some(s => s.type === 'watchlist')).slice(0, 320));
      await pool(keep.filter(c => !meta[c.slug]), L('Fiches des films à te proposer', 'Details of the films to suggest'), c => fetchMeta(c.slug));

      reco = {
        builtAt: new Date().toISOString(),
        candidates: keep.filter(c => {
          const m = meta[c.slug];
          return m && !watchedKeys.has(`${String(m.title).trim().toLowerCase()}|${m.year || ''}`);
        }),
      };
      await store.save('reco', reco);
    } catch (e) {
      recoStatus.error = e.message;
    }
    Object.assign(recoStatus, { running: false, phase: '' });
  }

  /* ---------- Top 500 officiel (roue, quiz) ---------- */
  let topLoading = null, popLoading = null;

  // films vus par plus d'un million de membres, bien notés ou non (quiz)
  async function getPopular() {
    const cached = await store.load('popular', null);
    if (cached && Date.now() - cached.fetchedAt < 30 * 864e5) return cached;
    popLoading ||= (async () => {
      const films = new Map();
      try {
        for (let p = 1; p <= 20; p++) {
          const r = await get(`https://letterboxd.com/alexanderh/list/letterboxd-one-million-watched-club/page/${p}/`);
          const before = films.size;
          for (const f of r.ok ? parseList(r.body) : []) if (!films.has(f.slug)) films.set(f.slug, f);
          if (films.size === before) break; // plus rien de nouveau : fin de la liste
        }
      } catch { }
      if (films.size < 100) {
        if (cached) return cached;
        throw new Error(L('Impossible de récupérer les films populaires pour le moment. Choisis un autre groupe de films.', 'Cannot load the popular films right now. Pick another group of films.'));
      }
      const pop = { fetchedAt: Date.now(), films: [...films.values()] };
      await store.save('popular', pop);
      return pop;
    })().finally(() => { popLoading = null; });
    return popLoading;
  }

  async function getTop500(force) {
    const cached = await store.load('top500', null);
    if (cached && !force && Date.now() - cached.fetchedAt < 7 * 864e5) return cached;
    topLoading ||= (async () => {
      const films = [];
      for (let p = 1; p <= 6; p++) {
        const r = await get(`https://letterboxd.com/official/list/letterboxds-top-500-films/page/${p}/`);
        const page = parseList(r.body);
        if (!r.ok || !page.length) break;
        films.push(...page);
      }
      if (films.length < 100) { if (cached) return cached; throw new Error(L('Impossible de récupérer le Top 500 de Letterboxd pour le moment.', 'Cannot load the Letterboxd Top 500 right now.')); }
      const seen = new Set();
      const top = { fetchedAt: Date.now(), films: films.filter(f => !seen.has(f.slug) && seen.add(f.slug)).map((f, i) => ({ rank: i + 1, ...f })) };
      await store.save('top500', top);
      return top;
    })().finally(() => { topLoading = null; });
    return topLoading;
  }

  /* ---------- Routes de l'API (mêmes chemins sur PC et sur Android) ---------- */
  // body : Uint8Array pour l'import, objet pour le reste
  async function handle(method, pathname, params, body) {
    switch (`${method} ${pathname}`) {
      case 'GET /api/state': {
        const slugs = new Set([...Object.values(lib.films), ...lib.watchlist].map(f => f.slug).concat(reco.candidates.map(c => c.slug)).filter(Boolean));
        const m = {}; for (const s of slugs) if (meta[s]) m[s] = meta[s];
        return { lib, meta: m, status, reco, recoStatus };
      }
      case 'GET /api/status': return { ...status, reco: recoStatus };
      case 'GET /api/ping': return { ok: true };
      case 'GET /api/search': return searchFilms(params.get('q'));
      case 'GET /api/person': return person(params.get('type') || '', params.get('slug') || '', (params.get('name') || '').slice(0, 80));
      case 'POST /api/reco': buildReco(); return recoStatus;
      case 'GET /api/top500': return getTop500(params.has('refresh'));
      case 'GET /api/popular': return getPopular();
      case 'GET /api/upcoming': return getUpcoming(params.has('refresh'));
      case 'GET /api/sagas': return getSagas(params.has('refresh'));
      case 'GET /api/casts': return casts();
      case 'GET /api/offline': return { ...offline, ...offStatus, unsupported: !blobs };
      case 'POST /api/offline': return keepPosters(body?.urls);
      case 'GET /api/health': return health();
      case 'GET /api/film': {
        const slug = params.get('slug') || '';
        if (!/^[a-z0-9-]+$/.test(slug)) throw new HttpError(400, L('film invalide', 'invalid film'));
        // les fiches lues avant l'ajout du mode « Image du film » n'ont pas encore d'image
        if (!meta[slug] || meta[slug].description === undefined || (params.has('still') && meta[slug].still === undefined) || (params.has('full') && (meta[slug].v || 0) < 3)) { await fetchMeta(slug); await saveMeta(); }
        return meta[slug];
      }
      case 'POST /api/import': {
        const result = await importExport(body);
        runEnrich();
        return result;
      }
      case 'POST /api/rss': {
        const result = await syncRSS(body?.username);
        runEnrich();
        return result;
      }
      case 'POST /api/enrich': {
        if (params.get('retry')) for (const f of [...Object.values(lib.films), ...lib.watchlist]) delete f.failed;
        runEnrich(); return status;
      }
      case 'GET /api/friends': return friendsState();
      case 'POST /api/friend/rss': return friendFromRSS(body?.username);
      case 'POST /api/friend/import': return friendFromExport(body);
      case 'POST /api/friend/enrich': return friendEnrich(String(body?.id || ''));
      case 'POST /api/friend/remove': { delete friends[String(body?.id || '')]; await saveFriends(); return { ok: true }; }
      case 'GET /api/backup': return { lib, meta, friends };
      case 'POST /api/restore': return restore(body);
      case 'GET /api/prefs': return prefs;
      case 'POST /api/prefs': {
        if (body?.theme !== undefined) prefs.theme = /^(auto|dark|oled|light|sepia)$/.test(body.theme) ? body.theme : 'auto';
        if (body?.lang !== undefined) prefs.lang = body.lang === 'en' ? 'en' : 'fr';
        await store.save('prefs', prefs); return prefs;
      }
      case 'POST /api/reset': {
        if (status.running) throw new HttpError(409, L('Enrichissement en cours, réessaie dans un instant.', 'Film details are loading, try again in a moment.'));
        if (recoStatus.running) throw new HttpError(409, L('Calcul des recommandations en cours, réessaie dans un instant.', 'Recommendations are being calculated, try again in a moment.'));
        lib = emptyLib(); await saveLib();
        friends = {}; await saveFriends();
        reco = { builtAt: null, candidates: [] }; await store.remove('reco');
        // affiches gardées pour le hors ligne
        if (blobs && !offStatus.running) { for (const k of await blobs.keys()) await blobs.del(k); offline = { at: null, n: 0, bytes: 0 }; await store.remove('offline'); }
        return { ok: true };
      }
    }
    throw new HttpError(404, 'inconnu');
  }

  /* ---------- Distributions connues (jeu « Relie les acteurs ») ---------- */
  const casts = () => Object.values(meta).filter(m => m.title && m.actors?.length > 1)
    .map(m => ({ slug: m.slug, title: m.title, year: m.year, poster: m.poster, n: m.ratingCount || 0, actors: [...new Set(m.actors)].slice(0, 15) }));

  /* ---------- État des sources ---------- */
  // Une requête par source : répond-elle, et sa page contient-elle encore ce que l'appli y lit ?
  async function health() {
    const probe = async (url, opts, test) => {
      for (let i = 0; i < 2; i++) {
        let r;
        try { r = await Promise.race([http(url, opts), sleep(20000).then(() => { throw new Error(L('délai dépassé', 'timed out')); })]); }
        catch { if (!i) await sleep(1500); continue; }
        if (!r.ok) { if (r.status >= 500 && !i) { await sleep(1500); continue; } return { state: [401, 403, 429].includes(r.status) ? 'closed' : 'down', code: r.status }; }
        let ok = false; try { ok = !!test(r.body); } catch { }
        return { state: ok ? 'ok' : 'changed', code: r.status };
      }
      return { state: 'offline' };
    };
    let film = null;
    const filmUrl = 'https://letterboxd.com/film/parasite-2019/';
    const list = min => html => parseList(html).length >= min;
    const jobs = {
      film: probe(filmUrl, {}, html => { film = parseFilmPage(html, filmUrl); return film.poster && film.directors.length && film.actors.length && film.genres.length && film.avgRating; }),
      rss: lib.username ? probe(`https://letterboxd.com/${lib.username}/rss/`, {}, xml => /<rss[\s>]/.test(xml)) : null,
      top: probe('https://letterboxd.com/official/list/letterboxds-top-500-films/page/1/', {}, list(50)),
      popular: probe('https://letterboxd.com/alexanderh/list/letterboxd-one-million-watched-club/page/1/', {}, list(50)),
      wikidata: probe('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent('SELECT ?p WHERE { ?f wdt:P6127 "parasite-2019"; wdt:P57 ?p }'), { headers: WIKI_HEADERS }, t => JSON.parse(t).results.bindings.length),
    };
    const out = {};
    for (const [k, j] of Object.entries(jobs)) if (j) out[k] = await j;
    if (film) { // ces deux sources dépendent de la fiche film
      out.still = { state: film.still ? 'ok' : 'changed' };
      if (film.poster) out.img = await probe(film.poster, { binary: true }, b => b.length > 1000);
    }
    return { at: Date.now(), sources: out };
  }

  // affiche Letterboxd (images à partager, et affiches gardées pour le hors ligne)
  // D'abord sur Internet, en pleine taille ; sans réseau, la copie gardée sur l'appareil (cached : seulement elle).
  const posterUrl = src => {
    let u; try { u = new URL(src); } catch { throw new HttpError(400, L('image invalide', 'invalid image')); }
    if (u.protocol !== 'https:' || !/(^|\.)ltrbxd\.com$/.test(u.hostname)) throw new HttpError(400, L('image refusée', 'image refused'));
    return u.href;
  };
  async function poster(src, { cached = false } = {}) {
    const url = posterUrl(src);
    if (!cached) {
      try {
        const r = await http(url, { binary: true });
        if (r.ok) return { type: r.type || 'image/jpeg', bytes: r.body };
      } catch { }
    }
    const kept = await blobs?.get(url).catch(() => null);
    if (kept) return kept;
    throw new HttpError(cached ? 404 : 502, L('image indisponible', 'image unavailable'));
  }

  /* ---------- Hors ligne : affiches gardées sur l'appareil ---------- */
  // La page donne la liste des affiches utiles (tes films, ta watchlist, tes sorties attendues) ; elles sont
  // gardées en petite taille (230 × 345 au lieu de 600 × 900), et celles qui ne servent plus sont effacées.
  const OFF_MAX = 1500;
  let offline = await store.load('offline', { at: null, n: 0, bytes: 0 });
  const offStatus = { running: false, done: 0, total: 0 };
  const small = url => url.replace(/-0-\d+-0-\d+-crop\./, '-0-230-0-345-crop.');
  async function keepPosters(list) {
    if (!blobs) return { ...offline, ...offStatus, unsupported: true };
    if (offStatus.running) return { ...offline, ...offStatus };
    const want = [...new Set((Array.isArray(list) ? list : []).map(s => { try { return posterUrl(s); } catch { return null; } }).filter(Boolean))].slice(0, OFF_MAX);
    (async () => {
      Object.assign(offStatus, { running: true, done: 0, total: 0 });
      try {
        const have = new Set(await blobs.keys()), keep = new Set(want);
        if (keep.size) for (const k of have) if (!keep.has(k)) await blobs.del(k);
        const todo = want.filter(u => !have.has(u));
        offStatus.total = todo.length;
        let net = 0;
        for (const url of todo) {
          try {
            let r = await http(small(url), { binary: true });
            if (!r.ok && small(url) !== url) r = await http(url, { binary: true });
            if (r.ok && r.body?.length > 500) await blobs.put(url, { type: r.type || 'image/jpeg', bytes: r.body });
            net = 0;
          } catch { if (++net >= 3) break; } // plus de réseau : on s'arrête, on reprendra plus tard
          offStatus.done++;
          await sleep(60);
        }
        offline = { at: Date.now(), ...await blobs.stats() };
        await store.save('offline', offline);
      } finally { offStatus.running = false; }
    })();
    return { ...offline, ...offStatus, running: true };
  }

  return {
    handle, poster, status, recoStatus,
    busy: () => status.running || recoStatus.running,
    flush: async () => { await saveLib(); await saveMeta(); await saveFriends(); },
  };
}
