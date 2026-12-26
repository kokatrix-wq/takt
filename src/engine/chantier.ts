/**
 * Documents du mode « Gros chantier » (`projectScale: 'large'`) : SOP commune, `docs/CHANTIER.md`,
 * `docs/SPEC.md`, `docs/STATE.md`. STATE.md remplace le gabarit de passation du mode `simple`.
 *
 * Chaque règle n'est chargée que par ceux qui s'en servent : la SOP par tous les agents, CHANTIER.md par
 * le Lead et les leads de chantier. `ctx` est le contexte projet **déjà assaini** par
 * `normalizeProjectContext` : ne jamais passer un contexte brut.
 */
import type { GeneratorConfig } from '../types/schema';
import { computeDocumentMetrics, sanitizeInlineLabel } from './analyzer';
import {
  CHANTIER_PATH,
  SPEC_PATH,
  STATE_PATH,
  TOOL_BRANCH_RULE,
  hasChantierLeads,
  leadGuideLocation,
  ofName,
  toolTexts,
  unusableLeadNote,
} from './chantierGuide';
import type { CompanionDocument, CompanionDocumentResult, ProjectContextInput } from './companion';
import {
  describeForbiddenLeadHarnesses,
  modelLabel,
  sanitizeDoneChecksCmd,
  toInlineCode,
  type CompiledGuideResult,
} from './compiler';

const join = (lines: readonly string[]) => `${lines.join('\n')}\n`;

/**
 * SOP lue par tous les agents (≤ 60 lignes, champs du contexte sur une ligne chacun).
 * `isolation` : libellé du mécanisme de worktree (phrase entière pour un outil seul), `null` si
 * l'isolation est désactivée.
 */
