// Fabrique « dist/Letterboxd Stats.exe » : un seul fichier qui contient Node, le serveur et l'interface.
// Utilise les « applications exécutables uniques » de Node (SEA). À lancer sous Windows : npm run build:exe
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import postject from 'postject';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const TMP = path.join(ROOT, 'dist', 'tmp');
const EXE = path.join(ROOT, 'dist', 'Letterboxd Stats.exe');
const VERSION = process.env.LBX_VERSION || JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
if (process.platform !== 'win32') throw new Error('À construire sous Windows.');
fs.rmSync(TMP, { recursive: true, force: true });
fs.mkdirSync(TMP, { recursive: true });
const run = (cmd, args) => execFileSync(cmd, args, { stdio: 'inherit' });

// 1. serveur + cœur en un seul script CommonJS (format exigé par Node pour un exe)
await build({
  entryPoints: [path.join(ROOT, 'server.mjs')], outfile: path.join(TMP, 'server.cjs'),
  bundle: true, platform: 'node', format: 'cjs', target: 'node22', logLevel: 'error',
  supported: { 'top-level-await': false },
  define: { __LBX_VERSION__: JSON.stringify(VERSION) }, // affiché et comparé pour les mises à jour
});

// 2. interface (public/) et module commun (lib/) embarqués comme ressources
const assets = {};
for (const dir of ['public', 'lib'])
  for (const f of fs.readdirSync(path.join(ROOT, dir), { recursive: true })) {
    const abs = path.join(ROOT, dir, f);
    if (fs.statSync(abs).isFile()) assets[`${dir}/${f.replaceAll('\\', '/')}`] = abs;
  }
const config = path.join(TMP, 'sea-config.json');
fs.writeFileSync(config, JSON.stringify({ main: path.join(TMP, 'server.cjs'), output: path.join(TMP, 'sea.blob'), disableExperimentalSEAWarning: true, assets }));
run(process.execPath, ['--experimental-sea-config', config]);

// 3. copie de node.exe : icône et nom de l'appli, puis injection du programme
// (rcedit travaille sur une copie temporaire : l'antivirus peut verrouiller un fichier tout juste créé)
const work = path.join(TMP, 'app.exe');
fs.copyFileSync(process.execPath, work);
const rc = [work, '--set-icon', path.join(ROOT, 'public', 'icon.ico'),
  '--set-version-string', 'ProductName', 'Letterboxd Stats', '--set-version-string', 'FileDescription', 'Letterboxd Stats',
  '--set-version-string', 'OriginalFilename', 'Letterboxd Stats.exe', '--set-version-string', 'InternalName', 'Letterboxd Stats',
  '--set-file-version', VERSION, '--set-product-version', VERSION];
for (let i = 1; ; i++) {
  try { run(path.join(ROOT, 'node_modules', 'rcedit', 'bin', 'rcedit-x64.exe'), rc); break; }
  catch (e) { if (i === 5) throw e; console.log(`rcedit : nouvel essai (${i})`); await new Promise(r => setTimeout(r, 2000 * i)); }
}
await postject.inject(work, 'NODE_SEA_BLOB', fs.readFileSync(path.join(TMP, 'sea.blob')), { sentinelFuse: 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2' });

// 4. appli « fenêtrée » : pas de console noire au lancement (sous-système PE : 3 = console → 2 = fenêtres)
const buf = fs.readFileSync(work);
const pe = buf.readUInt32LE(0x3c);
if (buf.toString('latin1', pe, pe + 4) !== 'PE\0\0') throw new Error('En-tête PE introuvable');
buf.writeUInt16LE(2, pe + 24 + 68);
fs.rmSync(EXE, { force: true });
fs.writeFileSync(EXE, buf);

fs.rmSync(TMP, { recursive: true, force: true });
console.log(`${path.relative(ROOT, EXE)} prêt (${(fs.statSync(EXE).size / 1048576).toFixed(0)} Mo, version ${VERSION})`);
