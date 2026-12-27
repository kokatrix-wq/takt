# Comment Takt note les modèles

Vous voyez « 4/5 en Chirurgiens » et vous voulez savoir d'où vient ce 4 ? Cette page donne la règle, les seuils et un exemple complet. L'échelle date du 25 décembre 2026.

## À quoi servent les notes

Chaque modèle reçoit une note de 1 à 5 pour chacun des 7 rôles. Il n'y a pas de note globale : un modèle peut être excellent pour corriger un bug et mauvais pour diriger un chantier.

Takt s'en sert pour classer les modèles que vous avez cochés, proposer un modèle principal et des replis par rôle, choisir les relecteurs et signaler les points faibles de votre sélection.

## Les 7 rôles

| Rôle | Ce qu'on lui confie |
| --- | --- |
| **Lead** | Planifier, découper, vérifier, arbitrer |
| **Bâtisseurs** | Coder sur plusieurs fichiers, backend |
| **Architectes UI & Systèmes** | Créer une interface, migrer un système |
| **Chirurgiens** | Corriger un point précis, sécurité, tests |
| **Data & Éclaireurs** | SQL, scripts, exploration rapide |
| **Joker** | Débloquer une impasse |
| **Auditeurs** | Relire le code d'un autre fournisseur |

## Ce que veut dire chaque note

| Note | Sens |
| --- | --- |
| **5** | Premier choix : dans le groupe de tête, prouvé par au moins deux mesures indépendantes |
| **4** | Solide : bonne alternative, sans précaution particulière |
| **3** | Utilisable sur une tâche bornée et vérifiée |
| **2** | Dépannage seulement |
| **1** | À éviter pour ce rôle |

Une mesure est « indépendante » quand elle ne vient pas de l'éditeur du modèle.

## Comment une note est calculée

### 1. Le départ

Chaque rôle a une **mesure commune** : un test ou un prix, le même pour tous les modèles. La grille du rôle transforme cette mesure en note de départ.

### 2. L'ajustement

D'autres preuves donnent des +1 et des −1, listés sous chaque grille. On les additionne, mais le total est limité à un point, dans un sens ou dans l'autre.

### 3. Les plafonds

- **Une seule mesure indépendante :** 4 au maximum.
- **Pas de mesure commune, mais une autre mesure indépendante du rôle :** 4 au maximum.
- **Pas de mesure commune ni d'autre mesure indépendante :** 3 au maximum.
- **Chiffre publié par l'éditeur :** il ne peut jamais faire monter une note.

Sans mesure commune, l'échelle fixe un plafond, mais pas de note de départ. La note déjà en place est alors conservée, dans la limite du plafond. C'est le cas de Gemini 4 Carbon, de GPT-6.1 Terra, de Gemini 4 Neon, de GPT-6.2 Sol, de Claude Haiku 5.5 et de Muse Wonder Full 1.0 en Auditeurs.

### 4. La trace

La justification, dans la fiche du modèle, cite la mesure, l'effort, la version du test et les ajustements appliqués. L'effort est le réglage de réflexion du modèle, par exemple `medium`, `high` ou `max`.

## Règles de comparaison

- **Même version de test.** Un score obtenu en version 2.0 ne se place pas dans une grille prévue pour la version 2.1.
- **Meilleur score publié, avec son effort.** Si ce score exige un effort que la fiche déconseille pour ce rôle, on prend celui de l'effort recommandé.
- **Bugs d'outil.** Un bug ne baisse la note que s'il touche tous les outils du modèle ou n'a aucun contournement. Sinon, il reste une simple alerte.
- **Nouvelle version d'un test.** Les seuils sont revus pour tous les modèles à la fois.
- **Prix.** Il ne compte que pour le Lead, les Bâtisseurs et Data & Éclaireurs. Ailleurs, on paie pour la qualité.

## Les 7 grilles

La première ligne donne la note de départ, la seconde le résultat qu'il faut obtenir.

### Lead

**Mesure commune :** Artificial Analysis Intelligence Index v5.1.1, un indice de raisonnement général publié par Artificial Analysis (AA), un organisme de mesure indépendant.

| 5 | 4 | 3 | 2 | 1 |
| --- | --- | --- | --- | --- |
| 60 ou plus | 54 à moins de 60 | 45 à moins de 54 | 35 à moins de 45 | moins de 35 |

**+1 :** respect des consignes en session longue mesuré par un tiers.

