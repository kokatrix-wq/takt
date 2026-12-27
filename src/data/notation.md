# Comment Takt note les modèles

Vous voyez « 4/5 en Chirurgiens » et vous voulez savoir d'où vient ce 4 ? Cette page donne la règle, les seuils et un exemple complet. L'échelle date du 27 décembre 2026.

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

### 1. On relève les mesures

Chaque rôle a ses propres tests, les mêmes pour tous les modèles. Ils viennent tous d'organismes indépendants. Un chiffre publié par l'éditeur du modèle n'entre jamais dans une note.

Une note vaut à l'**effort conseillé** par la fiche pour ce rôle. L'effort est le réglage de réflexion du modèle, par exemple `medium`, `high` ou `max`. Si le test n'existe pas à cet effort :

- **mesuré au-dessous et au-dessus :** Takt estime la valeur entre les deux ;
- **mesuré d'un seul côté :** Takt prend l'effort le plus proche, et la confiance baisse ;
- **effort unique, ou non précisé par la source :** Takt prend le chiffre publié.

### 2. Un calcul en fait une note

Il y a deux façons de calculer, selon le rôle.

- **Une mesure principale** (Bâtisseurs, Architectes UI & Systèmes, Chirurgiens, Joker). Des seuils fixes donnent une note de 1 à 4. Dans deux rôles, d'autres tests peuvent ajouter ou retirer un point, sans dépasser 4.
- **Une moyenne** (Lead, Data & Éclaireurs, Auditeurs). Chaque mesure est convertie en **niveau**, une position sur l'échelle de notes : 2,5 est la limite entre 2 et 3, et 3,5 la limite entre 3 et 4. La note est la moyenne des niveaux, arrondie, avec 4 au maximum.

### 3. Le 5 se mérite à part

Un 5 demande trois choses : avoir déjà le niveau d'un 4 sans bonus, être tout près du meilleur modèle, et le confirmer par une seconde mesure. Un nouveau modèle plus fort peut donc faire passer un 5 à 4, mais jamais à 3.

### 4. La trace

La justification, dans la fiche du modèle, cite les mesures, l'effort et la raison de la note. Aucune note n'est fixée à la main : toutes sortent du même calcul.

## Les règles à connaître

- **Le prix ne compte qu'en Data & Éclaireurs**, pour moitié : lire beaucoup est la tâche même de ce rôle. Partout ailleurs, le prix, la vitesse et les conditions d'accès sont affichés dans la fiche, hors de la note.
- **Un incident isolé n'est pas un malus.** Il devient une alerte dans la fiche. Seuls les malus écrits dans les grilles ci-dessous retirent un point.
- **Rien n'est compté deux fois.** GPT-6.2 Sol, GPT-6.1 Terra et GPT-6 Luna s'arrêtent parfois avant la fin. Le test des Bâtisseurs se passe dans Codex et subit déjà ces arrêts : il n'y a donc pas de malus en plus. L'avertissement reste dans leurs fiches.
- **Mesure principale absente en Bâtisseurs ou en Architectes UI & Systèmes :** 3 au maximum, d'après le second test du rôle. En Data & Éclaireurs, c'est aussi 3 au maximum si le prix manque.
- **Même version de test pour tous.** Quand un test change de version, les seuils sont revus pour tous les modèles à la fois.

## Ce que disent les mentions à côté d'une note

### La confiance

Elle dit si la preuve est solide, pas si le modèle est bon.

| Confiance | Quand |
| --- | --- |
| **Forte** | Au moins deux mesures, à l'effort conseillé ou sans effort précisé, qui vont dans le même sens, loin d'un seuil |
| **Moyenne** | Une mesure faite à un autre effort, un cas limite, un malus de bruit ou des mesures en désaccord de plus de 1,5 niveau |
| **Faible** | Une seule mesure, ou toutes les mesures faites à un autre effort |

### « Limite avec »

Aucun test n'est exact au point près. Takt fait varier chaque mesure de sa marge d'erreur, une à la fois, vers le haut et vers le bas. Si la note change, la fiche affiche l'autre note possible, par exemple « Limite avec 4 ».

| Mesure | Marge retenue |
| --- | --- |
| Intelligence Index | 1 point |
| Arena, suivi des consignes | 1,5 point |
| Arena, tâches réussies | 3 points |
| Coding Agent Index | 1,5 point |
| Code Arena WebDev | 18 Elo |
| Vibe Code Bench, FrontierCode-AA, HLE-Diamond | 2 points |
| CWE-bench v2 | 5 points |
| SWE-bench Multimodal, Terminal-Bench-Science | 4 points |
| SWE-Atlas-QnA, MacroscopeBench | 3 points |
| Kodus, Ironbee | 6 points |

### « n.m. », non mesuré

