# Mai Code 2.1 : dossier de fond

Date de la recherche : 2 janvier 2027. Période couverte : juin 2026 au 2 janvier 2027.

## 1. L'essentiel

1.  **Modèle annoncé, non disponible au public.** Microsoft AI a annoncé MAI Code 2.1 le 10 décembre 2026 après une apparition sur Code Arena WebDev le 25 novembre 2026, mais le modèle n'est ni en disponibilité générale (GA) dans GitHub Copilot, ni ouvert sur une API publique (Microsoft Foundry ou OpenRouter) au 2 janvier 2027[1](#source-1). Ne bâtissez aucun pipeline de production dessus avant sa sortie GA et la publication de sa grille tarifaire[4](#source-4).
2.  **Progrès réel de 14,5 points sans inflation de tokens.** Sur l'Artificial Analysis Coding Agent Index v2.1 dans GitHub Copilot CLI (effort max), MAI Code 2.1 passe à 53,5 points contre 39,0 pour MAI Code 2, tout en consommant légèrement moins de tokens par tâche (environ 10,4 millions contre environ 11 millions)[4](#source-4).
3.  **Égalité trompeuse avec GPT-6.2 Astra.** Les deux configurations atteignent 53,5 points en moyenne composite dans des harnais différents (Copilot CLI contre Codex), mais leurs profils s'opposent : MAI Code 2.1 domine la compréhension de dépôt (+12,6 points sur SWE-Atlas-QnA-AA, à 67,7 % contre 55,1 %) et accuse un retard net sur le terminal (-10,1 points sur Terminal-Bench 4.1, à 53,5 % contre 63,6 %)[7](#source-7).
4.  **Rôle prioritaire : Data et Éclaireurs.** Avec 67,7 % sur SWE-Atlas-QnA-AA (à égalité avec Gemini 4 Neon, derrière Muse Wonder Full à 68,8 %) et un rang 3 sur 179 en Data & Analytics sur Code Arena WebDev (1 693 Elo), l'exploration de dépôts, la documentation de passation et les interfaces analytiques forment son meilleur emploi[7](#source-7).
5.  **Lent et bavard en tours : inadapté à l'interactif pressé.** Il demande en moyenne 208,1 tours et 37 minutes 13 secondes par tâche (0,86 réussite par heure), soit quatre fois plus d'étapes que GPT-6.2 Astra (51 tours, 25,1 minutes) et trois fois et demie plus de temps que GPT-6.3 Astra en effort high (10,5 minutes)[4](#source-4). Réservez-le aux tâches asynchrones ou en lot.
6.  **Avantage de coût provisoire et non contractualisé.** Le coût estimé à 0,52 USD par tâche (0,97 USD par tâche réussie) extrapole le tarif promotionnel de MAI Code 2 (0,50 USD en entrée et 2,50 USD en sortie par million de tokens), qui double le 17 mai 2027 ; Microsoft n'a publié aucun barème propre à MAI Code 2.1[5](#source-5).
7.  **Couverture Takt très incomplète (4 lignes renseignées sur 18).** Faute d'API publique, MAI Code 2.1 est absent de 13 des 17 évaluations indépendantes Takt (Intelligence Index, Steerability, Vibe Code Bench, CWE-bench v2, SWE-bench Multimodal, HLE-Diamond et les cinq tests de revue de code), et son tarif API standard officiel reste non documenté[15](#source-15).
8.  **Boîte noire documentaire.** Aucune model card, system card, data card ni note de version n'existe pour MAI Code 2.1 au 2 janvier 2027 : architecture exacte, nombre de paramètres, niveaux d'effort officiels et évaluations de sécurité propres à cette révision restent non documentés[1](#source-1).
9.  **Identité du modèle à vérifier, aucun refus mesuré.** Dans une revue interne Microsoft (microsoft/waza#1553), un relecteur appelé comme mai-code-2 s'est présenté comme mai-code-2.1 : c'est une auto-déclaration, pas une preuve de routage[24](#source-24). Artificial Analysis ne relève aucun refus de sécurité sur 966 essais[23](#source-23). Contrôlez systématiquement l'identifiant du modèle effectivement exécuté.
10.  **Alternatives disponibles immédiatement.** Pour une API publique économique dès aujourd'hui, choisissez DeepSeek V4.1 Flash 1214 (49,0 points sur AA Coding Index, 0,43 USD par tâche, 19,4 minutes) ; pour la qualité maximale en production, privilégiez Claude Opus 5.6 (effort high ou xhigh) ou GPT-6.3 Astra (high)[13](#source-13).

Règle injectable Takt proposée :

mai-code-2.1 : vérifie qu'il est proposé dans Copilot, réserve-le à la lecture de dépôt et aux lots bornés, contrôle chaque commande terminal

## 2. Identité, variantes, harnais et cycle de vie

### Identifiants, statut et cycle de vie

MAI Code 2.1 est un modèle propriétaire fermé (poids non distribués) conçu par Microsoft AI. Le profil public de Kaizhao Liang (membre du personnel technique, MAI Superintelligence) indique qu'il a dirigé le modèle de bout en bout, de la conception architecturale au post-entraînement, avec une contribution de Wen Xiao au post-entraînement[16](#source-16). Il succède directement à MAI Code 2, annoncé trois semaines plus tôt lors de Microsoft Ignite le 17 novembre 2026[4](#source-4).

Son cycle de vie présente un écart inhabituel entre la publication de classements tiers et l'ouverture réelle aux utilisateurs :

| Élément | Valeur vérifiée au 2 janvier 2027 | Source primaire ou tiers |
| --- | --- | --- |
| Nom officiel | MAI Code 2.1 (MAI-Code-2.1 sur Arena) | [Microsoft AI sur X](https://x.com/MicrosoftAI/status/2131059553689280603) |
| Première apparition publique | 25 novembre 2026 (Code Arena WebDev, AutoEval) | [AICoder / Arena](https://aicoder.com/news/news-20261125-arena-mai-code-2-1-webdev-autoeval-1717-debut-13th-microsoft-ai-sixth-lab)[2](#source-2) |
| Annonce officielle éditeur | 10 décembre 2026 (X Microsoft AI et M. Suleyman) | [Artificial Analysis](https://artificialanalysis.ai/models/mai-code-2-1)[3](#source-3) |
| Statut au 2 janvier 2027 | Pré-déploiement / accès interne (non GA) | [Layer3Labs](https://www.layer3labs.io/guides/mai-code-2-explained)[3](#source-3) |
| Identifiants observés | mai-code-2.1 (interne), mai-code-2.1-rn8b (Arena) | [microsoft/waza#1553](https://github.com/microsoft/waza/issues/1553)[10](#source-10) |
| API publique / OpenRouter / retrait | Aucune API ; absent OpenRouter ; retrait non annoncé | [AA Providers](https://artificialanalysis.ai/models/mai-code-2-1/providers)[3](#source-3) |

Au 2 janvier 2027, MAI Code 2.1 ne figure ni dans la documentation officielle des modèles supportés par GitHub Copilot ni dans le catalogue Azure AI Foundry recensé par LiteLLM (qui ne liste que MAI Code 2 Flash)[32](#source-32). Trois signaux publics indépendants attestent toutefois d'un accès interne ou très restreint en décembre 2026 : une revue croisée interne Microsoft (microsoft/waza#1553) où une requête adressée à mai-code-2 a reçu une réponse signée mai-code-2.1[24](#source-24), une télémétrie GitHub Copilot CLI publiée sur le dépôt open source sabbour/solstice comptabilisant 6 341 appels de MAI Code 2.1 entre le 4 et le 31 décembre 2026[35](#source-35), ainsi que deux retours d'utilisateurs sur r/GithubCopilot mentionnant un accès anticipé (« Early access ») ou une entrée visible dans VS Code mais bloquée par l'erreur « The requested model is not supported »[36](#source-36). En outre, la documentation officielle GitHub Copilot avertit pour les modèles MAI que les performances et le comportement peuvent évoluer au fil de la publication de nouveaux checkpoints[37](#source-37).

### Variantes et modèles à ne pas confondre

Microsoft n'a annoncé aucune variante distincte de MAI Code 2.1 (ni version Flash 2.1, ni variante mini, ni version cybersécurité ou contexte étendu séparée) au 2 janvier 2027[33](#source-33). Une référence isolée à « MAI Code 2.2 Flash » dans un fil Reddit ne correspond à aucun modèle publié[36](#source-36).

| Modèle voisin | Date / Statut | Différence clé avec MAI Code 2.1 | Risque de confusion |
| --- | --- | --- | --- |
| MAI Code 2 | 17 nov. 2026 (GA Copilot) | Prédécesseur (2,8 T / 77 Md actifs) ; score AA 39,0 | Model card et tarifs souvent attribués à tort à 2.1[6](#source-6) |
| MAI Code 2 Flash | 17 nov. 2026 (GA Copilot, preview Foundry) | Modèle léger (398 Md / 12 Md actifs), 0,05 / 0,25 USD | Accessible sur Free/Student et Foundry API[3](#source-3) |
| MAI Work Flash | 17 nov. 2026 (M365 / FabricIQ) | Dérivé de Code 2 Flash pour Excel, Word, PowerPoint, DAX | Modèle bureautique, non conçu pour le code agentique[43](#source-43) |
| MAI-Code-1.1-Flash | 11 août 2026 (Retiré 18 déc. 2026) | Ancien modèle léger, option locale Windows ML (96 Go) | Déprécié dans Copilot au profit de Code 2 Flash[3](#source-3) |
| MAI-Code-1-Flash | 2 juin 2026 (Retiré 10 sept. 2026) | Première génération annoncée à Build 2026 | Obsolète et supprimé de toutes les surfaces Copilot[47](#source-47) |
| MAI Cyber 2 Flash / MAI-Thinking-1 | Nov. 2026 / Juin 2026 | Cyber défensive (CyberGym) ; raisonnement général 256K | MAI-Thinking-1 en retrait programmé le 2 mars 2027 sur Foundry[29](#source-29) |

MAI Code 2.1 ne doit pas non plus être confondu avec **GitHub Copilot Fusion**, un système d'orchestration multi-modèles propre à GitHub qui atteint 60 points sur l'Artificial Analysis Coding Agent Index à 4,13 USD par tâche[5](#source-5).

### Disponibilité dans les outils et harnais suivis par Takt

| Outil / Harnais | Statut MAI Code 2.1 (2 janv. 2027) | Remarque vérifiée |
| --- | --- | --- |
| GitHub Copilot CLI | Mesuré (AA) / Accès interne uniquement | Seul harnais mesuré ; absent du changelog CLI jusqu'en v1.0.128[1](#source-1). Bug ouvert [github/copilot-cli#5822](https://github.com/github/copilot-cli/issues/5822) (high, open, CLI 1.0.129-5) : sous-agents en arrière-plan parfois lancés sans outil (availableToolCount: 0), 2 échecs de connexion sur MAI Code 2.1 ; contournement : mode synchrone et vérifier totalToolCalls != 0 |
| GitHub Copilot (IDE, app, cloud) | Non GA (promis « très bientôt ») | Signaux isolés d'Early Access ; erreur « not supported » dans VS Code[3](#source-3) |
| API directe / Microsoft Foundry | Indisponible (promis « très bientôt ») | 0 fournisseur sur AA ; seul MAI Code 2 Flash figure sur Foundry[15](#source-15) |
| OpenCode / OpenRouter | Indisponible | Absent d'OpenRouter ; héritage via compte Copilot non vérifié[3](#source-3) |
| Claude Code / Codex (CLI, app, ext.) / Antigravity (app, CLI agy, IDE) / Muse Code | Indisponible | Harnais fermés ou dédiés à d'autres éditeurs[33](#source-33) |
| Kimi Code / DeepSeek Harness / Grok Build / Mistral Vibe / Qwen Code | Indisponible | Aucun endpoint API public pour connecter MAI Code 2.1[15](#source-15) |

Seule l'interface web d'évaluation à l'aveugle **Code Arena WebDev** (arena.ai) permet de tester MAI Code 2.1 en public dans un navigateur, sans constituer un harnais de développement[2](#source-2).

### Modèles retenus pour la comparaison

Cinq modèles servent de repères au 2 janvier 2027 : **MAI Code 2** (prédécesseur direct dans GitHub Copilot CLI), **GPT-6.2 Astra** (concurrent direct à égalité à 53,5 points sur l'Artificial Analysis Coding Agent Index), **GPT-6.3 Astra** (successeur sorti le 11 décembre 2026 à 55,3 en max et 53,6 en high), **Claude Opus 5.6** (référence agentique sortie le 21 décembre 2026 à 59,8 en max et 58,7 en high) et **DeepSeek V4.1 Flash 1214** (concurrent direct à bas coût et poids ouverts MIT, mesuré à 49,0 points pour 0,43 USD par tâche)[7](#source-7).

## 3. Ce que l'éditeur annonce

### Architecture, entraînement et sécurité

Pour MAI Code 2.1, Microsoft n'a publié ni model card, ni system card, ni data card, ni billet technique détaillé au 2 janvier 2027[1](#source-1). Les déclarations de l'éditeur se limitent aux annonces sur X des 10 et 11 décembre 2026, qui présentent MAI Code 2.1 comme un modèle maison propriétaire atteignant 53 sur l'Artificial Analysis Coding Agent Index (en hausse de 14 points sur MAI Code 2), au niveau de GPT-6.2 Astra pour environ un dixième du coût par tâche, avec un déploiement annoncé « très bientôt » sur GitHub Copilot et Microsoft Foundry ([10 décembre](https://x.com/MicrosoftAI/status/2131059553689280603), [11 décembre](https://x.com/MicrosoftAI/status/2131437727187099911)). Le bilan annuel *MAI 2026 Year in Review* ne mentionne pas MAI Code 2.1.

Sur son site personnel, le responsable technique Kaizhao Liang précise avoir piloté MAI Code 2.1 « de la conception architecturale au post-entraînement », ce qui suggère des ajustements architecturaux potentiels en plus du post-entraînement, sans détail vérifiable[27](#source-27). Les fiches tierces d'Artificial Analysis et d'Arena décrivent pour leur part MAI Code 2.1 comme un modèle multimodal de raisonnement (entrée texte et image, sortie texte) doté d'une fenêtre de 922K tokens[10](#source-10).

### Éléments non divulgués pour MAI Code 2.1

Le nombre de paramètres totaux et actifs, l'architecture exacte, le volume et la provenance des données d'entraînement, la date de coupure des connaissances, le détail des modifications par rapport à MAI Code 2, la liste officielle des niveaux d'effort, la grille tarifaire propre à 2.1 et l'ensemble des évaluations de sécurité (CBRN, cybersécurité, AgentHarm, ODCV-Bench, AgentDojo) sont **Non documentés**[1](#source-1).

### Contexte généalogique du prédécesseur (MAI Code 2, hors 2.1)

À titre strictement contextuel — et **sans attribuer ces caractéristiques à MAI Code 2.1** — la model card et la data card de MAI Code 2 (17 novembre 2026) décrivent un Transformer décodeur-seul sparse Mixture-of-Experts avec encodeur vision intégré (77 milliards de paramètres actifs, 3 milliards d'embeddings, environ 2,8 billions totaux), pré-entraîné sur environ 50 billions de tokens puis étendu à 1 million de tokens sur environ 150 milliards de tokens (coupure des connaissances en août 2026), suivi de SFT et de RL dans GitHub Copilot CLI et VS Code[41](#source-41). Son dispositif de sécurité repose sur un filtrage biologie et cybersécurité à deux niveaux (classifieur temps réel Tier 1 puis raisonneur de sécurité Tier 2). Ses évaluations internes de sécurité indiquent 79,02 % sur ODCV-Bench (Safe), 41,20 % sur SABER, 10,23 % d'exécutions nuisibles et 76,37 % d'exécutions bénignes sur AgentHarm, ainsi que 0,00 % de taux de succès d'attaque (ASR) et 88,08 % d'utilité sur AgentDojo, avec un alignement jugé proche de GPT-5.6 Sol mais inférieur à GPT-6[41](#source-41). Aucune source ne confirme que ces spécifications ou ces scores s'appliquent à MAI Code 2.1.

### Scores publiés par l'éditeur (séparés des mesures Takt)

Microsoft n'a publié aucun résultat issu de son harnais interne MSBench pour MAI Code 2.1. Les seules affirmations chiffrées de l'éditeur pour 2.1 reprennent des classements tiers accompagnés d'un ratio de coût promotionnel ([annonce sur X](https://x.com/MicrosoftAI/status/2131059553689280603)). Le tableau ci-dessous sépare strictement ces déclarations éditeur de celles du prédécesseur MAI Code 2.

| Modèle concerné | Métrique annoncée par Microsoft | Valeur éditeur | Conditions et limites |
| --- | --- | --- | --- |
| MAI Code 2.1 | AA Coding Agent Index (relais X) | 53 pts (6e rang) | Chiffre repris d'Artificial Analysis (max, Copilot CLI), [annonce sur X](https://x.com/MicrosoftAI/status/2131059553689280603) |
| MAI Code 2.1 | Coût relatif face à GPT-6.2 Astra | Environ un dixième du coût | Revendication fondée sur le tarif promo de MAI Code 2[9](#source-9) |
| MAI Code 2.1 (profil lead) | Code Arena WebDev (capture déc. 2026) | 1 746 Elo (4e labo) | Relevé intermédiaire publié sur le profil du responsable[27](#source-27) |
| MAI Code 2 (hors 2.1) | Moyenne 4 tests MSBench et AA | 63,2 % (0,309 USD promo) | DeepSWE 1.1 (73,2 %), TB 2.1 (84,6 %), SWE Atlas (43,1 %), FC 1.1 (52,0 %)[43](#source-43) |
| MAI Code 2 (hors 2.1) | Préférence UI aveugle (258 évaluateurs) | 64 % face à GPT-6 Sol | 67 % à 68 % cités sur d'autres pages Microsoft ; protocole non public[43](#source-43) |

## 4. Relevé des mesures Takt

Le tableau suivant recense les 18 lignes du relevé Takt (les deux sources de précision sur pull requests réelles du point 17 sont ventilées aux lignes 17 et 18). Aucun chiffre éditeur n'y figure. Faute d'API publique, seules **4 évaluations indépendantes sur 17** sont mesurées pour MAI Code 2.1, chacune à un seul niveau d'effort, tandis que le tarif API standard officiel (ligne 11) demeure non documenté.

| N° et Rôle | Test indépendant (version) | Effort (échelle Takt) | Valeur mesurée | Harnais / Date | Source directe |
| --- | --- | --- | --- | --- | --- |
| 1\. Lead | AA Intelligence Index (v5.1.1) | Tous niveaux | Absent du classement / Non mesuré | API publique requise / 23 déc. 2026 | [artificialanalysis.ai](https://artificialanalysis.ai/models/mai-code-2-1)[16](#source-16) |
| 2\. Lead | Arena Steerability (échelle 800–1 300) | Tous niveaux | Absent du classement / Non mesuré | Agent Arena / 28 déc. 2026 | [arena.ai/agent/steerability](https://arena.ai/leaderboard/agent/steerability)[19](#source-19) |
| 3\. Bâtisseurs | AA Coding Agent Index (v2.1) | max (autres : non mesurés) | 53,5 pts (53 arrondi) | GitHub Copilot CLI / 10 déc. 2026 | [artificialanalysis.ai/coding-agents](https://artificialanalysis.ai/agents/coding-agents)[7](#source-7) |
| 4\. Bâtisseurs | Arena tâche réussie (agent\_task\_outcome\_explicit) | Tous niveaux | Absent du classement / Non mesuré | Agent Arena / 28 déc. 2026 | [arena.ai/leaderboard/agent](https://arena.ai/leaderboard/agent)[62](#source-62) |
| 5\. Architectes UI | Code Arena WebDev (Elo) | Effort unique / non précisé | 1 742 ± 17 Elo (#15/180 ; 1 562 votes) | Code Arena WebDev / 29 déc. 2026 | [arena.ai/mai-code-2.1](https://arena.ai/leaderboard/code/webdev/models/mai-code-2.1-rn8b)[10](#source-10) |
| 6\. Architectes UI | Vals AI Vibe Code Bench (v1.1.1) | Tous niveaux | Absent du classement / Non mesuré | OpenHands / 31 déc. 2026 | [vals.ai/vibe-code-v1-1-1](https://www.vals.ai/benchmarks/vibe-code-v1-1-1)[63](#source-63) |
| 7\. Chirurgiens | AA FrontierCode-AA (2.0) | max (autres : non mesurés) | 39,2 % (39 % arrondi) | GitHub Copilot CLI / 10 déc. 2026 | [artificialanalysis.ai/coding-agents](https://artificialanalysis.ai/agents/coding-agents)[5](#source-5) |
| 8\. Chirurgiens | Collinear AI CWE-bench (v2, pass@1) | Tous niveaux | Absent du classement / Non mesuré | 100 public & 250 total / 1er janv. 2027 | [hf.co/cwe-bench](https://huggingface.co/spaces/collinear-ai/cwe-bench-leaderboard)[17](#source-17) |
| 9\. Chirurgiens | Vals AI SWE-bench Multimodal | Tous niveaux | Absent du classement / Non mesuré | 28 modèles / 31 déc. 2026 | [vals.ai/swebench-multimodal](https://www.vals.ai/benchmarks/swebench-multimodal)[18](#source-18) |
| 10\. Data & Éclaireurs | AA SWE-Atlas-QnA-AA | max (autres : non mesurés) | 67,7 % (68 % arrondi) | GitHub Copilot CLI / 10 déc. 2026 | [artificialanalysis.ai/coding-agents](https://artificialanalysis.ai/agents/coding-agents)[5](#source-5) |
| 11\. Data & Éclaireurs | Tarif API standard (entrée / sortie / cache) | Sans objet | Non documenté (pas d'API ; promo 2.0 inférée 0,50 / 2,50 / 0,025 USD) | Copilot MAI Code 2 / 29 déc. 2026 | [artificialanalysis.ai/providers](https://artificialanalysis.ai/models/mai-code-2-1/providers)[5](#source-5) |
| 12\. Joker | AA Terminal-Bench-Science (0.1) | Tous niveaux | Absent du classement / Non mesuré | AA / 31 déc. 2026 | [artificialanalysis.ai/models/mai-code-2-1](https://artificialanalysis.ai/models/mai-code-2-1)[16](#source-16) |
| 13\. Joker | AA HLE-Diamond | Tous niveaux | Absent du classement / Non mesuré | AA / 31 déc. 2026 | [artificialanalysis.ai/models/mai-code-2-1](https://artificialanalysis.ai/models/mai-code-2-1)[16](#source-16) |
| 14\. Auditeurs | Kodus Code Review Bench (Balanced, F2) | Tous niveaux | Absent du classement / Non mesuré | Harnais Kodus (22–27 modèles) / déc. 2026 | [codereviewbench.com](https://codereviewbench.com/leaderboard)[68](#source-68) |
| 15\. Auditeurs | MacroscopeBench (précision, rappel, score) | Tous niveaux | Absent du classement / Non mesuré | Macroscope (24 modèles, F1 et non F2) / déc. 2026 | [macroscope.com/benchmark](https://macroscope.com/benchmark)[20](#source-20) |
| 16\. Auditeurs | Ironbee revue de code LLM (F2) | Tous niveaux | Absent du classement / Non mesuré | 21 LLM bruts / 19 oct. 2026 | [ironbee.ai/blog](https://ironbee.ai/blog/the-honest-raw-llm-code-review-benchmark)[71](#source-71) |
| 17\. Auditeurs | Précision PR réelles — CodeRabbit | Tous niveaux | Absent du classement / Non mesuré | Évaluations PR / déc. 2026 | [coderabbit.ai/blog](https://www.coderabbit.ai/blog/fable-5-2-vs-gpt-6-2-astra-sol)[72](#source-72) |
| 18\. Auditeurs | Précision PR réelles — Qodex / AACR-Bench | Tous niveaux | Absent du classement / Non mesuré | 196 PR / déc. 2026 | [github.com/aacr-bench](https://github.com/5wxwxwxw5/aacr-bench-leaderboard/blob/main/submissions/README.md)[74](#source-74) |

Sur la mesure 3, l'Artificial Analysis Coding Agent Index v2.1 calcule la moyenne équipondérée de trois sous-tests (322 tâches exécutées trois fois chacune) : les graphiques publics d'Artificial Analysis arrondissent les scores à l'entier (53 au total ; 39 %, 54 % et 68 % par sous-test), tandis que les relevés à une décimale relayés par APIYI, Layer3Labs, HyperAI et EpickOne donnent 39,2 %, 53,5 % et 67,7 %, dont la moyenne exacte vaut 53,47 points (arrondie à 53,5)[4](#source-4). Aucune mesure n'est publiée aux efforts none, minimal, low, medium, high ou xhigh.

## 5. Autres mesures indépendantes et écarts avec l'éditeur

### Terminal-Bench 4.1, absence de refus et profil asymétrique

En complément des mesures Takt, l'évaluation indépendante d'Artificial Analysis sur GitHub Copilot CLI (max, 10 décembre 2026) apporte deux mesures essentielles[7](#source-7). Sur **Terminal-Bench 4.1** (66 tâches de terminal agentique), MAI Code 2.1 atteint **53,5 %** (54 % arrondi), doublant le score de MAI Code 2 (26,8 %)[5](#source-5). Ce progrès ne suffit toutefois pas à rattraper le peloton de tête : il reste derrière GPT-6.2 Astra dans Codex (max, 63,6 %), Claude Opus 5.5 dans Claude Code (max, 65 %), Claude Opus 5.6 dans Claude Code (high, 64,7 % ; jusqu'à 73,2 % sur la mesure modèle AA en max avec mini-swe-agent) et GPT-6.3 Astra dans Codex (max, 66,2 %)[7](#source-7). Par ailleurs, Artificial Analysis ne relève **aucun refus de sécurité** sur les 966 essais de MAI Code 2.1, ni sur MAI Code 2[23](#source-23). Les taux de 5,43 % et 6,66 % affichés sur la même page sont ceux de Claude Sonnet 5.6 (max) et de Claude Opus 5.6 (max) dans Claude Code.

| Modèle (effort, harnais) | Index AA v2.1 | SWE-Atlas-QnA-AA | Terminal-Bench 4.1 | FrontierCode-AA 2.0 | Source / Date |
| --- | --- | --- | --- | --- | --- |
| MAI Code 2.1 (max, Copilot CLI) | 53,5 | 67,7 % | 53,5 % | 39,2 % | AA / 10 déc. 2026[7](#source-7) |
| MAI Code 2 (défaut, Copilot CLI) | 39,0 | 56,5 % | 26,8 % | 33,7 % | AA / 10 déc. 2026[4](#source-4) |
| GPT-6.2 Astra (max, Codex) | 53,5 | 55,1 % | 63,6 % | 41,7 % | AA / 10 déc. 2026[7](#source-7) |
| GPT-6.3 Astra (max, Codex) | 55,3 | 55,1 % | 66,2 % | 44,6 % | AA / 12 déc. 2026[77](#source-77) |
| Claude Opus 5.6 (high, Claude Code) | 58,7 | 57,8 % | 64,7 % | 53,7 % | AA / RepoSpend déc. 2026[13](#source-13) |
| DeepSeek V4.1 Flash 1214 (max, DSH) | 49,0 | 63,4 % | 54,0 % | 29,5 % | AA / 23 déc. 2026[81](#source-81) |

![Graphique 1 — mai-code-2.1](/reports/modeles/mai-code-2.1/image1.png)

*Correction du graphique : il affiche des valeurs arrondies. Valeurs exactes, dans l'ordre QnA / Terminal-Bench / FrontierCode : MAI Code 2 à 56,5 % / 26,8 % / 33,7 %, Claude Opus 5.6 high à 57,8 % / 64,7 % / 53,7 %. L'écart de MAI Code 2.1 sur Terminal-Bench 4.1 est de +26,8 points d'après les valeurs non arrondies (+26,7 sur les valeurs arrondies du tableau, 53,5 − 26,8), et non +26,5.*

La ventilation par sous-benchmark montre que le saut de MAI Code 2.1 par rapport à MAI Code 2 repose d'abord sur la correction de la faiblesse terminal (+26,8 points non arrondis sur Terminal-Bench 4.1, soit +26,7 sur 53,5 − 26,8) puis sur un renforcement notable de la lecture de code (+11,3 points non arrondis sur SWE-Atlas-QnA-AA, soit +11,2 sur 67,7 − 56,5), tandis que le gain sur l'ingénierie multi-fichiers reste plus modéré (+5,5 points sur FrontierCode-AA 2.0)[5](#source-5).

### Ventilation détaillée sur Code Arena WebDev

La fiche Code Arena WebDev de MAI Code 2.1 (mise à jour du 29 décembre 2026, 1 562 votes humains, coût médian imputé de 0,38 USD par bataille contre 3,15 USD en médiane du classement) confirme une forte spécialisation par domaine[10](#source-10).

| Sous-catégorie Code Arena WebDev | Rang (sur total) | Score Elo (IC) | Position concurrentielle clé |
| --- | --- | --- | --- |
| Consumer Product | #3 / 179 | 1 711 ± 45 (197 votes) | Devant Fable 5.2 (#4), Opus 5.5 (#5) et Astra 6.2 (#7)[10](#source-10) |
| Data & Analytics | #3 / 179 | 1 693 | Sur la frontière de Pareto ; devant Opus 5.5 (#4) et Astra 6.2 (#7)[11](#source-11) |
| Brand & Marketing | #11 / 179 | 1 735 | Milieu supérieur du classement[10](#source-10) |
| Reference-Based Design | #12 / 179 | 1 791 ± 36 (323 votes) | Au niveau de GPT-6 Astra (#11) et devant Sol 6.2 (#15)[10](#source-10) |
| HTML / Frontend / React | #17 à #18 | 1 719 / 1 756 / 1 760 | 44 à 52 pts sous la frontière de Pareto[10](#source-10) |
| Simulations / Gaming / 3D / Content Tools | #18 à #26 | 1 784 / 1 806 / 1 769 / 1 658 | En retrait sur les outils de création de contenu (#26/173)[10](#source-10) |

![Graphique 2 — mai-code-2.1](/reports/modeles/mai-code-2.1/image3.png)

L'écart de rang entre Consumer Product (#3), Data & Analytics (#3) et Frontend/React (#18) montre que les utilisateurs d'Arena récompensent davantage la pertinence fonctionnelle des tableaux de bord et applications produits que le rendu frontend pur ou les animations 3D (#19)[10](#source-10).

### Autres classements indépendants absents et écarts avec le discours éditeur

MAI Code 2.1 est absent de tous les autres grands classements indépendants consultés au 2 janvier 2027 : Epoch ECI, Epoch Software ECI, DesignArena Full-Stack, AA Agentic Index, AA-Omniscience v1.1, LiveBench, Terminal-Bench 4.0, CursorBench, VulcanBench et DataAnalyticsBench[16](#source-16). Deux résultats indépendants publiés en décembre 2026 ne concernent que son prédécesseur MAI Code 2 — le classement AI Coding Daily dans OpenCode (80,97 en effort high le 5 décembre 2026) et l'étude arXiv 2612.22670v1 RSI-Audit où MAI Code 2 et MAI Code 2 Flash renvoient une liste vide dans au moins 84,2 % des cas[86](#source-86) — et ne doivent pas être reportés sur MAI Code 2.1.

Trois écarts structurels nuancent par ailleurs le message commercial de Microsoft. Premièrement, le score de 53,5 mesure le couple GitHub Copilot CLI + MAI Code 2.1 face au couple Codex + GPT-6.2 Astra ; le score n'est pas garanti dans un autre harnais ou via une API nue[8](#source-8). Deuxièmement, l'avantage de coût repose sur un prix unitaire promotionnel non garanti et non sur la sobriété : le modèle consomme deux fois plus de tokens et quatre fois plus de tours que GPT-6.2 Astra[5](#source-5). Troisièmement, le marché a dépassé le repère choisi dès les jours suivants avec GPT-6.3 Astra (11 décembre, 55,3 en max et 53,6 en high en 10,5 minutes) et Claude Opus 5.6 (21 décembre, 59,8 en max, 59,7 en xhigh et 58,7 en high), alors que MAI Code 2.1 n'était toujours pas livré en GA[13](#source-13).

## 6. Niveaux d'effort et pièges d'effort

### Correspondance et niveaux réellement mesurés

En l'absence de documentation technique officielle pour MAI Code 2.1, les niveaux d'effort qu'il acceptera en disponibilité générale restent **Non documentés**[6](#source-6). Artificial Analysis n'a évalué qu'un seul niveau : **max** dans GitHub Copilot CLI[5](#source-5).

| Niveau échelle Takt | Statut MAI Code 2.1 | Statut famille MAI Code 2 (référence) | Qualité / Coût / Durée mesurés (2.1) |
| --- | --- | --- | --- |
| none | Non documenté | Non listé en model card, mais accepté par Copilot Responses (oh-my-pi#24166)[89](#source-89) | Non mesuré |
| minimal | Non documenté | Non documenté | Non mesuré |
| low | Non documenté | Supporté (model card MAI Code 2)[41](#source-41) | Non mesuré |
| medium | Non documenté | Supporté (model card MAI Code 2)[41](#source-41) | Non mesuré |
| high | Non documenté | Supporté (model card MAI Code 2)[41](#source-41) | Non mesuré |
| xhigh | Non documenté | Supporté (model card MAI Code 2)[41](#source-41) | Non mesuré |
| max | Mesuré (AA, Copilot CLI) | Supporté (model card MAI Code 2)[41](#source-41) | 53,5 pts / 0,52 USD promo / 37,2 min / 208 tours[4](#source-4) |

### Pièges d'effort, non-monotonicité et seuil de 7 USD

L'absence totale de mesures aux efforts low à xhigh empêche de vérifier l'existence d'une non-monotonicité sur MAI Code 2.1. La model card de la famille MAI Code 2 prévient néanmoins explicitement que l'augmentation de l'effort de raisonnement accroît la latence et la consommation de tokens sans toujours améliorer la qualité (limitation n°6)[41](#source-41). À titre de comparaison sur la même suite AA en décembre 2026, le passage à max dégrade fortement le rendement marginal chez les concurrents : Claude Opus 5.6 passe de 59,7 à 59,8 points entre xhigh et max tout en faisant bondir le coût par tâche réussie de 5,21 USD à 18,26 USD et la durée de 24 à 65 minutes, tandis que GPT-6.3 Astra stagne à 53,6 entre high et xhigh[13](#source-13).

Pour MAI Code 2.1, le seuil Takt de **7 USD par tâche n'est pas franchi** même en max (0,52 USD par tâche en promo inférée, environ 1,04 USD après doublement)[4](#source-4). Le piège d'effort est ici **temporel et opérationnel** : 37,2 minutes et 208 tours bloquent les boucles développeur interactives[4](#source-4). Un piège de paramètres touche aussi la lignée MAI Code 2 sur l'API Responses Copilot : envoyer conjointement temperature à 0 et reasoning.effort à low provoque une erreur HTTP 400, alors que la requête passe à l'effort none[89](#source-89). Côté harnais, dans GitHub Copilot CLI avant la version 1.0.126 (14 décembre 2026), basculer de modèle via /model ou sélectionner /agent réinitialisait ou écrasait silencieusement l'effort configuré[53](#source-53).

## 7. Contexte long et compaction

### Taille de fenêtre et plafonds réels par harnais

Artificial Analysis attribue à MAI Code 2.1 une fenêtre de contexte de **922K tokens** (entrée texte et image, sortie texte)[16](#source-16). Ce chiffre correspond au plafond d'entrée de la famille MAI Code 2 (et de MAI Code 2 Flash sur Azure AI Foundry), dont la capacité totale annoncée est de **1 050 000 tokens** répartis en **922 000 tokens en entrée** et **128 000 tokens en sortie**[8](#source-8). Faute de fiche technique dédiée à 2.1, le plafond de sortie synchrone (présumé à 128K par lignée) demeure officiellement **Non documenté** pour 2.1, et aucune API asynchrone ou batch n'est proposée[15](#source-15).

Dans GitHub Copilot, le contexte étendu à 1 million de tokens n'est pas généralisé à toutes les surfaces : il constitue une option sélectionnable à côté de la taille par défaut (dont la valeur exacte par modèle n'est pas publiée sur les pages vérifiées) et reste réservé à **VS Code et GitHub Copilot CLI**[3](#source-3).

### Qualité par palier, seuil fiable mesuré et compaction

| Palier / Paramètre contexte | Résultat vérifié pour MAI Code 2.1 | Commentaire technique |
| --- | --- | --- |
| 128K tokens | Non documenté / Non mesuré | Aucun score RULER, MRCR v2 ou NoLiMa publié[6](#source-6) |
| 256K tokens | Non documenté / Non mesuré | Télémétrie isolée sabbour/solstice : 203 753 tokens/appel en moyenne[35](#source-35) |
| 512K et 1M tokens | Non documenté / Non mesuré | Dégradation près du plafond signalée sur la model card MAI Code 2[41](#source-41) |
| Seuil fiable mesuré (K tokens) | Non documenté | Seuils critiques au-delà de 250K et 300K pour Joker non validés |
| TTL du cache de prompt | 30 min (1 800 s) sur famille MAI Code 2 | Vérifié dans github/copilot-cli#5220 ; 98,14 % cache hit sur solstice[35](#source-35) |
| Compaction en arrière-plan | Corrigé en Copilot CLI v1.0.126 et v1.0.128 | Les seuils étaient ignorés sur fenêtre fraîche MAI-Code-2[53](#source-53) |

La model card de la lignée MAI Code 2 (limitation n°4) reconnaît explicitement une dégradation des performances près de la limite maximale de contexte, accompagnée d'appels d'outils répétés, d'une sous-utilisation du code existant, d'une dérive par rapport aux consignes initiales ou d'arrêts prématurés sans vérification[41](#source-41). Dans GitHub Copilot CLI, la version 1.0.126 (14 décembre 2026) a corrigé un défaut qui faisait ignorer les seuils de compaction en arrière-plan à l'ouverture d'une fenêtre fraîche sur les modèles MAI-Code-2, puis la version 1.0.128 (16 décembre 2026) a bloqué les compactions automatiques en boucle lorsqu'aucun espace n'est libéré[53](#source-53). Sur le terrain, le relevé isolé du dépôt sabbour/solstice (6 341 appels sur 23,71 heures-agent en décembre 2026) montre un fonctionnement continu autour de **204K tokens d'entrée moyens par appel** avec un taux de lecture de cache de **98,14 %**, sans permettre toutefois d'évaluer la dégradation qualitative au-delà de 250K tokens[35](#source-35).

## 8. Usage par rôle Takt et 5 capacités clés

### Évaluation des 7 rôles Takt

| Rôle Takt | Verdict opérationnel | Preuves indépendantes (2.1) | Limites bloquantes | Effort conseillé |
| --- | --- | --- | --- | --- |
| Lead | Non qualifié | 0/2 mesures Takt | Modèle spécialiste code ; absent d'Intelligence Index et de Steerability[16](#source-16) | Non applicable |
| Bâtisseurs | Pertinent en batch asynchrone | AA Coding Index 53,5 pts à 0,52 USD promo[7](#source-7) | 208 tours / 37,2 min ; non GA ; Arena task outcome absent[4](#source-4) | max (seul mesuré) |
| Architectes UI & Systèmes | Fort sur UI data et produit | Arena WebDev 1 742 ± 17 (#15) ; #3 Consumer Product et #3 Data & Analytics[10](#source-10) | #18 Frontend/React ; absent de Vals Vibe Code Bench v1.1.1[10](#source-10) | Effort unique Arena / max |
| Chirurgiens | Insuffisant | FrontierCode-AA 2.0 : 39,2 %[7](#source-7) | Retard terminal (53,5 %) ; absent CWE-bench v2 et SWE-bench Multimodal[7](#source-7) | max (cas simples uniquement) |
| Data & Éclaireurs | Meilleur rôle du modèle | SWE-Atlas-QnA-AA 67,7 % (à égalité avec Gemini 4 Neon, derrière Muse Wonder Full à 68,8 %) ; #3 Data & Analytics WebDev[7](#source-7) | Pas d'API publique ; tarif standard post-promo non publié pour 2.1[6](#source-6) | max (tester high dès GA) |
| Joker | Inapte | 0/2 mesures Takt ; seuil contexte non mesuré | Absent TB-Science et HLE-Diamond ; famille non conçue pour la science[4](#source-4) | Non applicable |
| Auditeurs | Non validé | 0/5 mesures revue de code | Aucune mesure F2 ni précision PR (seuil 40 % non vérifié)[20](#source-20) | Non applicable |

Pour un développeur répartissant le travail entre plusieurs modèles, MAI Code 2.1 se destine — dès son ouverture GA — au rôle d'**éclaireur de dépôt** (cartographie de bases legacy, analyse d'impact, documentation de passation, Q&A d'onboarding) et à la génération économique de prototypes produits ou tableaux de bord analytiques[7](#source-7). La planification (Lead), la remédiation chirurgicale et terminal (Chirurgiens) ainsi que l'audit de pull requests (Auditeurs) doivent rester alloués à des modèles disponibles et mesurés sur ces tâches, tels que Claude Opus 5.6, GPT-6.3 Astra ou Kimi K3.1 Pro[13](#source-13).

### Bilan sourcé des 5 capacités binaires Takt

| Capacité binaire Takt | Statut | Justification factuelle sourcée |
| --- | --- | --- |
| Débogage visuel sur captures | Non documenté | Entrée image listée sur AA[16](#source-16), mais absent de SWE-bench Multimodal (31 déc. 2026) et d'Arena Image-to-WebDev[18](#source-18) |
| Création d'interface from scratch | Non confirmé | Une seule source, Code Arena WebDev : 1 742 ± 17 Elo (#15/180, 1 562 votes), #3 Consumer Product, #3 Data & Analytics et #12 Reference-Based Design[10](#source-10) (réserve : absent de Vibe Code Bench v1.1.1[64](#source-64)) |
| Très grands contextes (plus de 250K tokens) | Non documenté | Fenêtre 922K en entrée listée sur AA[16](#source-16) et environ 204K moyens observés sur solstice[35](#source-35), mais aucune mesure de qualité aux paliers 256K à 1M[6](#source-6) |
| Audit / correction de failles CVE | Non documenté | Absent de Collinear CWE-bench v2 et de CWE-Bench-AA ; segment couvert séparément par MAI Cyber[17](#source-17) |
| Faible hallucination factuelle | Non documenté | Absent d'AA-Omniscience v1.1[16](#source-16) ; la model card de la lignée MAI Code 2 signale des erreurs exprimées avec forte confiance[41](#source-41) |

## 9. Harnais et bugs connus

### Comportement par outil

Le modèle n'étant pas ouvert en dehors de l'écosystème Microsoft et GitHub, son comportement n'est documenté que dans **GitHub Copilot CLI** (évaluation Artificial Analysis, dogfooding interne microsoft/waza et télémétrie isolée sabbour/solstice) ainsi que de manière anecdotique dans **VS Code** via un témoignage isolé sur Reddit signalant l'erreur « The requested model is not supported » lors de la sélection du modèle[24](#source-24). Dans GitHub Copilot CLI, son exécution se caractérise par une granularité très fine (208 tours en moyenne), une réutilisation élevée du cache de prompt (98,14 % sur solstice) et la prise en charge native des instructions AGENTS.md[7](#source-7).

### Tableau des issues GitHub vérifiables

Deux issues GitHub publiques concernent **MAI Code 2.1** : le fil de microsoft/waza#1553 (bug de l'outil waza, où un relecteur appelé comme mai-code-2 se présente comme mai-code-2.1) et [github/copilot-cli#5822](https://github.com/github/copilot-cli/issues/5822) (high, open, Copilot CLI 1.0.129-5 : sous-agents en arrière-plan parfois lancés sans outil, availableToolCount: 0, 2 échecs de connexion sur MAI Code 2.1 ; contournement : mode synchrone et vérifier totalToolCalls != 0). Les quatre autres entrées ci-dessous concernent le harnais GitHub Copilot CLI, son pare-feu Actions et l'API Responses Copilot sur la **lignée MAI Code 2** ; elles sont séparées explicitement afin de ne jamais imputer un défaut de la version 2.0 à la version 2.1, tout en documentant les contraintes du harnais hôte.

| Dépôt, issue et lien | Modèle et harnais | Gravité / Statut (2 janv. 2027) | Versions (touchée / corrigée) | Symptôme exact | Contournement documenté |
| --- | --- | --- | --- | --- | --- |
| [microsoft/waza#1553](https://github.com/microsoft/waza/issues/1553) | **MAI Code 2.1** / Copilot dogfooding | Moyenne / Observation dans une issue fermée le 29 décembre 2026 | waza v0.42.9 / Non applicable (politique checkpoints) | Une revue demandée sur mai-code-2 est signée mai-code-2.1 (auto-déclaration, sans journal de routage)[24](#source-24) | Journaliser l'ID modèle retourné et rejouer un jeu de tests local après mise à jour[24](#source-24) |
| [github/copilot-cli#5844](https://github.com/github/copilot-cli/issues/5844) | Lignée MAI Code 2 (gh-aw#83441) / Copilot CLI et SDK | Élevée / open | CLI 1.0.127, SDK 2.0.16 / Aucune | Jetons GitHub App et Actions rejetés en 400 model\_not\_supported si le modèle n'est activé que par défaut[101](#source-101) | Activer explicitement chaque modèle dans la politique Enterprise[101](#source-101) |
| [github/gh-aw-firewall#12546](https://github.com/github/gh-aw-firewall/issues/12546) | Lignée MAI Code 2 (gh-aw#83441) / Copilot Business et Enterprise | Élevée / fixed | Antérieur à v0.29.23 / v0.29.23 | Rejet HTTP 400 sur l'en-tête Authorization lorsque le jeton Actions emploie le schéma token[102](#source-102) | Mettre à jour vers v0.29.23 (passage au schéma Bearer)[102](#source-102) |
| [github/copilot-cli changelog](https://github.com/github/copilot-cli/blob/main/changelog.md) | Lignée MAI-Code-2 / Copilot CLI | Élevée / fixed | Antérieur à 1.0.126 / 1.0.126 et 1.0.128 | Seuils de compaction ignorés sur nouvelle fenêtre MAI-Code-2 ; effort perdu sur /model et /agent ; compactions à vide[53](#source-53) | Mettre à jour Copilot CLI en version 1.0.128 ou ultérieure[53](#source-53) |
| [can1357/oh-my-pi#24166](https://github.com/can1357/oh-my-pi/issues/24166) | Lignée MAI Code 2 / Copilot Responses API | Moyenne / open (PR #24176 en revue) | omp/19.8.12 / Corrigé pour Flash (#23876) | Rejet HTTP 400 Unsupported parameter: 'temperature' avec temperature à 0 et reasoning.effort à low[89](#source-89) | Omettre temperature et top\_p (supportsSamplingParams: false)[89](#source-89) |

En dehors de GitHub, un signalement isolé sur Microsoft Developer Community (t/11192727, 9 décembre 2026, clôturé « Not a Bug ») rapporte que **MAI Code 2** (non vérifié sur 2.1) entre parfois dans une boucle de raisonnement interne dans Visual Studio 2026 en mode Agent sans appeler l'outil d'édition ; le contournement documenté consiste à ouvrir un nouveau fil Copilot[103](#source-103).

## 10. Coûts réels, falaises tarifaires et quotas

### Tarifs par million de tokens et incertitude contractuelle

MAI Code 2.1 ne dispose d'**aucune grille tarifaire officielle** au 2 janvier 2027[7](#source-7). Les coûts publiés par Artificial Analysis (0,52 USD par tâche) et Arena (0,38 USD par bataille) imputent provisoirement le tarif promotionnel de **MAI Code 2** dans GitHub Copilot[5](#source-5). Tout chiffrage budgétaire demeure donc conditionnel tant que Microsoft ne publie pas le barème propre à 2.1.

| Barème (USD par million de tokens) | Entrée standard | Lecture de cache | Écriture de cache | Sortie | Statut / Validité |
| --- | --- | --- | --- | --- | --- |
| MAI Code 2.1 officiel | Non documenté | Non documenté | Non documenté | Non documenté | Pas d'API publique au 2 janv. 2027[14](#source-14) |
| MAI Code 2 (promo Copilot, imputé par AA) | 0,50 USD | 0,025 USD | 0 USD (non facturée) | 2,50 USD | Jusqu'au 17 mai 2027 (remise de 50 %)[3](#source-3) |
| MAI Code 2 (standard Copilot) | 1,00 USD | 0,05 USD | 0 USD (non facturée) | 5,00 USD | À partir du 17 mai 2027 (doublement)[3](#source-3) |
| GPT-6.2 / 6.3 Astra (jusqu'à 272K entrée) | 8,00 USD | 0,40 USD | 10,00 USD (Copilot) | 40,00 USD | Au-delà de 272K : 16,00 / 0,80 / 20,00 / 60,00 USD[94](#source-94) |
| Claude Opus 5.6 (API standard) | 4,00 USD | 0,20 USD | Facturée selon TTL | 20,00 USD | Même grille qu'Opus 5.5, sans remise promo[26](#source-26) |
| DeepSeek V4.1 Flash 1214 (API officielle) | 0,30 USD | 0,006 USD | Non mentionnée | 1,20 USD | Heures creuses : 0,15 / 0,003 / 0,60 USD (0,098 / 0,294 sur DeepInfra)[56](#source-56) |

### Coût réel par tâche, débit et verbosité

Faute d'API publique, Artificial Analysis ne publie ni débit (tokens par seconde), ni temps jusqu'au premier token (TTFT), ni verbosité détaillée en tokens de réflexion pour MAI Code 2.1 (et sur la lignée MAI Code 2, la chaîne de pensée brute reste chiffrée)[6](#source-6). L'unique donnée d'usage réel documentée provient d'un constat isolé sur le dépôt public sabbour/solstice (4 au 31 décembre 2026, GitHub Copilot CLI) : sur 6 341 appels et 23,71 heures-agent (1,292 milliard de tokens en entrée, 1,268 milliard en lecture de cache, 24,026 millions en écriture de cache et 3,364 millions en sortie), la durée moyenne ressort à **13,46 secondes par appel**, soit un débit agrégé de **39,4 tokens de sortie par seconde** (prefill et appels d'outils inclus), pour une estimation implicite de 52,11 USD au tarif promo MAI Code 2 (104,22 USD après doublement)[35](#source-35).

| Modèle (effort, harnais) | Coût / tâche (AA) | Coût / tâche réussie | Temps mur | Tours / tâche | Réussites / heure |
| --- | --- | --- | --- | --- | --- |
| MAI Code 2.1 (max, Copilot CLI — promo) | 0,52 USD | 0,97 USD | 37,2 min | 208 | 0,86[4](#source-4) |
| MAI Code 2.1 (max, projection post-17 mai 2027) | 1,04 USD | 1,94 USD | 37,2 min | 208 | 0,86[6](#source-6) |
| MAI Code 2 (défaut, Copilot CLI — promo) | 0,50 USD | 1,28 USD | 35,3 min | 197 | 0,66[4](#source-4) |
| DeepSeek V4.1 Flash 1214 (max, DSH) | 0,43 USD | 0,88 USD | 19,4 min | 79 | 1,52[13](#source-13) |
| GPT-6.3 Astra (high, Codex) | 2,15 USD | 4,01 USD | 10,5 min | 54 | 3,06[13](#source-13) |
| Claude Opus 5.6 (xhigh / max, Claude Code) | 3,11 / 10,92 USD | 5,21 / 18,26 USD | 24 / 65 min | 28 / 70 | 1,47 / 0,55[13](#source-13) |

Sur la base des moyennes Artificial Analysis (hors reprises humaines), un volume mensuel de 100, 500 ou 2 000 tâches revient à **52, 260 ou 1 040 USD** pour MAI Code 2.1 au tarif promotionnel, contre **104, 520 ou 2 080 USD** après doublement au 17 mai 2027, et **512, 2 560 ou 10 240 USD** pour GPT-6.2 Astra en effort max (5,12 USD par tâche)[4](#source-4).

![Graphique 3 — mai-code-2.1](/reports/modeles/mai-code-2.1/image2.png)

### Falaises tarifaires

GitHub Copilot n'applique **aucune falaise tarifaire liée à la longueur du contexte** aux modèles MAI, contrairement à GPT-6.2/6.3 Astra et GPT-6.2 Sol dont les tarifs augmentent au-delà de 272K tokens d'entrée, à Grok 4.5 et 4.7 au-delà de 200K, ou à Claude Haiku 5.5 quintuplé au-delà de 100K[94](#source-94). Les modèles MAI ne supportent pas non plus de frais d'écriture de cache dans Copilot[3](#source-3). La principale falaise économique est **calendaire** : le 17 mai 2027 marque la fin du tarif promotionnel de la famille MAI Code 2, avec un doublement simultané de l'entrée, du cache et de la sortie[3](#source-3).

### Quotas, abonnements et gouvernance des données

L'accès futur à MAI Code 2.1 étant annoncé dans GitHub Copilot et Microsoft Foundry, le cadre de facturation Copilot en vigueur pour la lignée MAI Code 2 repose depuis le 1er juin 2026 sur des **AI Credits** (1 crédit vaut 0,01 USD, réinitialisés le 1er du mois à 00h00 UTC), sans que l'éligibilité exacte par plan soit encore arrêtée pour 2.1[3](#source-3).

| Plan GitHub Copilot | Prix mensuel | Quota mensuel AI Credits | Accès MAI Code 2 (référence) | Quotas 5h / hebdomadaires |
| --- | --- | --- | --- | --- |
| Free / Student | 0 USD | Allocation limitée | Non (Flash via Auto uniquement) | Pas de fenêtre 5h documentée[3](#source-3) |
| Pro | 10 USD | 1 500 crédits (15 USD) | Oui (exclut Opus 5.5 et Astra 6.2) | Budget mensuel et rate limits ponctuels[3](#source-3) |
| Pro+ | 39 USD | 7 000 crédits | Oui | Budget mensuel et dépassement plafonnable[3](#source-3) |
| Max | 100 USD | 20 000 crédits | Oui | Budget mensuel et dépassement plafonnable[3](#source-3) |
| Business | 19 USD / siège | 1 900 crédits / siège mutualisés | Oui (activé par défaut sauf veto admin) | Contrôle par politique de modèles[55](#source-55) |
| Enterprise | 39 USD / siège | Mutualisés | Oui (activé par défaut sauf veto admin) | Contrôle par politique de modèles[109](#source-109) |

Sur les plans annuels hérités à requêtes premium, le multiplicateur vaut 1 pour MAI Code 2 et 0,33 pour MAI Code 2 Flash (non documenté pour 2.1)[3](#source-3). Contrairement à Claude Code et ChatGPT/Codex Plus, GitHub Copilot n'impose ni plafond glissant sur 5 heures ni limite hebdomadaire de sessions[108](#source-108).

Concernant la conservation et la localisation des données, les modèles MAI dans GitHub Copilot sont hébergés sur **Azure dans le tenant de GitHub**[115](#source-115). Selon les analyses des conditions de service Copilot, GitHub peut depuis le 24 avril 2026 utiliser les entrées, sorties et extraits de code des plans individuels (Free, Pro, Pro+, Max) pour l'entraînement sauf désactivation explicite dans les paramètres, tandis que les plans Business et Enterprise sont exclus de l'entraînement par défaut[55](#source-55). L'accès **Zero Data Retention (ZDR)** n'est pas activé par défaut et nécessite une approbation spécifique réservée aux clients Business et Enterprise éligibles[91](#source-91). Enfin, aucune garantie de résidence stricte des données dans l'Union européenne propre à MAI Code 2.1 n'est documentée, la page des plans Copilot mentionnant des limites de garantie vis-à-vis du RGPD[116](#source-116).

## 11. Consignes efficaces

Microsoft n'a publié aucun guide de prompting propre à MAI Code 2.1 au 2 janvier 2027[1](#source-1). Les règles ci-dessous s'appuient sur la model card de la famille MAI Code 2[41](#source-41) et sur le profil comportemental mesuré de MAI Code 2.1 dans GitHub Copilot CLI.

### Formulations efficaces

Rédigez les consignes en **anglais**, langue optimisée à la sortie sur la famille MAI Code 2[41](#source-41). Placez les règles critiques en tout début et en toute fin d'un fichier AGENTS.md court (format lu nativement par Copilot), afin de limiter l'oubli au milieu du contexte[54](#source-54). Pour les tâches d'exploration et de passation — point fort du modèle à 67,7 % sur SWE-Atlas-QnA-AA — exigez systématiquement des chemins de fichiers, des numéros de lignes et des chaînes d'appels vérifiées[7](#source-7). Pour les modifications multi-fichiers, découpez le périmètre en lots restreints assortis d'un critère de test vérifiable et d'un plafond explicite de tours afin de contenir la tendance aux boucles longues (208 tours en moyenne)[7](#source-7).

### Formulations et configurations à éviter

Évitez les longs fichiers d'instructions empilant des règles négatives (« ne jamais faire X »), qui dégradent le suivi des consignes[118](#source-118). Évitez également de déléguer sans supervision des opérations terminal ou CI complexes (53,5 % seulement sur Terminal-Bench 4.1) : maintenez une validation humaine avant toute action à effet de bord et exécutez l'agent en bac à sable à moindres privilèges[7](#source-7). Sur l'API Responses Copilot, n'envoyez pas les paramètres d'échantillonnage temperature ou top\_p lorsqu'un effort de raisonnement est actif[89](#source-89). Enfin, ne présumez pas que le modèle exécuté correspond à l'alias demandé sans vérifier les journaux de session[24](#source-24).

### Règle injectable Takt

mai-code-2.1 : vérifie qu'il est proposé dans Copilot, réserve-le à la lecture de dépôt et aux lots bornés, contrôle chaque commande terminal

## 12. Limites intrinsèques, fiabilité et sécurité

Les limites prouvées de MAI Code 2.1 proviennent toutes d'un seul organisme indépendant (Artificial Analysis, dans GitHub Copilot CLI à l'effort max)[7](#source-7). Le modèle accuse un déficit net en exécution terminal et DevOps (53,5 % sur Terminal-Bench 4.1, soit 10,1 points derrière GPT-6.2 Astra dans Codex, 11,1 points derrière Claude Opus 5.6 high dans Claude Code et 19,7 points derrière Claude Opus 5.6 max sur l'évaluation modèle AA)[7](#source-7). Son taux de réussite sur les modifications multi-fichiers complexes reste en retrait (39,2 % sur FrontierCode-AA 2.0 contre 53,0 % à 54,5 % pour Claude Opus 5.6 selon l'effort)[7](#source-7). Sa lenteur et sa verbosité en étapes (208,1 tours et 37,2 minutes par tâche) imposent une supervision prolongée et un coût de blocage élevé en usage interactif[4](#source-4). En revanche, aucun refus de sécurité n'a été relevé sur les 966 essais de la suite Coding Agent Index[23](#source-23).

De nombreux domaines restent totalement **Non documentés** pour MAI Code 2.1 : SQL, programmation système et Rust, débogage visuel sur captures UI, hallucinations factuelles (absent d'AA-Omniscience v1.1), dépassement de périmètre, actions non demandées et fiabilité des appels d'outils hors Copilot CLI. Un commentaire isolé sur un blog français évoque de très bons résultats sur du refactoring legacy C#[120](#source-120), mais il s'agit d'un témoignage unique non recoupé. Sur le prédécesseur MAI Code 2 (non confirmé pour 2.1), la model card mentionne par ailleurs une forte assurance même sur des réponses fausses, une vulnérabilité résiduelle aux injections indirectes, un alignement global inférieur à GPT-6 et une évaluation limitée hors anglais et sur les langages rares[41](#source-41).

Au regard de la règle de malus de Takt — qui exige une mesure par au moins deux organismes distincts ou une confirmation par au moins trois sources indépendantes dans la tâche du rôle sans contournement — **aucun défaut de MAI Code 2.1 ne justifie de malus formel** à ce stade, un seul organisme ayant mesuré ses défaillances agentiques[23](#source-23). En pratique, c'est son indisponibilité en GA et l'absence de 14 des 18 données du relevé Takt qui bloquent son adoption.

## 13. Comparaison et choix

### Tableau comparatif

| Modèle | Index AA v2.1 (effort / harnais) | SWE-Atlas / TB 4.1 / FC 2.0 | Code Arena WebDev | Coût / tâche réussie (temps) | Accès API / GA (2 janv. 2027) |
| --- | --- | --- | --- | --- | --- |
| MAI Code 2.1 | 53,5 (max, Copilot CLI) | 67,7 % / 53,5 % / 39,2 % | 1 742 ± 17 (#15) | 0,97 USD promo ; 1,94 USD proj. (37,2 min) | Non GA ; aucune API[7](#source-7) |
| MAI Code 2 | 39,0 (défaut, Copilot CLI) | 56,5 % / 26,8 % / 33,7 % | Absent du classement | 1,28 USD promo (35,3 min) | GA Copilot ; pas d'API[4](#source-4) |
| GPT-6.2 Astra | 53,5 (max, Codex) | 55,1 % / 63,6 % / 41,7 % | 1 778 ± 10 (#6) | 9,57 USD (25,1 min) | GA API et Copilot[7](#source-7) |
| GPT-6.3 Astra | 55,3 (max) / 53,6 (high, Codex) | 55,1 % / 66,2 % / 44,6 % (max) | 1 933 ± 18 (#1) | 4,01 USD high (10,5 min) / 11,21 USD max | GA API et Codex[13](#source-13) |
| Claude Opus 5.6 | 59,8 (max) / 58,7 (high, Claude Code) | 57,8 % / 64,7 % / 53,7 % (high) | 1 914 ± 20 (#2) | 3,51 USD high (18 min) / 5,21 USD xhigh | GA API, Claude Code, Foundry[13](#source-13) |
| DeepSeek V4.1 Flash 1214 | 49,0 (max, DSH) | 63,4 % / 54,0 % / 29,5 % | 1 695 (#22) | 0,88 USD (19,4 min) | GA API et poids MIT[10](#source-10) |

### Quand préférer MAI Code 2.1

Une fois sa disponibilité générale confirmée dans GitHub Copilot ou Microsoft Foundry, MAI Code 2.1 se justifie lorsque votre équipe standardise déjà sur GitHub Copilot en facturation par AI Credits, traite un fort volume de tâches asynchrones tolérant une latence de 37 minutes et cible en priorité la **compréhension de dépôts** (onboarding, cartographie de code legacy, documentation de passation) ou les **interfaces produits et tableaux de bord analytiques**[7](#source-7).

### Quand choisir un autre modèle

Choisissez **MAI Code 2** aujourd'hui si vous travaillez exclusivement dans GitHub Copilot et avez besoin d'un modèle MAI disponible immédiatement sur des modifications bien bornées ; dès la sortie GA de 2.1 à tarif comparable, MAI Code 2 perdra son intérêt sur toute tâche touchant au terminal[4](#source-4). Choisissez **DeepSeek V4.1 Flash 1214** si vous avez besoin d'une API publique ou d'un déploiement souverain (poids MIT) au meilleur coût dès maintenant : il coûte moins cher par tâche réussie que MAI Code 2.1 même en tarif promotionnel (0,88 USD contre 0,97 USD), termine près de deux fois plus vite (19,4 minutes contre 37,2 minutes) et fait jeu égal sur le terminal (54,0 % contre 53,5 %)[13](#source-13).

Choisissez **GPT-6.3 Astra** (en effort high) pour le dépannage terminal, les migrations de code, la création WebDev de pointe (#1 à 1 933 Elo) et les boucles rapides en équipe : il délivre 3,06 réussites par heure en 10,5 minutes pour 53,6 points (4,01 USD par réussite) et rend GPT-6.2 Astra obsolète au même prix unitaire de 8 USD et 40 USD[13](#source-13). Enfin, privilégiez **Claude Opus 5.6** (en effort high ou xhigh) comme standard polyvalent de production couvrant les rôles Lead, Bâtisseurs, Chirurgiens et Auditeurs, avec une avance décisive sur FrontierCode-AA 2.0 (+14,5 points), Terminal-Bench 4.1 (+11,1 points dans Claude Code high), Code Arena WebDev (+172 Elo) et une disponibilité API immédiate à 4 USD et 20 USD par million de tokens[79](#source-79).

## 14. Réponses aux questions prioritaires

### Q1. MAI Code 2.1 est-il réellement utilisable en production aujourd'hui ?

Non. Au 2 janvier 2027, MAI Code 2.1 n'est ni en disponibilité générale dans GitHub Copilot, ni ouvert sur Microsoft Foundry, ni accessible via une API publique[1](#source-1). Seuls un dogfooding interne Microsoft, une télémétrie isolée dans Copilot CLI (sabbour/solstice) et des mentions isolées d'Early Access sur Reddit (parfois bloquées par « The requested model is not supported » dans VS Code) sont documentés[24](#source-24).

### Q2. Le gain de 14,5 points sur MAI Code 2 provient-il d'une vraie amélioration ou d'un gonflage de tokens ?

Il provient d'une amélioration qualitative réelle, mais sans corriger la longueur des boucles. Entre MAI Code 2 et MAI Code 2.1 sur AA Coding Agent Index v2.1, le score grimpe de 39,0 à 53,5 points pour un volume de tokens légèrement inférieur (environ 10,4 millions contre environ 11 millions) et un nombre d'étapes voisin (208 contre 197)[5](#source-5). Le modèle reste toutefois deux fois plus gourmand en tokens et quatre fois plus long en tours que GPT-6.2 Astra (environ 4,7 millions de tokens, 51 tours)[7](#source-7).

### Q3. L'affirmation « niveau GPT-6.2 Astra au dixième du coût » tient-elle en usage réel ?

Elle ne tient que sous quatre réserves majeures. L'égalité à 53,5 compare deux harnais distincts (Copilot CLI contre Codex)[8](#source-8). Elle masque un retard de 10,1 points sur Terminal-Bench 4.1[7](#source-7). Le coût de 0,52 USD par tâche applique le tarif promotionnel de MAI Code 2 sans confirmation contractuelle pour 2.1[6](#source-6). Enfin, le doublement tarifaire prévu le 17 mai 2027 sur MAI Code 2 ramènerait l'avantage à environ 4,9 fois face à GPT-6.2 Astra max et à environ 2,1 fois face à GPT-6.3 Astra high (3,5 fois plus rapide), tout en plaçant MAI Code 2.1 2,4 fois plus cher que DeepSeek V4.1 Flash 1214 (0,43 USD par tâche)[6](#source-6).

### Q4. Quel niveau d'effort adopter pour éviter des tâches de 37 minutes ?

**Non documenté.** Aucune mesure indépendante ni donnée éditeur n'est publiée aux efforts low, medium, high ou xhigh pour MAI Code 2.1[6](#source-6). Dès sa sortie GA, les équipes devront évaluer medium et high sur leurs propres dépôts afin de mesurer le compromis temps-qualité.

### Q5. Le contexte long (922K / 1M tokens) reste-t-il fiable au-delà de 250K tokens ?

**Non documenté.** Aucun benchmark de rappel ou de raisonnement en contexte long (RULER, MRCR v2) n'existe pour MAI Code 2.1[6](#source-6). Dans Copilot, le contexte étendu 1M n'est accessible que dans VS Code et Copilot CLI[3](#source-3) ; le relevé isolé sabbour/solstice observe un régime soutenu autour de 204K tokens par appel[35](#source-35), et la mise à jour Copilot CLI 1.0.126 est requise pour corriger l'oubli des seuils de compaction sur la famille MAI-Code-2[53](#source-53).

### Q6. Quels sont les risques cachés de gouvernance (identité du modèle, refus, confidentialité) ?

Deux risques concrets ressortent du dossier : un doute sur le modèle réellement servi (dans microsoft/waza#1553, un relecteur appelé comme mai-code-2 s'est présenté comme mai-code-2.1, sans journal de routage pour le prouver ; GitHub prévient par ailleurs que ses checkpoints MAI évoluent)[24](#source-24), ainsi que la politique de données GitHub Copilot (entraînement activé par défaut sur les plans individuels depuis le 24 avril 2026 sauf désactivation manuelle, et ZDR réservé sur approbation aux organisations Business et Enterprise éligibles)[55](#source-55). Les refus ne sont pas un risque mesuré : Artificial Analysis n'en relève aucun sur 966 essais[23](#source-23).

## 15. Contradictions et données manquantes

### Contradictions identifiées entre sources

| Sujet | Valeur / Source A | Valeur / Source B | Explication probable |
| --- | --- | --- | --- |
| Score Code Arena WebDev | 1 717 (AutoEval, rang #13, 25 nov. 2026)[2](#source-2) et 1 746 (capture profil lead, déc. 2026)[27](#source-27) | **1 742 ± 17** (rang #15, 1 562 votes humains, 29 déc. 2026)[10](#source-10) | Remplacement de l'estimation AutoEval initiale par les votes humains, puis recul relatif après les sorties de GPT-6.3 Astra et Claude Opus 5.6. |
| Score AA Coding Agent Index | **53** (graphiques AA, annonces Microsoft, Minerka)[5](#source-5) | **53,5** (relevés décimaux Layer3Labs, APIYI, HyperAI, EpickOne)[4](#source-4) | Arrondi à l'entier sur les visuels principaux d'AA ; la moyenne exacte des trois sous-tests (39,2 %, 53,5 % et 67,7 %) vaut 53,47. |
| Tokens par tâche (AA) | **10 M à 10,4 M** (AI Weekly, Minerka, APIYI)[5](#source-5) | **Environ 11 M** (page copilot-cli d'Artificial Analysis)[23](#source-23) | Arrondi grossier ou léger décalage entre l'annonce du 10 décembre et le tableau de synthèse du harnais. |
| Contexte annoncé | **922K tokens** (fiche AA, BenchLeader)[16](#source-16) | **1M / 1,05M tokens** (contexte étendu Copilot et lignée MAI Code 2)[3](#source-3) | AA affiche le plafond d'entrée (922K), tandis que 1,05M cumule entrée (922K) et sortie (128K). |
| Prix de MAI Code 2.1 | **0,50 / 2,50 USD** affichés sur Arena WebDev et utilisés par AA[5](#source-5) | **Aucun tarif publié** (Layer3Labs, ExplainX, APIYI, OrcaRouter, AA Providers)[6](#source-6) | Arena et AA imputent provisoirement le barème promotionnel de MAI Code 2 à 2.1 faute de grille officielle. |
| Préférence UI MAI Code 2 (contexte) | **64 %** (billet annonce Microsoft AI)[43](#source-43) | **67 % à 68 %** (autres pages Ignite citées par Data Studios) ; 22 % cités sur la page produit[59](#source-59) | Incohérence éditoriale interne de Microsoft sur le modèle précédent, sans lien avec 2.1. |

### Données manquantes critiques (à combler après la sortie GA)

-   **Documentation éditeur propre à 2.1 :** model card, system card, architecture exacte, nombre de paramètres, date de coupure des connaissances, évaluations de sécurité et guide de prompting officiel.
-   **Économie et déploiement :** date de sortie GA (GitHub Copilot et Microsoft Foundry), identifiants API exacts, grille tarifaire standard propre à MAI Code 2.1, tarification de cache et ouverture sur OpenRouter ou OpenCode.
-   **Relevé Takt (14 lignes manquantes sur 18) :** 13 évaluations indépendantes absentes (AA Intelligence Index v5.1.1, Arena Steerability, Arena agent\_task\_outcome\_explicit, Vals Vibe Code Bench v1.1.1, Collinear CWE-bench v2, Vals SWE-bench Multimodal, AA Terminal-Bench-Science 0.1, AA HLE-Diamond, Kodus Balanced, MacroscopeBench, Ironbee, CodeRabbit et Qodex / AACR-Bench) plus le tarif API standard officiel.
-   **Courbes d'exploitation :** qualité, coût et durée aux efforts low, medium, high et xhigh ; débit API mesuré (tokens par seconde et TTFT) ; qualité en contexte long aux paliers 128K, 256K, 512K et 1M ; taux d'hallucination factuelle (AA-Omniscience v1.1) ; performances de MAI Code 2.1 hors GitHub Copilot CLI.

#### Sources des citations

1.  MAI Code 2.1 égale GPT-6.2 Astra sur l'indice Coding Agent, [https://www.orcarouter.ai/fr/blog/mai-code-2-1-coding-agent-index](https://www.orcarouter.ai/fr/blog/mai-code-2-1-coding-agent-index)
2.  Arena: Microsoft's MAI-Code-2.1 Debuts at No. 13 on ... - AICoder, [https://aicoder.com/news/news-20261125-arena-mai-code-2-1-webdev-autoeval-1717-debut-13th-microsoft-ai-sixth-lab](https://aicoder.com/news/news-20261125-arena-mai-code-2-1-webdev-autoeval-1717-debut-13th-microsoft-ai-sixth-lab)
3.  MAI Code 2 is in GitHub Copilot at an eighth of Opus 5.5's price, [https://enjoy.dev/blog/mai-code-2/](https://enjoy.dev/blog/mai-code-2/)
4.  MAI Code 2 Explained: Microsoft's Coding Model and Flash, [https://www.layer3labs.io/guides/mai-code-2-explained](https://www.layer3labs.io/guides/mai-code-2-explained)
5.  [https://minerka.com/stories/aa-mai-code-2-1/](https://minerka.com/stories/aa-mai-code-2-1/)
6.  MAI Code 2.1 vs MAI Code 2: 14 Index Points, Same Card, [https://www.orcarouter.ai/blog/mai-code-2-1-vs-mai-code-2](https://www.orcarouter.ai/blog/mai-code-2-1-vs-mai-code-2)
7.  MAI Code 2.1 vs. GPT-6.2 Astra: Key Differences and How to, [https://help.apiyi.com/en/mai-code-2-1-vs-gpt-6-2-astra-3-use-cases-en.html](https://help.apiyi.com/en/mai-code-2-1-vs-gpt-6-2-astra-3-use-cases-en.html)
8.  MAI Code 2.1 Ties GPT-6.2 Astra on Coding Agent Index - OrcaRouter, [https://www.orcarouter.ai/blog/mai-code-2-1-coding-agent-index](https://www.orcarouter.ai/blog/mai-code-2-1-coding-agent-index)
9.  Microsoft's MAI Code 2.1 Matches GPT-6.2 Astra at One-Tenth the, [https://hermes-ai.net/news/microsoft-s-mai-code-2-1-matches-gpt-6-2-astra-at-one-tenth-the-cost/](https://hermes-ai.net/news/microsoft-s-mai-code-2-1-matches-gpt-6-2-astra-at-one-tenth-the-cost/)
10.  MAI-Code-2.1: rank, score, and price on the Code Arena | WebDev, [https://arena.ai/leaderboard/code/webdev/models/mai-code-2.1-rn8b](https://arena.ai/leaderboard/code/webdev/models/mai-code-2.1-rn8b)
11.  Best AI for Building Data Apps: WebDev Arena, [https://arena.ai/leaderboard/code/webdev/data-analytics](https://arena.ai/leaderboard/code/webdev/data-analytics)
12.  Classement des agents de code - HyperAI, [https://hyper.ai/fr/models/coding-agents](https://hyper.ai/fr/models/coding-agents)
13.  Vitesse des modèles IA : qui finit le travail le plus vite - EpickOne, [https://epickone.fr/vitesse-modeles-ia](https://epickone.fr/vitesse-modeles-ia)
14.  MAI Code 2.1 vs. Claude Opus 5.5: Key Differences and How to, [https://help.apiyi.com/en/mai-code-2-1-vs-claude-opus-5-5-3-use-cases-en.html](https://help.apiyi.com/en/mai-code-2-1-vs-claude-opus-5-5-3-use-cases-en.html)
15.  MAI Code 2.1 (Max) API Provider Benchmarking & Analysis, [https://artificialanalysis.ai/models/mai-code-2-1/providers](https://artificialanalysis.ai/models/mai-code-2-1/providers)
16.  MAI Code 2.1 - Intelligence, Performance & Price Analysis, [https://artificialanalysis.ai/models/mai-code-2-1](https://artificialanalysis.ai/models/mai-code-2-1)
17.  CWE-bench Leaderboard - a Hugging Face Space by collinear-ai, [https://huggingface.co/spaces/collinear-ai/cwe-bench-leaderboard](https://huggingface.co/spaces/collinear-ai/cwe-bench-leaderboard)
18.  [https://www.vals.ai/benchmarks/swebench-multimodal](https://www.vals.ai/benchmarks/swebench-multimodal)
19.  [https://arena.ai/leaderboard/agent/steerability](https://arena.ai/leaderboard/agent/steerability)
20.  [https://macroscope.com/benchmark](https://macroscope.com/benchmark)
21.  MAI Code 2.1 vs GPT-6.2 Astra: 1/10 Cost Claim Checked - explainx.ai, [https://explainx.ai/blog/microsoft-mai-code-2-1-matches-gpt-6-2-astra-one-tenth-cost-claimed-vs-verified-december-2026](https://explainx.ai/blog/microsoft-mai-code-2-1-matches-gpt-6-2-astra-one-tenth-cost-claimed-vs-verified-december-2026)
22.  MAI Code 2.1: Release Date, Benchmarks and Copilot Access, [https://thewwwmagazine.com/mai-code-2-1/](https://thewwwmagazine.com/mai-code-2-1/)
23.  GitHub Copilot: Coding Agent Index Score, Performance & Price, [https://artificialanalysis.ai/agents/coding-agents/copilot-cli](https://artificialanalysis.ai/agents/coding-agents/copilot-cli)
24.  run --transcript-dir writes per-task files that mix all trials with the last, [https://github.com/microsoft/waza/issues/1553](https://github.com/microsoft/waza/issues/1553)
25.  AI Coding Agent Benchmarks & Leaderboard - Artificial Analysis, [https://artificialanalysis.ai/agents/coding-agents](https://artificialanalysis.ai/agents/coding-agents)
26.  Prix des IA : la table de référence des modèles - EpickOne, [https://epickone.fr/prix-modeles-ia](https://epickone.fr/prix-modeles-ia)
27.  Kaizhao Liang — AI Researcher, [https://kyleliang919.github.io/](https://kyleliang919.github.io/)
28.  Wen Xiao | alphaXiv, [https://www.alphaxiv.org/ja/@wen-xiao](https://www.alphaxiv.org/ja/@wen-xiao)
29.  [https://microsoft.ai/news/mai-2026-year-in-review/](https://microsoft.ai/news/mai-2026-year-in-review/)
30.  OpenAI Unveils GPT-6.3 Astra: AI That Sees, Hears, and Works, [https://www.onex.group/articles/openai-unveils-gpt-6-3-astra-ai-that-sees-hears-and-works-autonomously-for-24-hours-ai-news](https://www.onex.group/articles/openai-unveils-gpt-6-3-astra-ai-that-sees-hears-and-works-autonomously-for-24-hours-ai-news)
31.  Microsoft MAI Code 2.1 Ties GPT-6.2 Astra on Coding Index at $0.52, [https://aiweekly.co/alerts/microsoft-mai-code-21-ties-gpt-62-astra-on-coding-index-at-052](https://aiweekly.co/alerts/microsoft-mai-code-21-ties-gpt-62-astra-on-coding-index-at-052)
32.  Modèles IA pris en charge dans GitHub Copilot, [https://docs.github.com/fr/copilot/reference/ai-models/supported-models](https://docs.github.com/fr/copilot/reference/ai-models/supported-models)
33.  MAI Code 2.1 vs Muse Code: What the 1-Point Gap Hides, [https://www.orcarouter.ai/blog/mai-code-2-1-vs-muse-code](https://www.orcarouter.ai/blog/mai-code-2-1-vs-muse-code)
34.  Azure AI Foundry Models & API Pricing (Jan 2027) | LiteLLM, [https://models.litellm.ai/providers/azure\_ai](https://models.litellm.ai/providers/azure_ai)
35.  [https://github.com/sabbour/solstice/blob/main/README.md](https://github.com/sabbour/solstice/blob/main/README.md)
36.  Isn't the MAI Code 2.1 release taking way too long? : r/GithubCopilot, [https://www.reddit.com/r/GithubCopilot/comments/1ypsa1y/isnt\_the\_mai\_code\_21\_release\_taking\_way\_too\_long/](https://www.reddit.com/r/GithubCopilot/comments/1ypsa1y/isnt_the_mai_code_21_release_taking_way_too_long/)
37.  MAI Code 2.1: $0.52/Task Ties GPT-6.2 Astra (Not So Fast) - YouTube, [https://www.youtube.com/watch?v=flmgeQbTf\_4](https://www.youtube.com/watch?v=flmgeQbTf_4)
38.  AI model comparison - GitHub Docs, [https://docs.github.com/en/copilot/reference/ai-models/model-comparison?search-overlay-input=agents&search-overlay-open=true](https://docs.github.com/en/copilot/reference/ai-models/model-comparison?search-overlay-input=agents&search-overlay-open=true)
39.  MAI Code 2.1 vs Muse Code : un point, deux factures différentes, [https://www.orcarouter.ai/fr/blog/mai-code-2-1-vs-muse-code](https://www.orcarouter.ai/fr/blog/mai-code-2-1-vs-muse-code)
40.  Microsoft's MAI Code 2.1 scores 53 on the Coding Agent Index, level, [https://www.reddit.com/r/GithubCopilot/comments/1yhrsxh/microsofts\_mai\_code\_21\_scores\_53\_on\_the\_coding/](https://www.reddit.com/r/GithubCopilot/comments/1yhrsxh/microsofts_mai_code_21_scores_53_on_the_coding/)
41.  MAI Code 2 and MAI Code 2 Flash Model summary - Microsoft AI, [https://microsoft.ai/pdf/MAI-Code-2-And-MAI-Code-2-Flash-Model-Card.pdf](https://microsoft.ai/pdf/MAI-Code-2-And-MAI-Code-2-Flash-Model-Card.pdf)
42.  mai-code-2-flash | Model Catalog - Microsoft Foundry, [https://ai.azure.com/catalog/models/mai-code-2-flash?ref=berberich.dev](https://ai.azure.com/catalog/models/mai-code-2-flash?ref=berberich.dev)
43.  MAI Code 2 and Code 2 Flash: Everyday coding at scalable prices, [https://microsoft.ai/news/introducing-mai-code-2-and-mai-code-2-flash/](https://microsoft.ai/news/introducing-mai-code-2-and-mai-code-2-flash/)
44.  Generative AI Inventory - GitHub Pages, [https://zeljkoobrenovic.github.io/genai-inventory/](https://zeljkoobrenovic.github.io/genai-inventory/)
45.  GitHub Copilot Fusion now supports selection of local models, [https://github.blog/changelog/2026-10-28-github-copilot-fusion-now-supports-selection-of-local-models/](https://github.blog/changelog/2026-10-28-github-copilot-fusion-now-supports-selection-of-local-models/)
46.  Adding LLM models to the GitHub Copilot app, [https://docs.github.com/en/copilot/how-tos/github-copilot-app/add-llm-models](https://docs.github.com/en/copilot/how-tos/github-copilot-app/add-llm-models)
47.  MAI-Code-1-Flash deprecated - Changelog - The GitHub Blog, [https://github.blog/changelog/2026-09-10-mai-code-1-flash-deprecated](https://github.blog/changelog/2026-09-10-mai-code-1-flash-deprecated)
48.  MAI-Code-1-Flash is now available for GitHub Copilot, [https://blog.github.com/changelog/2026-06-02-mai-code-1-flash-is-now-available-for-github-copilot/](https://blog.github.com/changelog/2026-06-02-mai-code-1-flash-is-now-available-for-github-copilot/)
49.  MAI-Code-1-Flash deprecated - Changelog - The GitHub Blog, [https://blog.github.com/changelog/2026-09-10-mai-code-1-flash-deprecated/](https://blog.github.com/changelog/2026-09-10-mai-code-1-flash-deprecated/)
50.  MAI Code 2 vs MAI-Thinking-1: Which Wins? | LumiChats, [https://lumichats.com/compare/mai-code-2-vs-mai-thinking-1](https://lumichats.com/compare/mai-code-2-vs-mai-thinking-1)
51.  Microsoft MAI Models: In-House Reasoning Without Distillation, [https://sudoall.com/microsoft-mai-models-copilot-independence/](https://sudoall.com/microsoft-mai-models-copilot-independence/)
52.  [https://i10x.ai/news/mai-code-2-1-coding-agent-index-53-gpt-6-2-astra-price-per-task](https://i10x.ai/news/mai-code-2-1-coding-agent-index-53-gpt-6-2-astra-price-per-task)
53.  copilot-cli/changelog.md at main - GitHub, [https://github.com/github/copilot-cli/blob/main/changelog.md?ref=apifox.com](https://github.com/github/copilot-cli/blob/main/changelog.md?ref=apifox.com)
54.  AI Awards 2026: which AI tools should your company keep in 2027?, [https://idoption.ai/en/blog/trophees-ia-2026](https://idoption.ai/en/blog/trophees-ia-2026)
55.  Best AI for Coding (Jan 2027): 8 Models, Priced | Better Design, [https://better-design.com/blog/best-ai-for-coding](https://better-design.com/blog/best-ai-for-coding)
56.  9 Best Open-Source Models for Coding in 2027 - DeepInfra, [https://deepinfra.com/blog/best-open-source-models-for-coding](https://deepinfra.com/blog/best-open-source-models-for-coding)
57.  Artificial Analysis: Microsoft MAI Code 2.1 Scores 53 on ... - AICoder, [https://aicoder.com/news/news-20261211-artificial-analysis-mai-code-2-1-coding-agent-index-53-level-gpt-6-2-astra-0-52-per-task](https://aicoder.com/news/news-20261211-artificial-analysis-mai-code-2-1-coding-agent-index-53-level-gpt-6-2-astra-0-52-per-task)
58.  Microsoft's Own Coding Model Just Hit #13 on Arena WebDev, [https://www.youtube.com/shorts/DXPGxZgFHDM](https://www.youtube.com/shorts/DXPGxZgFHDM)
59.  MAI Code 2 | Microsoft AI, [https://microsoft.ai/models/mai-code-2/](https://microsoft.ai/models/mai-code-2/)
60.  Microsoft MAI Code 2 and Code 2 Flash in GitHub Copilot, [https://www.datastudios.org/post/microsoft-mai-code-2-github-copilot-code-2-flash-free-plan](https://www.datastudios.org/post/microsoft-mai-code-2-github-copilot-code-2-flash-free-plan)
61.  Artificial Analysis: AI Model & API Providers Analysis, [https://artificialanalysis.ai/](https://artificialanalysis.ai/)
62.  [https://arena.ai/leaderboard/agent](https://arena.ai/leaderboard/agent)
63.  Vibe Code Bench v1.1.1 Leaderboard and Methodology | Vals AI, [https://www.vals.ai/benchmarks/vibe-code-v1-1-1](https://www.vals.ai/benchmarks/vibe-code-v1-1-1)
64.  Vibe Code Bench v1.1.1 Leaderboard & Model Scores, [https://llmleaderboard.com/benchmarks/vibe-code-v1-1-1](https://llmleaderboard.com/benchmarks/vibe-code-v1-1-1)
65.  CWE-bench Leaderboard & Scores — January 2027 | BenchLM.ai, [https://benchlm.ai/benchmarks/cwe-bench](https://benchlm.ai/benchmarks/cwe-bench)
66.  Agent Index - Rank - LLM Leaderboard, [https://llmleaderboard.com/benchmarks/agent-index](https://llmleaderboard.com/benchmarks/agent-index)
67.  MAI Code 2.1 — compare | Benchmark Heaven, [https://benchmarkheaven.com/compare?model=mai-code-2.1%3A%3Amax](https://benchmarkheaven.com/compare?model=mai-code-2.1::max)
68.  What's the Best LLM for Code Review? (2026 Benchmark) - Kodus, [https://kodus.io/en/best-llms-for-code-review/](https://kodus.io/en/best-llms-for-code-review/)
69.  CodeReviewBench | AI Code Review Benchmark, [https://codereviewbench.com/](https://codereviewbench.com/)
70.  MacroscopeBench: Benchmarking Code Review, [https://macroscope.com/blog/macroscopebench](https://macroscope.com/blog/macroscopebench)
71.  [https://ironbee.ai/blog/the-honest-raw-llm-code-review-benchmark](https://ironbee.ai/blog/the-honest-raw-llm-code-review-benchmark)
72.  Why I Moved Code Reviews Back to Claude Opus 5.5 - Mike Olson, [https://mwolson.org/blog/2026-12-21-claude-opus-5-6-code-reviews-vs-5-5/](https://mwolson.org/blog/2026-12-21-claude-opus-5-6-code-reviews-vs-5-5/)
73.  Fable 5.2 vs Astra and Sol: choosing a model for real coding work, [https://www.coderabbit.ai/blog/fable-5-2-vs-gpt-6-2-astra-sol](https://www.coderabbit.ai/blog/fable-5-2-vs-gpt-6-2-astra-sol)
74.  AACR-Bench: Evaluating Automatic Code Review with Holistic, [https://arxiv.org/html/2601.19494v3/](https://arxiv.org/html/2601.19494v3/)
75.  AI Code Review Tools in 2027: 13 Compared on Depth and Price, [https://qodex.ai/blog/best-ai-code-review-tools](https://qodex.ai/blog/best-ai-code-review-tools)
76.  [https://github.com/5wxwxwxw5/aacr-bench-leaderboard/blob/main/submissions/README.md](https://github.com/5wxwxwxw5/aacr-bench-leaderboard/blob/main/submissions/README.md)
77.  GPT-6.3 Astra vs Opus 5.5: Cost, Speed, Coding | Proje Defteri, [https://projedefteri.com/en/blog/gpt-6-3-astra-vs-claude-opus-5-5/](https://projedefteri.com/en/blog/gpt-6-3-astra-vs-claude-opus-5-5/)
78.  Claude Opus 5.6 vs Claude Haiku 5.5 | Benchmarks & Pricing, [https://askclash.ai/ai-leaderboard/claude-opus-5-6-vs-claude-haiku-5-5](https://askclash.ai/ai-leaderboard/claude-opus-5-6-vs-claude-haiku-5-5)
79.  Best AI Models for Coding, Planning and Code Review | RepoSpend, [https://repospend.com/guides/best-ai-models-for-coding](https://repospend.com/guides/best-ai-models-for-coding)
80.  GPT-6.3 Astra Benchmarks & Pricing — LLM Leaderboard Rank #1, [https://askclash.ai/ai-leaderboard/gpt-6-3-astra](https://askclash.ai/ai-leaderboard/gpt-6-3-astra)
81.  DeepSeek-V4.1-Flash-1214 Benchmark Scores | Sugra Blog, [https://sugra.systems/blog/llm-bench/models/deepseek-v4-1-flash-1214](https://sugra.systems/blog/llm-bench/models/deepseek-v4-1-flash-1214)
82.  MAI-Code-2.1 - WebDev · Consumer Product - Arena AI, [https://arena.ai/leaderboard/code/webdev/consumer-product/models/mai-code-2.1-rn8b](https://arena.ai/leaderboard/code/webdev/consumer-product/models/mai-code-2.1-rn8b)
83.  MAI-Code-2.1 - WebDev · Frontend - Arena AI, [https://arena.ai/leaderboard/code/webdev/frontend/models/mai-code-2.1-rn8b](https://arena.ai/leaderboard/code/webdev/frontend/models/mai-code-2.1-rn8b)
84.  MAI-Code-2.1: rank, score, and price on the Code Arena | WebDev, [https://arena.ai/leaderboard/code/webdev/reference-based-design/models/mai-code-2.1-rn8b](https://arena.ai/leaderboard/code/webdev/reference-based-design/models/mai-code-2.1-rn8b)
85.  MAI-Code-2.1 - WebDev · React - Arena AI, [https://arena.ai/leaderboard/code/webdev/react/models/mai-code-2.1-rn8b](https://arena.ai/leaderboard/code/webdev/react/models/mai-code-2.1-rn8b)
86.  MAI Code 2 Coding Benchmark - AI Coding Daily, [https://aicodingdaily.com/model/mai-code-2](https://aicodingdaily.com/model/mai-code-2)
87.  RSI-Audit: Measuring Frontier Agents on Auditing RL Environments, [https://arxiv.org/html/2612.22670v1](https://arxiv.org/html/2612.22670v1)
88.  Microsoft MAI Code 2.1 Ties GPT-6.2 Astra at a Tenth of the Cost, [https://coheser.com/blog/microsoft-mai-code-2-1-coding-agents-business](https://coheser.com/blog/microsoft-mai-code-2-1-coding-agents-business)
89.  GitHub Copilot mai-code-2 also rejects temperature: 0 for titles and, [https://github.com/can1357/oh-my-pi/issues/24166](https://github.com/can1357/oh-my-pi/issues/24166)
90.  MAI 2 Flash Code pricing & specs — Microsoft | CloudPrice, [https://cloudprice.net/models/microsoft-mai-2-flash-code](https://cloudprice.net/models/microsoft-mai-2-flash-code)
91.  MAI Code 2 vs Claude Sonnet 5.5: Copilot Pricing, DeepSWE, [https://www.datastudios.org/post/mai-code-2-vs-claude-sonnet-5-5-comparison](https://www.datastudios.org/post/mai-code-2-vs-claude-sonnet-5-5-comparison)
92.  Supported AI models in GitHub Copilot - GitHub Docs, [https://docs.github.com/en/copilot/reference/ai-models/supported-models](https://docs.github.com/en/copilot/reference/ai-models/supported-models)
93.  GitHub Copilot CLI, [https://docs.github.com/en/copilot/concepts/copilot-surfaces/copilot-cli](https://docs.github.com/en/copilot/concepts/copilot-surfaces/copilot-cli)
94.  Microsoft Copilot context window in 2027: 128K to 1M tokens by, [https://www.datastudios.org/post/microsoft-copilot-context-window-explained-token-limits-memory-behavior](https://www.datastudios.org/post/microsoft-copilot-context-window-explained-token-limits-memory-behavior)
95.  ChatGPT vs GitHub Copilot for Coding - What the tech, [https://whathetech.net/ai-compare/chatgpt-vs-github-copilot](https://whathetech.net/ai-compare/chatgpt-vs-github-copilot)
96.  [Artificial Analysis — Coding Agent Index](https://artificialanalysis.ai/agents/coding-agents)
97.  Option for 1-hour prompt cache TTL for Claude models (5-minute, [https://github.com/github/copilot-cli/issues/5220](https://github.com/github/copilot-cli/issues/5220)
98.  Le code MAI 2.1 de Microsoft obtient un score de 53 sur l'Index des, [https://www.reddit.com/r/GithubCopilot/comments/1yhrsxh/microsofts\_mai\_code\_21\_scores\_53\_on\_the\_coding/?tl=fr](https://www.reddit.com/r/GithubCopilot/comments/1yhrsxh/microsofts_mai_code_21_scores_53_on_the_coding/?tl=fr)
99.  GPT-6.3 Astra (Max) - Image-to-WebDev - Arena AI, [https://arena.ai/leaderboard/code/image-to-webdev/models/gpt-6.3-astra-max-4tlc](https://arena.ai/leaderboard/code/image-to-webdev/models/gpt-6.3-astra-max-4tlc)
100.  CWE-Bench-AA Leaderboard & Scores — January 2027 - BenchLM, [https://benchlm.ai/benchmarks/aacwebench](https://benchlm.ai/benchmarks/aacwebench)
101.  GitHub App installation tokens don't get models enabled only by the, [https://github.com/github/copilot-cli/issues/5844](https://github.com/github/copilot-cli/issues/5844)
102.  Copilot Business and Enterprise hosts reject the Actions job token, [https://github.com/github/gh-aw-firewall/issues/12546](https://github.com/github/gh-aw-firewall/issues/12546)
103.  GitHub Copilot MAI Code 2 intermittently enters repetitive internal, [https://developercommunity.microsoft.com/t/11192727](https://developercommunity.microsoft.com/t/11192727)
104.  Models and pricing for GitHub Copilot, [https://docs.github.com/en/copilot/reference/copilot-billing/models-and-pricing](https://docs.github.com/en/copilot/reference/copilot-billing/models-and-pricing)
105.  GitHub Copilot Pricing 2026: Plans, Model Costs & AI Credits, [https://vdf.ai/blog/github-copilot-pricing/](https://vdf.ai/blog/github-copilot-pricing/)
106.  GPT-6.3 Astra from Low to Persistent – when to pay more - pas7 studio, [https://pas7.com.ua/blog/en/gpt-6-3-astra-reasoning-effort-modes](https://pas7.com.ua/blog/en/gpt-6-3-astra-reasoning-effort-modes)
107.  Modèles et tarification pour GitHub Copilot, [https://docs.github.com/fr/copilot/reference/copilot-billing/models-and-pricing](https://docs.github.com/fr/copilot/reference/copilot-billing/models-and-pricing)
108.  Claude Code vs GitHub Copilot (2026): Agents and Pricing, [https://atomicagent.io/compare/claude-code-vs-github-copilot/](https://atomicagent.io/compare/claude-code-vs-github-copilot/)
109.  GitHub Copilot Bills Jump 19x: How Token Pricing Hits $847 - Beri.net, [https://www.beri.net/article/github-copilot-token-pricing-shock-847-dollar-bills-2026](https://www.beri.net/article/github-copilot-token-pricing-shock-847-dollar-bills-2026)
110.  Rate Limited but only on 28.5% : r/GithubCopilot - Reddit, [https://www.reddit.com/r/GithubCopilot/comments/1lumfq7/rate\_limited\_but\_only\_on\_285/](https://www.reddit.com/r/GithubCopilot/comments/1lumfq7/rate_limited_but_only_on_285/)
111.  MAI Code 2 and MAI Code 2 Flash in GitHub Copilot, [https://blog.github.com/changelog/2026-11-17-mai-code-2-and-mai-code-2-flash-in-github-copilot/](https://blog.github.com/changelog/2026-11-17-mai-code-2-and-mai-code-2-flash-in-github-copilot/)
112.  Model multipliers for annual plans on request-based billing (legacy), [https://docs.github.com/en/copilot/reference/copilot-billing/request-based-billing-legacy/model-multipliers-for-annual-plans](https://docs.github.com/en/copilot/reference/copilot-billing/request-based-billing-legacy/model-multipliers-for-annual-plans)
113.  La sortie de MAI Code 2.1 ne prend-elle pas beaucoup trop de temps, [https://www.reddit.com/r/GithubCopilot/comments/1ypsa1y/isnt\_the\_mai\_code\_21\_release\_taking\_way\_too\_long/?tl=fr](https://www.reddit.com/r/GithubCopilot/comments/1ypsa1y/isnt_the_mai_code_21_release_taking_way_too_long/?tl=fr)
114.  Best AI for Coding 2026: Verdict and Prices, [https://www.tminusai.com/ai-tools/best-ai-for-coding](https://www.tminusai.com/ai-tools/best-ai-for-coding)
115.  Hosting of models for GitHub Copilot, [https://docs.github.com/en/copilot/reference/ai-models/model-hosting](https://docs.github.com/en/copilot/reference/ai-models/model-hosting)
116.  MAI Code 2 Ignite 2026 : 5 % d'Opus 5.5, les vrais chiffres | Genee, [https://www.genee.tech/blog/microsoft-mai-code-2-ignite-2026-coding-alternatif](https://www.genee.tech/blog/microsoft-mai-code-2-ignite-2026-coding-alternatif)
117.  GitHub Copilot · Plans & pricing for every developer & team, [https://github.com/features/copilot/plans](https://github.com/features/copilot/plans)
118.  Your AGENTS.md is a Liability - Emergent Minds | paddo.dev, [https://paddo.dev/blog/your-agents-md-is-a-liability/](https://paddo.dev/blog/your-agents-md-is-a-liability/)
119.  Claude Opus 5.6 Benchmarks & Pricing — LLM Leaderboard Rank #2, [https://askclash.ai/ai-leaderboard/claude-opus-5-6](https://askclash.ai/ai-leaderboard/claude-opus-5-6)
120.  Microsoft MAI Code 2.1 : performances de GPT-6.2 au dixième du coût, [https://ayinedjimi-consultants.fr/news/microsoft-mai-code-21-github-copilot-benchmark-2026](https://ayinedjimi-consultants.fr/news/microsoft-mai-code-21-github-copilot-benchmark-2026)
121.  GPT-6.2 Astra (Max): rank, score, and price on the Code Arena, [https://arena.ai/leaderboard/code/webdev/models/gpt-6.2-astra-max-fvbt](https://arena.ai/leaderboard/code/webdev/models/gpt-6.2-astra-max-fvbt)
122.  GPT-6.3 Astra (Max): rank, score, and price on the Code Arena, [https://arena.ai/leaderboard/code/webdev/models/gpt-6.3-astra-max-4tlc](https://arena.ai/leaderboard/code/webdev/models/gpt-6.3-astra-max-4tlc)
123.  Claude Opus 5.6 (Max): rank, score, and price on the Code Arena, [https://arena.ai/leaderboard/code/webdev/models/claude-opus-5.6-max-zqjj](https://arena.ai/leaderboard/code/webdev/models/claude-opus-5.6-max-zqjj)
124.  Anthropic ships Claude Opus 5.6 as OpenAI launches GPT-Ada, [https://ashutoshai.com/ai-compass/2026/12/21/](https://ashutoshai.com/ai-compass/2026/12/21/)
125.  GPT-6.3 Astra benchmarks, specs and API pricing | Kingy AI, [https://kingy.ai/blog/gpt-6-3-release-watch/](https://kingy.ai/blog/gpt-6-3-release-watch/)
126.  Major Global AI News (December 7–13, 2026) - note, [https://note.com/sugerpowder/n/ncb6e12076063?hl=en](https://note.com/sugerpowder/n/ncb6e12076063?hl=en)
127.  Claude Opus 5.6 vs GPT-6.3 Astra: Pass Rate, Time & Cost - BeatAPI, [https://beatapi.io/blog/claude-opus-5-6-vs-gpt-6-3-astra](https://beatapi.io/blog/claude-opus-5-6-vs-gpt-6-3-astra)
128.  MAI Code 2.1 : benchmarks, classement et vitesse - BenchLeader, [https://www.benchleader.com/fr/models/mai-code-2-1](https://www.benchleader.com/fr/models/mai-code-2-1)
