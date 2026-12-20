// Module commun au serveur PC (Node) et à l'appli Android : aucune dépendance à Node ici.

/* ---------- ZIP (lecture minimale : stockage + deflate) ---------- */
// bytes : Uint8Array ; inflateRaw : (Uint8Array) => Promise<Uint8Array> (fourni par l'environnement)
export async function unzip(bytes, inflateRaw) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u32 = i => dv.getUint32(i, true), u16 = i => dv.getUint16(i, true);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (u32(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("Ce fichier n'est pas un ZIP valide.");
  const count = u16(eocd + 10), utf8 = new TextDecoder();
  let p = u32(eocd + 16);
  const files = {};
  for (let n = 0; n < count; n++) {
    if (u32(p) !== 0x02014b50) break;
    const method = u16(p + 10), csize = u32(p + 20);
    const nlen = u16(p + 28), elen = u16(p + 30), clen = u16(p + 32), local = u32(p + 42);
    const name = utf8.decode(bytes.subarray(p + 46, p + 46 + nlen));
    p += 46 + nlen + elen + clen;
    if (name.endsWith('/')) continue;
    const ln = u16(local + 26), le = u16(local + 28);
    const raw = bytes.subarray(local + 30 + ln + le, local + 30 + ln + le + csize);
    files[name] = method === 0 ? raw : method === 8 ? await inflateRaw(raw) : null;
  }
  return files;
}

/* ---------- CSV ---------- */
export function parseCSV(text) {
  text = text.replace(/^﻿/, '');
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; }
      else f += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; }
    else if (c !== '\r') f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  const head = rows.shift() || [];
  return rows.filter(r => r.length > 1).map(r => Object.fromEntries(head.map((h, i) => [h.trim(), r[i] ?? ''])));
}

/* ---------- HTML helpers ---------- */
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };
export const decode = s => String(s ?? '')
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&(\w+);/g, (m, e) => ENT[e] ?? m).trim();

function linksOf(html, pattern) {
  const out = []; const seen = new Set();
  const re = new RegExp(`<a href="${pattern}"[^>]*>([\\s\\S]*?)<\\/a>`, 'g');
  let m;
  while ((m = re.exec(html))) {
    const t = decode(m[1].replace(/<[^>]+>/g, ''));
    if (t && !seen.has(t) && !/^show all/i.test(t)) { seen.add(t); out.push(t); }
  }
  return out;
}

function section(html, label) {
  const m = html.match(new RegExp(`<h3><span>${label}</span></h3>\\s*<div class="text-sluglist[^"]*">([\\s\\S]*?)</div>`));
  return m ? m[1] : '';
}

