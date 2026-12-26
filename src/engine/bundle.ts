import { strToU8, zipSync, type Zippable } from 'fflate';
import { governanceData } from '../data/ssot';
import { PROJECT_CONTEXT_LIMITS, type GeneratorConfig, type HarnessId } from '../types/schema';
import { sanitizeDoneChecksCmd, toInlineCode, type CompiledGuideResult } from './compiler';
import {
  DEFAULT_PROJECT_CONTEXT,
  compileCompanionDocuments,
  generateHarnessSnippets,
  normalizeProjectContext,
  sanitizeProjectField,
  type HarnessSnippet,
  type ProjectContextInput,
} from './companion';
import {
  CHANTIER_PATH,
  SPEC_PATH,
  STATE_PATH,
  hasChantierLeads,
  isStandalone,
  leadGuideLocation,
  toolTexts,
} from './chantierGuide';

/** Un fichier du pack : chemin relatif POSIX (racine du dépôt) + contenu texte UTF-8. */
export interface InstallPackFile {
  path: string;
  content: string;
}

export interface InstallPack {
  /** `takt-<orchestrateur>-<projet>.zip`, ASCII et sûr sous Windows. */
  fileName: string;
  files: InstallPackFile[];
}

/** Dossier du pack réservé aux contenus qui se collent dans une interface ou vivent hors du dépôt. */
export const OUT_OF_REPO_DIR = 'hors-depot';

// ---------------------------------------------------------------------------
// Chemins et noms de fichiers
// ---------------------------------------------------------------------------

const WINDOWS_RESERVED_RE = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;
const SEGMENT_RE = /^[A-Za-z0-9._-]+$/;
const MAX_SEGMENT_LENGTH = 120;
const MAX_PATH_LENGTH = 240;

/**
 * Valide un chemin de pack : relatif, POSIX, sans `..`, ni segment vide, ni caractère interdit sous
 * Windows, ni nom de périphérique réservé. Lève une `Error` explicite sinon.
 */
export function assertSafePackPath(path: string): void {
  const fail = (why: string): never => {
    throw new Error(`Chemin de pack invalide « ${path} » : ${why}.`);
  };
  if (typeof path !== 'string' || path === '') return fail('chemin vide');
  if (path.length > MAX_PATH_LENGTH) return fail(`plus de ${MAX_PATH_LENGTH} caractères`);
  if (path.startsWith('/')) return fail('chemin absolu');
  if (path.includes('\\')) return fail('antislash interdit (chemins POSIX uniquement)');
  for (const segment of path.split('/')) {
    if (segment === '') return fail('segment vide (« // » ou « / » final)');
    if (segment === '.' || segment === '..') return fail(`segment « ${segment} » interdit`);
    if (segment.length > MAX_SEGMENT_LENGTH) return fail(`segment de plus de ${MAX_SEGMENT_LENGTH} caractères`);
    if (!SEGMENT_RE.test(segment)) return fail(`caractère interdit dans « ${segment} » (autorisés : A-Z a-z 0-9 . _ -)`);
    if (segment.endsWith('.')) return fail(`segment « ${segment} » terminé par un point (interdit sous Windows)`);
    if (WINDOWS_RESERVED_RE.test(segment)) return fail(`nom réservé Windows « ${segment} »`);
  }
}

/**
 * Vérifie les chemins d'un pack : chacun est sûr, aucun doublon (casse ignorée : Windows et macOS
 * traitent `A.md` et `a.md` comme un seul fichier), et aucun fichier ne coïncide avec un dossier.
 */
export function assertUniquePackPaths(paths: readonly string[]): void {
  const seen = new Map<string, string>();
  for (const path of paths) {
    assertSafePackPath(path);
    const key = path.toLowerCase();
    const previous = seen.get(key);
    if (previous !== undefined) {
      throw new Error(
        previous === path
          ? `Chemin de pack en double : « ${path} ».`
          : `Chemins de pack en conflit (casse ignorée) : « ${previous} » et « ${path} ».`,
      );
    }
    seen.set(key, path);
  }
  for (const [key, path] of seen) {
    const parts = key.split('/');
    for (let i = 1; i < parts.length; i += 1) {
      const dir = parts.slice(0, i).join('/');
      const clash = seen.get(dir);
      if (clash !== undefined) {
        throw new Error(`Conflit de pack : « ${clash} » est à la fois un fichier et le dossier de « ${path} ».`);
      }
    }
  }
}

