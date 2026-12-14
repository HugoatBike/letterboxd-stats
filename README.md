<p align="center">
  <img src="public/icon.svg" width="72" alt="">
</p>

<h1 align="center">Letterboxd Stats</h1>

<p align="center">
  Une application Windows, Android et iPhone pour analyser ton compte Letterboxd : statistiques, graphiques,<br>
  recommandations calculées d'après tes notes, roue du Top 500, quiz cinéma et récap de l'année.
</p>

<p align="center">
  <img src="docs/captures/overview.png" width="900" alt="Vue d'ensemble : chiffres clés, activité, notes, calendrier et temps forts">
</p>

- **100 % local** : tes données restent sur ton PC, dans le dossier `data/`. Il n'y a ni compte à créer ni serveur distant.
- **Aucune dépendance** : il suffit de Node.js. Chart.js est fourni dans le dépôt, donc pas de `npm install`.
- **S'ouvre comme une vraie application** : sur PC, dans une fenêtre dédiée lancée depuis un raccourci sur le Bureau ; sur Android, comme une appli installée (voir [Appli Android](#appli-android)).

---

## Sommaire

- [Installation](#installation)
- [Appli Android](#appli-android)
- [Appli iPhone](#appli-iphone)
- [Connecter son compte Letterboxd](#connecter-son-compte-letterboxd)
- [Fonctionnalités](#fonctionnalités)
  - [Vue d'ensemble](#vue-densemble)
  - [Pour toi ✦ : recommandations](#pour-toi---recommandations)
  - [Roue du Top 500](#roue-du-top-500)
  - [Quiz](#quiz)
  - [Mon année](#mon-année)
  - [Défi Top 500](#défi-top-500)
  - [Mon classement](#mon-classement)
  - [Entre amis](#entre-amis)
  - [Widget](#widget)
  - [Couleurs](#couleurs)
- [Passer du PC au téléphone](#passer-du-pc-au-téléphone)
  - [Habitudes](#habitudes)
  - [Notes](#notes)
  - [Genres & thèmes](#genres--thèmes)
  - [Cinéastes & acteurs](#cinéastes--acteurs)
  - [Monde & époques](#monde--époques)
  - [Journal](#journal)
- [Comment ça marche](#comment-ça-marche)
- [Confidentialité](#confidentialité)
- [Dépannage](#dépannage)
- [Pour les développeurs](#pour-les-développeurs)
- [Limites connues](#limites-connues)

---

## Installation

**Ce qu'il faut :**
- **Windows 10 ou 11**, avec Microsoft Edge (déjà installé sur Windows) ou Google Chrome. L'application s'affiche dans une fenêtre de l'un de ces deux navigateurs.
- **[Node.js](https://nodejs.org/) 18 ou plus récent.** Prends la version « LTS » et garde les options par défaut pendant l'installation.

**Étapes :**

1. Récupère le projet :
   ```powershell
   git clone https://github.com/HugoatBike/letterboxd-stats.git
   ```
   Sans git, tu peux aussi passer par le bouton **Code → Download ZIP** en haut de cette page, puis décompresser le fichier.
2. Dans le dossier du projet, fais un clic droit sur **`Installer le raccourci.ps1`**, puis **Exécuter avec PowerShell**. Deux raccourcis sont créés sur le Bureau et dans le menu Démarrer : **Letterboxd Stats** (l'application) et **Letterboxd Stats - Widget** (la mini-fenêtre, voir [Widget](#widget)).
3. Double-clique sur le raccourci. L'application s'ouvre dans sa propre fenêtre.

> Si Windows bloque le script PowerShell, double-clique directement sur **`Letterboxd Stats.vbs`** : ça lance l'application de la même façon.

**Fermer l'application :** ferme simplement la fenêtre. Le serveur local s'arrête tout seul environ une minute après, sauf si un téléchargement de fiches films est en cours.

**Mettre à jour :** récupère la nouvelle version (`git pull`), puis relance le raccourci. Si l'ancienne version tourne encore, elle est arrêtée et remplacée automatiquement.

---

## Appli Android

L'application existe aussi en version Android native. Elle a les mêmes onglets, une mise en page adaptée au téléphone, et fonctionne **sans PC** : toute la logique tourne sur le téléphone.

### Installer l'appli

1. **Sur ton téléphone**, ouvre la page [**Releases** du dépôt](https://github.com/HugoatBike/letterboxd-stats/releases/tag/android). Le dépôt est privé : il faut être connecté à GitHub, dans le navigateur ou dans l'appli GitHub.
2. Télécharge le fichier **`Letterboxd-Stats.apk`**.
3. Ouvre-le. Android demande d'**autoriser l'installation d'applis depuis cette source** (le navigateur ou l'appli Fichiers) : accepte, puis touche **Installer**.
4. L'icône **Letterboxd Stats** apparaît avec tes autres applis.

> Android peut afficher un avertissement Play Protect (« appli inconnue »). C'est normal pour une appli qui ne vient pas du Play Store : choisis **Installer quand même**.

**Mettre à jour :** chaque modification envoyée sur GitHub construit automatiquement une nouvelle version, publiée au même endroit. Télécharge-la et installe-la par-dessus l'ancienne : tes données sont conservées.

### Sur le téléphone

- **Connexion :** la même que sur PC. Pour l'historique complet, fais l'export sur [letterboxd.com/settings/data](https://letterboxd.com/settings/data/) depuis le navigateur du téléphone, puis touche **Choisir mon fichier ZIP** dans l'appli (le fichier est dans *Téléchargements*). Tu peux aussi juste entrer ton pseudo.
- **Tes données restent dans l'appli**, sur le téléphone. Elles sont indépendantes de la version PC : connecte ton compte une fois sur chaque appareil.
- **Mon année :** le bouton **Partager / enregistrer l'image** ouvre le menu de partage d'Android, pour enregistrer l'image dans ta galerie ou l'envoyer directement.
- **Widget d'écran d'accueil :** appui long sur l'écran d'accueil → **Widgets** → **Letterboxd Stats**, puis place-le où tu veux (voir [Widget](#widget)).
- **Liens Letterboxd :** ils s'ouvrent dans le navigateur du téléphone, ou dans l'appli Letterboxd si elle est installée.

---

## Connecter son compte Letterboxd

Letterboxd ne propose pas d'API publique, donc il n'y a pas d'identifiant ni de mot de passe à saisir. Au premier lancement, deux méthodes sont proposées, et tu peux combiner les deux.

| Méthode | Ce que ça récupère | Comment faire |
|---|---|---|
| **Export officiel** (recommandé) | Tout ton historique : journal, films vus, notes, critiques, likes, watchlist, profil | Sur [letterboxd.com/settings/data](https://letterboxd.com/settings/data/), clique sur **Export your data**, puis dépose le fichier `.zip` téléchargé dans l'application |
| **Pseudo** (flux RSS) | Les 50 dernières entrées de ton journal | Tape ton pseudo Letterboxd |

Une fois le compte connecté, l'application relit ton flux RSS **à chaque ouverture** pour ajouter tes derniers films. Le bouton **↻ Synchroniser** fait la même chose à la demande. Si tu changes de méthode, ou si tu veux tout reprendre de zéro, le menu **⚙** permet de réimporter un export ou d'effacer les données.

Après l'import, l'application lit la fiche Letterboxd de chaque film : genres, thèmes, pays, langue, réalisateurs, acteurs, studios, durée, note moyenne du public, affiche et résumé. Une barre de progression s'affiche en haut de la fenêtre. Ces fiches sont gardées en mémoire sur ton PC : la deuxième fois, tout est instantané.

---

## Fonctionnalités

Le menu **Période**, en haut à droite, filtre presque tous les onglets : tout ton historique, ou une seule année.

### Vue d'ensemble

*(capture en haut de cette page)*

- **Chiffres clés :** films vus, heures de film, entrées au journal et revisionnages, note moyenne, coups de cœur, critiques, nombre de réalisateurs et de pays.
- **Activité :** nombre de visionnages par mois, et répartition de tes notes de 0,5 à 5 ★.
- **Calendrier :** un an de visionnages, une case par jour. Passe la souris sur une case pour voir le détail.
- **Temps forts :** film le mieux noté, le plus revu, plus longue série de jours d'affilée, journée marathon, mois le plus chargé, première et dernière entrée, film le plus ancien.

### Pour toi ✦ : recommandations

<img src="docs/captures/reco.png" width="900" alt="Recommandations personnalisées et profil de goût">

Clique sur **Trouver des films pour moi**. L'application te propose des films pas encore vus et prédit la note que tu leur mettrais.

- **Ton profil de goût :** ce qui fait monter ou baisser tes notes par rapport à ce qu'on attendrait (genres, thèmes, réalisateurs, acteurs, pays, langues, époques). Un trait n'est pris en compte que s'il apparaît dans au moins 3 films notés.
- **Des cartes de films :** pour chaque film, la note prédite pour toi, la note du public et les **raisons** de la proposition. Par exemple : « De Quentin Tarantino, que tu notes 4,5 ★ en moyenne », « Proche de Harakiri (★★★★★) ».
- **Filtres :** découvertes ou watchlist seulement, genre, époque, durée maximale. Tri par note prédite, par « pépites méconnues », par note du public ou par date de sortie.
- **Masquer un film :** le bouton ✕ retire une proposition qui ne t'intéresse pas.
- **Fiabilité du modèle, affichée honnêtement :** l'application indique son erreur moyenne de prédiction, comparée à ce qu'on obtiendrait avec la seule note du public. Plus tu notes de films, plus les propositions sont personnelles.

### Roue du Top 500

<img src="docs/captures/wheel.png" width="900" alt="Roue du Top 500 avec le film tiré">

Une roue avec les 500 films du classement officiel *Letterboxd's Top 500 Films*. Lance-la : elle tourne, ralentit et s'arrête sur un film.

- **Taille de la roue :** Top 100, Top 250 ou Top 500.
- **Option « Seulement les films que je n'ai pas vus »**, cochée par défaut.
- **Son de cliquet** pendant la rotation, que tu peux couper.
- **Tirage vraiment aléatoire :** chaque film a exactement la même chance de tomber.
- **La fiche du film tiré :** affiche, rang, réalisateur, durée, genres, un **résumé court**, la note du public et la note **« Pour toi ≈ »** prédite d'après tes goûts. Elle indique aussi si tu as déjà vu le film ou s'il est dans ta watchlist.
- **Historique des 8 derniers tirages :** clique sur un film pour revoir sa fiche.

### Quiz

<p>
  <img src="docs/captures/quiz.png" width="445" alt="Question du quiz avec une affiche floutée">
  <img src="docs/captures/quiz-answer.png" width="445" alt="Réponse du quiz">
</p>

Devine le film en 10 questions, avec 4 propositions à chaque fois.

- **Type d'indice :**
  - **affiche floutée**, qui devient de plus en plus nette ;
  - **résumé**, avec les mots du titre cachés ;
  - **mélange** des deux.
- **Films utilisés :** Top 100, Top 500, ou **tes propres films vus**.
- **Points :** chaque question rapporte jusqu'à 100 points, et un peu moins à mesure que les secondes passent (20 secondes par question).
- **Indice :** affiche le réalisateur, mais divise les points de la question par deux.
- **Difficulté :** les mauvaises réponses sont des films de la même époque que la bonne.
- **Séries 🔥** de bonnes réponses, et un **record** gardé pour chaque combinaison indice + films.
- **Clavier :** touches **1** à **4** pour répondre, **Entrée** pour passer à la question suivante.

### Mon année

<p>
  <img src="docs/captures/mon-annee.png" width="420" alt="Image récap de l'année, prête à partager">
</p>

Ton récap de l'année en **une image prête à partager**, au format 4:5 (1080 × 1350). Elle contient :
- tes chiffres de l'année : films vus, heures de film, note moyenne, jours de ciné ;
- ton **film de l'année**, avec ta note et ton ♥ ;
- un mini-graphique de tes films par mois ;
- les 5 films suivants de ton top ;
- le réalisateur que tu as le plus regardé, ton genre n°1, et ton plus gros désaccord avec le public.

Deux boutons : **Télécharger l'image**, qui l'enregistre en PNG dans ton dossier Téléchargements, et **Copier l'image**, pour la coller directement avec Ctrl+V dans une conversation.

### Défi Top 500

<p>
  <img src="docs/captures/defi-top500.png" width="900" alt="Défi Top 500 : progression, badges par décennie et mosaïque des 500 films">
</p>

Combien de films du **Top 500 officiel de Letterboxd** as-tu vus ?
- **Ta progression** sur le Top 10, 50, 100, 250 et 500, et ce qu'il te manque pour la médaille suivante.
- **Des badges par décennie** : 🥉 à 25 % des films de la décennie vus, 🥈 à 50 %, 🥇 à 75 %, 🏆 à 100 %.
- **La mosaïque des 500** : une case par film, du n° 1 au n° 500. Les films vus sont en vert, ceux de ta watchlist encadrés en bleu. Survole une case pour voir le titre ; clique pour ouvrir la fiche.
- **Les films à voir pour ta prochaine médaille** (ta watchlist d'abord), les mieux classés que tu n'as pas encore vus, et un bouton pour laisser la roue choisir.

### Mon classement

<p>
  <img src="docs/captures/mon-classement.png" width="900" alt="Duels entre deux films et classement personnel">
</p>

Un **tournoi entre tes films** : deux films que tu as notés s'affrontent, tu cliques sur ton préféré (ou touches **←** et **→**, **↓** pour passer).
- Les duels opposent en priorité des films **peu comparés et de niveau proche**, là où les demi-étoiles ne suffisent pas à départager.
- Chaque choix met à jour un **score Elo**, qui part de ta note. Le classement à droite se précise au fil des duels ; **Voir tout** affiche tous tes films.
- **Les recommandations en tiennent compte :** dès 3 duels, la note d'un film est corrigée (jusqu'à ±0,3 étoile) selon son classement. L'onglet « Pour toi » apprend donc aussi de tes duels.
- Les duels sont gardés sur l'appareil. **Recommencer** les efface.

### Entre amis

<p>
  <img src="docs/captures/entre-amis.png" width="900" alt="Comparaison avec un ami : score de compatibilité, notes, coups de cœur communs">
</p>

Compare tes goûts avec ceux d'un ami. Deux façons de l'ajouter :
- **Son pseudo** : l'appli lit son flux RSS public, c'est-à-dire ses **derniers films** seulement. Chaque **↻ Mettre à jour** ajoute ses nouveaux films à ceux déjà lus.
- **Son export ZIP** : demande-lui de faire l'export sur [letterboxd.com/settings/data](https://letterboxd.com/settings/data/) et de te l'envoyer, puis touche **Importer son export ZIP…**. La comparaison porte alors sur tout son historique.

Pour chaque ami :
- un **score de compatibilité** sur 100, calculé sur les films que vous avez notés tous les deux. Il combine l'écart moyen entre vos notes et leur corrélation, c'est-à-dire si vous aimez les mêmes films *plus* que les autres ;
- vos chiffres côte à côte, et la **répartition de vos notes** sur un même graphique ;
- vos **coups de cœur communs** et vos **plus gros désaccords** (au moins 1,5 ★ d'écart) ;
- **ses coups de cœur que tu n'as pas vus**, avec la note que l'appli prédit pour toi ;
- **tes films à lui faire découvrir**.

Les données de tes amis restent sur ton appareil.

### Widget

<p>
  <img src="docs/captures/widget-pc.png" width="400" alt="Mini-fenêtre widget sur PC">
</p>

Un résumé à garder sous les yeux :
- le nombre de **films vus ce mois-ci et cette année**, et de films du **Top 500** vus ;
- ton **dernier film** avec ta note ;
- une **idée pour ce soir**, tirée de ta watchlist (ou du Top 500 si elle est vide), avec un bouton **↻** pour en changer.

**Sur PC :** c'est une petite fenêtre à part. Lance le raccourci **Letterboxd Stats - Widget**, ou passe par le menu **⚙ → Ouvrir le widget**. Elle se met à jour toute seule ; clique sur le titre pour ouvrir l'application.

**Sur Android :** c'est un vrai widget d'écran d'accueil. Appui long sur l'écran d'accueil → **Widgets** → **Letterboxd Stats**. Il se met à jour à chaque ouverture de l'appli. Touche le widget pour ouvrir l'appli, ou l'idée du soir pour ouvrir sa fiche Letterboxd.

### Habitudes

<img src="docs/captures/habits.png" width="900" alt="Habitudes de visionnage">

Films par année ou par mois (premières vues et revisionnages), jour de la semaine préféré, nombre total de visionnages au fil du temps, mois de l'année, âge des films au moment où tu les regardes, et tes tags.

### Notes

<img src="docs/captures/ratings.png" width="900" alt="Analyse des notes">

- **Toi contre le public :** chaque film placé selon la note moyenne Letterboxd et ta propre note.
- **Ton profil de noteur.**
- **Les plus gros écarts** avec le public, dans un sens et dans l'autre.
- **Tes films à 5 étoiles.**
- **L'évolution de ta note moyenne** dans le temps et selon la décennie de sortie des films.

### Genres & thèmes

<img src="docs/captures/genres.png" width="900" alt="Genres et thèmes">

Les genres et les thèmes Letterboxd que tu regardes le plus, ta note moyenne par genre, et l'évolution de tes goûts au fil du temps.

### Cinéastes & acteurs

<img src="docs/captures/people.png" width="900" alt="Réalisateurs, acteurs et studios">

Tes réalisateurs et acteurs les plus vus, les réalisateurs que tu notes le mieux, et les studios de production.

### Monde & époques

<img src="docs/captures/world.png" width="900" alt="Pays, langues, décennies et durées">

Pays de production, langues, décennies de sortie, répartition par durée, et les extrêmes : film le plus long, le plus court, le plus ancien…

### Journal

<img src="docs/captures/diary.png" width="900" alt="Journal avec recherche">

Ton journal complet, avec une recherche par film, réalisateur ou tag, et pour chaque film ta note à côté de celle du public.

---

### Couleurs

<p>
  <img src="docs/captures/theme-clair.png" width="440" alt="Thème clair">
  <img src="docs/captures/theme-sepia.png" width="440" alt="Thème sépia">
</p>

Menu **⚙ → Couleurs** : **Auto** (suit le réglage clair / sombre de l'appareil), **Sombre**, **Noir** (fond noir pur, économe sur les écrans OLED), **Clair** ou **Sépia**. Les graphiques prennent les couleurs adaptées à chaque fond, et le widget PC suit le même choix. L'image « Mon année » et le widget Android restent sombres.

---

## Passer du PC au téléphone

Les données du PC et du téléphone sont séparées. Pour les retrouver sur l'autre appareil sans tout réimporter :

1. Sur l'appareil qui a tes données : **⚙ → Envoyer mes données vers un autre appareil…**
   - sur PC, un fichier `letterboxd-stats-transfert-….lbxs` est enregistré dans *Téléchargements* ;
   - sur Android, le menu de partage s'ouvre : envoie-le-toi par Drive, mail, Messages…
2. Récupère ce fichier sur l'autre appareil.
3. Ouvre l'appli : **⚙ → Recevoir des données d'un autre appareil…** et choisis le fichier. Sur une appli neuve, le lien **Recevoir le fichier de transfert** est en bas de l'écran de connexion.

Le fichier contient ton journal, les fiches des films déjà récupérées, tes amis, tes duels, tes records du quiz et tes films masqués. **Les données sont fusionnées, pas écrasées :** l'import le plus récent sert de base, et ce que l'autre appareil a en plus (synchros RSS, films, duels) est ajouté. Tu peux donc faire le transfert dans les deux sens.

---

## Comment ça marche

```
 Export ZIP / flux RSS                  Fiches films Letterboxd
          │                                       │
          ▼                                       ▼
 ┌────────────────────────────────────────────────────────────┐
 │  lib/core.mjs : le cœur, commun au PC et à Android         │
 │  lecture du ZIP et des CSV · RSS · récupération des fiches │
 │  candidats aux recommandations · Top 500 · affiches        │
 └────────────────────────────────────────────────────────────┘
        │ sur PC                              │ sur Android
        ▼                                     ▼
 server.mjs (Node.js)                  public/native.mjs (dans l'appli)
 réseau : fetch de Node                réseau : requêtes natives Android
 stockage : data/*.json                stockage : base de données de l'appli
        │  API JSON locale                    │  mêmes appels, sans serveur
        └──────────────────┬──────────────────┘
                           ▼
 ┌────────────────────────────────────────────────────────────┐
 │  public/ (HTML, CSS, JS + Chart.js)                        │
 │  graphiques · modèle de recommandation · roue · quiz       │
 │  image « Mon année » · défi Top 500 · duels · amis · widget│
 └────────────────────────────────────────────────────────────┘
                           │
                           ▼
 Fenêtre Edge/Chrome (PC)  ·  appli Capacitor (Android)
```

**Le modèle de recommandation**, calculé dans le navigateur à partir de tes notes :

1. **Point de départ :** ta note moyenne, ajustée selon l'écart du film par rapport à la moyenne du public. Le poids donné au public (« tu suis l'avis du public à X % ») est appris sur tes propres notes.
2. **Correction par trait :** pour chaque trait (réalisateur, genre, thème, acteur, pays, langue, époque), le modèle mesure de combien tes notes s'écartent de ce point de départ. Un trait vu sur peu de films compte peu.
3. **Réglage et contrôle :** la force de ces corrections est choisie par **validation croisée**. Le modèle prédit chaque note sans l'avoir vue, ce qui donne aussi l'erreur moyenne affichée à l'écran.
4. **Tes duels :** dès 3 duels, la note d'un film est corrigée (au plus ±0,3 étoile) selon son score Elo dans « Mon classement ».
5. **Films proposés :** les candidats viennent des films similaires à tes préférés, de la filmographie de tes réalisateurs favoris et de ta watchlist.

---

## Confidentialité

- **Tout reste sur ton PC**, dans le dossier `data/` :
  - `library.json` : ton journal et tes notes ;
  - `films.json` : les fiches des films gardées en mémoire ;
  - `reco.json` : les recommandations ;
  - `top500.json` : la liste du Top 500 ;
  - `window-profile/` : le profil de la fenêtre de l'application.
- **Le dossier `data/` est exclu de git** par le fichier `.gitignore` : il ne part jamais sur GitHub.
- **L'application ne contacte que Letterboxd**, pour lire des pages publiques (fiches films, flux RSS, listes officielles), et le serveur d'images de Letterboxd pour les affiches.
- **Le serveur local n'écoute que sur `127.0.0.1`.** Il refuse les requêtes envoyées par d'autres sites.
- **Pour tout effacer :** menu **⚙ → Déconnecter / effacer mes données**. Ton compte Letterboxd, lui, n'est jamais modifié : l'application ne fait que lire.

---

## Dépannage

| Problème | Solution |
|---|---|
| Rien ne se passe au double-clic | Vérifie que Node.js est installé : tape `node -v` dans un terminal. Il faut la version 18 ou plus. |
| Un bouton ne répond pas après une mise à jour | Ferme la fenêtre et relance le raccourci. L'ancienne version du serveur est remplacée automatiquement. |
| Des films n'ont pas de genre, d'affiche… | Letterboxd limite parfois le nombre de requêtes. Passe par le menu **⚙ → Relancer l'enrichissement des films**. |
| Seulement 50 films | Tu es connecté par pseudo (RSS). Importe ton export ZIP depuis le menu **⚙** pour avoir tout ton historique. |
| Le port 4178 est déjà pris | Lance le serveur sur un autre port : `$env:PORT=4180; node server.mjs --app` |

## Appli iPhone

L'application existe aussi pour iPhone : mêmes onglets, même fonctionnement **sans PC** que l'appli Android. Elle ne passe pas par l'App Store : tu l'installes toi-même, depuis ton PC, avec ton identifiant Apple (gratuit).

### Installer l'appli

1. **Sur le PC**, ouvre la page [**Releases** du dépôt](https://github.com/HugoatBike/letterboxd-stats/releases/tag/ios) et télécharge **`Letterboxd-Stats.ipa`**.
2. Installe [**Sideloadly**](https://sideloadly.io/) et **iTunes** (version du site d'Apple, pas celle du Microsoft Store), puis branche l'iPhone en USB et touche **Se fier à cet ordinateur** sur le téléphone.
3. Dans Sideloadly, glisse le fichier `.ipa`, entre ton **identifiant Apple**, puis clique sur **Start**.
4. Sur l'iPhone : **Réglages → Général → VPN et gestion de l'appareil** → ton identifiant Apple → **Faire confiance**.
5. Sur iOS 16 ou plus récent, active aussi le **mode développeur** : **Réglages → Confidentialité et sécurité → Mode développeur**, puis redémarre le téléphone.

> **Tous les 7 jours** : avec un identifiant Apple gratuit, Apple limite la signature à 7 jours. Passé ce délai, l'appli ne s'ouvre plus. Relance Sideloadly avec le même `.ipa` pour la réactiver : tes données sont conservées. Sideloadly peut le faire automatiquement quand le PC et l'iPhone sont sur le même Wi-Fi. Avec un compte Apple Developer payant, la signature dure un an.

**Mettre à jour :** chaque modification envoyée sur GitHub construit une nouvelle version, publiée au même endroit. Installe-la avec Sideloadly par-dessus l'ancienne.

### Sur l'iPhone

- **Connexion :** fais l'export sur [letterboxd.com/settings/data](https://letterboxd.com/settings/data/) dans Safari, puis touche **Choisir mon fichier ZIP** dans l'appli (le fichier est dans *Fichiers → Téléchargements*). Tu peux aussi juste entrer ton pseudo.
- **Mon année :** le bouton **Partager / enregistrer l'image** ouvre le menu de partage ; **Enregistrer l'image** la met dans Photos.
- **Pas de widget** d'écran d'accueil sur iPhone pour l'instant.

---

## Pour les développeurs

```powershell
npm run dev      # serveur sans fenêtre : ouvre http://localhost:4178 dans ton navigateur
npm start        # serveur + fenêtre d'application (comme le raccourci)
```

**Appli Android :** elle est construite par GitHub Actions à chaque envoi sur `main` (voir l'onglet *Actions* du dépôt). Pour la construire sur ton PC, il faut Android Studio, puis :

```powershell
npm install
npm run build:www
npx cap add android      # une seule fois
npx cap sync android
node tools/add-android-widget.mjs   # ajoute le widget d'écran d'accueil
npx cap open android     # ouvre le projet dans Android Studio
```

**Appli iPhone :** elle est construite sur un Mac de GitHub Actions (`.github/workflows/ios.yml`), sans signature : c'est Sideloadly qui signe l'appli au moment de l'installer. Pour la construire toi-même, il faut un Mac avec Xcode, puis `npm run build:www`, `npx cap add ios`, `npx cap sync ios` et `npx cap open ios`.

Pour tester l'interface en mode « téléphone » dans un navigateur, ouvre `http://localhost:4178/?native=1` dans un Edge ou un Chrome lancé avec `--disable-web-security` (profil de test uniquement).

Variables d'environnement :
- `PORT` : port d'écoute (4178 par défaut) ;
- `LBX_DATA` : dossier de données (`data/` par défaut). Pratique pour tester sur une copie de tes données.

**Organisation des fichiers**

| Fichier | Rôle |
|---|---|
| `lib/core.mjs` | Le cœur commun PC / Android : import, RSS, récupération des fiches, candidats aux recommandations, Top 500, routes de l'API |
| `lib/parsers.mjs` | Lecture du ZIP (sans bibliothèque externe), du CSV, des pages film, des listes, des filmographies et du RSS |
| `server.mjs` | Serveur PC : branche le cœur sur Node, sert l'interface, ouvre la fenêtre, se ferme tout seul |
| `public/native.mjs` | Appli Android : branche le cœur sur le réseau natif et le stockage du téléphone (sans effet sur PC) |
| `public/index.html` · `style.css` · `app.js` | Interface : onglets, graphiques, modèle de recommandation, roue, quiz, image « Mon année », défi Top 500, duels, amis, transfert, thèmes |
| `public/widget.html` · `widget.css` · `widget.js` · `widget-data.js` | Mini-fenêtre widget du PC ; `widget-data.js` prépare aussi les données du widget Android |
| `android-widget/` · `tools/add-android-widget.mjs` | Widget d'écran d'accueil Android (Java + mises en page), ajouté au projet Capacitor pendant la construction |
| `public/vendor/chart.umd.min.js` | [Chart.js](https://www.chartjs.org/) 4.4.7 (licence MIT) |
| `tools/make-icon.mjs` | Génère `public/icon.ico` |
| `tools/build-www.mjs` | Prépare `www/`, le contenu de l'appli Android (interface + cœur + scripts Capacitor) |
| `tools/make-android-assets.mjs` | Génère l'icône et l'écran de lancement Android (`assets/`) |
| `capacitor.config.json` · `.github/workflows/android.yml` · `ios.yml` | Configuration des applis Android et iPhone, et leur construction automatique sur GitHub |
| `Letterboxd Stats.vbs` · `Installer le raccourci.ps1` | Lancement sans console et création des raccourcis |

**API locale**

| Requête | Rôle |
|---|---|
| `GET /api/state` | Bibliothèque, fiches des films, état des tâches, recommandations |
| `POST /api/import` | Import du ZIP officiel (contenu brut de la requête) |
| `POST /api/rss` | Synchronisation RSS (`{ "username": "…" }`) |
| `POST /api/enrich?retry=1` | Relance la récupération des fiches films |
| `POST /api/reco` | Calcule les candidats aux recommandations |
| `GET /api/top500` | Top 500 officiel (gardé 7 jours, `?refresh` pour forcer la mise à jour) |
| `GET /api/film?slug=…` | Fiche d'un film, récupérée si besoin |
| `GET /api/img?u=…` | Relais des affiches `*.ltrbxd.com`, pour pouvoir exporter l'image « Mon année » |
| `POST /api/reset` | Efface les données importées |
| `POST /api/open` · `POST /api/open-widget` | Ouvre la fenêtre principale ou la mini-fenêtre widget |
| `GET /api/friends` | Amis ajoutés et fiches de leurs films |
| `POST /api/friend/rss` · `POST /api/friend/import` | Ajoute ou met à jour un ami par son pseudo (`{ "username": "…" }`) ou son export ZIP |
| `POST /api/friend/enrich` · `POST /api/friend/remove` | Récupère les fiches de ses coups de cœur · retire un ami (`{ "id": "…" }`) |
| `GET /api/backup` · `POST /api/restore` | Données à transférer · fusion des données reçues d'un autre appareil |
| `GET /api/prefs` · `POST /api/prefs` | Préférences partagées entre la fenêtre et le widget PC (thème) |

---

## Limites connues

- **Android :** l'appli s'installe à partir du fichier APK, pas depuis le Play Store. Les requêtes vers Letterboxd partent du téléphone : si Letterboxd bloque un jour ce type d'accès, les fiches films ne se chargeront plus.
- **Amis par pseudo :** Letterboxd ne laisse lire que le flux RSS public (les 50 dernières entrées du journal). Pour comparer tout l'historique d'un ami, il faut son export ZIP.
- **Transfert PC ↔ téléphone :** il se fait par fichier, à la demande ; il n'y a pas de synchronisation automatique.
- **Les résumés sont en anglais :** ce sont ceux de Letterboxd, qui n'a pas de version française.
- **Pas de lecture directe du journal en ligne :** les pages de journal de Letterboxd sont protégées contre les robots. L'export ZIP et le flux RSS sont les seules sources fiables.
- **Le premier quiz sur le Top 500 peut être un peu lent** (une à deux secondes par film), le temps de récupérer les fiches. Ensuite, c'est instantané.
- **En mode « Résumé » du quiz, seuls les mots du titre sont cachés.** Un nom de personnage peut donc trahir le film.

---

<sub>Projet personnel, non affilié à Letterboxd. Les données des films, les affiches et les listes proviennent de [letterboxd.com](https://letterboxd.com).</sub>
