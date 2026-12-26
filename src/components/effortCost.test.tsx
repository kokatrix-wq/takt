import * as cheerio from 'cheerio';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_PROJECT_CONTEXT } from '../engine/companion';
import { DEFAULT_CONFIG } from '../engine/presets';
import type { GeneratorConfig } from '../types/schema';
import { ConfiguratorTab } from './ConfiguratorTab';

// Pas de DOM dans les tests : on relève le `onClick` du bouton au passage du JSX.
const clicks = vi.hoisted(() => [] as (() => void)[]);
vi.mock('react/jsx-dev-runtime', async (importOriginal) => {
  const runtime = await importOriginal<{ jsxDEV: (...args: unknown[]) => unknown }>();
  return {
    ...runtime,
    jsxDEV: (type: unknown, props: { children?: unknown; onClick?: () => void }, ...rest: unknown[]) => {
      if (type === 'button' && props.onClick && [props.children].flat().join('') === 'Passer à high') {
        clicks.push(props.onClick);
      }
      return runtime.jsxDEV(type, props, ...rest);
    },
  };
});

const config: GeneratorConfig = {
  ...DEFAULT_CONFIG,
  leadModelId: 'claude-fable-5-2',
  leadEffort: 'max',
  enabledModelIds: [...new Set([...DEFAULT_CONFIG.enabledModelIds, 'claude-fable-5-2'])],
};

function render(current: GeneratorConfig, onChange: (next: GeneratorConfig) => void = () => undefined) {
  clicks.length = 0;
  return cheerio.load(
    renderToStaticMarkup(
      <ConfiguratorTab
        config={current}
        onChange={onChange}
        projectContext={DEFAULT_PROJECT_CONTEXT}
        onProjectContextChange={() => undefined}
        activePresetId={null}
        onApplyPreset={() => undefined}
        onUndoPreset={null}
        onImportConfig={() => false}
      />,
    ),
  );
}

const fallbackButtons = ($: cheerio.CheerioAPI) => $('button').filter((_, el) => $(el).text() === 'Passer à high');

describe('Configurateur — repli d’un effort Lead coûteux', () => {
  it('montre le bouton dans le groupe de vigilance déplié, décrit par le titre de l’alerte', () => {
    const $ = render(config);
    const button = fallbackButtons($);
    expect(button.length).toBe(1);
    expect(button.attr('type')).toBe('button');
    expect($(`[id="${button.attr('aria-describedby')}"]`).text()).toBe('Effort "max" coûteux sur claude-fable-5-2');
    expect(button.closest('[role="region"]').attr('hidden')).toBeUndefined();
  });

  it('règle l’effort sur high sans rien changer d’autre, et l’alerte disparaît', () => {
    const changes: GeneratorConfig[] = [];
    render(config, (next) => changes.push(next));
    expect(clicks.length).toBe(1);
    clicks[0]!();
    expect(changes).toEqual([{ ...config, leadEffort: 'high' }]);
    const after = render(changes[0]!);
    expect(fallbackButtons(after).length).toBe(0);
    expect(after.text()).not.toContain('coûteux sur claude-fable-5-2');
  });

  it('ne montre pas le bouton hors du cas', () => {
    expect(fallbackButtons(render({ ...config, leadEffort: 'high' })).length).toBe(0);
    expect(fallbackButtons(render(DEFAULT_CONFIG)).length).toBe(0);
  });
});