/** Nom de projet -> segment ASCII minuscule (`a-z0-9-`), 40 caractères max, `projet` si rien ne subsiste. */
export function slugifyForFileName(raw: string, fallback = 'projet'): string {
  const slug = raw
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
  return slug || fallback;
}

/**
 * Nom du ZIP : `takt-<orchestrateur>-<projet>.zip`. Commence toujours par `takt-` (jamais un nom de
 * périphérique Windows), n'a ni espace ni point final, et se limite à `[a-z0-9.-]`.
 */
export function buildPackFileName(orchestratorId: string, projectName: string): string {
  return `takt-${slugifyForFileName(orchestratorId, 'orchestrateur')}-${slugifyForFileName(projectName)}.zip`;
}

// ---------------------------------------------------------------------------
// INSTALL.md
// ---------------------------------------------------------------------------

/** Fichiers susceptibles d'exister déjà dans le dépôt : à FUSIONNER, jamais à écraser. */
const MERGE_TIPS: Readonly<Record<string, string>> = {
  'AGENTS.md': 'ajoutez les sections de la SOP à la suite de votre contenu, sans remplacer vos règles.',
  'CLAUDE.md': 'ajoutez les sections de la SOP à la suite de votre contenu, sans remplacer vos règles.',
  '.claude/settings.json': 'fusionnez les clés ; concaténez `permissions.deny` et `hooks.PreToolUse` avec vos listes, en gardant les règles `!` après `.env.*` (placées avant, elles sont sans effet).',
  '.codex/config.toml': 'fusionnez les clés ; la table `[agents]` ne peut apparaître qu’une seule fois.',
  'opencode.json': 'fusionnez les clés (`instructions` : ajoutez l’entrée à votre liste).',
  't3.json': 'ajoutez le script au tableau `scripts` existant (50 scripts maximum).',
  '.paradev/config.json': 'ajoutez la commande aux tableaux `setup` / `teardown` existants.',
  '.traycer/environment.json': 'conservez vos scripts existants : ajoutez la commande aux clés `setup` de chaque OS.',
  '.worktreeinclude': 'ajoutez les lignes manquantes, une par fichier, sans jamais de glob.',
  [`${OUT_OF_REPO_DIR}/paseo/agent-profiles.json`]:
    'ajoutez le profil à `daemon.agentProfiles` de `~/.paseo/config.json` ; ne remplacez pas le fichier (clés inconnues rejetées).',
  [CHANTIER_PATH]: 'intégrez les sections du pack à votre fichier sans supprimer vos règles.',
  [SPEC_PATH]: 'ne remplacez jamais une spec déjà rédigée : reportez-y les rubriques qui manquent.',
  [STATE_PATH]: 'ne remplacez jamais un état en cours : conservez-le et reportez-y les rubriques qui manquent.',
};

function describeDestination(path: string): string {
  if (path.startsWith(`${OUT_OF_REPO_DIR}/paseo/`)) {
    return 'hors du dépôt : `~/.paseo/config.json` → `daemon.agentProfiles` (ou éditeur de profils des Settings Paseo)';
  }
  if (path.startsWith(`${OUT_OF_REPO_DIR}/`)) return 'hors du dépôt (voir l’étape correspondante)';
  if (path.startsWith('home/')) return `\`~/${path.slice('home/'.length)}\` (hors du dépôt)`;
  return `\`<racine du dépôt>/${path}\``;
}

function cell(text: string): string {
  return text.replace(/\|/g, '\\|');
}