**−1 :** défaut d'orchestration documenté (sous-agents incontrôlés, actions annoncées mais non faites, avertissements ignorés), modèle écarté de ce rôle par son éditeur, ou plus de 7 $ par tâche de l'index à l'effort recommandé.

### Bâtisseurs

**Mesure commune :** Artificial Analysis Coding Agent Index v2.1. Il mesure le modèle dans un vrai outil de code et combine FrontierCode-AA, Terminal-Bench et SWE-Atlas.

| 5 | 4 | 3 | 2 | 1 |
| --- | --- | --- | --- | --- |
| 58 ou plus | 52 à moins de 58 | 46 à moins de 52 | 38 à moins de 46 | moins de 38 |

**+1 :** première place indépendante sur un test de code long (Vals Code Migration, CursorBench), ou 1,50 $ par tâche au plus, sans dépasser 4 dans ce second cas.

**−1 :** plus de 7 $ par tâche de l'Intelligence Index à l'effort recommandé, ou arrêts prématurés confirmés par plusieurs sources.

### Architectes UI & Systèmes

**Mesure commune :** Code Arena WebDev. Des personnes votent à l'aveugle entre des interfaces générées. Le résultat est un score Elo, comme aux échecs. Ce test ne couvre pas la partie « systèmes ».

| 5 | 4 | 3 | 2 | 1 |
| --- | --- | --- | --- | --- |
| 1850 ou plus | 1800 à moins de 1850 | 1720 à moins de 1800 | 1650 à moins de 1720 | moins de 1650 |

**+1 :** Vibe Code Bench v1.1.1 à 80 % ou plus, ou tête de classement en migration ou en 3D.

**−1 :** Vibe Code Bench v1.1.1 sous 70 %, ou défaut visuel confirmé par plusieurs sources.

### Chirurgiens

**Mesure commune :** FrontierCode-AA 2.0, la part de correctifs jugés acceptables dans un dépôt existant.

| 5 | 4 | 3 | 2 | 1 |
| --- | --- | --- | --- | --- |
| 48 % ou plus | 44 à moins de 48 % | 35 à moins de 44 % | 25 à moins de 35 % | moins de 25 % |

**+1 :** CWE-bench v2 à 70 % ou plus, ou SWE-bench Multimodal à 65 % ou plus (débogage sur captures).

**−1 :** SWE-bench Multimodal sous 45 %, ou modifications hors périmètre mesurées par un tiers.

### Data & Éclaireurs

**Mesure commune :** prix de l'API en entrée, en dollars par million de tokens (les morceaux de texte que lit le modèle). Explorer, c'est lire beaucoup et écrire peu : ce prix pèse donc le plus.

| 5 | 4 | 3 | 2 | 1 |
| --- | --- | --- | --- | --- |
| 0,3 $ ou moins | jusqu'à 1,5 $ | jusqu'à 2 $ | jusqu'à 4 $ | plus de 4 $ |

**+1 :** au moins 150 tokens par seconde, ou score SQL indépendant (BIRD Mini-Dev) à 80 % ou plus.

**−1 :** plus de 50 % d'hallucination sur AA-Omniscience v1.1, ou moins de 60 tokens par seconde.

Sans API publique, la note est de 2 au maximum.

### Joker

**Mesure commune :** Terminal-Bench-Science 0.1, mesuré par Artificial Analysis. Ce sont des problèmes scientifiques difficiles, à résoudre avec des outils.

| 5 | 4 | 3 | 2 | 1 |
| --- | --- | --- | --- | --- |
| 74 % ou plus | 65 à moins de 74 % | 50 à moins de 65 % | 30 à moins de 50 % | moins de 30 % |

**+1 :** tête de classement indépendante sur un second test difficile (HLE-Diamond, DeepRSI, Autoform-Hard).

**−1 :** refus ou bascules de sécurité fréquents mesurés sur ce type de tâche.

La note du Joker juge seulement sa capacité à sortir d'une impasse. La lecture de très grands contextes est un filtre séparé, décrit plus bas.

### Auditeurs

**Mesure commune :** Kodus Code Review Bench, 250 bugs, mode Balanced. Le score F2 mesure les bugs confirmés sur de vraies pull requests (PR, demandes de fusion de code). Il donne plus de poids aux bugs trouvés qu'aux fausses alertes.

| 5 | 4 | 3 | 2 | 1 |
| --- | --- | --- | --- | --- |
| 55 ou plus | 45 à moins de 55 | 30 à moins de 45 | 15 à moins de 30 | moins de 15 |

**+1 :** résultat de tête sur un second test de revue (Qodex, CodeRabbit, Qodo) ou sur CWE-bench v2.

