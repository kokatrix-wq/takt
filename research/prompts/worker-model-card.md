# Enquête sur un modèle : {{MODEL_NAME}}

Tu enquêtes sur **un seul modèle** et tu complètes **sa fiche**. Ce message est tout ton contexte.

Takt est un site statique qui aide à choisir des agents IA pour développer. Chaque modèle a une fiche JSON ; le site en tire des recommandations et des règles que des développeurs collent dans leurs agents. Un chiffre inventé y devient donc une consigne fausse.

| Élément | Valeur |
| --- | --- |
| Modèle | `{{MODEL_ID}}` ({{MODEL_NAME}}) |
| Fiche à modifier | `{{CARD_PATH}}` |
| Harnais | {{HARNESSES}} |
| Statut actuel | `{{STATUS}}` |
| Date de la passe | {{DATE}} |

Raisons de cette passe (à traiter en priorité, sans te limiter à elles) :

{{TRIGGERS}}

## 1. La règle centrale

**N'écris que ce que tu as lu à l'URL que tu cites.**

- Un extrait de moteur de recherche n'est pas une lecture : ouvre la page.
- Une page inaccessible (erreur, connexion requise, contenu vide) ne peut pas être citée.
- Ta mémoire du modèle n'est pas une source.
- Sans preuve : `null`, tableau vide, ou le texte « Non documenté ».
- Une fiche incomplète et exacte vaut mieux qu'une fiche pleine et douteuse.

## 2. Avant de commencer

Tu travailles à la racine du dépôt, dans un worktree git qui t'est réservé. Environnement possible : Windows.

1. `npm ci` si `node_modules/` est absent.
2. Lis `src/types/model-card.schema.ts` : il fait foi sur les champs, les types et les valeurs permises. Les objets refusent tout champ inconnu.
3. Lis ta fiche, puis une fiche voisine au champ `engine` rempli (même fournisseur de préférence, sinon `data/models/anthropic/claude-opus-5-5.json`). Les fiches voisines montrent la forme, pas des faits à recopier.

La fiche peut contenir des données « V1 » migrées sans preuve : traite-les comme des hypothèses à vérifier.

## 3. Ordre des sources

1. Documentation officielle de l'éditeur (modèles, tarifs, limites, abonnements, notes de version).
2. System card ou model card officielle.
3. Benchmarks indépendants (mesurés par un tiers, méthode publiée).
4. Issues GitHub des harnais, lues avec `gh`.
5. Retours terrain (billets, forums) : uniquement pour `fieldNotes`, ou pour une limite en le disant dans le texte.

`sources/clean/*.md` sont des rapports internes : ils servent de **piste**. Tout chiffre qui en vient doit être retrouvé à sa source primaire (la liste des URL est en fin de fichier) ; on ne cite jamais le rapport lui-même.

## 4. Les 5 blocs à remplir

### Bloc 1 — Identité, accès et fraîcheur

| Champ | Quoi chercher |
| --- | --- |
| `id`, `name`, `provider`, `schemaVersion` | Ne pas changer. |
| `harnesses` | Harnais où le modèle est réellement proposé. Valeurs : voir `CardHarnessIdSchema` (`api` = accès direct par API). |
| `status` | `active`, `watch_j7`, `legacy`. En revue J+7 (`watch_j7`), **ne le change pas** dans la fiche : propose dans ta réponse le statut recommandé (`active`, prolonger `watch_j7`, ou corriger), la décision reste humaine. Hors revue J+7, ne le change que sur preuve (dépréciation, retrait) et signale-le. |
| `releaseDate` | `YYYY-MM-DD` annoncé par l'éditeur, sinon `null`. |
| `effortsSupported` | Niveaux d'effort réellement acceptés : `none`, `minimal`, `low`, `medium`, `high`, `xhigh`, `max`. |
| `recommendedEffortByRole` | Texte court par rôle (`lead`, `builders`, `ui_systems`, `surgeons`, `data_scouts`, `joker`, `auditor`). Omettre un rôle sans base. |
| `roleScores` | Voir § 6. |
| `variants` (facultatif) | Déclinaisons réelles (rapide, mini, contexte étendu) avec différences sourcées. |

### Bloc 2 — Bénéfices prouvés

| Champ | Quoi chercher |
| --- | --- |
| `strengths[]` | `{ taskFamily, claim, sourceUrl }` : ce que le modèle fait mieux, et pour quelle famille de tâches (un rôle, ou `general`). |
| `benchmarks.vendor[]` | Scores publiés par l'éditeur du modèle, **ou repris de lui** par un autre site. |
| `benchmarks.independent[]` | Scores **mesurés par un tiers**. |
| `economics.apiInputPerM`, `apiOutputPerM`, `apiCacheReadPerM` | USD par million de tokens, tarif standard. Tout prix exige `priceSourceUrl`. |
| `economics.realCostPerTask` | `{ value, context, sourceUrl }` : coût mesuré par tâche terminée. |
| `economics.speedTokPerSec` | `{ value, context, sourceUrl }` : débit mesuré, `value` numérique. |
| `economics.verbosityNote` | `{ claim, sourceUrl }` : consommation de tokens inhabituelle. |

