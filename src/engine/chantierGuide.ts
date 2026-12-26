/**
 * Variantes de textes du guide du Lead.
 * - « Gros chantier » : les gabarits de `governance.json` parlent de Lead sans aucun sous-orchestrateur et de
 *   passation par un fichier dédié, deux choses fausses dès qu'il existe des leads de chantier et que
 *   `docs/STATE.md` porte l'état. Les gabarits `simple` restent dans `governance.json`.
 * - Outil utilisé seul (`kind: 'standalone'`) : ni orchestrateur, ni autre harnais.
 */
import type { GovernanceData, ModelSpec, Orchestrator } from '../types/schema';
import { getBlockedLeadHarnesses, getEffectiveHarness } from './ranking';

export const CHANTIER_PATH = 'docs/CHANTIER.md';
export const SPEC_PATH = 'docs/SPEC.md';
export const STATE_PATH = 'docs/STATE.md';

/** Emplacement réel du guide de sélection : `home/…` est un rangement du pack, hors du dépôt. */
export function leadGuideLocation(orchestrator: Orchestrator): string {
  const { bundlePath } = orchestrator.targetFile;
  return bundlePath.startsWith('home/') ? `~/${bundlePath.slice('home/'.length)}` : bundlePath;
}

/** En-tête du guide : la notice de l'orchestrateur, élargie aux leads de chantier. */
export function largeLeadNotice(orchestrator: Orchestrator): string {
  if (isStandalone(orchestrator)) {
    return hasChantierLeads(orchestrator)
      ? 'Lead et leads de chantier seulement. Ne pas transmettre aux autres sous-agents.'
      : orchestrator.injectionRules.leadOnlyNotice;
  }
  const notice =
    orchestrator.id === 'conductor'
      ? `Guide d'orchestration Conductor (état durable dans ${STATE_PATH} ; notes éphémères dans <workspace>/.context/).`
      : orchestrator.injectionRules.leadOnlyNotice;
  return `${notice} Les leads de chantier le lisent aussi.`;
}

/**
 * Textes d'orchestrateur repris dans le guide : Conductor y décrit `.context/` comme le lieu des passations,
 * rôle tenu ici par STATE.md. Les noms de commandes natives (`gt handoff`, `/paseo-handoff`) restent tels quels.
 */
export function largeOrchestratorText(orchestrator: Orchestrator, text: string): string {
  if (orchestrator.id !== 'conductor') return text;
  return text.replace(/handoffs? non commités?/g, 'notes non commitées').replace(/pour handoffs/g, 'pour notes éphémères');
}

/** Les limites par modèle parlent de « handoff » : en Gros chantier, c'est une passation via STATE.md. */
export function largeModelLimit(limit: string): string {
  return limit.replace(/\bhandoff\b/gi, 'passation');
}

