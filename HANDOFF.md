# HANDOFF — Chantier Takt V3

Figé le 2026-12-25 par le Lead (agent `a6106454`), contexte estimé proche de 200K tokens. Aucun blocage.

## Où on en est

- Repris le 2026-12-25 à 08:50 par le même Lead (`a6106454`), contexte libéré : **il reste l'unique Lead**.
- Phases 0 et 1 terminées, Phase 2 en cours. Rien n'est poussé ; `main` n'est pas touchée.
- L'état par fiche fait foi dans `research/registry.json` (`enrichment`). Une branche `takt-v3/card-<x>` par fiche.
- Quota Gemini 5 h : `routing: hold` ne relance PAS les agents. À chaque pause, lire `resetsAt`, armer un `traycer_run_shell` avec `sleep`, puis envoyer un message de reprise.
- Notes d'un worker qui déplaceraient un primaire du preset ou l'ordre arbitré : rétablies par le Lead (sonnet-5-5 chirurgiens 5, gemini-4-neon bâtisseurs 5).
- Le classement Joker utilise l'aptitude 256K–1M, plus le seuil chiffré : « Non documenté » ne vaut plus 0K. Le filtre de contexte de l'interface (`ModelsCatalogTab`) reste à corriger en 3A.
- Paseo #2231 : corrigé le 16 nov. 2026 (PR #9781). Absent de 0.16.1 et 0.16.2, pourtant postérieures ; livré à partir de 0.17. Avertissement conservé, borné par `affectedVersions` (décision utilisateur).

### Workers en cours (2026-12-25, après-midi)

| Travail | Agent | Branche | État |
|---|---|---|---|
| gpt-6-luna | `61f57411` | `takt-v3/card-luna` | mergé (`f69d0d9`) |
| kimi-k3.1-pro | `0663f5e9` | `takt-v3/card-kimi` | mergé, vérifié |
| deepseek-v4.1-flash-1214 | `c1f03878` | `takt-v3/card-deepseek` | mergé, vérifié |
| muse-wonder-full-1.0 | `f04537e1` | `takt-v3/card-muse` | mergé, vérifié |
| mistral-5-flash | `2c66b0da` (sonnet high) | `takt-v3/card-mistral` | mergé, vérifié |
| qwen4-max | `e749c92a` (sonnet high) | `takt-v3/card-qwen` | en cours |
| grok-4.7 | `ec0dabab` (sonnet high) | `takt-v3/card-grok` | mergé, vérifié |
| Lot 3A | `f4458277` (opus high) | `takt-v3/3a-encyclopedie` | mergé (`8ae91b2`, finition mobile `8c11f26`) |
| Lot 3B | `a26b698d` (sonnet high) | `takt-v3/3b-moteur` | mergé (`fc6ed5f`) |

Quatre fiches Gemini mergées. Trois dernières lancées sur Sonnet 5.6 high (décision utilisateur). Ensuite : radar `--update-issues`, catalogue, Phase 4.

### Incident navigateur

Le worker de gemini-4-neon a fermé par erreur 3 sessions `isolated` du navigateur Traycer qui n'étaient pas les siennes. Les workers sonnet-5-5 et haiku-5-5 ont été prévenus. Session `primary` et fichiers intacts.

## Décisions de l'utilisateur

- Aucun contre-audit, aucune revue croisée. Les fiches restent `enriched`, `auditorModel: null`.
- Quota 5 h épuisé : pause puis reprise automatique sur le même modèle (`routing: hold` sur chaque agent). Jamais de changement de modèle.
- Les 4 fiches Google sont écrites par `sonnet` (high). Les autres par `gemini-neon` (high).
- 4 workers simultanés au plus. Seuls les modèles Claude et Gemini sont disponibles. Commit + push seulement à la fin de la Phase 4.
- Ordre de classement arbitré le 2026-12-22, surtout joker et auditeurs : à préserver.

## Décisions du Lead

- Le `status` de la liste figée prime : opus-5-5 reste `active` malgré « Active (legacy) » chez Anthropic.
- gemini-4-carbon garde joker 5 (le worker proposait 4).
- fable-5-2 : chirurgiens 4 -> 5, donc 3e de ce rôle. Attendu du test mis à jour.
- `injectableRule` alimente déjà `compactLimit` ; `models.json` porte déjà `cardStatus` et `harnessBugs`. Le lot 3B part de là.
- L'interface peut lire les fiches complètes avec `import.meta.glob('../../data/models/**/*.json')`, chargées à la demande (voir `startupGraph.test.ts`).

## Intégrer une fiche

Outils et briefs dans `C:/Users/kokat/.traycer/epics/d841e231-a8f8-4da2-98f5-34775b4b5665/takt-v3-tools/` :

1. `bash <outils>/land.sh takt-v3/card-<x> data/models/<f>/<id>.json` : merge, contrôle des URL, des issues et des chiffres, catalogue, tests avec `-u`.
2. Lire les lignes ABSENT et INCOHÉRENT, puis `node <outils>/show.mjs <fiche>`.
3. **Relire le diff des snapshots** : `-u` accepte tout. Seules la règle et les efforts du modèle doivent bouger. Une fausse mention « Dégradé » a été trouvée ainsi.
4. Lint, typecheck, build en parallèle, puis commit.

`gh` peut manquer au PATH : `C:\Program Files\GitHub CLI`. Les briefs prêts à envoyer sont dans `<outils>/briefs/<id>.md` ; reprendre la forme des messages déjà envoyés (objectif, seul fichier autorisé, Non-Goals, Done Checks, lecteur PDF).

## Suite

1. Finir la Phase 2, puis `npm run radar -- --update-issues` et `npm run build:catalog`.
2. Phase 3 : lots 3A (Encyclopédie, UI) et 3B (alertes de bugs, fraîcheur dans l'en-tête), deux worktrees.
3. Phase 4 : merges, Done Checks avec sorties brutes, supprimer ce fichier, commit + push.

## Points ouverts

- Le workflow `radar.yml` n'a jamais tourné sur GitHub ; il ne s'active qu'une fois sur `main`.
- Le contrôle des chiffres vérifie leur présence dans la page, pas leur interprétation.
