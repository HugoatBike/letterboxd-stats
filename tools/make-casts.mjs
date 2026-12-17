// Génère public/vendor/casts.json : films connus et leurs acteurs, pour les jeux (Quiz, Plus ou moins ?, Devine l'année, Relie les acteurs).
// Source : Wikidata (données libres, CC0). Usage : node tools/make-casts.mjs [popular.json]
// popular.json (liste « populaires » lue par l'appli, dans son dossier de données) sert à repérer les acteurs les plus connus.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIN_LINKS = 20, MAX_CAST = 25;
// difficulté de « Relie les acteurs » : rangs de célébrité retenus, parmi les acteurs vus dans au moins 3 films du catalogue
const LEVELS = [[0, 150], [500, 2000], [6000, Infinity]]; // très connus, entre les deux, très peu connus
const FILM_LEVELS = [1200, 4000]; // quiz : les 1 200 films les plus connus, les suivants, puis le reste
const sleep = ms => new Promise(r => setTimeout(r, ms));
// chaque réponse est gardée sur le disque : relancé après une coupure, le script reprend où il en était
// (supprimer ce dossier pour repartir de données fraîches)
const CACHE = path.join(os.tmpdir(), 'lbx-casts');
fs.mkdirSync(CACHE, { recursive: true });
async function sparql(q) {
  const kept = path.join(CACHE, createHash('sha1').update(q).digest('hex') + '.json');
  if (fs.existsSync(kept)) return JSON.parse(fs.readFileSync(kept, 'utf8'));
  const rows = await ask(q);
  fs.writeFileSync(kept + '.tmp', JSON.stringify(rows)); fs.renameSync(kept + '.tmp', kept);
  await sleep(300);
  return rows;
}
async function ask(q) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch('https://query.wikidata.org/sparql', { method: 'POST', body: new URLSearchParams({ query: q }), headers: { 'User-Agent': 'film-stats-app/1.0', Accept: 'application/sparql-results+json' } });
      if (r.status === 429) await sleep((+r.headers.get('retry-after') || 10) * 1000);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return JSON.parse(await r.text()).results.bindings;
    } catch (e) { if (i === 9) throw e; console.log('nouvel essai :', e.message); await sleep(5000 * (i + 1)); }
  }
}

const films = new Map(), people = new Map();
const qid = u => u.slice(u.lastIndexOf('/') + 1);
// 1. les films connus (présents dans au moins MIN_LINKS éditions de Wikipédia) qui ont une page Letterboxd
const known = [];
for (let h = 0; h < 10; h++) { // découpés selon le dernier chiffre de l'identifiant : une seule requête serait trop lourde
  const rows = await sparql(`SELECT ?f ?slug ?n WHERE { ?f wdt:P6127 ?slug; wikibase:sitelinks ?n. FILTER(?n >= ${MIN_LINKS} && STRENDS(STR(?f), "${h}")) }`);
  for (const r of rows) if (/^[a-z0-9-]+$/.test(r.slug.value)) known.push({ id: qid(r.f.value), slug: r.slug.value, n: +r.n.value });
}
known.sort((x, y) => y.n - x.n || (x.id < y.id ? -1 : 1)); // ordre stable, pour retrouver les mêmes lots
console.log(known.length, 'films connus');
// 2. leurs acteurs, par lots
for (let i = 0; i < known.length; i += 120) {
  const lot = known.slice(i, i + 120), by = new Map(lot.map(f => [f.id, f])), vals = lot.map(f => 'wd:' + f.id).join(' ');
  const info = await sparql(`SELECT ?f ?l ?d WHERE { VALUES ?f { ${vals} } ?f rdfs:label ?l; wdt:P577 ?d. FILTER(LANG(?l) IN ("en", "mul")) }`); // « mul » : nom valable dans toutes les langues
  for (const r of info) { // plusieurs dates de sortie possibles : la première compte
    const f = by.get(qid(r.f.value)), y = parseInt(r.d.value, 10), o = films.get(f.id);
    if (o) { if (y < o.year) o.year = y; if (r.l['xml:lang'] === 'en') o.title = r.l.value; } else if (y) films.set(f.id, { slug: f.slug, n: f.n, title: r.l.value, year: y, cast: new Set() });
  }
  const cast = await sparql(`SELECT ?f ?p ?pn ?pl WHERE { VALUES ?f { ${vals} } ?f wdt:P161 ?p. ?p wikibase:sitelinks ?pl; rdfs:label ?pn. FILTER(LANG(?pn) IN ("en", "mul")) }`);
  for (const r of cast) { const p = qid(r.p.value), f = films.get(qid(r.f.value)); if (f) { f.cast.add(p); if (r.pn['xml:lang'] === 'en' || !people.has(p)) people.set(p, { name: r.pn.value, links: +r.pl.value }); } }
  if (i % 600 === 0) console.log(i, '/', known.length);
}

