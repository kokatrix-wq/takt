import { strFromU8, unzipSync } from 'fflate';
import { load } from 'cheerio';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { renderAgentMd } from '../../agent/agentMd';
import { TARGETS } from '../../data/ssot';
import { buildPackConfig, listPacks } from '../../engine/agentPackPaths';
import { compileGuide } from '../../engine/compiler';
import type { ProjectContextInput } from '../../engine/companion';
import type { GeneratorConfig } from '../../types/schema';
import { buildConfigForAi } from './configForAi';
import GiveConfigDialog from './GiveConfigDialog';

const ORIGIN = 'https://exemple.test';
/** Un mot par champ, présent nulle part ailleurs ; en minuscules, comme dans un nom de fichier. */
const SECRETS = ['zorglubnom', 'zorglubstack', 'zorglubdossier', 'zorglubinterdit'];
const PROJECT: ProjectContextInput = {
  projectName: 'Zorglubnom',
  stackSummary: 'zorglubstack 9',
  keyPaths: 'zorglubdossier/',
  nonGoals: 'zorglubinterdit',
  sopTarget: 'CLAUDE.md',
};
const found = (text: string) => SECRETS.filter((word) => text.toLowerCase().includes(word));

/** Une configuration par cible et par taille ; le contexte y est aussi, comme après un import JSON. */
const configs: GeneratorConfig[] = TARGETS.flatMap((target) =>
  (['simple', 'gros'] as const).map((size) => ({
    ...buildPackConfig(listPacks().find((p) => p.targetId === target.id && p.size === size)!),
    customDoneChecksCmd: 'npm run controle',
    projectContext: PROJECT,
  })),
);
const give = (config: GeneratorConfig, includeContext: boolean) =>
  buildConfigForAi(config, compileGuide(config), PROJECT, ORIGIN, includeContext);

describe('Donner cette config à mon IA', () => {
  it('sans accord, ne met le contexte projet ni dans le texte, ni dans la phrase, ni dans le nom du ZIP', () => {
    for (const config of configs) {
      const { text, phrase, zipName } = give(config, false);
      expect(found(text + phrase + zipName), config.orchestratorId).toEqual([]);
      expect(text).toContain('{{NOM_PROJET}}');
      expect(text).toContain('## Fichier : CLAUDE.md');
    }
  });

  it('avec accord, met chaque champ dans le texte et ne demande plus de remplacer des marqueurs', () => {
    for (const config of configs) {
      const { text } = give(config, true);
      expect(found(text), config.orchestratorId).toEqual(SECRETS);
      expect(text).not.toContain('{{');
      expect(text).not.toContain('Remplacez les marqueurs');
    }
  });

  it('garde le contexte dans le ZIP dans les deux cas, et cite son nom dans la phrase', () => {
    for (const includeContext of [true, false]) {
      const { zip, zipName, phrase, fileCount } = give(configs[0]!, includeContext);
      const files = Object.values(unzipSync(zip)).map((bytes) => strFromU8(bytes));
      expect(found(files.join('\n'))).toEqual(SECRETS);
      expect(files).toHaveLength(fileCount);
      expect(phrase).toContain(zipName);
    }
  });

  it('renvoie à la section d’agent.md qui demande l’accord avant d’écrire', () => {
    const { text, phrase } = give(configs[0]!, false);
    expect(renderAgentMd(ORIGIN)).toContain('\n## 7. Demander l’accord avant d’écrire\n');
    for (const prompt of [text, phrase]) {
      expect(prompt).toContain(`${ORIGIN}/agent.md`);
      expect(prompt).toContain('section 7 (« Demander l’accord avant d’écrire »)');
    }
  });

  it('affiche la taille du texte et prévient que le ZIP contient le contexte', () => {
    const config = configs[0]!;
    const render = (includeContext: boolean) =>
      load(
        renderToStaticMarkup(
          <GiveConfigDialog
            config={config}
            compiled={compileGuide(config)}
            projectContext={PROJECT}
            includeContext={includeContext}
            setIncludeContext={() => {}}
            onDownload={() => true}
            onClose={() => {}}
          />,
        ),
      );
    const $ = render(false);
    expect($('[role="dialog"]').text()).toMatch(/Taille du texte : \d+ Ko/);
    expect($('[role="dialog"]').text()).toContain('Le ZIP contient toujours le contexte projet');
    expect($('input[type="checkbox"]').is('[checked]')).toBe(false);
    expect(render(true)('input[type="checkbox"]').is('[checked]')).toBe(true);
  });
});
