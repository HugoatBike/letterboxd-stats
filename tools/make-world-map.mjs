// Génère public/vendor/world-map.js : le contour des pays en chemins SVG, pour la carte de l'onglet « Monde & époques ».
// Source : Natural Earth (domaine public), via le paquet world-atlas (licence ISC).
// À relancer seulement pour changer la carte :
//   npm install --no-save world-atlas@2 topojson-client@3 d3-geo@3
//   node tools/make-world-map.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

// LBX_GEO : dossier où les trois paquets sont installés (le projet par défaut)
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(process.env.LBX_GEO || ROOT, 'x.js'));
const topo = require('world-atlas/countries-110m.json');
const { feature } = require('topojson-client');
const { geoNaturalEarth1, geoPath } = require('d3-geo'); // module ES chargé par require : Node 22.12 ou plus

// nom Natural Earth → code ISO : par le nom anglais standard, sauf ces abréviations
const ALIAS = {
  'Bosnia and Herz.': 'BA', 'Central African Rep.': 'CF', Congo: 'CG', 'Dem. Rep. Congo': 'CD', 'Dominican Rep.': 'DO', 'Eq. Guinea': 'GQ',
  'Falkland Is.': 'FK', 'Fr. S. Antarctic Lands': 'TF', Macedonia: 'MK', Myanmar: 'MM', Palestine: 'PS', 'S. Sudan': 'SS', 'Solomon Is.': 'SB',
  'Trinidad and Tobago': 'TT', Turkey: 'TR', 'United States of America': 'US', 'W. Sahara': 'EH', eSwatini: 'SZ', "Côte d'Ivoire": 'CI',
  'Bosnia and Herzegovina': 'BA', Kosovo: 'XK',
};
const en = new Intl.DisplayNames('en', { type: 'region', fallback: 'none' });
const byName = {}, names = {};
// noms tels que Letterboxd les écrit, quand ils diffèrent du nom anglais standard
const LBX = { US: 'USA', GB: 'UK', TR: 'Turkey', CZ: 'Czechia', HK: 'Hong Kong', MO: 'Macao', BA: 'Bosnia and Herzegovina', CD: 'Democratic Republic of Congo', CG: 'Congo', CI: "Côte d'Ivoire", MM: 'Myanmar', PS: 'State of Palestine', TT: 'Trinidad and Tobago', MK: 'North Macedonia', KR: 'South Korea', KP: 'North Korea' };
for (let a = 65; a < 91; a++) for (let b = 65; b < 91; b++) {
  const c = String.fromCharCode(a, b), n = en.of(c);
  // écarte les anciens codes (DD → DE, VD → VN…)
  if (!n || Intl.getCanonicalLocales('und-' + c)[0] !== 'und-' + c) continue;
  byName[n] ||= c; names[c] = LBX[c] || n;
}

const W = 1000, H = 470;
const all = feature(topo, topo.objects.countries);
const countries = all.features.filter(f => f.properties.name !== 'Antarctica');
const proj = geoNaturalEarth1().fitSize([W, H], { type: 'FeatureCollection', features: countries });
const draw = geoPath(proj).digits(1);
const out = [], unnamed = [];
for (const f of countries) {
  const code = ALIAS[f.properties.name] || byName[f.properties.name] || '';
  if (!code) unnamed.push(f.properties.name);
  const d = draw(f); if (d) out.push([code, d]);
}
const file = path.join(ROOT, 'public', 'vendor', 'world-map.js');
fs.writeFileSync(file, `// Généré par tools/make-world-map.mjs — Natural Earth (domaine public), via world-atlas (ISC)\nwindow.WORLD_MAP=${JSON.stringify({ w: W, h: H, names, paths: out })};\n`);
console.log(`${out.length} pays, ${(fs.statSync(file).size / 1024).toFixed(0)} Ko ; sans code : ${unnamed.join(', ') || 'aucun'}`);
