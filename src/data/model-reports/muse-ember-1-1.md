# Muse Ember 1.1 : dossier de fond

Date de la recherche : 2 janvier 2027. Période couverte : du 9 novembre 2026 (lancement de Muse Ember 1.0) et du 8 décembre 2026 (sortie publique de Muse Ember 1.1) jusqu'au 2 janvier 2027.

## 1. L'essentiel

-   **Adopter en sous-agent Bâtisseur et Data/Éclaireur** : Muse Ember 1.1 offre le meilleur rapport performance/prix mesuré pour l'exécution bornée à haut volume, avec 45,94 points sur Artificial Analysis Coding Agent Index v2.1 dans Muse Code pour 0,077 USD par tâche et 0,0066 USD par session en production sur OpenCode[1](#source-1).
-   **Écarter en Lead autonome et en Chirurgien critique** : son score Artificial Analysis Intelligence Index v5.1.1 reste intermédiaire (37,4 points à max), FrontierCode-AA 2.0 plafonne à 29,7 % (derrière Claude Haiku 5.5 à 34,9 %) et sa constance sur horizons longs échoue (0,0 % sur AA-InboxBench et 0,0 % Pass^5 sur PSIVal)[5](#source-5).
-   **Migrer depuis Muse Ember 1.0 sur les prompts longs** : la version 1.1 réduit les tarifs de 30 % (0,07 USD en entrée, 0,35 USD en sortie, 0,002 USD en lecture de cache par million de tokens) et abolit la falaise tarifaire 3x au-delà de 200K tokens, diminuant de 76,7 % la facture des requêtes de 250K tokens non cachées[9](#source-9).
-   **Adapter le niveau d'effort au type de tâche** : le défaut API est max et none renvoie HTTP 400[12](#source-12). Réserver max au terminal et au code agentique (Terminal-Bench 4.1 à 54,0 %), préférer xhigh pour les documents et les sciences (où xhigh bat max sur HLE-Diamond, Terminal-Bench-Science 0.1 et GDP.pdf v1.1), et abaisser à low ou medium sur le triage massif[5](#source-5).
-   **Verrouiller le préfixe de cache pour conserver l'avantage économique** : le modèle est très verbeux (115K tokens de sortie dont 67 % de raisonnement par tâche AA Index) et relit 15,7 millions de tokens d'entrée par tâche ; sans taux de cache élevé, le coût estimé par tâche est multiplié par 11 (1,14 USD sans cache contre 0,093 à 0,104 USD avec 97 % de cache)[11](#source-11).
-   **Imposer la Responses API avec replay chiffré et tool\_choice: "auto"** : Chat Completions ne propage pas le raisonnement entre tours[17](#source-17), tout tool\_choice autre que "auto" renvoie HTTP 400, et, selon Pydantic AI (source unique, non documenté par Meta), "strict": true sur un schéma d'outil tronque les arguments texte dès le premier caractère < (HTML, SVG, SQL)[19](#source-19).
-   **Ancrer chaque tâche factuelle dans le prompt** : son taux d'hallucination sur AA-Omniscience v1.1 a progressé de 17,4 % (Ember 1.0) à 24,2 % (Ember 1.1) pour seulement 25,0 % d'exactitude, confirmé par 29,6 % sur SimpleQA Verified[2](#source-2).
-   **Contrôler ses sorties par tests déterministes externes** : une évaluation praticienne sur 24 tâches réelles montre qu'il valide superficiellement ses propres preuves d'exécution malgré une règle AGENTS.md, et plusieurs harnais hors Responses API subissent des fins de tour prématurées sans appel d'outil[22](#source-22).
-   **Cantonner la revue de code au pré-filtrage économique** : sur Kodus Code Review Bench (mode Balanced), il repère 103 bugs sur 250 pour 0,064 USD par PR (F2 de 43,5), mais produit un bruit élevé (précision de 56,3 %, chutant à 47,9 % en mode Heavy)[25](#source-25).
-   **Auditer confidentialité et résidence UE avant mise en production** : poids fermés, aucune résidence de données garantie dans l'Union européenne, mode Contributor activé par défaut sur les abonnements Muse Code, et Zero Data Retention (ZDR) sur Meta Model API uniquement après validation commerciale[18](#source-18).

Règle injectable Takt proposée :

ember-1.1 : Responses chiffré, tool\_choice auto sans strict, effort xhigh/max (pas none), borner tâches, vérifier faits/tests.

## 2. Identité, variantes, harnais et cycle de vie

### Identifiants, variantes et cycle de vie

Muse Ember 1.1 est le plus petit modèle multimodal de raisonnement de la famille propriétaire Muse, développée par Meta Superintelligence Labs[30](#source-30). Meta a annoncé sa sortie le 8 décembre 2026 sur son blog recherche (avec un billet développeur publié le 7 décembre 2026), vingt-neuf jours après Muse Ember 1.0 lancé le 9 novembre 2026[33](#source-33). Début décembre 2026, le modèle a été testé en préversion furtive sur OpenRouter et OpenCode sous le nom de code « Tinsel Alpha », alors restreint au seul niveau d'effort max[36](#source-36).

La commercialisation a comporté une phase promotionnelle gratuite du 8 au 15 décembre 2026 à 23h59 heure du Pacifique sur Meta Model API, Muse Code et OpenRouter (plafonnée à 150 requêtes/minute et 3 millions de tokens/minute sur Meta API), suivie des tarifs catalogue dès le 16 décembre 2026[21](#source-21). Au 2 janvier 2027, Muse Ember 1.1 est en disponibilité générale (GA) sur Meta Model API, Muse Code et Microsoft Foundry (déploiement Global Standard), tandis qu'il demeure en statut Preview (Pre-GA) sur Google Cloud Vertex AI[18](#source-18).

| Surface ou passerelle | Identifiant exact | Statut (2 janv. 2027) | Alias et spécificités |
| --- | --- | --- | --- |
| Meta Model API | muse-ember-1.1 | GA (Standard) | Base https://api.meta.ai/v1 ; pas de mode Contributor API[32](#source-32). |
| OpenRouter | meta/muse-ember-1.1 | GA | Alias daté meta/muse-ember-1.1-20261208 ; promo :free close[41](#source-41). |
| Google Cloud Vertex AI | meta/muse-ember-1.1 | Preview (Pre-GA) | ID brut muse-ember-1.1 sur endpoint global Responses[18](#source-18). |
| Microsoft Foundry (Azure) | muse-ember-1.1 | GA | Déploiement Global Standard ; Muse Code 1.5.1+ pris en charge[26](#source-26). |
| Cloudflare / Vercel / LiteLLM | meta/muse-ember-1.1 | GA | Cloudflare AI Gateway (ZDR), Vercel AI Gateway, LiteLLM[45](#source-45). |
| OpenCode / OpenCode Go | opencode-go/muse-ember-1.1 | GA | Route gratuite opencode/muse-ember-1.1-free arrêtée ou limitée[48](#source-48). |

Muse Ember 1.1 ne possède aucune variante architecturale distincte (rapide, mini, contexte étendu ou cybersécurité) : un unique point de contrôle propriétaire à 1 million de tokens dessert tous les usages, modulé uniquement par ses six niveaux d'effort[12](#source-12). Aucune date de retrait n'est annoncée pour muse-ember-1.1 ni pour muse-ember-1.0, toujours accessible bien que signalé comme obsolète par Artificial Analysis[51](#source-51).

Deux changements de service sans révision annoncée des poids ont été observés après le lancement. Premièrement, les quotas Meta Model API ont été relevés de 150 RPM / 3M TPM (semaine gratuite) à 3 000 RPM / 4M TPM par équipe sur la documentation en vigueur[9](#source-9). Deuxièmement, muse-ember-1.1 a été intégré à la liste officielle des modèles éligibles au ZDR après le 12 décembre 2026[10](#source-10). Parallèlement, les mesures Artificial Analysis ont évolué entre le 9 décembre (382 tokens/s, 96K tokens de sortie) et fin décembre (276 tokens/s, 115K tokens de sortie), sous l'effet conjugué de la montée en charge et de la révision v5.0.2 vers v5.1.1 de l'indice[15](#source-15).

### À ne pas confondre

| Modèle voisin | Éditeur et sortie | Écarts clés avec Muse Ember 1.1 | Risque d'erreur d'attribution |
| --- | --- | --- | --- |
| Muse Ember 1.0 (muse-ember-1.0) | Meta, 9 nov. 2026 | 0,10 / 0,50 USD ; falaise 3x au-delà de 200K ; 408 tok/s ; hallucinations 17,4 %[9](#source-9). | Scores AA v5.0.2 (36), falaise >200K et bug cline#16011. |
| Ember-1 | Fireworks AI, fin 2026 | Préversion entraînée sur Kimi K3 ; 20,2 % sur TB 4.1 (19,48 USD)[55](#source-55). | Homonyme exact ; évalué sur SWE-bench Multimodal (pas Meta)[57](#source-57). |
| Muse Glimmer 1.5 (30B) | Meta, 18 déc. 2026 | Poids ouverts Apache 2.0 ; sans audio ; AA Index 31 ; CWE-Bench-AA 70,8 %[58](#source-58). | Attribution erronée du score CWE-Bench ou de l'exécution locale. |
| Muse Spark 1.3 (muse-spark-1.3) | Meta, sept. 2026 | 1,25 / 4,25 USD ; défaut high ; AA-Omniscience 23,8 contre 6,8[60](#source-60). | Confusion de palier tarifaire ou de fiabilité factuelle. |
| Muse Wonder et Wonder Full | Meta, oct. 2026 | 4,00 / 20,00 USD (API) ; Wonder Full exclusif à Muse Code ; AA Index 40 et 46[60](#source-60). | Confusion avec le modèle planificateur qui pilote Ember. |
| Tinsel Alpha | Meta (furtif), déc. 2026 | Préversion furtive de Muse Ember 1.1 figée sur l'effort max[37](#source-37). | Plafond de sortie 943K spécifique au listing OpenRouter furtif[37](#source-37). |

### Disponibilité dans les harnais Takt et l'écosystème

| Harnais | Disponibilité | Accès et contraintes constatées |
| --- | --- | --- |
| Muse Code (Meta) | Natif | Pay-as-you-go et tous plans (5 à 200 USD/mois) ; Azure pris en charge dès v1.5.1[32](#source-32). |
| OpenCode | Natif | Provider Meta, OpenCode Go (10 à 40 USD/mois) ; 2e modèle le plus utilisé (18,19M sessions)[1](#source-1). |
| Claude Code | BYOK (Messages API) | Officiellement documenté par Meta (ANTHROPIC\_DEFAULT\_HAIKU\_MODEL et sous-agents)[60](#source-60). |
| Codex CLI / app / ext. | BYOK (Responses API) | Compatible via Meta Model API ou passerelle OpenCode Go / Magpie ; hors plan ChatGPT[65](#source-65). |
| Grok Build (ex-Cursor) | Natif (tiers) et BYOK | Disponible dans le sélecteur (Muse Ember 1.1 1M Max) ; mesuré sur CursorBench 4.1[67](#source-67). |
| GitHub Copilot | Non natif (BYOK tiers) | Absent du catalogue natif ; utilisable via l'extension VS Code meta-spark-for-copilot[63](#source-63). |
| Antigravity (app/CLI/IDE) | Non natif | Catalogue limité à Gemini et Claude 5.5 ; BYOK non ouvert aux modèles Meta[71](#source-71). |
| DeepSeek Harness / Mistral Vibe / Kimi Code / Qwen Code | Non natif | Pas d'intégration native ; routage manuel OpenAI-compatible théorique non vérifié partout[74](#source-74). |
| Autres harnais majeurs | Natif ou BYOK | Cline (liste recommandée), muxcode (défaut inclus), Command Code, Kilo Code, Hermes, Kodus, OpenBot, Atomic Agent[22](#source-22). |

## 3. Ce que l'éditeur annonce

### Architecture, capacités et éléments non divulgués

Meta positionne Muse Ember 1.1 comme son modèle d'exécution économique destiné aux étapes répétitives des agents : appels d'outils, sous-tâches de codage, extraction documentaire et routage massif[31](#source-31). Selon l'annonce du 8 décembre 2026 et le billet développeur associé, Meta a reconstruit l'architecture de service autour d'une attention clairsemée (sparse attention) limitant la hausse du coût de calcul sur les longs prompts[10](#source-10). D'après les estimations d'infrastructure publiées par Meta, décoder un token avec 256K tokens de contexte coûte désormais autant qu'avec 48K tokens sur Muse Ember 1.0 : le facteur de coût relatif (base 1,0 pour Ember 1.0 à 32K) passe de 3,5–3,8 à 1,0–1,2 à 256K tokens, et de 11,9–13,1 à 1,9–3,5 à 1 million de tokens[21](#source-21).

Sur le plan fonctionnel, le modèle accepte nativement cinq modalités en entrée — texte, image, vidéo, audio et PDF — et génère exclusivement du texte[32](#source-32). Il annonce une fenêtre de contexte de 1 048 576 tokens, une sortie maximale de 524 288 tokens, l'appel d'outils (natif et MCP), les sorties structurées, l'utilisation d'ordinateur et la recherche web (web\_search)[18](#source-18). En revanche, Meta ne divulgue aucun nombre de paramètres (totaux ou actifs), aucune topologie interne, aucun volume de tokens d'entraînement, aucune date de coupure des connaissances (knowledge cutoff) et aucune system card détaillée en dehors d'une note de méthodologie d'évaluation[1](#source-1).

### Sécurité déclarée par l'éditeur

Meta indique avoir testé Muse Ember 1.1 sous son Meta Superintelligence Scaling Framework dans trois catégories de risques : agents chimiques et biologiques, cybersécurité et perte de contrôle[36](#source-36). Après atténuation, l'éditeur affirme que le modèle reste sous ses seuils de haut risque dans les trois domaines et partage le même entraînement de sûreté et les mêmes filtres API que le reste de la gamme Muse[36](#source-36). Aucun protocole complet ni chiffre de red-teaming n'est publié dans l'annonce.

### Scores publiés par l'éditeur (exclus de la notation Takt)

Le tableau suivant réunit les résultats publiés par Meta dans ses annonces des 8 et 11 décembre 2026 (research.meta.ai/blog/muse-ember-1-1, dev.meta.ai/models/muse-ember et research.meta.ai/blog/psival)[8](#source-8). Tous les modèles y sont configurés à l'effort max, sauf Claude Haiku 5.5 configuré à high sur Agent Arena Index et Arena-3D[85](#source-85). Bien que certaines lignes reprennent des évaluations Artificial Analysis (v5.0.2 alors en vigueur) ou Vals AI, cette sélection relève de la communication éditeur et reste strictement séparée des 18 mesures indépendantes Takt.

| Benchmark (tableau Meta) | Origine | Ember 1.1 (max) | Ember 1.0 (max) | Haiku 5.5 (max) | GPT-6 Luna (max) |
| --- | --- | --- | --- | --- | --- |
| Agents' Last Exam v1.0 (Linux, 100/105) | Interne Meta | 66,4 % | 61,6 % | 57,0 % | 57,1 % |
| Personal Superintelligence Index (PSI) | Interne Meta (8 tests) | 50,6 | 46,7 | Non cité (36,1 en nov.) | 37,8 |
| OSWorld 2.1 (108 tâches, partiel / binaire) | Interne Meta | 75,7 % / 39,1 % | 69,5 % / 33,8 % | 68,9 % / 27,8 % | 50,5 % / 17,0 % |
| PerceptionBench (avec outils) | Interne Meta | 84,2 % | 80,6 % | Non cité | Non cité |
| PSIVal v0.2.5 (moy. / Pass@5 / Pass^5) | Interne Meta (11 déc.) | 10,9 % / 32,4 % / 0,0 % | 8,1 % / 16,2 % / 2,7 % | Non testé | Non testé |
| AA Intelligence Index v5.0.2 (repris Meta) | AA repris Meta | 41 (40,8) | 36 | 37 | 28 |
| Terminal-Bench 4.1-AA (mini-swe-agent) | AA repris Meta | 54,0 % | 41,9 % | 33,3 % | 12,6 % |
| Coding Agent Index-AA v2.1 | AA repris Meta | 46 (Muse Code) | 40 (Muse Code) | 30 (Claude Code) | 26 (Codex) |
| FrontierCode 2.0.1-AA | AA repris Meta | 29,7 % | 27,0 % | 34,9 % | 25,2 % |
| AutomationBench-AA (pass@1 strict) | AA repris Meta | 42,2 % | 37,8 % | 13,9 % | 20,2 % |
| GDP.pdf-AA (v1.0) | AA repris Meta | 27,4 % | 22,8 % | 20,8 % | 22,8 % |
| Arena-3D (Elo) / Agent Arena Index (8 déc.) | Arena repris Meta | 1 690 / 1 125 | 1 577 / 1 098 | 1 630 (high) / 1 103 (high) | 1 586 / 1 100 |
| Vals Index v2.2 | Vals repris Meta | 61,7 % | 58,1 % | 57,0 % | 50,3 % |

Sources de ce tableau éditeur :[8](#source-8).

## 4. Relevé des mesures Takt

Le tableau ci-dessous recense uniquement les 18 mesures indépendantes servant au calcul des 7 notes de rôles Takt. Sur l'échelle d'effort Takt (none, minimal, low, medium, high, xhigh, max), le niveau none est refusé par l'API (HTTP 400)[12](#source-12) et les niveaux minimal, low et medium ne sont évalués sur aucun des 18 classements ci-dessous. Seuls high, xhigh et max disposent de relevés publiés.

| Rôle et test (version) | high | xhigh | max | Harnais et date | Source directe |
| --- | --- | --- | --- | --- | --- |
| 1\. Lead — AA Intelligence Index v5.1.1 | 33,8 pts (arr. 34) | 35,7 pts (arr. 36) | 37,4 pts (arr. 37) | Suite AA 9 tests ; 31 déc. 2026[5](#source-5) | https://artificialanalysis.ai/models/muse-ember-1-1 |
| 2\. Lead — Arena Steerability (brut / index) | Non mesuré | Non mesuré | \-2,4 brut relatif (#55, -2,6 ant.) ; 1 074 Agent / 1 142±29 Steering | Arena Agent (81 766–113 135 sess.) ; 28 déc.–1er janv.[91](#source-91) | https://arena.ai/leaderboard/agent/models/muse-ember-1.1-max-bglv |
| 3\. Bâtisseurs — AA Coding Agent Index v2.1 | Non mesuré | Non mesuré | 45,94 pts (arr. 46) | Muse Code (3 essais) ; 28 déc. 2026[2](#source-2) | https://artificialanalysis.ai/agents/coding-agents/muse-code |
| 4\. Bâtisseurs — Arena agent\_task\_outcome\_explicit | Non mesuré | Non mesuré | Task Compl. 1 107 (#52/83) ; agent\_task\_outcome\_explicit 0,0028, soit 0,3 (IC -0,7 à 1,3 ; 45 571 sess. ; 52e) | Arena Agent (113 135 sess.) ; 28 déc. 2026[91](#source-91) | https://arena.ai/leaderboard/agent/task-feedback/models/muse-ember-1.1-max-bglv |
| 5\. Architectes — Code Arena WebDev (Elo) | Non mesuré | Non mesuré | 1 656 ± 10 Elo (#36/180, 3 944 votes) | Arena WebDev ; 29 déc. 2026[99](#source-99) | https://arena.ai/leaderboard/code/webdev/models/muse-ember-1.1-max-bglv |
| 6\. Architectes — Vals Vibe Code Bench v1.1.1 | Non mesuré | Non mesuré | 70,94 % (#21–29, 0,049 USD/tâche) | OpenHands ; 31 déc. 2026[100](#source-100) | https://www.vals.ai/models/meta\_muse-ember-1-1 |
| 7\. Chirurgiens — AA FrontierCode-AA 2.0 | 25,9 % | 27,0 % | 29,7 % (27,6 % en Muse Code) | AA standard / Muse Code ; 31 déc. 2026[6](#source-6) | https://artificialanalysis.ai/evaluations/frontiercode-2-0 |
| 8\. Chirurgiens — Collinear CWE-bench v2 | Absent / Non mesuré | Absent / Non mesuré | Absent / Non mesuré | Aucune mesure réelle au 1er janv. 2027[58](#source-58) | https://www.benchleader.com/benchmarks/aa\_cwe\_bench |
| 9\. Chirurgiens — Vals SWE-bench Multimodal | Absent / Non mesuré | Absent / Non mesuré | Absent / Non mesuré | Absent du board au 31 déc. 2026[105](#source-105) | https://www.vals.ai/benchmarks/swebench-multimodal |
| 10\. Data — AA SWE-Atlas-QnA-AA | Non mesuré | Non mesuré | 61,29 % (arr. 61 %) | Muse Code (124 tâches, 3 essais) ; 28 déc. 2026[3](#source-3) | https://artificialanalysis.ai/agents/coding-agents/muse-code |
| 11\. Data — Tarif API standard (1M tokens) | 0,07 / 0,35 / 0,002 USD | 0,07 / 0,35 / 0,002 USD | 0,07 / 0,35 / 0,002 USD (entrée / sortie / cache) | Tarif plat tout effort et contexte ; 1er janv. 2027[9](#source-9) | https://dev.meta.ai/docs/pricing-rate-limits |
| 12\. Joker — AA Terminal-Bench-Science 0.1 | 25,7 % (24,3 % au 22 déc.) | 30,0 % | 29,0 % (27,1 % au 9 déc.) | AA mini-swe-agent ; 25–31 déc. 2026[13](#source-13) | https://artificialanalysis.ai/models/muse-ember-1-1 |
| 13\. Joker — AA HLE-Diamond | 27,6 % | 30,0 % | 29,0 % | AA sans outils ; 25–31 déc. 2026[13](#source-13) | https://artificialanalysis.ai/models/muse-ember-1-1 |
| 14\. Auditeurs — Kodus Code Review Bench (Balanced) | Non mesuré | Non mesuré | F2 = 43,5 / 100 (#5/22, préc. 56,3 %, rap. 41,2 %) | Harnais Kodus (défaut max, 30 PR) ; 14–20 déc. 2026[25](#source-25) | https://codereviewbench.com/model/muse-ember-1.1 |
| 15\. Auditeurs — MacroscopeBench | Absent / Non mesuré | Absent / Non mesuré | Absent / Non mesuré | Non évalué au 2 janv. 2027[113](#source-113) | https://macroscope.com/content/ai-code-review-benchmark-best-models |
| 16\. Auditeurs — IronBee revue LLM | Absent / Non mesuré | Absent / Non mesuré | Absent / Non mesuré | Étude publiée oct. 2026 (antérieure)[114](#source-114) | https://github.com/ironbee-ai/code-review-benchmarks |
| 17\. Auditeurs — Précision PR CodeRabbit | Absent / Non mesuré | Absent / Non mesuré | Absent / Non mesuré | Non mesuré par modèle[115](#source-115) | https://www.marktechpost.com/2026/12/26/best-ai-code-review-tools/ |
| 18\. Auditeurs — Précision PR Qodex / AACR-Bench | Absent / Non mesuré | Absent / Non mesuré | Absent / Non mesuré | Non évalué au 2 janv. 2027[117](#source-117) | https://openqodex.com/benchmark |

### Notes méthodologiques pour la revue croisée Takt

Quatre précisions évitent toute erreur d'import dans Takt. Premièrement, sur la mesure 4 (Arena agent\_task\_outcome\_explicit), Arena a renommé le signal *Confirmed Success* en *Task Completion* sans modifier la mesure[96](#source-96) : Muse Ember 1.1 (max) y obtient 1 107 sur l'échelle indexée Arena (#52/83) et 1 093 ± 9 sur le Task Outcome Index (#47/83, 57 691 sessions)[91](#source-91) ; l'agrégateur MyPriors rapporte 0,0 sur l'échelle relative *Confirmed success* (non datée)[98](#source-98), et le fichier agent\_task\_outcome\_explicit d'Arena sur Hugging Face donne 0,0028, soit 0,3 sur l'échelle ×100 (IC -0,7 à 1,3 ; 45 571 sessions ; 52e), au 28 décembre 2026, contre 0,0 (57e) au 23 décembre. La valeur -0,01029 (IC -0,0194 à -0,0012) vient d'un autre tableau, agent, et ne doit pas être importée ici[97](#source-97). Deuxièmement, sur la mesure 2 (Steerability), -2,4 correspond à l'effet relatif centré sur zéro (échelle IPS multipliée par 100 sur BenchLeader) et 1 074 à l'échelle indexée Agent Arena[91](#source-91). Troisièmement, les scores CWE-bench affichés par BenchGap (≈50,6 % en v2 et ≈57,4 % en v1) sont des estimations par calibration et non des mesures réelles : ils sont exclus[120](#source-120). Quatrièmement, sur la précision en revue de PR réelles (seuil critique de bruit Takt à 40 %), seule la mesure Kodus existe : 56,3 % en mode Balanced (103/183 commentaires) et 47,9 % en mode Heavy (124/259 commentaires)[25](#source-25).

## 5. Autres mesures indépendantes et écarts avec l'éditeur

### Autres évaluations indépendantes notables

Entre le 8 et le 31 décembre 2026, Muse Ember 1.1 a été mesuré sur une vingtaine d'évaluations indépendantes supplémentaires couvrant le terminal, l'ingénierie logicielle, la finance, le droit, l'analyse de données et la sûreté.

| Benchmark (version) | Organisme / Harnais | Effort | Score Muse Ember 1.1 | Coût, durée et remarques |
| --- | --- | --- | --- | --- |
| Terminal-Bench 4.1 | AA (mini-swe-agent) | high / xhigh / max | 41,9 % / 45,5 % / 54,0 % | #21/107 à max ; 49,0 % dans Muse Code ; 47,27 % à xhigh Muse Code[13](#source-13). |
| Terminal-Bench 4.1 / 4.0 | Vals AI (Mini-SWE-agent) | max | 44,95 % (v4.1) / 45,96 % (v4.0) | 0,12 USD/tâche ; 32 min 55 s sur v4.0[56](#source-56). |
| CursorBench 4.1 | Cursor (Cursor agent) | low à max (5 niveaux) | 38,6 % à 47,1 % | 0,02 à 0,06 USD ; 57 à 112 étapes ; 20,2K à 54,9K tokens[67](#source-67). |
| VulcanBench Frontier v4 | VulcanBench (Muse Code 1.4.28) | low à max (115 runs) | 84,53 / 81,55 / 85,59 / 85,44 / 84,58 | Pic à high (#64/106) ; 18/23 passées à max ; 0,079–0,136 USD[124](#source-124). |
| AA-Omniscience v1.1 (3 000 q.) | Artificial Analysis (sans outils) | high / xhigh / max | Exact. 24,7 / 24,5 / 25,0 % ; Net 8,3 / 9,4 / 6,8 | Hallucinations max 24,2 % (xhigh 20,1 %, high 21,7 %)[5](#source-5). |
| AutomationBench-AA v1.5 | Artificial Analysis | high / xhigh / max | 57,6 % / 58,7 % / 61,4 % | Complétion d'objectifs (distinct du 42,2 % strict Tasks Completed)[5](#source-5). |
| GDP.pdf v1.1 / AA-Briefcase v1.1 | Artificial Analysis | high / xhigh / max | GDP 43,8 / 44,8 / 43,0 % ; Briefcase 1 432 / 1 464 / 1 568 | xhigh bat max sur GDP.pdf (#10)[5](#source-5). |
| FrontierPhysics / CritPt v2 Hard | Artificial Analysis (Stirrup) | high / xhigh / max | Physics 6,5 / 7,5 / 7,0 % ; CritPt Hard 46,5 % (max) | CritPt v2 complet : 68,0 %[13](#source-13). |
| AA-3D v2 / DesignArena | AA (Stirrup) / DesignArena | max | 1 101 Elo (#10/34) / 1 437–1 440 Elo (#7–10) | 0,07 USD (AA-3D) ; 0,019 USD (DesignArena, 3 485 votes)[2](#source-2). |
| Vals Index / Legal / HLAB-Vals-1.1 | Vals AI | max | 61,72 % / 76,59 % / 27,92 % (#1/59 sur HLAB) | 0,142 USD (Index), 0,08 USD (HLAB), 0,04 USD (Finance 60,62 %)[21](#source-21). |
| LiveBench 2.0 (16 déc. 2026) | LiveBench | max | Research 90,9 % ; Reason 90,6 % ; Data 80,0 % | Design 70,7 % ; Browser 63,7 % ; Coding 56,8 % ; Long Agent 40,1 %[20](#source-20). |
| Epoch AI (Maths / Sciences / Faits) | Epoch AI Benchmarking Hub | max | AIME 99,7 % ; GPQA 92,3 % ; FMath T1–3 80,0 % | FMath T4 65,9 % ; SimpleQA Verified 29,6 %[16](#source-16). |
| DataAnalyticsBench (43 q.) | Plotly (Studio Embedded) | Défaut (max) | 38/43 (B+, #28/67) | 0,80 USD/run, 18 s médiane/q., 25 min total ; 1 essai unique[129](#source-129). |
| ProgramBench / AI Coding Daily | ProgramBench / OpenCode | max | 3,5 % (200 prog.) / 83,04 / 100 (#23) | 0,03 USD/prompt sur AI Coding Daily (19,24/20 Bug Fixing)[35](#source-35). |
| AA-InboxBench / MLCR-AA / ATLAS-Fin | Artificial Analysis | max | 0,0 % / 22,8 % / 10,0 % | Aucun scénario réussi 3 fois sur 3 sur InboxBench (0,029 USD)[7](#source-7). |
| BenchLeader Index (composite) | BenchLeader (1er janv. 2027) | xhigh / max | 61,5 (#71) / 61,8 ± 3,3 (#65/400) | Modèle le moins cher du top 100 (Maths 69, Code 68, Savoir 53)[16](#source-16). |
| Éval production mux (94 tâches) | Blog produit mux (Cloudflare ZDR) | max | Bat DeepSeek V4.1 Flash (exactitude et faux positifs) | Évaluation éditeur de harnais ; adopté par défaut dans muxcode[80](#source-80). |

### Écarts avec les chiffres de l'éditeur et explications

Six écarts majeurs séparent la communication de lancement du 8 décembre 2026 des relevés indépendants de fin décembre.

1.  **Baisse sur l'Artificial Analysis Intelligence Index (41 chez Meta contre 37,4 en v5.1.1)** : le tableau Meta reprend l'indice v5.0.2 du 8–9 décembre (40,76 points pour 0,077 USD par tâche)[67](#source-67). L'ajout de FrontierPhysics dans la v5.1 puis v5.1.1 — où Ember 1.1 n'atteint que 7,0 % — ramène son score à 37,4 points et porte le coût mesuré à 0,0932 USD par tâche[5](#source-5).
2.  **Dépendance au harnais sur Terminal-Bench 4.1 (54,0 % contre 44,95 % à 49,0 %)** : le chiffre de 54,0 % mis en avant par Meta provient du passage Artificial Analysis sous mini-swe-agent[21](#source-21). Dans Muse Code (Coding Agent Index), le score descend à 49,0 %, et dans l'évaluation indépendante de Vals AI sous Mini-SWE-agent, il atteint 44,95 %[56](#source-56).
3.  **Écart entre crédit partiel et réussite complète sur OSWorld 2.1 (75,7 % contre 39,1 %)** : Meta exécute les 108 tâches dans son propre framework interne (hors runner officiel) et met en avant le score partiel de 75,7 %, alors que 60,9 % des tâches échouent à la réussite binaire complète[133](#source-133).
4.  **Recul sur l'Agent Arena Index (1 125 le 8 décembre contre 1 091 le 28 décembre)** : après montée en charge à 113 135 sessions et durcissement de la méthodologie d'Arena le 15 décembre (audit intégral par panel multi-juges capturant les échecs implicites et actions non autorisées), Muse Ember 1.1 a perdu 34 points pour finir 49e sur 83[21](#source-21).
5.  **Débit inférieur aux premières mesures** : la vitesse relevée par Artificial Analysis est passée de 382 tokens/s (TTFA de 7,7 s) le 9 décembre à 276 tokens/s (TTFA de 15,83 s à max) fin décembre[15](#source-15), et la télémétrie OpenRouter mesure seulement 186 à 190 tokens/s sur l'endpoint direct Meta contre 314 à 318 tokens/s sur Google Vertex[42](#source-42).
6.  **Angle mort sur les hallucinations** : la table de lancement omet AA-Omniscience v1.1, où le gain d'exactitude (+3,9 points) s'accompagne d'une dégradation de +6,8 points du taux d'hallucination (17,4 % à 24,2 %) due à une baisse des abstentions[2](#source-2).

## 6. Niveaux d'effort et pièges d'effort

### Paramètres acceptés, valeurs par défaut et conversions silencieuses

Muse Ember 1.1 est un modèle à raisonnement permanent. Sur l'échelle Takt (none, minimal, low, medium, high, xhigh, max), il accepte exactement six paliers de minimal à max (reasoning\_effort sur Chat Completions, reasoning.effort sur Responses API) et **refuse none avec une erreur HTTP 400** sur Meta Model API, Google Cloud et OpenRouter[12](#source-12). Lorsque le paramètre est omis, le défaut est **max** — niveau le plus lent et le plus coûteux — contrairement à Muse Spark qui démarre à high[12](#source-12). Les tokens de raisonnement sont facturés au tarif de sortie (0,35 USD/1M) et décomptés du plafond max\_output\_tokens / max\_tokens[12](#source-12).

| Outil ou surface | Niveaux acceptés | Défaut | Niveau refusé ou converti silencieusement |
| --- | --- | --- | --- |
| Meta Model API / Vertex / Azure Foundry | minimal, low, medium, high, xhigh, max | max | none renvoie HTTP 400 ; aucune conversion silencieuse[12](#source-12). |
| Muse Code (CLI) | minimal à max (/effort ou config) | max | none absent ; sur Azure Foundry, Ember garde max (Spark/Wonder limités à xhigh)[44](#source-44). |
| OpenCode / CursorBench | minimal à max (5 à 6 niveaux) | max | Variantes explicites #minimal à #max[49](#source-49). |
| Extension VS Code meta-spark-for-copilot | minimal à max | medium | Défaut abaissé à medium côté extension BYOK[63](#source-63). |
| Vercel AI Gateway | Schéma none à xhigh + provider-default | provider-default | none échoue en amont ; max absent du type documenté[46](#source-46). |
| Pydantic AI (versions 2.79.0 et ant.) | Bug de préfixe (#16874) | max forcé | **Conversion silencieuse** : thinking='low' ignoré, Meta applique max (corrigé #16887)[135](#source-135). |
| Grok Build (Cursor Cloud Agent Projects) | UI jusqu'à Max | Bug muse-ember-1.1 nu | **Perte silencieuse** du palier Max sur les workers si model est omis[68](#source-68). |

### Qualité, coût, durée par niveau et non-monotonicité

Les mesures multi-efforts indépendantes démontrent que monter l'effort ne garantit pas un gain de qualité. Sur Artificial Analysis v5.1.1, xhigh bat max sur quatre sous-épreuves sur six (HLE-Diamond, Terminal-Bench-Science 0.1, GDP.pdf v1.1 et non-hallucination AA-Omniscience), tandis que max domine nettement sur le codage terminal et d'ingénierie[5](#source-5). Sur VulcanBench Frontier v4 (115 runs dans Muse Code 1.4.28), la courbe est non monotone : high décroche le meilleur score combiné (85,59) et medium accuse un creux (81,55, ou 78,00 en comptant son unique timeout de 3 heures à zéro), bien que max résolve le plus grand nombre de tâches (18/23)[124](#source-124). À l'opposé, CursorBench 4.1 progresse de manière monotone de low (38,6 %) à max (47,1 %)[67](#source-67).

| Effort | AA Index v5.1.1 (coût / durée) | AA code (TB 4.1 / FC 2.0) | AA sciences & docs (HLE / TBS / GDP) | AA Non-halluc. (Net) | VulcanBench v4 (pass) / CursorBench 4.1 |
| --- | --- | --- | --- | --- | --- |
| minimal | Non mesuré | Non mesuré | Non mesuré | Non mesuré | Non mesuré (Bug Hunt 21,0 %[16](#source-16)) |
| low | Non mesuré | Non mesuré | Non mesuré | Non mesuré | 84,53 (15/23, 0,079 USD) / 38,6 % (0,02 USD)[67](#source-67) |
| medium | Non mesuré | Non mesuré | Non mesuré | Non mesuré | 81,55\* (13/23) / 42,5 % (0,03 USD)[67](#source-67) |
| high | 33,8 (0,066 USD / 4,7 min) | 41,9 % / 25,9 % | 27,6 % / 25,7 % / 43,8 % | 78,3 % (8,3) | **85,59** (15/23) / 45,8 % (0,04 USD)[62](#source-62) |
| xhigh | 35,7 (0,080 USD / 6,0 min) | 45,5 % / 27,0 % | **30,0 % / 30,0 % / 44,8 %** | **79,9 % (9,4)** | 85,44 (15/23) / 46,2 % (0,05 USD)[13](#source-13) |
| max | **37,4** (0,093 USD / 6,9 min) | **54,0 % / 29,7 %** | 29,0 % / 29,0 % / 43,0 % | 75,8 % (6,8) | 84,58 (18/23, 0,099 USD) / **47,1 %** (0,06 USD)[5](#source-5) |

Note VulcanBench : à medium, le score tombe à 78,00 avec le timeout de 3 heures compté à 0 ; à max, un run réussi n'a pas de note de qualité de code publiée[124](#source-124). Sur le banc d'essai praticien d'Aleksei Aleinikov (24 tâches de code, blog technique), medium et high résolvent chacun 22/24 (medium étant 20 % moins cher), xhigh résout moins de tâches que high pour un coût supérieur, et max résout 23/24 à 0,0094 USD par tâche (1,8x le coût de high et 4x les tokens de minimal, qui coûte 0,0024 USD)[14](#source-14). Un autre test praticien sur 24 PR réelles (r/DeepSeek) confirme que les paliers intermédiaires sous-performent et recommande max ou low[23](#source-23).

![Graphique 1 — muse-ember-1-1](/reports/modeles/muse-ember-1-1/image2.png)

### Pièges d'effort et contrôle du seuil de 7 USD

Trois pièges opérationnels découlent de ce comportement.

1.  **Sur-réflexion coûteuse sur les tâches simples** : dans l'essai d'Aleksei Aleinikov, un parseur d'expressions réussissant 35 tests sur 35 consomme 958 tokens (2 secondes) à minimal contre 20 018 tokens (42 secondes) à max, soit un facteur 21 sans bénéfice[14](#source-14). Pour classer 100 000 tickets, le défaut max revient à 13,31 USD ; même à minimal (110 tokens par ticket), la facture reste à 4,58 USD contre 2,06 USD sur GPT-6 Luna avec raisonnement coupé (none, 20 tokens par ticket)[14](#source-14).
2.  **Troncature silencieuse de la réponse visible** : à max, la pensée interne consomme en moyenne 67 % des tokens de sortie (77K sur 115K tokens sur AA Index)[16](#source-16). Un max\_output\_tokens trop bas se remplit entièrement en réflexion et tronque ou vide la réponse finale[12](#source-12).
3.  **Absence de dérive au-delà de 7 USD par tâche** : même à max, aucun test indépendant ne s'approche du seuil Takt de 7 USD par tâche (0,06 USD sur CursorBench, 0,077 USD sur Coding Agent Index, 0,093 USD sur AA Intelligence Index, 0,099 USD sur VulcanBench, 0,25 USD sur PSIVal, 0,80 USD pour l'examen complet de 43 questions Plotly)[8](#source-8). Passer de xhigh à max sur AA Index ne coûte que 0,013 USD de plus par tâche (+16 %) pour +8,5 points sur Terminal-Bench 4.1 et +2,7 points sur FrontierCode 2.0, mais double presque l'attente avant première réponse (15,83 s contre 7,91 s) et fait perdre 1 à 4 points sur la factualité et les sciences[5](#source-5).

## 7. Contexte long et compaction

### Tailles annoncées et plafonds réels par harnais

Muse Ember 1.1 expose une fenêtre de contexte de **1 048 576 tokens** (1 024 K), **partagée** entre l'entrée (instructions, historique, fichiers, médias) et le budget de sortie demandé (max\_output\_tokens, raisonnement inclus)[10](#source-10). Les deux limites ne s'additionnent pas : dépasser la fenêtre renvoie une erreur HTTP 400 sans troncature automatique[10](#source-10).

Le plafond officiel de sortie est de **524 288 tokens** (512 K) sur Meta Model API, Muse Code, Google Cloud Vertex AI et LiteLLM[18](#source-18). Meta ne publie pas de plafond de sortie différencié entre exécution synchrone et asynchrone (background: true sur la Responses API) — ce point reste **Non documenté**. En revanche, le mode synchrone subit des timeouts serveur HTTP 504 (durée totale hors streaming, ou attente du premier événement en streaming sur les prompts longs non cachés), alors que background: true supprime ces timeouts au prix d'une **limite stricte de 1 MiB (1 048 576 octets) sur le corps JSON de la requête** et d'une incompatibilité avec ZDR[28](#source-28). Les harnais tiers modifient ces bornes : OpenCode Go limite la sortie à **270K tokens**[50](#source-50), Command Code déclenche son auto-compaction par défaut à **256K tokens**[142](#source-142), et la fiche Vercel AI Gateway indique 1 048 576 tokens en sortie (écart probable avec les 524 288 officiels de Meta)[46](#source-46).

### Qualité par palier et seuil fiable mesuré

Aucune évaluation indépendante par palier (128K, 256K, 512K, 1M) n'existe à ce jour pour Muse Ember 1.1. Le modèle est **Absent du classement / Non mesuré** sur **AA-LCR v1.1**, **MRCR v2**, **RULER**, **LongBench v2**, **NoLiMa** et **Fiction.liveBench**, et BenchLeader marque sa catégorie Long Context comme non mesurée faute de données[143](#source-143).

Les rares indices empiriques incitent à la prudence. Sur MLCR-AA (raisonnement médical en contexte long, Artificial Analysis, max), Muse Ember 1.1 obtient **22,8 %** (en progrès face aux 18,3 % d'Ember 1.0, mais bas en absolu)[21](#source-21). Sur les longs documents structurés, il se comporte mieux : **44,8 %** à xhigh (#10) et **43,0 %** à max sur GDP.pdf v1.1[5](#source-5), et **27,92 %** (#1 sur 59 modèles) sur HLAB-Vals-1.1[127](#source-127). Dans la recette éditeur find-the-one-photo, un prompt unique de 675K tokens (index texte de 10 000 photos) répond en 12,9 à 15,7 s (contre 47,0 à 63,9 s sur 1.0) et trouve l'entrée attendue sur l'exemple publié, mais ce test éditeur reste une recherche simple[150](#source-150). Côté terrain, un utilisateur d'OpenCode signale une dégradation sévère (context rot) autour de **500K tokens** avec perte de l'objectif et échecs d'outils basiques, tandis qu'un autre préconise de compacter dès **300K tokens**[151](#source-151).

Le **seuil fiable mesuré** (critique au-delà de 250K et 300K pour le rôle Joker) est donc **Non documenté**. En production, il convient de compacter préventivement entre 200K et 300K tokens plutôt que de s'appuyer sur la pleine fenêtre de 1M.

### Compaction

Dans Muse Code, la commande /compact remplace l'historique ancien par un résumé généré (avec perte de verbatim, relecture automatique de CLAUDE.md depuis le disque et exécution des hooks PreCompact et PostCompact), en complément d'une compaction automatique à l'approche de la limite[153](#source-153). Sur les 115 traces VulcanBench (Muse Code 1.4.28), 17 compactions et 134 appels d'observateur de rappel d'objectif ont été déclenchés (+11 % de coût additionnel, soit 1,23 USD sur 11,31 USD)[137](#source-137). Sur le benchmark interne PSIVal (fenêtre fixée à 256K), Ember 1.1 a subi jusqu'à 13 compactions par scénario, perdant des consignes anciennes et ne validant aucune répétition complète (0,0 % Pass^5)[155](#source-155).

Sur la Responses API, Meta recommande de compacter par tours entiers : garder les blocs encrypted\_content de la boucle d'outils en cours, écarter ceux des tours clos (ne jamais rejouer un ID rs\_ sans contenu chiffré sous peine d'HTTP 400) et contrôler le volume via POST /v1/responses/input\_tokens[157](#source-157). Dans Codex relié à OpenCode Go via Magpie (yetone/magpie#10561), la compaction native échouait en HTTP 400 passé 270K tokens (corrigé en v0.1.6854), mais le blocage du résumé local sur les items agent\_message était encore signalé du 21 au 24 décembre 2026[66](#source-66).

## 8. Usage par rôle Takt et 5 capacités clés

### Évaluation des 7 rôles Takt

| Rôle Takt | Verdict | Effort conseillé | Preuves et limites principales |
| --- | --- | --- | --- |
| Lead | Déconseillé | max (si imposé) | AA Index 37,4 (#28/100), Arena Steerability -2,4 (#55/83), PSIVal Pass^5 0 % ; dérive sans superviseur[5](#source-5). |
| Bâtisseurs | Recommandé (sous-agent) | max (code), high (long), low (trivial) | AA Coding Agent 45,94 (0,077 USD), TB 4.1 54,0 %, CursorBench 47,1 %, VulcanBench 85,59 (high) ; Read Efficiency #60/83, vérif. superficielle[23](#source-23). |
| Architectes UI & Systèmes | Correct (prototypes) | max | WebDev 1 656 Elo (#36, HTML #27, 3D #28), Vibe Code v1.1.1 70,94 % (0,049 USD), DesignArena 1 440 Elo ; React #39, limité en architecture complexe[99](#source-99). |
| Chirurgiens | Faible | max | FrontierCode 2.0 à 29,7 % (Haiku 5.5 à 34,9 %), ProgramBench 3,5 %, Bug Hunt 33,1 % ; absent de CWE-bench v2 et SWE-bench Multimodal[6](#source-6). |
| Data & Éclaireurs | Fortement recommandé | xhigh (docs), low/medium (volume) | 0,07 / 0,002 USD sans falaise, SWE-Atlas-QnA 61,29 %, HLAB #1 (27,92 %), LiveBench Research 90,9 %, DataAnalytics 38/43 ; ancrage requis (24,2 % hallucinations)[9](#source-9). |
| Joker | Non qualifié | xhigh | Solide en maths (FrontierMath 80 %, AIME 99,7 %), mais HLE-Diamond 30,0 %, TB-Science 30,0 %, FrontierPhysics 7,5 %, aucun seuil long contexte validé >250K[13](#source-13). |
| Auditeurs | Pré-filtrage économique | max (Balanced) | Kodus Balanced F2 43,5 (#5/22, 103 bugs, 0,064 USD/PR, 0,019 USD/bug), mais précision 56,3 % (47,9 % Heavy) ; absent de Macroscope/IronBee/AACR[25](#source-25). |

Dans une architecture multi-modèles, Muse Ember 1.1 donne son plein rendement en exécutant parallèle sous supervision : un planificateur frontière (Muse Wonder, Claude Opus 5.6 ou GPT-6.3 Astra) définit les contrats, découpe les fichiers et audite le diff final, tandis qu'Ember 1.1 traite le volume (portages, tests ciblés, extractions sur dépôts ou PDF)[32](#source-32). Un retour d'usage OpenCode avec Opus en contrôleur strict rapporte en moyenne 7 diffs sur 10 fusionnés tels quels, 2 corrigés en quelques secondes et 1 renvoyé[161](#source-161). En revue de PR (rôle Auditeurs), Kodus Code Review Bench illustre bien son positionnement atypique : en mode Balanced, Muse Ember 1.1 trouve davantage de bugs confirmés (103/250, soit 41,2 % de rappel) que Claude Opus 5.5 (29,2 %, 0,715 USD/PR) et GPT-6.1 Sol (30,8 %, 0,787 USD/PR) pour seulement 0,064 USD par PR, mais sa précision reste de 56,3 % (contre 75,3 % pour Opus 5.5, 92,8 % pour GPT-6.1 Sol et 70,6 % — 108/153 commentaires — pour Mistral 5 Flash à 0,144 USD/PR)[25](#source-25). En mode Heavy, il monte à 124 bugs (49,6 % de rappel, 0,141 USD/PR), soit exactement autant que DeepSeek V4.1 Flash 1214 Heavy (0,322 USD/PR), mais au prix de 51 commentaires superflus supplémentaires (47,9 % de précision contre 59,6 %)[25](#source-25).

![Graphique 2 — muse-ember-1-1](/reports/modeles/muse-ember-1-1/image4.png)

### Bilan des 5 capacités binaires Takt

| Capacité binaire Takt | Verdict | Justification sourcée |
| --- | --- | --- |
| Débogage visuel sur captures | Non documenté | Vision native confirmée (OSWorld 2.1 éditeur à 39,1 % binaire, PerceptionBench 84,2 %)[21](#source-21), mais **absent de SWE-bench Multimodal**[105](#source-105) et bug HTTP 400 ouvert sur captures dans VS Code Copilot Chat[164](#source-164). |
| Création d'interface from scratch | Non retenu | Mesuré par plusieurs sources, mais à un niveau trop bas pour valider la capacité : Code Arena WebDev 1 656 Elo (HTML #27), Vals Vibe Code Bench v1.1.1 à 70,94 %, DesignArena 1 440 Elo et AA-3D v2 à 1 101 Elo[2](#source-2). |
| Très grands contextes (> 250K tokens) | Non documenté | Fenêtre 1M sans surcoût, mais **absent** d'AA-LCR v1.1, MRCR v2, RULER et LongBench v2[143](#source-143) ; MLCR-AA faible (22,8 %)[108](#source-108) et context rot rapporté à 500K[151](#source-151). |
| Audit / correction de failles CVE | Non documenté | **Absent** de Collinear CWE-bench v2, CWE-Bench-AA et CyberGym-E2E-AA[58](#source-58) ; seul CyberSecEval-AA (68,7, sûreté et non patching CVE) est mesuré[5](#source-5). |
| Faible hallucination factuelle | Non | Constat indépendant recoupé : **24,2 % d'hallucinations** (25,0 % exactitude) sur AA-Omniscience v1.1 à max et **29,6 %** sur SimpleQA Verified ; régression face à Ember 1.0 (17,4 %)[2](#source-2). |

## 9. Harnais et bugs connus

### Comportement par harnais

La fiabilité de Muse Ember 1.1 dépend directement du protocole employé par le harnais. Dans **Muse Code** (co-entraîné avec la gamme Muse) et **OpenCode** (via @ai-sdk/openai sur /v1/responses), le modèle soutient de longues sessions d'appels d'outils avec un taux d'erreur très faible (0,04 à 0,05 % sur Meta API directe selon OpenRouter) et un taux de cache élevé (93 à 98 %)[1](#source-1). En revanche, les clients s'appuyant sur Chat Completions sans replay de raisonnement chiffré, forçant tool\_choice à "required" ou "none" ou exposant des schémas MCP récursifs rencontrent des rejets HTTP 400 ou des fins de tour prématurées[17](#source-17).

Dans **Claude Code**, Meta documente la configuration sur sa surface Anthropic Messages en imposant ANTHROPIC\_AUTH\_TOKEN (jamais ANTHROPIC\_API\_KEY, dont l'en-tête x-api-key est rejeté) et ENABLE\_TOOL\_SEARCH="true" pour maintenir la recherche d'outils MCP[65](#source-65). Dans **Grok Build (Cursor)**, Muse Ember 1.1 utilise bien sa vision native (contrairement à DeepSeek V4.1 Flash ou GLM 5.3 dégradés vers un légendeur serveur)[168](#source-168), mais deux défauts d'intégration sont rapportés sur le forum Cursor : perte du palier Max sur les workers projet (topic/180461) et routage involontaire vers la clé OpenRouter personnelle (topic/181506) lorsque Use OpenAI API Key reste activé[68](#source-68). Enfin, un défaut côté plateforme Meta affecte tout client OpenAI-compatible (signalé par **Pydantic AI** le 11 décembre 2026) : avec "strict": true sur un schéma d'outil, Meta Model API tronque les chaînes d'arguments au premier caractère <, brisant les appels contenant du HTML, du SVG ou des comparaisons SQL[19](#source-19).

### Tableau des bugs GitHub vérifiables

| Dépôt, issue et lien direct | Harnais et versions (touchée / corrigée) | Statut / Gravité | Symptôme exact | Contournement documenté |
| --- | --- | --- | --- | --- |
| anomalyco/opencode [#45953](https://github.com/anomalyco/opencode/issues/45953) | OpenCode v2.x / corrigé v2.6.3 (#70023) | fixed / Élevée | Un agent OpenCode atteignant sa limite steps envoyait tool\_choice: "none" au dernier tour ; Ember 1.1 rejette en HTTP 400 only "auto" is supported[167](#source-167). | Mettre à jour OpenCode en v2.6.3 ou ultérieure ; imposer tool\_choice: "auto"[167](#source-167). |
| anomalyco/opencode [#70857](https://github.com/anomalyco/opencode/issues/70857) | OpenCode Go/Zen dev 6eb263b / corrigé côté serveur | fixed (22 déc. 2026) / Faible | Pendant environ 6 h le 14 décembre, l'API a renvoyé go.training: true par erreur pour Muse Ember 1.1 Free ; elle renvoie de nouveau go.training: false, conforme à la doc « No data training »[169](#source-169). | Aucune action requise ; pour du code privé, Meta API Standard ou ZDR reste le choix le plus sûr[28](#source-28). |
| anomalyco/opencode [#59387](https://github.com/anomalyco/opencode/issues/59387) | OpenCode CLI/TUI v2.6.7 / non corrigé | open / Moyenne | opencode/muse-ember-1.1-free renvoie HTTP 503 Endpoint is unavailable sur tous les efforts après 11 essais[49](#source-49). | Passer sur opencode-go/muse-ember-1.1 (payant) ou Meta API directe[49](#source-49). |
| microsoft/vscode [#354125](https://github.com/microsoft/vscode/issues/354125) | Copilot Chat Agent, VS Code v1.151.0 / non corrigé | open / Élevée | HTTP 400 did not match any supported type quand une capture navigateur/image est relayée dans le contexte[164](#source-164). | Retirer les images du contexte ou changer de modèle pour les tours visuels[164](#source-164). |
| CommandCodeAI/command-code [#1216](https://github.com/CommandCodeAI/command-code/issues/1216), [#1220](https://github.com/CommandCodeAI/command-code/issues/1220), [#1215](https://github.com/CommandCodeAI/command-code/issues/1215) | Command Code CLI v1.96.1 / les 4 issues fermées le 10 déc. 2026 | fixed / Élevée | Annonçait une étape puis clôturait le tour sans appel d'outil (perte du raisonnement en continuation, #1152)[22](#source-22). | Mettre à jour Command Code ; utiliser OpenCode ou Responses API avec replay chiffré[22](#source-22). |
| pydantic/pydantic-ai [#16874](https://github.com/pydantic/pydantic-ai/issues/16874) | Pydantic AI v2.77.0–2.79.0 / corrigé via PR #16887 | fixed / Élevée | Préfixe muse-ember- absent : thinking ignoré (max forcé), replay chiffré désactivé, pas de garde tool\_choice[135](#source-135). | Mettre à jour ou passer OpenAIModelProfile sans forced\_tool\_choice ni strict[19](#source-19). |
| yetone/magpie [#10561](https://github.com/yetone/magpie/issues/10561) | Codex via Magpie + OpenCode Go v0.1.6854–6860 / fermée le 20 déc. 2026 (v0.1.6854) | mitigated / Élevée | Compaction native >270K rejetée HTTP 400 (corrigé) ; échec HTTP 400 du résumé local sur items agent\_message encore signalé du 21 au 24 déc.[66](#source-66). | Basculer temporairement la conversation vers un autre modèle pour compacter[66](#source-66). |
| yetone/magpie [#9967](https://github.com/yetone/magpie/issues/9967) | Magpie Responses relay v0.1.6443–6649 / fix partiel v0.1.6466 | open / Moyenne | Fuite de balises d'outils brutes (atem:...) dans message.content (symptôme aussi vu sur OpenCode Desktop)[171](#source-171). | Basculer Magpie sur Chat Completions (sans replay de raisonnement)[171](#source-171). |
| openbot-hub/openbot [#26812](https://github.com/openbot-hub/openbot/issues/26812) | OpenBot v0.85–0.86.1 (Muse 1.4.28) / corrigé par la PR #26858, fusionnée le 10 déc. 2026 | fixed / Élevée | HTTP 400 Recursive JSON schemas are not currently supported sur outils MCP récursifs (lents ou anchor/id), sans nommer l'app[166](#source-166) (ne clôt pas le bug amont Muse Code #157). | Mettre à jour OpenBot ; sur une ancienne version, désactiver les serveurs MCP un par un dans les réglages de l'agent Muse[166](#source-166). |
| meta-models/muse-code-sdk [#157](https://github.com/meta-models/muse-code-sdk/issues/157) | Muse Code v1.4.25+ / non corrigé (non clos par OpenBot #26812) | open / Élevée | Un seul outil MCP dont le schéma contient un $ref récursif fait échouer chaque tour en HTTP 400 Recursive JSON schemas are not currently supported quand ≤128 outils sont chargés. | Retirer le serveur MCP portant un schéma $ref récursif avant d'ouvrir la session. |
| meta-models/muse-code-sdk [#169](https://github.com/meta-models/muse-code-sdk/issues/169) | Muse Code v1.5.1 (muse acp, macOS, muse-ember-1.1) / non corrigé | open / Moyenne | Arrêt en plein tour avec write to the editor failed: Resource temporarily unavailable (os error 35) et fermeture de la connexion ACP (>13 cas depuis fin nov.). | Aucun contournement documenté dans l'issue. |
| meta-models/muse-code-sdk [#146](https://github.com/meta-models/muse-code-sdk/issues/146) | Muse Code v1.4.15+ / non corrigé | open / Moyenne | Le filtre foreign-script-guard rejette et réécrit 2 à 5 fois par tour des réponses normales en français, consommant le quota (modèle non précisé). | Revenir à Muse Code v1.4.14 ou rédiger les prompts en anglais. |
| openbot-hub/openbot [#32145](https://github.com/openbot-hub/openbot/issues/32145) | OpenBot v0.89.0 / corrigé v0.90.0 (#30861) | fixed / Moyenne | Double mise à jour d'approbation d'outil refusée par Muse, interrompant le chat (agent\_error, unknown)[78](#source-78). | Mettre à jour OpenBot en v0.90.0 ou ultérieure[78](#source-78). |

*Exclusion stricte de versions voisines* : l'issue cline/cline#16011 (https://github.com/cline/cline/issues/16011), qui documente un HTTP 400 sur des function\_call\_output dupliqués vers Vercel AI Gateway, a été ouverte contre meta/muse-ember (version 1.0) et n'est donc pas imputée à la 1.1, même si la Responses API de Meta impose la même règle d'appariement strict 1:1 à muse-ember-1.1[157](#source-157). En outre, yetone/magpie#9668 signale un champ variants vide sur /muse-code/models empêchant la sélection d'effort via ce proxy[174](#source-174).

## 10. Coûts réels, falaises tarifaires et quotas

### Tarifs API, absence de falaise et calcul de sensibilité au cache

Sur Meta Model API et chez ses partenaires directs (Google Cloud, Microsoft Foundry, Cloudflare, Vercel, OpenRouter), Muse Ember 1.1 applique un tarif plat **sans aucune falaise tarifaire** jusqu'à 1 048 576 tokens[9](#source-9). Depuis le 16 décembre 2026, le barème officiel est de **0,07 USD** par million de tokens en entrée fraîche, **0,35 USD** en sortie (tokens de raisonnement inclus) et **0,002 USD** en lecture de cache (soit 97,1 % de remise)[9](#source-9). L'écriture de cache n'entraîne aucun frais supplémentaire listé par Meta (confirmé à 0,00 USD sur les TTL 5 min et 1 h et 0,07 USD en entrée audio sur la grille ngrok ; le paramètre prompt\_cache\_retention: "24h" est accepté comme indication sans garantie)[175](#source-175). Le prix mixte 3:1 ressort à **0,140 USD** par million de tokens[11](#source-11). En options, la recherche web (web\_search) est facturée **2,50 USD pour 1 000 requêtes**, et code\_interpreter est gratuit jusqu'au 15 janvier 2027 à 23h59 UTC hors tokens générés[9](#source-9). Meta ne propose en revanche **aucun palier Batch remisé**[38](#source-38).

La suppression de la falaise >200K transforme radicalement le budget des contextes longs. Pour une requête de 250K tokens d'entrée non cachés et 10K tokens de sortie, Muse Ember 1.0 bascule entièrement dans son tarif long contexte (0,30 USD en entrée et 1,50 USD en sortie), ce qui donne 0,075 USD plus 0,015 USD, soit **0,090 USD par requête** (90,00 USD pour 1 000 requêtes)[9](#source-9). Sur Muse Ember 1.1, la même requête reste au tarif de base : 0,0175 USD plus 0,0035 USD, soit **0,021 USD par requête** (21,00 USD pour 1 000 requêtes, économie de **76,7 %**)[10](#source-10). Avec 200K tokens servis depuis le cache, 50K tokens frais et 10K en sortie, la facture tombe à **0,0074 USD par requête** (7,40 USD pour 1 000 requêtes)[175](#source-175).

À l'inverse, la verbosité en réflexion (115K tokens de sortie dont 67 % de raisonnement et 15,7 millions de tokens d'entrée cumulés par tâche AA Index v5.1.1 à max) rend l'économie par tâche extrêmement sensible au cache[15](#source-15). Sans aucun cache (0 %), 15,7 millions de tokens à 0,07 USD et 0,115 million à 0,35 USD coûteraient **1,139 USD par tâche**[11](#source-11). Avec un taux de cache de 97 %, le calcul tombe à **0,104 USD** (et 0,0932 USD en moyenne pondérée mesurée par Artificial Analysis), soit un facteur **11**[11](#source-11).

### Débit, latence et écarts entre fournisseurs

Sur Artificial Analysis (fin décembre 2026 à max), Muse Ember 1.1 délivre **276 tokens/s**, avec un temps au premier token (TTFT) de **1,67 s** (p95 Meta API sur 7 jours : 2,56 s) et un temps avant première réponse visible (TTFA) de **15,83 s** à max, **7,91 s** à xhigh et **4,68 s** à high[15](#source-15). La télémétrie en direct d'OpenRouter révèle des écarts opérationnels importants entre les trois hébergeurs pour un tarif identique :

| Fournisseur (via OpenRouter) | Débit moy. (tok/s) | Latence / E2E (s) | Taux de cache moy. | Erreurs outils / JSON | Disponibilité |
| --- | --- | --- | --- | --- | --- |
| Google Vertex (~53,6 % trafic) | 314–318 | 1,51–1,52 / 3,20–3,21 | 87,7 % | 0,09–0,10 % / 0,74–0,99 % | 100,0 %[42](#source-42) |
| Meta direct (~46,3 % trafic) | 186–190 | 1,82–1,93 / 4,26–4,65 | 93,0–94,4 % | 0,04–0,05 % / 0,69–0,75 % | 100,0 %[42](#source-42) |
| Azure (~0,1–0,9 % trafic) | 228–231 | 2,36–2,40 / 5,12–5,25 | 80,1–81,4 % | 0,07–0,08 % / 0,29–0,46 % | 77,2–80,7 %[42](#source-42) |

![Graphique 3 — muse-ember-1-1](/reports/modeles/muse-ember-1-1/image3.png)

### Quotas, abonnements, conservation et localisation des données

| Surface / Plan | Tarif mensuel | Quotas (5 h / hebdo / RPM-TPM) | Entraînement et rétention | Résidence UE |
| --- | --- | --- | --- | --- |
| Meta Model API (Standard) | À l'usage | 3 000 RPM / 4 000 000 TPM par équipe (relevé depuis 150 RPM / 3M TPM)[9](#source-9) | Pas d'entraînement ; ZDR au même prix **sur validation commerciale** (exception 30 j si flag sûreté)[28](#source-28). | Non garantie[181](#source-181). |
| Muse Code — Everyday / High / Power / Maximum | 5 / 15 / 50 / 200 USD | Fenêtre 5 h (10–50 prompts sur Everyday ; 5x, 20x, 80x) + plafond hebdo non chiffré[27](#source-27) | **Contributor mode activé par défaut** (entraînement autorisé) ; désactivable dans /settings[9](#source-9). | Non garantie (CLI seul, harnais tiers bloqués)[181](#source-181). |
| OpenCode Go / Go Teams / Go Plus | 10 / 20 / 40 USD | ~60 USD API (Go, ~41 200 req/5 h) ; ~240 USD API (Go Plus, ~165 000 req/5 h)[50](#source-50) | Payant : pas d'entraînement, rétention 30 j[184](#source-184) ; Gratuit : pas d'entraînement non plus (erreur d'affichage de l'API corrigée, #70857)[169](#source-169). | Non garantie (accessible depuis l'UE sur Go)[185](#source-185). |
| mux Pro / Pro+ / Ultra | 12 / 120 / 240 USD | ~46M / ~880M / ~2,2Md tokens Ember 1.1 inclus par mois[186](#source-186) | Routage Cloudflare ZDR indiqué par mux[132](#source-132). | Non documenté. |
| Google Vertex / Azure Foundry / OpenRouter | À l'usage (prix Meta) | Quotas cloud (Global Standard / Fixed quota Preview)[18](#source-18) | Selon contrat cloud ; Cloudflare AI Gateway mentionne ZDR[45](#source-45). | **Non disponible** (Vertex Global, Azure Global, OpenRouter hors UE)[18](#source-18). |

## 11. Consignes efficaces

### Bonnes pratiques officielles et retours d'exploitation

Cinq règles opérationnelles ressortent des guides Meta (dev.meta.ai/docs, Meta Model Cookbook), de la fiche Google Cloud et des retours de production.

1.  **Séparer planification et exécution sur périmètre fermé** : faire rédiger par un modèle fort (Muse Wonder, Opus 5.6, GPT-6.3 Astra) un brief complet incluant les fichiers autorisés, les interfaces attendues et les commandes de vérification exactes, puis exécuter Muse Ember 1.1 en parallèle dans des worktrees isolés[32](#source-32).
2.  **Imposer un contrat de fin de tâche vérifiable** : la recette officielle Meta exige de démarrer la réponse finale par STATUS: COMMITTED ou STATUS: BLOCKED, d'interdire toute édition hors fichiers assignés et d'interdire de rapporter un résultat de commande non exécuté[160](#source-160).
3.  **Respecter les exigences strictes de l'API** : appeler la **Responses API** avec include: \["reasoning.encrypted\_content"\] pour conserver le raisonnement entre tours[12](#source-12) ; garder temperature: 1.0 et top\_p: 1.0 (top\_k désactivé)[18](#source-18) ; ne jamais passer reasoning\_effort: "none" ni tool\_choice autre que "auto" ; **désactiver "strict": true** sur tout outil manipulant HTML, SVG ou SQL (évite la troncature au caractère < signalée par Pydantic AI)[19](#source-19) ; dimensionner max\_output\_tokens largement pour couvrir la réflexion[12](#source-12).
4.  **Stabiliser le préfixe de cache** : placer prompt système, carte du dépôt et schémas d'outils statiques au début du prompt sans horodatage ni mémoire dynamique afin de tenir un taux de cache supérieur à 90 %[187](#source-187).
5.  **Éviter les injonctions inefficaces** : les ordres génériques de persévérance (« Ne termine pas ton tour avant d'avoir écrit le rapport ») échouent si le harnais perd le raisonnement entre tours (CommandCodeAI#1220)[142](#source-142). De même, une règle textuelle dans AGENTS.md exigeant de contrôler l'authenticité d'un digest ou d'un reçu n'a pas corrigé le biais d'auto-vérification superficielle lors d'un test sur 24 tâches : la validation doit reposer sur des tests unitaires ou un vérificateur externe[23](#source-23).

### Règle injectable Takt

Règle d'une ligne impérative (126 caractères, sans saut de ligne, fondée exclusivement sur les faits vérifiés du dossier) :

ember-1.1 : Responses chiffré, tool\_choice auto sans strict, effort xhigh/max (pas none), borner tâches, vérifier faits/tests.

## 12. Limites intrinsèques, fiabilité et sécurité

Pour décider d'un éventuel malus Takt (exigeant une mesure par au moins 2 organismes distincts ou une confirmation par au moins 3 sources indépendantes, dans la tâche du rôle et sans contournement), chaque faiblesse documentée est évaluée ci-dessous.

| Domaine de faiblesse | Niveau de preuve | Faits vérifiés | Critère malus Takt |
| --- | --- | --- | --- |
| Hallucinations factuelles (sans sources) | **Recoupé (2 organismes + éditeur)** | AA-Omniscience v1.1 : 24,2 % hallucinations (25,0 % exactitude) ; Epoch SimpleQA Verified : 29,6 % ; avertissement Meta/Vertex[2](#source-2). | **Oui** hors RAG/web (Lead, Joker, Éclaireur sans sources) ; contournable par ancrage. |
| Code complexe sur dépôt existant | **Recoupé (3+ sources)** | FrontierCode 2.0 : 29,7 % (Haiku 34,9 %) ; ProgramBench : 3,5 % ; Bug Hunt : 33,1 % ; retours Reddit sur cas limites oubliés[6](#source-6). | Déjà reflété par FrontierCode (Chirurgiens) ; pas de double malus. |
| Arrêts prématurés / narration sans outil | **Recoupé (3 harnais)** | Command Code (#1216, #1220), Kilo Code (#16395), Hermes Agent : annonce l'outil puis clôt le tour[22](#source-22). | **Non** (contournable : Responses API + replay chiffré ; absent sur OpenCode/Meta API)[22](#source-22). |
| Contraintes outils / troncature < | **Recoupé, sauf la troncature (1 source)** | tool\_choice figé sur auto, schémas JSON récursifs refusés (400)[18](#source-18) ; "strict": true tronque < en HTML/SVG/SQL selon Pydantic AI seul[19](#source-19). | **Non** (contournable côté client/SDK en retirant strict et les MCP récursifs). |
| SQL et analyse statistique | **Recoupé (3 sources)** | Plotly (1/33 appels SQL en erreur, 2/5 pièges statistiques ratés), Kodus sql-raw-queries (1/3 Balanced, 0/3 Heavy), test SQL financier Reddit (12/15 vs 15/15 DS/Spark)[112](#source-112). | Vigilance Data/Auditeurs ; pas de malus isolé hors scores mesurés. |
| Auto-vérification, constance et périmètre | **Recoupé (4+ sources)** | AA-InboxBench 0 %, PSIVal Pass^5 0 %, prépublication arXiv:2612.39754 (76 % sous-exécution en conflit), test r/DeepSeek (vérif. superficielle), Reddit (dérives et fausses complétions)[7](#source-7). | Impose un vérificateur externe sur Bâtisseurs/Lead. |
| Bruit en revue de code | **Organisme unique (Kodus)** | Précision 56,3 % Balanced (80/183 commentaires hors vérité terrain) et 47,9 % Heavy[25](#source-25). | **Non** (1 seul organisme ; déjà comptabilisé dans Kodus F2). |
| Refus et faux positifs de filtres | **Mesuré AA + 1 retour isolé** | OR-Bench-AA 74,6 % (#13–18), refus Vals 0,51 %, AA-Safety-Adversarial 51,0, Iris Safety 84,7, FORTRESS 76,1, CyberSecEval 68,7[5](#source-5) ; 1 retour Reddit isolé de refus sur grep/sed[191](#source-191). | **Non** (retour shell isolé ; sur-refus modéré face aux pairs). |
| Systèmes / Rust / C++ | **Peu documenté** | Portage Python→Rust en recette éditeur ; VulcanBench binaire 85,59 (high) ; aucun benchmark indépendant Rust/C++ dédié[34](#source-34). | Non applicable. |

Sur le plan de la **sécurité**, le score indépendant **AA-Safety-Adversarial** plafonne à **51,0** (contre 84,7 sur Iris Safety-AA et 76,1 sur FORTRESS-AA)[5](#source-5). Un agent exécutant Muse Ember 1.1 doit donc toujours tourner en bac à sable avec autorisations externes au modèle et traiter toute source lue (documents, PR, pages web) comme non fiable face aux injections de prompt[10](#source-10). Les contraintes de gouvernance (poids fermés, absence de résidence UE, Contributor mode actif par défaut en abonnement Muse Code) doivent également être arbitrées avant déploiement en entreprise réglementée[27](#source-27).

## 13. Comparaison et choix

Cinq modèles servent de repères : le prédécesseur direct **Muse Ember 1.0** et les quatre concurrents majeurs du segment agentique économique (**Claude Haiku 5.5**, **GPT-6 Luna**, **DeepSeek V4.1 Flash 1214** et **Mistral 5 Flash**). Pour respecter des tableaux lisibles à six colonnes maximum, les comparaisons sont scindées entre économie/code et UI/revue/souveraineté.

### Tarifs, intelligence et codage agentique

| Modèle (meilleur effort) | In / Out / Cache (USD/1M) | Falaise contexte | AA Index v5.1.1 (coût/tâche) | AA Coding Agent v2.1 (coût) | FC 2.0 / TB 4.1 (AA) |
| --- | --- | --- | --- | --- | --- |
| **Muse Ember 1.1** (max) | 0,07 / 0,35 / 0,002[9](#source-9) | Aucune (plat 1M)[9](#source-9) | 37,4 (0,093 USD)[5](#source-5) | 45,94 Muse Code (0,077 USD)[3](#source-3) | 29,7 % / 54,0 %[5](#source-5) |
| Muse Ember 1.0 (max) | 0,10 / 0,50 / 0,004[9](#source-9) | 3x au-delà de 200K[9](#source-9) | 36 v5.0.2 (0,136 USD) ; v5.1.1 N/D[21](#source-21) | 40 Muse Code[2](#source-2) | 27,0 % / 41,9 %[21](#source-21) |
| Claude Haiku 5.5 (max) | 0,10 / 0,50 / 0,01[136](#source-136) | 5x au-delà de 100K[136](#source-136) | 34 (2,28 USD)[14](#source-14) | 29,6–30 Claude Code (2,25 USD)[193](#source-193) | **34,9 %** / 33,3 %[195](#source-195) |
| GPT-6 Luna (max) | 0,10 / 0,50 / 0,01[136](#source-136) | 2x/1,5x >272K[136](#source-136) | 24,4 (0,274 USD)[196](#source-196) | 26 Codex[87](#source-87) | 25,2 % / 12,6 %[87](#source-87) |
| DeepSeek V4.1 Flash 1214 (max) | 0,30 / 1,20 peak (0,15 / 0,60 off)[197](#source-197) | Non documenté | 37,7–38 (0,97–1,17 USD)[198](#source-198) | **49,0** DSH (0,43 USD)[201](#source-201) | 28,4 % / 54,0 % (61,1 % éd.)[197](#source-197) |
| Mistral 5 Flash (max) | 0,21 / 0,60 / 0,025[193](#source-193) | Aucune listée (1M)[193](#source-193) | 37 (0,966 USD)[198](#source-198) | 47 Mistral Vibe (0,63 USD)[203](#source-203) | 24,9 % / 44,4 %[198](#source-198) |

### UI, revue de code, débit et souveraineté

| Modèle | WebDev Elo | Vibe Code v1.1.1 | Kodus F2 Balanced (préc., USD/PR) | Débit AA (tok/s) | Poids / UE / Batch |
| --- | --- | --- | --- | --- | --- |
| **Muse Ember 1.1** | 1 656[99](#source-99) | 70,94 %[101](#source-101) | 43,5 (56,3 %, 0,064 USD)[25](#source-25) | 276[15](#source-15) | Fermés / Hors UE / Pas de Batch[29](#source-29) |
| Muse Ember 1.0 | 1 582[138](#source-138) | 63,96 %[21](#source-21) | Non mesuré | **408**[54](#source-54) | Fermés / Hors UE / Pas de Batch[52](#source-52) |
| Claude Haiku 5.5 | 1 593[204](#source-204) | **76,6 %**[205](#source-205) | Non mesuré | 257[192](#source-192) | Fermés / Hors UE / Batch -50 %[52](#source-52) |
| GPT-6 Luna | 1 581[196](#source-196) | 65,3 %[206](#source-206) | 5,4 (84,6 %, 0,023 USD)[207](#source-207) | 143[196](#source-196) | Fermés / Hors UE / Batch -50 %[52](#source-52) |
| DeepSeek V4.1 Flash 1214 | **1 696**[200](#source-200) | 72,93 %[197](#source-197) | 40,4 (66,2 %, 0,136 USD)[208](#source-208) | 224[200](#source-200) | **Ouverts** / Hors UE (API Chine)[181](#source-181) |
| Mistral 5 Flash | 1 656[209](#source-209) | 72,3 %[209](#source-209) | **46,8** (70,6 %, 0,144 USD)[162](#source-162) | 179[210](#source-210) | **Ouverts** (422B-A24B) / **Option UE**[193](#source-193) |

En comparaison interne chez Meta, Muse Wonder (max) atteint 40,0 points sur AA Intelligence Index v5.1.1 mais pour 7,83 USD par tâche (environ 84 fois plus cher qu'Ember 1.1) et reste derrière Ember 1.1 sur Coding Agent Index dans Muse Code (44 contre 45,94)[2](#source-2).

![Graphique 4 — muse-ember-1-1](/reports/modeles/muse-ember-1-1/image5.png)

### Arbitrage pratique selon l'usage

-   **Choisir Muse Ember 1.1** pour les sous-agents de code bornés à haut volume, les sessions dépassant 100K à 200K tokens où les falaises de Haiku 5.5 (5x) et d'Ember 1.0 (3x) font exploser la facture, l'extraction documentaire ou juridique ancrée (HLAB #1), le pré-filtrage économique de PR et les pipelines intégrant audio, vidéo et PDF[25](#source-25).
-   **Garder Muse Ember 1.0** uniquement sur un pipeline hérité sous 200K tokens exigeant un débit brut maximal (~408 tok/s contre 276 tok/s) ou un taux d'hallucination un peu moindre (17,4 % contre 24,2 %) — cas devenu marginal[21](#source-21).
-   **Préférer Claude Haiku 5.5** pour des correctifs exigeant une meilleure qualité de fusion (FrontierCode 34,9 % contre 29,7 %), la génération d'apps Vibe Code (76,6 % contre 70,94 %), le traitement Batch nocturne à -50 % ou un écosystème Anthropic natif, tant que les requêtes restent sous 100K tokens[38](#source-38).
-   **Préférer GPT-6 Luna** pour la classification ou le routage ultracourt sans raisonnement (none à 2,06 USD pour 100 000 tickets contre 4,58 USD pour Ember 1.1 à minimal) et l'analytique Plotly à coût plancher (38/43 à 0,13 USD contre 0,80 USD)[14](#source-14).
-   **Préférer DeepSeek V4.1 Flash 1214** pour des boucles agentiques plus autonomes (Coding Agent Index 49,0 contre 45,94 ; VulcanBench +3 à +4 points devant Ember), le WebDev (1 696 Elo), la revue de code Heavy moins bruyante (59,6 % contre 47,9 % de précision) ou le besoin de poids ouverts[124](#source-124).
-   **Préférer Mistral 5 Flash** pour la conformité européenne (api.eu.mistral.ai ou auto-hébergement 422B-A24B), la cybersécurité défensive mesurée (CWE-Bench-AA 67,5–68 %, Cyber Index 65) et une revue Balanced plus précise (F2 46,8 et 70,6 % de précision pour 0,144 USD/PR)[58](#source-58).
-   **Choisir une alternative interne Meta** : basculer sur **Muse Wonder** ou **Muse Spark 1.3** pour la planification, le code difficile en un coup et les questions de connaissances[60](#source-60), ou sur **Muse Glimmer 1.5 (30B, Apache 2.0)** pour une exécution locale sur GPU 24–32 Go (6 points sous Ember 1.1 sur AA v5.1 et sans entrée audio)[59](#source-59).

## 14. Réponses aux questions prioritaires

### Q1. Le tarif de 0,07 / 0,35 USD résiste-t-il au raisonnement obligatoire et aux variations de cache ?

Sur les agents bien cachés, oui ; sur les micro-tâches courtes ou sans cache, non. Le raisonnement étant impossible à désactiver (none renvoie HTTP 400) et fixé par défaut à max, Muse Ember 1.1 génère 115K tokens de sortie par tâche AA Index (dont 67 % de pensée)[12](#source-12). Sur 100 000 classifications simples, GPT-6 Luna en mode none revient à 2,06 USD contre 4,58 USD pour Ember 1.1 à minimal (et 13,31 USD par défaut à max)[14](#source-14). En agent de code, la facture mesurée de 0,077 à 0,093 USD par tâche dépend d'un taux de cache de 93 à 98 % ; si le préfixe est invalidé à chaque tour, une tâche AA Index grimpe à 1,14 USD[1](#source-1).

### Q2. Quel niveau d'effort adopter en pratique : faut-il conserver max par défaut ?

Non, il faut différencier par famille de tâches. Garder max se justifie sur le terminal et le codage agentique, où Terminal-Bench 4.1 saute de 45,5 % (xhigh) à 54,0 % (max) et où CursorBench atteint son pic à 47,1 % pour 0,06 USD[5](#source-5). En revanche, xhigh devance max sur HLE-Diamond (30,0 % contre 29,0 %), Terminal-Bench-Science 0.1 (30,0 % contre 29,0 %), GDP.pdf v1.1 (44,8 % contre 43,0 %) et réduit les hallucinations (20,1 % contre 24,2 %) en divisant presque par deux l'attente initiale (7,91 s contre 15,83 s)[5](#source-5). Sur VulcanBench, high obtient le meilleur score combiné (85,59)[124](#source-124), et pour le triage ou les tâches triviales, low ou medium évite jusqu'à 21 fois trop de tokens[14](#source-14).

### Q3. Pourquoi le modèle annonce-t-il parfois un appel d'outil sans l'exécuter, et comment l'éviter ?

Le défaut provient surtout de la perte du raisonnement entre tours dans certains harnais. Les issues CommandCodeAI#1216, #1220, #1152 ainsi que des retours sur Kilo Code et Hermes Agent montrent qu'en l'absence de propagation du raisonnement sur les tours de continuation (cas typique de Chat Completions), le modèle publie un préambule narratif sans appel d'outil et termine le tour[17](#source-17). Le bug ne se reproduit pas sur Meta Model API directe ni dans OpenCode[22](#source-22) ; le contournement éprouvé consiste à passer sur la **Responses API** avec replay chiffré (reasoning.encrypted\_content) et à appliquer le correctif Command Code (#1215)[12](#source-12).

### Q4. La fenêtre de 1 million de tokens sans surcoût est-elle fiable au-delà de 250K–300K tokens ?

Cela reste **Non documenté** par les benchmarks indépendants et risqué en exploitation. Si la tarification plate jusqu'à 1M est bien vérifiée[9](#source-9), aucune courbe indépendante par palier (MRCR v2, AA-LCR v1.1, RULER, LongBench v2) n'a été mesurée[143](#source-143). Le seul test indépendant dédié (MLCR-AA) plafonne à 22,8 %[108](#source-108), des utilisateurs OpenCode rapportent un décrochage marqué à 500K tokens[151](#source-151) et conseillent une compaction dès 300K[152](#source-152), et la compaction Codex via OpenCode Go a échoué en HTTP 400 au-delà de 270K (yetone/magpie#10561, corrigé en partie le 20 décembre)[66](#source-66).

### Q5. La hausse des hallucinations (24,2 %) et le bruit en revue de PR (43,7 %) empêchent-ils un usage en production ?

Seulement sans ancrage ni contrôle externe. Sur AA-Omniscience v1.1, la montée des hallucinations (17,4 % à 24,2 %) s'explique par une plus faible abstention sur des questions de mémoire pure[2](#source-2). Lorsque les faits figurent dans le contexte (code, PDF, dossiers HLAB), le modèle obtient des scores compétitifs[127](#source-127). Toutefois, son angle mort sur la validation de ses propres preuves[23](#source-23) et sa précision limitée à 56,3 % sur Kodus Balanced[25](#source-25) imposent des tests automatisés déterministes et une revue par un modèle supérieur ou un développeur.

### Q6. Peut-on l'utiliser sur du code confidentiel ou soumis à une résidence européenne (UE) ?

Oui pour la non-réutilisation à l'entraînement sous conditions strictes, non pour la résidence UE. Sur Meta Model API Standard, Meta n'entraîne pas sur vos contenus et propose le ZDR pour muse-ember-1.1 **après validation commerciale** (avec exception de rétention de 30 jours en cas de signalement par les classifieurs de sûreté)[28](#source-28). Un piège doit être verrouillé : les abonnements Muse Code activent le **Contributor mode par défaut** (entraînement autorisé tant qu'il n'est pas coupé)[27](#source-27). L'alerte go.training: true sur la route gratuite OpenCode (#70857) était une erreur temporaire, corrigée depuis[169](#source-169). Pour la **résidence UE**, aucun fournisseur principal ne garantit un traitement en Europe (Meta, Vertex Global, Azure Global, OpenRouter hors routage UE)[18](#source-18), ce qui oriente les organisations soumises au RGPD strict vers Mistral 5 Flash (api.eu.mistral.ai) ou l'auto-hébergement.

### Q7. Faut-il préférer Muse Ember 1.1 à DeepSeek V4.1 Flash 1214 ou Claude Haiku 5.5 pour des sous-agents de code ?

Oui pour la parallélisation bornée au moindre coût ; non pour l'autonomie longue ou le code critique. Muse Ember 1.1 coûte 5 à 12 fois moins cher par tâche d'indice que DeepSeek V4.1 Flash 1214 et Claude Haiku 5.5, évite la falaise 5x au-delà de 100K de Haiku et offre 314 tok/s via Google Vertex[42](#source-42). En face, DeepSeek V4.1 Flash 1214 reste plus fiable sur les boucles autonomes (Coding Agent Index 49,0 contre 45,94 ; VulcanBench +3 à +4 points) et moins bruyant en revue Heavy, tandis que Claude Haiku 5.5 conserve l'avantage sur FrontierCode 2.0 (34,9 % contre 29,7 %), Vibe Code Bench (76,6 % contre 70,94 %) et les lots Batch à -50 %[124](#source-124).

## 15. Contradictions et données manquantes

### Contradictions entre sources

| Sujet | Valeur / Source A | Valeur / Source B | Explication probable |
| --- | --- | --- | --- |
| AA Intelligence Index (max) | 41 / 40,76 pts, 0,077 USD (Meta 8 déc. ; AA v5.0.2 le 9 déc.)[2](#source-2) | 37,4 pts, 0,0932 USD (AA v5.1.1 fin déc. 2026)[5](#source-5) | Changement de version d'indice (ajout de FrontierPhysics à 7,0 % et nouveaux runs)[59](#source-59). |
| Terminal-Bench 4.1 (max) | 54,0 % (AA mini-swe-agent)[5](#source-5) | 49,0 % (AA Muse Code) ; 44,95 % (Vals Mini-SWE-agent)[56](#source-56) | Sensibilité au harnais d'agent, aux prompts et au nombre d'essais[56](#source-56). |
| AutomationBench-AA (max) | 42,2 % (tableau Meta / AA pass@1 strict Tasks Completed)[21](#source-21) | 61,4 % (AA v1.5 headline objective completion)[5](#source-5) | Deux métriques distinctes : réussite complète stricte vs complétion d'objectifs v1.5[82](#source-82). |
| GDP.pdf (max) | 27,4 % (lancement Meta, GDP.pdf v1.0)[21](#source-21) | 43,0 % (max) et 44,8 % (xhigh) sur GDP.pdf v1.1 (AA fin déc.)[5](#source-5) | Refonte du benchmark de GDP.pdf v1.0 vers v1.1 chez Artificial Analysis[5](#source-5). |
| Arena Steerability (max) | 1 142 ± 29 (#25/79, Steering Index 15 déc., 5 846 sess.)[92](#source-92) | 1 074 (#55/83, Agent Arena 28 déc., 113 135 sess.) ; -2,4 / -2,6 brut[91](#source-91) | Refonte méthodologique Arena du 15 déc. (audit multi-juges) et volume 19x supérieur[91](#source-91). |
| Débit et latence | 382 tok/s, 7,7 s TTFA (AA 9 déc.) ; 314–318 tok/s (Vertex)[53](#source-53) | 276 tok/s, 15,83 s TTFA à max (AA fin déc.) ; 186–190 tok/s (Meta direct)[15](#source-15) | Charge post-lancement, verbosité accrue (115K vs 96K) et écart infra Vertex vs Meta[15](#source-15). |
| Quotas Meta API (RPM/TPM) | 150 RPM / 3M TPM (revues 9–12 déc., semaine gratuite)[21](#source-21) | 3 000 RPM / 4M TPM (documentation live dev.meta.ai)[9](#source-9) | Relèvement des limites après la clôture de la semaine gratuite le 15 décembre[9](#source-9). |
| Plafond de sortie maximal | 524 288 tokens (Meta, Vertex, LiteLLM)[18](#source-18) | 270K (OpenCode Go) ; 1 048 576 (fiche Vercel AI Gateway)[46](#source-46) | Plafond propre à OpenCode Go ; confusion probable fenêtre totale/sortie sur Vercel[46](#source-46). |
| Entraînement OpenCode Free | Doc OpenCode : « No data training »[169](#source-169) | API OpenCode Go (#70857) : go.training: true pendant environ 6 h le 14 décembre[169](#source-169) | Erreur temporaire de métadonnées, corrigée : l'API renvoie go.training: false[169](#source-169). |
| AA-LCR v1.1 | Absent / Non mesuré sur AA, BenchLeader et Impossibl[144](#source-144) | ≈82,0 % (estimé) et 67,4 % dans deux extraits BenchGap[216](#source-216) | Estimations statistiques d'agrégateur tiers non corroborées par AA ; écartées. |

### Données manquantes

-   **Architecture interne** : nombre total et actif de paramètres, topologie (dense ou MoE), volume et composition de l'entraînement, date de coupure des connaissances (knowledge cutoff) — **Non documenté** par Meta[1](#source-1).
-   **Benchmarks Takt absents (6 sur 18)** : Collinear AI CWE-bench v2, Vals AI SWE-bench Multimodal, MacroscopeBench, IronBee revue LLM, précision PR CodeRabbit et précision PR Qodex / AACR-Bench — **Absent du classement / Non mesuré** au 2 janvier 2027[58](#source-58).
-   **Ventilation par effort sur les classements Takt** : les paliers minimal, low et medium ne sont évalués par aucun des classements Takt ; high et xhigh manquent également sur Coding Agent Index, Arena WebDev, Arena Agent, Vibe Code Bench, SWE-Atlas-QnA et Kodus.
-   **Qualité en contexte long par palier** : aucune mesure indépendante à 128K, 256K, 512K et 1M tokens (absent d'AA-LCR v1.1, MRCR v2, RULER, LongBench v2 et NoLiMa) — seuil fiable exact **Non documenté**[143](#source-143).
-   **Plafond de sortie asynchrone vs synchrone** : aucune limite numérique distincte publiée pour le mode background: true, hormis le plafond de 1 MiB sur le corps JSON de la requête — **Non documenté**[141](#source-141).
-   **Quotas chiffrés des plans Muse Code** : au-delà de l'indication « 10 à 50 prompts par 5 heures » sur Everyday (et des multiplicateurs 5x, 20x, 80x), Meta ne publie aucun quota en tokens pour les fenêtres 5 heures et hebdomadaires[27](#source-27).
-   **Cybersécurité défensive et programmation système** : aucune mesure indépendante de patching CVE (CWE-bench, CyberGym-E2E) ni de benchmark dédié à Rust ou C++ système — **Non documenté**.

#### Sources des citations

1.  Utilisation, coût et rang de Muse Ember 1.1 | OpenCode Data, [https://opencode.ai/fr/data/meta/muse-ember-1-1](https://opencode.ai/fr/data/meta/muse-ember-1-1)
2.  Meta's Muse Ember 1.1 scores 41 on the Intelligence Index, up 5, [https://artificialanalysis.ai/articles/muse-ember-1-1](https://artificialanalysis.ai/articles/muse-ember-1-1)
3.  MAI Code 2.1 vs Muse Ember 1.1: 53 vs 46 at $0.52 vs $0.08, [https://oneaiapikey.com/resources/blog/mai-code-2-1-vs-muse-ember-1-1](https://oneaiapikey.com/resources/blog/mai-code-2-1-vs-muse-ember-1-1)
4.  GitHub Copilot vs Muse Code: Coding Agent Comparison, [https://artificialanalysis.ai/agents/coding-agents/comparisons/copilot-cli-vs-muse-code](https://artificialanalysis.ai/agents/coding-agents/comparisons/copilot-cli-vs-muse-code)
5.  Muse Ember 1.1 | LLM Models - HyperAI, [https://hyperai.com/en/models/muse-ember-1-1?variant=muse-ember-1-1](https://hyperai.com/en/models/muse-ember-1-1?variant=muse-ember-1-1)
6.  FrontierCode 2.0 - Klu.ai, [https://klu.ai/benchmarks/frontiercode](https://klu.ai/benchmarks/frontiercode)
7.  AA-InboxBench Tests Consistent Inbox Management | AIB, [https://www.aib.vote/en/news/aa-inboxbench-consistent-inbox-management](https://www.aib.vote/en/news/aa-inboxbench-consistent-inbox-management)
8.  PSIVal: Measuring Personal Superintelligence Over Long Horizons, [https://research.meta.ai/blog/psival](https://research.meta.ai/blog/psival)
9.  Pricing and rate limits - Meta Model API, [https://dev.meta.ai/docs/pricing-rate-limits](https://dev.meta.ai/docs/pricing-rate-limits)
10.  Muse Ember 1.1: capabilities, benchmarks and API pricing - polprog, [https://polprog.pl/en/learning/muse-ember-1-1-ai-model-coding-agents](https://polprog.pl/en/learning/muse-ember-1-1-ai-model-coding-agents)
11.  Muse Ember 1.1: Intelligence, Performance & Price Analysis, [https://artificialanalysis.ai/models/muse-ember-1-1](https://artificialanalysis.ai/models/muse-ember-1-1)
12.  Reasoning - Meta Model API, [https://dev.meta.ai/docs/reasoning](https://dev.meta.ai/docs/reasoning)
13.  Muse Ember 1.1 (Xhigh) | LLM Models - HyperAI, [https://hyper.ai/en/models/muse-ember-1-1?variant=muse-ember-1-1-xhigh](https://hyper.ai/en/models/muse-ember-1-1?variant=muse-ember-1-1-xhigh)
14.  Muse Ember 1.1: Price, Benchmarks & Effort Levels Tested, [https://www.alekseialeinikov.com/en/blog/topics/ai/muse-ember-explained-benchmarks-pricing-vs-gpt-6-luna](https://www.alekseialeinikov.com/en/blog/topics/ai/muse-ember-explained-benchmarks-pricing-vs-gpt-6-luna)
15.  Muse Ember 1.1: Intelligence, Performance & Price Analysis, [https://artificialanalysis.ai/models/muse-ember-1-1](https://artificialanalysis.ai/models/muse-ember-1-1)
16.  Muse Ember 1.1 benchmarks & pricing: $0.07/$0.35 per 1M, [https://www.benchleader.com/models/muse-ember-1-1](https://www.benchleader.com/models/muse-ember-1-1)
17.  Meta Muse Ember 1.1 : créez un agent de recherche avec un petit, [https://www.datacamp.com/fr/tutorial/muse-ember-1-1-tutorial](https://www.datacamp.com/fr/tutorial/muse-ember-1-1-tutorial)
18.  Muse Ember 1.1 | Gemini platform - Google Cloud Documentation, [https://docs.cloud.google.com/gemini/platform/models/partner-models/meta/muse-ember-1-1?hl=fr](https://docs.cloud.google.com/gemini/platform/models/partner-models/meta/muse-ember-1-1?hl=fr)
19.  Muse Ember 1.1 pricing, benchmarks and API - Pydantic, [https://pydantic.dev/models/list/muse-ember-1.1/](https://pydantic.dev/models/list/muse-ember-1.1/)
20.  Muse Ember 1.1 · Benchmarks and Price (Dec 2026) | BenchGecko, [https://benchgecko.ai/model/muse-ember-1-1](https://benchgecko.ai/model/muse-ember-1-1)
21.  Prices, Long-Context Rates, Cost per Task, Benchmarks, [https://www.datastudios.org/post/muse-ember-1-1-vs-muse-ember-comparison](https://www.datastudios.org/post/muse-ember-1-1-vs-muse-ember-comparison)
22.  Muse Ember 1.1 announces tool use but ends turn without making, [https://github.com/CommandCodeAI/command-code/issues/1216](https://github.com/CommandCodeAI/command-code/issues/1216)
23.  r/DeepSeek on Reddit: I ran Muse Ember 1.1 at every reasoning, [https://www.reddit.com/r/DeepSeek/comments/1yidk00/i\_ran\_muse\_ember\_11\_at\_every\_reasoning\_effort\_on/](https://www.reddit.com/r/DeepSeek/comments/1yidk00/i_ran_muse_ember_11_at_every_reasoning_effort_on/)
24.  Major issue with Muse Ember 1.1 : r/opencode - Reddit, [https://www.reddit.com/r/opencode/comments/1yge3wn/major\_issue\_with\_muse\_ember\_11/](https://www.reddit.com/r/opencode/comments/1yge3wn/major_issue_with_muse_ember_11/)
25.  Muse Ember for code review: more bugs found at a lower cost - Kodus, [https://kodus.io/en/muse-ember-code-review/](https://kodus.io/en/muse-ember-code-review/)
26.  Announcing availability of Muse models from Meta in Microsoft, [https://techcommunity.microsoft.com/blog/azure-ai-foundry-blog/announcing-availability-of-muse-models-from-meta-in-microsoft-foundry/4582214](https://techcommunity.microsoft.com/blog/azure-ai-foundry-blog/announcing-availability-of-muse-models-from-meta-in-microsoft-foundry/4582214)
27.  Subscriptions - Meta Model API, [https://dev.meta.ai/docs/muse-code/subscriptions](https://dev.meta.ai/docs/muse-code/subscriptions)
28.  Does Model API support Zero Data Retention (ZDR)? - Meta AI, [https://dev.meta.ai/help/policies-and-privacy/zero-data-retention](https://dev.meta.ai/help/policies-and-privacy/zero-data-retention)
29.  llms.txt - OpenRouter, [https://openrouter.ai/meta/muse-ember-1.1/llms.txt](https://openrouter.ai/meta/muse-ember-1.1/llms.txt)
30.  Qu'est-ce que Muse Ember 1.1 ? Le petit modèle de Meta, expliqué, [https://www.eigent.ai/fr/blog/what-is-muse-ember-1-1](https://www.eigent.ai/fr/blog/what-is-muse-ember-1-1)
31.  Muse Ember 1.1 - Meta AI, [https://dev.meta.ai/models/muse-ember](https://dev.meta.ai/models/muse-ember)
32.  Muse Ember - Meta Model API, [https://dev.meta.ai/docs/muse-ember](https://dev.meta.ai/docs/muse-ember)
33.  Muse Ember 1.1: Pushing the Intelligence-Efficiency Frontier, [https://research.meta.ai/blog/muse-ember-1-1](https://research.meta.ai/blog/muse-ember-1-1)
34.  Build for everyday coding and agent workflows with Muse Ember 1.1, [https://dev.meta.ai/resources/blog/build-with-muse-ember-1-1](https://dev.meta.ai/resources/blog/build-with-muse-ember-1-1)
35.  Muse Ember 1.1 — Benchmarks, Specs & Release Date, [https://aireleasetracker.com/model/meta/muse-ember-1.1](https://aireleasetracker.com/model/meta/muse-ember-1.1)
36.  Meta launches updated small proprietary model Muse Ember 1.1, [https://venturebeat.com/technology/meta-launches-updated-small-proprietary-model-muse-ember-1-1-cutting-per-task-costs-in-half](https://venturebeat.com/technology/meta-launches-updated-small-proprietary-model-muse-ember-1-1-cutting-per-task-costs-in-half)
37.  Tinsel Alpha Is Muse Ember 1.1: Benchmarks & Price, [https://tinsel-alpha.com/](https://tinsel-alpha.com/)
38.  Muse Ember 1.1 expliqué : ce qui a changé, benchmarks | eesel AI, [https://www.eesel.ai/fr/blog/meta-muse-ember-1-1](https://www.eesel.ai/fr/blog/meta-muse-ember-1-1)
39.  Muse Ember 1.1 | Gemini platform - Google Cloud Documentation, [https://docs.cloud.google.com/gemini/platform/models/partner-models/meta/muse-ember-1-1](https://docs.cloud.google.com/gemini/platform/models/partner-models/meta/muse-ember-1-1)
40.  Get started with Meta Model API and Muse Code, [https://dev.meta.ai/docs/overview](https://dev.meta.ai/docs/overview)
41.  Muse Ember 1.1 - Tarifs de l'API et évaluations comparatives, [https://openrouter.ai/fr/meta/muse-ember-1.1-20261208](https://openrouter.ai/fr/meta/muse-ember-1.1-20261208)
42.  Muse Ember 1.1 - Tarifs de l'API et évaluations comparatives, [https://openrouter.ai/fr/meta/muse-ember-1.1](https://openrouter.ai/fr/meta/muse-ember-1.1)
43.  Muse Ember 1.1 - API Pricing & Benchmarks - OpenRouter, [https://openrouter.ai/meta/muse-ember-1.1:free](https://openrouter.ai/meta/muse-ember-1.1:free)
44.  Use Muse models from Microsoft Azure - Meta Model API, [https://dev.meta.ai/docs/muse-code/cloud-providers/azure](https://dev.meta.ai/docs/muse-code/cloud-providers/azure)
45.  Muse Ember 1.1 (Meta) - AI - Cloudflare Docs, [https://developers.cloudflare.com/ai/models/meta/muse-ember-1.1/](https://developers.cloudflare.com/ai/models/meta/muse-ember-1.1/)
46.  Muse Ember 1.1 API, Pricing & Playground | Vercel AI Gateway, [https://vercel.com/ai-gateway/models/meta/muse-ember-1.1](https://vercel.com/ai-gateway/models/meta/muse-ember-1.1)
47.  Muse Ember 1.1 API Pricing - LiteLLM Model, [https://models.litellm.ai/models/muse-ember-1.1](https://models.litellm.ai/models/muse-ember-1.1)
48.  include current Gemini models in OpenCode Go catalog #74243, [https://github.com/anomalyco/opencode/issues/74243](https://github.com/anomalyco/opencode/issues/74243)
49.  Free tier issues: read this first, then post your report here #59387, [https://github.com/anomalyco/opencode/issues/59387](https://github.com/anomalyco/opencode/issues/59387)
50.  Free Muse Ember is gone, but Muse Ember 1.1 is now included in, [https://www.reddit.com/r/opencode/comments/1ym4v20/free\_muse\_ember\_is\_gone\_but\_muse\_ember\_11\_is\_now/](https://www.reddit.com/r/opencode/comments/1ym4v20/free_muse_ember_is_gone_but_muse_ember_11_is_now/)
51.  Muse Ember Models - Intelligence, Performance & Price Comparison, [https://artificialanalysis.ai/models/muse-ember](https://artificialanalysis.ai/models/muse-ember)
52.  Muse Ember 1.1 API pricing: $0.07 input, $0.35 output, 30% below, [https://www.datastudios.org/post/meta-muse-ember-1-1-api-pricing-0-07-input-0-35-output-30-percent-cheaper](https://www.datastudios.org/post/meta-muse-ember-1-1-api-pricing-0-07-input-0-35-output-30-percent-cheaper)
53.  Muse Ember 1.1 : L'exécution indépendante affiche 382 tokens/s, [https://www.orcarouter.ai/fr/blog/muse-ember-1-1-independent-benchmarks](https://www.orcarouter.ai/fr/blog/muse-ember-1-1-independent-benchmarks)
54.  Muse Ember benchmarks & pricing - BenchLeader, [https://www.benchleader.com/models/muse-ember](https://www.benchleader.com/models/muse-ember)
55.  Who Else Gives a F\*ck? - Vals AI, [https://www.vals.ai/research/which-models-swear](https://www.vals.ai/research/which-models-swear)
56.  Terminal-Bench 4.1 Leaderboard and Methodology - Vals AI, [https://www.vals.ai/benchmarks/terminal-bench-4-1](https://www.vals.ai/benchmarks/terminal-bench-4-1)
57.  Ember-1 vs Step 5 Preview: Benchmark Comparison - Vals AI, [https://www.vals.ai/comparisons/fireworks\_ember-1-vs-stepfun\_step-5-preview](https://www.vals.ai/comparisons/fireworks_ember-1-vs-stepfun_step-5-preview)
58.  CWE-Bench (AA) leaderboard (Dec 2026): Hy4 leads with 75.8%, [https://www.benchleader.com/benchmarks/aa\_cwe\_bench](https://www.benchleader.com/benchmarks/aa_cwe_bench)
59.  Muse Glimmer 1.5 vs Muse Ember: Local Weights or API?, [https://www.orcarouter.ai/blog/muse-glimmer-1-5-vs-muse-ember](https://www.orcarouter.ai/blog/muse-glimmer-1-5-vs-muse-ember)
60.  Choose a model - Meta Model API, [https://dev.meta.ai/docs/choose-a-model](https://dev.meta.ai/docs/choose-a-model)
61.  Muse Ember 1.1 vs Muse Spark 1.3 - BenchLeader, [https://www.benchleader.com/compare/muse-ember-1-1-vs-muse-spark-1-3](https://www.benchleader.com/compare/muse-ember-1-1-vs-muse-spark-1-3)
62.  Meta Models: Intelligence, Performance & Price - Artificial Analysis, [https://artificialanalysis.ai/models/creators/meta](https://artificialanalysis.ai/models/creators/meta)
63.  Pick Muse Spark 1.1 from Copilot Chat model picker. Native ... - GitHub, [https://github.com/spinespine/meta-spark-for-copilot](https://github.com/spinespine/meta-spark-for-copilot)
64.  Muse Code | Meta, [https://dev.meta.ai/products/muse-code](https://dev.meta.ai/products/muse-code)
65.  Use Model API with coding agents - Meta, [https://dev.meta.ai/docs/coding-agents](https://dev.meta.ai/docs/coding-agents)
66.  \[Bug\] Codex via OpenCode Go: native compaction forwarded, [https://github.com/yetone/magpie/issues/10561](https://github.com/yetone/magpie/issues/10561)
67.  Muse Ember 1.1 Benchmarks, Pricing & Specs - LLM Leaderboard, [https://llmleaderboard.com/models/muse-ember-1-1](https://llmleaderboard.com/models/muse-ember-1-1)
68.  \[Grok Build\] Project "Worker Model: Custom" (Muse Ember 1.1 Max, [https://forum.cursor.com/t/grok-build-project-worker-model-custom-muse-ember-1-1-max-out-of-sync-with-worker-creation-schema-and-drops-reasoning-tier/180461](https://forum.cursor.com/t/grok-build-project-worker-model-custom-muse-ember-1-1-max-out-of-sync-with-worker-creation-schema-and-drops-reasoning-tier/180461)
69.  Selecting Cursor's Muse Ember 1.1 1M Max uses my OpenRouter, [https://forum.cursor.com/t/selecting-cursors-muse-ember-1-1-1m-max-uses-my-openrouter-api-key-instead/181506](https://forum.cursor.com/t/selecting-cursors-muse-ember-1-1-1m-max-uses-my-openrouter-api-key-instead/181506)
70.  Muse Ember 1.1 on GitHub Copilot? (Request) : r/GithubCopilot, [https://www.reddit.com/r/GithubCopilot/comments/1ygno6b/muse\_ember\_11\_on\_github\_copilot\_request/](https://www.reddit.com/r/GithubCopilot/comments/1ygno6b/muse_ember_11_on_github_copilot_request/)
71.  BYOK in Antigravity is just (for now) Major update expected Soon, [https://www.reddit.com/r/google\_antigravity/comments/1yiguhr/byok\_in\_antigravity\_is\_just\_for\_now\_major\_update/](https://www.reddit.com/r/google_antigravity/comments/1yiguhr/byok_in_antigravity_is_just_for_now_major_update/)
72.  Google Antigravity 2.0 Guide: Every New Update, Manager Mode, [https://byharshal.com/blog/google-antigravity-2-0-updates-manager-mode-ui-guide](https://byharshal.com/blog/google-antigravity-2-0-updates-manager-mode-ui-guide)
73.  Antigravity Orchestrator: Plans, Setup, Neon & Skills, [https://antigravityskills.com/docs/antigravity-orchestrator](https://antigravityskills.com/docs/antigravity-orchestrator)
74.  À quelle vitesse fonctionne Muse Ember 1.1 pour toi ? : r ... - Reddit, [https://www.reddit.com/r/opencode/comments/1yhklfb/how\_fast\_is\_muse\_ember\_11\_for\_you/?tl=fr](https://www.reddit.com/r/opencode/comments/1yhklfb/how_fast_is_muse_ember_11_for_you/?tl=fr)
75.  Top AI Coding CLIs of 2026 (mid year): the harness is everything, [https://dev.to/soulentheo/coding-clis-in-mid-2026-the-engineers-map-and-what-changed-in-30-days-23p4](https://dev.to/soulentheo/coding-clis-in-mid-2026-the-engineers-map-and-what-changed-in-30-days-23p4)
76.  Qwen Code CLI Setup 2026: OpenAI-Compatible API & settings.json, [https://qcode.cc/en/qwen-code-cli-setup](https://qcode.cc/en/qwen-code-cli-setup)
77.  Meta Muse Ember 1.1: Benchmarks, Price, Free Access, How to Use, [https://atomicagent.io/blog/muse-ember-1-1/](https://atomicagent.io/blog/muse-ember-1-1/)
78.  \[Bug\]: Muse Ember 1.1 reply failures surface as agent\_error with, [https://github.com/openbot-hub/openbot/issues/32145](https://github.com/openbot-hub/openbot/issues/32145)
79.  Releases · cline/cline - GitHub, [https://github.com/cline/cline/releases](https://github.com/cline/cline/releases)
80.  muxcode: advanced guide - mux, [https://usemux.com/docs/muxcode-guide](https://usemux.com/docs/muxcode-guide)
81.  Anybody experienced Muse Ember 1.1 FORGETTING to do tool calls?, [https://www.reddit.com/r/hermesagent/comments/1yi3wdg/anybody\_experienced\_muse\_ember\_11\_forgetting\_to/](https://www.reddit.com/r/hermesagent/comments/1yi3wdg/anybody_experienced_muse_ember_11_forgetting_to/)
82.  Muse Ember 1.1 — Evaluation Methodology - Meta AI Research, [https://research.meta.ai/static/muse-ember-1-1-evaluation-methodology](https://research.meta.ai/static/muse-ember-1-1-evaluation-methodology)
83.  Gemini 3.7 Flash vs Muse Ember 1.1 - LLM Stats, [https://llm-stats.com/models/compare/gemini-3.7-flash-vs-muse-ember-1.1](https://llm-stats.com/models/compare/gemini-3.7-flash-vs-muse-ember-1.1)
84.  Muse Ember 1.1: Meta's new model for agents and coding, [https://codedtrip.com/en/blog/meta-introduces-muse-ember-11-for-agents-coding-and-document-work](https://codedtrip.com/en/blog/meta-introduces-muse-ember-11-for-agents-coding-and-document-work)
85.  Muse Ember 1.1 model profile: capabilities, benchmarks and pricing, [https://soloent.ai/en/models/muse-ember-1-1](https://soloent.ai/en/models/muse-ember-1-1)
86.  Does Muse Ember 1.1 Beat Haiku and Luna? A Fact-Check, [https://www.marketcalls.in/llm-models/does-muse-ember-1-1-beat-haiku-and-luna-a-fact-check.html](https://www.marketcalls.in/llm-models/does-muse-ember-1-1-beat-haiku-and-luna-a-fact-check.html)
87.  Muse Ember 1.1: Meta's Smallest Muse Model, Price & Benchmarks, [https://synexa.ai/models/muse-ember-1-1](https://synexa.ai/models/muse-ember-1-1)
88.  Introducing Our Smallest, Most Efficient Model: Muse Ember, [https://research.meta.ai/blog/muse-ember](https://research.meta.ai/blog/muse-ember)
89.  PSIVal Leaderboard & Scores — January 2027 | BenchLM.ai, [https://benchlm.ai/benchmarks/psival](https://benchlm.ai/benchmarks/psival)
90.  Muse Ember 1.1 : benchmarks et prix, 0,07 $/0,35 ... - BenchLeader, [https://www.benchleader.com/fr/models/muse-ember-1-1](https://www.benchleader.com/fr/models/muse-ember-1-1)
91.  Muse Ember 1.1 (Max) - Agent Arena Index, [https://arena.ai/leaderboard/agent/models/muse-ember-1.1-max-bglv](https://arena.ai/leaderboard/agent/models/muse-ember-1.1-max-bglv)
92.  Muse Ember 1.1 (Max) - Steering Index - Arena AI, [https://arena.ai/leaderboard/agent/steerability/models/muse-ember-1.1-max-bglv](https://arena.ai/leaderboard/agent/steerability/models/muse-ember-1.1-max-bglv)
93.  Agent Arena: Steerability benchmark results - Phaseo, [https://phaseo.app/benchmarks/agentarena-steerability](https://phaseo.app/benchmarks/agentarena-steerability)
94.  LMArena Agent Steerability leaderboard - BenchLeader, [https://www.benchleader.com/benchmarks/lmarena\_agent\_steerability](https://www.benchleader.com/benchmarks/lmarena_agent_steerability)
95.  Vitesse des modèles IA : qui finit le travail le plus vite - EpickOne, [https://epickone.fr/vitesse-modeles-ia](https://epickone.fr/vitesse-modeles-ia)
96.  Leaderboard Changelog | Arena Blog, [https://arena.ai/company/leaderboard-changelog](https://arena.ai/company/leaderboard-changelog)
97.  lmarena-ai/leaderboard-dataset · Data Studio - Hugging Face, [https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset/viewer/agent](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset/viewer/agent)
98.  Muse Ember 1.1 benchmarks and cost - Priors, [https://mypriors.com/models/muse-ember-1.1](https://mypriors.com/models/muse-ember-1.1)
99.  Muse Ember 1.1 (Max): rank, score, and price on the Code Arena, [https://arena.ai/leaderboard/code/webdev/models/muse-ember-1.1-max-bglv](https://arena.ai/leaderboard/code/webdev/models/muse-ember-1.1-max-bglv)
100.  Vibe Code Bench Leaderboard & Scores — January 2027 - BenchLM, [https://benchlm.ai/benchmarks/vibecodebench](https://benchlm.ai/benchmarks/vibecodebench)
101.  Vibe Code Bench Leaderboard & Model Scores (Dec 2026) - Useful AI, [https://usefulai.com/benchmarks/vibe-code-bench](https://usefulai.com/benchmarks/vibe-code-bench)
102.  Vibe Code Bench v1.1.1 Leaderboard and Methodology | Vals AI, [https://www.vals.ai/benchmarks/vibe-code-v1-1-1](https://www.vals.ai/benchmarks/vibe-code-v1-1-1)
103.  正在成形的智能计算机架构- 网闻录, [https://abxcyz.com/zh/articles/4126](https://abxcyz.com/zh/articles/4126)
104.  Mistral 5 Flash vs Muse Ember 1.1 Pricing - AnotherWrapper, [https://anotherwrapper.com/tools/llm-pricing/mistral-5-flash/muse-ember-1.1](https://anotherwrapper.com/tools/llm-pricing/mistral-5-flash/muse-ember-1.1)
105.  Muse Ember 1.1 vs Grok 4.7 - AI Model Comparison - OpenRouter, [https://openrouter.ai/compare/meta/muse-ember-1.1/x-ai/grok-4.7](https://openrouter.ai/compare/meta/muse-ember-1.1/x-ai/grok-4.7)
106.  SWE-bench Multimodal Leaderboard and Methodology - Vals AI, [https://www.vals.ai/benchmarks/swebench-multimodal](https://www.vals.ai/benchmarks/swebench-multimodal)
107.  Muse Ember - AI IQ, [https://www.aiiq.org/models/muse-ember/](https://www.aiiq.org/models/muse-ember/)
108.  Muse Ember 1.1 Benchmarks, Price & Specs | TrustTheBench, [https://trustthebench.com/models/muse-ember-1-1](https://trustthebench.com/models/muse-ember-1-1)
109.  Muse Ember 1.1 (High) | LLM Models - HyperAI, [https://hyper.ai/en/models/muse-ember-1-1?variant=muse-ember-1-1-high](https://hyper.ai/en/models/muse-ember-1-1?variant=muse-ember-1-1-high)
110.  Muse Ember 1.1 - API Pricing & Benchmarks - OpenRouter, [https://openrouter.ai/meta/muse-ember-1.1](https://openrouter.ai/meta/muse-ember-1.1)
111.  codereviewbench/docs/methodology-v3.md at main - GitHub, [https://github.com/kodustech/codereviewbench/blob/main/docs/methodology-v3.md](https://github.com/kodustech/codereviewbench/blob/main/docs/methodology-v3.md)
112.  Muse Ember 1.1: AI Code Review Benchmark Results, [https://codereviewbench.com/model/muse-ember-1.1](https://codereviewbench.com/model/muse-ember-1.1)
113.  Release notes - Macroscope, [https://docs.macroscope.com/changelog](https://docs.macroscope.com/changelog)
114.  GitHub - ironbee-ai/code-review-benchmarks, [https://github.com/ironbee-ai/code-review-benchmarks](https://github.com/ironbee-ai/code-review-benchmarks)
115.  The evidence explorer - AI code review research, [https://etelej.com/lab/ai-code-review/evidence/](https://etelej.com/lab/ai-code-review/evidence/)
116.  Best AI Code Review Tools in 2026: Cubic, Copilot, CodeRabbit, [https://www.marktechpost.com/2026/12/26/best-ai-code-review-tools/](https://www.marktechpost.com/2026/12/26/best-ai-code-review-tools/)
117.  \[2601.19494\] AACR-Bench: Evaluating Automatic Code Review with, [https://arxiv.org/abs/2601.19494](https://arxiv.org/abs/2601.19494)
118.  Code review benchmark: OpenQodex and 15 tools, [https://openqodex.com/benchmark](https://openqodex.com/benchmark)
119.  Muse Ember 1.1 (Max): rank, score, and price on the Task ... - Arena AI, [https://arena.ai/leaderboard/agent/task-feedback/models/muse-ember-1.1-max-bglv](https://arena.ai/leaderboard/agent/task-feedback/models/muse-ember-1.1-max-bglv)
120.  Gert Labs → CWE-bench calibration - benchgap, [https://benchgap.net/calibration/gert-labs/current/to/cwe-bench-v2/current](https://benchgap.net/calibration/gert-labs/current/to/cwe-bench-v2/current)
121.  CWE-bench v1 leaderboard - benchgap, [https://benchgap.net/b/cwe-bench%23cwe-bench-v1/current](https://benchgap.net/b/cwe-bench%23cwe-bench-v1/current)
122.  Muse Ember 1.1 Coding Benchmarks & API Pricing | BestAI.page, [https://bestai.page/models/muse-ember-1.1](https://bestai.page/models/muse-ember-1.1)
123.  Terminal-Bench 4.0 Leaderboard and Methodology - Vals AI, [https://www.vals.ai/benchmarks/terminal-bench-4](https://www.vals.ai/benchmarks/terminal-bench-4)
124.  Muse Ember 1.1 coding benchmark results - VulcanBench, [https://vulcanbench.com/models/muse-ember-1-1.html](https://vulcanbench.com/models/muse-ember-1-1.html)
125.  Résultats du benchmark Design Arena (overall) - Phaseo, [https://phaseo.app/fr-FR/benchmarks/design-arena-overall](https://phaseo.app/fr-FR/benchmarks/design-arena-overall)
126.  Muse Ember 1.1 Benchmarks, Cost and Capabilities | Vals AI, [https://www.vals.ai/models/meta\_muse-ember-1-1](https://www.vals.ai/models/meta_muse-ember-1-1)
127.  HLAB-Vals-1.1 Leaderboard and Methodology - Vals AI, [https://www.vals.ai/benchmarks/hlab](https://www.vals.ai/benchmarks/hlab)
128.  Best AI for Finance: Finance Index and Finance Agent Results - Vals AI, [https://www.vals.ai/content/best-ai-for-finance](https://www.vals.ai/content/best-ai-for-finance)
129.  Meta Muse Ember 1.1 Benchmark Results for Data Analysis | Plotly, [https://plotly.com/blog/meta-muse-ember-1-1-plotly-data-analytics-bench/](https://plotly.com/blog/meta-muse-ember-1-1-plotly-data-analytics-bench/)
130.  Muse Ember 1.1 Coding Benchmark - AI Coding Daily, [https://aicodingdaily.com/model/muse-ember-1-1](https://aicodingdaily.com/model/muse-ember-1-1)
131.  AA-InboxBench: Agentic Inbox Assistant Benchmark | Artificial Analysis, [https://artificialanalysis.ai/evaluations/aa-inboxbench](https://artificialanalysis.ai/evaluations/aa-inboxbench)
132.  Blog - mux, [https://usemux.com/blog/](https://usemux.com/blog/)
133.  Muse Ember 1.1 Benchmarks, Pricing & Context Window - LLM Stats, [https://llm-stats.com/models/muse-ember-1.1](https://llm-stats.com/models/muse-ember-1.1)
134.  Meta AI Releases Muse Ember 1.1: 30% Cheaper Small Model, [https://news.dropstab.com/aggregator/u695gowu-meta-ai-releases-muse-ember-1-1-30-cheaper-small-model-built-for-agent-subtasks](https://news.dropstab.com/aggregator/u695gowu-meta-ai-releases-muse-ember-1-1-30-cheaper-small-model-built-for-agent-subtasks)
135.  MetaProvider 's Muse profile doesn't match muse-ember ... - GitHub, [https://github.com/pydantic/pydantic-ai/issues/16874](https://github.com/pydantic/pydantic-ai/issues/16874)
136.  Muse Ember vs Haiku 5.5: The 100K-Token Gap - APIClaw, [https://apiclaw.biz/blog/muse-ember-vs-haiku-5-5/](https://apiclaw.biz/blog/muse-ember-vs-haiku-5-5/)
137.  Muse Ember 1.1 on VulcanBench Frontier v4: session traces - GitHub, [https://github.com/morganlinton/vulcanbench-muse-ember11-traces](https://github.com/morganlinton/vulcanbench-muse-ember11-traces)
138.  vs - Muse Ember 1.1 - BenchLeader, [https://www.benchleader.com/compare/muse-ember-vs-muse-ember-1-1](https://www.benchleader.com/compare/muse-ember-vs-muse-ember-1-1)
139.  Muse Ember 1.1 Review: Pricing, Benchmarks & What's New, [https://www.buildfastwithai.com/blogs/muse-ember-1-1-review](https://www.buildfastwithai.com/blogs/muse-ember-1-1-review)
140.  DSH vs Muse Code: Coding Agent Comparison - Artificial Analysis, [https://artificialanalysis.ai/agents/coding-agents/comparisons/deepseek-harness-vs-muse-code](https://artificialanalysis.ai/agents/coding-agents/comparisons/deepseek-harness-vs-muse-code)
141.  Error handling - Meta Model API, [https://dev.meta.ai/docs/error-handling](https://dev.meta.ai/docs/error-handling)
142.  Muse Ember 1.1 ends its turn early on long tasks, after a status line, [https://github.com/CommandCodeAI/command-code/issues/1220](https://github.com/CommandCodeAI/command-code/issues/1220)
143.  Muse Ember 1.1 vs Step 5 - BenchLeader, [https://www.benchleader.com/compare/muse-ember-1-1-vs-step-5](https://www.benchleader.com/compare/muse-ember-1-1-vs-step-5)
144.  GPT-5.5 vs Muse Ember 1.1 - BenchLeader, [https://www.benchleader.com/fr/compare/gpt-5-5-vs-muse-ember-1-1](https://www.benchleader.com/fr/compare/gpt-5-5-vs-muse-ember-1-1)
145.  Muse Ember 1.1 vs Qwen3.8 Max - BenchLeader, [https://www.benchleader.com/fr/compare/muse-ember-1-1-vs-qwen3-8-max](https://www.benchleader.com/fr/compare/muse-ember-1-1-vs-qwen3-8-max)
146.  Claude Opus 5 vs Muse Ember 1.1: AI Model Comparison | impossibl, [https://impossibl.com/compare/anthropic/claude-opus-5/meta/muse-ember-1.1](https://impossibl.com/compare/anthropic/claude-opus-5/meta/muse-ember-1.1)
147.  Muse Ember 1.1 vs Muse Wonder - BenchLeader, [https://www.benchleader.com/compare/muse-ember-1-1-vs-muse-wonder](https://www.benchleader.com/compare/muse-ember-1-1-vs-muse-wonder)
148.  GPT-6.1 Sol vs Muse Ember 1.1 - BenchLeader, [https://www.benchleader.com/compare/gpt-6-1-sol-vs-muse-ember-1-1](https://www.benchleader.com/compare/gpt-6-1-sol-vs-muse-ember-1-1)
149.  Best Legal AI: Which Models and Tools Lead Legal Benchmarks, [https://www.vals.ai/content/best-legal-ai](https://www.vals.ai/content/best-legal-ai)
150.  Find the one photo: a whole photo library in one prompt - Meta AI, [https://dev.meta.ai/docs/cookbook/find-the-one-photo](https://dev.meta.ai/docs/cookbook/find-the-one-photo)
151.  Muse Ember 1.1 Is the new GOAT for me. : r/opencode - Reddit, [https://www.reddit.com/r/opencode/comments/1yhh877/muse\_ember\_11\_is\_the\_new\_goat\_for\_me/](https://www.reddit.com/r/opencode/comments/1yhh877/muse_ember_11_is_the_new_goat_for_me/)
152.  J'essaie Muse Ember 1.1 et jusqu'à présent, c'est très ... - Reddit, [https://www.reddit.com/r/opencode/comments/1yg9xcf/i\_am\_trying\_muse\_ember\_11\_so\_far\_very\_impressive/?tl=fr](https://www.reddit.com/r/opencode/comments/1yg9xcf/i_am_trying_muse_ember_11_so_far_very_impressive/?tl=fr)
153.  Working with the agent - Meta Model API, [https://dev.meta.ai/docs/muse-code/interactive](https://dev.meta.ai/docs/muse-code/interactive)
154.  Muse Code, harness IA : installation, coût et alternatives, [https://ia-top.fr/comparateur-harness/outils/muse-code/](https://ia-top.fr/comparateur-harness/outils/muse-code/)
155.  What Is Meta PSIVal? Meta's Best AI Agent Passes Only 27.6, [https://www.aiposthub.com/en/what-is-meta-psival-meta-s-best-ai-agent-passes-only-27-6-testing-personal-ai-on-memory-and-discretion-en-448ea2/](https://www.aiposthub.com/en/what-is-meta-psival-meta-s-best-ai-agent-passes-only-27-6-testing-personal-ai-on-memory-and-discretion-en-448ea2/)
156.  Meta PSIVal: Best Agent Passes Only 27.6% of Runs | CodeMyPixel, [https://codemypixel.com/blog/meta-psival-best-agent-27-6-percent](https://codemypixel.com/blog/meta-psival-best-agent-27-6-percent)
157.  Responses API - Meta Model API, [https://dev.meta.ai/docs/protocols/responses](https://dev.meta.ai/docs/protocols/responses)
158.  C'est vraiment sérieux ? Muse Ember 1.1 est très rapide et efficace, [https://www.reddit.com/r/opencode/comments/1yhcyei/is\_this\_for\_real\_muse\_ember\_11\_is\_very\_fast\_and/?tl=fr](https://www.reddit.com/r/opencode/comments/1yhcyei/is_this_for_real_muse_ember_11_is_very_fast_and/?tl=fr)
159.  Muse Ember 1.1 (Max) - WebDev · React - Arena AI, [https://arena.ai/leaderboard/code/webdev/react/models/muse-ember-1.1-max-bglv](https://arena.ai/leaderboard/code/webdev/react/models/muse-ember-1.1-max-bglv)
160.  Start building with Muse Ember, our smallest, most efficient model, [https://dev.meta.ai/resources/blog/build-with-muse-ember](https://dev.meta.ai/resources/blog/build-with-muse-ember)
161.  Bye bye Muse Ember 1.1. You won't be missed! : r/opencode - Reddit, [https://www.reddit.com/r/opencode/comments/1yknqnk/bye\_bye\_muse\_ember\_11\_you\_wont\_be\_missed/](https://www.reddit.com/r/opencode/comments/1yknqnk/bye_bye_muse_ember_11_you_wont_be_missed/)
162.  What's the Best LLM for Code Review? (2026 Benchmark) - Kodus, [https://kodus.io/en/best-llms-for-code-review/](https://kodus.io/en/best-llms-for-code-review/)
163.  DeepSeek V4.1 Flash 1214: Is It Better for Code Review? - Kodus, [https://kodus.io/en/deepseek-v4-1-flash-1214-code-review/](https://kodus.io/en/deepseek-v4-1-flash-1214-code-review/)
164.  Muse Ember 1.1: HTTP 400 when screenshot/image content is, [https://github.com/microsoft/vscode/issues/354125](https://github.com/microsoft/vscode/issues/354125)
165.  opencode/services/site/src/docs/content/console/models.mdx at dev, [https://github.com/anomalyco/opencode/blob/dev/services/site/src/docs/content/console/models.mdx](https://github.com/anomalyco/opencode/blob/dev/services/site/src/docs/content/console/models.mdx)
166.  \[Bug\]: Muse Ember 1.1 rejects requests with recursive JSON schemas, [https://github.com/openbot-hub/openbot/issues/26812](https://github.com/openbot-hub/openbot/issues/26812)
167.  SessionRunner sends forced tool\_choice ("required"/"none"/named, [https://github.com/anomalyco/opencode/issues/45953](https://github.com/anomalyco/opencode/issues/45953)
168.  Cursor router silently replaces native vision with a server-side, [https://forum.cursor.com/t/cursor-router-silently-replaces-native-vision-with-a-server-side-captioner-on-full-price-multimodal-models-gemini-4-carbon-argon-glm-5-3-deepseek-v4-1-flash/181137](https://forum.cursor.com/t/cursor-router-silently-replaces-native-vision-with-a-server-side-captioner-on-full-price-multimodal-models-gemini-4-carbon-argon-glm-5-3-deepseek-v4-1-flash/181137)
169.  Go API: go.training: true contradicts docs for Muse Ember 1.1 Free, [https://github.com/anomalyco/opencode/issues/70857](https://github.com/anomalyco/opencode/issues/70857)
170.  Command code Terminal - Muse Ember 1.1 Free #1215 - GitHub, [https://github.com/CommandCodeAI/command-code/issues/1215](https://github.com/CommandCodeAI/command-code/issues/1215)
171.  \[Bug\] Responses 路由下Muse Ember 1.1 Free 的atem 工具调用XML, [https://github.com/yetone/magpie/issues/9967](https://github.com/yetone/magpie/issues/9967)
172.  Muse Ember 1.1 has started putting these tool calls and other, [https://www.reddit.com/r/opencode/comments/1yx2cu6/muse\_ember\_11\_has\_started\_putting\_these\_tool/](https://www.reddit.com/r/opencode/comments/1yx2cu6/muse_ember_11_has_started_putting_these_tool/)
173.  Duplicate function\_call\_output 400 error from Vercel AI Gateway, [https://github.com/cline/cline/issues/16011](https://github.com/cline/cline/issues/16011)
174.  导致Muse Code 无法选择推理强度· Issue #9668 · yetone/magpie, [https://github.com/yetone/magpie/issues/9668](https://github.com/yetone/magpie/issues/9668)
175.  Muse Ember 1.1 : capacités, benchmarks et tarifs API | POLPROG, [https://polprog.pl/fr/apprendre/muse-ember-1-1-modele-ia-code-agents](https://polprog.pl/fr/apprendre/muse-ember-1-1-modele-ia-code-agents)
176.  meta/muse-ember-1.1 - ngrok.ai, [https://ngrok.ai/models/meta/muse-ember-1.1](https://ngrok.ai/models/meta/muse-ember-1.1)
177.  Chat completion - Meta Model API, [https://dev.meta.ai/docs/protocols/chat-completions](https://dev.meta.ai/docs/protocols/chat-completions)
178.  Meta — Análise de inteligência, desempenho e preço | Artificial, [https://artificialanalysis.ai/pt/providers/meta](https://artificialanalysis.ai/pt/providers/meta)
179.  Can I still use Contributor mode on Meta Model API?, [https://dev.meta.ai/help/policies-and-privacy/contributor-tier](https://dev.meta.ai/help/policies-and-privacy/contributor-tier)
180.  Supplemental Zero Data Retention Terms - Meta AI, [https://dev.meta.ai/legal/zero-data-retention-terms](https://dev.meta.ai/legal/zero-data-retention-terms)
181.  AI models compared: capabilities, pricing, strengths and weaknesses, [https://walterstein.eu/en/ai-models/](https://walterstein.eu/en/ai-models/)
182.  Better deal for Ember 1.1: Meta High Usage subscription vs ... - Reddit, [https://www.reddit.com/r/opencode/comments/1ym9q0j/better\_deal\_for\_ember\_11\_meta\_high\_usage/](https://www.reddit.com/r/opencode/comments/1ym9q0j/better_deal_for_ember_11_meta_high_usage/)
183.  Meta Model API Model Designation and Geographic Use Policy, [https://dev.meta.ai/legal/geographic-use-policy](https://dev.meta.ai/legal/geographic-use-policy)
184.  opencode/services/site/src/docs/content/console/go.mdx at dev, [https://github.com/anomalyco/opencode/blob/dev/services/site/src/docs/content/console/go.mdx](https://github.com/anomalyco/opencode/blob/dev/services/site/src/docs/content/console/go.mdx)
185.  Muse Ember 1.1 Free works in the EU via OpenCode Go - Reddit, [https://www.reddit.com/r/opencode/comments/1yhg6wh/muse\_ember\_11\_free\_works\_in\_the\_eu\_via\_opencode\_go/](https://www.reddit.com/r/opencode/comments/1yhg6wh/muse_ember_11_free_works_in_the_eu_via_opencode_go/)
186.  Pricing - mux, [https://usemux.com/pricing/](https://usemux.com/pricing/)
187.  Why GitHub Copilot Fusion, Muse Ember 1.1 - Aryan Pegwar - Medium, [https://aryanpegwar.medium.com/one-third-the-cost-zero-extra-memory-why-github-copilot-fusion-muse-ember-1-1-968491d361c3](https://aryanpegwar.medium.com/one-third-the-cost-zero-extra-memory-why-github-copilot-fusion-muse-ember-1-1-968491d361c3)
188.  Well well well : r/opencode - Reddit, [https://www.reddit.com/r/opencode/comments/1ykt90r/well\_well\_well/](https://www.reddit.com/r/opencode/comments/1ykt90r/well_well_well/)
189.  Helpful to the User, Harmless to Others? A Live-Service Benchmark, [https://instaxiv.com/p/2612.39754](https://instaxiv.com/p/2612.39754)
190.  OR-Bench-AA | LLM Evaluations - HyperAI, [https://hyper.ai/en/models/evaluations/or-bench-hard-1k-aa](https://hyper.ai/en/models/evaluations/or-bench-hard-1k-aa)
191.  Muse Ember 1.1 is very competitive to Deepseek - Reddit, [https://www.reddit.com/r/DeepSeek/comments/1yg7mw1/muse\_ember\_11\_is\_very\_competitive\_to\_deepseek/](https://www.reddit.com/r/DeepSeek/comments/1yg7mw1/muse_ember_11_is_very_competitive_to_deepseek/)
192.  Claude Haiku 5.5 vs Muse Ember 1.1 vs Qwen 3.8 Flash - tokens.bd, [https://tokens.bd/blog/claude-haiku-5-5-vs-muse-ember-1-1-vs-qwen-3-8-flash](https://tokens.bd/blog/claude-haiku-5-5-vs-muse-ember-1-1-vs-qwen-3-8-flash)
193.  Mistral 5 Flash scores 40 on the Intelligence Index, the leading open, [https://artificialanalysis.ai/articles/mistral-5-flash-and-nano](https://artificialanalysis.ai/articles/mistral-5-flash-and-nano)
194.  Claude Haiku 5.5 - AI Tools Review, [https://aitoolsreview.co.uk/tool/claude-haiku-5-5](https://aitoolsreview.co.uk/tool/claude-haiku-5-5)
195.  Muse Ember 1.1 vs Claude Haiku : quel petit modèle IA ? - Studeria, [https://www.studeria.fr/articles-de-blog/muse-ember-1-1-vs-claude-haiku-5-5](https://www.studeria.fr/articles-de-blog/muse-ember-1-1-vs-claude-haiku-5-5)
196.  GPT-6 Luna vs Muse Ember 1.1 - BenchLeader, [https://www.benchleader.com/compare/gpt-6-luna-vs-muse-ember-1-1](https://www.benchleader.com/compare/gpt-6-luna-vs-muse-ember-1-1)
197.  Best Chinese AI Models 2026: DeepSeek vs GLM vs Qwen vs MiniMax, [https://www.mangomindbd.com/blog/best-chinese-ai-models-2026-deepseek-glm-qwen-minimax](https://www.mangomindbd.com/blog/best-chinese-ai-models-2026-deepseek-glm-qwen-minimax)
198.  Muse Ember 1.1: benchmarks, price and uses - Cheqq, [https://cheqq.ai/models/muse-ember-1-1](https://cheqq.ai/models/muse-ember-1-1)
199.  Muse Ember 1.1: Is It the Best Cheap AI Model? (December 2026), [https://aitoolsreview.co.uk/insights/muse-ember-1-1](https://aitoolsreview.co.uk/insights/muse-ember-1-1)
200.  DeepSeek V4.1 Flash 1214 vs Muse Ember 1.1 - BenchLeader, [https://www.benchleader.com/compare/deepseek-v4-1-flash-1214-vs-muse-ember-1-1](https://www.benchleader.com/compare/deepseek-v4-1-flash-1214-vs-muse-ember-1-1)
201.  DeepSeek V4.1 Flash 1214 vs GPT-6.2 Sol : à égalité, moitié prix, [https://www.orcarouter.ai/fr/blog/deepseek-v4-1-flash-1214-vs-gpt-6-2-sol](https://www.orcarouter.ai/fr/blog/deepseek-v4-1-flash-1214-vs-gpt-6-2-sol)
202.  Mistral 5 Flash vs Muse Ember 1.1 - BenchLeader, [https://www.benchleader.com/compare/mistral-5-flash-vs-muse-ember-1-1](https://www.benchleader.com/compare/mistral-5-flash-vs-muse-ember-1-1)
203.  Mistral Vibe vs ZCode: Coding Agent Comparison - Artificial Analysis, [https://artificialanalysis.ai/agents/coding-agents/comparisons/mistral-vibe-vs-zcode](https://artificialanalysis.ai/agents/coding-agents/comparisons/mistral-vibe-vs-zcode)
204.  Claude Haiku 5.5 : benchmarks et prix, 0,10 $/0,50 $ par 1M, [https://www.benchleader.com/fr/models/claude-haiku-5-5](https://www.benchleader.com/fr/models/claude-haiku-5-5)
205.  Classement Vibe Code Bench v1.1.1 (décembre 2026) - BenchLeader, [https://www.benchleader.com/fr/benchmarks/vals\_vibe\_code\_111](https://www.benchleader.com/fr/benchmarks/vals_vibe_code_111)
206.  GPT-6 Luna vs GPT-6 Astra: 2 leaderboards & API pricing compared, [https://artificialwatch.com/compare/gpt-6-luna-vs-gpt-6](https://artificialwatch.com/compare/gpt-6-luna-vs-gpt-6)
207.  llms.txt - CodeReviewBench, [https://codereviewbench.com/llms.txt](https://codereviewbench.com/llms.txt)
208.  DeepSeek V4 Pro vs DeepSeek V4.1 Flash 1214 for Code Review, [https://codereviewbench.com/compare/deepseek-v4-pro-vs-deepseek-v4.1-flash-1214](https://codereviewbench.com/compare/deepseek-v4-pro-vs-deepseek-v4.1-flash-1214)
209.  Mistral 5 Flash vs Qwen3.6 Max Preview - BenchLeader, [https://www.benchleader.com/fr/compare/mistral-5-flash-vs-qwen3-6-max](https://www.benchleader.com/fr/compare/mistral-5-flash-vs-qwen3-6-max)
210.  Mistral 5 Flash : benchmarks et prix, 0,21 $/0,60 $ par 1M, [https://www.benchleader.com/fr/models/mistral-5-flash](https://www.benchleader.com/fr/models/mistral-5-flash)
211.  Mistral 5 Nano et Flash : un modèle français, frontière, sur un seul, [https://www.ialasolution.com/blog/mistral-5-nano-et-flash-un-modele-francais-frontiere-sur-un-seul-gpu](https://www.ialasolution.com/blog/mistral-5-nano-et-flash-un-modele-francais-frontiere-sur-un-seul-gpu)
212.  Meta Muse Video 2, Image 2 & Glimmer 1.5: Pricing & Specs | Toolfolio, [https://toolfolio.com/articles/what-are-meta-muse-video-2-muse-image-2-and-muse-glimmer-1-5-pricing-local-gpu-requirements-and-how-to-use-them](https://toolfolio.com/articles/what-are-meta-muse-video-2-muse-image-2-and-muse-glimmer-1-5-pricing-local-gpu-requirements-and-how-to-use-them)
213.  What Is Muse Ember 1.1? Meta's Small Model, Explained - Eigent AI, [https://www.eigent.ai/blog/what-is-muse-ember-1-1](https://www.eigent.ai/blog/what-is-muse-ember-1-1)
214.  Kimi K3 vs Muse Ember - DocsBot, [https://docsbot.ai/models/compare/kimi-k3/muse-ember](https://docsbot.ai/models/compare/kimi-k3/muse-ember)
215.  Muse Ember 1.1 vs gpt-oss-120b: Release Comparison, [https://artificialanalysis.ai/models/comparisons/muse-ember-1-1-vs-gpt-oss-120b](https://artificialanalysis.ai/models/comparisons/muse-ember-1-1-vs-gpt-oss-120b)
216.  AA-LCR leaderboard - benchgap, [https://benchgap.net/b/lcr/current](https://benchgap.net/b/lcr/current)
