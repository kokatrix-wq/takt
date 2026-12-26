# Takt — Choisissez les bons agents IA et générez vos guides en 1 clic

![Takt — Choisissez les bons agents IA et générez vos guides prêts à l'emploi](./public/og-image.png)

> **Application en ligne :** [takt-rose.vercel.app](https://takt-rose.vercel.app) · **Code source :** [github.com/kokatrix-wq/takt](https://github.com/kokatrix-wq/takt)

**Takt** est un outil web **simple, gratuit et 100 % local** qui vous aide à tirer le meilleur de vos assistants IA de développement (Claude, ChatGPT/Codex, Gemini…) :

1. **Savoir quel modèle utiliser pour quelle tâche** (architecture, interface, correction ciblée, données, revue de code ou contexte massif), grâce à un assistant interactif et un **comparateur côte à côte**.
2. **Générer en un clic vos fichiers de règles prêts à coller** dans votre projet et votre orchestrateur (Traycer, Paseo, Conductor, T3 Code, Agent Orchestrator, Orca, Paradev, Gas Town), ou dans Claude Code, Codex ou Antigravity utilisé seul : guide principal du Lead, fichier `AGENTS.md` / `CLAUDE.md`, fichier de passation `HANDOFF.md` (ou, pour un gros chantier, `docs/CHANTIER.md`, `docs/SPEC.md` et `docs/STATE.md`) et blocs de configuration natifs.
3. **Éviter les pièges terrain connus** (limites de contexte réel, réglages d’effort qui cassent ou surconsomment, revue biaisée sur le même modèle) sans avoir à tout retenir.

**Zéro inscription, zéro backend, zéro clé API, zéro télémétrie et zéro stockage local** : le site s’exécute dans votre navigateur et les packs prêts à l’emploi sont de simples fichiers statiques. Vous pouvez partager une configuration complète par simple lien (`#config=...`), qui ouvre directement le Configurateur.

## Donner Takt à mon IA

Copiez cette phrase dans Claude Code, Codex, Antigravity, votre orchestrateur ou votre chat, en décrivant votre projet à la fin :

```text
Lis https://takt-rose.vercel.app/agent.md en entier et suis cette méthode pour lancer mon projet : [décrivez-le en une phrase]
```

Votre IA pose ses questions en une fois, choisit un pack de guides, puis demande votre accord avant d’écrire dans le projet.

**Vous êtes un LLM ?** Lisez <https://takt-rose.vercel.app/agent.md> : la méthode complète et les adresses des packs y sont.

---

## Ce que vous pouvez faire avec Takt

### 1. Répertoire (Page d’accueil)
Le Répertoire s’ouvre sur **Modèles** (`#section=modeles`). Sa barre donne accès aux **Orchestrateurs** (`#section=orchestrateurs`) et au menu **Dossiers de fond**. Sur téléphone et tablette, touchez le nom de la vue pour changer de section ou de document. **Menu** donne accès au Configurateur (`#section=configurateur`), à « Donner à mon IA » et au radar.

Retour et Suivant retrouvent les vues visitées et leur position de lecture. Les logos de l’en-tête et du pied de page remontent en haut de la vue en cours.

- **Modèles** : le Top 20 en cartes ou en tableau dense, avec recherche instantanée et filtres combinables (fournisseur, harnais, famille de tâches, statut, contexte, bugs ouverts, effort, capacités). Le filtre « Contexte » propose : Tous, Seuil fiable documenté, Aucun palier de prix connu, Annoncé ≥ 1M.
  - **Fiche détaillée par modèle** : notes par rôle, mesures indépendantes séparées des chiffres de l’éditeur, prix, limites, bugs suivis, règle prête à copier et sources. Une donnée absente est affichée « Non documenté ». Chaque fiche a son lien direct (`#fiche=<id>`).
  - **Comparateur côte à côte (2 à 3 modèles)** : sélectionnez vos modèles ou lancez un duel en un clic.
  - **Assistant de choix** : cliquez sur un type de tâche pour voir le #1 recommandé, l’alternative, l’effort conseillé et l’auditeur de revue croisée idéal (sur un autre harnais).
- **Orchestrateurs A2A** : une fiche structurée pour chacun des 8 orchestrateurs, avec recherche et filtres.
- **Dossiers de fond** : les 4 rapports Deep Research complets (`#rapport=<id>`), les dossiers approfondis par modèle (lien direct `#dossier=<id>`, même lecteur avec sommaire suivi au défilement, recherche rapide, graphiques agrandissables et appels de note), le registre filtrable des pièges & contournements terrain (`#section=pieges`) et la page « Notation » (`#section=notation`), qui explique comment les notes de 1 à 5 sont calculées (`src/data/notation.md`).

### 2. Configurateur `.md` & Studio de sorties
Choisissez votre orchestrateur, ou un outil seul (groupe « Sans orchestrateur »), puis vos abonnements actifs et vos préférences à gauche ; vos fichiers se mettent à jour instantanément à droite dans un studio à 5 onglets (ouvert automatiquement lors de la visite d’un lien partagé `#config=...`).

Vous choisissez aussi la **taille du chantier** (section « Gouvernance & Contrat ») :

| | Chantier simple | Gros chantier |
|---|---|---|
| Guide du Lead | oui | oui (Lead et leads de chantier) |
| `AGENTS.md` ou `CLAUDE.md` | consignes des workers | règles communes à tous les agents |
| Suivi du projet | `HANDOFF.md` | `docs/CHANTIER.md`, `docs/SPEC.md`, `docs/STATE.md` (remplace `HANDOFF.md`) |
| Snippets par harnais | selon vos outils | selon vos outils |

Le bouton **Télécharger le pack ZIP** réunit ces fichiers avec un `INSTALL.md` qui dit où placer chacun. Les contenus qui vivent hors du dépôt sont rangés dans `hors-depot/`.

Les onglets du studio :
- **Résumé** : qui coordonne, quelle tâche va à quel modèle et qui relit, avant même d’ouvrir un fichier. Une partition par harnais montre en un coup d’œil quel harnais tient quel rôle.
- **Guide Lead** : le fichier de routage adapté au nom et aux commandes natives de votre orchestrateur ou de votre outil (`agent-selection-guide.md`, `AGENTS.md`, etc.), en mode **Token-Golf** (ultra-compact) ou **Documenté** (lisible en équipe), avec jauge de santé anti-*Context Rot*.
- **SOP Projet (`AGENTS.md` / `CLAUDE.md`)** : un fichier compagnon concis (≤ 60 lignes) pour vos agents de code, personnalisable avec votre stack, vos répertoires clés et vos interdits.
- **`HANDOFF.md`** (chantier simple) : un modèle de passation propre pour relayer une session sans perdre le fil ni contaminer le contexte.
- **Chantier** (gros chantier, à la place de `HANDOFF.md`) : `docs/CHANTIER.md` pour piloter, `docs/SPEC.md` pour cadrer, `docs/STATE.md` pour reprendre.
- **Snippets natifs par harnais** : blocs prêts à copier (`.claude/settings.json`, `config.toml` Codex, règles Antigravity, `.worktreeinclude` / `t3.json` / script worktree, garde-fou Paseo, `opencode.json`), filtrés uniquement sur les outils que vous avez cochés.
- **Détecteur d’angles morts en temps réel** : signale immédiatement un réglage incompatible, une revue croisée impossible (un seul fournisseur actif) ou l’absence de modèle adapté aux captures UI / très grands contextes. Les alertes sont regroupées en trois niveaux : « À corriger », « Points de vigilance » et « Pour information ».
- **Options avancées repliées et profils réversibles** : l’essentiel reste visible, et un profil appliqué par erreur s’annule en un clic.
- **Partage sans compte** : bouton **Partager le lien** qui encode votre configuration dans le fragment d’URL (`#config=...`), ainsi que l’export/import `.json` validé par Zod.

---

## Architecture & Source Unique de Vérité (SSOT)

Takt est une application **100 % statique** : le navigateur ne fait aucun traitement des données sources. Elles sont préparées à l’avance par des scripts. Les packs destinés aux IA (`/packs/…`, en `.zip` et `.md`), `agent.md` et `llms.txt` sont générés à chaque build dans `dist/`, sans être commités ; leur texte vient de `src/agent/` et du même moteur que le Configurateur.

La source de chaque modèle est sa fiche dans `data/models/`. `src/data/models.json` est généré : ne le modifiez pas à la main.

```text
data/models/<éditeur>/<id>.json    fiches du Top 20 (source)
data/backlog/<éditeur>/<id>.json   modèles hors Top 20 (source)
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
3. Vérifiez le rendu local avec `npm run dev` (menu **Dossiers de fond > Modèles étudiés**, ou lien `#dossier=<model-id>`).
4. Contrôlez avec `npm run lint`, `npm run typecheck`, `npm run test` et `npm run build`.
5. Committez les fichiers générés avec le ZIP archivé dans `sources/raw/modeles/<model-id>.zip`.

### Corriger des prix transformés en images

L’export Google Docs transforme parfois « $8/$40 » en petite image. L’import le signale par `[ATTENTION]`. Pour corriger, créez `sources/raw/modeles/<model-id>.corrections.json` avec le SHA-256 de chaque image et son texte (exemple : `claude-fable-5-2.corrections.json`), puis relancez l’import. Le fichier est relu à chaque import.

`npm run ingest` reste dédié aux 4 rapports globaux et ne touche pas aux dossiers de modèles.

## Maintenance

Un radar passe chaque **lundi à 7 h UTC** (GitHub Actions). Il met à jour l’issue « Takt Radar — Delta hebdomadaire » et, quand il y a quelque chose à traiter, ajoute un commentaire qui mentionne le propriétaire du dépôt. Il ne modifie pas le dépôt et ne met pas le site à jour.

Pour traiter ce qu’il signale, en 5 étapes :

1. `npm run radar` : recalcule la liste chez vous.
2. `npm run factory:plan` : prépare un brief par modèle à revérifier.
3. Des agents traitent les briefs, chacun dans son propre worktree git. Rien ne les lance automatiquement.
4. `npm run build:catalog`, puis `npm run lint`, `npm run typecheck`, `npm run test` et `npm run build`.
5. Relisez, puis publiez (commit et push, avec `research/registry.json`).

Pour programmer la revue d’un modèle hors Top 20, ajoutez `"reviewAt": "AAAA-MM-JJ"` à son entrée dans `research/registry.json` : le radar le signale à partir de cette date, jusqu’à ce que vous la retiriez ou la repoussiez.

Lancez l’étape 2 juste après la première : un second `npm run radar` avant publication ne signale plus les nouveaux modèles, les nouvelles versions ni les changements de prix.

Restent des décisions humaines :

- le statut d’un modèle à la revue J+7 ;
- la mise à jour ou le retrait d’une règle ou d’un piège suivi ;
- l’entrée d’un nouveau modèle dans le Top 20, qui est figé ;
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
npm run test           # Suite de tests Vitest (schémas, compilateur, SOP/HANDOFF, URL)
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
- **Vitest** pour les tests unitaires du moteur déterministe
- **react-markdown + remark-gfm** pour le rendu Markdown et tableaux côté client