function describeLeadChannel(compiled: CompiledGuideResult): string[] {
  const orch = compiled.orchestrator;
  const guide = orch.targetFile.bundlePath;
  const note = `*Canal Lead :* ${orch.targetFile.channelNote}`;
  switch (orch.id) {
    case 'traycer':
      return [
        `Versez ${toInlineCode(guide)} dans le dépôt (guide **workspace**, lu avant le guide global \`~/.traycer/agent-selection-guide.md\` ; pour un guide global, copiez-le à cet endroit ou collez-le dans *Settings → Agent selection*).`,
        note,
      ];
    case 'paseo':
      return [
        `Le guide est porté par le profil \`takt-lead\` (champ \`systemPrompt\`, voir l’étape « hors du dépôt ») ; ${toInlineCode(guide)} n’est qu’une copie de référence dans le dépôt. Laissez \`daemon.appendSystemPrompt\` **vide**.`,
        note,
      ];
    case 'agent-orchestrator':
      return [
        `Fournissez le contenu de ${toInlineCode(guide)} à l’option \`--orchestrator-rules\` (Lead seul) ; les workers reçoivent \`--agent-rules-file\` et \`AGENTS.md\`. **Piège :** \`ao project set-config\` / \`--config-json\` remplace toute la configuration projet : relisez la configuration actuelle, fusionnez, puis réinjectez l’objet complet.`,
        note,
      ];
    case 'gastown':
      return [
        `Copiez ${toInlineCode(guide)} vers \`~/gt/directives/mayor.md\` (directives du Town) ou vers le dossier \`directives/\` de votre Rig ; sous Gas City, le gabarit est \`agents/mayor/prompt.template.md\`.`,
        note,
      ];
    default:
      return [
        `Versez ${toInlineCode(guide)} dans le dépôt, puis chargez-le explicitement dans le **premier prompt du Lead** (par exemple \`@${guide}\`).`,
        note,
      ];
  }
}

function describeWorktreeStep(compiled: CompiledGuideResult, snippets: readonly HarnessSnippet[]): string[] {
  const orch = compiled.orchestrator;
  const tool = toolTexts(orch);
  if (tool) return [tool.installWorktrees];
  const ids = new Set(snippets.map((s) => s.id));
  const out: string[] = [];
  if (ids.has('worktree-include-literal')) {
    out.push(
      `${orch.shortName} copie dans chaque worktree les fichiers listés dans \`.worktreeinclude\` (chemins littéraux : pas de glob, pas de négation, pas de commentaire). Adaptez la liste à vos fichiers locaux ignorés par Git.`,
    );
  }
  if (ids.has('traycer-environment-json')) {
    out.push(
      'Committez `.traycer/environment.json` **et** `scripts/takt-setup-worktree.mjs` : Traycer lit le fichier depuis la branche du worktree créé (setup annulé après 5 min sans sortie). Node ≥ 18 et git doivent être disponibles.',
    );
  }
  if (ids.has('t3code-worktree-json')) {
    out.push(
      'Fusionnez le script `runOnWorktreeCreate` dans `t3.json` et versez `scripts/takt-setup-worktree.mjs` (Node ≥ 18, git). Il est ignoré pour les worktrees créés par un agent sous Full access.',
    );
  }
  if (ids.has('paradev-config-json')) {
    out.push(
      'Fusionnez `.paradev/config.json` et versez `scripts/takt-setup-worktree.mjs` (Node ≥ 18, git). Dépôts antérieurs au renommage : le fichier peut vivre dans `.superset/config.json`.',
    );
  }
  if (ids.has('worktree-setup-script') && orch.id === 'gastown') {
    out.push(
      'Aucun hook de worktree n’est documenté pour Gas Town : lancez `bash scripts/setup-worktree.sh` depuis chaque worktree (ou appelez-le depuis votre formule). Les ports et bases de test par worker ne sont pas gérés.',
    );
  }
  return out;
}

