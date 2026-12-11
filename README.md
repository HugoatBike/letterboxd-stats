# Letterboxd Stats

Application locale pour analyser ton journal Letterboxd avec des graphiques.

## Lancer
- Double-clic sur le raccourci **Letterboxd Stats** (Bureau ou menu Démarrer), ou sur `Letterboxd Stats.vbs`.
- Pour recréer le raccourci : clic droit sur `Installer le raccourci.ps1` → *Exécuter avec PowerShell*.
- En mode développement : `npm run dev`, puis ouvre http://localhost:4178

Nécessite Node.js 18 ou plus récent. Aucune autre dépendance.

## Connexion à Letterboxd
Letterboxd n'a pas d'API publique, donc :
1. **Export officiel** (historique complet) : letterboxd.com/settings/data → *Export your data*, puis dépose le ZIP dans l'appli.
2. **Flux RSS** (pseudo) : récupère tes 50 dernières entrées. L'appli se synchronise toute seule à chaque ouverture.

Chaque film est ensuite complété depuis sa fiche Letterboxd (genres, pays, langue, réalisateurs, acteurs, studios, durée, note moyenne, thèmes) et mis en cache dans `data/films.json`.

## Fichiers
- `server.mjs` : serveur local (import, RSS, enrichissement)
- `lib/parsers.mjs` : lecture du ZIP, du CSV, des pages film et du RSS
- `public/` : interface (Chart.js inclus en local)
- `data/` : tes données (restent sur ton PC)
