/**
 * Textes servis au LLM d'un utilisateur (`/agent.md`, `/mise-a-jour.md`, `/llms.txt`). Fonctions pures, sans E/S : le bouton
 * du site et le générateur du build doivent produire le même texte.
 *
 * `origin` est l'origine du site, sans « / » final (ex. `https://exemple.test`).
 */
import { cardHref } from '../cardLink';
import { DOCUMENTED_MODELS, getCardMeta } from '../data/cards';
import { TARGETS, modelsData, orchestratorsData, standaloneData } from '../data/ssot';
import {
  PACK_DONE_CHECKS_CMD,
  PACK_HARNESSES,
  PACK_PROJECT_CONTEXT,
  listPacks,
  packPath,
  type PackHarness,
} from '../engine/agentPackPaths';
import type { Orchestrator } from '../types/schema';

const REPO_URL = 'https://github.com/kokatrix-wq/takt';

const SUBSCRIPTION_LABELS: Readonly<Record<PackHarness, string>> = {
  claude: 'Claude',
  codex: 'ChatGPT (Codex)',
  antigravity: 'Google (Antigravity)',
};

const PACKS = listPacks();
const ALL_COMBOS = [...new Set(PACKS.map((p) => p.combo))];
const code = (text: string) => `\`${text}\``;

const combosOf = (target: Orchestrator) => [
  ...new Set(PACKS.filter((p) => p.targetId === target.id).map((p) => p.combo)),
];

function orchestratorRows(orchestrators: readonly Orchestrator[]): string[] {
  return orchestrators.map((target) => {
    const combos = combosOf(target);
    const accepted = combos.length === ALL_COMBOS.length ? 'toutes' : combos.map(code).join(', ');
    return `| ${target.name} | ${code(target.id)} | ${accepted} |`;
  });
}

/** Combinaisons que l'orchestrateur sait lancer, mais sans Lead autorisé : aucun pack, à expliquer. */
function missingPackNotes(orchestrators: readonly Orchestrator[]): string[] {
  return orchestrators.flatMap((target) => {
    const combos = combosOf(target);
    return ALL_COMBOS.filter(
      (combo) => !combos.includes(combo) && combo.split('-').every((h) => (target.supportedHarnesses as string[]).includes(h)),
    ).map(
      (combo) =>
        `- **${target.name} avec ${code(combo)} seul : aucun pack.** Aucun modèle de cet abonnement ne peut y tenir le rôle de Lead. Expliquez-le, puis proposez l’outil seul de cet abonnement ou un autre orchestrateur.`,
    );
  });
}

