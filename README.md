# Takt : quelle IA pour quelle tâche ?

![Takt : « Quelle IA pour quelle tâche ? Des notes, avec leurs raisons. » Pour débutants et utilisateurs exigeants. Extrait de la fiche Claude Fable 5.2, notes sur 5 : Lead 5, UI & Systèmes 4, Chirurgiens 4, Data & Éclaireurs 3, Auditeurs 3.](./public/og-image.png)

**Takt est un catalogue gratuit, en français, des modèles d’IA qui écrivent du code** (Claude, GPT, Gemini, Kimi, Grok…). Chaque modèle y est noté de 1 à 5 sur 7 rôles, comme diriger un chantier, corriger un bug ou relire du code. La fiche du modèle explique chacune de ses notes.

Une fois votre choix fait, Takt prépare les fichiers qui disent à vos agents (des IA qui agissent dans votre projet) qui fait quoi et selon quelles règles.

**[Ouvrir Takt](https://takt-rose.vercel.app)** · [Code source](https://github.com/kokatrix-wq/takt)

## Par où commencer

| Vous voulez… | Commencez par |
|---|---|
| Lancer un projet sans connaître les modèles | [Donner Takt à mon IA](#donner-takt-à-mon-ia) : une phrase à coller |
| Choisir ou comparer des modèles, preuves à l’appui | Le [Répertoire](https://takt-rose.vercel.app/) |
| Régler vous-même vos agents et vos fichiers | Le [Configurateur](https://takt-rose.vercel.app/configurateur) |
| Savoir d’où viennent les notes | La page [Notation](https://takt-rose.vercel.app/notation) |

## Donner Takt à mon IA

Copiez cette phrase dans Claude Code, Codex, Antigravity, votre orchestrateur (un outil qui fait travailler plusieurs agents ensemble) ou votre chat. Décrivez votre projet à la fin :

```text
Lis https://takt-rose.vercel.app/agent.md en entier et suis cette méthode pour lancer mon projet : [décrivez-le en une phrase]
```

La méthode demande à votre IA de :

1. vous poser en un seul message les questions qui manquent : projet, outil, abonnements, taille ;
2. choisir un pack, c’est-à-dire un ensemble de guides déjà prêts ;
3. vous montrer ce qu’elle veut ajouter et attendre votre accord avant d’écrire dans le projet.

Vous ne savez pas quoi répondre ? La méthode prévoit un choix par défaut. Si votre IA n’ouvre pas les liens, le bouton **Donner à mon IA** du site copie aussi la méthode entière.

Les packs prêts couvrent les abonnements Claude, ChatGPT (Codex) et Google (Antigravity). Pour les autres, passez par le Configurateur.

**Votre projet a déjà des guides Takt ?** Sur le site, cliquez sur **Donner à mon IA** puis **Mettre à jour mes guides**, ou copiez cette phrase :

```text
Lis https://takt-rose.vercel.app/mise-a-jour.md en entier et suis cette méthode pour mettre à jour les guides Takt de ce projet.
```

Votre IA compare vos guides au catalogue, propose seulement les lignes à changer et attend votre accord. Vos règles et vos ajouts restent en place.

**Vous êtes un LLM ?** Lisez <https://takt-rose.vercel.app/agent.md> : la méthode complète et les adresses des packs y sont. Pour les données seules : <https://takt-rose.vercel.app/catalog.json> (notes par rôle, prix, contexte, bugs ouverts de chaque modèle), ou une fiche complète en Markdown à `/modeles/<id>.md`.

## Ce qui rend Takt différent

- **Une note par rôle, pas de note globale.** Un modèle peut être bon pour corriger un bug et mauvais pour diriger un chantier.
- **Un calcul public.** Les mesures, les seuils, les bonus et les malus de chaque rôle sont écrits sur la page Notation, avec un exemple complet et les limites de la méthode. Toutes les notes sortent de ce calcul : aucune n’est fixée à la main.
- **Une revue croisée des notes.** Pour chaque modèle revu, la fiche est confrontée à un dossier de recherche approfondi et aux grilles publiées. Les écarts sont relevés, puis le propriétaire de Takt tranche ce qui entre dans la fiche. Ce travail avance modèle par modèle : tous ne sont pas encore passés par là.
- **Les chiffres de l’éditeur à part.** Les mesures faites par des tiers et celles publiées par le fabricant du modèle sont dans deux blocs séparés. Dans la méthode, un chiffre d’éditeur n’entre jamais dans une note.
- **Les trous restent visibles.** Quand une donnée manque, la fiche affiche « Non documenté ». Quand aucun test ne couvre un rôle, la note est remplacée par « n.m. » (non mesuré).
- **Les bugs connus sont suivis.** Chaque bug a son état, son contournement quand il existe, sa date de vérification et un lien vers son signalement sur GitHub.
- **Le code est relu par une autre IA.** Les guides pour orchestrateur confient la relecture à un modèle d’un autre outil et d’un autre fournisseur que l’auteur. Si vos abonnements ne le permettent pas, Takt le signale et demande une relecture humaine.

**Vos données :** pas de compte, pas de clé API, pas de serveur applicatif. Le code de Takt ne contient aucun outil de mesure d’audience et n’enregistre rien dans votre navigateur. Pour garder une configuration, copiez son lien ou exportez-la. Le site est hébergé par Vercel, qui reçoit les demandes de pages comme tout hébergeur. Si vous donnez Takt à votre IA, votre projet reste soumis aux règles de cette IA.

---

## Ce que vous pouvez faire avec Takt

### 1. Répertoire (page d’accueil)

Le Répertoire s’ouvre sur les **Modèles** (`/`). Il contient aussi les **Orchestrateurs** (`/orchestrateurs`) et les **Dossiers de fond**.

- **Catalogue** : tous les modèles documentés, en cartes ou en tableau, avec recherche, tri et filtres combinables : fournisseur, harnais (l’outil qui fait tourner le modèle, comme Claude Code ou Codex), famille de tâches, statut, contexte (la quantité de texte que le modèle peut lire), bugs ouverts, effort (le réglage de réflexion) et capacités. Le nombre de modèles n’est pas limité : chaque nouveau modèle étudié rejoint la liste. Ceux qui attendent leur étude sont listés à part, sans fiche détaillée.
- **Fiche de modèle** : une page entière par modèle, avec sa propre adresse (`/modeles/<id>`) et 7 onglets : Essentiel, Notes, Mesures, Coûts et limites, Bugs, Sources, Tout afficher. L’onglet Sources contient aussi une règle prête à copier dans vos guides.
- **Comparateur** : 2 ou 3 modèles côte à côte, au choix ou par un duel déjà préparé.
- **Assistant de choix** : indiquez la tâche. Takt propose un modèle, une alternative, l’effort conseillé et, si possible, un relecteur d’un autre outil et d’un autre fournisseur.
- **Orchestrateurs** : une fiche pour chacun des 8 outils suivis (Traycer, Paseo, Agent Orchestrator, T3 Code, Orca, Paradev, Conductor, Gas Town), avec recherche et filtres.
- **Dossiers de fond** :
  - un dossier de recherche long pour chaque modèle déjà étudié en profondeur (`/dossiers/<id>`) ; tous n’en ont pas encore ;
  - 4 rapports généraux (`/rapports/<id>`) ;
  - le registre des pièges et de leurs contournements (`/pieges`) ;
  - la page Notation (`/notation`).

### 2. Configurateur `.md`

Choisissez votre orchestrateur, ou un outil seul (Claude Code, Codex, Antigravity), puis vos abonnements et vos préférences. Les fichiers se mettent à jour pendant que vous réglez.

La **taille du chantier** change les fichiers produits :

| | Chantier simple | Gros chantier |
|---|---|---|
| Guide du Lead (l’agent qui coordonne) | oui | oui (Lead et leads de chantier) |
| `AGENTS.md` ou `CLAUDE.md` | consignes des agents qui exécutent | règles communes à tous les agents |
| Suivi du projet | `HANDOFF.md` | `docs/CHANTIER.md`, `docs/SPEC.md`, `docs/STATE.md` (remplacent `HANDOFF.md`) |
| Réglages par outil | selon vos outils | selon vos outils |

Le résultat s’affiche dans 5 onglets :

- **Résumé** : qui coordonne, quelle tâche va à quel modèle et qui relit.
- **Guide Lead** : le guide de répartition, au nom et à l’emplacement attendus par votre outil (`agent-selection-guide.md`, `LEAD-GUIDE.md`…), en version très courte (**Token-Golf**) ou **Documentée**.
- **SOP Projet** : `AGENTS.md` ou `CLAUDE.md`, prévu pour rester sous 60 lignes. Vous y ajoutez votre stack, vos dossiers clés et vos interdits.
- **`HANDOFF.md`**, pour passer le relais d’une session à l’autre, ou **Chantier** pour un gros chantier.
- **Snippets** : les réglages à copier pour les outils cochés et l’orchestrateur choisi (`.claude/settings.json`, `config.toml` de Codex, règles Antigravity, `opencode.json`…).

Et aussi :

- **Détecteur d’angles morts** : il signale un réglage incompatible, une relecture du code par un autre outil impossible ou l’absence de modèle adapté à une tâche. Trois niveaux : « À corriger », « Points de vigilance », « Pour information ».
- **Santé du fichier** : une jauge indique si un guide devient trop long pour être bien suivi.
- **Télécharger le pack ZIP** : tous les fichiers, avec un `INSTALL.md` qui dit où placer chacun. Les contenus à placer hors du dépôt sont signalés.
- **Donner cette config à mon IA** : une IA ne peut pas lire un lien de configuration. Ce bouton copie donc tous vos fichiers en un seul texte, ou télécharge le ZIP avec une phrase à coller. Le contexte de votre projet n’est copié dans le texte que si vous l’acceptez ; le ZIP, lui, le contient toujours.
- **Partager le lien** : la configuration est écrite dans l’adresse elle-même (`#config=...`). Vous décidez d’y inclure ou non le contexte de votre projet. Vous pouvez aussi l’exporter et l’importer en `.json`.

---

## Comment les notes sont calculées

Chaque rôle a ses propres tests indépendants, les mêmes pour tous les modèles. Une grille aux seuils publics les transforme en note, à l’effort conseillé par la fiche. Selon le rôle, la note vient d’un test principal ou d’une moyenne. Le 5 est réservé au groupe de tête et doit être confirmé par une seconde mesure.

Le prix compte pour moitié en Data & Éclaireurs, et nulle part ailleurs.

À côté de la note, la fiche indique :

- **la confiance** : forte, moyenne ou faible, selon la solidité des preuves ;
- **« Limite avec 4 »**, par exemple, quand la marge d’erreur d’un test pourrait changer la note ;
- **« n.m. »** quand aucun test ne couvre le rôle. Un modèle jamais testé en relecture n’est pas proposé comme relecteur.

| Note | Sens |
|---|---|
| **5** | Premier choix |
| **4** | Solide |
| **3** | Utilisable sur une tâche bornée et vérifiée |
| **2** | Dépannage seulement |
| **1** | À éviter pour ce rôle |

### Ce qu’il faut savoir avant de s’y fier

- **La revue croisée des notes est en cours.** Les modèles revus portent le badge « Revue croisée » dans la liste. Les autres sont « En observation » : leurs notes suivent le même calcul, mais restent provisoires. Un modèle étudié mais pas encore ouvert au public, comme MAI Code 2.1, reste aussi « En observation » (champ `observation` de sa fiche).
- **Aucun contre-audit indépendant n’a encore eu lieu.**
- **Des mesures manquent** pour une partie des modèles, et aucun test commun ne mesure directement la capacité à diriger d’autres agents.
- **Les seuils ont été réglés en regardant les modèles qu’ils notent.** Un bon accord entre les deux ne prouve donc pas que l’échelle est juste.

La liste à jour des modèles revus s’obtient avec le filtre « Statut » du Répertoire. Les limites de la méthode sont sur la page [Notation](https://takt-rose.vercel.app/notation), section « Limites et état d’application » (source : [`src/data/notation.md`](./src/data/notation.md)).

Les mesures sont dans [`research/notation/mesures.json`](./research/notation/mesures.json). `npm run notation` refait le calcul et `npm run notation -- --check` le compare aux fiches.

---

## Architecture & Source Unique de Vérité (SSOT)

Takt est une application **100 % statique** : le navigateur ne fait aucun traitement des données sources. Elles sont préparées à l’avance par des scripts. Les packs destinés aux IA (`/packs/…`, en `.zip` et `.md`), `agent.md`, `mise-a-jour.md`, `llms.txt`, `catalog.json` et les fiches `.md` sont générés à chaque build dans `dist/`, sans être commités ; leur texte vient de `src/agent/` et du même moteur que le Configurateur. Le build écrit aussi une page HTML par adresse du site, avec son titre et son contenu : les fiches et les dossiers se lisent sans JavaScript. Les anciens liens (`#fiche=`, `#dossier=`, `#rapport=`, `#section=`) mènent toujours à la bonne page.

La source de chaque modèle est sa fiche dans `data/models/`. `src/data/models.json` est généré : ne le modifiez pas à la main.

```text
data/models/<éditeur>/<id>.json    modèles documentés (source)
data/backlog/<éditeur>/<id>.json   modèles en attente d’étude (source)
   └── npm run build:catalog (scripts/compile-catalog.mjs)
        ├── src/data/models.json        (généré, validé Zod)
        ├── src/data/catalog-meta.json  (généré)
        └── research/registry.json      (champs dérivés mis à jour)

sources/raw/*.zip
   └── npm run ingest (scripts/ingest-gdocs-zip.mjs)
        ├── sources/clean/<id>.md
        ├── src/data/reports/<id>.md + manifest.json
        └── public/reports/<id>/*.png

sources/raw/modeles/<id>.zip
   └── npm run ingest:model -- <id> [<zip>] --date=AAAA-MM-JJ (scripts/ingest-model-zip.mjs)
        ├── sources/clean/modeles/<id>.md
        ├── src/data/model-reports/<id>.md + manifest.json
        └── public/reports/modeles/<id>/*

src/data/
   ├── orchestrators.json  (8 orchestrateurs A2A — validé Zod)
   ├── standalone.json     (Claude Code, Codex et Antigravity sans orchestrateur — validé Zod)
   └── governance.json     (5 familles pérennes, seuils & registre — validé Zod)

research/
   ├── registry.json  (état suivi par le radar)
   └── delta.json     (dernier résultat du radar)
```

## Ajouter un dossier de modèle

Chaque dossier de modèle vient d’un export Google Docs au format ZIP (un fichier `.html` et un dossier `images/`).

### Commande

```bash
npm run ingest:model -- <model-id> "<chemin-du-zip>" --date=AAAA-MM-JJ
```

- `<model-id>` doit exister dans `data/models/` ou `data/backlog/`.
- `--date` indique la date de la recherche. Elle est obligatoire pour un nouveau dossier et ne peut pas être dans le futur.
- Le ZIP source est copié dans `sources/raw/modeles/<model-id>.zip`. Son nom d’origine peut contenir des espaces ou des accents.
- Le script génère `sources/clean/modeles/<model-id>.md`, `src/data/model-reports/<model-id>.md`, `src/data/model-reports/manifest.json` et `public/reports/modeles/<model-id>/`. Si une étape échoue, rien n’est écrit.
- Pour ré-ingérer un dossier déjà archivé, omettez le chemin du ZIP (et `--date` pour conserver la date existante) : `npm run ingest:model -- <model-id>`.

### Marche à suivre après une recherche

1. Dans Google Docs, exportez le document via **Fichier > Télécharger > Page Web (.html, compressé)**.
2. Lancez `npm run ingest:model -- <model-id> "<chemin-du-zip>" --date=AAAA-MM-JJ`.
3. Vérifiez le rendu local avec `npm run dev` (menu **Dossiers de fond > Modèles étudiés**, ou adresse `/dossiers/<model-id>`).
4. Contrôlez avec `npm run lint`, `npm run typecheck`, `npm run test` et `npm run build`.
5. Si le modèle est encore dans `data/backlog/`, créez sa fiche dans `data/models/`, retirez l’ancienne, passez son entrée de `research/registry.json` à `"tier": "documented"` et ajoutez ses mesures dans `research/notation/mesures.json`. Il rejoint alors la liste principale.
6. Committez les fichiers générés avec le ZIP archivé dans `sources/raw/modeles/<model-id>.zip`.

### Corriger des prix transformés en images

L’export Google Docs transforme parfois « $8/$40 » en petite image. L’import le signale par `[ATTENTION]`. Pour corriger, créez `sources/raw/modeles/<model-id>.corrections.json` avec le SHA-256 de chaque image et son texte (exemple : `claude-fable-5-2.corrections.json`), puis relancez l’import. Le fichier est relu à chaque import.

### Corriger une erreur dans un dossier

Ne modifiez pas le fichier `.md` : le prochain import écraserait la correction. Ajoutez-la dans le même fichier `<model-id>.corrections.json`, sous `textCorrections`, avec `avant` (le passage exact, présent une seule fois), `apres` et `source` (la page qui prouve la correction), puis relancez l’import (exemple : `mai-code-2.1.corrections.json`). L’import s’arrête si un passage est introuvable ou présent plusieurs fois. Le ZIP d’origine n’est jamais modifié.

`npm run ingest` reste dédié aux 4 rapports globaux et ne touche pas aux dossiers de modèles.

## Maintenance

Un radar passe chaque **lundi à 7 h UTC** (GitHub Actions). Il met à jour l’issue « Takt Radar — Delta hebdomadaire » et, quand il y a quelque chose à traiter, ajoute un commentaire qui mentionne le propriétaire du dépôt. Il ne modifie pas le dépôt et ne met pas le site à jour.

Pour traiter ce qu’il signale, en 5 étapes :

1. `npm run radar` : recalcule la liste chez vous.
2. `npm run factory:plan` : prépare un brief par modèle à revérifier.
3. Des agents traitent les briefs, chacun dans son propre worktree git. Rien ne les lance automatiquement.
4. `npm run build:catalog`, puis `node scripts/changelog.mjs HEAD` (avant le commit, ou avec la référence précédente après un merge) pour mettre à jour le journal des nouveautés (`src/data/changelog.json` et `src/data/changelog-latest.json`).
5. `npm run lint`, `npm run typecheck`, `npm run test` et `npm run build`.
6. Relisez, puis publiez (commit et push, avec `research/registry.json` et les fichiers de journal).

Lancez aussi `node scripts/changelog.mjs <réf-git>` après toute mise à jour manuelle d’une fiche de `data/models/` (nouveau modèle, note modifiée, bug passé à `fixed`, changement de statut) ou après l’ajout d’un modèle dans `data/backlog/`. Relancé sans nouveau changement, le script n’ajoute rien. Pour reconstruire un historique commit par commit, utilisez `node scripts/changelog.mjs --depuis <réf-git>`. Le build ne lit pas Git : les fichiers JSON du journal doivent être commités.

Pour programmer la revue d’un modèle en attente d’étude, ajoutez `"reviewAt": "AAAA-MM-JJ"` à son entrée dans `research/registry.json` : le radar le signale à partir de cette date, jusqu’à ce que vous la retiriez ou la repoussiez.

Lancez l’étape 2 juste après la première : un second `npm run radar` avant publication ne signale plus les nouveaux modèles, les nouvelles versions ni les changements de prix.

Restent des décisions humaines :

- le statut d’un modèle à la revue J+7 ;
- la mise à jour ou le retrait d’une règle ou d’un piège suivi ;
- le choix des nouveaux modèles à étudier ;
- la suite à donner à une nouvelle version d’un harnais ;
- l’acceptation des écarts signalés par un agent ;
- la demande d’un contre-audit ;
- la publication.

Le détail des commandes, des options et des erreurs est dans [`docs/AUTOMATION-OPTION-D.md`](./docs/AUTOMATION-OPTION-D.md).

## Développement local

Il faut Node.js 22.18 ou plus récent.

```bash
npm install
npm run dev            # Serveur de développement Vite
npm run lint           # Contrôle ESLint
npm run typecheck      # Vérification TypeScript stricte (tsc --noEmit)
npm run test           # Suite de tests Vitest (données, moteur, scripts, interface)
npm run build          # Compile le catalogue, vérifie les types, construit dist/ et les packs
npm run ingest         # Ré-ingère les 4 rapports Google Docs depuis sources/raw/*.zip
npm run ingest:model   # Ingère un dossier de modèle (-- <id> [<zip>] --date=AAAA-MM-JJ)
npm run radar          # Signale ce qui a changé (research/delta.json)
npm run factory:plan   # Prépare les briefs de revérification (research/runs/)
npm run build:catalog  # Régénère src/data/models.json depuis data/
```

## Stack technique

- **Vite + React + TypeScript (strict) + Tailwind CSS**
- **Zod** pour la validation des données SSOT, de l’import/export JSON et du partage d’URL
- **Vitest** pour les tests des données, du moteur, des scripts et de l’interface
- **react-markdown + remark-gfm** pour le rendu Markdown et tableaux côté client