// homonymes : on ne garde que la personne la plus connue, sinon le jeu les confondrait
const byName = new Map();
for (const [id, p] of people) { const o = byName.get(p.name); if (!o || people.get(o).links < p.links) byName.set(p.name, id); }
const list = [...films.values()];
for (const f of list) f.cast = [...f.cast].filter(p => byName.get(people.get(p).name) === p).sort((x, y) => people.get(y).links - people.get(x).links).slice(0, MAX_CAST);
// un acteur vu dans un seul film est une impasse
const count = new Map();
for (const f of list) for (const p of f.cast) count.set(p, (count.get(p) || 0) + 1);
for (const f of list) f.cast = f.cast.filter(p => count.get(p) > 1);
const keep = list.filter(f => f.cast.length > 1).sort((x, y) => y.n - x.n);

// célébrité : présence dans les Wikipédias du monde, dans les films populaires et dans le catalogue
let pop = null;
try { const j = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')); pop = new Set((j.films || j.items || j).map(f => f.slug)); } catch { console.log('sans liste des films populaires'); }
const popular = new Map();
for (const f of keep) if (pop?.has(f.slug)) for (const p of f.cast) popular.set(p, (popular.get(p) || 0) + 1);
// présence dans les Wikipédias limitée selon le nombre de films : un président ou un chanteur vu dans trois films n'est pas une vedette de cinéma
const fame = p => Math.log(1 + Math.min(people.get(p).links, 6 * count.get(p))) + 1.1 * Math.log(1 + (popular.get(p) || 0)) + .5 * Math.log(count.get(p));
const all = [...new Set(keep.flatMap(f => f.cast))];
const ranked = all.filter(p => count.get(p) >= 3 && people.get(p).links <= 25 * count.get(p)).sort((x, y) => fame(y) - fame(x) || (x < y ? -1 : 1));
const tiers = LEVELS.map(([from, to]) => ranked.slice(from, to));

// célébrité des films, pour la difficulté du quiz : 0 très connu, 1 entre les deux, 2 peu connu
const starSet = new Set(tiers[0]);
const filmFame = f => f.n + (pop?.has(f.slug) ? 45 : 0) + 5 * Math.min(3, f.cast.filter(p => starSet.has(p)).length) + (f.year >= 1980 ? 5 : 0);
const level = new Map([...keep].sort((x, y) => filmFame(y) - filmFame(x)).map((f, i) => [f, FILM_LEVELS.filter(n => i >= n).length]));

const ids = [...new Set([...tiers.flat(), ...all])], at = new Map(ids.map((p, i) => [p, i])); // les noms commencent par les trois niveaux
const out = { levels: tiers.map(t => t.length), names: ids.map(p => people.get(p).name), films: keep.map(f => [f.slug, f.title, f.year, f.n, f.cast.map(p => at.get(p)), level.get(f)]) };
const file = path.join(ROOT, 'public', 'vendor', 'casts.json');
fs.writeFileSync(file, JSON.stringify(out));
console.log(`${keep.length} films, ${ids.length} acteurs, ${Math.round(fs.statSync(file).size / 1024)} Ko`);