export function compileLargeSop(
  config: GeneratorConfig,
  compiled: CompiledGuideResult,
  ctx: ProjectContextInput,
  isolation: string | null,
): CompanionDocumentResult {
  const orch = compiled.orchestrator;
  const tool = toolTexts(orch);
  const leads = hasChantierLeads(orch);
  const fileName = ctx.sopTarget;
  const doneCmd = sanitizeDoneChecksCmd(config.customDoneChecksCmd).value;

  const lines: string[] = [
    `# ${ctx.projectName} — Règles communes (${fileName})`,
    `> Lu par tous les agents. Le choix des modèles (${toInlineCode(leadGuideLocation(orch))}) ne concerne que le Lead${leads ? ' et les leads de chantier' : ''}.`,
    '',
    '## 1. Ton rôle',
    `La première ligne du brief ${tool ? 'ou du message annonce' : 'qui t’a lancé annonce'} ton rôle :`,
    tool
      ? '- **« Worker »** → tu traites un lot ou une relecture. Ce fichier et ton brief suffisent ; ne crée pas d’agents.'
      : '- **« Worker »** → un agent te confie un lot. Ce fichier et ton brief suffisent ; ne crée pas d’agents.',
    ...(leads
      ? [
          `- **« Lead de chantier »** → un agent te confie un chantier. Lis ${toInlineCode(CHANTIER_PATH)} et pilote tes ${tool ? 'sous-agents' : 'workers'}.`,
        ]
      : []),
    `- **L’utilisateur te parle directement${tool ? ', sans cette annonce' : ''}** → tu es le **Lead**, seul pour tout le projet. Lis ${toInlineCode(CHANTIER_PATH)}, puis ${toInlineCode(STATE_PATH)} pour reprendre. Un petit changement : fais-le toi-même, sans ${tool ? 'déléguer' : 'orchestration'}.`,
    '- Lancé par un agent sans cette annonce : agis en Worker.',
    '',
    '## 2. Règles communes',
    '- **Trois états, à ne jamais confondre :** `socle` (structure et interfaces en place, contenu neutre) · `brut` (fonctionne, critères pas encore atteints) · `fini` (chaque critère d’acceptation vérifié, preuve à l’appui).',
    '- Annonce l’état réel. Livrer du `brut` est acceptable si tu le dis ; le présenter comme `fini` ne l’est pas.',
    '- Une preuve est un résultat observé (sortie de commande, capture, mesure, parcours exécuté). « Ça devrait marcher » n’en est pas une.',
    '- Vérifie comme l’utilisateur le rencontrera : ouvre l’interface, appelle l’API, lance la commande. Des tests verts ne prouvent pas la qualité perçue.',
    '- N’écris pas de test qui fige un comportement provisoire. Réutilise l’existant avant de créer.',
    '- N’invente pas une décision qui appartient à l’utilisateur (contenu définitif, identité, périmètre, dépense) : signale-la.',
    '- Pas de push, de déploiement ni d’action irréversible ou payante sans accord de l’utilisateur.',
    '',
    tool ? '## 3. Règles du sous-agent (Worker)' : '## 3. Règles du worker',
    '- Lis ton brief en entier, puis les fichiers qu’il cite. S’il est contradictoire ou irréalisable, dis-le avant de coder.',
    '- Modifie seulement les fichiers autorisés, sans refactoring hors périmètre. Contrat partagé à changer : demande à ton lead.',
    '- Lot plus gros que prévu : arrête-toi et propose un découpage, sans réduire la qualité.',
    ...(config.includeRetryLadder
      ? [
          '- **Retry (échec répété) :** au 1er échec, corrige à partir de la sortie brute ; au 2e sur la même erreur, arrête-toi et rends la main à ton lead.',
        ]
      : []),
    '- Bloqué, ou contexte proche de la saturation : rends la main à ton lead avec l’état exact.',
    '- Avant de rendre, compare ton résultat à chaque critère et corrige les écarts.',
    `- Rends : état (\`brut\` ou \`fini\`), fichiers modifiés, preuve par critère, écarts restants, branche et SHA \`HEAD\`, pistes invalidées. ${toInlineCode(STATE_PATH)} est tenu par le Lead seul : ne le modifie pas.`,
    '',
    '## 4. Stack & cartographie',
    `- **Stack :** ${ctx.stackSummary}`,
    `- **Répertoires clés :** ${ctx.keyPaths}`,
    tool
      ? `- **Outil :** ${orch.shortName}, sans orchestrateur`
      : `- **Orchestrateur :** ${orch.name} (${toInlineCode(orch.worktreeSupport.pathPattern)})`,
    '',
    '## 5. Done Checks',
    '```bash',
    doneCmd,
    '```',
    '- Exécute cette commande avant de rendre la main et joins la sortie brute (`exit 0`) + SHA `HEAD`.',
    '- En cas d’échec d’outil, réponds `[TOOL_FAILED: <cmd> | exit=<code>]` et arrête-toi.',
    '',
    '## 6. Interdits & isolation',
    `- **Interdits stricts :** ${ctx.nonGoals}`,
  ];

  if (isolation) {
    lines.push(
      tool
        ? `- **Isolation :** ${isolation} ${TOOL_BRANCH_RULE}`
        : `- **Isolation :** 1 worker = 1 worktree dédié (${isolation}). Un worker n’écrit jamais sur la branche principale.`,
    );
  }
  if (fileName === 'CLAUDE.md' && (!tool || orch.id === 'claude-code')) {
    lines.push(
      '- **Note Claude Code (`#59309`) :** les sous-agents n’héritent pas toujours de `CLAUDE.md` après `/compact` ; placer les interdits de sécurité dans `.claude/settings.json` (`permissions.deny` + hooks `PreToolUse`).',
    );
  } else if (config.enabledHarnesses.includes('codex')) {
    lines.push(
      '- **Budget Codex CLI :** maintenir ce fichier sous 60 lignes et bien en dessous du plafond dur de 32 KiB (`AGENTS.md`).',
    );
  }

  lines.push(
    '',
    '## 7. Spécificités du projet',
    '> À remplir par le Lead pendant le socle. Garde seulement ce qu’un agent ne peut pas deviner en lisant le code.',
    '- **Commandes** (installer, lancer, vérifier, tester) :',
    '- **Conventions et contraintes propres au projet :**',
    '- **Pièges connus :**',
  );

  const markdown = join(lines);
  return {
    fileName,
    pathHint: `<repo>/${fileName}`,
    markdown,
    metrics: computeDocumentMetrics(markdown, 'sop', orch),
  };
}

function leadCode(config: GeneratorConfig, compiled: CompiledGuideResult): string {
  const { leadModel, orchestrator } = compiled;
  const name = leadModel
    ? modelLabel(leadModel, orchestrator)
    : sanitizeInlineLabel(config.leadModelId) || 'Lead inconnu';
  return `${toInlineCode(name)}${unusableLeadNote(orchestrator, leadModel)}`;
}