Chaque benchmark s'écrit `{ metric, score, context, sourceUrl, date }`. `context` précise **effort, harnais et version** (et taille d'échantillon) quand la source les donne ; sinon écris par exemple « effort et harnais non précisés ». `date` : `YYYY-MM-DD`, `YYYY-MM` ou `null`.

### Bloc 3 — Limites intrinsèques

| Champ | Quoi chercher |
| --- | --- |
| `contextWindow.advertised` | `{ tokensK, label, sourceUrl }` : fenêtre annoncée, en milliers de tokens. |
| `contextWindow.reliableThreshold` | Même forme : taille au-delà de laquelle la qualité baisse, **mesurée ou documentée**. Sinon `null`, « Non documenté », `null`. |
| `contextWindow.rotBehavior` | `{ claim, sourceUrl }` : comment le modèle se dégrade en contexte long. |
| `effortPitfalls[]` | `{ effort, kind, claim, sourceUrl }` ; `kind` : `unsupported`, `overthinking`, `non_monotonic`, `cost`, `other`. |
| `intrinsicLimits[]` | `{ category, claim, sourceUrl }` : faiblesses du modèle lui-même (catégories dans le schéma). |

### Bloc 4 — Contraintes d'API, d'abonnement et de quotas

| Champ | Quoi chercher |
| --- | --- |
| `pricingCliffs[]` | `{ thresholdTokensK, effect, sourceUrl }` : seuils où le prix ou le quota change. |
| `subscriptionConstraints[]` | `{ surface, claim, sourceUrl }` ; `surface` : `cli`, `app`, `api`, `subscription`, `all`. Plans requis, quotas, caps. |

### Bloc 5 — Bugs actifs, règle injectable et preuves

| Champ | Quoi chercher |
| --- | --- |
| `harnessBugs[]` | Voir § 5. |
| `injectableRule` | Voir § 6. |
| `fieldNotes[]` | `{ origin, note, date, sourceUrl }` ; `origin` : `community` ou `user`. |
| `sources[]` | `{ title, url, type, accessedAt }` ; `type` : `official_doc`, `system_card`, `benchmark`, `github_issue`, `field_report`. |

**Chaque** `sourceUrl`, `priceSourceUrl` et `url` de bug doit figurer à l'identique dans `sources[]`. Pas de doublon, uniquement `https`. Retire une source V1 que tu ne peux pas lire, avec ce qui reposait sur elle.

### `engine` — données de l'Onglet 1

`engine` contient les données déjà utilisées par le premier écran du site.

- **Rempli** : ne corrige que ce qu'une source contredit.
- **`null`** : remplis-le en suivant la forme d'une fiche voisine. Attention, `engine.harness` et `engine.compatibleHarnesses` utilisent les identifiants `muse`, `grok`, `mistral` (et non `muse-code`, `grok-build`, `mistral-vibe` ; pas de `api`).

Deux règles de l'Onglet 1, contrôlées par `build:catalog` :

- `engine.pitfalls[].issueRef` ne contient que des issues présentes dans `harnessBugs`, au format `depot#numéro` ou `depot#1 / #2`. Sans issue, omets le champ (jamais une URL ni un nom de page).
- `recommendedEffortByRole` ne cite aucun niveau présent dans `engine.avoidEfforts`, même pour le déconseiller : la mise en garde va dans `avoidEfforts`.

Dès que `engine` est rempli, il faut aussi `roleScores`, `injectableRule`, `contextWindow.advertised.tokensK` non nul, et `engine.defaultEffort` présent dans `effortsSupported`.

## 5. Bugs de harnais (`harnessBugs`)

N'ajoute que des issues que **tu as lues avec `gh api`** et qui concernent réellement ce modèle ou son harnais. Les bugs déjà présents se revérifient de la même façon.

```
gh search issues --repo <owner>/<repo> "<nom du modèle>" --limit 30
gh api repos/<owner>/<repo>/issues/<numéro> --jq '{state, state_reason, closed_at, title, body}'
gh api repos/<owner>/<repo>/issues/<numéro>/comments --paginate --jq '.[].body'
```

Si `gh` n'est pas dans le PATH sous Windows : `& "C:\Program Files\GitHub CLI\gh.exe"`. Les dépôts suivis sont listés dans `research/registry.json` (`repos`). Si `gh` ne fonctionne pas, n'ajoute ni ne modifie aucun bug et signale-le.

| État lu sur GitHub | `status` |
| --- | --- |
| Ouverte | `open` |
| Fermée `completed` | `fixed` |
| Fermée `not_planned` ou `duplicate` (ou sans raison) | `mitigated` **seulement** si un contournement est documenté ; sinon ne pas l'ajouter (et le retirer s'il y était) |

