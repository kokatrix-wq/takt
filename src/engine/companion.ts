import { governanceData, latestDataDate } from '../data/ssot';
import { PROJECT_CONTEXT_LIMITS, type GeneratorConfig, type HarnessId } from '../types/schema';
import { computeDocumentMetrics, sanitizeInlineLabel, type DocumentMetrics } from './analyzer';
import { compileChantierDocuments, compileLargeSop } from './chantier';
import { TOOL_BRANCH_RULE, isStandalone, ofName, toolTexts, unusableLeadNote } from './chantierGuide';
import { modelLabel, sanitizeDoneChecksCmd, toInlineCode, type CompiledGuideResult } from './compiler';
import { getEffectiveHarness } from './ranking';

export type SopTargetFile = 'AGENTS.md' | 'CLAUDE.md';

export interface ProjectContextInput {
  projectName: string;
  stackSummary: string;
  keyPaths: string;
  nonGoals: string;
  sopTarget: SopTargetFile;
}

export const DEFAULT_PROJECT_CONTEXT: ProjectContextInput = {
  projectName: 'Mon Projet',
  stackSummary: 'TypeScript strict, Vite / React, Tailwind CSS, Vitest',
  keyPaths: 'src/ (code applicatif), tests/ (tests unitaires), scripts/ (outillage)',
  nonGoals: 'Ne pas modifier les tests existants pour verdir CI ; ne jamais éditer .env ou secrets.',
  sopTarget: 'AGENTS.md',
};

export interface CompanionDocumentResult {
  fileName: string;
  pathHint: string;
  markdown: string;
  metrics: DocumentMetrics;
}

export interface HarnessSnippet {
  id: string;
  title: string;
  fileName: string;
  pathHint: string;
  /**
   * Chemin relatif POSIX du fichier dans le pack ZIP (`buildInstallPack`). Les contenus qui se collent
   * dans une interface ou vivent hors du dépôt (profils Paseo, fichiers sous `~`) sont rangés sous
   * `hors-depot/…`. Absent : le snippet n'est pas versé dans le pack.
   */
  bundlePath?: string;
  language: 'json' | 'toml' | 'markdown' | 'bash' | 'text';
  harness: HarnessId | 'orchestrator';
  badge: string;
  reason: string;
  issueRefs: string[];
  content: string;
}

// ---------------------------------------------------------------------------
// Entrées projet non fiables (lien partagé `#config=`, import JSON)
// ---------------------------------------------------------------------------

/** Contrôles C0/C1, DEL, séparateurs de ligne/paragraphe et espaces Unicode : remplacés par une espace. */
// eslint-disable-next-line no-control-regex
const SPACE_LIKE_RE = /[\u0000-\u001F\u007F-\u009F\u2028\u2029\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]/g;
/** Marques bidi (Trojan Source), largeur nulle, césure conditionnelle, caractères Tag et sélecteurs de variation étendus. */
// ZWJ (\u200D) et les marques bidi sont retirés un à un, jamais traités comme une séquence : règle sans objet ici.
const INVISIBLE_RE =
  // eslint-disable-next-line no-misleading-character-class
  /[\u00AD\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\uFEFF\uFFF9-\uFFFB]|[\u{E0000}-\u{E007F}\u{E0100}-\u{E01EF}]/gu;

/**
 * Assainit un champ libre du contexte projet pour l'insérer **en ligne** dans un document Markdown.
 *
 * - une seule ligne : retours à la ligne, tabulations et espaces multiples -> une espace ;
 * - sans caractère de contrôle, bidi ni largeur nulle ;
 * - tronqué à `max` points de code ;
 * - échappé pour qu'aucun lien, image, HTML ni code inline ne puisse s'ouvrir (`[`, `]`, `<`, `` ` ``, `\`) ;
 *   les jetons qui deviendraient un autolien GFM (URL, `www.`, e-mail) sont mis en code inline.
 *   Les titres, listes, tableaux et blocs de code exigent un début de ligne : les gabarits placent
 *   toujours le champ après un libellé.
 *
 * Le texte ordinaire (`src/ (code)`, `C++`, `a_b`, `<repo>`) reste lisible : `<repo>` devient `\<repo>`
 * (rendu : `<repo>`). Valeur vide après nettoyage : chaîne vide (l'appelant applique le défaut).
 */
export function sanitizeProjectField(raw: unknown, max: number): string {
  if (typeof raw !== 'string') return '';
  let text = raw
    .slice(0, max * 4 + 16)
    .replace(INVISIBLE_RE, '')
    .replace(SPACE_LIKE_RE, ' ')
    .replace(/ {2,}/g, ' ')
    .trim();
  const points = Array.from(text);
  if (points.length > max) text = `${points.slice(0, Math.max(0, max - 1)).join('').trimEnd()}…`;
  return text
    .split(' ')
    .map((token) => (AUTOLINK_RISK_RE.test(token) ? toInlineCode(token) : escapeInlineMarkdown(token)))
    .join(' ');
}

/**
 * Jeton que l'extension GFM « autolink literal » transformerait en lien (`http(s)://`, `ftp:`, `mailto:`,
 * `xmpp:`, `www.`, adresse e-mail). Un échappement par antislash n'y change rien (l'extension relit le
 * texte déjà décodé) : le jeton entier est donc mis en code inline, lisible et inerte.
 */
const AUTOLINK_RISK_RE = /(?:https?|ftp|mailto|xmpp):|www\.|[\w.+-]@[\w-]+\./i;

/** Échappe ce qui peut ouvrir un lien, une image, du HTML ou du code inline au milieu d'une ligne. */
function escapeInlineMarkdown(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/`/g, '\\`')
    .replace(/\[/g, '\\[')
    .replace(/]/g, '\\]')
    .replace(/</g, '\\<');
}

/**
 * Contexte projet prêt à l'emploi : champs assainis, valeurs vides ou invalides remplacées par les défauts,
 * `sopTarget` restreint à `AGENTS.md` | `CLAUDE.md`.
 */