export const LARGE_GUIDE_TEMPLATES = {
  upstreamFlow: {
    compact: `Flux amont : cadrage/brainstorming parallèle en lecture seule -> \`${SPEC_PATH}\` + Non-Goals validés par l'utilisateur -> découper en lots ou chantiers vérifiables avant d'écrire du code.`,
    documented: [
      '1. **Brainstorming parallèle (lecture seule) :** explorer les options sans modifier le dépôt.',
      `2. **Spec figée :** \`${SPEC_PATH}\` (objectifs, Non-Goals, critères d'acceptation, références, découpage), validé par l'utilisateur avant délégation.`,
      `3. **Découpage :** lots indépendants et vérifiables (1 lot = 1 worker = 1 reçu CI) ; une partie trop grosse devient un chantier (\`${CHANTIER_PATH}\`).`,
    ].join('\n'),
  },
  handoff: {
    compactSingleLead: `Passation (Lead unique) : si bloqué (>seuil contexte, quota 80 %, cyber), figer l'état dans \`${STATE_PATH}\` (objectif, Non-Goals, branche + SHA, pistes invalidées, tests exécutés/manquants, prochaine action) et demander une bascule humaine.`,
    compactFallbackAllowed: `Passation (repli autorisé : {fallbacks}) : avant seuil contexte ou 80 % quota, figer l'état dans \`${STATE_PATH}\` (objectif, Non-Goals, branche + SHA, pistes invalidées, tests, prochaine action) puis basculer en session neuve, sans /compact sur session corrompue.`,
    documentedSingleLead: `**Passation (Lead unique, rôle jamais délégué) :** en cas de blocage (seuil contexte atteint, quota à 80 %, périmètre cyber restreint ou erreur de sérialisation), figer l'état dans \`${STATE_PATH}\` (objectif, Non-Goals, branche + SHA HEAD, pistes invalidées, commandes exécutées et non exécutées, prochaine action) et demander une bascule humaine.`,
    documentedFallbackAllowed: `**Passation & repli Lead autorisé ({fallbacks}) :** avant d'atteindre le seuil de contexte fiable ou 80 % de la fenêtre de quota, figer l'état vérifiable dans \`${STATE_PATH}\` (objectif, Non-Goals, branche + SHA HEAD, pistes invalidées, tests exécutés/manquants, prochaine action) puis basculer sur le Lead de repli dans une session neuve (ne jamais \`/compact\` une session contaminée).`,
  },
  retryLadder: {
    compact: `1->même worker (sortie brute) · 2->escalade Joker · 3 (ou 3 refus / dérive Non-Goals)->STOP + état dans ${STATE_PATH} (tenu par le Lead) + humain. Compteur distinct des 3 tours de finition.`,
    documented: [
      '- **Échec 1 :** même worker avec la sortie d’erreur brute (zéro résumé narratif).',
      '- **Échec 2 :** escalade vers une session neuve sur le modèle **Joker**.',
      `- **Échec 3 (ou 3 refus de permission consécutifs / dérive Non-Goals) :** arrêt immédiat, état consigné par le Lead dans \`${STATE_PATH}\` et arbitrage humain.`,
      `- Ce compteur de retry est distinct des 3 tours de finition de \`${CHANTIER_PATH}\`.`,
    ].join('\n'),
  },
  delegation: {
    compact: `**Délégation :** découper en lots ou chantiers (\`${CHANTIER_PATH}\`), vérifier diffs + sorties brutes, arbitrer ; respecter modèle/effort. Non classifié -> bloquer/signaler.`,
    documented: `**Périmètre & Délégation :** découper en lots indépendants ou en chantiers selon \`${CHANTIER_PATH}\`, appliquer strictement les *Non-Goals*, vérifier les diffs et sorties brutes, bloquer/signaler toute tâche non classifiée ou action destructive.`,
  },
} as const;

// ---------------------------------------------------------------------------
// Outils utilisés seuls
// ---------------------------------------------------------------------------

export function isStandalone(orchestrator: Orchestrator): boolean {
  return orchestrator.kind === 'standalone';
}

/** Leads de chantier : sous un orchestrateur, ou seul si les sous-agents peuvent eux-mêmes en créer. */
export function hasChantierLeads(orchestrator: Orchestrator): boolean {
  return !isStandalone(orchestrator) || orchestrator.nestedAgents === true;
}

/** Mention à accoler au Lead quand l'outil seul ne peut pas l'exécuter ; chaîne vide sinon. */
/** Outil seul : la règle de branche vise les sous-agents, pas un Lead qui travaille seul. */
export const TOOL_BRANCH_RULE =
  'Les sous-agents n’écrivent jamais sur la branche principale ; le Lead suit l’usage du dépôt ou l’accord de l’utilisateur (dépôt neuf : la branche principale convient).';

/** « de Codex », « d’Antigravity ». */
export function ofName(name: string): string {
  return /^[aeiouh]/i.test(name) ? `d’${name}` : `de ${name}`;
}