/** Relève du Lead global : une seule session Lead à la fois, avec ou sans repli de modèle. */
function leadRelay(config: GeneratorConfig, compiled: CompiledGuideResult): string {
  const leadId = leadCode(config, compiled);
  if (config.singleLeadStrict || compiled.leadFallbacks.length === 0) {
    return `le rôle de Lead ne se délègue pas. Si le Lead est bloqué (contexte, quota), il met ${toInlineCode(STATE_PATH)} à jour et demande à l’utilisateur d’ouvrir une nouvelle session ${leadId}.`;
  }
  const fallbacks = compiled.leadFallbacks.map((m) => toInlineCode(modelLabel(m, compiled.orchestrator))).join(' → ');
  return `le Lead met ${toInlineCode(STATE_PATH)} à jour, puis une session neuve (jamais un \`/compact\` sur une session contaminée) reprend sur ${fallbacks}. Il n’y a toujours qu’un Lead à la fois.`;
}

function chantierMarkdown(config: GeneratorConfig, compiled: CompiledGuideResult, ctx: ProjectContextInput): string {
  const orch = compiled.orchestrator;
  const tool = toolTexts(orch);
  const leads = hasChantierLeads(orch);
  const sop = toInlineCode(ctx.sopTarget);
  const state = toInlineCode(STATE_PATH);
  const spec = toInlineCode(SPEC_PATH);
  const forbidden = describeForbiddenLeadHarnesses(orch);
  const retry = config.includeRetryLadder;

  const parallelLots = config.includeWorktreeIsolation ? (tool?.parallelLots ?? ' et chacun son worktree') : '';
  const delegation: string[] = [
    `- Fige les interfaces partagées avant de paralléliser. Les lots parallèles ont des fichiers disjoints${parallelLots}.`,
    '- Une jonction entre deux chantiers est définie par le Lead, jamais négociée entre eux.',
    '- Exécute une par une les tâches qui se disputent la machine : e2e complets, captures GPU, mesures de performance.',
  ];
  if (config.includeCrossReview && tool) {
    delegation.push(
      `- Une relecture par ${tool.review}, moins indépendante (même fournisseur que l’auteur), exige l’accord explicite de l’utilisateur. Demande-le une fois les preuves validées, jamais avant ; la demande de relecture est un brief « Worker ».`,
    );
  } else if (config.includeCrossReview) {
    const command = toInlineCode(orch.nativeReview.command);
    delegation.push(
      config.requireExplicitReviewApproval
        ? `- Une revue croisée par un autre modèle (${command}) exige l’accord explicite de l’utilisateur. Demande-le une fois les preuves validées, jamais avant.`
        : `- La revue croisée par un autre modèle (${command}) se lance une fois les preuves validées, jamais avant.`,
    );
  }
  delegation.push(
    `- Si tu ne peux pas créer d’agents, traite les chantiers l’un après l’autre avec la même exigence, en notant l’avancement dans ${state}${leads ? ' (un lead de chantier le transmet au Lead)' : ''}.`,
  );

  return join([
    `# ${ctx.projectName} — Gros chantier`,
    `> **Lu par :** le Lead${leads ? ' et les leads de chantier' : ''}, en plus de ${sop}. Les ${tool ? 'sous-agents' : 'workers'} n’en ont pas besoin.`,
    `> **Modèles et efforts :** suis ${toInlineCode(leadGuideLocation(orch))}. Ne le transmets pas aux ${tool ? 'sous-agents' : 'workers'}. Si un modèle cité n’est pas disponible, prends le repli prévu et signale-le.`,
    '',
    '## 1. Qui pilote',
    `- **Un seul Lead${leads ? ' global' : ''}.** Il parle à l’utilisateur, tient la mémoire du projet, intègre le travail et définit les jonctions.`,
    ...(!leads
      ? [
          '- **Chantiers :** le Lead les mène l’un après l’autre et confie directement leurs lots à ses sous-agents, qui n’en créent pas.',
        ]
      : [
          `- **Exactement un niveau de leads de chantier :** Lead → Lead de chantier → ${tool ? 'sous-agents' : 'Workers'}. Un lead de chantier ne crée que des ${tool ? 'sous-agents' : 'workers'}.`,
          `- **Modèle d’un lead de chantier :** le rôle prime sur la famille ; applique la ligne « Modèle d’un lead de chantier » de ${toInlineCode(leadGuideLocation(orch))}.`,
        ]),
    ...(tool
      ? []
      : [
          forbidden
            ? `- **Outils en Lead (${orch.name}) :** ${forbidden}. La règle vaut pour le Lead comme pour les leads de chantier.`
            : `- **Outils en Lead (${orch.name}) :** aucun outil n’est interdit ni déconseillé, ni pour le Lead ni pour les leads de chantier.`,
        ]),
    `- **Relève :** ${leadRelay(config, compiled)}`,
    '',
    '## 2. Dimensionner le travail',
    'Pour chaque partie du projet : **un seul agent peut-il la construire, puis la peaufiner jusqu’aux critères, sans saturer son contexte ?**',
    '',
    '| Taille | Signes | Organisation |',
    '|---|---|---|',
    `| **Lot** | Une difficulté dominante, résultat facile à vérifier | 1 ${tool ? 'sous-agent' : 'worker'} |`,
    `| **Groupe de lots** | Plusieurs difficultés séparables, interfaces claires | Plusieurs ${tool ? 'sous-agents' : 'workers'}, coordonnés par toi |`,
    `| **Chantier** | Plusieurs difficultés liées, ou qualité obtenue par essais et comparaisons successifs | ${leads ? '1 lead de chantier, avec ses propres lots' : 'Toi, découpé en lots, un chantier à la fois'} |`,
    '',
    '- Une « difficulté » est un problème qui mérite toute l’attention d’un agent : algorithme, intégration externe, modèle de données, rendu visuel, animation, performance, sécurité, contenu. Les tests font partie de chaque lot et ne comptent pas à part.',
    '- Une page, une scène ou une fonctionnalité n’est pas un lot par défaut : liste ses difficultés avant de décider.',
    '- N’ajoute des agents que si le travail se sépare proprement. Un résultat qui doit rester cohérent garde un seul responsable, qui l’améliore en plusieurs passes.',
    '- **Redimensionne d’après les faits.** Un premier rendu qui manque plusieurs critères de fond révèle un lot sous-estimé : redécoupe-le ou promeus-le en chantier au lieu d’empiler les retouches.',
    ...(leads ? ['- Lead de chantier : si une de tes parties est elle-même un chantier, remonte-la au Lead.'] : []),
    '',
    '## 3. Tenir la qualité',
    '- **Traduis les adjectifs en critères observables.** « Haut de gamme », « rapide » ou « robuste » ne se vérifient pas. Écris pour chaque chantier 5 à 10 critères qu’un tiers pourrait juger, avec une référence concrète (site, produit, maquette, mesure) quand il en existe une.',
    '- **Commence par le plus risqué :** prouve d’abord le point qui pourrait invalider l’approche, même sur des données provisoires.',
    '- **Boucle de finition** (tout chantier, et tout lot dont la qualité se juge à l’usage) : observe le résultat réel, pas seulement le diff ; liste les écarts les plus importants avec les critères et la référence ; fais corriger, puis observe de nouveau.',
    `- **Compteur de finition — 3 tours**, pour améliorer un travail qui marche. Fais au moins un tour complet et arrête dès que les critères sont tenus. Après 3 tours, présente à l’utilisateur l’écart restant et tes options${leads ? ' (un lead de chantier les remonte au Lead)' : ''}.`,
    ...(retry
      ? [
          `- **Compteur de retry — échec répété**, distinct de la finition : échec 1, même ${tool ? 'sous-agent' : 'worker'} avec la sortie brute ; échec 2, session neuve sur le modèle Joker du guide ; échec 3 (ou 3 refus de permission / dérive des *Non-Goals*), arrêt. Le Lead le note dans ${state} et demande à l’utilisateur d’arbitrer.`,
        ]
      : []),
    `- Celui qui a produit le travail ne prononce pas seul le \`fini\` : ${leads ? 'son lead' : 'le Lead'} vérifie le résultat lui-même.`,
    '',
    '## 4. Déléguer',
    ...delegation,
    '',
    `**La première ligne de chaque brief annonce le rôle :** ${leads ? '`Worker` ou `Lead de chantier` (une relecture se confie à un `Worker`)' : '`Worker`, relecture comprise'}. Le brief contient ensuite :`,
    '',
    '1. le résultat attendu et sa raison d’être ;',
    '2. les critères d’acceptation et les références ;',
    '3. les fichiers à lire, ceux à modifier, ceux à ne pas toucher ;',
    '4. les contrats et jonctions à respecter ;',
    '5. le risque à prouver en premier ;',
    '6. les limites (performance, compatibilité, sécurité, accessibilité) et le hors-périmètre ;',
    '7. les preuves attendues et les commandes pour les produire.',
    '',
    ...(leads ? ['Un brief de chantier laisse au lead de chantier le choix de son découpage.', ''] : []),
    '## 5. Déroulé d’un projet (Lead seul)',
    `1. **Cadrage.** Remplis ${spec} : utilisateurs, parcours, critères d’acceptation, références, architecture, hors-périmètre, puis le découpage avec la taille de chaque partie et sa justification. Ajoute des maquettes s’il y a une interface. Pose toutes tes questions en une fois, avec une recommandation pour chacune. **Attends l’accord de l’utilisateur.**`,
    '2. **Socle**, selon le point de départ :',
    '   - **Projet neuf :** construis la structure, les interfaces partagées, l’outillage et les vérifications automatiques. Les futurs chantiers y restent neutres.',
    `   - **Dépôt existant :** lis l’existant, lance les Done Checks et note leur état dans ${state} **avant de toucher au code**, puis complète seulement ce qui manque.`,
    `   - Dans les deux cas, remplis « Spécificités du projet » dans ${sop}.`,
    '3. **Pilote.** Si la qualité est en partie affaire de goût, mène d’abord le chantier le plus représentatif jusqu’à `fini` et **fais-le valider par l’utilisateur** : il devient la référence des suivants. Sinon, passe à la production.',
    '4. **Production.** Enchaîne les autres chantiers et lots sans demander confirmation entre eux. Intègre chacun dès qu’il est `fini` et vérifie l’ensemble à chaque intégration.',
    '5. **Finition globale.** Parcours le produit assemblé de bout en bout (cohérence, jonctions, cas limites, performance) et applique la boucle de finition à l’ensemble.',
    '6. **Livraison.** Donne les preuves par critère, les limites connues et la façon de lancer le projet.',
    '',
    `En dehors de ces validations, ne sollicite l’utilisateur que pour un changement de périmètre, une limite intenable, une action qui exige son accord, ${retry ? 'un 3e échec de retry ' : ''}${retry ? 'ou ' : ''}des critères encore manqués après 3 tours de finition.`,
    '',
    '## 6. Mémoire du projet',
    `- Le Lead tient ${state} à jour à chaque étape : décisions, état de chaque lot (\`socle\`, \`brut\`, \`fini\`), preuves, prochaine action. Un nouvel agent doit pouvoir reprendre avec ce seul fichier et ${spec}.`,
    ...(leads ? ['- Un lead de chantier transmet ces informations au Lead au lieu de modifier le fichier.'] : []),
  ]);
}

