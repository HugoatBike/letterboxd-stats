// Prépare le dossier www/ embarqué dans l'appli Android : l'interface (public/), le cœur commun (lib/)
// et les scripts Capacitor (réseau natif, partage, fichiers, navigateur), ajoutés seulement ici.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const WWW = path.join(ROOT, 'www');
fs.rmSync(WWW, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'public'), WWW, { recursive: true });
fs.cpSync(path.join(ROOT, 'lib'), path.join(WWW, 'lib'), { recursive: true });

// scripts Capacitor (versions « navigateur » des paquets npm), dans l'ordre de dépendance
const NM = path.join(ROOT, 'node_modules', '@capacitor');
const SCRIPTS = [
  ['core/dist/capacitor.js', 'capacitor.js'],
  ['synapse/dist/synapse.js', 'synapse.js'],
  ['app/dist/plugin.js', 'app.js'],
  ['browser/dist/plugin.js', 'browser.js'],
  ['filesystem/dist/plugin.js', 'filesystem.js'],
  ['share/dist/plugin.js', 'share.js'],
];
const VENDOR = path.join(WWW, 'vendor', 'capacitor');
fs.mkdirSync(VENDOR, { recursive: true });
const tags = [];
for (const [src, dst] of SCRIPTS) {
  const from = path.join(NM, src);
  if (!fs.existsSync(from)) throw new Error(`Manquant : ${from} (lance npm install)`);
  fs.copyFileSync(from, path.join(VENDOR, dst));
  tags.push(`<script src="vendor/capacitor/${dst}"></script>`);
  if (dst === 'synapse.js') { // nom attendu par filesystem.js ; dans un fichier, car la politique de sécurité interdit les scripts écrits dans la page
    fs.writeFileSync(path.join(VENDOR, 'synapse-alias.js'), 'window.synapse = window.outsystemsSynapse;\n');
    tags.push('<script src="vendor/capacitor/synapse-alias.js"></script>');
  }
}
const index = path.join(WWW, 'index.html');
const html = fs.readFileSync(index, 'utf8');
// les scripts Capacitor passent juste après la feuille de style, avant tout autre script de la page
const anchor = '<link rel="stylesheet" href="style.css">';
if (!html.includes(anchor)) throw new Error('Point d’insertion introuvable dans index.html');
fs.writeFileSync(index, html.replace(anchor, anchor + '\n' + tags.join('\n')));

console.log(`www/ prêt (${fs.readdirSync(WWW, { recursive: true }).length} fichiers, ${SCRIPTS.length} scripts Capacitor)`);