export function unusableLeadNote(orchestrator: Orchestrator, lead: ModelSpec | undefined): string {
  if (!lead || !isStandalone(orchestrator) || orchestrator.supportedHarnesses.includes(lead.harness)) return '';
  return ` (⚠️ ne tourne pas dans ${orchestrator.shortName} : à remplacer)`;
}

/**
 * Le rôle prime sur la famille : un lead de chantier reprend le modèle de la ligne Lead. `lead` hors d'état
 * de tenir ce rôle ici (inconnu, non exécutable ou bloqué) : la ligne le signale, comme les alertes.
 */
export function chantierLeadModelLine(
  orchestrator: Orchestrator,
  lead: ModelSpec | undefined,
  singleLead: boolean,
): string {
  const label = '**Modèle d’un lead de chantier :**';
  const harness = lead ? getEffectiveHarness(lead, orchestrator) : null;
  if (!lead || !harness || getBlockedLeadHarnesses(orchestrator).has(harness)) {
    return `${label} ⚠️ le modèle de la ligne Lead ne peut pas tenir ce rôle ici : le remplacer avant de créer un lead de chantier.`;
  }
  const same = singleLead ? 'même effort, mêmes interdits, aucun repli prévu' : 'même effort, mêmes replis, mêmes interdits';
  const launch = toolTexts(orchestrator)?.chantierLeadLaunch?.(lead) ?? '';
  return `${label} celui de la ligne Lead (${same}), quelle que soit la famille de ses lots.${launch} Il choisit ensuite, lot par lot, le modèle de la famille de chaque lot.`;
}

/** Correspondance entre le nom à passer et la version visée, pour les modèles actifs. */
export function passedNamesLine(orchestrator: Orchestrator, models: readonly ModelSpec[]): string | null {
  const naming = orchestrator.modelNaming;
  if (!naming) return null;
  const pairs = models.flatMap((m) => {
    const entry = naming.names[m.id];
    return entry && entry.name !== m.id ? [`\`${entry.name}\` = ${entry.version}`] : [];
  });
  if (pairs.length === 0) return null;
  return `**Noms ${orchestrator.shortName} :** ${pairs.join(', ')}. Alias = dernière version, vérifier : \`${naming.checkWith}\`.`;
}

export interface ToolTexts {
  /** Isolation des sous-agents qui écrivent, précédée de « Isolation : ». */
  isolation: string;
  /** Suite de « les lots parallèles ont des fichiers disjoints ». */
  parallelLots: string;
  /** Qui relit, à la suite de « relecture par ». */
  review: string;
  /** Forme courte du même, pour la matrice. */
  reviewShort: string;
  /** Titre de la colonne « modèle » de la matrice. */
  matrixColumn: string;
  /** Comment fixer le modèle d'un sous-agent ; `models` : modèles routables. */
  subagentModel: (models: readonly ModelSpec[]) => string;
  /** Valeur à donner au lancement d'un lead de chantier ; absent si l'outil n'en a pas. */
  chantierLeadLaunch?: (lead: ModelSpec) => string;
  /** Étape « worktrees » d'INSTALL.md. */
  installWorktrees: string;
}

const CLAUDE_ALIASES = ['opus', 'sonnet', 'haiku'] as const;

const claudeAlias = (m: ModelSpec) =>
  m.inReferencePreset ? CLAUDE_ALIASES.find((alias) => m.id.startsWith(`claude-${alias}-`)) : undefined;

function claudeChantierLead(lead: ModelSpec): string {
  const alias = claudeAlias(lead);
  return alias
    ? ` Au lancement : alias \`${alias}\`.`
    : ` Pas d’alias : identifiant complet \`${lead.id}\` dans \`.claude/agents/<nom>.md\`.`;
}