export function normalizeProjectContext(project: Partial<ProjectContextInput> | undefined): ProjectContextInput {
  const d = DEFAULT_PROJECT_CONTEXT;
  const field = (raw: unknown, max: number, fallback: string) =>
    sanitizeProjectField(raw, max) || sanitizeProjectField(fallback, max);
  return {
    projectName: field(project?.projectName, PROJECT_CONTEXT_LIMITS.projectName, d.projectName),
    stackSummary: field(project?.stackSummary, PROJECT_CONTEXT_LIMITS.stackSummary, d.stackSummary),
    keyPaths: field(project?.keyPaths, PROJECT_CONTEXT_LIMITS.keyPaths, d.keyPaths),
    nonGoals: field(project?.nonGoals, PROJECT_CONTEXT_LIMITS.nonGoals, d.nonGoals),
    sopTarget: project?.sopTarget === 'CLAUDE.md' ? 'CLAUDE.md' : 'AGENTS.md',
  };
}

/** Libellé d'isolation d'un orchestrateur (`literal-only` -> `.worktreeinclude`, sinon script d'initialisation). */
function describeIsolation(compiled: CompiledGuideResult): string {
  const wt = compiled.orchestrator.worktreeSupport;
  if (wt.worktreeInclude === 'literal-only') return `${toInlineCode('.worktreeinclude')} (chemins littéraux)`;
  return wt.setupFile ? toInlineCode(wt.setupFile.path) : 'script d’initialisation';
}

/**
 * Référence au guide du Lead. Garantit qu'elle ne désigne jamais le fichier SOP qui la contient.
 */
function leadGuideReference(compiled: CompiledGuideResult, sopFileName: string): string {
  const { fileName, bundlePath } = compiled.orchestrator.targetFile;
  return fileName === sopFileName ? bundlePath : compiled.fileName;
}

/**
 * Generates the companion Worker SOP file (`AGENTS.md` or `CLAUDE.md`),
 * strictly separated from Lead routing per Report 04 (target <= 60 lines).
 * `projectScale: 'large'` : la SOP devient les règles communes à tous les agents (`compileLargeSop`).
 */
export function compileProjectSop(
  config: GeneratorConfig,
  compiled: CompiledGuideResult,
  project: ProjectContextInput,
): CompanionDocumentResult {
  const ctx = normalizeProjectContext(project);
  const tool = toolTexts(compiled.orchestrator);
  if (config.projectScale === 'large') {
    const isolation = tool ? tool.isolation : describeIsolation(compiled);
    return compileLargeSop(config, compiled, ctx, config.includeWorktreeIsolation ? isolation : null);
  }
  const { projectName: name, stackSummary: stack, keyPaths: paths, nonGoals, sopTarget } = ctx;
  const doneCmd = sanitizeDoneChecksCmd(config.customDoneChecksCmd).value;

  const isClaudeMd = sopTarget === 'CLAUDE.md';
  const fileName: SopTargetFile = sopTarget;
  const pathHint = isClaudeMd ? '<repo>/CLAUDE.md' : '<repo>/AGENTS.md';
  const orch = compiled.orchestrator;

  const lines: string[] = [
    `# ${name} — SOP Projet (${fileName})`,
    `> **Portée :** ${tool ? 'Sous-agents' : 'Workers'} & agents de code. Ne pas dupliquer ici la matrice de sélection du Lead (${toInlineCode(leadGuideReference(compiled, fileName))}).`,
    '',
    '## 1. Stack & Cartographie',
    `- **Stack :** ${stack}`,
    `- **Répertoires clés :** ${paths}`,
    tool
      ? `- **Outil :** ${orch.shortName}, sans orchestrateur`
      : `- **Orchestrateur :** ${orch.name} (${toInlineCode(orch.worktreeSupport.pathPattern)})`,
    '',
    '## 2. Commandes & Preuves obligatoires (Done Checks)',
    '```bash',
    doneCmd,
    '```',
    '- Exécuter la commande ci-dessus avant de rendre la main et joindre la sortie brute (`exit 0`) + SHA `HEAD`.',
    '- Zéro auto-certification verbale : en cas d’échec outil, retourner `[TOOL_FAILED: <cmd> | exit=<code>]` et stopper.',
    '',
    '## 3. Invariants & Non-Goals',
    `- **Interdits stricts :** ${nonGoals}`,
    '- Limiter les éditions aux fichiers explicitement nommés dans le brief (zéro refactoring opportuniste hors périmètre).',
  ];

  if (config.includeWorktreeIsolation) {
    lines.push(
      tool
        ? `- **Isolation :** ${tool.isolation} ${TOOL_BRANCH_RULE}`
        : `- **Isolation :** 1 worker = 1 worktree dédié (${describeIsolation(compiled)}). Ne jamais écrire sur la branche principale.`,
    );
  }

  if (isClaudeMd && (!tool || orch.id === 'claude-code')) {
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
    '## 4. Escalade & Blocage',
    '- Signaler immédiatement tout prérequis manquant, ambiguïté de spec ou échec bloquant au lieu de contourner un test.',
    tool
      ? '- Au bout de 2 échecs sur la même erreur ou si le contexte approche la zone critique : un sous-agent rend la main au Lead avec l’état exact ; le Lead fige cet état dans `HANDOFF.md`.'
      : '- Au bout de 2 échecs sur la même erreur ou si le contexte approche la zone critique, figer l’état dans `HANDOFF.md` et rendre la main.',
  );

  const markdown = `${lines.join('\n')}\n`;
  const metrics = computeDocumentMetrics(markdown, 'sop', orch);

  return {
    fileName,
    pathHint,
    markdown,
    metrics,
  };
}

/**
 * Generates a structured `HANDOFF.md` template tailored to the active Lead,
 * fallbacks, context limits, and orchestrator rules (Reports 03 & 04).
 */