/** Génère `INSTALL.md` (français, étapes numérotées, propre à l'orchestrateur). */
function buildInstallMarkdown(
  config: GeneratorConfig,
  compiled: CompiledGuideResult,
  project: ProjectContextInput,
  snippets: readonly HarnessSnippet[],
  files: readonly InstallPackFile[],
  roles: ReadonlyMap<string, string>,
): string {
  const orch = compiled.orchestrator;
  const large = config.projectScale === 'large';
  const standalone = isStandalone(orch);
  const leads = hasChantierLeads(orch);
  const agents = standalone ? 'sous-agents' : 'workers';
  const done = sanitizeDoneChecksCmd(config.customDoneChecksCmd);
  const active = new Set<HarnessId>(
    [...config.enabledHarnesses, ...compiled.activeModels.map((m) => m.harness)].filter(
      (h) => !standalone || orch.supportedHarnesses.includes(h),
    ),
  );
  const paths = files.map((f) => f.path);
  const hasOutOfRepo = paths.some((p) => p.startsWith(`${OUT_OF_REPO_DIR}/`));
  const mergeable = paths.filter((p) => Object.prototype.hasOwnProperty.call(MERGE_TIPS, p));

  const lines: string[] = [
    `# Installation du pack Takt — ${orch.name} · ${project.projectName}`,
    '',
    `> Pack généré par Takt (données du ${governanceData.updatedAt}). Ce guide décrit où placer chaque fichier et comment vérifier l’installation.`,
    '',
    '## ⚠️ FUSIONNER, ne jamais écraser',
    '',
    'Plusieurs fichiers du pack **existent peut-être déjà** dans votre dépôt ou sur votre machine. **Fusionnez** leur contenu avec l’existant : ne remplacez jamais un fichier par la version du pack sans l’avoir comparée (`git diff` avant de valider).',
    '',
    ...(mergeable.length > 0
      ? [
          'Fichiers concernés dans ce pack :',
          '',
          ...mergeable.map(
            (p) =>
              `- ${toInlineCode(p)} : ${
                standalone && p === '.worktreeinclude' ? 'ajoutez les lignes manquantes (syntaxe `.gitignore`).' : MERGE_TIPS[p]
              }`,
          ),
          '',
        ]
      : []),
    '## Contenu du pack',
    '',
    '| Fichier du pack | Destination | Rôle |',
    '|---|---|---|',
    ...files
      .filter((f) => f.path !== 'INSTALL.md')
      .map((f) => `| ${cell(toInlineCode(f.path))} | ${cell(describeDestination(f.path))} | ${cell(roles.get(f.path) ?? '')} |`),
    '',
    '## Étapes',
    '',
  ];

  const steps: string[][] = [];
  steps.push([
    `**Relisez la commande Done Checks** avant toute chose : ${toInlineCode(done.value)}. Vos agents l’exécuteront telle quelle. Si cette configuration provient d’un **lien reçu** (\`#config=…\`) ou d’un import, considérez-la comme non fiable et vérifiez chaque commande.`,
    ...done.warnings.map((w) => `   - ${w}`),
  ]);
  steps.push([
    `Dézippez le pack dans un dossier temporaire, puis comparez-le à votre dépôt (\`git status\`, \`git diff\`). Travaillez sur une branche dédiée${standalone ? ' si le dépôt a déjà du code' : ''}.`,
  ]);
  const openStandard = standalone ? `lue par ${orch.shortName}` : 'standard ouvert lu par Codex et la plupart des harnais';
  steps.push([
    `Copiez les fichiers du dépôt à leur emplacement (tableau ci-dessus), en **fusionnant** ceux qui existent déjà. ${large ? 'Règles communes à tous les agents' : `SOP des ${agents}`} : ${toInlineCode(project.sopTarget)} (${project.sopTarget === 'CLAUDE.md' ? 'lue par Claude Code' : openStandard}).`,
    ...(paths.includes('.codex/config.toml')
      ? ['   - Codex ne lit le `.codex/config.toml` d’un projet que si ce projet est approuvé (*trusted*) ; sinon, fusionnez-le dans `~/.codex/config.toml`.']
      : []),
  ]);
  if (project.sopTarget === 'AGENTS.md' && active.has('claude')) {
    steps.push([
      'Claude Code lit `AGENTS.md` (depuis la version 2.1.277) si le dépôt n’a ni `CLAUDE.md` ni `CLAUDE.local.md` ; s’il en a un, `AGENTS.md` est masqué. **Dans ce cas seulement** (ou avec une version plus ancienne), ajoutez ce **pont** dans `CLAUDE.md` à la racine (préférable à un lien symbolique, cassé sous Windows) :',
      '',
      '   ```md',
      '   @AGENTS.md',
      '   ```',
    ]);
  }
  if (project.sopTarget === 'CLAUDE.md' && orch.id === 'antigravity') {
    steps.push([
      'Antigravity ne lit pas le `CLAUDE.md` d’un projet : choisissez `AGENTS.md` comme SOP (régénérez le pack) ou copiez la SOP sous ce nom.',
    ]);
  }
  if (project.sopTarget === 'CLAUDE.md' && active.has('codex')) {
    steps.push([
      'Codex lit `AGENTS.md`, pas `CLAUDE.md` : si Codex est actif, choisissez `AGENTS.md` comme SOP (régénérez le pack) ou copiez la SOP sous ce nom.',
    ]);
  }
  const audience =
    large && leads
      ? `ce guide est destiné au Lead et aux leads de chantier, jamais aux ${agents}.`
      : `ce guide n’est destiné qu’au Lead, jamais aux ${agents}.`;
  steps.push([
    `**Chargez le guide du Lead** — ${audience}`,
    ...describeLeadChannel(compiled).map((l) => `   - ${l}`),
    ...(large && leads
      ? [`   - Les leads de chantier lisent ${toInlineCode(leadGuideLocation(orch))}, chemin indiqué dans ${toInlineCode(CHANTIER_PATH)} : le fichier doit s’y trouver.`]
      : []),
  ]);
  const worktree = config.includeWorktreeIsolation ? describeWorktreeStep(compiled, snippets) : [];
  if (worktree.length > 0) steps.push(['**Isolation des worktrees :**', ...worktree.map((l) => `   - ${l}`)]);
  if (hasOutOfRepo) {
    steps.push([
      '**Contenus hors du dépôt** (dossier `hors-depot/` du pack) : ils ne se versent pas dans le dépôt. Reportez leur contenu à la destination indiquée dans le tableau (config utilisateur ou interface de l’outil), en fusionnant.',
      ...(orch.id === 'paseo'
        ? [
            '   - `modeId` et `thinkingOptionId` ne sont volontairement pas renseignés (aucune valeur n’est publiée par Paseo) : choisissez-les dans l’éditeur de profil, puis vérifiez `provider` et `model`.',
          ]
        : []),
    ]);
  }
  if (large) {
    steps.push([
      '**Gros chantier — démarrage :**',
      `   - Ouvrez la session Lead en lui parlant directement : il lit ${toInlineCode(CHANTIER_PATH)}. Il n’y a qu’un Lead pour tout le projet ; les briefs qu’il écrit commencent par « Worker »${leads ? ' ou « Lead de chantier »' : ''}.`,
      `   - Demandez-lui de remplir ${toInlineCode(SPEC_PATH)}, puis validez ce fichier avant tout code.`,
      `   - ${toInlineCode(STATE_PATH)} est tenu par le Lead seul : c’est lui qui permet de reprendre le projet dans une nouvelle session.`,
      '   - Projet neuf ou dépôt existant : dites-le au Lead. Sur un dépôt existant, il relève l’état des Done Checks avant de toucher au code.',
    ]);
  }
  steps.push([
    '**Vérification finale :**',
    '   - `git status` : seuls les fichiers attendus sont modifiés ; aucun secret (`.env`, `.env.local`…) n’est ajouté.',
    large
      ? `   - Lancez la commande Done Checks (étape 1) : elle doit se terminer en \`exit 0\` (projet neuf : à la fin du socle ; dépôt existant : notez l’état constaté dans ${toInlineCode(STATE_PATH)}).`
      : `   - Lancez la commande Done Checks (étape 1) : elle doit se terminer en \`exit 0\` (projet neuf : dès que le projet a du code ; dépôt existant : notez l’état constaté).`,
    '   - Ouvrez une session Lead **neuve** et demandez-lui de résumer sa matrice de routage : elle doit correspondre au guide du pack.',
    ...(active.has('claude') && snippets.some((s) => s.id === 'claude-settings')
      ? [
          '   - Claude Code : demandez à l’agent de modifier `.env` — la modification doit être **refusée** (message `Takt guard` du hook, ou règle `permissions.deny`). Le hook exige `node` dans le PATH.',
          '   - Claude Code : `.env.example`, `.env.sample` et `.env.template` restent lisibles et modifiables (modèles sans secret) ; demandez à l’agent d’en lire un s’il existe.',
          '   - **Windows sans Git Bash :** Claude Code exécute alors le hook dans PowerShell et sa documentation ne précise pas comment le code de sortie y est propagé : ce test du hook est **indispensable**. Si `.env` n’est pas refusé, ne comptez que sur `permissions.deny` (ou installez Git for Windows).',
        ]
      : []),
    `   - Santé du guide : ${compiled.metrics.healthLabel} (${compiled.metrics.lineCount} lignes, ${compiled.metrics.byteSize} octets).`,
  ]);

  steps.forEach((step, i) => {
    const [first, ...rest] = step;
    lines.push(`${i + 1}. ${first}`);
    for (const line of rest) lines.push(line === '' ? '' : line.startsWith('   ') ? line : `   ${line}`);
  });
  lines.push('');
  return `${lines.join('\n')}`;
}

