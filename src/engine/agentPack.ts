/**
 * Contenu d'un pack pré-généré : ses fichiers, son ZIP et sa version « un seul fichier » en Markdown.
 * Module pur : ni React, ni E/S, ni date, ni hasard.
 */
import { TARGETS, governanceData, latestDataDate } from '../data/ssot';
import {
  PACK_DONE_CHECKS_CMD,
  PACK_PROJECT_CONTEXT,
  buildPackConfig,
  type PackRef,
  type PackSize,
} from './agentPackPaths';
import { buildInstallPack, zipInstallPack, type InstallPackFile } from './bundle';
import { compileGuide } from './compiler';

export const DEFAULT_PACK_ORIGIN = 'https://takt-rose.vercel.app';

/** Origine écrite dans `agent.md` et `llms.txt` : `TAKT_ORIGIN`, sinon l'URL d'une préversion Vercel. */
export function resolvePackOrigin(env: Readonly<Record<string, string | undefined>>): string {
  const preview = env.VERCEL_ENV === 'preview' && env.VERCEL_URL ? `https://${env.VERCEL_URL}` : undefined;
  return (env.TAKT_ORIGIN?.trim() || preview || DEFAULT_PACK_ORIGIN).replace(/\/+$/, '');
}

/** `guide` : du texte à lire. `action` : exécute des commandes, change des réglages ou est chargé d’office. */
export type PackFileKind = 'guide' | 'action';

/** Guides du Lead des cibles : sans eux, un pack réduit à ses guides n’aurait que des renvois cassés. */
const LEAD_GUIDES: ReadonlySet<string> = new Set(TARGETS.map((t) => t.targetFile.bundlePath));

/**
 * Le guide du Lead est un guide où qu’il soit. Sinon seul un Markdown l’est, sauf sous un dossier caché
 * (`.agents/`, `.claude/`…), `home/` ou `scripts/`, qu’un outil charge ou lance de lui-même. Tout fichier
 * inconnu est une action.
 */
export function classifyPackFile(path: string): PackFileKind {
  if (LEAD_GUIDES.has(path)) return 'guide';
  return path.endsWith('.md') && !/(^|\/)(\.[^/]*|home|scripts)\//.test(path) ? 'guide' : 'action';
}

const SIZE_LABELS: Readonly<Record<PackSize, string>> = { simple: 'projet simple', gros: 'gros chantier' };

const PLACEHOLDERS: readonly string[] = [
  PACK_PROJECT_CONTEXT.projectName,
  PACK_PROJECT_CONTEXT.stackSummary,
  PACK_PROJECT_CONTEXT.keyPaths,
  PACK_PROJECT_CONTEXT.nonGoals,
  PACK_DONE_CHECKS_CMD,
];

/** Clôture plus longue que toute suite de backticks du contenu, 4 au minimum. */
function fenceFor(content: string): string {
  const longest = Math.max(0, ...Array.from(content.matchAll(/`+/g), (m) => m[0].length));
  return '`'.repeat(Math.max(4, longest + 1));
}

/** Ce que l'en-tête du Markdown affiche : un pack pré-généré (`PackRef`) ou une configuration de l'utilisateur. */
export interface PackHeader {
  targetName: string;
  harnesses: readonly string[];
  size: PackSize;
}

/**
 * Les mêmes fichiers que le ZIP, dans un seul Markdown. Entre les deux clôtures se trouve le contenu exact :
 * le saut de ligne final d'un fichier apparaît donc comme une ligne vide avant la clôture.
 * L'en-tête ne cite que les marqueurs présents dans les fichiers.
 */
export function renderPackMarkdown(ref: PackHeader, files: readonly InstallPackFile[]): string {
  const subscriptions = ref.harnesses.map((id) => governanceData.harnesses.find((h) => h.id === id)?.name ?? id);
  const placeholders = PLACEHOLDERS.filter((p) => files.some((f) => f.content.includes(p)));
  const listing = (title: string, kind: PackFileKind) => {
    const paths = files
      .filter((f) => classifyPackFile(f.path) === kind)
      .map((f) => `- \`${f.path}\`${f.path.startsWith('home/') ? ' (hors du dépôt)' : ''}`);
    return [`### ${title}`, '', ...(paths.length > 0 ? paths : ['Aucun.']), ''];
  };

  return [
    `# Pack Takt — ${ref.targetName}`,
    '',
    `- **Cible :** ${ref.targetName}`,
    `- **Abonnements :** ${subscriptions.join(', ')}`,
    `- **Taille :** ${SIZE_LABELS[ref.size]}`,
    `- **Données du :** ${latestDataDate()}`,
    '',
    '> **Avant d’écrire :** montrez à l’utilisateur la liste des fichiers et attendez son accord. Fusionnez avec les fichiers existants au lieu de les remplacer.' +
      (placeholders.length > 0
        ? ` Remplacez les marqueurs ${placeholders.map((p) => `\`${p}\``).join(', ')} par les valeurs de son projet.`
        : ''),
    '',
    '## Sommaire',
    '',
    ...listing('Guides et textes', 'guide'),
    ...listing('Fichiers qui exécutent des commandes ou changent des réglages', 'action'),
    ...files.flatMap((f) => {
      const fence = fenceFor(f.content);
      return [`## Fichier : ${f.path}`, '', fence, f.content, fence, ''];
    }),
  ].join('\n');
}

export interface AgentPack {
  files: InstallPackFile[];
  zip: Uint8Array;
  markdown: string;
}

export function buildAgentPack(ref: PackRef): AgentPack {
  const config = buildPackConfig(ref);
  const pack = buildInstallPack(config, compileGuide(config), { ...PACK_PROJECT_CONTEXT });
  return { files: pack.files, zip: zipInstallPack(pack), markdown: renderPackMarkdown(ref, pack.files) };
}