export function compileHandoffTemplate(
  config: GeneratorConfig,
  compiled: CompiledGuideResult,
  project: ProjectContextInput,
): CompanionDocumentResult {
  const { projectName: name, nonGoals } = normalizeProjectContext(project);
  const doneCmd = sanitizeDoneChecksCmd(config.customDoneChecksCmd).value;
  const tool = toolTexts(compiled.orchestrator);
  const leadId = `${toInlineCode(
    compiled.leadModel
      ? modelLabel(compiled.leadModel, compiled.orchestrator)
      : sanitizeInlineLabel(config.leadModelId) || 'Lead inconnu',
  )}${unusableLeadNote(compiled.orchestrator, compiled.leadModel)}`;
  const reliable = compiled.leadModel?.reliableContextK;
  const contextTrigger = reliable
    ? `seuil contexte fiable Lead (${reliable}K)`
    : `seuil de contexte fiable du Lead non documenté : surveiller la jauge ${tool ? `de contexte ${ofName(compiled.orchestrator.shortName)}` : 'du harnais'}`;
  const fallbackNames =
    compiled.leadFallbacks.length > 0
      ? compiled.leadFallbacks.map((m) => toInlineCode(modelLabel(m, compiled.orchestrator))).join(' → ')
      : 'bascule humaine requise';

  const relayLine = config.singleLeadStrict
    ? `**Mode Lead unique strict :** ${tool ? 'un seul Lead à la fois' : 'aucun sous-orchestrateur A2A'}. Attendre validation humaine avant d’ouvrir une nouvelle session ${leadId}.`
    : `**Repli Lead autorisé :** ouvrir une **session neuve** (ne jamais \`/compact\` une session contaminée) sur ${fallbackNames}.`;

  const lines: string[] = [
    `# HANDOFF — ${name}`,
    `> **Déclencheur :** ${contextTrigger}, quota ≥ 80 %, 3e échec de retry, ou dérive *Non-Goals*.`,
    `> **${tool ? 'Outil' : 'Orchestrateur'} :** ${compiled.orchestrator.name} · **Lead sortant :** ${leadId} (${config.leadEffort})`,
    `> ${relayLine}`,
    '',
    '## 1. Objectif immuable (ne pas reformuler)',
    '- [Décrire en 1–2 phrases le livrable final attendu]',
    '',
    '## 2. Non-Goals & Contraintes figées',
    `- **Interdits stricts :** ${nonGoals}`,
    '- [Ajouter toute règle métier ou périmètre interdit découvert en session]',
    '',
    '## 3. État Git vérifié (preuves brutes)',
    '- **Branche / Worktree :** `<branch-name>` (`<worktree-path>`)',
    '- **Dernier commit (`git rev-parse --short HEAD`) :** `<SHA>`',
    '- **Fichiers modifiés (liste exacte) :**',
    '  - `path/to/file.ts` — [rôle de la modification]',
    '',
    '## 4. Pistes déjà testées et invalidées (éviter les boucles)',
    '- ❌ [Approche écartée + raison factuelle / message d’erreur exact]',
    '',
    '## 5. Done Checks (exécutés vs manquants)',
    `- **Commande de référence :** ${toInlineCode(doneCmd)}`,
    '- [ ] Lint / Typecheck (`exit ?`)',
    '- [ ] Tests unitaires (`exit ?`)',
    '- [ ] Build production (`exit ?`)',
    '',
    '## 6. Prochaine tâche atomique (1 seul lot)',
    '- **Action exacte :** [1 tâche précise, fichiers ciblés, critère de sortie mesurable]',
    `- **${tool ? 'Relecture' : 'Revue croisée'} prévue :** ${
      !config.includeCrossReview
        ? 'désactivée'
        : tool
          ? `${tool.review}, sur **accord utilisateur**, puis CI et relecture humaine`
          : `${toInlineCode(compiled.orchestrator.nativeReview.command)} sur harnais distinct${config.requireExplicitReviewApproval ? ' (**accord utilisateur requis**)' : ''}`
    }`,
  ];

  const markdown = `${lines.join('\n')}\n`;
  const metrics = computeDocumentMetrics(markdown, 'handoff', compiled.orchestrator);

  return {
    fileName: 'HANDOFF.md',
    pathHint: tool ? '<repo>/HANDOFF.md' : '<repo>/HANDOFF.md (ou Artifact Markdown)',
    markdown,
    metrics,
  };
}

/** Identifiant stable d'un document compagnon (onglets du studio, pack ZIP). */
export type CompanionDocumentId = 'sop' | 'handoff' | 'chantier' | 'spec' | 'state';

export interface CompanionDocument extends CompanionDocumentResult {
  id: CompanionDocumentId;
  /** Chemin relatif POSIX dans le dépôt et le pack ZIP (ex. `docs/CHANTIER.md`). */
  bundlePath: string;
  /** Rôle du fichier en une phrase (français), affiché dans le studio et dans INSTALL.md. */
  role: string;
}

/**
 * Tous les documents compagnons, dans l'ordre d'affichage.
 * `simple` (ou absent) : `sop`, `handoff`. `large` : `sop`, `chantier`, `spec`, `state` (STATE.md remplace HANDOFF.md).
 */
export function compileCompanionDocuments(
  config: GeneratorConfig,
  compiled: CompiledGuideResult,
  project: ProjectContextInput,
): CompanionDocument[] {
  const sop = compileProjectSop(config, compiled, project);
  if (config.projectScale === 'large') {
    return [
      { ...sop, id: 'sop', bundlePath: sop.fileName, role: 'Règles communes à tous les agents : rôle, états, preuves, Done Checks' },
      ...compileChantierDocuments(config, compiled, normalizeProjectContext(project)),
    ];
  }
  const handoff = compileHandoffTemplate(config, compiled, project);
  const audience = isStandalone(compiled.orchestrator) ? 'sous-agents' : 'workers';
  return [
    { ...sop, id: 'sop', bundlePath: sop.fileName, role: `SOP des ${audience} : stack, Done Checks, Non-Goals` },
    { ...handoff, id: 'handoff', bundlePath: handoff.fileName, role: 'Gabarit de passation entre sessions' },
  ];
}

