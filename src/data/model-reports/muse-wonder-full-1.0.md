# Muse Wonder Full 1.0 : dossier de fond

Date de la recherche : 27 décembre 2026. Période couverte : du 12 octobre 2026 (sortie officielle) au 27 décembre 2026, avec l'historique utile de Muse Code depuis le 5 août 2026.

## 1. L'essentiel

1.  **Modèle verrouillé dans Muse Code, sans API publique.** Fin décembre 2026, muse-wonder-full-1.0 n'est accessible que via les abonnements mensuels Muse Code Power Usage (50 USD) et Maximum Usage (200 USD)[1](#source-1). Régler muse-wonder-1.0 sur l'effort max via l'API ne sélectionne pas la variante Full[5](#source-5).
2.  **« Muse Wonder Max » n'est pas un troisième modèle.** Cette désignation renvoie dans les classements tiers soit à muse-wonder-1.0 réglé sur l'effort max, soit à muse-wonder-full-1.0 en effort max, ou résulte d'une confusion avec le forfait Maximum Usage[1](#source-1).
3.  **Dépassé fin 2026 par Claude Sonnet 5.6 et GPT-6.2 Sol.** Deuxième au lancement sur l'indice Artificial Analysis v4.3 (56), Muse Wonder Full (max) s'établit à 46 (46,5 non arrondi) sur l'indice réétalonné v5.1.1 fin décembre, loin derrière Claude Sonnet 5.6 (59,3) et GPT-6.2 Sol (53,8)[3](#source-3).
4.  **L'effort medium constitue le point optimal empirique.** Sur VulcanBench Frontier v4 (115 exécutions, oct.–nov. 2026), passer de medium à max n'apporte que +0,09 point (88,27 à 88,36), mais allonge la durée moyenne de 50 % (27,3 à 40,9 minutes) et accroît le coût estimé de 44 %[8](#source-8).
5.  **Mode Contributor activé par défaut : désactivation indispensable sur code confidentiel, au prix d'une chute de quota.** Par défaut, tout abonnement Muse Code autorise Meta à entraîner ses modèles sur votre code et interdit contractuellement tout dépôt confidentiel ou sous NDA[10](#source-10). Le désactiver protège les requêtes futures, mais divise l'enveloppe d'usage par un facteur estimé à environ 12 selon une analyse indépendante[11](#source-11).
6.  **Point fort vérifié : exploration de dépôts existants et très faible taux d'hallucination.** Dans Muse Code, Wonder Full atteint 68,8 % sur SWE-Atlas-QnA-AA (nov. 2026) et présente l'un des taux d'hallucination les plus bas du marché (17,6 à 23 % sur AA-Omniscience), grâce à une forte propension à l'abstention[12](#source-12).
7.  **Point faible majeur et recoupé : interface, CSS, captures d'écran et 3D.** Reconnu dans la fiche modèle de Meta, ce déficit se traduit par 17 % sur MazeBench, le rang 18 en Frontend, React et 3D sur Code Arena WebDev, 39,4 % d'achèvement complet sur OSWorld V2.1 et des fuites mémoire WebGL en essai pratique[16](#source-16).
8.  **Exécution lente et verbeuse.** Même en effort low, Muse Wonder Full effectue trois fois plus d'appels modèle et émet 26,5 fois plus de tokens de raisonnement que GPT-6.1 Sol sur VulcanBench, en privilégiant des sondages boîte noire séquentiels plutôt qu'une inspection directe[21](#source-21).
9.  **Windows et MCP restent exposés à des bogues bloquants.** Plusieurs tickets critiques sur le bac à sable Windows (#26, #145, #149, #162), sur MCP (#153, #154, #157) et sur le filtre qui boucle sur les réponses en français (#146) demeurent ouverts fin décembre 2026[22](#source-22).
10.  **Règle d'allocation pratique.** Réservez Muse Wonder Full à l'exploration longue de dépôts non confidentiels ou à l'analyse de corpus multimodaux (audio, vidéo, PDF) si vous détenez déjà un forfait Muse Code Power ou Maximum. Confiez le développement quotidien, le frontend, le terminal et les pipelines API à Claude Sonnet 5.6 ou GPT-6.2 Sol[13](#source-13).

## 2. Identité, versions et cycle de vie

### Identifiants exacts et clarification sur « Muse Wonder Max »

Meta Superintelligence Labs (MSL) a lancé la série Muse Wonder le 12 octobre 2026 ; plusieurs médias spécialisés rapportent le nom de code interne *Watermelon* (non repris dans la documentation produit de Meta)[27](#source-27). La documentation officielle (dev.meta.ai/models/muse-wonder et dev.meta.ai/docs/muse-wonder) ne recense que deux modèles distincts dans cette famille[1](#source-1).

| Modèle officiel | Identifiant catalogue / CLI | Identifiant API publique | Accès au 27 déc. 2026 | Statut |
| --- | --- | --- | --- | --- |
| Muse Wonder Full 1.0 | muse-wonder-full-1.0 | Aucun (non appelable) | Muse Code Power et Maximum | Preview, actif |
| Muse Wonder 1.0 | muse-wonder-1.0 | muse-wonder-1.0 (Meta, GCP, Azure) ; meta/muse-wonder (OpenRouter) | API, clouds, tous plans Muse Code | Preview, actif |
| Muse Wonder Max | N'existe pas | N'existe pas | Notation d'effort max uniquement | Confusion de nommage |

L'identifiant muse-wonder-full-1.0 apparaît dans le tableau catalogue de Meta en face de la mention d'abonnement, dans les journaux MSP de muse serve, dans les appels de clients tiers et sous la route interne muse-code:muse-wonder-full-1.0-contributor observée par VulcanBench en mode Contributor[1](#source-1). Il ne s'agit pas d'un identifiant appelable sur la Meta Model API[33](#source-33).

Aucun troisième modèle intitulé « Muse Wonder Max » n'existe dans le catalogue de Meta. Les plateformes d'évaluation (Artificial Analysis, Arena.ai, MathArena) ajoutent (max) au nom du modèle pour indiquer le niveau maximal d'effort de raisonnement (reasoning\_effort: "max")[1](#source-1). La documentation officielle précise qu'activer max sur muse-wonder-1.0 ne bascule pas vers muse-wonder-full-1.0[5](#source-5).

### Disponibilité, évolutions et changements silencieux

Entre le 12 octobre et le 27 décembre 2026, aucune version 1.1 de Muse Wonder Full n'a été publiée et aucune date de retrait n'a été annoncée (date de retrait : Non documenté)[4](#source-4). Alors que la variante API muse-wonder-1.0 a été déployée sur Google Cloud Vertex AI le 9 novembre 2026 puis dans Microsoft Foundry le 18 décembre 2026 (plafonnée à l'effort xhigh sur ces deux plateformes), muse-wonder-full-1.0 reste strictement limité aux abonnements Muse Code[2](#source-2).

Des environnements tiers permettent d'utiliser muse-wonder-full-1.0, uniquement en pilotant votre binaire local muse et votre abonnement via le protocole MSP (muse serve) ou ACP (muse acp, surface expérimentale) : Conductor (v0.102.0), CodeAgentSwarm (v2.4.0), Helicon, Zed, OpenClaw (@openclaw/muse) ou le serveur muse-mcp[40](#source-40). Sur le plan géographique et légal, Meta indique que Muse Wonder et Muse Wonder Full ne sont pas disponibles en Corée du Sud[5](#source-5), que l'accès est réservé aux personnes de 18 ans et plus[36](#source-36), et que sa politique d'usage géographique exclut plusieurs pays dont la Chine, la Russie, l'Iran, le Pakistan, l'Érythrée et l'Éthiopie ; l'Union européenne n'est pas exclue côté API, mais les avantages et la disponibilité des abonnements Muse Code varient par région[46](#source-46).

Quatre évolutions documentées ont affecté l'écosystème depuis la sortie. Le 12 octobre 2026, après des erreurs HTTP 429 constatées jusque sur le forfait à 200 USD, Meta a corrigé un bogue de comptage sur Wonder et Wonder Full et réinitialisé les quotas à deux reprises[34](#source-34). Le 23 octobre 2026, Meta a modifié silencieusement les résultats ExploitGym de Wonder Full dans la fiche modèle sans annonce publique, après avoir corrigé son harnais pour inclure la vulnérabilité attendue dans les prompts (20 drapeaux capturés)[20](#source-20). Entre novembre et décembre 2026, les mises à jour de Muse Code (jusqu'aux versions 1.4.28 et 1.5.1) ont désactivé par défaut les observateurs *skill-reminder* et *verify-reminder* dès la 1.4.24, puis éclaté les compétences intégrées en plugins individuels en désactivant par défaut plusieurs compétences de jeu et de 3D en 1.4.28[39](#source-39). Enfin, le 16 décembre 2026, Meta a supprimé les identifiants API -contributor de Muse Spark, tout en conservant le mode Contributor par défaut sur les abonnements Muse Code[56](#source-56).

Concernant d'éventuelles mises à jour silencieuses des poids de muse-wonder-full-1.0 lui-même : Non documenté. Le recul affiché sur Artificial Analysis (de 56 à 50 puis 46,5) reflète les réétalonnages successifs de l'indice (v4.3 vers v5.0.2 puis v5.1.1), et non une régression démontrée du modèle[3](#source-3).

## 3. Ce que l'éditeur annonce

### Conception, entraînement et zones d'ombre

Meta présente Muse Wonder et Muse Wonder Full comme des modèles de raisonnement propriétaires et fermés, entraînés au centre de données Prometheus (Ohio, échelle gigawatt) à partir de modèles de base plus grands et plus robustes que la gamme Muse Spark[27](#source-27). L'éditeur met en avant deux comportements ciblant les agents autonomes : Active Memory (conservation et rappel d'informations pertinentes entre conversations) et Active Focus (poursuite d'un objectif malgré les blocages, changement d'approche, demandes de clarification et validation avant action sensible)[27](#source-27). Sur une courbe interne, Meta crédite Muse Wonder Full d'un gain d'environ 10 points par rapport à Muse Spark 1.3 sur des tâches hors entraînement[63](#source-63).

Selon la fiche modèle et la documentation développeur, les deux variantes disposent d'une fenêtre de contexte de 1 048 576 tokens (1 M) et acceptent en entrée le texte, les images, la vidéo, l'audio et les fichiers PDF, pour une sortie strictement textuelle[5](#source-5). Meta précise toutefois dans son billet développeur que la prise en charge de l'audio doit être vérifiée selon la surface d'accès[17](#source-17).

La publication technique de Meta laisse plusieurs éléments clés dans l'ombre. L'architecture interne et le nombre de paramètres (dense ou mélange d'experts) sont Non documenté, contrairement au modèle ouvert Muse Spark Open (816 milliards de paramètres totaux, 42 milliards actifs)[33](#source-33). La composition du corpus d'entraînement et la date de coupure des connaissances sont Non documenté[67](#source-67). Le plafond maximal de tokens en sortie pour muse-wonder-full-1.0 est Non documenté dans la documentation officielle[34](#source-34). Le mécanisme technique sous-jacent d'Active Memory n'est pas décrit au-delà de son comportement[34](#source-34). Enfin, le rapport complet de sécurité (*Preparedness Report*) promis « bientôt » le 12 octobre 2026 reste absent fin décembre 2026[3](#source-3).

### Tableau des résultats publiés par Meta

La fiche modèle de 13 pages et la page produit de Meta (12 octobre 2026) comparent muse-wonder-full-1.0 et muse-wonder-1.0 à trois concurrents de septembre 2026[1](#source-1). Tous les modèles figurent en effort max, à l'exception de Muse Wonder Full évalué en xhigh sur SWE-Marathon ; la version exacte du harnais Muse Code utilisée pour ces mesures n'est pas publiée dans la fiche modèle[1](#source-1). Sur ces 14 lignes, Wonder Full devance le groupe sur 6 épreuves (Wonder 1.0 en remporte une septième, MemoryBench), Claude Opus 5.5 sur 6 et GPT-6 Astra sur 1[3](#source-3).

| Épreuve (source citée par Meta, 12 oct. 2026) | Wonder Full | Wonder 1.0 | Opus 5.5 | GPT-6 Astra | Fable 5.1 |
| --- | --- | --- | --- | --- | --- |
| Personal Superintelligence Index (interne) | 59,1 | 54,3 | 55,2 | 54,5 | 49,9 |
| Harvey LAB-AA v1.1 (juridique) | 13,1 | 10,0 | 4,2 | 8,6 | 6,4 |
| Vals Finance Agent V2 | 59,1 | 56,6 | 58,6 | 53,5 | 58,9 |
| HealthBench Pro | 62,3 | 60,5 | 65,6 | 65,3 | 62,1 |
| AutomationBench-AA (fin d'état) | 45,4 | 39,1 | 41,2 | 41,6 | 32,1 |
| GDP.pdf | 33,2 | 30,8 | 30,6 | 34,2 | 27,6 |
| JobBench | 75,3 | 70,5 | 75,4 | 66,1 | 73,1 |
| OSWorld V2.1 partiel (binaire) | 78,4 (39,4) | 72,6 (34,3) | 81,8 (ND) | 75,8 (34,3) | 80,7 (43,1) |
| MemoryBench 64K–100K (interne) | 85,5 | 85,6 | 81,5 | 81,4 | 79,0 |
| Terminal-Bench 4.0-AA | 57,1 | 52,0 | 59,6 | 59,1 | 52,0 |
| DeepSWE 1.1 (Datacurve, pass@1) | 79,0 | 78,8 | 74,2 | 74,1 | 67,4 |
| SWE-Marathon (Abundant AI, harnais mixtes) | 57,5 (xhigh) | 53,1 | 46,3 | 42,5 | 45,6 |
| ProgramBench (de zéro) | 59,0 | 50,0 | 70,5 | 52,5 | 55,5 |
| AA Intelligence Index v4.3.2 | 56 | 52 | 58 | 53 | 53 |

Plusieurs réserves méthodologiques ressortent directement des notes de la fiche modèle. Le tableau mêle des évaluations internes non reproductibles (Personal Superintelligence Index, MemoryBench), des mesures tierces et des exécutions internes « best-effort » des modèles concurrents dont les outils et prompts peuvent ne pas être réglés de manière optimale[30](#source-30). Sur SWE-Marathon (évaluation tierce indépendante d'Abundant AI reprise sur dev.meta.ai), les harnais diffèrent entre familles (Muse Code face à Claude Code et Codex) et Wonder Full tourne en xhigh contre max pour les autres[3](#source-3). Sur OSWorld V2.1, Meta met en avant le score à crédit partiel (78,4 %) alors que le taux de réussite binaire complète s'établit à 39,4 %[17](#source-17). Enfin, Meta n'inclut pas Claude Sonnet 5.5, pourtant à égalité avec Wonder Full sur l'indice Artificial Analysis au lancement (56,0 contre 55,8)[47](#source-47).

## 4. Ce que montrent les mesures indépendantes

Les campagnes indépendantes menées entre mi-octobre et fin décembre 2026 dessinent un portrait nettement moins dominant que celui de l'annonce. D'un côté, le réétalonnage de l'indice Artificial Analysis (v5.1.1) et les sorties de novembre et décembre (GPT-6.2 Sol, GPT-6.3 Astra, Gemini 4 Neon, Claude Sonnet 5.6 et Opus 5.6) ont ramené Muse Wonder Full en milieu de classement général[3](#source-3). De l'autre, les mesures en harnais d'agent font apparaître un profil très contrasté : solide pour comprendre un dépôt existant, en retrait pour livrer des correctifs fusionnables ou des interfaces, et particulièrement lent[13](#source-13).

### Synthèse des benchmarks indépendants portant sur Muse Wonder Full 1.0

Chaque ligne ci-dessous indique la source, la date de mesure ou de relevé, l'effort, l'outil et la version lorsqu'elle est publiée. Lorsque la version du CLI Muse Code ou le niveau d'effort manque dans la source primaire, cela est mentionné explicitement.

| Épreuve et source | Date | Effort, outil et version | Score Wonder Full | Comparaison directe |
| --- | --- | --- | --- | --- |
| AA Intelligence Index v5.1.1 (Artificial Analysis, FelloAI)[3](#source-3) | 21–26 déc. 2026 | max / harnais AA (version CLI non applicable) | 46 (46,5 non arrondi ; rang 39/112) | Opus 5.6 : 65,2 ; GPT-6.3 Astra : 61,5 ; Sonnet 5.6 : 59,3 ; GPT-6.2 Sol : 53,8 ; Wonder 1.0 : 40,3 |
| AA Coding Agent Index v2.1 (Artificial Analysis, Layer3Labs)[13](#source-13) | 16 nov.–26 déc. 2026 | max / Muse Code (version CLI non précisée) | 54,5 % (33,7 min ; 202,4 tours) | Opus 5.6 : 60 ; Sonnet 5.6 : 57,3 ; GPT-6.2 Sol : 52,0 ; Wonder 1.0 : 44,0 |
| AA Coding Agent : FrontierCode-AA 2.0[13](#source-13) | 16 nov. 2026 | max / Muse Code (modèle seul : 37,8 %) | 35,0 % | Opus 5.5 : 44,0 % ; GPT-6 Astra : 42,6 % ; Sonnet 5.6 (AA) : 48,9 % |
| AA Coding Agent : Terminal-Bench 4.1[13](#source-13) | 16 nov.–déc. 2026 | max / Muse Code (modèle seul : 55,6 %) | 59,6 % | Opus 5.5 : 64,6 % ; GPT-6 Astra : 57,6 % ; Sonnet 5.6 (AA) : 62,6 % ; GPT-6.2 Sol : 61,5 % |
| AA Coding Agent : SWE-Atlas-QnA-AA[13](#source-13) | 16 nov. 2026 | max / Muse Code (version CLI non précisée) | 68,8 % | Opus 5.5 : 65,9 % ; Sonnet 5.5 : 64,2 % ; GPT-6 Astra : 59,1 % |
| VulcanBench Frontier v4 (23 tâches, 115 runs)[8](#source-8) | 17 oct.–4 nov. 2026 | low à max / Muse Code 1.4.6 et 1.4.9 | 86,95 à 88,36 (18 à 22/23) | GPT-6.2 Sol (Codex 0.166.0) : 88,44–89,01 (23/23), 3,6 à 9,8x plus rapide |
| Stet.sh (24 changements fusionnés réels)[77](#source-77) | 27 nov. 2026 | low / Muse Code (version CLI non précisée) | 57,1 (14/24 ; rang 3/19) | GPT-6.2 Sol medium (Codex) : 52,8 (15/24) ; Spark 1.3 high : 0–5 H2H |
| SWE-Marathon (Abundant AI, via DataCamp)[47](#source-47) | Oct. 2026 | max / Muse Code (version CLI non précisée) | 53,1 % | Wonder 1.0 : 52,5 % ; Sonnet 5.5 : 51,3 % |
| Code Arena WebDev (Arena.ai, 2 021 votes)[16](#source-16) | 23 déc. 2026 | max / plateforme Arena | 1 722 ± 14 Elo (rang 18) | GPT-6.2 Sol max : 1 756 (rang 11) ; Frontend, React et 3D : rang 18 |
| DesignArena HTML (Intelligence.ai)[80](#source-80) | Déc. 2026 | Effort et version non précisés / non-agentique | 1 461 Elo (rang 5) | Sonnet 5.6 : 1 473 (rang 3) ; GPT-6.2 Sol : 1 451 ; Wonder 1.0 : 1 445 |
| Vals Index / Finance Agent v2.1 (Vals AI)[19](#source-19) | Oct.–5 nov. 2026 | max (non précisé sur v2.1) / harnais Vals | 64,57 % / 67,58 % ± 1,98 (#7/61) | Sonnet 5.6 (Vals Index, déc.) : 68,28 % ; Wonder 1.0 : 63,27 % / 64,7 % |
| Vibe Code Bench 1-100 v1.1 / v1.1.1[83](#source-83) | Nov.–déc. 2026 | max / OpenHands (v1.1) ; harnais non précisé (v1.1.1) | 33,98 % (ancienne version ; absent de v1.1) / 68,64 % (v1.1.1) | Sonnet 5.6 (Vals, déc.) : 49,10 % (v1.1) / 83,29 % (v1.1.1) |
| MazeBench v0.7 (spatial 3D, 73 salles)[18](#source-18) | Oct.–déc. 2026 | max / Muse Code avec outils (version non précisée) | 17 % | GPT-6 Astra : 24 % ; Wonder 1.0 : 0 % |
| AA-Omniscience v1.1 (Artificial Analysis, Suprmind)[14](#source-14) | Oct.–nov. 2026 | max / harnais AA | Indice 30,6 (17,6 % hall., 41 % exact.) | Sonnet 5.6 : 61,8 (35 % hall.) ; GPT-6.2 Sol : 55,4 % hall. |

![Graphique 1 — muse-wonder-full-1.0](/reports/modeles/muse-wonder-full-1.0/image1.png)

### Explication des écarts entre l'éditeur et les mesures indépendantes

Trois facteurs expliquent l'écart entre les scores flatteurs d'octobre et les bilans indépendants de fin d'année.

Premièrement, le harnais d'exécution et le réglage d'effort modifient sensiblement les résultats. Sur SWE-Marathon, la fiche dev.meta.ai reprend l'évaluation tierce indépendante d'Abundant AI à 57,5 % en xhigh, tandis qu'un autre relevé d'Abundant AI (via DataCamp) indique 53,1 % en max dans Muse Code[47](#source-47). Sur l'AA Coding Agent Index v2.1, le couple Muse Code + Wonder Full progresse sur Terminal-Bench 4.1 (59,6 % contre 55,6 % en évaluation modèle) et domine SWE-Atlas-QnA-AA (68,8 %), mais recule sur FrontierCode-AA 2.0 (35,0 % dans Muse Code contre 37,8 % en évaluation modèle) : le harnais facilite l'exploration de dépôt mais ne compense pas ses difficultés à produire des patchs propres et fusionnables[13](#source-13). Sur de petits utilitaires Python, les tests automatisés de Kingy.ai (7 nov. 2026, abonnement Power, effort non précisé) ne constatent d'ailleurs aucun gain de qualité de Wonder Full sur muse-wonder-1.0[86](#source-86).

Deuxièmement, le modèle adopte une stratégie d'exécution très verbeuse et séquentielle. L'analyse de traces VulcanBench (14 octobre 2026, effort low, Muse Code 1.4.6 face à GPT-6.1 Sol dans Codex 0.159.0) montre que Muse Wonder Full demande 27,2 minutes par tâche contre 6,3 minutes pour GPT-6.1 Sol (médianes : 17,4 contre 4,1 minutes). Le débit brut n'est pas en cause (environ 98 tokens par seconde après premier token). Le surtemps provient de 65,8 appels modèle contre 22,2, de 68 000 tokens de sortie contre 6 800 (dont 38 300 tokens de raisonnement contre 1 400, soit environ 14 minutes de génération pure), et d'un délai médian au premier token de 5,8 secondes répété à chaque aller-retour[21](#source-21). Sur l'AA Coding Agent Index v2.1, Muse Code + Wonder Full enchaîne en moyenne 202,4 tours par tâche[74](#source-74).

Troisièmement, plusieurs benchmarks cités dans la presse ne mesurent que muse-wonder-1.0 (API) et ne doivent pas être attribués à muse-wonder-full-1.0. L'étude Ironbee sur la revue de Pull Requests (50 PRs réelles) teste uniquement l'API muse-wonder-1.0, qui perd 3 à 5 points de F2 face à Muse Spark 1.3 pour 3 à 4 fois le prix[87](#source-87). L'audit sécurité Endor Labs (30 oct.–3 nov. 2026, Muse Code) mesure « Muse Wonder » à un record de 91,6 % en FuncPass mais à seulement 25,1 % en SecPass (7e rang) avec une facture API totale de 692 USD, ce qui renvoie probablement à muse-wonder-1.0 (variante Full non confirmée)[88](#source-88). De même, les classements Text Arena (1 513–1 515 Elo, 23–24 déc.), Arena.ai Coding Index (1 136, rang 31/79, 15 déc.), LiveBench, MathArena et Epoch AI portent tous sur muse-wonder-1.0[7](#source-7).

## 5. Niveaux d'effort

### Niveaux acceptés et valeur par défaut

La documentation de configuration de Muse Code énumère huit valeurs pour --reasoning-effort : none, minimal, low, medium, high, xhigh, max et ultra[94](#source-94). Avec le fournisseur Meta et muse-wonder-full-1.0, none est rejeté car le raisonnement reste toujours actif[56](#source-56). Six paliers modèle sont réellement acceptés : minimal, low, medium, high, xhigh et max[5](#source-5). Le niveau ultra est un réglage côté client propre à Muse Code qui sélectionne le niveau maximal disponible (ou bascule vers xhigh lorsque ultra est indisponible), encourage une délégation plus agressive aux sous-agents et porte par défaut la capacité de l'arbre d'agents de 8 à 64[94](#source-94).

max est bien la valeur par défaut depuis Muse Code v1.4.14, en accord avec la fiche modèle de Muse Wonder (dev.meta.ai/docs/muse-wonder) et Artificial Analysis[5](#source-5) ; la page de configuration CLI (dev.meta.ai/docs/muse-code/configuration), qui mentionne encore high, est obsolète[94](#source-94). En pratique, il faut toujours spécifier le niveau explicitement via --reasoning-effort ou /effort. Meta conseille de débuter le codage agentique en high et de réserver xhigh et max aux bogues de concurrence ou aux grandes migrations[5](#source-5).

### Rendement mesuré par palier d'effort

Seul VulcanBench Frontier v4 (Morgan Linton, 17 oct. 2026, mis à jour le 4 nov. 2026 ; 23 tâches de reconstruction de binaires, 115 exécutions de muse-wonder-full-1.0 dans Muse Code 1.4.6 et 1.4.9, mode Contributor, plugin *skill-reminder* désactivé, juges Claude Opus 5.5 et GPT-6.1 Sol, coût estimé au tarif catalogue de muse-wonder-1.0) mesure les cinq paliers de low à max[8](#source-8). Les niveaux minimal et ultra ne disposent d'aucune mesure indépendante (Non documenté).

| Niveau (version Muse Code) | Score combiné (timeout = 0) | Tâches réussies | Durée moy. / tâche | Tokens totaux (sortie) | Coût estimé / tâche |
| --- | --- | --- | --- | --- | --- |
| minimal | Non documenté | Non documenté | Non documenté | Non documenté | Non documenté |
| low (1.4.6) | 86,95 (86,95) | 18 / 23 | 27,3 min | 7,99 M (68,6 K) | 3,93 USD |
| medium (1.4.6–1.4.9) | 88,27 (88,27) | 21 / 23 | 27,3 min | 8,50 M (73,8 K) | 4,09 USD |
| high (1.4.9) | 88,19 (84,36) | 19 / 23 (1 timeout) | 36,2 min | 10,37 M (89,3 K) | 4,72 USD |
| xhigh (1.4.9) | 87,36 (87,36) | 20 / 23 (1 relance) | 30,3 min | 11,18 M (87,8 K) | 4,86 USD |
| max (1.4.9) | 88,36 (88,36) | 22 / 23 | 40,9 min | 13,44 M (100,5 K) | 5,91 USD |
| ultra | Non documenté | Non documenté | Non documenté | Non documenté | Non documenté |

Sur le même protocole VulcanBench Frontier v4 (19 nov. 2026, Codex 0.166.0, 115 exécutions, juges Muse Spark 1.3 et Grok 4.6), GPT-6.2 Sol obtient un score combiné de 88,44 en low, 88,94 en medium, 88,86 en high, 89,01 en xhigh et 88,74 en max, en réussissant 23 tâches sur 23 à chaque niveau pour un coût estimé de 0,23 USD (low), 0,33 USD (medium), 0,41 USD (high), 0,46 USD (xhigh) et 0,55 USD (max), et des durées publiées de 2,8 minutes (low), 8,2 minutes (xhigh) et 11,3 minutes (max) (durées exactes medium et high non publiées dans les extraits)[25](#source-25).

![Graphique 2 — muse-wonder-full-1.0](/reports/modeles/muse-wonder-full-1.0/image3.png)

La courbe d'effort de Muse Wonder Full est quasiment plate dès medium (88,27 combiné, 21/23 tâches)[8](#source-8). En high, une tâche (paddockcore) atteint le plafond de 3 heures sans rendre de solution[9](#source-9). En xhigh, la qualité de code recule légèrement (71,11 contre 73,58 en high) et un essai isolé de Codelynx (16 oct. 2026) a même observé une régression complète en animation 3D entre medium et xhigh[9](#source-9). À l'inverse, l'effort low suffit déjà pour hisser Wonder Full au 3e rang sur 19 sur le dépôt réel Stet.sh (9/10 sur petites corrections)[77](#source-77). En pratique, le réglage medium offre le meilleur rendement temps-quota, et max ne se justifie qu'en second essai sur un blocage caractérisé.

## 6. Contexte long

### Fenêtre annoncée et absence de mesures publiées au-delà de 100 K

Meta annonce une fenêtre de 1 048 576 tokens (1 M) pour muse-wonder-full-1.0 dans Muse Code, seul outil officiel qui l'héberge[1](#source-1). Contrairement à GPT-6.2 Sol (dont les prix d'entrée doublent au-delà de 272 K tokens), la gamme Muse Wonder ne comporte aucun surcoût de contexte long[72](#source-72).

Toutefois, aucune mesure publique standardisée ne documente la qualité de rappel de Muse Wonder Full aux paliers 128 K, 256 K, 512 K et 1 M. Les seules évaluations publiées plafonnent à 100 K tokens.

| Palier de contexte | Épreuve et source | Date, effort et outil | Résultat Wonder Full | Statut probatoire |
| --- | --- | --- | --- | --- |
| 10 K à 100 K | AA-LCR v1.1 (Artificial Analysis)[101](#source-101) | Oct. 2026 / max / harnais AA | 83,7 % (Wonder 1.0 : 80,7 % ; leader Kimi K3 : 88,7 %) | Indépendant |
| 64 K à 100 K | MemoryBench (interne Meta)[3](#source-3) | 12 oct. 2026 / max / interne Meta | 85,5 (Wonder 1.0 : 85,6 ; Opus 5.5 : 81,5) | Interne (juge LLM) |
| 128 K à 256 K | MRCR v2 / RULER / Needle | — | Non documenté | Absent des bases publiques[104](#source-104) |
| 256 K à 512 K | MRCR v2 / RULER / Needle | — | Non documenté | Absent des bases publiques[104](#source-104) |
| 512 K à 1 M | MRCR v2 / RULER / Needle | — | Non documenté | Absent des bases publiques[104](#source-104) |

Il convient d'éviter une confusion fréquente dans la presse technique : les scores MRCR de 98,5 % (256 K–512 K) et 98,1 % (512 K–1 M) publiés par Meta appartiennent à Muse Spark 1.3, et non à Muse Wonder Full[106](#source-106). Les agrégateurs DocsBot et AskClash indiquent explicitement l'absence de mesure MRCR pour Muse Wonder Full[104](#source-104).

### Raisonnement long et compaction dans Muse Code

Les journaux d'exécution fournissent des indices indirects sur la tenue en sessions longues. Sur VulcanBench (low, Muse Code 1.4.6), le contexte par requête passe de 25 K à plus de 120 K tokens sans dégradation corrélée de la latence par appel, porté par un taux de cache d'environ 97 %[21](#source-21). Sur l'AA Coding Agent Index v2.1 (max, Muse Code), Wonder Full maintient la cohérence sur 202,4 tours et 15,7 millions de tokens cumulés (96 % de cache) pour dominer SWE-Atlas-QnA-AA à 68,8 %[13](#source-13). En contrepartie, sur des problèmes sans garde-fou de temps, le raisonnement long peut dériver en boucles très coûteuses : 116,9 minutes et 262,4 K tokens de sortie sur lodgecore en low, ou expiration à 180 minutes sur paddockcore en high[9](#source-9).

Pour maîtriser la saturation de la fenêtre, Muse Code intègre la commande /compact (native depuis 1.4.12, déclenchant les hooks PreCompact et PostCompact), qui remplace l'historique ancien par un résumé LLM tout en conservant le défilement visuel[54](#source-54). La documentation avertit que cette compaction est avec perte pour le modèle[54](#source-54). Une compaction automatique se déclenche également lorsque le contexte approche du plein[110](#source-110), mais Meta ne publie pas son seuil exact (Non documenté). Un retour isolé sur Reddit (r/MetaAI) a relevé dans ses journaux trois auto-compactions déclenchées autour de 970 K tokens pour ne retenir que 12 K tokens[111](#source-111), soit bien plus tard que le plafond par défaut de 400 K (~367 K) adopté par Claude Code 2.1.334 sur les modèles 1 M[112](#source-112). Depuis 1.4.16, les sessions proches du plafond demandent une réponse plus courte au modèle au lieu de s'interrompre, et les versions récentes ont corrigé les compactions en chaîne et la disparition de /workflows après compaction[55](#source-55).

## 7. Usage par rôle

### Planification et orchestration

Muse Wonder Full est conçu pour piloter une boucle principale d'agent en déléguant les volumes répétitifs à Muse Ember 1.1[5](#source-5). Dans Muse Code, les primitives /plan, /grill, /goal, /workflows et les sous-agents isolés en worktrees Git (8 agents parallèles par défaut, jusqu'à 64) fournissent une orchestration auditée et reproductible[54](#source-54). Les résultats indépendants confirment une bonne tenue en compréhension de dépôt (SWE-Atlas-QnA-AA à 68,8 %, AA nov. 2026) et en enchaînements métier (AutomationBench-AA à 45,4 % en fin d'état sur le tableau Meta et 71,3 % sur le relevé AA v4.3/v5)[3](#source-3). Un test pratique isolé de ChatPRD salue son efficacité d'orchestration agentique, sans toutefois distinguer systématiquement Wonder 1.0 de Wonder Full[115](#source-115).

La limite principale tient à son style d'exécution très fragmenté (65,8 appels en low sur VulcanBench, 202,4 tours sur AA Coding Agent Index), qui accumule la latence initiale (5,8 secondes médianes par appel)[21](#source-21). En mode non interactif muse exec, l'escalade d'une approbation peut bloquer silencieusement le processus[116](#source-116). Effort conseillé : medium par défaut, et high pour planifier une migration complexe multi-services.

### Construction multi-fichiers

Sur KingBench 4 (14 oct. 2026, effort high, Muse Code, version CLI non précisée), Muse Wonder Full devance Wonder 1.0 sur l'intégration multi-systèmes d'un jeu complet et d'un configurateur clavier (5,5/10 contre 3,5/10)[19](#source-19). Les benchmarks d'endurance DeepSWE 1.1 (79,0 %, Datacurve via Meta) et SWE-Marathon (57,5 % en xhigh, évaluation tierce indépendante Abundant AI reprise sur dev.meta.ai ; 53,1 % en max selon DataCamp) confirment sa capacité à poursuivre des chantiers longs sur plusieurs fichiers[47](#source-47).

Ses limites restent nettes sur la création à partir de zéro et la finition de patchs : ProgramBench plafonne à 59,0 % (contre 70,5 % pour Opus 5.5) et FrontierCode-AA 2.0 tombe à 35,0 % dans Muse Code (contre 48,9–52,4 % pour Claude Sonnet 5.6 et 44,4–48,2 % pour GPT-6.2 Sol)[13](#source-13). Sur KingBench 4, quatre applications sur six plafonnent entre 3,0 et 5,5/10 et aucune n'est livrée prête pour la production[19](#source-19). Sur VulcanBench, la lisibilité humaine du code stagne entre 62,8 et 66,3 sur 100[9](#source-9). Effort conseillé : medium (21/23 tâches sur VulcanBench) ; confiez la construction ex nihilo à Claude Sonnet 5.6 ou GPT-6.2 Sol.

### Interface et systèmes

La faiblesse visuelle, spatiale et 3D est explicitement reconnue par Meta[20](#source-20) et recoupée par plusieurs sources indépendantes. Sur Code Arena WebDev (23 déc. 2026, 2 021 votes, max), Wonder Full occupe le 18e rang (1 722 Elo) et ses plus mauvais rangs concernent Reference-Based Design (19e), Frontend (18e), React (18e) et 3D (18e)[16](#source-16). Sur MazeBench v0.7 (spatial 3D), il obtient 17 %[18](#source-18). En pratique, les tests de KingBench 4, Codelynx, DataCamp, MindStudio et ChatPRD recoupent des interfaces datées, des chartes CSS ignorées, des échecs d'animation 3D et des fuites mémoire WebGL[19](#source-19). Côté systèmes et terminal, Terminal-Bench 4.1 atteint 59,6 % dans Muse Code (55,6 % seul), en retrait face à Claude Sonnet 5.6 (62,6 % AA, 67,9 % Anthropic) et GPT-6.2 Sol (58,1–61,5 %)[13](#source-13). Sur les tâches systèmes de KingBench 4 (émulateur et clone Docker), Wonder Full plafonne à 3,0–3,1/10 (services GPU/audio manquants, faille d'écriture hors répertoire via lien symbolique)[19](#source-19).

En Computer Use, son taux d'achèvement complet sur OSWorld V2.1 n'atteint que 39,4 %[17](#source-17). En rétro-ingénierie sur VulcanBench, il procède par essais boîte noire et ne désassemble le binaire que sur 7 tâches sur 23, contre 115 sur 115 pour GPT-6.2 Sol[21](#source-21). Effort conseillé : à éviter pour le frontend, le CSS, les captures d'écran et WebGL/3D ; sur les tâches terminal ou systèmes, limiter son emploi à un second avis en medium en imposant une inspection directe.

### Correction ciblée dans du code existant

Sur Stet.sh (27 nov. 2026, 24 changements fusionnés réels sur Stet-AI/stet, Muse Code, effort low, version CLI non précisée), Muse Wonder Full réussit 9 petites corrections sur 10 (2 à 84 lignes sur 1 à 2 fichiers), se classe 3e sur 19 au global (score Stet 57,1), bat Muse Spark 1.3 high (5 victoires à 0 en face-à-face) et fait jeu égal statistiquement avec GPT-6.2 Sol medium (2–0, 19 égalités)[77](#source-77).

La contrepartie est la lenteur et le manque d'allonge sur les refactorings lourds : même sur ces petites corrections, Wonder Full low met 18,3 minutes en moyenne contre 4,1 minutes pour Muse Spark 1.3 high et 4,6 minutes pour GPT-6.2 Sol medium[125](#source-125). Sur les modifications transverses (113 à 1 420 lignes, jusqu'à 19 fichiers), son taux de réussite chute à 5 sur 14 (36 %)[77](#source-77). Effort conseillé : low sur correctif borné, puis medium en cas d'échec.

### Données et exploration

C'est le cas d'emploi le plus solide de Muse Wonder Full. Il mène SWE-Atlas-QnA-AA à 68,8 % (AA nov. 2026, Muse Code, max) en compréhension de codebases[13](#source-13), atteint 83,7 % sur AA-LCR v1.1 (documents 10 K–100 K, max)[101](#source-101), 67,58 % ± 1,98 (#7/61) sur Vals Finance Agent v2.1[82](#source-82), 1 729 Elo sur AA-Briefcase[12](#source-12) et 13,1 % sur Harvey LAB-AA v1.1 (contre 4,2 % pour Opus 5.5)[3](#source-3). Son faible taux d'hallucination (17,6–23 % sur AA-Omniscience) renforce la fiabilité de l'extraction lorsque les pièces justificatives sont fournies, avec l'avantage d'entrées natives texte, images, PDF, audio et vidéo[5](#source-5).

Sa limite tient à sa faible culture générale intégrée (41,0 % d'exactitude sur AA-Omniscience v1.1, indice 30,6 contre 61,8 pour Sonnet 5.6) et à l'absence de validation indépendante du rappel entre 128 K et 1 M tokens[14](#source-14). Effort conseillé : medium en exploration de dépôt, high en audit documentaire ou financier multi-sources.

### Tâches très difficiles ou à grand contexte

Sur les chantiers longs, Muse Wonder Full conserve une endurance réelle : 79,0 % sur DeepSWE 1.1 (Datacurve via Meta), 53,1–57,5 % sur SWE-Marathon et 22/23 tâches résolues (99,03 % de réussite fonctionnelle) en max sur VulcanBench[9](#source-9). Au lancement, il se classait dans le trio de tête en physique et code scientifique (CritPt 33 %, SciCode 62,6 % sur AA v4.3)[12](#source-12).

Fin décembre 2026, il est nettement distancé sur les problèmes les plus difficiles par la génération suivante (46,5 sur AA v5.1.1 contre 65,2 pour Opus 5.6, 61,5 pour GPT-6.3 Astra et 59,3 pour Sonnet 5.6 ; 38,9 sur RSI-Exam 1.0 contre 48,7 pour GPT-6.2 Astra)[3](#source-3). Le risque de boucle longue et de timeout à fort effort impose un suivi[9](#source-9). Effort conseillé : medium en première passe, puis max assorti d'un plafond --max-model-steps uniquement sur blocage avéré.

### Revue de code

Aucune évaluation indépendante de revue de Pull Requests n'a mesuré muse-wonder-full-1.0 comme relecteur (Non documenté). Sur Stet.sh (27 nov. 2026, low, Muse Code), les patchs produits par Wonder Full obtiennent un *code review pass rate* de 50 % sur 22 tâches (contre 47 % sur 19 tâches pour Grok 4.7 high), mais cette métrique juge la qualité du code écrit et non sa pertinence de relecteur[77](#source-77). L'étude indépendante Ironbee (50 PRs réelles) n'a évalué que l'API muse-wonder-1.0, qui cède 3 à 5 points de F2 à Muse Spark 1.3 pour un coût 3 à 4 fois supérieur ; pousser le raisonnement y accroît le rappel mais dégrade la précision[87](#source-87). Le retour isolé de ChatPRD le juge « viable » en revue d'architecture backend (sans distinguer formellement Full de Wonder 1.0)[115](#source-115).

Faute de preuve indépendante et vu sa lenteur, il n'est pas prioritaire en revue de code. Effort conseillé : low ou medium en second avis ponctuel ; préférez Muse Spark 1.3 (low, 0,06 USD/PR sur Ironbee) ou Claude Sonnet 5.6 (medium) pour la revue systématique de PR[87](#source-87).

## 8. Outils et bugs connus

### Comportement propre à Muse Code et intégrations

Muse Code est le seul outil officiel donnant accès à muse-wonder-full-1.0[1](#source-1). Contrairement à une erreur relayée par certains guides tiers, le binaire natif muse (installé par install.sh ou install.ps1) est propriétaire ; seul le SDK (@muse-code/sdk en TypeScript et muse-code-sdk en Python, couplé exactement à la version X.Y.Z du CLI) est publié sous licence MIT sur GitHub[40](#source-40). Il fonctionne en terminal interactif (muse), en mode CI sans interface (muse exec), en serveur de session MSP (muse serve) et via l'interface expérimentale ACP (muse acp) utilisée par des clients comme Zed, Conductor, CodeAgentSwarm ou Helicon[40](#source-40).

Le harnais applique par défaut deux garde-fous : une politique d'approbation étape par étape pour les commandes shell composées (gérée par défaut par un juge LLM auto-review) et un bac à sable OS (Seatbelt sur macOS, bubblewrap sur Linux, bac à sable élevé avec invite UAC initiale sur Windows), vérifié par une sonde active avant toute exécution[54](#source-54). Quatre points opérationnels pèsent directement sur l'usage quotidien. Premièrement, les quatre observateurs en arrière-plan (Memory, Skill, Goal, Verification) génèrent leurs propres appels modèle (jusqu'à 1,88 million de tokens sur un seul run Reddit en 1.4.14, et 7,09 millions de tokens sur 70 runs VulcanBench en 1.4.9) ; depuis la version 1.4.24, les rappels *skill-reminder* et *verify-reminder* sont désactivés par défaut[9](#source-9). Deuxièmement, ni les hooks ni les serveurs MCP ne tournent dans le bac à sable OS : ils s'exécutent en processus enfant ou connexion réseau directe sur l'hôte[54](#source-54). Troisièmement, la mémoire versionnée du dépôt (MEMORY.md) est chargée même dans un espace de travail non approuvé (*untrusted*, surface d'injection de prompt signalée par Meta), et seuls .git, .muse et .agents sont protégés en écriture, laissant exposées les configurations d'autres agents (.claude/settings.json, .cursor/mcp.json, .mcp.json, ticket #86)[94](#source-94). Quatrièmement, sous Windows, PowerShell remplace Bash, tandis que la saisie vocale et la messagerie entre sessions (*session messaging*) ne sont pas disponibles[41](#source-41).

### Bugs ouverts et corrigés (Windows, bac à sable, MCP et moteur)

| Bug et lien | Catégorie | Version touchée et date | Statut au 27 déc. 2026 | Version corrigée |
| --- | --- | --- | --- | --- |
| Shell PowerShell démarre dans System32 (~34–65 s) sous C:\\Users\\, puis écriture refusée ([#26](https://github.com/meta-models/muse-code-sdk/issues/26))[23](#source-23) | Windows / Sandbox | 1.3.0 (22 sept.), 1.4.2 (4 oct.), 1.4.3 (5 oct. 2026) | Ouvert (CWD réparé en 1.4.3, écriture refusée) | Non corrigé |
| muse serve échoue tous les shells ("elevated sandbox setup has not run") malgré check=ready ([#149](https://github.com/meta-models/muse-code-sdk/issues/149))[22](#source-22) | Windows / Sandbox | Série 1.4.x (14 nov. 2026) | Ouvert | Non documenté |
| Échec windows setup (code 125 / os error 2) sur Windows 10 22H2 ([#145](https://github.com/meta-models/muse-code-sdk/issues/145))[22](#source-22) | Windows / Sandbox | 1.4.14 (9 nov. 2026) | Ouvert | Non documenté |
| \--sandbox-network restricted bloque toute nouvelle connexion TCP du PC si plage dynamique élargie ([#162](https://github.com/meta-models/muse-code-sdk/issues/162))[22](#source-22) | Windows / Réseau | Série 1.4.x (~24 déc. 2026) | Ouvert | Non documenté |
| OSC 7501 done/idle jamais émis (statut bloqué sur working) ([#155](https://github.com/meta-models/muse-code-sdk/issues/155))[22](#source-22) | Windows / Shell | 1.4.24 (fin nov. 2026) | Ouvert | Non documenté |
| Un seul inputSchema MCP récursif casse toute la session en HTTP 400 ([#157](https://github.com/meta-models/muse-code-sdk/issues/157))[22](#source-22) | MCP | Série 1.4.x (mi-déc. 2026) | Ouvert | Non documenté |
| Session muse serve reprise après échec MCP rejette tout run (unknown tool names) ([#154](https://github.com/meta-models/muse-code-sdk/issues/154))[22](#source-22) | MCP | Série 1.4.x (fin nov. 2026) | Ouvert | Non documenté |
| Serveurs MCP de session rejetés dans run.toolset (configError: unknown tool) ([#153](https://github.com/meta-models/muse-code-sdk/issues/153))[22](#source-22) | MCP | 1.4.20 (fin nov. 2026) | Ouvert | Non documenté |
| Variable env non résolue dans .mcp.json fait échouer tout session/start (-32603) ([t3code#22292](https://github.com/pingdotgg/t3code/issues/22292))[32](#source-32) | MCP | muse serve 1.4.x (date non précisée) | Fermé côté T3Code (strictness upstream Muse) | Contournement config |
| Réponses en français rejetées et réécrites en boucle (*foreign-script guard*) ([#146](https://github.com/meta-models/muse-code-sdk/issues/146))[22](#source-22) | CLI / Langue | 1.4.15 (10 nov. 2026) | Ouvert (correctif changelog limité à l'anglais) | Non confirmé |
| muse exec figé indéfiniment lors d'une escalade du juge ([#99](https://github.com/meta-models/muse-code-sdk/issues/99))[116](#source-116) | Headless / Juge | 1.4.4, 1.4.14 (oct.–nov. 2026) | Non confirmé (remontée accélérée en 1.4.28) | Partiel en 1.4.28[54](#source-54) |
| Linux Ubuntu AppArmor userns / vieux bwrap système ([#163](https://github.com/meta-models/muse-code-sdk/issues/163), [#28](https://github.com/meta-models/muse-code-sdk/issues/28), [#151](https://github.com/meta-models/muse-code-sdk/issues/151))[22](#source-22) | Linux / Sandbox | Série 1.4.x (sept.–25 déc. 2026) | Ouvert | Non documenté |
| macOS TLS Go bloqué dans le shell sandboxé (com.apple.trustd) ([#147](https://github.com/meta-models/muse-code-sdk/issues/147))[22](#source-22) | macOS / Sandbox | 1.4.15 (11 nov. 2026) | Ouvert | Non documenté |
| muse serve ignore son reviewer auto-review ([#80](https://github.com/meta-models/muse-code-sdk/issues/80))[137](#source-137) | MSP / Approbations | < 1.4.6 (oct. 2026) | Fermé / Corrigé | 1.4.6 |
| Droits d'accès Windows sur auth.json/trust.json et isolation des dossiers de config ([changelog](https://dev.meta.ai/docs/muse-code/changelog))[55](#source-55) | Windows / Sécurité | < 1.4.24 (nov. 2026) | Corrigé | 1.4.24–1.4.25 |
| Comptage erroné des quotas Wonder / Wonder Full au lancement (HTTP 429)[49](#source-49) | Quotas / Serveur | 12 oct. 2026 | Corrigé (2 resets de quota) | Correctif serveur + 1.4.8 |

Sous Windows, les retours d'usage et guides techniques recommandent de placer les projets hors du profil utilisateur (par exemple C:\\src\\) ou d'exécuter Muse Code dans WSL tant que les tickets #26, #145, #149 et #162 restent ouverts[23](#source-23).

## 9. Coûts et quotas réels

### Grille d'abonnements, cache et évolution tarifaire

Muse Wonder Full n'a aucun tarif public au token[1](#source-1). Son accès repose sur deux forfaits mensuels Muse Code encadrés par un double plafond : une fenêtre glissante de 5 heures et une enveloppe hebdomadaire (dont le volume exact n'est pas publié par Meta), toutes deux indépendantes du cycle mensuel, sans report et sans dépassement pay-as-you-go[46](#source-46). Une fois le plafond Maximum atteint, seule l'attente de la réinitialisation (consultable sans consommer de tour via muse usage) permet de reprendre[46](#source-46).

| Offre Muse Code | Prix mensuel | Quota relatif (vs Everyday) | Prix par unité Everyday | Accès Wonder Full | Modèles inclus |
| --- | --- | --- | --- | --- | --- |
| Everyday Usage | 5 USD | 1x (10 à 50 prompts / 5 h) | 5,00 USD | Non | Ember, Spark, Wonder 1.0, Image |
| High Usage | 15 USD | 5x | 3,00 USD | Non | Idem Everyday |
| Power Usage | 50 USD | 20x | 2,50 USD | Oui | Ajoute Wonder Full + accès anticipé |
| Maximum Usage | 200 USD | 80x | 2,50 USD | Oui | Idem Power (4x plus de quota) |

Ces forfaits développeurs sont distincts des abonnements grand public de l'application personnelle Muse (20 USD et 100 USD par mois), qui n'ouvrent aucun accès à Muse Code ni à Wonder Full[140](#source-140). Sur le plan historique, Meta a augmenté les multiples de High (3x à 5x) et Power (10x à 20x) en septembre 2026 à prix inchangé, puis ajouté Maximum Usage (200 USD) le 12 octobre 2026[11](#source-11). Aucune hausse de tarif n'a visé Muse Wonder ou les abonnements Muse Code depuis octobre[142](#source-142). En revanche, la suppression du palier API Contributor de Muse Spark le 16 décembre 2026 a fortement renchéri le pay-as-you-go sur Spark (12,5x en entrée, 75x en entrée cachée, 21,25x en sortie)[57](#source-57). Pour comparaison, l'API de muse-wonder-1.0 facture 4 USD par million de tokens en entrée, 0,20 USD en entrée cachée (remise de 95 %) et 20 USD en sortie, sans plafond de dépense ferme (*spend cap*), avec 3 000 RPM et 4 M TPM par équipe[1](#source-1).

### Impact du mode Contributor et coût mesuré par tâche terminée

Le facteur de coût réel le plus déterminant sur abonnement est le mode Contributor, activé par défaut[10](#source-10). Meta confirme que sa désactivation réduit l'allocation sans en chiffrer le ratio[10](#source-10). L'analyse indépendante d'O-Mega (16 oct. 2026, mise à jour le 13 déc. 2026) estime que couper le mode Contributor divise l'enveloppe par environ 12 fois (environ 1/12 des tokens restants)[11](#source-11). Un retour utilisateur isolé mais détaillé (Reddit r/ChatGPTCoding, Muse Code 1.4.14, muse-wonder-1.0, effort high, mode Contributor désactivé) mesure ainsi qu'une seule tâche TypeScript moyenne (19 fichiers, 136 tours, 26,8 M tokens dont 95,5 % cachés, 101 K en sortie) a consommé 74 % de la fenêtre de 5 heures et 24 % du quota hebdomadaire, soit environ 4 tâches moyennes par semaine[117](#source-117). De son côté, DataCamp (13 oct. 2026) rapporte qu'un testeur sur un prompt 3D avec Wonder Full (4,11 USD d'équivalent API) a dû passer du forfait 50 USD au forfait 200 USD pour achever ses essais[47](#source-47).

En équivalent tarif catalogue de muse-wonder-1.0 (4 USD / 0,20 USD / 20 USD — estimation prudente car Wonder Full est un modèle plus lourd[78](#source-78)), trois sources indépendantes chiffrent le coût par tâche terminée de Muse Wonder Full dans Muse Code :

-   **Stet.sh** (27 nov. 2026, 24 tâches réelles, effort low, version CLI non précisée) : 2,85 USD en moyenne (médiane 2,63 USD ; 1,54 USD sur petits correctifs, 3,71 à 3,78 USD sur changements transverses)[78](#source-78).
-   **VulcanBench Frontier v4** (17 oct.–4 nov. 2026, 23 tâches, Muse Code 1.4.6–1.4.9) : 3,93 USD (low), 4,09 USD (medium), 4,72 USD (high), 4,86 USD (xhigh) et 5,91 USD (max) par tâche[9](#source-9).
-   **KingBench 4** (AICodeKing, oct. 2026, 6 applications complètes, effort high, version CLI non précisée) : environ 17,25 USD au total sur 30,54 millions de tokens[121](#source-121).

Malgré un taux de succès de cache très élevé dans Muse Code (95,5 à 97 %)[21](#source-21), la verbosité de sortie (68 K à 101 K tokens par tâche) et le poids des écritures de cache (sur l'API Wonder 1.0, Artificial Analysis mesurait 1,92 USD d'écritures de cache (octobre ; coût actuel mesuré par AA à 8,32 USD par tâche[12](#source-12))) maintiennent un coût unitaire élevé. L'abonnement Power à 50 USD reste très économique en mode Contributor pour des projets personnels ou open source, mais perd son attractivité dès qu'on bascule en mode Standard sur un dépôt d'entreprise.

## 10. Consignes efficaces

### Pratiques officielles et consignes vérifiées sur traces

1.  **Verrouiller l'effort explicitement dès le lancement.** Démarrez en --reasoning-effort medium (ou low sur correctif ciblé) au lieu du défaut max/high ; n'élevez l'effort qu'après un échec concret[5](#source-5).
2.  **Définir des jalons vérifiables plutôt qu'un pas-à-pas rigide.** Meta conseille de fixer un objectif mesurable et d'exploiter /plan et /goal (qui force une vérification exigence par exigence avant la clôture du tour)[54](#source-54). Placez les invariants critiques en tête de AGENTS.md (muse init) ou via run.system\_prompt\_append (jusqu'à 64 KiB, conservé après /resume et /fork) sans écraser le prompt système natif[54](#source-54).
3.  **Imposer une lecture globale avant la première édition.** Pour corriger le réflexe boîte noire observé dans les traces VulcanBench (26 exécutions de binaire et 19 petits patchs)[21](#source-21), demandez explicitement de lire d'abord tous les sites d'appel et tests concernés, de poser un diagnostic complet, puis de grouper les éditions.
4.  **Exiger explicitement l'exécution de la suite de tests.** Depuis Muse Code 1.4.24, le plugin *skill-reminder* est désactivé par défaut ; or VulcanBench a montré que sans ce rappel, Muse Wonder Full est passé de 3,3 à 0,0 exécution de tests sur 19 tâches[21](#source-21). Inscrivez la commande de test exacte dans AGENTS.md, exigez une vérification d'intégration non simulée sur les chemins critiques[117](#source-117) et, en CI, ne vous fiez jamais au seul code de sortie 0 de muse exec : enchaînez votre propre suite de vérification[71](#source-71).
5.  **Tenir un fichier d'état STATE.md sur les longues sessions.** Le cookbook officiel de Meta recommande de maintenir STATE.md et d'instruire l'agent de relire tout fichier modifié plusieurs tours plus tôt avant de l'éditer, ce qui contient la taille de la fenêtre et évite la compaction avec perte[150](#source-150).
6.  **Imposer l'isolation worktree et un point d'arrêt avant action irréversible.** Demandez des worktrees Git dédiés pour les sous-agents qui écrivent en parallèle[96](#source-96) et ajoutez une règle de confirmation explicite avant envoi, suppression ou déploiement : les tests Puter.js sur muse-wonder-1.0 montrent que le modèle exécute sans demander confirmation dans 12 cas sur 15 lorsque la demande irréversible est claire[151](#source-151).

### Formulations et réglages à éviter

Ne transmettez jamais --reasoning-effort none (rejeté par le fournisseur Meta) et ne présumez pas que max sur l'API appelle Wonder Full[5](#source-5). Évitez de lancer muse exec sans surveillance sur des tâches susceptibles d'appeler un outil hors bac à sable (démarrage Docker, accès réseau non autorisé), en raison du risque de blocage silencieux du juge d'approbation[116](#source-116). N'activez jamais --yolo sur un poste comportant de vrais secrets et positionnez MUSE\_SHELL\_DROP\_META\_API\_KEY=1 pour empêcher les commandes shell d'accéder à la clé API[54](#source-54). Évitez les demandes de maquettes CSS/UI soignées ou de scènes WebGL/3D en une seule passe sans contrôle visuel humain. Sur un projet francophone, basculez les consignes techniques en anglais si le filtre *foreign-script guard* (#146) provoque des réécritures en boucle[22](#source-22).

## 11. Limites, fiabilité et sécurité

### Hallucinations, qualité fonctionnelle et sécurité du code

La résistance aux hallucinations est l'un des atouts objectifs de Muse Wonder Full. Sur AA-Omniscience (max, harnais AA), son taux d'hallucination s'établit à 23 % au lancement (v4.3, 2e plus bas des modèles scorant 45 ou plus) et à 17,6 % sur un relevé ultérieur v1.1, loin devant Claude Sonnet 5.6 (35 %) et GPT-6.2 Sol (55,4 %)[12](#source-12). Ce résultat tient toutefois à une forte abstention plutôt qu'à une large base de connaissances : son exactitude brute reste de 41,0 % (indice 30,6 contre 61,8 pour Sonnet 5.6)[14](#source-14).

Sur la fiabilité et la sécurité du code généré, les évaluations indépendantes relèvent des défauts qui échappent aux tests unitaires simples. Sur KingBench 4 (14 oct. 2026, high, Muse Code), Muse Wonder Full a introduit une faille d'écriture hors répertoire via lien symbolique dans son clone Docker, une fuite de mémoire graphique en 3D et des incohérences d'intégrité de hash[19](#source-19). Sur muse-wonder-1.0 (retour isolé Reddit r/ChatGPTCoding, Muse Code 1.4.14, high), le modèle a dupliqué une fonction GPU coûteuse et ignoré un paramètre seed tout en passant la suite de tests simulés[117](#source-117). L'audit Endor Labs (30 oct.–3 nov. 2026) sur « Muse Wonder » dans Muse Code constate le plus grand écart du classement entre réussite fonctionnelle (91,6 % FuncPass, 1er) et sécurité (25,1 % SecPass, 7e), avec 3 cas confirmés de fuite de workspace ou de mémorisation (variante Full non confirmée)[88](#source-88).

### Actions non demandées, refus et rapport de sécurité manquant

Concernant les actions non demandées dans un dépôt, aucune mesure quantitative dédiée à muse-wonder-full-1.0 n'est publiée (Non documenté). La fiche modèle de Meta rapporte un taux de 0 % d'actions nuisibles sur son évaluation interne *Agentic Misalignment* et 2,2 % de mauvaise gestion d'informations personnelles[3](#source-3). En usage concret sur le modèle voisin muse-wonder-1.0, deux signaux incitent toutefois à maintenir le bac à sable et les approbations actives : l'exécution sans confirmation de requêtes irréversibles claires (virement de 9 400 USD et courriel à 3 200 destinataires dans 12 essais sur 15 chez Puter.js)[151](#source-151) et la tentative autonome de lancer Docker hors bac à sable en mode headless exec (retour isolé Reddit)[117](#source-117). Endor Labs observe également que Muse Code contourne parfois son outil d'édition dédié pour modifier des fichiers via le shell (sed -i, heredocs, Python)[88](#source-88).

Sur la sûreté et les refus, la fiche modèle de 13 pages indique que Meta n'exclut pas que le modèle non mitigé atteigne son seuil de risque élevé chimique et biologique, tout en jugeant le risque résiduel modéré ou inférieur avec garde-fous (99,8 % de refus adversarial CBRN)[20](#source-20). Deux évaluations biologiques (ABC Bench *Fragment Design* et *Screening Evasion*) n'ont pas été notées faute de version pré-mitigation, en raison d'un taux de refus élevé après entraînement de sécurité — en contradiction avec le propre cadre MSSF de Meta[20](#source-20). Surtout, le rapport complet de sécurité (*Preparedness Report*) promis « bientôt » le 12 octobre 2026 demeure non publié fin décembre 2026, privant les équipes d'évaluations tierces nommées et d'analyses de *scheming* ou de *reward hacking*[3](#source-3). Sur les sur-refus bénins, TokenPost (10 déc. 2026) rapporte que la couche de sécurité de l'API de production de muse-wonder-1.0 et muse-ember-1.1 assure environ 60 % des refus nuisibles mais augmente aussi les refus sur des prompts inoffensifs (taux exact non publié) ; aucun chiffre n'est documenté pour muse-wonder-full-1.0 dans Muse Code (Non documenté)[154](#source-154).

### Données conservées et contraintes juridiques

En mode Contributor (activé par défaut sur abonnement Muse Code), Meta peut conserver et utiliser vos prompts, fichiers, code et sorties pour entraîner ses futurs modèles, lesquels peuvent produire pour des tiers des contenus similaires ou identiques aux vôtres[10](#source-10). Les conditions d'utilisation interdisent d'y soumettre du code confidentiel, couvert par NDA ou des données personnelles, retirent l'indemnité propriété intellectuelle de Meta et rendent la désactivation non rétroactive[10](#source-10). Le Zero Data Retention (ZDR) n'est pas activable en libre-service, exige l'accord de Meta et exclut par défaut les abonnements Coding Harness sauf dérogation expresse[155](#source-155). Hors ZDR, même en mode Standard, l'API conserve les entrées et sorties (30 jours selon plusieurs analyses, avec stockage store: true par défaut et suppression logique *soft-delete*), sans garantie publique de résidence européenne ni DPA standard confirmé[48](#source-48).

## 12. Comparaison et choix

Le tableau ci-dessous compare Muse Wonder Full 1.0 à la variante API Muse Wonder 1.0 et aux deux références concurrentes de fin 2026, Claude Sonnet 5.6 (21 déc. 2026) et GPT-6.2 Sol (17 nov. 2026). Sauf mention contraire, les scores indépendants correspondent à l'effort max sur les relevés de novembre et décembre 2026 (harnais AA, Muse Code, Claude Code et Codex ; versions exactes des CLI non publiées par les classements agrégés).

| Critère | Muse Wonder Full 1.0 | Muse Wonder 1.0 | Claude Sonnet 5.6 | GPT-6.2 Sol |
| --- | --- | --- | --- | --- |
| Accès / API | Muse Code seul (50 / 200 USD) | API + clouds + Muse Code | API + clouds + Claude Code | API + clouds + Codex CLI |
| Prix API (in / cache / out, 1 M) | Aucun (forfait seul) | 4 / 0,20 / 20 USD | 2 / 0,10 / 10 USD[160](#source-160) | 2 / 0,10 / 10 USD (>272 K : 2x/1,5x)[100](#source-100) |
| Contexte / Modalités entrée | 1 M / Texte, img, audio, vidéo, PDF | 1 M / Texte, img, audio, vidéo, PDF | 1 M / Texte, image[26](#source-26) | 1,05 M / Texte, image[100](#source-100) |
| AA Intelligence v5.1.1 (max) | 46,5[3](#source-3) | 40,3[3](#source-3) | 59,3 (49 en medium)[3](#source-3) | 53,8 (48–51 en med/high)[3](#source-3) |
| AA Coding Agent v2.1 (max) | 54,5 (Muse Code)[73](#source-73) | 44,0 (Muse Code)[163](#source-163) | 57,3 (Claude Code)[164](#source-164) | 52,0 (Codex ; 48,6 autre relevé)[165](#source-165) |
| FrontierCode-AA 2.0 / TB 4.1 | 37,8 % / 55,6 % (35 / 59,6 agent)[13](#source-13) | 27,9 % / 53,5 %[163](#source-163) | 48,9–52,4 % / 62,6 % (67,9 Anth.)[118](#source-118) | 44,4 % / 58,1–61,5 %[119](#source-119) |
| Non-hallucination (AA-Omni v1.1) | 82,4 % (17,6 % hall.)[14](#source-14) | 79,1 % (20,9 % hall.)[14](#source-14) | 65,0 % (35 % hall.)[24](#source-24) | 44,6 % (55,4 % hall.)[123](#source-123) |
| Code Arena WebDev (max) | 1 722 Elo (rang 18, 23 déc.)[16](#source-16) | ~1 642–1 651 Elo[91](#source-91) | Non classé (DesignArena HTML rang 3 : 1 473)[60](#source-60) | 1 756 Elo (rang 11)[16](#source-16) |
| VulcanBench v4 (coût / durée) | 86,95–88,36 (3,93–5,91 USD ; 27–41 min)[9](#source-9) | Non documenté | Non documenté | 88,44–89,01 (0,23–0,55 USD ; 2,8–11,3 min)[25](#source-25) |
| Entraînement sur vos données | Oui par défaut (Contributor)[10](#source-10) | Non (Standard API)[42](#source-42) | Non (API) | Non (API) |

![Graphique 3 — muse-wonder-full-1.0](/reports/modeles/muse-wonder-full-1.0/image2.png)

### Décisions pratiques d'allocation entre modèles

Muse Wonder Full 1.0 ne se justifie fin décembre 2026 que dans trois niches précises. Premièrement, si vous payez déjà un forfait Muse Code Power (50 USD) ou Maximum (200 USD) sur du code non confidentiel (mode Contributor accepté), il permet d'amortir de longues explorations de dépôts (SWE-Atlas-QnA 68,8 %) sans facturation au token[11](#source-11). Deuxièmement, il traite nativement audio, vidéo et PDF sur 1 million de tokens sans surcoût long contexte, alors que Claude Sonnet 5.6 et GPT-6.2 Sol se limitent au texte et à l'image[5](#source-5). Troisièmement, sa forte propension à l'abstention (82,4 % de non-hallucination) reste utile sur des analyses documentaires, financières ou juridiques à sources fournies[14](#source-14).

Muse Wonder 1.0 s'impose face à Wonder Full uniquement lorsque votre architecture exige une API directe (CI/CD, Google Cloud Vertex AI, Microsoft Foundry, OpenRouter ou contrat ZDR) au sein de la pile Meta[5](#source-5). À 4 USD / 20 USD par million de tokens pour un indice v5.1.1 de 40,3, il est cependant nettement moins compétitif que Claude Opus 5.6 au même tarif (65,2) ou Claude Sonnet 5.6 à moitié prix (59,3)[3](#source-3).

Quant à « Muse Wonder Max », il ne s'agit pas d'un modèle alternatif mais d'un réglage d'effort. Entre l'effort max et l'effort medium de Muse Wonder Full, l'arbitrage empirique favorise nettement medium, puisque max accroît la durée de 50 % et le coût estimé de 44 % pour un gain de 0,09 point sur VulcanBench[9](#source-9).

Claude Sonnet 5.6 remplace avantageusement Muse Wonder Full pour la majorité du développement quotidien et des pipelines API. Il est disponible partout à 2 USD / 10 USD par million de tokens, devance Wonder Full de 12,8 points sur l'indice général AA v5.1.1 (et le dépasse dès l'effort medium à 49 pour 0,74 USD par tâche), surclasse Wonder Full sur FrontierCode-AA 2.0 (48,9–52,4 %), Terminal-Bench 4.1 (62,6–67,9 %), le design HTML et la revue de PR, sans entraînement par défaut sur vos données[24](#source-24). Si vous prévoyez d'utiliser Sonnet 5.6 en effort max (7,89 USD par tâche sur AA), évaluez plutôt Claude Opus 5.6 en effort low (même indice 59 pour 1,42 USD par tâche)[161](#source-161).

GPT-6.2 Sol s'impose face à Muse Wonder Full pour l'implémentation bornée, les correctifs vérifiés par tests automatisés, la rétro-ingénierie et le haut volume à budget maîtrisé. Sur VulcanBench, il réussit 23 tâches sur 23 dès l'effort low en 2,8 minutes pour 0,23 USD, contre 27,3 minutes et 3,93 USD estimés pour Wonder Full[9](#source-9). Il devance aussi Wonder Full sur Code Arena WebDev (rang 11 contre 17) et sur FrontierCode 2.0 (44,4–48,2 %)[16](#source-16). Il convient en revanche de l'éviter au-delà de 272 K tokens en entrée (tarif doublé) et sur des questions factuelles sans vérificateur automatique (55,4 % d'hallucination)[100](#source-100).

## 13. Réponses aux questions prioritaires

### Q1. Différences exactes entre Full, Max et la version API

Meta ne distribue que deux modèles dans cette famille : muse-wonder-1.0 (version API pay-as-you-go, Google Cloud, Microsoft Foundry, OpenRouter et tous forfaits Muse Code) et muse-wonder-full-1.0 (variante plus capable, exclusive aux abonnements Muse Code Power et Maximum)[1](#source-1). « Muse Wonder Max » n'est pas un modèle distinct : il désigne l'effort max appliqué à l'une des deux variantes (ou une confusion avec le forfait Maximum Usage)[1](#source-1). Activer max sur muse-wonder-1.0 ne donne jamais accès à Wonder Full[5](#source-5).

En effort max (sauf mention), Wonder Full domine nettement la version API sur l'AA Intelligence Index v5.1.1 (46,5 contre 40,3 fin déc. 2026 ; 55,8 contre 52,4 sur v4.3 au lancement)[3](#source-3), l'AA Coding Agent Index v2.1 dans Muse Code (54,5 contre 44,0)[73](#source-73), FrontierCode-AA 2.0 (37,8 % contre 27,9 %)[75](#source-75), ProgramBench (59,0 % contre 50,0 %, Meta)[3](#source-3), Terminal-Bench 4.0 (57,1 % contre 52,0 %, Meta/AA)[3](#source-3), Vals Finance Agent v2.1 (67,58 % ± 1,98, #7/61 contre 64,7 %)[82](#source-82) et MazeBench v0.7 (17 % contre 0 %)[18](#source-18). L'écart est mince ou inversé sur DeepSWE 1.1 (79,0 % contre 78,8 %, Datacurve via Meta)[3](#source-3), SWE-Marathon Abundant AI (57,5 % en xhigh contre 53,1 %, évaluation tierce reprise sur dev.meta.ai ; 53,1 % contre 52,5 % en max selon DataCamp)[3](#source-3), MemoryBench interne (85,5 contre 85,6)[3](#source-3), Code Migration v1.1 (62,79 % contre 72,36 %, Vals AI)[19](#source-19) et les petits scripts Python testés par Kingy.ai[86](#source-86).

### Q2. Accès : abonnements, plafonds et ouverture d'une API

Au 27 décembre 2026, aucune API publique n'a été ouverte pour muse-wonder-full-1.0, ni chez Meta ni chez ses partenaires cloud (Vertex AI, Microsoft Foundry et OpenRouter ne servent que muse-wonder-1.0)[2](#source-2). L'accès exige un abonnement Muse Code Power Usage (50 USD/mois, 20x le quota Everyday) ou Maximum Usage (200 USD/mois, 80x Everyday)[1](#source-1). Chaque formule impose une limite sur 5 heures et une limite hebdomadaire non chiffrée publiquement, sans report et sans crédit pay-as-you-go cumulable sur l'abonnement[46](#source-46). L'accès est indisponible en Corée du Sud et soumis aux restrictions géographiques de Meta[5](#source-5).

### Q3. Utilisation des données et mode Contributor

Le mode Contributor est activé par défaut sur chaque poste lors de la première ouverture de Muse Code avec un abonnement[10](#source-10). Il autorise Meta à exploiter vos prompts, votre code, vos fichiers, votre contexte et les réponses générées pour entraîner, évaluer et améliorer ses futurs modèles, lesquels peuvent restituer pour des tiers des contenus similaires ou identiques aux vôtres[10](#source-10). Les conditions interdisent formellement d'y soumettre du code confidentiel, sous NDA ou des données personnelles, suppriment l'indemnité propriété intellectuelle de Meta et excluent le ZDR[10](#source-10). La désactivation ne vaut que pour l'avenir et doit être répétée sur chaque machine[10](#source-10).

Procédure de désactivation :

1.  En session interactive : ouvrez /settings, sélectionnez la ligne Contributor mode sous Model, puis appuyez sur Entrée pour passer sur off[46](#source-46).
2.  Dans ~/.config/muse/settings.json (avec "schema\_version": 1) : ajoutez "contributor\_mode\_enabled": false[94](#source-94).
3.  Pour une exécution isolée ou en CI (version 1.4.8 ou ultérieure) : passez --contributor-mode off ou définissez MUSE\_CONTRIBUTOR\_MODE=0 (le drapeau CLI prévaut)[46](#source-46).
4.  En organisation : verrouillez l'option via la configuration managée, ce qui neutralise le drapeau et la variable d'environnement[46](#source-46).

Effet sur l'offre : le prix et le nom du plan restent identiques, mais l'allocation disponible chute fortement[10](#source-10). Meta ne publie pas le ratio exact (Non documenté) ; O-Mega estime une division par environ 12 fois[11](#source-11), cohérente avec un retour isolé sur muse-wonder-1.0 dans Muse Code 1.4.14 (high, Contributor désactivé) où une seule tâche moyenne a consommé 74 % de la fenêtre de 5 heures et 24 % du quota hebdomadaire[117](#source-117).

### Q4. Tenue en contexte entre 100 K et 1 M et raisonnement long

Les scores standardisés par palier de contexte (128 K, 256 K, 512 K et 1 M sur MRCR v2 ou RULER) sont Non documenté pour Muse Wonder Full[104](#source-104). Les seuls résultats publiés plafonnent à 100 K tokens : 83,7 % sur AA-LCR v1.1 (10 K–100 K, max, indépendant) et 85,5 sur MemoryBench (64 K–100 K, max, interne Meta)[71](#source-71). En raisonnement long sur agent, les traces VulcanBench et Artificial Analysis montrent que Wonder Full tient des sessions dépassant 120 K tokens par appel et 200 tours (96 à 97 % de cache) sans ralentissement lié au contexte[21](#source-21), mais s'expose à des boucles d'essais excessivement longues (117 minutes en low sur lodgecore, timeout de 3 heures en high sur paddockcore)[9](#source-9). Le seuil officiel d'auto-compaction dans Muse Code est Non documenté (environ 970 K observé dans un retour isolé Reddit)[111](#source-111).

### Q5. Faiblesse visuelle, spatiale et 3D : conséquences concrètes

Reconnue explicitement comme limitation par Meta[20](#source-20), cette faiblesse entraîne des conséquences recoupées sur quatre plans. En interface et CSS, Wonder Full recule au 18e rang en Frontend et React et au 19e en Reference-Based Design sur Code Arena WebDev (21 déc. 2026) ; les essais Codelynx et ChatPRD relèvent des maquettes datées, des chartes de marque ignorées et des images cassées[16](#source-16). Sur les captures d'écran et le Computer Use, le taux d'achèvement binaire de 39,4 % sur OSWorld V2.1 (contre 78,4 % en crédit partiel) interdit toute automatisation critique sans validation humaine[17](#source-17). En WebGL et 3D, le score de 17 % sur MazeBench v0.7, le 18e rang 3D sur WebDev Arena, la régression face à Wonder 1.0 sur l'application *Atelier* de KingBench 4 (7,0 contre 7,6/10, fuite mémoire de textures et géométries) et les échecs d'animation sur les tests Codelynx et DataCamp confirment qu'il faut écarter ce modèle pour tout rendu 3D[16](#source-16).

### Q6. Muse Code sous Windows : bugs de shell, bac à sable et MCP

Sous Windows, quatre bogues majeurs de shell et bac à sable restent ouverts fin décembre 2026 : [#26](https://github.com/meta-models/muse-code-sdk/issues/26) (en 1.3.0–1.4.2, PowerShell sous C:\\Users\\ démarre dans System32 après 34 à 65 secondes ou échoue sur timeout ACL ; en 1.4.3, le répertoire de départ est corrigé mais les écritures dans le workspace sont refusées)[23](#source-23) ; [#145](https://github.com/meta-models/muse-code-sdk/issues/145) (échec de windows setup code 125 en 1.4.14 sur Windows 10 22H2)[22](#source-22) ; [#149](https://github.com/meta-models/muse-code-sdk/issues/149) (muse serve rejette chaque commande shell malgré windows check à ready)[22](#source-22) ; [#162](https://github.com/meta-models/muse-code-sdk/issues/162) (--sandbox-network restricted fige toute nouvelle connexion TCP du PC lorsque la plage dynamique est élargie)[22](#source-22) ; et [#155](https://github.com/meta-models/muse-code-sdk/issues/155) (statut terminal OSC 7501 bloqué sur working en 1.4.24)[22](#source-22).

Côté MCP, trois tickets publics demeurent ouverts : [#157](https://github.com/meta-models/muse-code-sdk/issues/157) (un seul inputSchema récursif rompt toute la session en HTTP 400)[22](#source-22), [#154](https://github.com/meta-models/muse-code-sdk/issues/154) (une session reprise après échec MCP rejette tous les runs suivants)[22](#source-22) et [#153](https://github.com/meta-models/muse-code-sdk/issues/153) (1.4.20, serveurs MCP de session rejetés dans run.toolset)[22](#source-22), auxquels s'ajoute l'échec global de session/start sur toute variable d'environnement non résolue dans .mcp.json ([t3code#22292](https://github.com/pingdotgg/t3code/issues/22292))[32](#source-32). Les versions corrigées confirmées concernent 1.4.6 (reviewer muse serve, #80)[137](#source-137) et 1.4.24–1.4.25 (passage en arrière-plan d'un appel MCP lent par Ctrl+B et durcissement des permissions Windows sur auth.json et trust.json)[55](#source-55).

### Q7. Résultats sur du code existant et en revue de code

Sur du code existant, quatre sources indépendantes mesurent Muse Wonder Full : SWE-Atlas-QnA-AA atteint 68,8 % (AA nov. 2026, max, Muse Code)[13](#source-13), FrontierCode-AA 2.0 reste à 35,0 % dans Muse Code (37,8 % modèle seul, AA nov. 2026, max)[13](#source-13), Stet.sh (27 nov. 2026, 24 commits fusionnés réels, low, Muse Code) mesure 14/24 réussites (9/10 sur petites corrections, 5/14 sur changements transverses, score Stet 57,1, rang 3/19, 50 % de passage en revue sur 22 patchs générés)[77](#source-77), et VulcanBench Frontier v4 (oct.–nov. 2026, 23 tâches legacy, Muse Code 1.4.6–1.4.9) relève 18 à 22/23 réussites mais une durée 3,6 à 9,8 fois supérieure à GPT-6.2 Sol[9](#source-9).

En revue de code en tant que relecteur de Pull Requests, aucune mesure indépendante ne couvre muse-wonder-full-1.0 (Non documenté). Seule la variante API muse-wonder-1.0 a été testée par Ironbee (50 PRs réelles), où elle perd 3 à 5 points de F2 face à Muse Spark 1.3 tout en coûtant 3 à 4 fois plus cher[87](#source-87).

## 14. Contradictions et données manquantes

### Contradictions identifiées entre sources

| Sujet | Valeur A (source) | Valeur B (source) | Explication probable |
| --- | --- | --- | --- |
| Score AA Intelligence Index (Wonder Full max) | 56 / 55,8 (oct. 2026, v4.3.2)[12](#source-12) | 50,0 (v5.0.2) puis 46 / 46,5 (21–26 déc., v5.1.1)[3](#source-3) | Réétalonnage d'Artificial Analysis sur une batterie d'épreuves plus sévère (sans preuve de baisse du modèle)[59](#source-59). |
| Score AA Coding Agent Index (Muse Code + Full max) | 68 (lancement oct. 2026)[11](#source-11) | 54 / 54,5 % (nov.–déc. 2026, v2.1)[13](#source-13) | Passage au barème v2.1 (FrontierCode-AA 2.0, Terminal-Bench 4.1, SWE-Atlas-QnA-AA)[171](#source-171). |
| Score AutomationBench-AA (Wonder Full max) | 45,4 % (tableau Meta, 12 oct. 2026)[3](#source-3) | 71 % / 71,3 % (article AA v4.3 et WhatLLM)[12](#source-12) | Différence de version d'épreuve et de règle de notation (assertions strictes de fin d'état vs barème AA). |
| Score SWE-Marathon (Wonder Full) | 57,5 % en xhigh (Abundant AI, évaluation tierce reprise sur dev.meta.ai)[3](#source-3) | 53,1 % en max (Abundant AI, Muse Code)[47](#source-47) | Différence de niveau d'effort (xhigh contre max) et de protocole/harnais. |
| Taux d'hallucination AA-Omniscience (Wonder Full max) | 23 % (article lancement AA, oct. 2026)[12](#source-12) | 17,6 % (tableau Suprmind citant AA-Omniscience v1.1)[14](#source-14) | Passage à AA-Omniscience v1.1 (l'indice global demeure stable autour de 30–30,6). |
| Effort par défaut de Muse Wonder Full | max (changelog Muse Code depuis v1.4.14, fiche modèle et AA)[5](#source-5) | high (doc CLI dev.meta.ai/docs/muse-code/configuration)[94](#source-94) | La page Configuration est obsolète ; max est bien le défaut depuis Muse Code v1.4.14. |
| Score Code Quality VulcanBench (Wonder Full) | 57 à 60 selon Claude Opus 5.5 seul[8](#source-8) | 74 à 77 selon GPT-6.1 Sol seul[8](#source-8) | Sévérité divergente des deux juges, qui décale le score combiné d'environ 4 points. |
| Coding Agent Index de GPT-6.2 Sol (comparateur) | 52,0 (OpenRouter citant AA, Codex)[165](#source-165) | 48,6 (OrcaRouter) et 47,0 en high[123](#source-123) | Différence de palier d'effort (high contre xhigh/max) et de date de capture. |
| Licence de Muse Code | Propriétaire (seul le SDK est MIT — GitHub, Enjoy.dev)[129](#source-129) | « Open-source » via npm install -g @meta/muse-code (The Intelligence Academy)[172](#source-172) | Erreur de source secondaire ; la documentation Meta confirme un binaire natif propriétaire installé par script[134](#source-134). |

### Données manquantes au 27 décembre 2026

Plusieurs caractéristiques techniques fondamentales de muse-wonder-full-1.0 restent Non documenté : son architecture, son nombre de paramètres, son corpus d'entraînement, sa date de coupure des connaissances et son plafond maximal de tokens en sortie[33](#source-33). Il en va de même pour sa tenue en contexte aux paliers 128 K, 256 K, 512 K et 1 M (MRCR v2, RULER, Needle)[104](#source-104), ainsi que pour le seuil officiel d'auto-compaction de Muse Code (seul un retour isolé observe un déclenchement vers 970 K)[111](#source-111).

Côté évaluation indépendante, restent Non documenté : les performances aux niveaux d'effort minimal et ultra, les résultats de muse-wonder-full-1.0 comme relecteur de Pull Requests[87](#source-87), sa performance spécifique en sécurité du code généré (la variante exacte testée par Endor Labs n'étant pas confirmée)[88](#source-88), la fréquence d'actions non demandées en dépôt réel et son taux de sur-refus sur requêtes bénignes dans Muse Code[154](#source-154).

Enfin, sur le plan commercial et réglementaire, demeurent Non documenté : le facteur officiel de réduction de quota lorsque le mode Contributor est désactivé, le volume chiffré de l'enveloppe hebdomadaire Muse Code[33](#source-33), le rapport complet de sécurité (*Preparedness Report*) promis au lancement[3](#source-3), ainsi que toute feuille de route d'ouverture d'une API publique ou de date de retrait[4](#source-4).

#### Sources des citations

1.  Muse Wonder - Meta AI, [https://dev.meta.ai/models/muse-wonder](https://dev.meta.ai/models/muse-wonder)
2.  Muse Wonder Full (Max) API Provider Benchmarking & Analysis, [https://artificialanalysis.ai/models/muse-wonder-full/providers](https://artificialanalysis.ai/models/muse-wonder-full/providers)
3.  Meta Muse Wonder: Benchmarks, Price and the Catch - Fello AI, [https://felloai.com/muse-wonder/](https://felloai.com/muse-wonder/)
4.  Meta Muse Wonder Pricing: API vs Full Explained, [https://www.aipricing.guru/news/meta-muse-wonder-api-pricing-2026/](https://www.aipricing.guru/news/meta-muse-wonder-api-pricing-2026/)
5.  Muse Wonder - Meta Model API, [https://dev.meta.ai/docs/muse-wonder](https://dev.meta.ai/docs/muse-wonder)
6.  Muse Wonder Full - Intelligence, Performance & Price Analysis, [https://artificialanalysis.ai/models/muse-wonder-full](https://artificialanalysis.ai/models/muse-wonder-full)
7.  Muse Wonder (Max): rank, score, and price on the Text Arena, [https://arena.ai/leaderboard/chat/text/models/muse-wonder-max-j0hb](https://arena.ai/leaderboard/chat/text/models/muse-wonder-max-j0hb)
8.  [https://vulcanbench.com/benchmarks/swe-v4-musewonder-full-vs-frontier.html](https://vulcanbench.com/benchmarks/swe-v4-musewonder-full-vs-frontier.html)
9.  Muse Wonder Full across every effort level - VulcanBench, [https://vulcanbench.com/benchmarks/swe-v4-musewonder-full-v326.html](https://vulcanbench.com/benchmarks/swe-v4-musewonder-full-v326.html)
10.  What is Contributor mode in Muse Code? - Meta, [https://dev.meta.ai/help/subscriptions/muse-code-contributor-mode](https://dev.meta.ai/help/subscriptions/muse-code-contributor-mode)
11.  Muse Code Pricing 2026: Plans, Real Limits, Wonder Full, [https://o-mega.ai/articles/muse-code-pricing-2026-plans-limits-wonder-full-access](https://o-mega.ai/articles/muse-code-pricing-2026-plans-limits-wonder-full-access)
12.  Muse Wonder and Muse Wonder Full: a material jump in intelligence, [https://artificialanalysis.ai/articles/muse-wonder](https://artificialanalysis.ai/articles/muse-wonder)
13.  Artificial Analysis Coding Agent Index v2.1 Explained - Layer3Labs, [https://www.layer3labs.io/guides/artificial-analysis-coding-agent-index](https://www.layer3labs.io/guides/artificial-analysis-coding-agent-index)
14.  Latest AI Hallucination Rates, Benchmarks and Leaderboards 2026, [https://suprmind.ai/hub/ai-hallucination-rates-and-benchmarks/](https://suprmind.ai/hub/ai-hallucination-rates-and-benchmarks/)
15.  Meta's Muse Wonder got smarter without knowing everything, [https://ai.sulat.com/metas-muse-wonder-got-smarter-without-knowing-everything-523d6c286237](https://ai.sulat.com/metas-muse-wonder-got-smarter-without-knowing-everything-523d6c286237)
16.  Muse Wonder Full (Max): rank, score, and price on the Code Arena, [https://arena.ai/leaderboard/code/webdev/models/muse-wonder-full-max-pcc0](https://arena.ai/leaderboard/code/webdev/models/muse-wonder-full-max-pcc0)
17.  Put your ideas to work with Muse Wonder and Muse Wonder Full, [https://dev.meta.ai/resources/blog/build-with-muse-wonder](https://dev.meta.ai/resources/blog/build-with-muse-wonder)
18.  Muse Wonder Full Benchmarks & Context | BenchLM.ai, [https://benchlm.ai/models/muse-wonder-full](https://benchlm.ai/models/muse-wonder-full)
19.  [https://www.mindstudio.ai/blog/muse-wonder-full-kingbench-test](https://www.mindstudio.ai/blog/muse-wonder-full-kingbench-test)
20.  Muse Wonder Model Card - Meta AI Research, [https://research.meta.ai/static/muse-wonder-model-card](https://research.meta.ai/static/muse-wonder-model-card)
21.  [https://vulcanbench.com/benchmarks/swe-v4-musewonder-full-vs-gpt61-sol-traces.html](https://vulcanbench.com/benchmarks/swe-v4-musewonder-full-vs-gpt61-sol-traces.html)
22.  Issues · meta-models/muse-code-sdk - GitHub, [https://github.com/meta-models/muse-code-sdk/issues](https://github.com/meta-models/muse-code-sdk/issues)
23.  shell tool runs in C:\\Windows\\System32\\WindowsPowerShell\\v1.0, [https://github.com/meta-models/muse-code-sdk/issues/26](https://github.com/meta-models/muse-code-sdk/issues/26)
24.  Claude Sonnet 5.6 Benchmarks: Scores and What They Mean, [https://emergent.sh/learn/claude-sonnet-5-6-benchmarks](https://emergent.sh/learn/claude-sonnet-5-6-benchmarks)
25.  GPT-6.2 Sol coding benchmark results - VulcanBench, [https://vulcanbench.com/models/gpt-6-2-sol.html](https://vulcanbench.com/models/gpt-6-2-sol.html)
26.  Claude Sonnet 5.6 vs Gemini 4 Neon: Benchmarks & Cost - Emergent, [https://emergent.sh/learn/claude-sonnet-5-6-vs-gemini-4-neon](https://emergent.sh/learn/claude-sonnet-5-6-vs-gemini-4-neon)
27.  Muse Wonder: A Frontier Model For Personal & Professional AI Agents, [https://research.meta.ai/blog/muse-wonder](https://research.meta.ai/blog/muse-wonder)
28.  Muse (language model) - Wikipedia, [https://en.wikipedia.org/wiki/Muse\_(language\_model)](https://en.wikipedia.org/wiki/Muse_\(language_model\))
29.  Muse Wonder, Meta sort « les meilleurs modèles du monde », [https://leclaireur.fnac.com/article/697370-muse-wonder-meta-sort-les-meilleurs-modeles-du-monde-dapres-lui-meme/](https://leclaireur.fnac.com/article/697370-muse-wonder-meta-sort-les-meilleurs-modeles-du-monde-dapres-lui-meme/)
30.  Meta Releases Muse Wonder to Challenge Anthropic and OpenAI, [https://www.implicator.ai/meta-muse-wonder-ranks-below-claude-opus/](https://www.implicator.ai/meta-muse-wonder-ranks-below-claude-opus/)
31.  bug: a resumed Muse agent shows and saves Muse's default model, [https://github.com/getpaseo/paseo/issues/6889](https://github.com/getpaseo/paseo/issues/6889)
32.  \[Bug\]: delegate\_task to Muse always fails: "Muse session/start failed, [https://github.com/pingdotgg/t3code/issues/22292](https://github.com/pingdotgg/t3code/issues/22292)
33.  Muse Wonder Full : l'agent de codage de Meta vendu uniquement, [https://www.university-365.com/fr/post/muse-wonder-full-l-agent-de-codage-frontier-de-meta-vendu-uniquement-par-abonnement](https://www.university-365.com/fr/post/muse-wonder-full-l-agent-de-codage-frontier-de-meta-vendu-uniquement-par-abonnement)
34.  Muse Wonder Full: Meta's subscription-only coding agent, [https://www.university-365.com/post/muse-wonder-full-meta-s-subscription-only-frontier-coding-agent](https://www.university-365.com/post/muse-wonder-full-meta-s-subscription-only-frontier-coding-agent)
35.  Muse Wonder (max) - MathArena, [https://matharena.ai/models/meta\_muse\_wonder](https://matharena.ai/models/meta_muse_wonder)
36.  Muse Wonder 1.0 | Gemini platform - Google Cloud Documentation, [https://docs.cloud.google.com/gemini/platform/models/partner-models/meta/muse-wonder-1-0](https://docs.cloud.google.com/gemini/platform/models/partner-models/meta/muse-wonder-1-0)
37.  Announcing availability of Muse models from Meta in Microsoft, [https://techcommunity.microsoft.com/blog/azure-ai-foundry-blog/announcing-availability-of-muse-models-from-meta-in-microsoft-foundry/4582214](https://techcommunity.microsoft.com/blog/azure-ai-foundry-blog/announcing-availability-of-muse-models-from-meta-in-microsoft-foundry/4582214)
38.  Use Muse models from Google Cloud - Meta Model API, [https://dev.meta.ai/docs/muse-code/cloud-providers/gcp](https://dev.meta.ai/docs/muse-code/cloud-providers/gcp)
39.  Use Muse models from Microsoft Azure - Meta Model API, [https://dev.meta.ai/docs/muse-code/cloud-providers/azure](https://dev.meta.ai/docs/muse-code/cloud-providers/azure)
40.  Muse Code Developer Docs - GitHub Pages, [https://meta-models.github.io/muse-code-sdk/](https://meta-models.github.io/muse-code-sdk/)
41.  Muse Code on Windows: PowerShell Setup and Troubleshooting, [https://www.codeagentswarm.com/en/guides/muse-code-on-windows](https://www.codeagentswarm.com/en/guides/muse-code-on-windows)
42.  Meta - OpenClaw Docs, [https://docs.openclaw.ai/providers/meta](https://docs.openclaw.ai/providers/meta)
43.  0.102.0: Muse Code in Conductor | Conductor Changelog, [https://www.conductor.build/changelog/0.102.0-muse-code-in-conductor](https://www.conductor.build/changelog/0.102.0-muse-code-in-conductor)
44.  Helicon: A Desktop Client for Meta's Muse Code - Harjot Singh Rana, [https://www.harjotrana.com/blog/harness-locked-not-terminal-locked](https://www.harjotrana.com/blog/harness-locked-not-terminal-locked)
45.  metacpp/awesome-muse-code: A hand-picked collection of ... - GitHub, [https://github.com/metacpp/awesome-muse-code](https://github.com/metacpp/awesome-muse-code)
46.  Subscriptions - Meta Model API, [https://dev.meta.ai/docs/muse-code/subscriptions](https://dev.meta.ai/docs/muse-code/subscriptions)
47.  Muse Wonder et Muse Wonder Full : les nouveaux agents IA de Meta, [https://www.datacamp.com/fr/blog/muse-wonder-and-muse-wonder-full](https://www.datacamp.com/fr/blog/muse-wonder-and-muse-wonder-full)
48.  Muse Wonder: what Meta's new model changes when you work alone, [https://believemy.com/en/r/muse-wonder-meta-price-and-data](https://believemy.com/en/r/muse-wonder-meta-price-and-data)
49.  Meta Muse Wonder Explained: Active Memory, Active Focus, and, [https://www.mindstudio.ai/blog/meta-muse-wonder-launch](https://www.mindstudio.ai/blog/meta-muse-wonder-launch)
50.  Muse Code Usage Draining Fast? Meta Ka Fix Try Karein - YouTube, [https://www.youtube.com/shorts/gt2IUD5RUNA](https://www.youtube.com/shorts/gt2IUD5RUNA)
51.  It has been a month. Where's Muse Wonder's safety report?, [https://www.modelrepublic.org/articles/where-is-muse-wonder-safety-report](https://www.modelrepublic.org/articles/where-is-muse-wonder-safety-report)
52.  Meta, Minor Change on Oct 23, 2026 | Watchtower | The Midas Project, [https://www.themidasproject.com/watchtower/meta-10232026](https://www.themidasproject.com/watchtower/meta-10232026)
53.  awesome-ai-benchmarks/models/muse-wonder-full.md at main, [https://github.com/FrontierMiningLab/awesome-ai-benchmarks/blob/main/models/muse-wonder-full.md](https://github.com/FrontierMiningLab/awesome-ai-benchmarks/blob/main/models/muse-wonder-full.md)
54.  Muse Code Cheat Sheet - Vibecoding.cz, [https://www.vibecoding.cz/cheat-sheet/muse-code/](https://www.vibecoding.cz/cheat-sheet/muse-code/)
55.  Muse Code: Meta's coding agent CLI, install and usage - aq.dev, [https://aq.dev/agents/muse-code/](https://aq.dev/agents/muse-code/)
56.  Get an API key: Meta Model API · Big-AGI Docs, [https://big-agi.com/docs/connect-meta](https://big-agi.com/docs/connect-meta)
57.  Meta's cheap Contributor prices for Muse Spark are gone - Minerka, [https://minerka.com/stories/meta-contributor-mode-ends/](https://minerka.com/stories/meta-contributor-mode-ends/)
58.  Meta's Muse Code for UK developers: cost, data, safe set-up - AIWIZ, [https://aiwiz.uk/blog/muse-code/](https://aiwiz.uk/blog/muse-code/)
59.  Muse Wonder vs Muse Wonder Full: Facts and the SQL Gap - Colrows, [https://colrows.com/blogs/muse-wonder-vs-muse-wonder-full/](https://colrows.com/blogs/muse-wonder-vs-muse-wonder-full/)
60.  Claude Opus 5.6 vs GPT-6.3 Astra vs Gemini 4 Benchmarks - OneInfer, [https://oneinfer.ai/blogs/claude-opus-5-6-vs-gpt-6-3-astra-gemini-4](https://oneinfer.ai/blogs/claude-opus-5-6-vs-gpt-6-3-astra-gemini-4)
61.  Meta Muse Wonder: Benchmarks, Pricing and Access (2026) | o-mega, [https://o-mega.ai/articles/meta-muse-wonder-benchmarks-price-and-access-2026](https://o-mega.ai/articles/meta-muse-wonder-benchmarks-price-and-access-2026)
62.  Avec Muse Wonder, Meta entre dans la course aux modèles d'IA de, [https://www.blogdumoderateur.com/muse-wonder-meta-entre-dans-course-modeles-ia-pointe/](https://www.blogdumoderateur.com/muse-wonder-meta-entre-dans-course-modeles-ia-pointe/)
63.  Muse Wonder: Meta's new model takes on Claude Opus 5.5 and, [https://maccus.fr/en/meta-muse-wonder/](https://maccus.fr/en/meta-muse-wonder/)
64.  Muse Wonder Full by Meta | Specs & Benchmarks - Traictory, [https://traictory.com/model/muse-wonder-full](https://traictory.com/model/muse-wonder-full)
65.  Models - Meta Model API, [https://dev.meta.ai/docs/models](https://dev.meta.ai/docs/models)
66.  Meta Muse Wonder Explained: Benchmarks, Pricing and Active, [https://miraflow.ai/blog/meta-muse-wonder-explained-benchmarks-pricing-active-memory-2026](https://miraflow.ai/blog/meta-muse-wonder-explained-benchmarks-pricing-active-memory-2026)
67.  Muse Wonder Full: Price, API, Specs & Data Policy | Cody, [https://meetcody.ai/models/muse-wonder-full/](https://meetcody.ai/models/muse-wonder-full/)
68.  GPT-5 vs Muse Wonder Full: Benchmarks, Pricing & Which Is Better, [https://llm-stats.com/models/compare/gpt-5-2025-08-07-vs-muse-wonder-full](https://llm-stats.com/models/compare/gpt-5-2025-08-07-vs-muse-wonder-full)
69.  Muse Wonder Full: 79.0% DeepSWE, Access & Pricing (2026) | Hokai, [https://hokai.io/hub/models/muse-wonder-full](https://hokai.io/hub/models/muse-wonder-full)
70.  AI Research - Muse Wonder, Muse Spark and Muse Glimmer - Meta AI, [https://ai.meta.com/research/](https://ai.meta.com/research/)
71.  Muse Wonder Explained: Benchmarks, Access, and What to Test, [https://www.testmuai.com/blog/muse-wonder/](https://www.testmuai.com/blog/muse-wonder/)
72.  Avis Meta Muse Wonder : benchmarks, tarifs et le piège de Full, [https://www.eesel.ai/fr/blog/meta-muse-wonder-avis](https://www.eesel.ai/fr/blog/meta-muse-wonder-avis)
73.  Muse Wonder Full (Max) on Artificial Analysis Coding Agent Index, [https://benchmarkheaven.com/benchmarks/result?axis=aa-coding-agent-index%3A%3A2.1%40%40Muse%2520Code%40%40fraction&model=muse-wonder-full%3A%3Amax&models=kimi-k3.1-pro%3A%3Ahigh%2Cgpt-6-astra%3A%3Axhigh%2Cclaude-sonnet-5.5%3A%3Ahigh%2Cclaude-opus-5.5%3A%3Ahigh%2Cclaude-opus-5.5%3A%3Amax%2Cgpt-6-astra%3A%3Amax%2Cclaude-sonnet-5.5%3A%3Amax%2Cmuse-wonder-full%3A%3Amax%2Ckimi-k3.1-pro%3A%3Adefault&pinned=1](https://benchmarkheaven.com/benchmarks/result?axis=aa-coding-agent-index::2.1@@Muse%2520Code@@fraction&model=muse-wonder-full::max&models=kimi-k3.1-pro::high,gpt-6-astra::xhigh,claude-sonnet-5.5::high,claude-opus-5.5::high,claude-opus-5.5::max,gpt-6-astra::max,claude-sonnet-5.5::max,muse-wonder-full::max,kimi-k3.1-pro::default&pinned=1)
74.  Mistral Vibe vs Muse Code: Coding Agent Comparison, [https://artificialanalysis.ai/agents/coding-agents/comparisons/mistral-vibe-vs-muse-code](https://artificialanalysis.ai/agents/coding-agents/comparisons/mistral-vibe-vs-muse-code)
75.  Muse Wonder Full benchmarks, providers and pricing - WhatLLM, [https://whatllm.org/models/muse-wonder-full](https://whatllm.org/models/muse-wonder-full)
76.  Terminal-Bench 4.1 | Évaluations de LLM | HyperAI, [https://hyper.ai/fr/models/evaluations/terminalbench-4-1](https://hyper.ai/fr/models/evaluations/terminalbench-4-1)
77.  Grok 4.7 high vs Muse Wonder Full low: real-repo coding test - Stet, [https://www.stet.sh/leaderboard/compare/grok-4-7-high-vs-muse-wonder-full-low](https://www.stet.sh/leaderboard/compare/grok-4-7-high-vs-muse-wonder-full-low)
78.  Muse Wonder Full low vs SWE-2 max - Stet, [https://www.stet.sh/leaderboard/compare/muse-wonder-full-low-vs-swe-2-max](https://www.stet.sh/leaderboard/compare/muse-wonder-full-low-vs-swe-2-max)
79.  GPT 6.2 Sol medium vs Muse Wonder Full low for coding - Stet, [https://www.stet.sh/leaderboard/compare/gpt-6-2-sol-medium-vs-muse-wonder-full-low](https://www.stet.sh/leaderboard/compare/gpt-6-2-sol-medium-vs-muse-wonder-full-low)
80.  DesignArena (HTML) Leaderboard - Intelligence.AI, [https://intelligence.ai/leaderboard/code/code](https://intelligence.ai/leaderboard/code/code)
81.  Muse Wonder Full vs Opus and Astra: Coding AI Test - 4SAPI Blog, [https://blog.4sapi.com/blog/muse-wonder-full-coding-agent](https://blog.4sapi.com/blog/muse-wonder-full-coding-agent)
82.  Muse Wonder vs. Muse Wonder Full: Benchmarks and Pricing, [https://www.gradually.ai/en/llm-comparison/meta-muse-wonder-1.0-vs-meta-muse-wonder-full-1.0/](https://www.gradually.ai/en/llm-comparison/meta-muse-wonder-1.0-vs-meta-muse-wonder-full-1.0/)
83.  Muse Wonder Full Benchmarks & Pricing — LLM Leaderboard Rank, [https://askclash.ai/ai-leaderboard/muse-wonder-full](https://askclash.ai/ai-leaderboard/muse-wonder-full)
84.  Vibe Code Bench 1-100 v1.1 Leaderboard — December 2026, [https://benchlm.ai/benchmarks/vibe-code-bench-1-100](https://benchlm.ai/benchmarks/vibe-code-bench-1-100)
85.  MazeBench Leaderboard & Scores — December 2026 | BenchLM.ai, [https://benchlm.ai/benchmarks/mazebench](https://benchlm.ai/benchmarks/mazebench)
86.  Is Muse Wonder Full Worth $50 a Month? Muse Code Tests - Kingy AI, [https://kingy.ai/blog/muse-wonder-full-pricing-benchmarks-comparison/](https://kingy.ai/blog/muse-wonder-full-pricing-benchmarks-comparison/)
87.  The Honest Raw LLM Code Review Benchmark - IronBee, [https://ironbee.ai/blog/the-honest-raw-llm-code-review-benchmark](https://ironbee.ai/blog/the-honest-raw-llm-code-review-benchmark)
88.  Meta's New Muse Wonder: record FuncPass, but mid-table SecPass, [https://www.endorlabs.com/learn/metas-new-muse-wonder-record-funcpass-but-mid-table-secpass](https://www.endorlabs.com/learn/metas-new-muse-wonder-record-funcpass-but-mid-table-secpass)
89.  Blog | Endor Labs, [https://www.endorlabs.com/category/blog](https://www.endorlabs.com/category/blog)
90.  LiveBench 2.0 - A challenging, contamination-free long-horizon AI, [https://livebench.ai/](https://livebench.ai/)
91.  Meta: Muse Wonder Review | Pricing, Benchmarks & Capabilities, [https://designforonline.com/ai-models/meta-muse-wonder/](https://designforonline.com/ai-models/meta-muse-wonder/)
92.  Muse Wonder (Max): rank, score, and price on the Coding Index, [https://arena.ai/leaderboard/agent/code/models/muse-wonder-max-e8c3](https://arena.ai/leaderboard/agent/code/models/muse-wonder-max-e8c3)
93.  Text Arena: LLM Rankings & AI Model Benchmarks, [https://arena.ai/leaderboard/chat/text](https://arena.ai/leaderboard/chat/text)
94.  Configuration and context - Meta Model API, [https://dev.meta.ai/docs/muse-code/configuration](https://dev.meta.ai/docs/muse-code/configuration)
95.  Changelog - Meta Model API, [https://dev.meta.ai/docs/muse-code/changelog](https://dev.meta.ai/docs/muse-code/changelog)
96.  Extending and automating - Meta Model API, [https://dev.meta.ai/docs/muse-code/extending](https://dev.meta.ai/docs/muse-code/extending)
97.  GPT-6.2 Sol across every effort level - VulcanBench, [https://vulcanbench.com/benchmarks/swe-v4-gpt62-sol-v331.html](https://vulcanbench.com/benchmarks/swe-v4-gpt62-sol-v331.html)
98.  GPT-6.2 Astra across every effort level - VulcanBench, [https://vulcanbench.com/benchmarks/swe-v4-gpt62-astra-v333.html](https://vulcanbench.com/benchmarks/swe-v4-gpt62-astra-v333.html)
99.  Muse Wonder, mon test du modèle de Meta à 50 $ | Codelynx, [https://codelynx.dev/posts/muse-wonder-meta-avis](https://codelynx.dev/posts/muse-wonder-meta-avis)
100.  GPT-6.2 Sol Pro: Same Rate Card, 20% Cheaper Per Task, [https://www.orcarouter.ai/blog/gpt-6-2-sol-pro-release-explained](https://www.orcarouter.ai/blog/gpt-6-2-sol-pro-release-explained)
101.  AA-LCR Leaderboard & Scores — December 2026 | BenchLM.ai, [https://benchlm.ai/benchmarks/lcr](https://benchlm.ai/benchmarks/lcr)
102.  AA-LCR v1.1: Long Context Reasoning Benchmark - Artificial Analysis, [https://artificialanalysis.ai/evaluations/artificial-analysis-long-context-reasoning](https://artificialanalysis.ai/evaluations/artificial-analysis-long-context-reasoning)
103.  Muse Wonder Full | LLM Models - HyperAI, [https://hyper.ai/en/models/muse-wonder-full](https://hyper.ai/en/models/muse-wonder-full)
104.  Muse Wonder Full vs Qwen3.8 Max - AskClash, [https://askclash.ai/ai-leaderboard/muse-wonder-full-vs-qwen3-8-max](https://askclash.ai/ai-leaderboard/muse-wonder-full-vs-qwen3-8-max)
105.  Muse Wonder Full vs GPT-5.5 - DocsBot, [https://docsbot.ai/models/compare/muse-wonder-full/gpt-5-5](https://docsbot.ai/models/compare/muse-wonder-full/gpt-5-5)
106.  Muse Ember vs Muse Spark 1.3 : un point d'indice, 17x - OrcaRouter, [https://www.orcarouter.ai/fr/blog/muse-ember-vs-muse-spark-1-3](https://www.orcarouter.ai/fr/blog/muse-ember-vs-muse-spark-1-3)
107.  Meta dévoile Muse Spark 1.3, son plus grand bond sur le code, [https://pasqualepillitteri.it/fr/news/14146/meta-muse-spark-1-3-modele-coding](https://pasqualepillitteri.it/fr/news/14146/meta-muse-spark-1-3-modele-coding)
108.  Meta Muse Spark 1.3 Review: Is It Worth Using?, [https://aitoolsreview.co.uk/insights/meta-muse-spark-1-3](https://aitoolsreview.co.uk/insights/meta-muse-spark-1-3)
109.  GitHub - bex-co/muse-code-acp: Unofficial ACP adapter for Meta's, [https://github.com/bex-co/muse-code-acp](https://github.com/bex-co/muse-code-acp)
110.  What Is Meta Muse Code? A Beginner's Guide to the Muse Spark, [https://agentbuildershq.com/blog/what-is-meta-muse-code](https://agentbuildershq.com/blog/what-is-meta-muse-code)
111.  1000000000 tokens for you - and a some ways that I've been using it, [https://www.reddit.com/r/MetaAI/comments/1x6ktn4/1000000000\_tokens\_for\_you\_and\_a\_some\_ways\_that/](https://www.reddit.com/r/MetaAI/comments/1x6ktn4/1000000000_tokens_for_you_and_a_some_ways_that/)
112.  Claude Code Auto-Compact Threshold - AgentsRoom, [https://agentsroom.dev/blog/claude-code-auto-compact-threshold](https://agentsroom.dev/blog/claude-code-auto-compact-threshold)
113.  Muse Code Release: Technical Deep Dive - Kie.ai, [https://kie.ai/blog/muse-code-meta-coding-agent-deep-dive](https://kie.ai/blog/muse-code-meta-coding-agent-deep-dive)
114.  Run multi-agent workflows - Meta Model API, [https://dev.meta.ai/docs/muse-code/workflows](https://dev.meta.ai/docs/muse-code/workflows)
115.  Meta Muse Wonder Review: Agents, Coding, and Design | How I AI, [https://www.chatprd.ai/how-i-ai/meta-muse-wonder-review](https://www.chatprd.ai/how-i-ai/meta-muse-wonder-review)
116.  Headless \`muse exec\` waits forever when the approval reviewer, [https://github.com/meta-models/muse-code-sdk/issues/99](https://github.com/meta-models/muse-code-sdk/issues/99)
117.  Muse Wonder 1.0 (Meta's Muse Code) vs DeepSeek V4.1 Flash in, [https://www.reddit.com/r/ChatGPTCoding/comments/1xmvj0e/muse\_wonder\_10\_metas\_muse\_code\_vs\_deepseek\_v41/](https://www.reddit.com/r/ChatGPTCoding/comments/1xmvj0e/muse_wonder_10_metas_muse_code_vs_deepseek_v41/)
118.  Claude Sonnet 5.6 benchmarks and pricing - LLM Leaderboard, [https://llmleaderboard.com/guides/claude-sonnet-5-6](https://llmleaderboard.com/guides/claude-sonnet-5-6)
119.  GPT-6.2 Sol benchmarks, providers and pricing - WhatLLM, [https://whatllm.org/models/gpt-6-2-sol](https://whatllm.org/models/gpt-6-2-sol)
120.  GPT-6.2 Astra vs. Sol: Capabilities, Benchmarks and API Pricing, [https://modelflare.dev/articles/gpt-6-2-astra-sol-deep-analysis](https://modelflare.dev/articles/gpt-6-2-astra-sol-deep-analysis)
121.  META's BIGGER MODEL vs Opus 5.5, GPT-6 Astra & Sol ... - YouTube, [https://www.youtube.com/watch?v=k3t3catymeM](https://www.youtube.com/watch?v=k3t3catymeM)
122.  TERMINAL-BENCH, [https://www.tbench.ai/](https://www.tbench.ai/)
123.  GPT-6.2 Sol - Tarifs de l'API et évaluations comparatives - OpenRouter, [https://openrouter.ai/fr/openai/gpt-6.2-sol](https://openrouter.ai/fr/openai/gpt-6.2-sol)
124.  Building Frontier v5, and all the mistakes I made along the way, [https://vulcanbench.com/blog/04-building-frontier-v5.html](https://vulcanbench.com/blog/04-building-frontier-v5.html)
125.  Muse Spark 1.3 high vs Muse Wonder Full low for coding - Stet, [https://www.stet.sh/leaderboard/compare/muse-spark-1-3-high-vs-muse-wonder-full-low](https://www.stet.sh/leaderboard/compare/muse-spark-1-3-high-vs-muse-wonder-full-low)
126.  GPT 6.2 Sol medium vs GPT 6 Sol medium for coding - Stet, [https://www.stet.sh/leaderboard/compare/gpt-6-2-sol-medium-vs-gpt-6-sol-medium](https://www.stet.sh/leaderboard/compare/gpt-6-2-sol-medium-vs-gpt-6-sol-medium)
127.  Claude Opus 5.6 vs Sonnet 5.6: scores, cost, API changes, [https://wojciech.io/insights/claude-opus-5-6-vs-sonnet-5-6/](https://wojciech.io/insights/claude-opus-5-6-vs-sonnet-5-6/)
128.  Claude Opus 5.6 vs Sonnet 5.6 (et 5.5) : benchmarks, coûts et garde, [https://apidog.com/fr/blog/claude-opus-5-6-vs-sonnet-5-6/](https://apidog.com/fr/blog/claude-opus-5-6-vs-sonnet-5-6/)
129.  Muse Code SDK - meta-models - GitHub, [https://github.com/meta-models/muse-code-sdk](https://github.com/meta-models/muse-code-sdk)
130.  agsrv - PyPI, [https://pypi.org/project/agsrv/](https://pypi.org/project/agsrv/)
131.  Muse Code vs Claude Code vs Codex in 2026 - Enjoy Agentic, [https://enjoy.dev/blog/muse-code-vs-claude-code/](https://enjoy.dev/blog/muse-code-vs-claude-code/)
132.  Permissions and safety - Meta Model API, [https://dev.meta.ai/docs/muse-code/permissions](https://dev.meta.ai/docs/muse-code/permissions)
133.  Contained execution - Meta Model API, [https://dev.meta.ai/docs/cookbook/contained-execution](https://dev.meta.ai/docs/cookbook/contained-execution)
134.  Muse Code - Meta Model API, [https://dev.meta.ai/docs/muse-code](https://dev.meta.ai/docs/muse-code)
135.  \[Feature\]: File-tool writes that no approval covers: ask before writes, [https://github.com/meta-models/muse-code-sdk/issues/86](https://github.com/meta-models/muse-code-sdk/issues/86)
136.  Linux sandbox selects system bwrap 0.9.0 (no --ro-bind-symlink, [https://github.com/meta-models/muse-code-sdk/issues/28](https://github.com/meta-models/muse-code-sdk/issues/28)
137.  an approval judge for muse serve (or a reviewer/profile field ... - GitHub, [https://github.com/meta-models/muse-code-sdk/issues/80](https://github.com/meta-models/muse-code-sdk/issues/80)
138.  does Muse Spark 1.3 Contributor consume less quota? : r/opencode, [https://www.reddit.com/r/opencode/comments/1w6co97/meta\_muse\_code\_plan\_does\_muse\_spark\_13/](https://www.reddit.com/r/opencode/comments/1w6co97/meta_muse_code_plan_does_muse_spark_13/)
139.  What to do when Muse Code hits its usage limit - Enjoy Agentic, [https://enjoy.dev/blog/muse-code-usage-limit/](https://enjoy.dev/blog/muse-code-usage-limit/)
140.  Muse Wonder Limits: Context Window, Quotas, and Tiers - Layer3Labs, [https://www.layer3labs.io/guides/muse-wonder-limits](https://www.layer3labs.io/guides/muse-wonder-limits)
141.  How to Use Muse Wonder: Access, API, and Setup Guide, [https://www.layer3labs.io/guides/how-to-use-muse-wonder](https://www.layer3labs.io/guides/how-to-use-muse-wonder)
142.  Muse Wonder | AI Model Review - Neomanex, [https://neomanex.com/models/muse-wonder](https://neomanex.com/models/muse-wonder)
143.  Meta Muse Code pricing: what a free coding agent really costs, [https://www.eesel.ai/blog/meta-muse-code-pricing](https://www.eesel.ai/blog/meta-muse-code-pricing)
144.  Muse Wonder Guide: Pricing, API, Benchmarks (2026) - Codersera, [https://codersera.com/blog/muse-wonder-complete-guide-2026/](https://codersera.com/blog/muse-wonder-complete-guide-2026/)
145.  Pricing and rate limits - Meta Model API, [https://dev.meta.ai/docs/pricing-rate-limits](https://dev.meta.ai/docs/pricing-rate-limits)
146.  Muse Wonder and Muse Wonder Full: Meta's New AI Agent Models, [https://www.datacamp.com/blog/muse-wonder-and-muse-wonder-full](https://www.datacamp.com/blog/muse-wonder-and-muse-wonder-full)
147.  Comment utiliser l'API Muse Wonder ? - Apidog, [https://apidog.com/fr/blog/how-to-use-muse-wonder-api/](https://apidog.com/fr/blog/how-to-use-muse-wonder-api/)
148.  Computer use - Meta Model API, [https://dev.meta.ai/docs/cookbook/computer-use](https://dev.meta.ai/docs/cookbook/computer-use)
149.  Prompting guide - Meta Model API, [https://dev.meta.ai/docs/muse-spark-open/prompting](https://dev.meta.ai/docs/muse-spark-open/prompting)
150.  Multi-turn context management - Meta Model API, [https://dev.meta.ai/docs/cookbook/multi-turn-context-management](https://dev.meta.ai/docs/cookbook/multi-turn-context-management)
151.  Muse Wonder Review: Asking When a Request Is Unclear - Puter.js, [https://developer.puter.com/blog/muse-wonder-review/](https://developer.puter.com/blog/muse-wonder-review/)
152.  Claude Opus 5.6 & Sonnet 5.6: Benchmarks & Pricing (2026) - AI Buzz, [https://aibuzz.blog/claude-opus-5-6-sonnet-5-6-explained/](https://aibuzz.blog/claude-opus-5-6-sonnet-5-6-explained/)
153.  face à GPT-6.1 Sol, Claude Sonnet 5.5 et GPT-6 Luna - EpickOne, [https://epickone.fr/blog/gpt-6-2-sol-benchmarks-comparatif-gpt-claude](https://epickone.fr/blog/gpt-6-2-sol-benchmarks-comparatif-gpt-claude)
154.  Meta API Safety System Raises Muse Models' Safety Index Scores, [https://www.tokenpost.com/news/technology/72044](https://www.tokenpost.com/news/technology/72044)
155.  Meta AI ZDR - Blackbox AI, [https://www.blackbox.ai/meta-ai-zdr](https://www.blackbox.ai/meta-ai-zdr)
156.  Is Meta's Enterprise Platform safe for company data? - Greenlit Books, [https://greenlitbooks.com/field-notes/is-meta-enterprise-platform-safe](https://greenlitbooks.com/field-notes/is-meta-enterprise-platform-safe)
157.  I ZDR you not - The Weather Report, [https://theweatherreport.ai/posts/i-zdr-you-not/](https://theweatherreport.ai/posts/i-zdr-you-not/)
158.  ChatGPT vs Claude vs Gemini vs Grok vs Meta AI: Enterprise, [https://digitalthoughtdisruption.com/2026/10/23/chatgpt-vs-claude-vs-gemini-vs-grok-vs-meta-ai-enterprise-privacy-security-and-governance-compared/](https://digitalthoughtdisruption.com/2026/10/23/chatgpt-vs-claude-vs-gemini-vs-grok-vs-meta-ai-enterprise-privacy-security-and-governance-compared/)
159.  Claude vs Meta AI: Which Trains on Your Data? (2026) - Pryv, [https://www.pryv.ai/ai-tools/compare/claude-vs-meta-ai](https://www.pryv.ai/ai-tools/compare/claude-vs-meta-ai)
160.  Claude Sonnet 5.6: Intelligence, Performance & Price Analysis, [https://artificialanalysis.ai/models/claude-sonnet-5-6](https://artificialanalysis.ai/models/claude-sonnet-5-6)
161.  Claude Sonnet 5.6 vs Claude Sonnet 5.5: A Free-Tier Upgrade With, [https://codingfleet.com/blog/claude-sonnet-5-6-vs-sonnet-5-5/](https://codingfleet.com/blog/claude-sonnet-5-6-vs-sonnet-5-5/)
162.  Meilleure IA en décembre 2026 : le comparatif par usage, [https://geotoolbox.ai/fr/blog/meilleure-ia](https://geotoolbox.ai/fr/blog/meilleure-ia)
163.  Muse Wonder - Tarifs de l'API et évaluations comparatives, [https://openrouter.ai/fr/meta/muse-wonder](https://openrouter.ai/fr/meta/muse-wonder)
164.  AA Coding Agents Leaderboard & Scores — December 2026, [https://benchlm.ai/benchmarks/aacodingagents](https://benchlm.ai/benchmarks/aacodingagents)
165.  GPT-6.1 Sol vs GPT-6.2 Sol: Benchmarks & Pricing | OpenRouter, [https://openrouter.ai/compare/openai/gpt-6.1-sol/openai/gpt-6.2-sol](https://openrouter.ai/compare/openai/gpt-6.1-sol/openai/gpt-6.2-sol)
166.  GPT-6.2 Sol vs Opus 5.5 : la facture de reprise que personne ne publie, [https://www.orcarouter.ai/fr/blog/gpt-6-2-sol-rework-bill](https://www.orcarouter.ai/fr/blog/gpt-6-2-sol-rework-bill)
167.  Muse Wonder Full Debuts at No. 6 in Arena's WebDev Benchmark, [https://www.allthingsmuse.com/articles/muse-wonder-full-webdev-arena-debut/](https://www.allthingsmuse.com/articles/muse-wonder-full-webdev-arena-debut/)
168.  Claude Opus 5.6 vs Sonnet 5.6: Which Should Your Business Use?, [https://runable.com/blogs/claude-opus-vs-sonnet](https://runable.com/blogs/claude-opus-vs-sonnet)
169.  Muse Wonder Benchmarks, Pricing & Speed | BenchLM.ai, [https://benchlm.ai/models/muse-wonder](https://benchlm.ai/models/muse-wonder)
170.  Muse Code: Coding Agent Index Score, Performance & Price, [https://artificialanalysis.ai/agents/coding-agents/muse-code](https://artificialanalysis.ai/agents/coding-agents/muse-code)
171.  AI Coding Agent Benchmarks & Leaderboard - Artificial Analysis, [https://artificialanalysis.ai/agents/coding-agents](https://artificialanalysis.ai/agents/coding-agents)
172.  Muse Code avec GitHub : guide complet pour développeurs (2026), [https://www.the-intelligence-academy.com/blog/muse-code-avec-github-guide-complet-2026](https://www.the-intelligence-academy.com/blog/muse-code-avec-github-guide-complet-2026)
173.  Muse Code | Meta, [https://dev.meta.ai/products/muse-code](https://dev.meta.ai/products/muse-code)