/** L'outil `Agent` de Claude Code ne prend qu'un alias, qui suit la version courante de sa famille. */
function claudeSubagentModel(models: readonly ModelSpec[]): string {
  const mapped = models.flatMap((m) => {
    const alias = claudeAlias(m);
    return alias ? [`\`${alias}\` → ${m.id}`] : [];
  });
  const unmapped = models.filter((m) => !claudeAlias(m)).map((m) => `\`${m.id}\``);
  const list = mapped.length > 0 ? mapped.join(', ') : CLAUDE_ALIASES.map((a) => `\`${a}\``).join(', ');
  const others = unmapped.length > 0 ? ` Sans alias (${unmapped.join(', ')}) : identifiant complet.` : '';
  return `au lancement, l'outil \`Agent\` n'accepte qu'un alias (${list} ; l'alias suit la version courante). Identifiant complet et effort : \`.claude/agents/<nom>.md\` (\`model\`, \`effort\` ; \`CLAUDE_CODE_EFFORT_LEVEL\` prime sur l'effort).${others}`;
}

const TOOL_TEXTS: Readonly<Record<string, ToolTexts>> = {
  'claude-code': {
    isolation: 'un sous-agent qui écrit en parallèle a son worktree (`isolation: worktree`) ; le Lead fusionne un worktree à la fois.',
    parallelLots: ' et chacun son worktree (`isolation: worktree`)',
    review: 'une session neuve de Claude Code (`/code-review`)',
    reviewShort: 'session neuve, `/code-review`',
    matrixColumn: 'Principal (effort)',
    subagentModel: claudeSubagentModel,
    chantierLeadLaunch: claudeChantierLead,
    installWorktrees:
      'Worktrees natifs : `claude --worktree`, ou `isolation: worktree` pour un sous-agent. `.worktreeinclude` (syntaxe `.gitignore`) liste les fichiers ignorés par Git à copier : adaptez-le aux vôtres.',
  },
  codex: {
    isolation:
      'les sous-agents partagent le dossier de travail (isolation par sous-agent non documentée) : fichiers disjoints en parallèle ; pour isoler, une session par worktree (`/worktree`), à fusionner une par une.',
    parallelLots: ' (les sous-agents partagent le dossier de travail)',
    review: 'une session neuve de Codex (`/review`)',
    reviewShort: 'session neuve, `/review`',
    matrixColumn: 'Principal (effort)',
    subagentModel: () =>
      'donne modèle et effort dans la demande de délégation, ou fixe-les dans `[agents]` ou `.codex/agents/<nom>.toml` (`model`, `model_reasoning_effort` ; projet approuvé requis). Sans réglage, il hérite du parent.',
    installWorktrees:
      'Worktrees gérés : application, `/worktree` ou `--worktree`. `.worktreeinclude` ne vaut que pour les worktrees gérés localement par l’application desktop ; ailleurs, copiez à la main vos fichiers locaux. L’isolation par sous-agent n’est pas documentée.',
  },
  antigravity: {
    isolation: 'un sous-agent qui écrit en parallèle prend l’espace `branch` (worktree isolé) ; le Lead fusionne un espace à la fois.',
    parallelLots: ' et chacun son espace `branch`',
    review: 'une conversation neuve ou un sous-agent neuf (aucune commande de revue intégrée documentée)',
    reviewShort: 'conversation ou sous-agent neuf',
    matrixColumn: 'Modèle de session conseillé (effort)',
    subagentModel: () =>
      'la matrice conseille le modèle de la SESSION (effort : `/effort`, `--effort`). Un sous-agent se règle par `inherit` | `flash` | `pro` : `inherit` par défaut (aucun modèle ne correspond officiellement à `flash` ou `pro`), sans effort propre. Lot qui justifie un autre modèle : propose à l’utilisateur une conversation sur ce modèle.',
    chantierLeadLaunch: () =>
      ' Au lancement : `inherit` (la session du Lead tourne déjà sur ce modèle ; sinon, propose à l’utilisateur une conversation sur ce modèle).',
    installWorktrees:
      'Worktrees : mode *New Worktree* par conversation, espace `branch` par sous-agent. La copie des fichiers ignorés par Git n’est pas documentée : copiez à la main vos fichiers locaux (`.env.local`…) dans le worktree, sans les committer.',
  },
};