// ---------------------------------------------------------------------------
// Snippets natifs
// ---------------------------------------------------------------------------

/**
 * Fichiers locaux ignorés par Git copiés dans chaque worktree. Chemins LITTÉRAUX uniquement
 * (Rapport 01 : `.worktreeinclude` sans globs ni négations sur Orca, sans symlinks sur Paseo).
 */
export const WORKTREE_LOCAL_FILES: readonly string[] = ['.env.local', '.env.test', '.npmrc'];

/** Plafond par règle Antigravity retenu par Takt (Rapport 04 : 12 000 caractères). */
export const ANTIGRAVITY_RULE_MAX_CHARS = 12_000;

/** Chemin (dans le dépôt) du script d'initialisation Node partagé par Traycer, T3 Code et Paradev. */
export const WORKTREE_SETUP_SCRIPT_PATH = 'scripts/takt-setup-worktree.mjs';

/** Modèles de variables sans secret, que les agents tiennent à jour : seuls `.env.*` lisibles et modifiables. */
export const ENV_EXAMPLE_FILES: readonly string[] = ['.env.example', '.env.sample', '.env.template'];

/**
 * Commande du hook Claude Code `PreToolUse` : lit le JSON d'événement sur stdin
 * (`tool_input.file_path`, ou `notebook_path` pour NotebookEdit) et sort en 2 pour `.env`, `.env.*`,
 * `.claude/settings.json` et `.claude/settings.local.json`. `ENV_EXAMPLE_FILES` passent, au nom exact :
 * une autre casse ou une espace finale reste bloquée.
 *
 * Contraintes de portabilité (bash, PowerShell, cmd) : le script JS ne contient aucun `"`, `\`, `$`,
 * backtick, `%`, `!`, `^`, `&`, `<` ni `>` ; il est donc transmis tel quel à `node -e "…"` par n'importe
 * quel shell. Séparateur Windows obtenu par `String.fromCharCode(92)`.
 *
 * Entrée illisible (stdin vide, JSON invalide, valeur non objet) : **fail-closed**, exit 2 avec un message
 * sur stderr. JSON valide sans chemin : exit 0.
 */
export function buildClaudeGuardCommand(): string {
  const script = [
    "let d='';",
    "process.stdin.setEncoding('utf8');",
    "process.stdin.on('data',function(c){d+=c});",
    "process.stdin.on('end',function(){",
    "let p='';",
    'try{',
    'const j=JSON.parse(d.charCodeAt(0)===65279?d.slice(1):d);',
    "if(typeof j==='object'?(j===null||Array.isArray(j)):true){throw 0}",
    'const t=j.tool_input;',
    "p=t?String(t.file_path||t.notebook_path||''):''",
    '}catch(e){',
    "console.error('Takt guard: entree JSON illisible, edition refusee (exit 2)');",
    'process.exit(2)',
    '}',
    "const r=p.split(String.fromCharCode(92)).join('/').split('/').filter(Boolean);",
    `const sample=[${ENV_EXAMPLE_FILES.map((f) => `'${f}'`).join(',')}].includes(r[r.length-1]);`,
    'const s=r.map(function(x){return x.toLowerCase()});',
    "const b=(s[s.length-1]||'').trim();",
    "const q=s[s.length-2]||'';",
    "const claude=q==='.claude'?(b==='settings.json'||b==='settings.local.json'):false;",
    "const secret=sample?false:(b==='.env'||b.indexOf('.env.')===0);",
    'if(secret||claude){',
    "console.error('Takt guard: chemin sensible bloque ('+p+')');",
    'process.exit(2)',
    '}',
    '})',
  ].join('');
  return `node -e "${script}"`;
}

/** Date SSOT (`YYYY-MM-DD`) -> epoch ms UTC, déterministe (Traycer `updatedAt`). */
export function ssotUpdatedAtMs(): number {
  const [y, m, d] = latestDataDate().split('-').map(Number);
  return Date.UTC(y!, (m ?? 1) - 1, d ?? 1);
}

const WORKTREE_SETUP_MJS = [
  '#!/usr/bin/env node',
  '// Généré par Takt — copie les fichiers locaux ignorés par Git du dépôt principal vers ce worktree.',
  `// Usage : node ${WORKTREE_SETUP_SCRIPT_PATH}   (depuis le worktree ; ne copie jamais par-dessus un fichier existant)`,
  "import { copyFileSync, existsSync, mkdirSync, realpathSync } from 'node:fs';",
  "import { execFileSync } from 'node:child_process';",
  "import { dirname, join, resolve } from 'node:path';",
  '',
  `const FILES = ${JSON.stringify(WORKTREE_LOCAL_FILES)};`,
  '',
  "const git = (args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();",
  '',
  '// Le 1er worktree listé par git est toujours le dépôt principal (fiable hors de ../ et des worktrees externes).',
  'function findMainRepo() {',
  '  try {',
  "    const first = git(['worktree', 'list', '--porcelain']).split(/\\r?\\n/).find((l) => l.startsWith('worktree '));",
  "    if (first) return first.slice('worktree '.length);",
  '  } catch {',
  '    // repli ci-dessous',
  '  }',
  "  return dirname(resolve(git(['rev-parse', '--git-common-dir'])));",
  '}',
  '',
  "const top = git(['rev-parse', '--show-toplevel']);",
  'const main = findMainRepo();',
  'if (realpathSync(top) === realpathSync(main)) {',
  "  console.log('Dépôt principal détecté : rien à copier.');",
  '} else {',
  '  for (const f of FILES) {',
  '    const src = join(main, f);',
  '    const dst = join(top, f);',
  '    if (!existsSync(src) || existsSync(dst)) continue;',
  '    mkdirSync(dirname(dst), { recursive: true });',
  '    copyFileSync(src, dst);',
  "    console.log('copié : ' + f);",
  '  }',
  '}',
  '',
].join('\n');