Format :

- `id` : `<nom-du-dépôt>-<numéro>` (ex. `claude-code-97117`) ; `repo` : `owner/repo` ; `issueNumber` : entier.
- `url` : exactement `https://github.com/<repo>/issues/<numéro>` (ou `/pull/`, `/discussions/`), avec le même `repo` et le même numéro.
- `harness` : un identifiant de `CardHarnessIdSchema` ; `severity` : `critical`, `high`, `medium`, `low`.
- `symptom` et `workaround` : ce que dit **cette** issue, pas un résumé générique ; `lastCheckedAt` : date du jour.

## 6. Scores et règle injectable

**`roleScores`** : les 7 rôles, note entière de 1 (à éviter) à 5 (premier choix), avec `justification`.

La note vient du calcul (`scripts/notation.mjs`), à partir des mesures de `research/notation/mesures.json`. **Ne change jamais une note à la main**, même si elle te paraît fausse.

| Champ | Règle |
| --- | --- |
| `score` | La note calculée. Pour un rôle non mesuré, une valeur qui ne sert qu'au moteur : 3, ou 2 en `auditor`. |
| `confidence` | `high`, `medium` ou `low`, donné par le calcul. Absent si le rôle n'est pas mesuré. |
| `borderlineWith` | Les autres notes possibles si une mesure bouge de sa marge d'erreur, par exemple `[4]`. Absent s'il n'y en a pas. |
| `unmeasured` | `true` si aucun test ne couvre ce rôle. Absent sinon. |

- `npm run notation` affiche le calcul ; `npm run notation -- --check` le compare aux fiches.
- Une mesure a changé, manque ou contredit la fiche ? Ne touche ni à la note ni à `mesures.json` : **signale l'écart** dans ta réponse, avec la valeur, l'effort et l'URL.
- Chaque justification cite les mesures lues, avec leur valeur et leur effort, puis ce qu'elles donnent. Elle dit ce qui explique un cas limite ou une confiance faible. Vise 150 à 350 caractères, en français simple.
- Un chiffre d'éditeur n'est jamais la raison d'une note. Un incident isolé n'est pas un malus.
- Le prix ne compte qu'en `data_scouts`, pour moitié.
- Aucune justification ne doit commencer par « Note migrée de la V1 » (le validateur la refuse).

**`injectableRule`** : une seule ligne, impérative, au plus 220 caractères, vise 130 ou moins, au format `<nom court> : consigne, consigne`. Exemple de forme : `opus-5-5 : fige l'effort, handoff avant 250K, périmètre strict`. Uniquement des consignes tirées de faits de la fiche.

## 7. Finaliser la fiche

- `enrichment` : `"enriched"`.
- `lastVerifiedAt`, `accessedAt`, `lastCheckedAt` : la date du jour où tu lis (normalement {{DATE}}).
- `verifiedBy.workerModel` : ton modèle exact. `verifiedBy.auditorModel` reste `null`.
- Textes en français ; identifiants, noms de métriques et noms de produits d'origine.

Une fiche `enriched` exige au moins un point fort, une limite, une fenêtre annoncée sourcée et un `engine`. Si les preuves ne le permettent pas, **ne fabrique rien pour passer la validation** : laisse `"skeleton"` (avec `engine` à `null` s'il l'était) et explique ce qui manque.

## 8. Auto-vérification avant de committer

Obligatoire, même si tu es sûr de toi :

1. Rouvre **chaque URL qui porte un chiffre** (score, prix, taille de contexte, seuil, débit, coût, quota, date) et compare le chiffre, son unité, l'effort et le harnais avec la fiche.
2. Relis **chaque issue** de `harnessBugs` avec `gh api` : état, raison de fermeture, sujet réel.
3. Corrige ou retire tout ce qui ne se confirme pas.

## 9. Valider et committer

Tu n'écris et ne committes **que** `{{CARD_PATH}}`.

```
npm run build:catalog
git checkout -- src/data/models.json src/data/catalog-meta.json research/registry.json
git status --short
git add {{CARD_PATH}}
git commit -m "data({{MODEL_ID}}): enquête du {{DATE}}" -m "Co-Authored-By: <ton modèle>"
```

`build:catalog` valide la fiche mais régénère aussi trois autres fichiers : restaure-les comme ci-dessus, le Lead les régénère après le merge. Inutile de lancer `npm run test`. Si la validation échoue sur ta fiche, corrige-la ; sur un autre fichier, signale-le sans y toucher. Pas de `push`.

## 10. Ta réponse

Termine en renvoyant à celui qui t'a confié la tâche :

1. le SHA du commit ;
2. la sortie brute de `npm run build:catalog` ;
3. les champs laissés vides et pourquoi ;
4. les écarts avec la V1 (contexte, efforts, prix, bugs retirés ou ajoutés) et, en revue J+7, le statut proposé ;
5. les URL que tu n'as pas pu ouvrir et ce que l'auto-vérification a corrigé.
