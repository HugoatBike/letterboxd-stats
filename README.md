<p align="center">
  <img src="public/icon.svg" width="72" alt="">
</p>

<h1 align="center">Letterboxd Stats</h1>

<p align="center">
  Une application Windows, Android et web (iPhone compris) pour analyser ton compte Letterboxd : statistiques, graphiques,<br>
  recommandations calculées d'après tes notes, roue du Top 500, quiz cinéma et récap de l'année.
</p>

<p align="center">
  <img src="docs/captures/overview.png" width="900" alt="Vue d'ensemble : chiffres clés, activité, notes, calendrier et temps forts">
</p>

- **100 % local** : tes données restent sur ton PC (dans `%LOCALAPPDATA%\Letterboxd Stats` avec l'exe, dans le dossier `data/` du projet sinon). Il n'y a ni compte à créer ni serveur distant.
- **Un seul fichier** : sur PC, un `.exe` à télécharger, Node.js compris. Chart.js est fourni dans le dépôt.
- **En français ou en anglais** : toute l'appli, widgets et notifications compris (voir [Langue](#langue)).
- **S'ouvre comme une vraie application** : sur PC, dans une fenêtre dédiée lancée depuis un raccourci sur le Bureau ; sur Android, comme une appli installée (voir [Appli Android](#appli-android)).

---

## Sommaire

- [Installation](#installation)
- [Appli Android](#appli-android)
- [Web app : iPhone, iPad et navigateur](#web-app--iphone-ipad-et-navigateur)
- [Connecter son compte Letterboxd](#connecter-son-compte-letterboxd)
- [Fonctionnalités](#fonctionnalités)
  - [Vue d'ensemble](#vue-densemble)
  - [Ce soir, on regarde quoi ?](#ce-soir-on-regarde-quoi-)
  - [Ma watchlist](#ma-watchlist)
  - [Pour toi ✦ : recommandations](#pour-toi---recommandations)
  - [Roue du Top 500](#roue-du-top-500)
  - [Quiz](#quiz)
  - [Mon année](#mon-année)
  - [Mon palmarès](#mon-palmarès)
  - [Défi Top 500](#défi-top-500)
  - [Sorties à venir](#sorties-à-venir)
  - [Tes sagas](#tes-sagas)
  - [Mon classement](#mon-classement)
  - [Film du jour, série et badges](#film-du-jour-série-et-badges)
  - [Objectifs](#objectifs)
  - [Plus ou moins ?](#plus-ou-moins-)
  - [Devine l'année](#devine-lannée)
  - [Relie les acteurs](#relie-les-acteurs)
  - [Mon profil](#mon-profil)
  - [Entre amis](#entre-amis)
  - [Widget](#widget)
  - [Couleurs](#couleurs)
  - [Langue](#langue)
  - [État des sources](#état-des-sources)
- [Passer du PC au téléphone](#passer-du-pc-au-téléphone)
  - [Habitudes](#habitudes)
  - [Notes](#notes)
  - [Genres & thèmes](#genres--thèmes)
  - [Cinéastes & acteurs](#cinéastes--acteurs)
  - [Monde & époques](#monde--époques)
  - [Journal](#journal)
  - [Fiche film](#fiche-film)
  - [Carte à partager](#carte-à-partager)
- [Hors ligne](#hors-ligne)
- [Sauvegardes automatiques](#sauvegardes-automatiques)
- [Comment ça marche](#comment-ça-marche)
- [Confidentialité](#confidentialité)
- [Dépannage](#dépannage)
- [Pour les développeurs](#pour-les-développeurs)
- [Limites connues](#limites-connues)

---

## Installation

**Ce qu'il faut :** **Windows 10 ou 11**, avec Microsoft Edge (déjà installé sur Windows) ou Google Chrome. L'application s'affiche dans une fenêtre de l'un de ces deux navigateurs ; les liens vers Letterboxd s'ouvrent dans ton navigateur par défaut.

1. Ouvre la page [**Releases** du dépôt](https://github.com/HugoatBike/letterboxd-stats/releases/tag/windows) et télécharge **`Letterboxd-Stats.exe`**.
2. Range le fichier où tu veux (par exemple dans *Documents*), puis double-clique dessus. L'application s'ouvre dans sa propre fenêtre. Il n'y a rien d'autre à installer : Node.js est inclus dans l'exe.
3. Pour la retrouver facilement : clic droit sur l'exe → **Épingler à l'écran de démarrage** ou **Épingler à la barre des tâches**.

> **Windows a protégé votre ordinateur ?** Cet avertissement SmartScreen apparaît pour tout programme qui n'est pas signé par un éditeur connu. Clique sur **Informations complémentaires**, puis **Exécuter quand même**. Il n'apparaît qu'au premier lancement.

**Tes données** sont rangées dans `%LOCALAPPDATA%\Letterboxd Stats`, pas à côté de l'exe : tu peux le déplacer ou le remplacer sans rien perdre.

**Widget :** menu **⚙ → Ouvrir le widget** dans l'application. Pour un raccourci direct, crée un raccourci vers l'exe et ajoute ` --widget` à la fin de sa **Cible**.

**Mettre à jour :** en haut de la page, l'appli indique **✓ À jour** avec son numéro de version, ou **Mise à jour … disponible**. Quand une nouvelle version est publiée, un bandeau le signale au lancement de l'application. Clique sur **Mettre à jour** : l'exe télécharge la nouvelle version, se remplace et redémarre tout seul, sans perdre tes données. **Plus tard** ne propose plus cette version-là. Si l'exe est rangé dans un dossier protégé (comme *Program Files*), télécharge la nouvelle version à la main et remplace l'ancien fichier.

### Version « dossier » (avec Node.js)

Pour modifier le code, ou si tu préfères ne pas utiliser l'exe :

1. Installe [Node.js](https://nodejs.org/) 18 ou plus récent (version « LTS », options par défaut), puis récupère le projet :
   ```powershell
   git clone https://github.com/HugoatBike/letterboxd-stats.git
   ```
   Sans git, passe par le bouton **Code → Download ZIP** en haut de cette page, puis décompresse le fichier.
2. Dans le dossier du projet, fais un clic droit sur **`Installer le raccourci.ps1`**, puis **Exécuter avec PowerShell**. Deux raccourcis sont créés sur le Bureau et dans le menu Démarrer : **Letterboxd Stats** (l'application) et **Letterboxd Stats - Widget** (la mini-fenêtre, voir [Widget](#widget)).
3. Double-clique sur le raccourci.

> Si Windows bloque le script PowerShell, double-clique directement sur **`Letterboxd Stats.vbs`** : ça lance l'application de la même façon.

Dans cette version, les données sont dans le dossier `data/` du projet. Pour passer à l'exe en les gardant, copie le contenu de `data/` dans `%LOCALAPPDATA%\Letterboxd Stats`.

**Fermer l'application :** ferme simplement la fenêtre. L'appli s'arrête complètement quelques secondes après, et ne reste pas dans le gestionnaire des tâches : ni son programme, ni les processus Edge de sa fenêtre (ton navigateur personnel n'est jamais touché). Si le widget est encore ouvert, elle attend qu'il soit fermé lui aussi. Un téléchargement de fiches films en cours s'interrompt : ce qui est déjà récupéré est gardé, et la suite reprend au prochain lancement.

**Mettre à jour (version « dossier ») :** récupère la nouvelle version (`git pull`), puis relance le raccourci. Si l'ancienne version tourne encore, elle est arrêtée et remplacée automatiquement.

---

## Appli Android

L'application existe aussi en version Android native. Elle a les mêmes onglets, une mise en page adaptée au téléphone, et fonctionne **sans PC** : toute la logique tourne sur le téléphone.

### Installer l'appli

1. **Sur ton téléphone**, ouvre la page [**Releases** du dépôt](https://github.com/HugoatBike/letterboxd-stats/releases/tag/android). 2. Télécharge le fichier **`Letterboxd-Stats.apk`**.
3. Ouvre-le. Android demande d'**autoriser l'installation d'applis depuis cette source** (le navigateur ou l'appli Fichiers) : accepte, puis touche **Installer**.
4. L'icône **Letterboxd Stats** apparaît avec tes autres applis.

> Android peut afficher un avertissement Play Protect (« appli inconnue »). C'est normal pour une appli qui ne vient pas du Play Store : choisis **Installer quand même**.

**Mettre à jour :** en haut de la page, l'appli indique **✓ À jour** avec son numéro de version, ou **Mise à jour … disponible**. Touche **Mettre à jour** : l'appli télécharge la nouvelle version, puis Android te demande de confirmer l'installation. La première fois, il demande aussi d'autoriser Letterboxd Stats à installer des applis : accepte, puis reviens en arrière. Tes données sont conservées.

> **Si tu as la version 1.1.24 ou une plus ancienne**, Android refuse la nouvelle version (« conflit avec un package existant »), car ces versions n'avaient pas toutes la même signature. Une seule fois : fais **⚙ → Envoyer mes données vers un autre appareil…** et garde le fichier (Drive, mail…), désinstalle l'appli, installe la nouvelle version, puis touche **Recevoir le fichier de transfert** sur l'écran de connexion. Ensuite, les mises à jour se font depuis l'appli.

### Sur le téléphone

- **Connexion :** la même que sur PC. Pour l'historique complet, fais l'export sur [letterboxd.com/settings/data](https://letterboxd.com/settings/data/) depuis le navigateur du téléphone, puis touche **Choisir mon fichier ZIP** dans l'appli (le fichier est dans *Téléchargements*). Tu peux aussi juste entrer ton pseudo.
- **Tes données restent dans l'appli**, sur le téléphone. Elles sont indépendantes de la version PC : connecte ton compte une fois sur chaque appareil.
- **Mon année :** le bouton **Partager / enregistrer l'image** ouvre le menu de partage d'Android, pour enregistrer l'image dans ta galerie ou l'envoyer directement.
- **Widget d'écran d'accueil :** appui long sur l'écran d'accueil → **Widgets** → **Letterboxd Stats**, puis place-le où tu veux (voir [Widget](#widget)).
- **Rappel de la série :** **⚙ → Rappel de la série…** pour recevoir une notification le soir, à l'heure de ton choix, si ta [série](#film-du-jour-série-et-badges) n'est pas encore validée. Il est désactivé au départ. Android peut le décaler d'une dizaine de minutes, et jusqu'à une heure si le téléphone est en veille depuis longtemps. Si tu as noté un film sur Letterboxd dans la journée, ouvre l'appli pour qu'elle le compte.
- **Liens Letterboxd :** ils s'ouvrent dans le navigateur du téléphone, ou dans l'appli Letterboxd si elle est installée.

---

## Web app : iPhone, iPad et navigateur

La même appli, dans le navigateur : **[letterboxd-stats.pages.dev](https://letterboxd-stats.pages.dev)**. Rien à télécharger, rien à faire valider par Apple. Elle marche sur iPhone et iPad (iOS 16.4 ou plus récent), et dans n'importe quel navigateur récent.

### L'installer sur iPhone

1. Ouvre **[letterboxd-stats.pages.dev](https://letterboxd-stats.pages.dev)** dans **Safari**.
2. Touche le bouton **Partager** (le carré avec une flèche vers le haut), puis **Sur l'écran d'accueil**, puis **Ajouter**.
3. L'icône **LB Stats** apparaît avec tes autres applis : elle s'ouvre en plein écran, comme une vraie appli.

> **Installe-la vraiment sur l'écran d'accueil.** Dans un simple onglet de Safari, iOS peut effacer les données d'un site que tu n'as pas ouvert depuis 7 jours. Installée, l'appli garde tes données.

**Connexion :** fais l'export sur [letterboxd.com/settings/data](https://letterboxd.com/settings/data/) depuis Safari, puis touche **Choisir mon fichier ZIP** dans l'appli (le fichier est dans *Fichiers → Téléchargements*). Tu peux aussi recevoir tes données d'un autre appareil avec le [transfert](#passer-du-pc-au-téléphone).

### Ce qui change par rapport aux autres versions

- **Toujours à jour :** chaque ouverture charge la dernière version, il n'y a rien à installer de nouveau.
- **Tes données restent sur ton appareil**, dans le stockage du navigateur. Rien n'est envoyé ailleurs.
- **Le relais :** un navigateur n'a pas le droit de lire les pages de Letterboxd depuis un autre site. La web app demande donc les pages publiques de Letterboxd (fiches de films, flux RSS, listes, affiches) à un petit relais hébergé avec elle chez Cloudflare. Il reçoit l'adresse de la page demandée (pour le flux RSS, elle contient ton pseudo) et, comme tout site, ton adresse IP, mais jamais ton journal, tes notes ni ton fichier d'export. Son cache est commun à tous les utilisateurs : une fiche de film ou une affiche déjà demandée par quelqu'un est resservie sans retourner chez Letterboxd (une semaine pour les fiches et les affiches, six heures pour les listes). La première synchronisation est donc plus rapide, et Letterboxd reçoit beaucoup moins de requêtes. Les flux RSS, où sont tes films vus, ne sont jamais gardés : ils sont toujours à jour. Il ne sert que la web app (les autres sites et les scripts sont refusés) et ne va que chez Letterboxd, redirections comprises.
- **Pas de widget** d'écran d'accueil, **pas de rappel** le soir et **pas de sauvegardes automatiques** : pour garder une copie de tes données, utilise **⚙ → Envoyer mes données vers un autre appareil**.
- Les images à partager (Mon année, palmarès…) passent par le menu de partage d'iOS : **Enregistrer l'image** les range dans Photos.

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

Les pages sont rangées en cinq rubriques :

| Rubrique | Pages |
|---|---|
| **Accueil** | Vue d'ensemble, Journal, Objectifs, Badges |
| **Découvrir** | Ce soir, Ma watchlist, Pour toi ✦, Roue du Top 500, Défi Top 500 |
| **Jouer** | Quiz, Plus ou moins ?, Devine l'année, Relie les acteurs, Mon classement |
| **Mes stats** | Mon profil, Mon année, Mon palmarès, Habitudes, Notes, Genres & thèmes, Cinéastes & acteurs, Monde & époques |
| **Amis** | Entre amis |

Chaque rubrique rouvre la dernière page que tu y as consultée. Dans chaque jeu, **✕ Quitter** arrête la partie tout de suite ; dans les parties sans fin, ton score est gardé s'il bat ton record.

### Vue d'ensemble

*(capture en haut de cette page ; toutes les captures montrent un compte inventé)*

- **Chiffres clés :** films vus, heures de film, entrées au journal et revisionnages, note moyenne, coups de cœur, critiques, nombre de réalisateurs et de pays.
- **Activité :** nombre de visionnages par mois, et répartition de tes notes de 0,5 à 5 ★.
- **Calendrier :** un an de visionnages, une case par jour. Passe la souris sur une case pour voir le détail.
- **Temps forts :** film le mieux noté, le plus revu, plus longue série de jours d'affilée, journée marathon, mois le plus chargé, première et dernière entrée, film le plus ancien.

### Film du jour, série et badges

En haut de la vue d'ensemble, un rendez-vous quotidien :

- **Film du jour :** chaque jour, un film que tu n'as pas vu, choisi parmi les plus prometteurs pour toi (recommandations de *Pour toi ✦* et watchlist), avec la note que tu lui mettrais probablement et pourquoi. C'est le même toute la journée. **↻ Un autre** en propose un nouveau, trois fois par jour au plus. Si tu le regardes dans les 7 jours (et que tu le notes sur Letterboxd), il compte pour le badge *Bon conseil*.
- **Ta série :** le nombre de jours d'affilée où tu as regardé un film, terminé un quiz ou voté 10 duels dans *Mon classement*. Les 14 derniers jours sont affichés en cases. **Un joker par semaine** : un jour manqué ne casse pas la série s'il n'y en a pas eu d'autre dans les 7 jours. Ton historique compte dès l'import. Sur Android, un [rappel le soir](#sur-le-téléphone) peut te prévenir quand elle est en danger.

<img src="docs/captures/badges.png" width="900" alt="Page Badges : médailles gagnées et progression">

**Onglet Badges :** 21 badges à trois niveaux (🥉 🥈 🥇), soit 63 médailles. Ils portent sur les films vus, les heures, les notes, les pays, les langues, les genres, les décennies, les films d'avant 1960, le réalisateur le plus suivi, les marathons, le Top 500, la série, les films du jour regardés, le quiz, les duels… Chaque badge montre ta progression vers le niveau suivant, et l'appli annonce chaque nouveau badge débloqué. Au premier lancement, ceux que ton historique mérite déjà se débloquent d'un coup.

La série, les films du jour et les badges sont gardés sur chaque appareil, et passent d'un appareil à l'autre avec le [transfert PC ↔ téléphone](#passer-du-pc-au-téléphone).

### Objectifs

<img src="docs/captures/objectifs.png" width="900" alt="Page Objectifs : progression et rythme à tenir pour chaque objectif">

Fixe-toi un but pour ce mois-ci, cette année ou l'an prochain : nombre de films, heures, nouveaux pays, nouveaux cinéastes, films du Top 500, films d'avant 1980, films pas en anglais, films d'un genre ou critiques. L'appli propose un nombre réaliste d'après ta période précédente.

- **Ta progression**, avec un repère qui montre où tu devrais en être aujourd'hui, ton avance ou ton retard, et le **rythme à tenir** pour y arriver.
- Les objectifs en cours s'affichent aussi sur la **Vue d'ensemble**, et l'appli te prévient quand tu en atteins un.
- Une fois fini, un objectif se **reprend** pour la période suivante en un clic. Ajouter un objectif qui existe déjà en change le nombre.

Seuls les films **datés dans ton journal** comptent. Les objectifs suivent le [transfert PC ↔ téléphone](#passer-du-pc-au-téléphone) et les sauvegardes.

### Plus ou moins ?

<img src="docs/captures/plus-ou-moins.png" width="900" alt="Plus ou moins : deux films, lequel est le mieux noté par le public ?">

Deux films : celui de droite est-il mieux ou moins bien noté par le public de Letterboxd que celui de gauche ? Une erreur et la partie s'arrête. Les notes se resserrent à mesure que tu avances, et ton record est gardé. Les films sont tirés parmi les 8 800 du catalogue livré avec l'appli ; leurs notes sont lues sur Letterboxd pendant la partie. Sans connexion, le jeu se rabat sur ton historique, ta watchlist et tes recommandations.

### Devine l'année

<img src="docs/captures/devine-annee.png" width="900" alt="Devine l'année : l'affiche de Nosferatu, son réalisateur et un curseur pour choisir l'année">

Dix films parmi les 500 plus connus du catalogue, un par un, avec leur affiche et leur réalisateur : choisis leur année de sortie avec le curseur (ou ← et →, puis Entrée). L'année exacte rapporte 100 points, un an d'écart 80, deux ans 60, jusqu'à quatre ans 40 et jusqu'à sept ans 20, soit 1 000 points au mieux. Ton record est gardé, et la fin de partie récapitule chaque film avec la bonne année. Sans connexion, on joue quand même, avec le titre seul.

### Relie les acteurs

<img src="docs/captures/relie-acteurs.png" width="900" alt="Relie les acteurs : choisir avec quel acteur continuer la chaîne">

Va d'un acteur à un autre en passant par leurs films communs : choisis un film du premier, puis un acteur de ce film, et ainsi de suite, en un minimum de films.

- **Les deux acteurs sont toujours connus de tous.** La difficulté, c'est la longueur du chemin : **facile**, deux stars reliées en 2 films ; **moyen**, deux acteurs connus reliés en 3 films au moins ; **difficile**, deux acteurs connus, un peu moins en vue, reliés en 3 films ou plus. Entre acteurs connus, il est rare de devoir passer par plus de 3 films : ils ont presque toujours un partenaire en commun.
- Les 24 films les plus connus de l'acteur s'affichent d'abord ; un bouton montre les autres.
- **← Revenir** annule le dernier choix, et **Voir la solution** montre un des chemins les plus courts.
- L'appli compte tes parties réussies, et celles gagnées avec le chemin le plus court.

Le jeu utilise un catalogue de films connus livré avec l'appli (d'après [Wikidata](https://www.wikidata.org/)), complété par les fiches que l'appli a déjà lues : il marche dès la première ouverture. Deux acteurs peuvent avoir un autre film en commun, moins connu, qui n'y figure pas. Les acteurs présents dans un seul film ne sont pas proposés, puisqu'ils ne mènent nulle part.

### Mon profil

<img src="docs/captures/mon-profil.png" width="900" alt="Profil de cinéphile et ses sept traits">

Ton profil de cinéphile, tiré de tout ton historique : « Globe-trotter », « Œil sévère », « Âme nostalgique »… L'appli mesure sept traits (sévérité, écart avec le public, âge des films, pays, popularité, durée, fidélité aux cinéastes) et retient le plus marqué. Les chiffres de chaque trait sont affichés, et le profil se télécharge ou se partage en image. Les repères qui séparent les profils sont choisis par l'appli : c'est un jeu, pas une science. Il faut au moins 15 films.

### Ce soir, on regarde quoi ?

<img src="docs/captures/ce-soir.png" width="900" alt="Ce soir : choix de la durée, de l'envie et de l'époque, puis trois films proposés">

Choisis une **durée**, une **envie** (rire, frissonner, action, être ému, m'évader, réfléchir) et une **époque** : l'appli propose **trois films que tu n'as pas vus**, en favorisant ta watchlist et ceux que tu devrais aimer le plus. **🎲 Trois autres** en tire de nouveaux.

Les envies sont déduites des genres et des thèmes de Letterboxd. Si trop peu de films correspondent, l'appli élargit l'époque puis la durée, et te le dit. Elle pioche dans ta watchlist et dans les films trouvés par *Pour toi ✦* : lance une recherche là-bas pour avoir plus de choix.

### Ma watchlist

<img src="docs/captures/watchlist.png" width="900" alt="Ma watchlist triée par note prévue, avec le temps d'attente de chaque film">

Tous les films de ta watchlist que tu n'as pas encore vus, triés par **note prévue pour toi**, **temps d'attente**, ajout récent, durée ou note du public, avec un filtre par genre et par durée. L'appli signale ceux qui **attendent depuis plus de 6 mois**, et lequel ne plus repousser.

La watchlist vient de ton export Letterboxd : pour y voir tes derniers ajouts, importe un nouvel export.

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
  <img src="docs/captures/quiz-image.png" width="900" alt="Question du quiz avec une image tirée du film">
</p>
<p>
  <img src="docs/captures/quiz-acteurs.png" width="900" alt="Question du quiz avec les acteurs du film, du moins connu au plus connu">
</p>
<p>
  <img src="docs/captures/quiz.png" width="445" alt="Question du quiz avec une affiche floutée">
  <img src="docs/captures/quiz-answer.png" width="445" alt="Réponse du quiz">
</p>

Devine le film en 10 questions, avec 4 propositions à chaque fois. Avec l'indice **image du film**, la partie est **sans fin** : tu as droit à une erreur, la deuxième termine la partie (un temps écoulé compte comme une erreur).

- **Type d'indice :**
  - **affiche** floutée, qui devient de plus en plus nette ;
  - **image du film** : une image tirée du film, sans titre ni affiche ;
  - **résumé**, avec les mots du titre cachés ;
  - **acteurs** : six noms qui apparaissent un à un, du moins connu à la tête d'affiche ;
  - **mélange** des quatre.
- **Films utilisés :** **tous** (les 8 800 films du catalogue livré avec l'appli, des classiques aux plus rares), Top 100, Top 500, **populaires** (près de 900 films vus par plus d'un million de membres de Letterboxd, bien notés ou non) ou **tes propres films vus**. La liste des films populaires est [tenue à jour par @alexanderh](https://letterboxd.com/alexanderh/list/letterboxd-one-million-watched-club/) sur Letterboxd, et relue une fois par mois.
- **Points :** chaque question rapporte jusqu'à 100 points, et un peu moins à mesure que les secondes passent (20 secondes par question).
- **Indice :** affiche le réalisateur, mais divise les points de la question par deux.
- **Difficulté :** avec **tous** les films, choisis **facile** (les 1 200 plus connus), **moyen**, **difficile** (peu connus) ou **mélangé**. Les mauvaises réponses sont des films de la même époque que la bonne.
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

**En story animée :** le bouton **▶ Lancer la story** raconte ton année en plein écran, avec jusqu'à 10 écrans animés qui s'enchaînent tout seuls : tes chiffres, ton premier film, ton mois record, ton cinéaste, ton plus gros désaccord avec le public, ton profil de l'année, les finalistes, puis ton film de l'année et ton palmarès.

<img src="docs/captures/story.png" width="900" alt="Les dix écrans de la story de l'année">

- **Touche la droite ou la gauche** de l'écran pour avancer ou revenir (au clavier : **←** et **→**, **Espace** pour la pause, **Échap** pour fermer).
- **⬇ Cette image** enregistre ou partage l'écran affiché, au format 9:16 (1080 × 1920).
- Un écran sans matière (pas de cinéaste vu deux fois, pas de palmarès…) est simplement sauté.

### Mon palmarès

<p>
  <img src="docs/captures/palmares.png" width="560" alt="Vote : cinq nommés par catégorie">
  <img src="docs/captures/palmares-image.png" width="330" alt="Image du palmarès, prête à partager">
</p>

Ta cérémonie personnelle. Pour chaque année, l'appli tire jusqu'à cinq nommés de tes notes dans sept catégories, et **c'est toi qui votes** :
- 🏆 film de l'année, 🎁 plus belle surprise, 🎈 plus grosse déception ;
- 📼 meilleure découverte du passé (plus de 20 ans, vue pour la première fois), 💎 pépite méconnue ;
- 🎥 cinéaste et 🎭 interprète de l'année (au moins 2 films notés dans l'année).

Une catégorie n'apparaît que si elle a au moins deux nommés. Touche à nouveau ton choix pour l'annuler. Ton palmarès se télécharge ou se partage en image, et ton film de l'année est repris dans *Mon année* et dans la story.

### Défi Top 500

<p>
  <img src="docs/captures/defi-top500.png" width="900" alt="Défi Top 500 : progression, badges par décennie et mosaïque des 500 films">
</p>

Combien de films du **Top 500 officiel de Letterboxd** as-tu vus ?
- **Ta progression** sur le Top 10, 50, 100, 250 et 500, et ce qu'il te manque pour la médaille suivante.
- **Des badges par décennie** : 🥉 à 25 % des films de la décennie vus, 🥈 à 50 %, 🥇 à 75 %, 🏆 à 100 %.
- **La mosaïque des 500** : une case par film, du n° 1 au n° 500. Les films vus sont en vert, ceux de ta watchlist encadrés en bleu. Survole une case pour voir le titre ; clique pour ouvrir la fiche.
- **Les films à voir pour ta prochaine médaille** (ta watchlist d'abord), les mieux classés que tu n'as pas encore vus, et un bouton pour laisser la roue choisir.

### Sorties à venir

Un **calendrier des prochaines sorties** (rubrique *Découvrir*), mois par mois, sur un an : les films dont la date de sortie est connue au jour près, avec leur affiche. **Seulement des films nouveaux :** un film déjà sorti quelque part avant le mois en cours, même en festival, n'y figure pas, même s'il sort plus tard dans un autre pays.

- **Un clic sur un film l'ajoute à « Mes sorties attendues »**, avec sa date ; un second clic l'en retire. La liste, à côté du calendrier, est triée par date et dit combien de jours il reste (« demain », « dans 12 jours »…). Un clic sur un film de la liste ouvre sa [fiche](#fiche-film).
- **France d'abord / Première sortie :** quand la date de sortie en France est connue, c'est elle qui est affichée ; sinon, la première sortie. Les autres dates apparaissent au survol.
- Si la date d'un film attendu change, la liste se met à jour et le signale. Les films de ta watchlist sont repérés dans le calendrier.
- Les sorties attendues suivent le [transfert PC ↔ téléphone](#passer-du-pc-au-téléphone) et les sauvegardes.

Les dates viennent de [Wikidata](https://www.wikidata.org/) (gratuit, sans compte), relues une fois par jour ; **↻ actualiser** force la mise à jour. Wikidata est rempli par des bénévoles : un film peut manquer, surtout les petites sorties, et une date peut changer.

### Tes sagas

Les séries de films dont tu as vu au moins un film (Le Seigneur des anneaux, Dune, Fast and Furious, les phases Marvel…), dans l'ordre de sortie.

- **Ta progression** : films vus sur films sortis, avec ta note pour chacun et ta moyenne sur la saga.
- **Le prochain à voir**, mis en avant ; un clic ouvre sa fiche. Les films de ta watchlist sont signalés.
- **Les suites annoncées**, avec leur date quand elle est connue.
- **En cours / Terminées / Toutes** : les sagas presque finies passent devant.

Les séries viennent de [Wikidata](https://www.wikidata.org/), relues quand tu as vu de nouveaux films (ou une fois par semaine). Sont laissés de côté les courts métrages, les versions longues et les très grandes collections (plus de 40 films).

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

Tes réalisateurs et acteurs les plus vus, les réalisateurs que tu notes le mieux, et les studios de production. **Tous les rôles comptent**, petits rôles, caméos et voix compris, comme sur Letterboxd : un acteur vu dans 7 de tes films compte 7, même s'il n'était pas en tête d'affiche.

**Fiche cinéaste / acteur :** clique sur un nom dans les graphiques ou dans le classement, ou cherche n'importe quel réalisateur ou acteur, même absent de tes films (accents oubliés et petites fautes acceptés). La fiche montre sa filmographie (d'après Letterboxd, ou [Wikidata](https://www.wikidata.org/) quand Letterboxd n'ouvre pas ces pages aux applications) :
- combien de ses films tu as vus, et ta note moyenne ;
- **ce qu'il te reste à voir**, classé du plus prometteur au moins prometteur, avec la note que tu mettrais probablement (le même calcul que l'onglet *Pour toi*) et les films de ta watchlist signalés ;
- **ce que tu as déjà vu**, avec tes notes.

La première ouverture d'une fiche prend quelques secondes, le temps de lire les fiches des films sur Letterboxd. Ensuite, c'est instantané.

### Monde & époques

<img src="docs/captures/world.png" width="900" alt="Pays, langues, décennies et durées">

**Carte du monde :** les pays se colorent selon le nombre de films vus. Clique sur un pays (ou choisis-le dans la liste) pour voir tes films et ceux qui devraient te plaire parmi tes recommandations et ta watchlist. **🎲 Un pays jamais vu** en tire un au hasard. La carte fonctionne hors ligne.

Pays de production, langues, décennies de sortie, répartition par durée, et les extrêmes : film le plus long, le plus court, le plus ancien…

### Fiche film

Clique sur n'importe quel film dans l'appli (journal, classement, recommandations, roue, amis, fiches…) : sa fiche s'ouvre, avec tout ce que l'appli sait de toi et de ce film.

**Chercher un film :** la barre de recherche en haut de l'appli trouve n'importe quel film, vu ou non, et ouvre sa fiche avec **la note que tu lui mettrais probablement**. Tes films, ta watchlist et les 8 800 films du catalogue de l'appli s'affichent dès la première lettre, avec ta note ou la note prédite. Après une courte pause de frappe, les autres films sont cherchés en ligne, en français comme en anglais (« le voyage de chihiro » trouve *Spirited Away*). Ajoute l'année pour départager les remakes (« dune 2021 »). Raccourcis : **/** ou **Ctrl+K** pour aller à la recherche, **↑ ↓** pour choisir, **Entrée** pour ouvrir, **Échap** pour fermer.

- **Le film :** affiche, réalisateur, durée, pays, langue, genres, résumé, note du public et rang dans le Top 500.
- **Toi :** ta note, ♥, watchlist, **chacun de tes visionnages** avec sa note, les revisionnages et ta critique, et sa **place dans *Mon classement***. Pour un film que tu n'as pas vu, la note que tu lui mettrais probablement.
- **Tes amis :** la note de chacun de ceux qui l'ont vu.
- **La distribution complète.** Les acteurs que tu as déjà vus dans d'autres films sont signalés, avec leur nombre de films. Un clic sur un nom ouvre sa fiche cinéaste / acteur.
- **Des films similaires**, qui ouvrent leur propre fiche.

Pour aller directement sur la page Letterboxd : **Voir sur Letterboxd** dans la fiche, ou Ctrl+clic (clic du milieu) sur le film.

### Carte à partager

Dans la fiche d'un film que tu as vu, **↗ Partager** crée une image à poster : l'affiche en grand sur un fond tiré de l'affiche, le titre, le réalisateur, ta note en étoiles, ♥ si tu l'as aimé, la date du visionnage et ta critique.

- **Deux formats :** story (9:16) ou post (4:5).
- **Plusieurs visionnages :** choisis celui à montrer (sa date, sa note et sa critique).
- **Avec ou sans ta critique**, au choix (pratique si elle dévoile la fin).
- **Sur le PC :** Enregistrer ou Copier l'image, pour la coller directement. **Sur le téléphone :** le menu de partage (Instagram, WhatsApp, galerie…).

### Journal

<img src="docs/captures/diary.png" width="900" alt="Journal avec recherche">

Ton journal complet, avec une recherche par film, réalisateur ou tag, et pour chaque film ta note à côté de celle du public.

**Vue calendrier** (bouton **Calendrier**) : chaque jour du mois montre l'affiche des films vus ce jour-là, avec ta note. Un clic ouvre la fiche du film. Passe d'un mois à l'autre avec les flèches ou la liste des mois (avec leur nombre de films). **Image du mois** crée une image à partager avec toutes les affiches du mois. L'appli retient la vue choisie.

---

### Couleurs

<p>
  <img src="docs/captures/theme-clair.png" width="440" alt="Thème clair">
  <img src="docs/captures/theme-sepia.png" width="440" alt="Thème sépia">
</p>

Menu **⚙ → Couleurs** : **Auto** (suit le réglage clair / sombre de l'appareil), **Sombre**, **Noir** (fond noir pur, économe sur les écrans OLED), **Clair** ou **Sépia**. Les graphiques prennent les couleurs adaptées à chaque fond, et le widget PC suit le même choix. Les images à partager, la story et le widget Android restent sombres.

### Langue

Menu **⚙ → Langue / Language** : **Français** ou **English**. Toute l'appli change de langue : onglets, graphiques, badges, jeux, images à partager, messages d'erreur, ainsi que le widget PC, le widget Android et le rappel de la série. Les dates et les nombres suivent aussi la langue (« 5 janv. 2024 » / « Jan 5, 2024 », « 3,5 » / « 3.5 »).

Au premier lancement, l'appli prend la langue de l'appareil : français s'il est réglé en français, anglais sinon. Le choix est ensuite gardé. Les titres des films restent ceux de Letterboxd.

### État des sources

<img src="docs/captures/sources.png" width="900" alt="État des sources : chaque page lue par l'appli, et si elle fonctionne">

L'appli lit des pages de Letterboxd et de Wikidata, qui peuvent fermer ou changer. Menu **⚙ → État des sources…** : chaque source y est testée, avec ce à quoi elle sert et son état (fonctionne, accès refusé, en panne, page modifiée, injoignable).

La vérification se fait aussi toute seule, une fois par jour environ. En cas de problème, un **bandeau** en haut de l'appli dit ce qui ne marche plus et quelles pages sont touchées ; l'appli revérifie alors toutes les heures, tant qu'elle est ouverte.

---

## Passer du PC au téléphone

Les données du PC et du téléphone sont séparées. Pour les retrouver sur l'autre appareil sans tout réimporter :

1. Sur l'appareil qui a tes données : **⚙ → Envoyer mes données vers un autre appareil…**
   - sur PC, un fichier `letterboxd-stats-transfert-….lbxs` est enregistré dans *Téléchargements* ;
   - sur Android, le menu de partage s'ouvre : envoie-le-toi par Drive, mail, Messages…
2. Récupère ce fichier sur l'autre appareil.
3. Ouvre l'appli : **⚙ → Recevoir des données d'un autre appareil…** et choisis le fichier. Sur une appli neuve, le lien **Recevoir le fichier de transfert** est en bas de l'écran de connexion.

Le fichier contient ton journal, les fiches des films déjà récupérées, tes amis, tes duels, ton palmarès, tes records du quiz, tes parties de *Relie les acteurs*, tes sorties attendues et tes films masqués. **Les données sont fusionnées, pas écrasées :** l'import le plus récent sert de base, et ce que l'autre appareil a en plus (synchros RSS, films, duels) est ajouté. Tu peux donc faire le transfert dans les deux sens.

---

## Sauvegardes automatiques

Chaque jour où tes données ont changé, l'appli en fait une copie toute seule : journal, fiches des films, amis, duels, palmarès, records et badges. Les **10 dernières** sont gardées.

- **Les voir, en restaurer une ou en faire une tout de suite :** menu **⚙ → Sauvegardes automatiques…** Restaurer ajoute le contenu de la sauvegarde à tes données actuelles, sans rien supprimer.
- **Si l'appli est vide**, l'écran de connexion propose de restaurer une sauvegarde, s'il y en a une sur l'appareil.
- **Sur PC**, elles sont dans le dossier `sauvegardes`, à côté de tes données.
- **Sur Android**, elles sont dans **Documents/Letterboxd Stats** et restent là même si tu désinstalles l'appli. Après une réinstallation, l'appli ne les voit plus dans sa liste : utilise **Recevoir le fichier de transfert** sur l'écran de connexion et choisis la plus récente. (Sur les anciennes versions d'Android, elles sont dans la mémoire de l'appli et disparaissent avec elle.)

Ces copies restent sur l'appareil. Pour te protéger d'une panne ou d'une perte, garde aussi de temps en temps un fichier ailleurs, avec **⚙ → Envoyer mes données vers un autre appareil…**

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

## Hors ligne

Sans réseau (au cinéma, dans le train…), l'appli reste utilisable : **tes stats, ton journal, ta watchlist, tes sorties attendues et les fiches des films déjà lues** sont sur ton appareil. Une barre en bas de l'écran le signale, et la synchro reprend toute seule au retour du réseau.

- **Les affiches** de tes films vus, de ta watchlist et de tes sorties attendues sont gardées sur l'appareil, en petite taille (environ 30 Ko chacune, 1 500 au plus). L'appli les met à jour toute seule, en arrière-plan, quand la liste change. **⚙ → Hors ligne…** montre combien sont gardées et la place prise.
- **La recherche** se limite à tes films et au catalogue de l'appli.
- **Il faut le réseau** pour synchroniser, ouvrir la fiche d'un film jamais lu, et pour les jeux qui lisent Letterboxd.
- **La web app** s'ouvre aussi sans réseau, une fois ouverte une première fois avec (iPhone : depuis l'icône de l'écran d'accueil).

---

## Confidentialité

- **Tout reste sur ton PC**, dans `%LOCALAPPDATA%\Letterboxd Stats` avec l'exe, ou dans le dossier `data/` du projet en version « dossier » :
  - `library.json` : ton journal et tes notes ;
  - `films.json` : les fiches des films gardées en mémoire ;
  - `reco.json` : les recommandations ;
  - `top500.json` et `popular.json` : les listes du Top 500 et des films populaires ;
  - `sauvegardes/` : les 10 dernières sauvegardes automatiques ;
  - `affiches/` : les affiches gardées pour le hors ligne ;
  - `window-profile/` : le profil de la fenêtre de l'application.
- **Le dossier `data/` est exclu de git** (version « dossier ») par le fichier `.gitignore` : il ne part jamais sur GitHub.
- **L'application contacte Letterboxd**, pour lire des pages publiques (fiches films, flux RSS, listes), et son serveur d'images pour les affiches. Pour les filmographies et la recherche de films, elle interroge aussi **Wikidata** (la base ouverte de Wikipédia) : elle n'envoie que le nom du cinéaste ou de l'acteur et quelques titres de ses films, ou le titre tapé dans la barre de recherche. L'exe et l'appli Android interrogent aussi GitHub pour savoir si une nouvelle version existe : ils n'y envoient aucune donnée.
- **L'appli se présente pour ce qu'elle est** : ses demandes à Letterboxd et à Wikidata portent le nom `LetterboxdStats` et l'adresse de ce dépôt, et elle n'en envoie que deux à la fois.
- **Dans l'appli**, le menu **⚙ → À propos et confidentialité** résume tout cela.
- **Le serveur local n'écoute que sur `127.0.0.1`.** Il refuse les requêtes envoyées par d'autres sites.
- **Pour tout effacer :** menu **⚙ → Déconnecter / effacer mes données**. L'appli demande ensuite si tu veux aussi effacer les sauvegardes automatiques. Ton compte Letterboxd, lui, n'est jamais modifié : l'application ne fait que lire.

---

## Dépannage

| Problème | Solution |
|---|---|
| Rien ne se passe au double-clic | Avec l’exe : regarde si une fenêtre Letterboxd Stats est déjà ouverte derrière les autres. En version « dossier » : vérifie que Node.js est installé : tape `node -v` dans un terminal. Il faut la version 18 ou plus. |
| Un bouton ne répond pas après une mise à jour | Ferme la fenêtre et relance le raccourci. L'ancienne version du serveur est remplacée automatiquement. |
| Des films n'ont pas de genre, d'affiche… | Letterboxd limite parfois le nombre de requêtes. Passe par le menu **⚙ → Relancer l'enrichissement des films**. |
| Seulement 50 films | Tu es connecté par pseudo (RSS). Importe ton export ZIP depuis le menu **⚙** pour avoir tout ton historique. |
| Une page reste vide ou ne se met plus à jour | Regarde **⚙ → État des sources…** : si une source est en panne ou fermée, c'est indiqué là. |
| Le port 4178 est déjà pris | Lance le serveur sur un autre port : `$env:PORT=4180; node server.mjs --app` |

---

## Pour les développeurs

```powershell
npm run dev      # serveur sans fenêtre : ouvre http://localhost:4178 dans ton navigateur
npm start        # serveur + fenêtre d'application (comme le raccourci)
npm run build:exe   # fabrique dist/Letterboxd Stats.exe (Node + serveur + interface en un seul fichier)
```

**Exe Windows :** `tools/build-exe.mjs` regroupe le serveur et le cœur en un script (esbuild), embarque `public/` et `lib/` comme ressources, puis les injecte dans une copie de `node.exe` (« application exécutable unique » de Node, avec postject ; icône posée par rcedit). L'exe est construit par GitHub Actions à chaque envoi sur `main` (`.github/workflows/windows.yml`). Lancé avec `--server`, il démarre sans ouvrir de fenêtre. Le workflow publie aussi `version.json` : l’exe le compare à son propre numéro (fixé à la construction), télécharge la nouvelle version, renomme l’exe en cours en `.old` (Windows permet de renommer un exe lancé, pas de le remplacer), met le nouveau à sa place et le relance avec `--updated` ; le nouveau arrête l’ancien, reprend le port, et la fenêtre se recharge.

**Appli Android :** elle est construite par GitHub Actions à chaque envoi sur `main` (voir l'onglet *Actions* du dépôt). Pour la construire sur ton PC, il faut Android Studio, puis :

```powershell
npm install
npm run build:www
npx cap add android      # une seule fois
npx cap sync android
node tools/add-android-widget.mjs   # ajoute le widget d'écran d'accueil
npx cap open android     # ouvre le projet dans Android Studio
```

**Web app :** `npm run build:web` fabrique le site dans `web/dist/` : la même interface et le même cœur que l'appli Android (`native.mjs` en mode `LBX_WEB`), dont le réseau passe par le relais `web/functions/relay.js`. Pour l'essayer sur ton PC avec le relais : `cd web` puis `npx wrangler pages dev dist`. `npm run deploy:web` la met en ligne sur le projet Cloudflare Pages `letterboxd-stats` (après `npx wrangler login`). Pour que GitHub le fasse à chaque envoi sur `main`, ajoute dans *Settings → Secrets and variables → Actions* les secrets `CLOUDFLARE_API_TOKEN` (un jeton Cloudflare avec le droit *Cloudflare Pages : Edit*) et `CLOUDFLARE_ACCOUNT_ID`.

Pour tester l'interface en mode « téléphone » dans un navigateur, ouvre `http://localhost:4178/?native=1` dans un Edge ou un Chrome lancé avec `--disable-web-security` (profil de test uniquement).

Variables d'environnement :
- `PORT` : port d'écoute (4178 par défaut) ;
- `LBX_DATA` : dossier de données (`data/` par défaut, `%LOCALAPPDATA%\Letterboxd Stats` pour l'exe). Pratique pour tester sur une copie de tes données ;
- `LBX_UPDATE_URL` : adresse où l'exe cherche `version.json` et la nouvelle version (les Releases GitHub par défaut). Sert à tester la mise à jour.

**Organisation des fichiers**

| Fichier | Rôle |
|---|---|
| `lib/core.mjs` | Le cœur commun PC / Android : import, RSS, récupération des fiches, candidats aux recommandations, Top 500, routes de l'API |
| `lib/parsers.mjs` | Lecture du ZIP (sans bibliothèque externe), du CSV, des pages film, des listes et du RSS |
| `server.mjs` | Serveur PC : branche le cœur sur Node, sert l'interface, ouvre la fenêtre, se ferme tout seul |
| `public/native.mjs` | Appli Android : branche le cœur sur le réseau natif et le stockage du téléphone (sans effet sur PC) |
| `public/boot.js` | Démarrage avant l'affichage (thème, attente du cœur sur Android et web). Aucun script n'est écrit dans les pages : leur politique de sécurité du contenu (CSP) n'autorise que les fichiers de l'appli, les affiches Letterboxd et Wikidata |
| `public/i18n.js` | Langue de l'interface : choix gardé dans `localStorage` (`lbx-lang`), fonction `L('français', 'english')`, et `i18nApply()` qui remplace les textes du HTML par leurs attributs `data-en` / `data-en-*` |
| `public/index.html` · `style.css` · `app.js` | Interface : onglets, graphiques, modèle de recommandation, roue, quiz, image « Mon année », défi Top 500, duels, amis, transfert, thèmes |
| `public/widget.html` · `widget.css` · `widget.js` · `widget-data.js` | Mini-fenêtre widget du PC ; `widget-data.js` prépare aussi les données du widget Android |
| `tools/build-web.mjs` · `web/functions/relay.js` · `.github/workflows/web.yml` | Web app : fabrication du site (`web/dist/`, icônes, manifeste), relais vers Letterboxd (Cloudflare Pages Functions) et mise en ligne automatique |
| `android-widget/` · `tools/add-android-widget.mjs` | Widget d'écran d'accueil Android, mise à jour intégrée et rappel de la série (Java + mises en page), ajoutés au projet Capacitor pendant la construction |
| `public/icons.js` · `public/emoji/` | Images et icônes affichées à la place des emojis : [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) de Microsoft (licence MIT) et icônes maison |
| `public/vendor/chart.umd.min.js` | [Chart.js](https://www.chartjs.org/) 4.4.7 (licence MIT) |
| `tools/make-icon.mjs` | Génère `public/icon.ico` |
| `tools/build-exe.mjs` · `.github/workflows/windows.yml` | Fabrication de l'exe Windows et sa construction automatique sur GitHub |
| `tools/make-casts.mjs` · `public/vendor/casts.json` | Catalogue des jeux : films connus, leurs acteurs et leur niveau de célébrité (Wikidata, CC0) et script qui les génère |
| `tools/make-world-map.mjs` · `public/vendor/world-map.js` | Carte du monde (Natural Earth, domaine public) et script qui la génère |
| `tools/build-www.mjs` | Prépare `www/`, le contenu de l'appli Android (interface + cœur + scripts Capacitor) |
| `tools/make-android-assets.mjs` | Génère l'icône et l'écran de lancement Android (`assets/`) |
| `capacitor.config.json` · `.github/workflows/android.yml` | Configuration de l'appli Android et sa construction automatique sur GitHub |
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
| `GET /api/casts` | Acteurs des films déjà lus (jeu « Relie les acteurs ») |
| `GET /api/health` | Teste chaque source et renvoie son état |
| `GET /api/img?u=…` | Relais des affiches `*.ltrbxd.com`, pour pouvoir exporter l'image « Mon année » |
| `POST /api/reset` | Efface les données importées |
| `POST /api/open` · `POST /api/open-widget` | Ouvre la fenêtre principale ou la mini-fenêtre widget |
| `GET /api/friends` | Amis ajoutés et fiches de leurs films |
| `POST /api/friend/rss` · `POST /api/friend/import` | Ajoute ou met à jour un ami par son pseudo (`{ "username": "…" }`) ou son export ZIP |
| `POST /api/friend/enrich` · `POST /api/friend/remove` | Récupère les fiches de ses coups de cœur · retire un ami (`{ "id": "…" }`) |
| `GET /api/backup` · `POST /api/restore` | Données à transférer · fusion des données reçues d'un autre appareil |
| `GET /api/backups` · `POST /api/backups?name=…` | Liste des sauvegardes automatiques · en range une nouvelle (PC) |
| `GET /api/backups/file?name=…` · `POST /api/backups/clear` | Lit une sauvegarde · les efface toutes (PC) |
| `GET /api/prefs` · `POST /api/prefs` | Préférences partagées entre la fenêtre et le widget PC (thème) |

---

## Limites connues

- **Android :** l'appli s'installe à partir du fichier APK, pas depuis le Play Store. Les requêtes vers Letterboxd partent du téléphone : si Letterboxd bloque un jour ce type d'accès, les fiches films ne se chargeront plus.
- **Films marqués « vus » sans entrée de journal :** le flux RSS ne contient que le journal. Un film que tu marques comme vu sur Letterboxd sans le noter dans ton journal n'apparaît dans l'appli qu'à ton prochain export ZIP. Les compteurs (par exemple « 7 films avec cet acteur ») peuvent donc avoir un film de moins que sur Letterboxd d'ici là.
- **Amis par pseudo :** Letterboxd ne laisse lire que le flux RSS public (les 50 dernières entrées du journal). Pour comparer tout l'historique d'un ami, il faut son export ZIP.
- **Transfert PC ↔ téléphone :** il se fait par fichier, à la demande ; il n'y a pas de synchronisation automatique.
- **Les résumés sont en anglais :** ce sont ceux de Letterboxd, qui n'a pas de version française.
- **Pas de lecture directe du journal en ligne :** les pages de journal de Letterboxd sont protégées contre les robots. L'export ZIP et le flux RSS sont les seules sources fiables.
- **Le premier quiz sur le Top 500 peut être un peu lent** (une à deux secondes par film), le temps de récupérer les fiches. Ensuite, c'est instantané.
- **En mode « Résumé » du quiz, seuls les mots du titre sont cachés.** Un nom de personnage peut donc trahir le film.

---

<sub>Projet personnel, non affilié à Letterboxd. Les données des films, les affiches et les listes proviennent de [letterboxd.com](https://letterboxd.com). Images des badges : [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) © Microsoft, licence MIT.</sub>