/** Textes de l'outil seul ; `null` pour un orchestrateur. */
export function toolTexts(orchestrator: Orchestrator): ToolTexts | null {
  return isStandalone(orchestrator) ? (TOOL_TEXTS[orchestrator.id] ?? null) : null;
}

/** Gabarits de contrat d'un outil seul, dérivés de ceux du guide (`large` : variantes « Gros chantier »). */
export function standaloneTemplates(
  base: GovernanceData['contractTemplates'],
  tool: ToolTexts,
  large: boolean,
): GovernanceData['contractTemplates'] {
  const stop = large ? `état dans ${STATE_PATH} (tenu par le Lead)` : 'HANDOFF.md';
  const distinct = large ? ' Compteur distinct des 3 tours de finition.' : '';
  return {
    ...base,
    upstreamFlow: {
      compact: base.upstreamFlow.compact,
      documented: base.upstreamFlow.documented.replace('1 worker', '1 sous-agent'),
    },
    isolation: {
      compact: `Isolation : ${tool.isolation}`,
      documented: `Isolation : ${tool.isolation} Prévoir l'isolation des ports et bases si des tests tournent en parallèle.`,
    },
    retryLadder: {
      compact: `1->même sous-agent (sortie brute) · 2->session neuve sur le modèle Joker · 3 (ou 3 refus / dérive Non-Goals)->STOP + ${stop} + humain.${distinct}`,
      documented: [
        '- **Échec 1 :** même sous-agent avec la sortie d’erreur brute (zéro résumé narratif).',
        '- **Échec 2 :** session neuve sur le modèle **Joker**.',
        `- **Échec 3 (ou 3 refus de permission consécutifs / dérive Non-Goals) :** arrêt immédiat, ${stop} et arbitrage humain.`,
        ...(large ? [`- Ce compteur de retry est distinct des 3 tours de finition de \`${CHANTIER_PATH}\`.`] : []),
      ].join('\n'),
    },
    handoff: large
      ? base.handoff
      : {
          ...base.handoff,
          compactSingleLead:
            'Passation (Lead unique, jamais délégué) : si bloqué (>seuil contexte, quota 80 %, cyber), figer l’état dans HANDOFF.md (objectif, Non-Goals, fichiers + SHA, pistes invalidées, tests exécutés/manquants, prochaine étape) et demander une bascule humaine.',
          documentedSingleLead:
            '**Lead unique (rôle jamais délégué) :** en cas de blocage (seuil contexte atteint, quota à 80 %, périmètre cyber restreint ou erreur de sérialisation), figer l’état dans `HANDOFF.md` (objectif, Non-Goals, fichiers + SHA HEAD, pistes invalidées, commandes exécutées et non exécutées, prochaine tâche atomique) et demander une bascule humaine.',
        },
    crossReview: {
      compact: `Relecture : ${tool.review}, lecture seule ; même fournisseur que l’auteur, donc moins indépendante : CI et relecture humaine restent nécessaires. Entrées = git diff brut + demande + règles + sorties brutes (0 résumé du producteur).`,
      documented: `Confier la relecture à ${tool.review}, en lecture seule, qui n’a rien produit de ce travail. Auteur et relecteur viennent du même fournisseur : cette relecture est **moins indépendante** et ne remplace ni la CI ni la relecture humaine. Entrées exclusives : \`git diff\` brut, demande ou spec figée, règles du dépôt et sorties brutes des Done Checks (**zéro résumé narratif du producteur**). Max 1 tour de débat ; trancher tout désaccord par test reproductible ou arbitrage humain.`,
      approvalGateCompact: 'Relecture : JAMAIS auto — accord explicite utilisateur obligatoire avant tout lancement.',
      approvalGateDocumented:
        '**Garde-fou obligatoire :** ne jamais lancer la relecture automatiquement ; obtenir l’**accord explicite de l’utilisateur** avant d’ouvrir la session de relecture.',
    },
  };
}
