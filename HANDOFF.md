# HANDOFF — Chantier Takt V3

Figé le 2026-12-25 par le Lead (agent `a6106454`), contexte estimé proche de 200K tokens. Aucun blocage.

## Où on en est

- Branche d'intégration : `feat/takt-v3`, état vérifié au commit `0b09317` (lint, typecheck, build, 470 tests : verts). Rien n'est poussé ; `main` n'est pas touchée.
- Phases 0 et 1 terminées. Phase 2 en cours. Phases 3 et 4 non commencées.

| Vague | Mergées | Restantes |
|---|---|---|
| 1 | opus-5-6, opus-5-5, fable-5-2, sonnet-5-6 | — |
| 2 | — | sonnet-5-5, haiku-5-5 (en cours), gpt-6.3-astra, gpt-6.2-sol |
| 3 | gemini-4-carbon | gemini-4-neon (livrée, à merger), gpt-6.1-terra, gpt-6-luna |
| 4 | — | gemini-helium, gemini-4-hydrogen, deepseek-v4.1-flash-1214, kimi-k3.1-pro |
| 5 | — | muse-wonder-full-1.0, mistral-5-flash, qwen4-max, grok-4.7 |

L'état par fiche fait foi dans `research/registry.json` (`enrichment`).

## Workers à récupérer

Ils répondent à l'ancien Lead : lire leur branche et leur transcript (`traycer_get_transcript`), ne pas les relancer s'ils ont commité.

| Fiche | Agent | Branche | État |
|---|---|---|---|
| claude-sonnet-5-5 | `6688910d` (gemini-neon high) | `takt-v3/card-sonnet-5-5` | en cours, pas encore de commit |
| claude-haiku-5-5 | `8c3099a7` (gemini-neon high) | `takt-v3/card-haiku-5-5` | en cours, pas encore de commit |
| gemini-4-neon | `721c1c41` (sonnet high) | `takt-v3/card-neon` | **livrée, `f111521`, à contrôler et merger** |
| gpt-6.3-astra | `3dbefadd` (gemini-neon high) | `takt-v3/card-astra` | créé, **brief non envoyé** |
| gpt-6.2-sol | aucun | `takt-v3/card-sol` | worktree prêt |

### Quota Gemini : pause terminée

- Quota épuisé vers 04:20, rétabli à 08:42 (2026-12-25). claude-sonnet-5-5 et claude-haiku-5-5 relancées à 08:48 par l'ancien Lead, même modèle.
- **`routing: hold` n'a pas relancé les agents** : 5 min après le rétablissement, ils étaient toujours arrêtés. À chaque pause, lire `resetsAt` (`traycer_get_provider_profile_rate_limits`), armer un `traycer_run_shell` avec `sleep`, puis envoyer un message de reprise.
- Ordre de grandeur : le radar et 5 à 6 fiches ont consommé un quota Gemini 5 h entier.

### À trancher en mergeant gemini-4-neon

- Le worker baisse `builders` de 5 à 4. Neon est le Bâtisseur principal du preset Traycer et de l'ordre arbitré : regarder l'effet sur les tests de classement avant d'accepter.
- `reliableContextK` passe de 512 à `null` (512K est un plafond d'Antigravity, pas un seuil mesuré). `handlesMassiveContext` gère ce cas, mais le tri joker et le filtre de contexte de l'interface comptent `null` comme 0.
- `auditor` 5 repose surtout sur Qodex, éditeur d'un outil de revue : le worker le signale lui-même comme fragile.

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