// ---------------------------------------------------------------------------
// Pack
// ---------------------------------------------------------------------------

/**
 * Assemble le pack d'installation : guide du Lead (`targetFile.bundlePath`), documents compagnons
 * (`compileCompanionDocuments` : SOP et `HANDOFF.md`, ou les quatre fichiers « Gros chantier »), snippets pertinents (options respectées) à leur chemin exact et `INSTALL.md`.
 *
 * Fonction pure et déterministe (aucune date, aucun hasard). Lève une `Error` française explicite si deux
 * chemins entrent en collision (casse ignorée) ou si un chemin est invalide.
 */
export function buildInstallPack(
  config: GeneratorConfig,
  compiled: CompiledGuideResult,
  project: ProjectContextInput,
): InstallPack {
  // Les générateurs reçoivent le contexte BRUT et l'assainissent eux-mêmes : lui passer `ctx` (déjà échappé)
  // l'échapperait deux fois. `ctx` ne sert qu'à ce que ce module écrit lui-même (INSTALL.md).
  const ctx = normalizeProjectContext(project);
  const orch = compiled.orchestrator;
  const documents = compileCompanionDocuments(config, compiled, project);
  const snippets = generateHarnessSnippets(config, compiled, project);

  const body: InstallPackFile[] = [];
  const roles = new Map<string, string>();
  const add = (path: string, content: string, role: string) => {
    body.push({ path, content });
    roles.set(path, role);
  };
  add(orch.targetFile.bundlePath, compiled.markdown, `Guide du Lead (${orch.shortName}) : matrice de routage et contrat`);
  for (const doc of documents) add(doc.bundlePath, doc.markdown, doc.role);
  for (const snippet of snippets) {
    if (snippet.bundlePath) add(snippet.bundlePath, snippet.content, snippet.title);
  }

  const install = buildInstallMarkdown(config, compiled, ctx, snippets, [{ path: 'INSTALL.md', content: '' }, ...body], roles);
  const files = [{ path: 'INSTALL.md', content: install }, ...body.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))];

  assertUniquePackPaths(files.map((f) => f.path));
  // Nom du ZIP calculé sur le nom brut (valeur vide ou invisible : nom par défaut).
  const rawName = typeof project.projectName === 'string' ? project.projectName : '';
  const nameForFile =
    sanitizeProjectField(rawName, PROJECT_CONTEXT_LIMITS.projectName) === '' ? DEFAULT_PROJECT_CONTEXT.projectName : rawName;
  const fileName = buildPackFileName(orch.id, nameForFile);
  return { fileName, files };
}

/** Date fixe des entrées ZIP (date SSOT, midi heure locale : les champs DOS lus par fflate sont locaux). */
function fixedZipDate(): Date {
  const [y, m, d] = governanceData.updatedAt.split('-').map(Number);
  return new Date(y!, (m ?? 1) - 1, d ?? 1, 12, 0, 0);
}

/**
 * Sérialise le pack en ZIP. Sortie identique octet pour octet à contenu égal : date fixe issue du SSOT
 * (construite en champs locaux, donc indépendante du fuseau horaire), ordre des fichiers conservé,
 * compression déterministe, attributs Unix fixes (0644 ; 0755 pour les `.sh`).
 */
export function zipInstallPack(pack: InstallPack): Uint8Array {
  assertUniquePackPaths(pack.files.map((f) => f.path));
  const mtime = fixedZipDate();
  const entries: Zippable = {};
  for (const file of pack.files) {
    const mode = file.path.endsWith('.sh') ? 0o755 : 0o644;
    entries[file.path] = [
      strToU8(file.content),
      { mtime, level: 6, os: 3, attrs: ((0o100000 | mode) << 16) >>> 0 },
    ];
  }
  return zipSync(entries);
}