function specMarkdown(ctx: ProjectContextInput): string {
  return join([
    `# ${ctx.projectName} — SPEC`,
    '> Modèle à remplir par le Lead pendant le cadrage, puis à faire valider par l’utilisateur. Aucun code avant cet accord.',
    '> **Validation utilisateur :** en attente (date et remarques à noter ici).',
    '',
    '## 1. Objectif',
    '- [Livrable final et raison d’être, en une ou deux phrases]',
    '- **Point de départ :** [projet neuf | dépôt existant]',
    `- **Stack prévue ou constatée :** ${ctx.stackSummary}`,
    '',
    '## 2. Utilisateurs & parcours',
    '- [Qui, pour faire quoi, par quelles étapes]',
    '',
    '## 3. Critères d’acceptation',
    '- [Observables et jugeables par un tiers ; 5 à 10 par chantier]',
    '',
    '## 4. Références',
    '- [Site, produit, maquette ou mesure à égaler]',
    '',
    '## 5. Architecture & interfaces partagées',
    `- **Répertoires clés :** ${ctx.keyPaths}`,
    '- [Modules, contrats partagés, jonctions entre chantiers]',
    '',
    '## 6. Maquettes (s’il y a une interface)',
    '- [Liens ou croquis]',
    '',
    '## 7. Hors-périmètre',
    `- **Interdits permanents :** ${ctx.nonGoals}`,
    '- [Ce que ce projet ne fera pas]',
    '',
    '## 8. Découpage',
    '| Partie | Difficultés | Taille (lot / groupe de lots / chantier) | Justification |',
    '|---|---|---|---|',
    '| [partie] | [difficultés] | [taille] | [pourquoi] |',
    '',
    '## 9. Questions à l’utilisateur',
    '| Question | Recommandation | Réponse |',
    '|---|---|---|',
    '| [question] | [recommandation] | [en attente] |',
  ]);
}