const WORKTREE_SETUP_SH = [
  '#!/usr/bin/env bash',
  '# Généré par Takt — copie les fichiers locaux ignorés par Git du dépôt principal vers ce worktree.',
  '# Usage : bash scripts/setup-worktree.sh   (depuis le worktree ; ne copie jamais par-dessus un fichier existant)',
  'set -euo pipefail',
  '',
  `FILES="${WORKTREE_LOCAL_FILES.join(' ')}"`,
  'top="$(git rev-parse --show-toplevel)"',
  '# Le 1er worktree listé par git est toujours le dépôt principal.',
  'main="$(git worktree list --porcelain | sed -n \'1s/^worktree //p\')"',
  '[ -n "$main" ] || main="$(cd "$top" && cd "$(git rev-parse --git-common-dir)/.." && pwd)"',
  'if [ "$(cd "$main" && pwd -P)" = "$(cd "$top" && pwd -P)" ]; then',
  '  echo "Dépôt principal détecté : rien à copier."',
  '  exit 0',
  'fi',
  'for f in $FILES; do',
  '  if [ -f "$main/$f" ] && [ ! -e "$top/$f" ]; then',
  '    cp "$main/$f" "$top/$f"',
  '    echo "copié : $f"',
  '  fi',
  'done',
  '',
].join('\n');

/** Exposés pour les tests : scripts d'initialisation générés (Node, partagé ; bash, Gas Town). */
export const WORKTREE_SETUP_SCRIPTS = { mjs: WORKTREE_SETUP_MJS, sh: WORKTREE_SETUP_SH } as const;

function pushWorktreeSnippets(
  snippets: HarnessSnippet[],
  orch: CompiledGuideResult['orchestrator'],
): void {
  const wt = orch.worktreeSupport;

  // Outil seul : jamais de script d'initialisation ; `none` = aucune copie documentée, donc aucun fichier.
  if (isStandalone(orch)) {
    if (wt.worktreeInclude === 'gitignore-patterns') {
      snippets.push({
        id: 'worktree-include-patterns',
        title: `${orch.shortName} — .worktreeinclude`,
        fileName: '.worktreeinclude',
        pathHint: '<repo>/.worktreeinclude',
        bundlePath: '.worktreeinclude',
        language: 'text',
        harness: 'orchestrator',
        badge: 'Isolation Worktree',
        reason: `${wt.summary} Le fichier liste les fichiers ignorés par Git à copier dans le worktree : adaptez-le aux vôtres.`,
        issueRefs: [],
        content: `${WORKTREE_LOCAL_FILES.join('\n')}\n`,
      });
    }
    return;
  }

  if (wt.worktreeInclude === 'literal-only') {
    snippets.push({
      id: 'worktree-include-literal',
      title: `${orch.shortName} — .worktreeinclude (chemins littéraux uniquement)`,
      fileName: '.worktreeinclude',
      pathHint: '<repo>/.worktreeinclude',
      bundlePath: '.worktreeinclude',
      language: 'text',
      harness: 'orchestrator',
      badge: 'Isolation Worktree',
      reason: `${orch.name} copie dans chaque worktree les fichiers gitignorés listés ici, en chemins LITTÉRAUX uniquement (ni globs, ni négations, ni symlinks : Rapport 01). Le fichier ne contient volontairement aucun commentaire : un parseur littéral pourrait en lire un comme un chemin.`,
      issueRefs: [],
      content: `${WORKTREE_LOCAL_FILES.join('\n')}\n`,
    });
    return;
  }

  const scriptSnippet = (
    fileName: string,
    language: HarnessSnippet['language'],
    content: string,
    reason: string,
  ): HarnessSnippet => ({
    id: 'worktree-setup-script',
    title: `${orch.shortName} — Script d’initialisation Worktree`,
    fileName: fileName.split('/').pop()!,
    pathHint: `<repo>/${fileName}`,
    bundlePath: fileName,
    language,
    harness: 'orchestrator',
    badge: 'Isolation Worktree',
    reason,
    issueRefs: [],
    content,
  });

  const nodeScriptReason = `Copie les fichiers locaux ignorés (${WORKTREE_LOCAL_FILES.join(', ')}) du dépôt principal vers le worktree, sans jamais écraser. Le dépôt principal est retrouvé par git worktree list --porcelain (1er worktree listé), avec repli sur git rev-parse --git-common-dir : fiable quel que soit l'emplacement du worktree (rien ne suppose qu'il soit dans ../). Nécessite Node ≥ 18 et git.`;

  switch (orch.id) {
    case 'traycer': {
      const env = {
        setup: {
          default: `node ${WORKTREE_SETUP_SCRIPT_PATH}`,
          macos: null,
          linux: null,
          windows: null,
        },
        teardown: { default: '', macos: null, linux: null, windows: null },
        updatedAt: ssotUpdatedAtMs(),
      };
      snippets.push({
        id: 'traycer-environment-json',
        title: 'Traycer — .traycer/environment.json (setup / teardown)',
        fileName: 'environment.json',
        pathHint: '<repo>/.traycer/environment.json',
        bundlePath: '.traycer/environment.json',
        language: 'json',
        harness: 'orchestrator',
        badge: 'Isolation Worktree',
        reason:
          'Format documenté (docs.traycer.ai/concepts/worktrees/scripts) : setup et teardown ont les 4 clés default/macos/linux/windows (null = repli sur default, "" = aucun script) et updatedAt (epoch ms) est obligatoire, sinon Traycer ignore tout le fichier. Ici updatedAt = date du SSOT (déterministe) ; Traycer le réécrit à chaque sauvegarde. Le fichier est lu depuis la branche du worktree : le committer. Non documenté par Traycer : variables d’environnement du script et type shell sous Windows ; le script Node ne dépend ni des unes ni de l’autre.',
        issueRefs: [],
        content: `${JSON.stringify(env, null, 2)}\n`,
      });
      snippets.push(scriptSnippet(WORKTREE_SETUP_SCRIPT_PATH, 'text', WORKTREE_SETUP_MJS, nodeScriptReason));
      return;
    }
    case 't3code': {
      const t3Json = {
        $schema: 'https://t3.codes/schema/t3.json',
        scripts: [
          {
            name: 'Takt — copier les fichiers locaux',
            command: `node ${WORKTREE_SETUP_SCRIPT_PATH}`,
            runOnWorktreeCreate: true,
            async: false,
          },
        ],
      };
      snippets.push({
        id: 't3code-worktree-json',
        title: 'T3 Code — Script runOnWorktreeCreate (t3.json)',
        fileName: 't3.json',
        pathHint: '<repo>/t3.json',
        bundlePath: 't3.json',
        language: 'json',
        harness: 'orchestrator',
        badge: 'Contournement #6905',
        reason:
          'T3 Code ne supporte pas .worktreeinclude nativement (#6905). Schéma https://t3.codes/schema/t3.json : runOnWorktreeCreate est un booléen porté par un élément du tableau scripts (name + command obligatoires) ; async:false fait attendre l’agent. FUSIONNER avec le scripts[] existant (≤ 50). Le script est ignoré pour les worktrees créés par un agent sous Full access. Non documenté : répertoire d’exécution exact (la doc dit « racine du projet ») et variables d’environnement ; le script Node utilise git, pas ces variables.',
        issueRefs: ['t3code#6905'],
        content: `${JSON.stringify(t3Json, null, 2)}\n`,
      });
      snippets.push(scriptSnippet(WORKTREE_SETUP_SCRIPT_PATH, 'text', WORKTREE_SETUP_MJS, nodeScriptReason));
      return;
    }
    case 'paradev': {
      const config = { setup: [`node ${WORKTREE_SETUP_SCRIPT_PATH}`], teardown: [] as string[] };
      snippets.push({
        id: 'paradev-config-json',
        title: 'Paradev — .paradev/config.json (setup / teardown)',
        fileName: 'config.json',
        pathHint: '<repo>/.paradev/config.json',
        bundlePath: '.paradev/config.json',
        language: 'json',
        harness: 'orchestrator',
        badge: 'Isolation Worktree',
        reason:
          'Format documenté (docs.paradev.com/setup-teardown-scripts) : setup et teardown sont des tableaux de commandes exécutées dans le worktree ; teardown vide = aucune action. La clé run est volontairement omise (aucune commande de lancement à imposer). Dépôts créés avant le renommage : le fichier peut vivre dans .superset/config.json. Incohérence documentaire connue : certaines pages de skills citent .paradev/config.toml (à vérifier dans votre build). Si ce fichier existe déjà, FUSIONNER.',
        issueRefs: [],
        content: `${JSON.stringify(config, null, 2)}\n`,
      });
      snippets.push(scriptSnippet(WORKTREE_SETUP_SCRIPT_PATH, 'text', WORKTREE_SETUP_MJS, nodeScriptReason));
      return;
    }
    default:
      snippets.push(
        scriptSnippet(
          'scripts/setup-worktree.sh',
          'bash',
          WORKTREE_SETUP_SH,
          `${orch.name} n’a aucun hook de création de worktree documenté (Rapport 01) : ce script bash copie les fichiers locaux ignorés (${WORKTREE_LOCAL_FILES.join(', ')}) du dépôt principal vers le worktree sans jamais écraser, et doit être lancé depuis le worktree (à la main ou depuis votre formule / votre script de démarrage). Le dépôt principal est retrouvé par git worktree list --porcelain. Les ports et bases de test par worker ne sont pas gérés ici.`,
        ),
      );
  }
}