Aucun test du rôle ne couvre le modèle : Takt affiche « n.m. » au lieu d'une note. Un prix seul ne suffit pas non plus. Pour ses classements, Takt compte alors 3, ou 2 en Auditeurs : **un modèle jamais testé en relecture ne relit pas**. Quatre cases sont dans ce cas : Gemini 4 Carbon, Muse Wonder Full 1.0 et Gemini Helium en Auditeurs, Qwen4 Max en Data & Éclaireurs.

## Les 7 grilles

« AA » désigne Artificial Analysis, un organisme de mesure indépendant. Pour le suivi des consignes et les tâches réussies, le score publié par Arena est multiplié ici par 100.

### Lead

La note est la moyenne de deux niveaux. Le premier test mesure le raisonnement général, le second le respect des consignes pendant de vraies sessions.

| Mesure | 2 dès | 3 dès | 4 dès |
| --- | --- | --- | --- |
| AA Intelligence Index v5.1.1 | 29 | 41 | 53 |
| Arena, suivi des consignes | −0,5 | 5,75 | 12 |

**Pour un 5 :** les deux mesures, et une moyenne à 0,25 du premier.

### Bâtisseurs

**Mesure principale :** AA Coding Agent Index v2.1. Il fait travailler le modèle dans un vrai outil de code et combine FrontierCode-AA, Terminal-Bench et SWE-Atlas.

| 4 | 3 | 2 | 1 |
| --- | --- | --- | --- |
| 52 ou plus | 46 à moins de 52 | 38 à moins de 46 | moins de 38 |

**Pour un 5 :** être à 1,5 point du premier, et avoir au moins 13 en tâches réussies sur Arena.

Sans mesure principale, les tâches réussies sur Arena donnent 2 dès −3, puis 3 dès 5.

### Architectes UI & Systèmes

**Mesure principale :** Code Arena WebDev. Des personnes votent à l'aveugle entre des interfaces générées. Le résultat est un score Elo, comme aux échecs. Ce test ne couvre pas la partie « systèmes ».

| 4 | 3 | 2 | 1 |
| --- | --- | --- | --- |
| 1800 ou plus | 1720 à moins de 1800 | 1650 à moins de 1720 | moins de 1650 |

**+1 :** 80 % ou plus sur Vibe Code Bench v1.1.1. **−1 :** moins de 70 % sur ce même test.

**Pour un 5 :** être à 18 points Elo du premier, et avoir au moins 80 % sur Vibe Code Bench.

Sans mesure principale, Vibe Code Bench donne 2 dès 66 %, puis 3 dès 72 %.

### Chirurgiens

**Mesure principale :** FrontierCode-AA 2.0, la part de correctifs jugés acceptables dans un dépôt existant.

| 4 | 3 | 2 | 1 |
| --- | --- | --- | --- |
| 44 % ou plus | 35 à moins de 44 % | 25 à moins de 35 % | moins de 25 % |

