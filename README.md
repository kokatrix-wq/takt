# Takt — Compilateur statique de guides d'orchestration multi-agents

**Takt** est une application web **100 % statique** (zéro backend, zéro clé API, zéro télémétrie, zéro appel réseau au runtime) permettant de configurer un orchestrateur A2A, ses abonnements/harnais, ses modèles actifs et ses règles de gouvernance pour compiler instantanément un fichier `.md` (`agent-selection-guide.md`, `AGENTS.md`, `ao-orchestrator-rules.md`, etc.) déterministe et anti-*Context Rot*.

## Architecture & Source Unique de Vérité (SSOT)

Les 4 exports Google Docs Deep Research (`sources/raw/*.zip`) ne sont jamais parsés au runtime par le navigateur :

```text
sources/raw/*.zip
   └── npm run ingest (scripts/ingest-gdocs-zip.mjs)
        ├── sources/clean/<id>.md
        ├── src/data/reports/<id>.md + manifest.json
        └── public/reports/<id>/*.png

src/data/
   ├── orchestrators.json  (8 orchestrateurs A2A — validé Zod)
   ├── models.json         (catalogue modèles actifs & scores — validé Zod)
   └── governance.json     (5 familles pérennes, seuils Rapport 04, registre pièges — validé Zod)
```

## Fonctionnalités

- **Configurateur & Générateur `.md`** (écran scindé avec Preview Live collante) :
  - Adaptation native par orchestrateur (Traycer, Paseo, Agent Orchestrator, T3 Code, Orca, Paradev, Conductor, Gas Town / City).
  - Routage dynamique sur les **5 familles pérennes** (*Bâtisseurs*, *Architectes UI & Systèmes*, *Chirurgiens*, *Data & Éclaireurs*, *Joker Haute Capacité*) + *Lead* et *Auditeurs*.
  - Matrice de revue croisée imposant `harnais_auditeur ≠ harnais_worker`.
  - Détecteur d'angles morts en temps réel (mono-harnais, Lead incompatible `#5466/#5174`, effort invalide, absence Joker >250K ou debug UI captures).
  - Modes `Token-Golf (Ultra-compact)` et `Documenté (Équipe)`, jauge anti-*Context Rot* (lignes + tokens `o200k` / `Claude +35%`), Export/Import `.json` validé par Zod.
- **Base de Connaissance** :
  - Matrices interactives filtrables (Orchestrateurs, Modèles & Capacités, Registre Pièges & Limites terrain).
  - Lecteur des 4 rapports sources Deep Research avec sommaire H2/H3, recherche rapide et graphiques extraits agrandissables.

## Commandes locales

```bash
npm install
npm run ingest      # Extrait sources/raw/*.zip -> Markdown nettoyé + images public/reports/
npm run dev         # Serveur de développement Vite
npm run typecheck   # Vérification TypeScript stricte (tsc --noEmit)
npm run test        # Suite de tests Vitest (schémas Zod + moteur de compilation)
npm run build       # Build statique de production dans dist/
```

## Stack

- **Vite + React + TypeScript (strict) + Tailwind CSS**
- **Zod** (verrouillage SSOT + import/export JSON)
- **Vitest** (tests unitaires)
- **react-markdown + remark-gfm** (rendu Markdown et tableaux GFM côté client)