function stateMarkdown(config: GeneratorConfig, compiled: CompiledGuideResult, ctx: ProjectContextInput): string {
  const doneCmd = sanitizeDoneChecksCmd(config.customDoneChecksCmd).value;
  const tool = toolTexts(compiled.orchestrator);
  const leadId = leadCode(config, compiled);
  const reliable = compiled.leadModel?.reliableContextK;
  const gauge = tool ? `de contexte ${ofName(compiled.orchestrator.shortName)}` : 'du harnais';
  const contextLimit = `le seuil de contexte fiable du Lead (${reliable ? `${reliable}K` : `non documenté : surveiller la jauge ${gauge}`})`;
  const retry = config.includeRetryLadder;

  return join([
    `# ${ctx.projectName} — STATE`,
    `> Tenu par le Lead seul ; les autres agents lui transmettent leurs informations. Avec ${toInlineCode(SPEC_PATH)}, ce fichier doit suffire à reprendre le projet.`,
    `> **${tool ? 'Outil' : 'Orchestrateur'} :** ${compiled.orchestrator.name} · **Lead :** ${leadId} (${config.leadEffort})`,
    `> **Relève :** ${leadRelay(config, compiled)}`,
    `> **À mettre à jour :** à chaque étape, et avant ${contextLimit}, à 80 % du quota${retry ? ', au 3e échec de retry' : ''} ou en cas de dérive des *Non-Goals*.`,
    '',
    '## Étape en cours',
    '- **Étape :** [cadrage | socle | pilote | production | finition globale | livraison]',
    '- **SPEC validée par l’utilisateur :** [non | oui, le …]',
    '',
    '## Prochaine action',
    '- [Une action précise : fichiers ciblés, critère de sortie mesurable]',
    '',
    '## État Git vérifié (preuves brutes)',
    '- **Branche / worktree :** `<branch-name>` (`<worktree-path>`)',
    '- **Dernier commit (`git rev-parse --short HEAD`) :** `<SHA>`',
    '- **Non commité (`git status --short`) :** [liste exacte, ou rien]',
    '',
    '## Lots et chantiers',
    `| Partie | Responsable | État (socle / brut / fini) | Tours de finition (max 3) |${retry ? ' Échecs de retry (max 3) |' : ''} Preuve |`,
    `|---|---|---|---|${retry ? '---|' : ''}---|`,
    `| [partie] | [agent] | [état] | 0 |${retry ? ' 0 |' : ''} [sortie, capture ou mesure] |`,
    '',
    '## Done Checks',
    `- **Commande :** ${toInlineCode(doneCmd)}`,
    '- **État avant toute modification (dépôt existant) :** [`exit ?` et erreurs constatées]',
    '- **Dernière exécution :** [`exit ?` sur `<SHA>`]',
    '',
    '## Décisions',
    '- [Date — décision — raison]',
    '',
    '## Pistes testées et invalidées (ne pas refaire)',
    '- ❌ [Approche écartée + raison factuelle ou message d’erreur exact]',
    '',
    '## Limites connues',
    '- [Ce qui reste en dessous des critères]',
  ]);
}

