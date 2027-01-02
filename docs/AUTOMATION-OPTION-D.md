# Maintenance récurrente du catalogue (option D)

Trois commandes, à la racine du dépôt. Entre la deuxième et la troisième, des agents enquêtent ; rien ne les lance automatiquement.

## 1. Radar

```
npm run radar -- --update-issues
```

Interroge les sources publiques (modèles et prix OpenRouter, issues GitHub des fiches, de `src/data/governance.json` et de `src/data/orchestrators.json`, versions des harnais/orchestrateurs), détecte les revues J+7 dues (`watch_j7` dès `releaseDate` + 7 jours UTC, ou sans `releaseDate`) et l'obsolescence (> 45 jours) des fiches ainsi que de `governance.json` et `orchestrators.json`. Il écrit `research/delta.json` (`DeltaSchema` dans `research/registry.schema.ts`) sans jamais modifier `governance.json`, `orchestrators.json` ni les fiches (hors `--update-issues` explicite sur `harnessBugs`). Une vérification en échec apparaît dans `errors` : ce n'est pas « rien à signaler ».

### Passage hebdomadaire GitHub Actions

Le workflow `.github/workflows/radar.yml` (lundi 07:00 UTC ou `workflow_dispatch`) tourne en lecture sur le dépôt (`contents: read`, `issues: write`) : il ne committe jamais `research/registry.json`.

- Il met à jour (ou crée) l'issue **Takt Radar — Delta hebdomadaire** avec le rapport complet (`--summary`).
- S'il y a matière à traiter (au moins une entrée dans le delta ou dans `errors`), `radar.mjs --alert` génère un commentaire court qui mentionne `@<propriétaire>` (issu de `github.repository_owner` via `env:`), avec uniquement les compteurs par catégorie et un renvoi au corps de l'issue (aucun titre ni nom externe).
- **Anti-doublon** : une empreinte cachée (`<!-- takt-radar-fingerprint:… -->`) dans le dernier commentaire du bot empêche de re-poster le même contenu deux fois de suite. L'empreinte ignore `ageDays` et `generatedAt`, mais inclut la semaine ISO UTC tant qu'une revue J+7 est due afin de la rappeler chaque semaine jusqu'à arbitrage.
- **Limite GitHub** : sur un dépôt public, GitHub désactive automatiquement les workflows planifiés (`schedule`) après **60 jours sans activité** sur le dépôt ; les réactiver dans l'onglet *Actions* ou pousser un commit si nécessaire.

## 2. Plan de travail

```
npm run factory:plan
```

Écrit `research/runs/<date>/` : `plan.md` (lots de 4 au plus, marche à suivre) et un brief `worker-<id>.md` par modèle à relancer (revue J+7 due, fiche périmée, prix ou contexte changé, issue fermée liée à une fiche). Delta vide : rien n'est écrit.

Pour chaque brief : un agent neuf dans son propre worktree git, le contenu du fichier en premier message. Il committe sa seule fiche, qui reste `enriched` avec `auditorModel: null`. En revue J+7, le worker revérifie la fiche et **propose** le statut dans sa réponse sans modifier `status`.

| Option | Effet |
| --- | --- |
| `--worker claude\|gemini\|codex` | Famille des workers (défaut : `gemini`). |
| `--auditor claude\|gemini\|codex` | Active le contre-audit (voir plus bas). |
| `--date YYYY-MM-DD` | Nom du dossier (défaut : date du delta). |
| `--dry-run` | Affiche le plan sans rien écrire. |
| `--force` | Remplace le plan et les briefs d'un dossier existant. |

Exemple : `npm run factory:plan -- --worker codex`.

### Contre-audit (optionnel)

Pas d'audit par défaut : ne le lancer que **sur demande de l'utilisateur**. Avec `--auditor <famille>` (différente du worker), le plan ajoute un brief `auditor-lot-<n>.md` par lot, à donner à un agent neuf en lecture seule après l'intégration du lot. Si le dossier du jour existe déjà, ajouter `--force`.

L'auditeur ne modifie rien : faire corriger ses constats, puis seulement passer la fiche à `"enrichment": "audited"` avec son modèle dans `verifiedBy.auditorModel`.

## 3. Compilation

Après avoir intégré les commits des workers :

```
npm run build:catalog
```

Valide toutes les fiches et régénère `src/data/models.json`, `src/data/catalog-meta.json` et les champs dérivés de `research/registry.json`. Vérifier avec `npm run test`, puis committer.

## Ce qu'un humain décide

- **Revue J+7 (`watch_j7`)** : passer la fiche en `active`, prolonger `watch_j7`, ou corriger.
- **Règles et outils suivis** (`governance.json`, `orchestrators.json` périmés ou issue citée fermée) : vérifier si une règle ou un piège doit être mis à jour ou retiré (aucun brief de fiche modèle).
- **Nouveau modèle** : pas de limite de nombre ; choisir s'il faut le documenter (dossier de fond, fiche et registre).
- **Nouvelle version d'un harnais** : relancer ou non les modèles listés.
- **Écarts signalés par un worker** (notes, statut, bugs retirés) : les relire avant de merger.
- **Contre-audit** : le demander ou non.

## En cas d'erreur

| Symptôme | Que faire |
| --- | --- |
| `research/delta.json introuvable` ou `invalide` | Relancer le radar ; ne pas corriger le delta à la main. |
| En-tête « Vérifications en échec » dans `plan.md` | Le delta est incomplet : relancer le radar (réseau, authentification `gh`, quota GitHub) avant de conclure. |
| `research/runs/<date>/ existe déjà` | Lire ce qu'il contient, puis `--force` si le plan peut être remplacé. |
| `emplacement non substitué` | Un gabarit de `research/prompts/` contient un `{{…}}` que le script ne connaît pas. |
| `Catalogue invalide` | Le message donne le fichier et le champ : renvoyer la fiche à son worker. |
| `gh` introuvable sous Windows | Il peut être hors du PATH : `C:\Program Files\GitHub CLI\gh.exe`. |
