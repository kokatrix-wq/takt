import { renderPackMarkdown } from '../../engine/agentPack';
import { PACK_PROJECT_CONTEXT } from '../../engine/agentPackPaths';
import { buildInstallPack, buildPackFileName, zipInstallPack } from '../../engine/bundle';
import type { ProjectContextInput } from '../../engine/companion';
import type { CompiledGuideResult } from '../../engine/compiler';
import { getEffectiveHarness } from '../../engine/ranking';
import type { GeneratorConfig } from '../../types/schema';

export interface ConfigForAi {
  /** Consigne suivie de tous les fichiers de la configuration. */
  text: string;
  fileCount: number;
  /** Phrase courte qui cite `zipName`. */
  phrase: string;
  zipName: string;
  /** Même contenu que « Télécharger le pack ZIP » : le contexte projet y est toujours. */
  zip: Uint8Array;
}

/**
 * Ce que l'utilisateur donne à son IA. Sans son accord (`includeContext`), le contexte projet n'est ni dans
 * `text`, ni dans `phrase`, ni dans le nom du ZIP : des marqueurs `{{…}}` le remplacent dans les fichiers.
 */
export function buildConfigForAi(
  config: GeneratorConfig,
  compiled: CompiledGuideResult,
  project: ProjectContextInput,
  origin: string,
  includeContext: boolean,
): ConfigForAi {
  const { orchestrator } = compiled;
  const fullPack = buildInstallPack(config, compiled, project);
  const { files } = includeContext
    ? fullPack
    : buildInstallPack(config, compiled, { ...PACK_PROJECT_CONTEXT, sopTarget: project.sopTarget });
  const zipName = includeContext ? fullPack.fileName : buildPackFileName(orchestrator.id, 'config');
  const harnesses = compiled.routableModels.flatMap((m) => getEffectiveHarness(m, orchestrator) ?? []);

  const intro = `Voici ma configuration Takt pour ${orchestrator.name}. Elle est déjà choisie : ne me propose pas d’autre pack.`;
  const method = `Lis ${origin}/agent.md en entier, puis suis cette méthode à partir de la section 7 (« Demander l’accord avant d’écrire »)`;
  const text = [
    intro,
    `${method}, avec les fichiers ci-dessous à la place du pack.`,
    'Si tu ne peux pas ouvrir ce lien : montre-moi la liste des fichiers et chaque commande qu’ils exécutent, attends mon accord, puis fusionne sans rien écraser.',
    ...(includeContext
      ? []
      : ['Je n’ai pas joint le contexte de mon projet : trouve dans le dépôt les valeurs des marqueurs `{{…}}`, ou demande-les-moi.']),
    '',
    renderPackMarkdown(
      {
        targetName: orchestrator.name,
        harnesses: [...new Set(harnesses)],
        size: config.projectScale === 'large' ? 'gros' : 'simple',
      },
      files,
    ),
  ].join('\n');

  return {
    text,
    fileCount: files.length,
    phrase: `${intro} Elle est dans le fichier ${zipName}, que je te joins ou que tu trouveras dans mes téléchargements. Extrais-le dans un dossier temporaire, hors du dépôt. ${method}, avec ces fichiers à la place du pack. N’écris rien sans mon accord.`,
    zipName,
    zip: zipInstallPack(fullPack),
  };
}