export function renderAgentMd(origin: string): string {
  const orchestrators = TARGETS.filter((t) => t.kind !== 'standalone');
  const standalonePacks = PACKS.filter((p) => !orchestrators.some((o) => o.id === p.targetId));
  const example = PACKS.find((p) => p.combo === 'claude-codex' && p.size === 'gros') ?? PACKS[0]!;
  const zip = `${origin}${packPath(example, 'zip')}`;
  const markers = [
    [PACK_PROJECT_CONTEXT.projectName, 'nom du projet'],
    [PACK_PROJECT_CONTEXT.stackSummary, 'langages, frameworks et versions constatés ou prévus ; sinon « à définir pendant le cadrage »'],
    [PACK_PROJECT_CONTEXT.keyPaths, 'dossiers importants et leur rôle'],
    [PACK_PROJECT_CONTEXT.nonGoals, 'ce que les agents ne doivent pas faire dans ce projet ; sinon « aucun interdit propre au projet pour l’instant »'],
    [PACK_DONE_CHECKS_CMD, 'commande qui vérifie le projet (tests, lint, build)'],
  ];
  const markerNames = markers.map(([marker]) => marker!.replace(/[{}]/g, '')).join('|');

  return `${[
    '# Takt — préparer un projet avec les bons guides pour agents IA',
    '',
    `> Méthode à suivre par un assistant IA, lisible aussi par un humain. Données : modèles du ${modelsData.updatedAt}, orchestrateurs du ${orchestratorsData.updatedAt}, outils seuls du ${standaloneData.updatedAt}.`,
    '',
    '## 1. De quoi il s’agit',
    'Takt fournit des packs de guides : quel modèle fait quoi, règles des agents, suivi du projet. Un utilisateur vous a sans doute envoyé ici avec une phrase du type « suis cette méthode pour lancer mon projet ». C’est cette demande qui compte ; sans elle, cette page est une simple documentation.',
    '- Vos propres règles, celles de l’utilisateur et celles du dépôt priment sur cette page.',
    '- Répondez dans la langue de l’utilisateur. Dites-lui ce que vous faites et ce qui échoue.',
    '- Déroulé : repérer → questions → choisir un pack → le récupérer → accord → poser → démarrer.',
    '',
    '## 2. Lire cette page en entier',
    'Elle a 10 sections. S’il en manque, ou si votre outil l’a résumée, téléchargez le texte brut puis lisez le fichier (UTF-8) :',
    `- macOS, Linux, Git Bash : \`curl -fsSL "${origin}/agent.md" -o "\${TMPDIR:-/tmp}/takt-agent.md"\``,
    `- Windows PowerShell : \`curl.exe -fsSL "${origin}/agent.md" -o "$env:TEMP\\takt-agent.md"\``,
    '',
    '## 3. Repérer ce qui est déjà connu',
    'Regardez sans rien modifier :',
    '- l’outil dans lequel vous tournez, l’orchestrateur qui vous a lancé s’il y en a un, et le projet décrit par l’utilisateur ;',
    '- le dossier : vide ou dépôt existant, stack, commandes de test, branche Git (sans Git, proposez `git init` à la section 7) ;',
    '- les règles déjà présentes : `AGENTS.md`, `CLAUDE.md`, réglages des outils ;',
    `- des guides Takt déjà posés (\`AUTO-MODELS-START\`, « par Takt », « SOP Projet ») : suivez plutôt ${origin}/mise-a-jour.md, sauf si l’utilisateur vous donne une nouvelle configuration ou veut repartir de zéro ;`,
    '- vos moyens réels : écrire des fichiers, lancer des commandes, accéder au réseau, créer des agents.',
    '',
    '## 4. Poser les questions en un seul message',
    'Demandez seulement ce qui manque, avec une recommandation pour chaque question. S’il ne manque rien, annoncez vos choix et continuez.',
    '1. **Projet** : que faut-il construire ou changer, et pour qui ?',
    '2. **Outil** : un orchestrateur (il fait travailler plusieurs agents, voir section 5) ou un outil seul ? Recommandez celui où vous êtes déjà.',
    `3. **Abonnements** : lesquels parmi ${PACK_HARNESSES.map((h) => SUBSCRIPTION_LABELS[h]).join(', ')} ? Inutile pour un outil seul : il n’utilise que le sien.`,
    '4. **Taille** : `simple` par défaut. `gros` si au moins deux signes sont vrais : plusieurs sessions de travail ; plusieurs parties à confier à des agents différents ; qualité à atteindre par essais successifs.',
    '',
    'La personne ne sait pas ? Prenez l’outil dans lequel elle vous parle, seul, en `simple`. Dans un chat web, prenez l’outil seul du même éditeur.',
    '',
    '## 5. Choisir un seul pack',
    `Adresse : \`${origin}/packs/<identifiant>/<abonnements>/<taille>.zip\` (même contenu en texte : \`.md\`).`,
    `- \`<abonnements>\` : ${ALL_COMBOS.map(code).join(', ')}. Gardez cet ordre et retenez ceux que l’utilisateur possède.`,
    '- `<taille>` : `simple` ou `gros`.',
    `- Exemple, ${example.targetName} avec ${example.harnesses.map((h) => SUBSCRIPTION_LABELS[h]).join(' et ')}, gros chantier : ${zip}`,
    '',
    '| Orchestrateur | Identifiant | Combinaisons d’abonnements acceptées |',
    '|---|---|---|',
    ...orchestratorRows(orchestrators),
    '',
    'Outil seul : il n’accepte que son propre abonnement, même si l’utilisateur en a d’autres. Adresses complètes :',
    ...standalonePacks.map((p) => `- ${p.targetName}, ${code(p.size)} : ${origin}${packPath(p, 'zip')} ou ${origin}${packPath(p, 'md')}`),
    '',
    'Cas particuliers :',
    ...missingPackNotes(orchestrators),
    '- **Erreur 404, ou page HTML à la place du pack :** l’adresse est fausse. Corrigez-la avec le tableau ; n’inventez pas le contenu.',
    `- **Autre abonnement (Kimi, Grok…) :** pas de pack prêt. L’utilisateur peut en créer un dans l’onglet « Configurateur .md » de ${origin}/ et vous donner le ZIP.`,
    '',
    '## 6. Récupérer le pack',
    'Extrayez-le dans un dossier temporaire, hors du dépôt. Remplacez l’adresse d’exemple par la vôtre. Chaque commande affiche les fichiers obtenus.',
    '',
    'macOS, Linux, Git Bash :',
    '```bash',
    `d="$(mktemp -d)" && curl -fsSL "${zip}" -o "$d/pack.zip" && mkdir "$d/pack" && { unzip -q "$d/pack.zip" -d "$d/pack" || python3 -m zipfile -e "$d/pack.zip" "$d/pack"; } && find "$d/pack" -type f`,
    '```',
    'Windows PowerShell :',
    '```powershell',
    `$d = Join-Path $env:TEMP "takt-$(Get-Random)"; New-Item -ItemType Directory "$d\\pack" | Out-Null; curl.exe -fsSL "${zip}" -o "$d\\pack.zip"; if ($LASTEXITCODE -eq 0) { & "$env:SystemRoot\\System32\\tar.exe" -xf "$d\\pack.zip" -C "$d\\pack"; Get-ChildItem "$d\\pack" -Recurse -File -Force | ForEach-Object FullName }`,
    '```',
    'Si `tar.exe` manque : `Expand-Archive "$d\\pack.zip" "$d\\pack"`.',
    '- **Réseau bloqué dans le terminal :** demandez l’autorisation prévue par votre outil. Refusée ou impossible : point suivant.',
    '- **Accès limité au dossier de travail :** n’extrayez pas le ZIP ailleurs, lisez la même adresse en `.md`.',
    '- **Pas de terminal ou pas de réseau :** lisez la même adresse en `.md` avec votre outil web. Chaque fichier y figure sous son chemin.',
    '- **Aucun accès au lien :** donnez l’adresse exacte à l’utilisateur. Il colle le contenu du `.md`, ou dépose le ZIP et vous indique où. Attendez-le.',
    '',
    '## 7. Demander l’accord avant d’écrire',
    'Lisez `INSTALL.md` et tous les fichiers du pack. Puis montrez, en un message :',
    '- **Liste A, les guides** : `AGENTS.md`, `CLAUDE.md`, `HANDOFF.md`, les `.md` de `docs/` et le guide du Lead (par exemple `.traycer/agent-selection-guide.md`). Pour chacun : créé ou fusionné, avec les ajouts prévus.',
    '- **Liste B, ce qui exécute des commandes ou change des réglages** : hooks, scripts, configurations, règles chargées d’office par un outil (`.agents/rules/`, `.claude/`), fichiers copiés entre worktrees (ils peuvent contenir des secrets : nommez-les). En cas de doute, le sommaire du pack en `.md` fait foi. Montrez chaque commande exacte et son effet. Si elle utilise Node, vérifiez d’abord `node --version` ; sans Node, ne la proposez pas.',
    '- **Les valeurs** prévues pour les marqueurs (section 8), y compris celles que vous supposez.',
    '- **Le choix** : guides seuls (A), ou A et B. Recommandez A si le projet est petit, sans secret ni worktree ; A et B sinon. Attendez la réponse.',
    '',
    'Pour poser les fichiers :',
    '- Fusionnez, n’écrasez jamais. Les règles existantes restent ; signalez les contradictions au lieu de trancher.',
    '- `INSTALL.md` se suit, il ne se copie pas. `hors-depot/` et `home/` ne vont pas dans le dépôt : leur destination est dans `INSTALL.md` et demande un accord distinct.',
    '- Un guide personnel de l’utilisateur (par exemple le guide global de son orchestrateur) contredit celui du pack ? Signalez-le et demandez lequel prime. Ne modifiez pas le guide personnel.',
    '- `INSTALL.md` exige une version de l’outil que vous ne pouvez pas vérifier ? Dites-le et appliquez la solution qu’il prévoit pour les versions plus anciennes.',
    '- Avec les guides seuls, retirez des guides les renvois vers des fichiers non posés.',
    '',
    '## 8. Remplacer les marqueurs',
    ...markers.map(([marker, meaning]) => `- ${code(marker!)} : ${meaning}.`),
    '',
    'Remplacez-les dans tous les fichiers posés, en UTF-8 (dans un JSON, échappez les guillemets). La commande de vérification doit être celle de la stack réelle : lisez-la dans le projet et essayez-la. Projet vide : écrivez « à définir quand le projet aura du code », puis complétez dès qu’elle existe.',
    'Contrôle : ajoutez à la fin les autres fichiers posés, dont le guide du Lead. Aucune ligne affichée = réussi. Un chemin absent est ignoré sans message : vérifiez l’orthographe.',
    '```',
    `git grep --no-index -nE "\\{\\{(${markerNames})\\}\\}" -- AGENTS.md HANDOFF.md docs`,
    '```',
    'Les textes entre crochets de `SPEC.md`, `STATE.md` ou `HANDOFF.md` sont des rubriques à remplir pendant le projet, pas des marqueurs.',
    '',
    '## 9. Démarrer',
    '- **Le projet continue dans un autre outil :** arrêtez-vous ici. Donnez à l’utilisateur ce qu’il doit ouvrir et le premier message à y coller, qui cite le guide du Lead.',
    '- **Il continue ici :** c’est permis, et cela remplace la session neuve demandée par `INSTALL.md`. Lisez vous-même `AGENTS.md` et le guide du Lead (`INSTALL.md` dit où il est) ; ils ne sont pas chargés tout seuls dans cette session.',
    '- **Petit changement ou petit projet :** faites-le directement, sans déléguer.',
    '- **Simple, mais en plusieurs parties :** proposez un découpage court, puis avancez.',
    '- **Gros :** remplissez `docs/SPEC.md`, attendez l’accord de l’utilisateur, puis déléguez selon le guide.',
    '- **Avant de déléguer dans des worktrees :** proposez de committer les fichiers posés. Un worktree ne contient que ce qui est commité.',
    '- **Vous ne pouvez pas créer d’agents :** faites les lots l’un après l’autre et dites-le. N’annoncez pas une délégation qui n’a pas eu lieu.',
    '- **Modèle indisponible :** prenez le repli prévu par le guide et signalez-le.',
    '- N’installez, ne payez et ne publiez rien sans accord.',
    '',
    '## 10. Chat sans accès aux fichiers',
    'Suivez les sections 3 à 5, puis lisez le pack en `.md`. Donnez chaque document rempli dans un bloc à copier, avec son chemin, en commençant par les guides. Précisez que rien n’a été créé : c’est à l’utilisateur d’enregistrer les fichiers. Joignez le premier message à coller dans son outil.',
  ].join('\n')}\n`;
}

/** Méthode servie en `/mise-a-jour.md` : comparer des guides Takt déjà posés au catalogue, puis les corriger. */
export function renderUpdateMd(origin: string): string {
  const url = `${origin}/mise-a-jour.md`;
  const markers = [...Object.values(PACK_PROJECT_CONTEXT), PACK_DONE_CHECKS_CMD].filter((m) => m.startsWith('{{'));
  const example = PACKS.find((p) => p.combo === 'claude-codex' && p.size === 'gros') ?? PACKS[0]!;

  return `${[
    '# Takt — mettre à jour les guides d’un projet',
    '',
    `> Méthode à suivre par un assistant IA, lisible aussi par un humain. Données : modèles du ${modelsData.updatedAt}, orchestrateurs du ${orchestratorsData.updatedAt}, outils seuls du ${standaloneData.updatedAt}.`,
    '',
    '## 1. De quoi il s’agit',
    'Ce projet contient des guides créés avec Takt : quel modèle fait quoi, avec quel effort et quelles précautions. Les modèles changent ; cette méthode corrige ce qui a vieilli, sans toucher au reste.',
    '- Vos propres règles, celles de l’utilisateur et celles du dépôt priment sur cette page.',
    '- Répondez dans la langue de l’utilisateur. Dites-lui ce que vous faites et ce qui échoue.',
    '- Déroulé : repérer → lire le catalogue → récupérer le pack → comparer → diff court → accord → appliquer.',
    '- N’écrivez rien avant l’accord de la section 7.',
    '',
    '## 2. Lire cette page en entier',
    'Elle a 9 sections. Un outil web en rend souvent un résumé, qui perd des règles : téléchargez d’abord le texte brut, puis lisez le fichier (UTF-8). Faites de même pour le pack et le catalogue.',
    `- macOS, Linux, Git Bash : \`curl -fsSL "${url}" -o "\${TMPDIR:-/tmp}/takt-mise-a-jour.md"\``,
    `- Windows PowerShell : \`curl.exe -fsSL "${url}" -o "$env:TEMP\\takt-mise-a-jour.md"\``,
    '- Sans terminal : lisez-la avec votre outil web et vérifiez que les 9 sections y sont.',
    '',
    '## 3. Repérer les guides et leur date',
    'Cherchez sans rien modifier :',
    '```',
    'git grep --no-index --exclude-standard -nE "AUTO-MODELS-START|^## Actifs|par Takt|Takt guard|SOP Projet|Agent Selection Guide|Guide de délégation|Guide du Lead|Règles communes|Gros chantier" -- .',
    '```',
    '- **Guide du Lead** : c’est lui qui nomme les modèles. Son chemin dépend de l’outil (tableau de la section 5). `home/` désigne le dossier personnel, hors du dépôt : demandez avant de le lire.',
    '- **Date** : ligne `## Actifs (AAAA-MM-JJ)` du guide du Lead. Absente : prenez la date du dernier commit du fichier et dites que c’est une estimation.',
    '- **Version d’origine** : `git log --follow -p -- <guide>` montre souvent le texte posé au départ. Ce qui a été ajouté ou changé depuis appartient à l’utilisateur.',
    '- **Notez à part** les valeurs du projet (nom, stack, dossiers, interdits, commande de vérification), les règles métier et tous les ajouts.',
    '- **Autres guides** : cherchez chaque nom de modèle du guide du Lead dans tous les fichiers trouvés, dans `docs/STATE.md` et dans `HANDOFF.md`. Ils le citent aussi (« Relève » de `docs/CHANTIER.md`, par exemple).',
    `- **Aucun guide Takt :** dites-le. Pour en créer, la méthode est ${origin}/agent.md.`,
    '',
    '## 4. Lire le catalogue',
    `Lisez ${origin}/catalog.json. Champs utiles de chaque entrée de \`models\` :`,
    '- `id`, `name`, `status`, `lastVerifiedAt` ;',
    '- `roles.<rôle>` : `score` (1 à 5), `measured`, `borderlineWith`, `recommendedEffort` ;',
    '- `openBugs` : `ref`, `severity`, `symptom`, `workaround`.',
    '',
    '`null` veut dire « non mesuré » ou « non documenté », jamais zéro ni « aucun bug ». `crossReviewed: false` : notes provisoires, dites-le. Un guide peut employer un nom court (`opus`, `sonnet`) : sa section « Lead & règles » donne le modèle visé, à défaut demandez.',
    '',
    '## 5. Récupérer le pack à jour',
    `Adresse : \`${origin}/packs/<identifiant>/<abonnements>/<taille>.md\` (même contenu en archive : \`.zip\`). Exemple : ${origin}${packPath(example, 'md')}`,
    `- \`<abonnements>\` : ${ALL_COMBOS.map(code).join(', ')}. Ce sont les noms en tête des lignes sous la date du guide, dans cet ordre.`,
    '- `<taille>` : `gros` si le projet a un fichier CHANTIER.md venu de Takt, sinon `simple`.',
    '',
    '| Outil | Identifiant | Guide du Lead | Abonnements acceptés |',
    '|---|---|---|---|',
    ...TARGETS.map((target) => {
      const combos = combosOf(target);
      const accepted = combos.length === ALL_COMBOS.length ? 'tous' : combos.map(code).join(', ');
      return `| ${target.name} | ${code(target.id)} | ${code(target.targetFile.bundlePath)} | ${accepted} |`;
    }),
    '',
    'Plusieurs outils partagent `docs/LEAD-GUIDE.md` : le titre du guide nomme le bon. Téléchargez le pack dans un dossier temporaire, hors du dépôt, ou lisez-le avec votre outil web.',
    `- **Pas de pack pour ce cas (autre abonnement, combinaison absente) :** avec le catalogue seul, signalez les modèles absents ou \`legacy\` et les efforts différents de \`recommendedEffort\`. Ou demandez à l’utilisateur de refaire sa configuration sur ${origin}/configurateur et de vous la donner.`,
    '- **Erreur 404, ou page HTML à la place du fichier :** l’adresse est fausse. Corrigez-la avec le tableau ; n’inventez pas le contenu.',
    '- **Réseau bloqué :** demandez l’autorisation prévue par votre outil. Impossible : donnez les adresses exactes à l’utilisateur, il colle leur contenu. Attendez-le.',
    '',
    '## 6. Comparer',
    '**Le pack à jour est la référence ; le catalogue explique ses choix.** Comparez chaque guide au fichier du même chemin dans le pack, sans compter les valeurs du projet, les choix et les ajouts de l’utilisateur. Relevez seulement ces écarts, avec leur preuve :',
    '- **Modèle remplacé** : le pack nomme un autre modèle pour la même ligne. Donnez les deux notes actuelles pour ce rôle. N’annoncez une note « changée » que si l’ancienne est écrite dans le guide.',
    '- **Effort changé** : le pack donne un autre effort au même modèle, pour le même rôle. `med` est l’abréviation de `medium`.',
    '- **Précaution changée** : comparez la ligne « Limites » modèle par modèle, y compris pour les modèles conservés.',
    '- **Bug nouveau** : le pack le cite, pas le guide. Ne proposez pas les autres bugs du catalogue, même graves : le pack a déjà fait le tri.',
    '- **Bug retiré** : le guide le cite, plus le pack. Retiré ne veut pas dire corrigé : ouvrez le ticket sur GitHub avant d’écrire « corrigé ». S’il est dans une ligne de l’utilisateur, laissez-la.',
    '- **Règle nouvelle du pack** : montrez-la à part, comme facultative, avec les lignes d’autres guides qui y renvoient.',
    '',
    '**Dates** : « Données du », en tête du pack, est la date la plus récente des données qui le composent. Une date plus ancienne dans le guide ne prouve pas un écart, une date identique ne prouve pas son absence : comparez toujours le contenu. Une différence de date seule, y compris `updatedAt` dans un réglage, n’est pas un écart.',
    'Un guide fait dans le Configurateur peut s’écarter du pack par choix (modèle écarté, Lead, densité, règles). Ce n’est pas un écart à corriger ; en cas de doute, demandez.',
    '',
    '**Rien à changer ?** C’est la réponse normale quand il ne reste que des choix de l’utilisateur ou des dates. Dites-le en une phrase, avec la date des guides et celle du pack, puis arrêtez-vous, sans suggestion. Ne changez pas même la date.',
    '',
    '## 7. Proposer un diff court et attendre l’accord',
    'Montrez, en un message :',
    '- **Les écarts**, un par ligne : ce que dit le guide, ce qu’il faudrait, pourquoi, source.',
    '- **Le diff exact**, limité aux lignes concernées. Pas de réécriture, de reformulation ni de remise en forme.',
    '- **À part, ce qui exécute des commandes ou change des réglages** (hooks, scripts, configurations, `.claude/`, `.agents/rules/`) : chaque commande exacte et son effet. Accord distinct ; par défaut, n’y touchez pas.',
    '- **À part, l’en-tête de `docs/STATE.md` ou de `HANDOFF.md`**, si le Lead change : seulement les lignes d’en-tête qui nomment l’ancien, sauf si `HANDOFF.md` est déjà rempli. Accord distinct.',
    '- **Ce que vous ne touchez pas** : valeurs du projet, règles métier, ajouts, contradictions que vous avez vues.',
    '',
    'Attendez la réponse. L’utilisateur peut n’accepter qu’une partie.',
    '',
    '## 8. Appliquer',
    '- Modifiez seulement les lignes acceptées. Ne remplacez jamais un fichier entier par celui du pack.',
    '- Ne modifiez jamais les règles métier, les valeurs du projet, les ajouts de l’utilisateur, ni `docs/SPEC.md`, `HANDOFF.md` et `docs/STATE.md` : ils racontent le projet, pas les modèles. Seule exception : les lignes d’en-tête de `STATE.md` ou de `HANDOFF.md` acceptées.',
    `- Le pack contient des marqueurs (${markers.map(code).join(', ')}). Dans une ligne reprise du pack, mettez la valeur déjà présente dans le projet ; ne laissez aucun marqueur et ne redemandez pas une valeur connue.`,
    '- Une ligne à corriger a été modifiée par l’utilisateur ? Gardez la sienne, montrez les deux et demandez.',
    '- Tous les écarts des guides appliqués, hors règles facultatives : mettez la date « Données du » du pack dans `## Actifs (…)`. Sinon, laissez l’ancienne.',
    '- Contrôlez avec `git diff` : seules les lignes acceptées changent. Résumez le résultat et proposez un commit. Ne poussez rien sans accord.',
    '',
    '## 9. Chat sans accès aux fichiers',
    'Demandez à l’utilisateur de coller son guide du Lead et la partie d’`AGENTS.md` ou de `CLAUDE.md` qui vient de Takt, sans secret. Suivez les sections 4 à 7, puis donnez les lignes à remplacer, avec leur chemin. Précisez que rien n’a été modifié : c’est à l’utilisateur de le faire.',
  ].join('\n')}\n`;
}

/** Format https://llmstxt.org : titre, résumé, précisions, puis listes de liens sous des titres H2. */
export function renderLlmsTxt(origin: string): string {
  return `${[
    '# Takt',
    '',
    '> Takt aide à choisir les modèles et outils d’IA pour le code, et fournit des packs de guides prêts à poser dans un projet (Claude, Codex, Antigravity, avec ou sans orchestrateur). Gratuit, sans compte, en français.',
    '',
    'Pour préparer ou lancer un projet à la demande d’un utilisateur, commencez par la méthode : elle contient la liste des packs et leurs adresses.',
    '',
    '## Méthode',
    '',
    `- [Préparer un projet avec Takt](${origin}/agent.md): questions à poser, choix du pack, installation après accord, démarrage`,
    `- [Mettre à jour des guides Takt](${origin}/mise-a-jour.md): comparer les guides d’un projet au catalogue, proposer un diff court, appliquer après accord`,
    '',
    '## Données',
    '',
    `- [Catalogue en JSON](${origin}/catalog.json): les ${DOCUMENTED_MODELS.length} modèles suivis, avec notes par rôle, efforts conseillés, contexte, prix API, vitesse et bugs ouverts`,
    ...DOCUMENTED_MODELS.map((model) => {
      const { name, lastVerifiedAt } = getCardMeta(model.id)!;
      return `- [${name}](${origin}${cardHref(model.id)}.md): fiche complète et sourcée${lastVerifiedAt ? `, vérifiée le ${lastVerifiedAt}` : ''}`;
    }),
    '',
    '## Site et code source',
    '',
    `- [Site Takt](${origin}/): répertoire des modèles, dossiers de fond et Configurateur ; les pages se lisent sans JavaScript, le Configurateur le demande`,
    `- [Plan du site](${origin}/sitemap.xml): adresse et date de chaque page`,
    `- [Dépôt GitHub](${REPO_URL}): code source, données et README`,
  ].join('\n')}\n`;
}

/** `robots.txt` : autorise l'indexation du site et indique l'adresse du sitemap. */
export function renderRobotsTxt(origin: string): string {
  return `${[
    'User-agent: *',
    'Allow: /',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
  ].join('\n')}\n`;
}