/** `docs/CHANTIER.md`, `docs/SPEC.md`, `docs/STATE.md`, dans l'ordre d'affichage. */
export function compileChantierDocuments(
  config: GeneratorConfig,
  compiled: CompiledGuideResult,
  ctx: ProjectContextInput,
): CompanionDocument[] {
  const doc = (
    id: 'chantier' | 'spec' | 'state',
    bundlePath: string,
    role: string,
    markdown: string,
  ): CompanionDocument => ({
    id,
    fileName: bundlePath.slice(bundlePath.lastIndexOf('/') + 1),
    pathHint: `<repo>/${bundlePath}`,
    bundlePath,
    role,
    markdown,
    metrics: computeDocumentMetrics(markdown, 'chantier', compiled.orchestrator),
  });

  return [
    doc(
      'chantier',
      CHANTIER_PATH,
      hasChantierLeads(compiled.orchestrator)
        ? 'Guide du Lead et des leads de chantier : dimensionner, tenir la qualité, déléguer, dérouler'
        : 'Guide du Lead : dimensionner, tenir la qualité, déléguer, dérouler',
      chantierMarkdown(config, compiled, ctx),
    ),
    doc('spec', SPEC_PATH, 'Cadrage à remplir, validé par l’utilisateur', specMarkdown(ctx)),
    doc('state', STATE_PATH, 'Mémoire du projet, tenue par le Lead seul', stateMarkdown(config, compiled, ctx)),
  ];
}
