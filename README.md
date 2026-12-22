# Takt — Choisissez les bons agents IA et générez vos guides en 1 clic

![Takt — Choisissez les bons agents IA et générez vos guides prêts à l'emploi](./public/og-image.png)

> **Application en ligne :** [takt-rose.vercel.app](https://takt-rose.vercel.app) · **Code source :** [github.com/kokatrix-wq/takt](https://github.com/kokatrix-wq/takt)

**Takt** est un outil web **simple, gratuit et 100 % local** qui vous aide à tirer le meilleur de vos assistants IA de développement (Claude, ChatGPT/Codex, Gemini…) :

1. **Savoir quel modèle utiliser pour quelle tâche** (architecture, interface, correction ciblée, données, revue de code ou contexte massif), grâce à un assistant interactif et un **comparateur côte à côte**.
2. **Générer en un clic vos fichiers de règles prêts à coller** dans votre projet et votre orchestrateur (Traycer, Paseo, Conductor, T3 Code, Agent Orchestrator, Orca, Paradev, Gas Town) : guide principal du Lead, fichier `AGENTS.md` / `CLAUDE.md`, modèle de passation `HANDOFF.md` et blocs de configuration natifs.
3. **Éviter les pièges terrain connus** (limites de contexte réel, réglages d’effort qui cassent ou surconsomment, revue biaisée sur le même modèle) sans avoir à tout retenir.

**Zéro inscription, zéro backend, zéro clé API, zéro télémétrie et zéro stockage local** : tout s’exécute directement dans votre navigateur, et vous pouvez partager une configuration complète par simple lien (`#config=...`), qui ouvre directement le Configurateur.

---

## Ce que vous pouvez faire avec Takt

### 1. Modèles & Capacités (Page d’accueil — Aide au choix & Duel côte à côte)
Onglet ouvert au chargement (premier du menu), conçu pour choisir immédiatement le bon agent ou comparer les modèles :
- **Assistant « Quelle tâche souhaitez-vous confier ? »** : cliquez sur un type de tâche pour voir le #1 recommandé, l’alternative, l’effort conseillé et l’auditeur de revue croisée idéal (sur un autre harnais).
- **Tableau comparatif à en-têtes figés**, en vue Essentiel ou Complet, avec la définition de chaque catégorie, recherche, filtres par capacité et fiches complètes dépliables (efforts recommandés, efforts à éviter, pièges sourcés).
- **Comparateur côte à côte (2 à 3 modèles)** : sélectionnez 2 ou 3 modèles (ou lancez un duel en un clic) pour comparer leurs scores par rôle (avec mise en évidence des meilleurs axes), leur contexte fiable réel, leurs capacités et leur compatibilité en revue croisée.

### 2. Configurateur `.md` & Studio de sorties
Cochez votre orchestrateur, vos abonnements actifs et vos préférences à gauche ; vos fichiers se mettent à jour instantanément à droite dans un studio à 5 onglets (ouvert automatiquement lors de la visite d’un lien partagé `#config=...`) :
- **Résumé** : qui coordonne, quelle tâche va à quel modèle et qui relit, avant même d’ouvrir un fichier. Une partition par harnais montre en un coup d’œil quel harnais tient quel rôle.
- **Guide Lead** : le fichier de routage adapté au nom et aux commandes natives de votre orchestrateur (`agent-selection-guide.md`, `AGENTS.md`, etc.), en mode **Token-Golf** (ultra-compact) ou **Documenté** (lisible en équipe), avec jauge de santé anti-*Context Rot*.
- **SOP Projet (`AGENTS.md` / `CLAUDE.md`)** : un fichier compagnon concis (≤ 60 lignes) pour vos agents de code, personnalisable avec votre stack, vos répertoires clés et vos interdits.
- **`HANDOFF.md`** : un modèle de passation propre pour relayer une session sans perdre le fil ni contaminer le contexte.
- **Snippets natifs par harnais** : blocs prêts à copier (`.claude/settings.json`, `config.toml` Codex, règles Antigravity, `.worktreeinclude` / `t3.json` / script worktree, garde-fou Paseo, `opencode.json`), filtrés uniquement sur les outils que vous avez cochés.
- **Détecteur d’angles morts en temps réel** : signale immédiatement un réglage incompatible, une revue croisée impossible (un seul fournisseur actif) ou l’absence de modèle adapté aux captures UI / très grands contextes.
- **Options avancées repliées et profils réversibles** : l’essentiel reste visible, et un profil appliqué par erreur s’annule en un clic.
- **Partage sans compte** : bouton **Partager le lien** qui encode votre configuration dans le fragment d’URL (`#config=...`), ainsi que l’export/import `.json` validé par Zod.

### 3. Base de Connaissance
- **Matrices interactives** : comparatif des 8 orchestrateurs A2A et registre filtrable des pièges & contournements terrain.
- **4 rapports Deep Research complets** : consultables directement dans l’application avec sommaire qui suit la lecture, recherche rapide et graphiques agrandissables. Les appels de note mènent aux sources, affichées en marge sur grand écran et en fin de rapport partout.

---

## Architecture & Source Unique de Vérité (SSOT)

Takt est une application **100 % statique** : les archives sources Google Docs (`sources/raw/*.zip`) sont traitées uniquement au build, jamais par le navigateur.

```text
sources/raw/*.zip
   └── npm run ingest (scripts/ingest-gdocs-zip.mjs)
        ├── sources/clean/<id>.md
        ├── src/data/reports/<id>.md + manifest.json
        └── public/reports/<id>/*.png

src/data/
   ├── orchestrators.json  (8 orchestrateurs A2A — validé Zod)
   ├── models.json         (catalogue modèles, scores & pièges — validé Zod)
   └── governance.json     (5 familles pérennes, seuils & registre — validé Zod)
```

## Développement local

```bash
npm install
npm run dev         # Serveur de développement Vite
npm run typecheck   # Vérification TypeScript stricte (tsc --noEmit)
npm run test        # Suite de tests Vitest (schémas, compilateur, SOP/HANDOFF, URL)
npm run build       # Build statique de production dans dist/
npm run ingest      # Ré-ingère les exports Google Docs depuis sources/raw/*.zip
```

## Stack technique

- **Vite + React + TypeScript (strict) + Tailwind CSS**
- **Zod** pour la validation des données SSOT, de l’import/export JSON et du partage d’URL
- **Vitest** pour les tests unitaires du moteur déterministe
- **react-markdown + remark-gfm** pour le rendu Markdown et tableaux côté client