/**
 * Generates ready-to-paste native harness & orchestrator configuration snippets
 * strictly scoped to the user's active harnesses and target orchestrator.
 *
 * `project` (facultatif) précise le fichier SOP (`opencode.json`) ; défaut : `AGENTS.md`.
 */
export function generateHarnessSnippets(
  config: GeneratorConfig,
  compiled: CompiledGuideResult,
  project?: Pick<ProjectContextInput, 'sopTarget'>,
): HarnessSnippet[] {
  const snippets: HarnessSnippet[] = [];
  const orch = compiled.orchestrator;
  const activeHarnesses = new Set<HarnessId>(
    [...config.enabledHarnesses, ...compiled.activeModels.map((m) => m.harness)].filter(
      (h) => !isStandalone(orch) || orch.supportedHarnesses.includes(h),
    ),
  );
  const sopTarget: SopTargetFile = project?.sopTarget === 'CLAUDE.md' ? 'CLAUDE.md' : 'AGENTS.md';

  // 1. Claude Code (.claude/settings.json)
  if (activeHarnesses.has('claude')) {
    const hasFable = compiled.activeModels.some((m) => m.id === 'claude-fable-5-2');
    const claudeSettings = {
      permissions: {
        deny: [
          'Read(.env)',
          'Read(.env.*)',
          // « ! » ne découpe que les règles listées avant lui : garder ces exceptions après `.env.*`.
          ...ENV_EXAMPLE_FILES.map((f) => `Read(!${f})`),
          'Read(//proc/self/environ)',
          'Edit(.env)',
          'Edit(.env.*)',
          ...ENV_EXAMPLE_FILES.map((f) => `Edit(!${f})`),
          'Edit(.claude/settings.json)',
          'Edit(.claude/settings.local.json)',
          'Bash(rm -rf *)',
          'Bash(git push --force*)',
        ],
      },
      hooks: {
        PreToolUse: [
          {
            matcher: 'Edit|Write|MultiEdit|NotebookEdit',
            hooks: [{ type: 'command', command: buildClaudeGuardCommand() }],
          },
        ],
      },
    };

    snippets.push({
      id: 'claude-settings',
      title: 'Claude Code — Verrous permissions & hooks',
      fileName: 'settings.json',
      pathHint: '<repo>/.claude/settings.json',
      bundlePath: '.claude/settings.json',
      language: 'json',
      harness: 'claude',
      badge: 'Sécurité & Sous-agents',
      reason:
        'Les sous-agents Claude Code peuvent ignorer CLAUDE.md après /compact (#59309). Placer les interdits dans permissions.deny et un hook PreToolUse verrouille les fichiers sensibles hors-prompt (exiger Claude Code ≥ 2.1.179). Le hook lit le JSON d’événement sur stdin (tool_input.file_path) et sort en 2 pour .env, .env.*, .claude/settings.json et .claude/settings.local.json. Exceptions, au nom exact : .env.example, .env.sample et .env.template (modèles sans secret) restent lisibles et modifiables ; dans permissions.deny, les règles « ! » les retirent de .env.* et doivent rester après elles (docs « permissions »). La version de Claude Code qui introduit ces exceptions n’est pas documentée. La même commande tourne sous bash, PowerShell et cmd (aucun guillemet ni antislash dans le script) et exige node dans le PATH. Entrée illisible : fail-closed (exit 2, message sur stderr). permissions.deny garde la main même sans node ; syntaxe des chemins : docs « permissions » (« // » = absolu ; « Bash(git push --force* » couvre aussi --force-with-lease). FUSIONNER avec votre settings.json existant (listes deny et hooks.PreToolUse à concaténer).',
      issueRefs: ['claude-code#59309', 'CVE-2026-45786', ...(hasFable ? ['claude-code#117597'] : [])],
      content: `${JSON.stringify(claudeSettings, null, 2)}\n`,
    });
  }

  // 2. Codex CLI (.codex/config.toml)
  if (activeHarnesses.has('codex')) {
    // Outil seul : le réglage de session suit le Lead du guide, pour ne pas le contredire.
    const guideLead = isStandalone(orch) && compiled.leadModel?.harness === 'codex' ? compiled.leadModel : undefined;
    const codexLead =
      guideLead?.id ??
      compiled.activeModels.find((m) => m.id === 'gpt-6.3-astra')?.id ??
      compiled.activeModels.find((m) => m.harness === 'codex')?.id ??
      'gpt-6.3-astra';
    const codexEffort = guideLead?.supportedEfforts.includes(config.leadEffort) ? config.leadEffort : 'high';

    const tomlLines = [
      '# Généré par Takt — Garde-fous Codex CLI (Rapport 03)',
      '# Maintenir AGENTS.md sous 32 KiB (plafond dur Codex, project_doc_max_bytes) : voir la SOP.',
      `model = "${codexLead}"`,
      `model_reasoning_effort = "${codexEffort}"`,
      '',
      '# Évite la falaise tarifaire rétroactive ×2 entrée / ×1,5 sortie dès 272K tokens (codex#32486)',
      'model_auto_compact_token_limit = 270000',
      '',
      '# Demande l’approbation avant les commandes sensibles (valeurs documentées : on-request | never).',
      'approval_policy = "on-request"',
      '',
      '# Sous-agents (codex#13491) : aucune clé documentée ne contrôle le fork de contexte ni la profondeur ;',
      '# seul le nombre de threads de sous-agents ouverts en parallèle est plafonné.',
      '[agents]',
      'max_concurrent_threads_per_session = 3',
    ];

    snippets.push({
      id: 'codex-config',
      title: 'Codex CLI — Anti-falaise 272K & sous-agents bornés',
      fileName: 'config.toml',
      pathHint: '~/.codex/config.toml ou <repo>/.codex/config.toml',
      bundlePath: '.codex/config.toml',
      language: 'toml',
      harness: 'codex',
      badge: 'Quotas & Stabilité',
      reason:
        'La gamme GPT-6 double son coût rétroactivement au-delà de 272K tokens (#32486) : ce bloc plafonne la compaction à 270000. La clé fork_context n’est pas documentée par Codex et a été retirée (#13491) ; les sous-agents sont bornés par la clé documentée agents.max_concurrent_threads_per_session (alias legacy : agents.max_threads). Un .codex/config.toml de projet n’est lu que si le projet est approuvé (trust) ; clés model_provider, notify, profiles… ignorées au niveau projet. FUSIONNER avec votre config.toml existant (une table [agents] ne peut apparaître qu’une fois).',
      issueRefs: ['codex#32486', 'codex#13491', 'codex#28316'],
      content: `${tomlLines.join('\n')}\n`,
    });
  }

  // 3. Antigravity (règle workspace .agents/rules/takt-guards.md)
  if (activeHarnesses.has('antigravity')) {
    const hasHydrogen = compiled.activeModels.some((m) => m.id === 'gemini-4-hydrogen');
    const hasHelium = compiled.activeModels.some((m) => m.id === 'gemini-helium');
    const hasCarbon = compiled.activeModels.some((m) => m.id === 'gemini-4-carbon');

    const rules: string[] = [
      '**Cache Neon/Carbon (#1665 / #2713) :** ne jamais lancer de commande bloquante > 25 s dans la boucle agent (serveurs dev, watchers, builds lents) et ne jamais modifier `thought_level` en cours de session.',
      '**Anti-saturation disque (#1641) :** exécuter Vite/Jest/tests avec `--quiet` ou hors agent sur `agy ≥ 1.5.31`.',
      '**Validation explicite ACP (#2709) :** attendre un marqueur d’approbation humain avant toute édition après un plan.',
      ...(hasCarbon
        ? ['**Gemini Carbon :** effort `medium` (ou `high` en impasse) uniquement — `xhigh`/`max` provoquent HTTP 400.']
        : []),
      ...(hasHydrogen
        ? ['**Gemini Hydrogen :** interdire `xhigh` (sur-consommation 3–5×), plafonner < 250K et couper au 1er jeton `\\x0c`.']
        : []),
      ...(hasHelium
        ? ['**Gemini Helium :** exiger `high`/`xhigh` en code (chute et hallucinations en `low`/`minimal`), lots courts < 5 min (#2712).']
        : []),
    ];

    const agyLines = [
      '---',
      'trigger: always_on',
      'description: "Garde-fous Takt : cache, disque et validation ACP"',
      '---',
      '# Règles Antigravity (agy ≥ 1.5.31) — Garde-fous Cache & Disque',
      `> Plafond Takt : ${ANTIGRAVITY_RULE_MAX_CHARS.toLocaleString('fr-FR')} caractères par règle (Rapport 04).`,
      '',
      ...rules.map((rule, i) => `${i + 1}. ${rule}`),
    ];

    snippets.push({
      id: 'antigravity-rules',
      title: 'Antigravity (agy) — Règles cache, disque & ACP',
      fileName: 'takt-guards.md',
      pathHint: '<repo>/.agents/rules/takt-guards.md',
      bundlePath: '.agents/rules/takt-guards.md',
      language: 'markdown',
      harness: 'antigravity',
      badge: 'Cache & Quota',
      reason:
        'Protège contre l’éviction du prompt cache Neon dès 25–30 s (#1665), les logs quadratiques disque (#1641) et la traversée silencieuse de exit_plan_mode sur ACP (#2709). Règle workspace .agents/rules/*.md (ancien chemin : .agent/rules/) ; le frontmatter trigger est obligatoire (sinon la règle est silencieusement ignorée). Plafond Takt de 12 000 caractères (Rapport 04) ; la doc Antigravity publie 24 000 octets par fichier.',
      issueRefs: ['antigravity-cli#1665', 'antigravity-cli#1641', 'antigravity-cli#2709'],
      content: `${agyLines.join('\n')}\n`,
    });
  }

  // 4. Isolation worktree propre à l'orchestrateur
  if (config.includeWorktreeIsolation) {
    pushWorktreeSnippets(snippets, orch);
  }

  // 5. Paseo : profil Lead porté par agentProfiles (jamais par appendSystemPrompt global)
  if (orch.id === 'paseo') {
    const leadHarness = compiled.leadModel ? getEffectiveHarness(compiled.leadModel, orch) : null;
    const blocked = new Set(orch.forbiddenLeadHarnesses.map((f) => f.harness));
    const provider: HarnessId =
      leadHarness && !blocked.has(leadHarness)
        ? leadHarness
        : (orch.supportedHarnesses.find((h) => !blocked.has(h) && activeHarnesses.has(h)) ?? 'claude');
    const profile = {
      id: 'takt-lead',
      name: 'Takt Lead',
      provider,
      ...(compiled.leadModel && leadHarness === provider ? { model: compiled.leadModel.id } : {}),
      systemPrompt: compiled.markdown,
      notes:
        'Profil Lead généré par Takt : le guide de routage est porté par systemPrompt (nouveaux agents de ce profil). Ne jamais le recopier dans daemon.appendSystemPrompt global.',
    };
    const paseoFragment = { daemon: { agentProfiles: [profile] } };
    snippets.push({
      id: 'paseo-profiles-guard',
      title: 'Paseo — Profil Lead (daemon.agentProfiles)',
      fileName: 'agent-profiles.json',
      pathHint: '~/.paseo/config.json → daemon.agentProfiles (ou Paseo Settings)',
      bundlePath: 'hors-depot/paseo/agent-profiles.json',
      language: 'json',
      harness: 'orchestrator',
      badge: 'Contournement #2231 (avant 0.17)',
      reason:
        'Avant Paseo 0.17, un appendSystemPrompt global fait perdre son confinement lecture seule à Codex Plan mode (#2231 / #9604 ; corrigé le 16 nov. 2026, livré à partir de 0.17) : sur ces versions, laisser daemon.appendSystemPrompt vide et porter le guide dans agentProfiles. Schéma strict de config.json (paseo.sh/schemas/paseo.config.v1.json, clés inconnues rejetées) : { id, name, provider, model, modeId, thinkingOptionId, systemPrompt, notes }. modeId et thinkingOptionId sont omis : la doc Paseo ne publie aucune valeur autorisée (chaînes libres dépendant du provider et du modèle) ; choisissez-les dans Settings (ils s’affichent dans l’éditeur de profil) puis ajoutez-les au profil. provider et model reprennent les identifiants Takt : à vérifier dans le sélecteur Paseo. FUSIONNER dans daemon.agentProfiles existant, sans remplacer le fichier.',
      issueRefs: ['paseo#2231', 'paseo#9604'],
      content: `${JSON.stringify(paseoFragment, null, 2)}\n`,
    });
  }

  // 6. OpenCode
  if (activeHarnesses.has('opencode')) {
    const opencodeMeta = governanceData.harnesses.find((h) => h.id === 'opencode');
    const openCodeJson = {
      $schema: 'https://opencode.ai/config.json',
      instructions: [sopTarget],
      compaction: { auto: true },
    };
    snippets.push({
      id: 'opencode-config',
      title: 'OpenCode — Configuration minimale & compaction',
      fileName: 'opencode.json',
      pathHint: '<repo>/opencode.json',
      bundlePath: 'opencode.json',
      language: 'json',
      harness: 'opencode',
      badge: 'Cache & Compaction',
      reason: `${
        opencodeMeta?.notes ??
        'Exiger OpenCode ≥ v2.3.2 pour le cache GPT-6.2 et compacter manuellement à 30–40 % sur Gemini.'
      } Clés documentées (opencode.ai/docs/config) : instructions (fichiers chargés en plus de ceux découverts) et compaction.auto ; la clé compaction.prune est absente de la doc et n’est plus générée. FUSIONNER avec votre opencode.json existant.`,
      issueRefs: [],
      content: `${JSON.stringify(openCodeJson, null, 2)}\n`,
    });
  }

  return snippets;
}
