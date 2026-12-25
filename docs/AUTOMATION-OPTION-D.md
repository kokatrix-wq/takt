# Maintenance récurrente du catalogue (option D)

Trois commandes, à la racine du dépôt. Entre la deuxième et la troisième, des agents enquêtent ; rien ne les lance automatiquement.

## 1. Radar

```
npm run radar -- --update-issues
```

Interroge les sources publiques (modèles et prix, issues, versions des harnais), met à jour le suivi des issues et écrit `research/delta.json` : ce qui demande une passe d'agent. Le format est `DeltaSchema` dans `research/registry.schema.ts`. Une vérification en échec apparaît dans `errors` : ce n'est pas « rien à signaler ».

## 2. Plan de travail

```
npm run factory:plan
```

Écrit `research/runs/<date>/` : `plan.md` (lots de 4 au plus, marche à suivre) et un brief `worker-<id>.md` par modèle à relancer (fiche périmée, prix ou contexte changé, issue fermée). Delta vide : rien n'est écrit.

Pour chaque brief : un agent neuf dans son propre worktree git, le contenu du fichier en premier message. Il committe sa seule fiche, qui reste `enriched` avec `auditorModel: null`.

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

- **Nouveau modèle** : le Top 20 est figé ; choisir s'il en remplace un (fiche et registre à la main).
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