/* ---------- Fiche film Letterboxd ---------- */
export function parseFilmPage(html, url) {
  let ld = {};
  const m = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  if (m) {
    try { ld = JSON.parse(m[1].replace(/\/\*\s*<!\[CDATA\[\s*\*\//, '').replace(/\/\*\s*\]\]>\s*\*\//, '')); } catch { }
  }
  const slug = (url.match(/\/film\/([^/]+)\//) || [])[1];
  const names = a => (Array.isArray(a) ? a : a ? [a] : []).map(x => decode(x.name)).filter(Boolean);
  let runtime = null;
  const rt = html.match(/(\d+)&nbsp;mins/); if (rt) runtime = +rt[1];
  else if (ld.duration) { const d = ld.duration.match(/PT(?:(\d+)H)?(?:(\d+)M)?/); if (d) runtime = (+d[1] || 0) * 60 + (+d[2] || 0); }
  const avg = html.match(/name="twitter:data2" content="([\d.]+) out of 5"/);
  const tmdb = html.match(/data-tmdb-id="(\d+)"/);
  const yearM = html.match(/<meta property="og:title" content="[^"]*\((\d{4})\)"/) || (ld.releasedEvent?.[0]?.startDate && [0, ld.releasedEvent[0].startDate]);
  const langSec = section(html, 'Primary Language') || section(html, 'Language');
  const similar = [...new Set([...html.matchAll(/data-(?:item|film)-slug="([^"]+)"/g)].map(x => x[1]))].filter(s => s !== slug).slice(0, 12);
  const directorLinks = (Array.isArray(ld.director) ? ld.director : ld.director ? [ld.director] : [])
    .map(d => ({ name: decode(d.name), slug: (String(d.sameAs || '').match(/\/director\/([^/]+)\//) || [])[1] }))
    .filter(d => d.slug);
  const actorLinks = (Array.isArray(ld.actor) ? ld.actor : ld.actor ? [ld.actor] : []).slice(0, 15)
    .map(d => ({ name: decode(d.name), slug: (String(d.sameAs || '').match(/\/actor\/([^/]+)\//) || [])[1] }))
    .filter(d => d.slug);
  // distribution complète, petits rôles et voix compris : [nom, adresse Letterboxd]. Sert à compter les films
  // de chaque acteur comme Letterboxd (« tu as vu 7 films avec… ») ; le modèle de goût garde les 15 premiers.
  const cast = (Array.isArray(ld.actor) ? ld.actor : ld.actor ? [ld.actor] : [])
    .map(d => [decode(d.name), (String(d.sameAs || '').match(/\/actor\/([^/]+)\//) || [])[1] || null])
    .filter(c => c[0]);
  return {
    v: 3,
    slug,
    similar,
    directorLinks,
    actorLinks,
    title: decode(ld.name) || slug,
    description: decode((html.match(/<meta property="og:description" content="([^"]*)"/) || [])[1] || ld.description || ''),
    year: yearM ? +yearM[1] : null,
    poster: ld.image || null,
    still: decode((html.match(/data-backdrop="(https:[^"]+)"/) || [])[1]) || null, // image tirée du film (quiz)
    directors: names(ld.director),
    actors: names(ld.actor).slice(0, 15),
    cast,
    genres: linksOf(html, '\\/films\\/genre\\/[^"/]+\\/'),
    themes: [...linksOf(html, '\\/films\\/theme\\/[^"]+'), ...linksOf(html, '\\/films\\/mini-theme\\/[^"]+')].slice(0, 12),
    countries: linksOf(html, '\\/films\\/country\\/[^"/]+\\/'),
    language: linksOf(langSec, '\\/films\\/language\\/[^"/]+\\/')[0] || null,
    studios: names(ld.productionCompany).slice(0, 5),
    runtime,
    avgRating: avg ? +avg[1] : (ld.aggregateRating?.ratingValue ?? null),
    ratingCount: ld.aggregateRating?.ratingCount ?? null,
    tmdbId: tmdb ? +tmdb[1] : null,
    fetchedAt: Date.now(),
  };
}

/* ---------- Liste Letterboxd (dans l'ordre) ---------- */
export function parseList(html) {
  const out = [];
  for (const m of html.matchAll(/data-item-slug="([^"]+)"[^>]*?data-item-name="([^"]*)"|data-item-name="([^"]*)"[^>]*?data-item-slug="([^"]+)"/g)) {
    const slug = m[1] || m[4], full = decode(m[2] || m[3]);
    const y = full.match(/^(.*) \((\d{4})\)$/);
    out.push({ slug, name: y ? y[1] : full, year: y ? +y[2] : null });
  }
  return out;
}

/* ---------- Flux RSS d'un membre ---------- */
export function parseRSS(xml) {
  const items = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const it = m[1];
    const tag = t => { const r = it.match(new RegExp(`<${t}(?:\\s[^>]*)?>([\\s\\S]*?)</${t}>`)); return r ? decode(r[1]) : null; };
    const guid = tag('guid') || '';
    if (!/letterboxd-(watch|review)-/.test(guid)) continue; // ignore listes, etc.
    const link = tag('link') || '';
    const slug = (link.match(/\/film\/([^/]+)\//) || [])[1];
    const watched = tag('letterboxd:watchedDate');
    if (!slug || !watched) continue;
    const rating = tag('letterboxd:memberRating');
    const desc = (it.match(/<description><!\[CDATA\[([\s\S]*?)\]\]><\/description>/) || [])[1] || '';
    const review = decode(desc.replace(/<p><img[^>]*\/><\/p>/, '').replace(/<p>Watched on [^<]*<\/p>/, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '));
    items.push({
      guid, slug,
      name: tag('letterboxd:filmTitle'),
      year: +tag('letterboxd:filmYear') || null,
      watchedDate: watched,
      date: watched,
      rating: rating ? +rating : null,
      rewatch: tag('letterboxd:rewatch') === 'Yes',
      liked: tag('letterboxd:memberLike') === 'Yes',
      review: /review/.test(guid) ? (review || null) : null,
    });
  }
  return items;
}