**+1 :** 70 % ou plus sur CWE-bench v2 (failles de sécurité), ou 65 % ou plus sur SWE-bench Multimodal (bugs montrés par des captures d'écran). Les deux ensemble ne donnent qu'un point.

**−1 :** moins de 45 % sur SWE-bench Multimodal.

**Pour un 5 :** être à 2 points du premier, et avoir au moins 70 % sur CWE-bench v2.

### Data & Éclaireurs

La note est la moyenne de deux niveaux. SWE-Atlas-QnA (AA) pose des questions sur un dépôt de code : il dit si le modèle comprend ce qu'il lit. Le prix compte pour l'autre moitié.

| Mesure | 2 dès | 3 dès | 4 dès |
| --- | --- | --- | --- |
| SWE-Atlas-QnA | 35 % | 45 % | 55 % |
| Prix d'entrée, par million de tokens | 8 $ ou moins | 4 $ ou moins | 1,50 $ ou moins |

Les tokens sont les morceaux de texte que lit le modèle. Entre deux prix de la grille, le calcul est logarithmique : c'est le rapport entre les prix qui compte, pas leur différence. À 0,30 $, le niveau atteint 4,5. Au-delà de 8 $, il reste à 1,5.

**Pour un 5 :** les deux mesures, et une moyenne à 0,25 du premier.

### Joker

**Mesure principale :** Terminal-Bench-Science 0.1, mesuré par AA. Ce sont des problèmes scientifiques difficiles, à résoudre avec des outils.

| 4 | 3 | 2 | 1 |
| --- | --- | --- | --- |
| 65 % ou plus | 50 à moins de 65 % | 30 à moins de 50 % | moins de 30 % |

**Pour un 5 :** être à 4 points du premier, et avoir au moins 60 % sur HLE-Diamond, un second test difficile.

La note du Joker juge seulement sa capacité à sortir d'une impasse. La lecture de très grands contextes est un filtre séparé, décrit plus bas.

### Auditeurs

La note est la moyenne des niveaux disponibles, sur trois tests de relecture de code. Le score F2 donne plus de poids aux bugs trouvés qu'aux fausses alertes.

| Mesure (F2) | 2 dès | 3 dès | 4 dès |
| --- | --- | --- | --- |
| Kodus Code Review Bench, mode Balanced | 5 | 24,5 | 44 |
| MacroscopeBench | 57 | 65 | 73 |
| Ironbee | 44 | 56 | 68 |

**−1 pour le bruit :** moins de 40 % de remarques justes sur de vraies pull requests (PR, demandes de fusion de code), constaté par CodeRabbit et par Qodex. Seul GPT-6.2 Sol est concerné, avec 27,5 % et 12,7 %.

**Pour un 5 :** au moins deux tests, et une moyenne à 0,25 du premier.

## Un exemple calculé : GPT-6.1 Terra

Voici comment les 7 notes de Terra sont obtenues.

| Rôle | Mesures lues | Calcul | Note |
| --- | --- | --- | --- |
| Lead | 33,7 à l'Intelligence Index et 7,8 en suivi des consignes, à `medium` | Niveaux 1,89 et 2,83, moyenne 2,36 | **2** |
| Bâtisseurs | 48,6 au Coding Agent Index, à `max` | Entre 46 et 52 | **3** |
| Architectes UI & Systèmes | 1694 Elo à `max` ; 75,52 % sur Vibe Code Bench | Entre 1650 et 1720 ; ni bonus ni malus | **2** |
| Chirurgiens | 36,9 % à `xhigh` ; 60,0 % sur CWE-bench v2, à `high` | Entre 35 et 44 % ; pas de bonus | **3** |
| Data & Éclaireurs | 54,0 % sur SWE-Atlas-QnA, à `max` ; 1 $ | Niveaux 3,40 et 3,75, moyenne 3,58 | **4** |
| Joker | 58,1 % à `max` | Entre 50 et 65 % | **3** |
| Auditeurs | F2 de 77,8 sur MacroscopeBench, à `high` | Niveau 4,10 | **4** |

- **Un effort différent.** En Bâtisseurs, la fiche conseille `medium`, mais l'index n'est publié qu'à `max`. Takt prend ce chiffre et la confiance baisse à « moyenne ».
- **Deux cas limites.** En Chirurgiens, 2 points de moins sur FrontierCode-AA donneraient 2. En Data & Éclaireurs, 3 points de moins en lecture de code donneraient 3.
- **Une confiance faible.** En Auditeurs, un seul des trois tests couvre Terra. Un 5 n'est donc pas possible.
- **Une note liée à un effort.** En Joker, le 3 ne vaut qu'à `max`. À `xhigh`, Terra tombe à 41,9 %, ce qui donnerait 2.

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

- **Quatorze modèles en revue croisée, six en observation.** Les fiches de Gemini 4 Carbon, GPT-6.1 Terra, Claude Fable 5.2, Kimi K3.1 Pro, Grok 4.7, Qwen4 Max, Gemini 4 Neon, GPT-6.2 Sol, GPT-6 Luna, Claude Haiku 5.5, Claude Opus 5.5, Muse Wonder Full 1.0, Claude Sonnet 5.5 et Gemini 4 Hydrogen ont été confrontées à un dossier de recherche. Elles portent le badge « Revue croisée ». Les six autres sont « En observation » : leurs notes suivent le même calcul, mais leur fiche n'a pas encore eu cette revue. Elles restent provisoires.
- **Des seuils réglés sur ces mêmes modèles.** Les seuils ont été choisis en regardant les modèles qu'ils notent. Un bon accord entre les grilles et les notes ne prouve donc pas que l'échelle est juste. Aucun contrôle indépendant n'a encore eu lieu.
- **Pas de test direct pour le Lead.** Aucun test commun ne mesure la capacité à diriger d'autres agents. Le raisonnement et le suivi des consignes s'en approchent seulement.
- **La partie « systèmes » n'est pas mesurée** en Architectes UI & Systèmes : la note juge surtout la création d'interfaces.
- **Le prix en Data & Éclaireurs est un choix.** Il est logique de compter le coût quand la tâche est de lire beaucoup. Mais rien ne prouve que cette moitié de la note prédise de meilleurs résultats.
- **Des mesures manquent.** Seuls Claude Opus 5.5 et Claude Sonnet 5.5 sont couverts par tous les tests, et plusieurs chiffres n'existent qu'à `max` ou `xhigh`, un effort que la fiche ne conseille pas toujours. La confiance baisse alors.
- **Des notes sensibles.** Retirer une source peut changer certaines notes, parfois de plus d'un point. Les mentions « Limite avec » et la confiance signalent les cas les plus fragiles.
- **L'outil compte aussi.** Un même modèle peut obtenir des scores différents d'un outil de code à l'autre. La note vaut pour l'outil dans lequel il a été testé.

Pour vérifier une note, ouvrez la fiche du modèle dans le Répertoire : la justification est écrite à côté de chaque note.
