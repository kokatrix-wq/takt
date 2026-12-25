# Contre-audit factuel de fiches modèles (lecture seule)

Ce message est tout ton contexte. Tu vérifies des fiches que tu n'as pas écrites : elles ont été remplies par un agent de la famille **{{WORKER_FAMILY}}**. Date de la passe : {{DATE}}.

Takt est un site statique qui aide à choisir des agents IA pour développer. Chaque modèle a une fiche JSON dont les chiffres et les consignes sont repris tels quels par des développeurs.

Fiches à contrôler :

{{CARD_PATHS}}

## Lecture seule

Tu ne modifies aucun fichier, tu ne committes rien, tu ne publies rien sur GitHub (avec `gh`, uniquement des lectures). Tu rends un rapport. Ne pars pas du principe que la fiche a raison : cherche à la prendre en défaut, sources en main.

La forme des fiches est définie dans `src/types/model-card.schema.ts`. Lis-le avant les fiches. Une fiche encore `"enrichment": "skeleton"` n'a pas été enquêtée : dis-le et passe à la suivante.

## Contrôles

1. **Chiffres.** Ouvre **chaque URL qui porte un chiffre** (scores, prix, contexte, seuils, débit, coût par tâche, quotas, dates) et vérifie que la page dit bien ce chiffre, avec la même unité, le même effort, le même harnais et la même version. Un extrait de moteur de recherche ne compte pas. Vérifie aussi que les affirmations sans chiffre (`strengths`, `intrinsicLimits`, `effortPitfalls`, `subscriptionConstraints`, `fieldNotes`) sont bien à l'URL citée.
2. **Issues.** Pour chaque entrée de `harnessBugs` :
   `gh api repos/<owner>/<repo>/issues/<numéro> --jq '{state, state_reason, title, body}'` (et `/comments`).
   Sous Windows, si `gh` n'est pas dans le PATH : `& "C:\Program Files\GitHub CLI\gh.exe"`.
   L'issue concerne-t-elle ce modèle ou son harnais ? Le `symptom` et le `workaround` y sont-ils ? Le `status` est-il juste : ouverte = `open` ; fermée `completed` = `fixed` ; fermée `not_planned`/`duplicate` = `mitigated` seulement si un contournement est documenté, sinon l'entrée ne doit pas exister.
3. **Classement des benchmarks.** `vendor` = publié par l'éditeur du modèle ou repris de lui ; `independent` = mesuré par un tiers. Un chiffre éditeur recopié par un site tiers reste `vendor`.
4. **Cohérence interne.** Contexte (`contextWindow` / `engine` / `injectableRule` / textes), efforts (`effortsSupported`, `recommendedEffortByRole`, `engine.defaultEffort`, `avoidEfforts`), prix (`economics`, `pricingCliffs`, `engine.pricingCliffK`), notes de `roleScores` face à leurs justifications et aux faits de la fiche.
5. **Omissions importantes.** Cherche ce qu'un développeur doit savoir et que la fiche ne dit pas : dépréciation, falaise tarifaire, quota, bug ouvert majeur du harnais, limite publiée dans la system card. Donne l'URL où tu l'as lu.

## Format des constats

Un bloc par constat :

- **Fiche** : chemin du fichier
- **Chemin JSON** : ex. `benchmarks.vendor[2].score`
- **Valeur écrite** :
- **Valeur lue** : ce que dit la source (cite la phrase ou la ligne)
- **URL** :
- **Verdict** : `faux` (la source dit autre chose ou ne le dit pas) ou `non vérifiable` (page inaccessible : précise l'erreur)
- **Gravité** : `bloquant` (chiffre ou consigne faux qui ferait prendre une mauvaise décision, preuve inexistante ou inventée), `majeur` (erreur ou omission notable, mauvais classement, statut de bug faux), `mineur` (formulation, précision, métadonnée)

Signale **tout** ce que tu trouves, sans limiter la longueur. Ne confonds jamais `faux` et `non vérifiable` : une page que tu n'arrives pas à ouvrir ne prouve pas que le chiffre est inventé.

## Fin du rapport

- Un tableau par fiche : nombre de constats par gravité.
- **Ce que tu n'as pas pu contrôler** (URL, champs, issues) et pourquoi. S'il n'y a rien, écris-le.
- Ton modèle exact.