**−1 :** précision sous 40 % sur de vraies pull requests, ou vérifications déclarées sans avoir été faites.

## Un exemple calculé : GPT-6.1 Terra

Terra a été revu le 25 décembre 2026. Voici comment ses 7 notes sont obtenues. Les scores sont ceux de l'effort `max`.

| Rôle | Mesure | Départ | Ajusté | Note |
| --- | --- | --- | --- | --- |
| Lead | 47 | 3 | −1 | **2** |
| Bâtisseurs | 48,6 | 3 | −1 | **2** |
| Architectes UI & Systèmes | 1694 Elo | 2 | 0 | **2** |
| Chirurgiens | 42,1 % | 3 | 0 | **3** |
| Data & Éclaireurs | 1 $ | 4 | 0 | **4** |
| Joker | 58,1 % | 3 | 0 | **3** |
| Auditeurs | Absente | – | – | **3** |

- **Les deux −1.** Terra s'arrête parfois avant la fin, y compris juste après l'approbation d'un plan (Lead). Plusieurs tickets distincts signalent ces arrêts sur les tâches en plusieurs étapes (Bâtisseurs).
- **Ni bonus ni malus en Architectes UI & Systèmes.** Terra obtient 75,52 % sur Vibe Code Bench : entre 70 % et 80 %, rien ne change.
- **Une mesure absente.** Terra n'est pas dans le classement Kodus. En Auditeurs, le plafond est de 4 et la note déjà en place, 3, est conservée.
- **Un bonus manqué de peu.** En Bâtisseurs, Terra coûte 1,53 $ par tâche. Le +1 demande 1,50 $ au plus : il ne s'applique pas.
- **Une note liée à un effort.** En Joker, le 3 ne vaut qu'à `max`. À `xhigh`, Terra tombe à 41,9 %, ce qui donnerait 2.
- **Une note qui dépend de la source.** En Data & Éclaireurs, la revue a retenu le débit mesuré par AA, 63 tokens par seconde. La fiche cite aussi OpenRouter, qui mesure 53, sous le seuil de 60. Avec ce chiffre, la note serait 3.

## Ce que Takt fait des notes

### Le classement et les égalités

Pour chaque rôle, la meilleure note passe en premier. Le premier modèle devient le principal, les deux suivants sont ses replis. Vous choisissez vous-même le Lead ; Takt classe ses replis et écarte ceux que votre orchestrateur bloque.

À note égale, Takt départage dans cet ordre :

1. **Les capacités utiles au rôle.** En Architectes UI & Systèmes, la création d'interfaces. En Joker, l'aptitude aux très grands contextes, puis la recherche de failles de sécurité. Les autres rôles passent directement à l'étape 2.
2. **L'ordre de préférence de Takt**, une liste écrite à la main pour chaque rôle.
3. **Le statut du modèle :** recommandé, puis spécialisé, puis en aperçu.
4. **La présence dans la configuration de référence**, actuelle ou précédente, puis l'ordre alphabétique.

Pour les Bâtisseurs, l'ordre de préférence passe en premier. Le contexte fiable le plus long départage ensuite les modèles absents de la liste. Le contexte fiable est la quantité de texte que le modèle traite sans perdre en qualité.

### Les seuils et les alertes

| Situation | Effet |
| --- | --- |
| Lead noté 2/5 ou moins | Alerte « Modèle Lead sous-dimensionné ». Parmi les replis, il passe après les Leads mieux notés |
| Lead noté exactement 3/5 | Information « Plan à vérifier » : relisez le plan avant de lancer les workers. Rien n'est bloqué |
| Auditeur noté moins de 3/5 | Écarté de la revue croisée |
| Modèle principal noté 3/5 ou moins, hors Lead et Auditeurs | Mention « Dégradé » : c'est le meilleur de votre sélection, mais il reste limité pour ce rôle |
| Modèle principal en Architectes UI & Systèmes sans capacité de création d'interfaces | Mention « Dégradé », même avec une bonne note |
| Aucun modèle capable de créer des interfaces et noté au moins 4/5 en Architectes UI & Systèmes | Alerte « Angle mort » |

### Le choix du relecteur

La revue croisée fait relire le code par un modèle d'un autre outil et d'un autre fournisseur que l'auteur. La note sert d'abord à écarter les auditeurs trop faibles. Ensuite, Takt suit une liste de préférence propre à l'outil de l'auteur, **avant** de regarder les notes. Un auditeur noté 4 peut donc passer devant un auditeur noté 5.

Pour une PR critique, Takt prend d'abord un relecteur désigné à l'avance, s'il est actif et noté au moins 3/5. Sinon, il prend le mieux classé.

Si aucun auditeur ne convient, Takt demande une relecture humaine et des contrôles automatiques. Avec un outil utilisé seul, sans orchestrateur, il propose une relecture par une session neuve du même outil, moins indépendante.

### Le filtre des très grands contextes

Au-delà de 250 000 tokens, la note ne suffit pas. Le Joker doit être déclaré apte dans sa fiche, avec un contexte fiable d'au moins 300 000 tokens ou non documenté. Un modèle inapte n'est jamais proposé pour ces contextes, même s'il est mieux noté.

Si le Joker principal n'est pas apte, Takt ajoute le meilleur modèle apte de votre sélection. La mention « Dégradé » apparaît s'il n'y en a aucun, ou si celui-ci est noté 3/5 ou moins.

## Limites et état d'application

- **Douze modèles revus seulement.** Seules les fiches de Gemini 4 Carbon, de GPT-6.1 Terra, de Claude Fable 5.2, de Kimi K3.1 Pro, de Grok 4.7, de Qwen4 Max, de Gemini 4 Neon, de GPT-6.2 Sol, de GPT-6 Luna, de Claude Haiku 5.5, de Claude Opus 5.5 et de Muse Wonder Full 1.0 ont été revues avec cette échelle. Les autres notes sont plus anciennes. Elles s'appuient sur la justification de leur fiche et peuvent s'écarter des grilles. Dans la liste des modèles, les fiches revues portent le badge « Revue croisée » ; les autres restent « En observation » et leurs notes sont provisoires.
- **Quatre notes décidées à la main.** Le propriétaire de Takt a fixé Claude Sonnet 5.6 à 5 en Chirurgiens, le 25 décembre 2026, puis Kimi K3.1 Pro à 3 en Lead, Grok 4.7 à 3 en Auditeurs et GPT-6.2 Sol à 4 en Chirurgiens, le 26 décembre 2026. Pour Kimi, la grille donne 2 en Lead, sans malus. Pour Grok, l'échelle donne 2 en Auditeurs ; le 3 vaut à l'effort `low` et en lecture seule. Pour GPT-6.2 Sol, la grille donne 3 en Chirurgiens à `high`, l'effort conseillé (40,2 %) ; elle ne donne 4 qu'à `max` (44,4 %), un effort que sa fiche déconseille. Leurs fiches le précisent.
- **Six malus écartés.** En Auditeurs, Kimi K3.1 Pro garde le 4 de la grille : le propriétaire de Takt n'a pas retenu le −1 pour vérification déclarée sans avoir été faite, car l'incident est isolé et survenu hors relecture. Qwen4 Max garde de même son 3 en Auditeurs, et son 2 en Lead : Arena relève 20,25 % de sessions où il déclare terminé un travail qui ne l'est pas, mais cet indice est encore préliminaire et ne porte pas sur la relecture. Avec ces malus, Qwen4 Max aurait 1 en Lead et 2 en Auditeurs. Gemini 4 Neon garde son 4 en Architectes UI & Systèmes, et non 3 : un seul test vérifié montre un affichage cassé. Claude Opus 5.5 garde 4 en Lead, et non 3 : sa dérive hors périmètre vient d'un incident isolé. Il garde aussi 4 en Auditeurs, et non 3 : ses affirmations non vérifiées sont survenues hors relecture.
- **Un bonus écarté.** Gemini 4 Neon garde le 4 de la grille en Lead. Dans Devin, ses utilisateurs répètent leurs consignes 25,1 % moins souvent qu'avec Claude Opus 5.5, mais la mesure ne compare que deux modèles, sans préciser l'effort. Avec ce bonus, il aurait 5.
- **Une note conservée faute de mesure commune.** Qwen4 Max est absent du Coding Agent Index. En Bâtisseurs, il garde donc le 4 déjà en place, alors que deux des trois tests de cet indice, publiés séparément, lui sont peu favorables : 49,5 % sur Terminal-Bench 4.1 et 26,5 % sur FrontierCode-AA 2.0.
- **Deux notes liées à l'effort `max`.** Pour Claude Fable 5.2, le propriétaire de Takt a choisi `max` en Lead et en Joker, le 26 décembre 2026. À l'effort inférieur conseillé en repli, le Lead passerait de 4 à 3 et le Joker de 5 à 4. `max` reste déconseillé pour ses autres rôles.
- **Des notes mesurées à `max` pour Kimi K3.1 Pro.** En Bâtisseurs, son 3 tomberait à 2 à l'effort `high`. En Lead, UI, Chirurgiens et Joker, la mesure commune n'est publiée qu'à `max`.
- **Des notes mesurées à `xhigh` pour Grok 4.7.** Sa fiche déconseille cet effort, mais c'est le seul publié pour les mesures communes des Bâtisseurs et des Architectes UI & Systèmes, et pour le test qui donne le −1 en Chirurgiens. Le propriétaire de Takt a choisi de les utiliser : sur les mesures communes publiées aux deux efforts, `high` fait un peu moins bien.
- **Des efforts différents pour Gemini 4 Neon.** En Bâtisseurs et en Architectes UI & Systèmes, la mesure commune n'est publiée qu'à `xhigh`, alors que sa fiche conseille `high`. En Chirurgiens, le propriétaire de Takt a retenu `high`, l'effort conseillé : à `xhigh`, la note passerait de 4 à 5.
- **Un malus qui coûte deux points à GPT-6.2 Sol.** Ses arrêts avant la fin d'un plan approuvé, signalés dans plusieurs tickets, lui retirent un point en Lead et un en Bâtisseurs, comme pour GPT-6.1 Terra. Sans ce malus, il aurait 3 en Lead et 4 en Bâtisseurs.
- **Une mesure à `max` pour GPT-6.2 Sol.** En Architectes UI & Systèmes, la mesure commune n'a été relevée qu'à `max`, un effort que sa fiche déconseille.
- **Un malus qui coûte un point à GPT-6 Luna.** En Bâtisseurs, plusieurs tickets et un test indépendant signalent ses arrêts avant la fin, à `low` et à `medium`. Le propriétaire de Takt a retenu le −1, le 26 décembre 2026, bien que sa fiche conseille `high`. Sans ce malus, il aurait 2.
- **Des efforts différents pour GPT-6 Luna.** En Bâtisseurs et en Architectes UI & Systèmes, la mesure commune n'a été relevée qu'à `max`, alors que sa fiche conseille `high`. En Auditeurs, Kodus l'a testé à l'effort par défaut, `medium`, que sa fiche déconseille.
- **Une mesure à `max` pour Claude Haiku 5.5.** En Bâtisseurs, la mesure commune n'est publiée qu'à `max`, un effort que sa fiche déconseille. En Chirurgiens, sa note est 1 à tous les efforts : le départ à 2 obtenu à `xhigh` et à `max` est annulé par un malus.
- **Une note valable sous 100 000 tokens.** En Data & Éclaireurs, le 5 de Claude Haiku 5.5 repose sur son prix de base. Au-delà de 100 000 tokens, ce prix est multiplié par cinq et le départ serait de 4.
- **Des notes liées à l'effort pour Claude Opus 5.5.** Sa fiche déconseille `max`, qui donne ses meilleurs scores. Le Lead est donc noté à `high` : à `medium`, il aurait 3. Les Bâtisseurs et les Chirurgiens sont notés à `medium` : en Chirurgiens, la grille donnerait 4 à `high`, mais un test sur un dépôt réel y relève une régression. En Architectes UI & Systèmes, la mesure commune n'est publiée qu'à `max`.
- **Un bonus fragile pour Claude Opus 5.5.** En Lead, son +1 repose sur un seul test : une consigne simple, dans une session simulée. Sans ce bonus, il aurait 3.
- **Des notes mesurées à `max` pour Muse Wonder Full 1.0.** Les mesures communes ne sont publiées qu'à cet effort, alors que sa fiche conseille surtout `high`. En Architectes UI & Systèmes, son départ à 3 ne tient qu'à 2 points Elo.
- **Une note non mesurée pour Muse Wonder Full 1.0.** Aucun test de relecture ne le couvre : en Auditeurs, son 3 est la note déjà en place, au plafond autorisé.
- **Des seuils réglés sur ces mêmes modèles.** Les seuils ont été choisis en regardant les modèles qu'ils notent. Un bon accord entre les grilles et les notes ne prouve donc pas que l'échelle est juste.
- **Une mesure indirecte pour le Lead.** Aucun test commun ne mesure l'orchestration. L'indice utilisé mesure le raisonnement général.
- **Des mesures incomplètes.** Plusieurs mesures communes manquent encore pour une partie des modèles.

Pour vérifier une note, ouvrez la fiche du modèle dans le Répertoire : la justification est écrite à côté de chaque note.
