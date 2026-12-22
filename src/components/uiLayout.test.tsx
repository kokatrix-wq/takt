import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MODELS } from '../data/ssot';
import { DEFAULT_PROJECT_CONTEXT } from '../engine/companion';
import { compileGuide } from '../engine/compiler';
import { DEFAULT_CONFIG } from '../engine/presets';
import type { GeneratorConfig } from '../types/schema';
import { ConfiguratorTab } from './ConfiguratorTab';
import { ModelsCatalogTab } from './ModelsCatalogTab';
import { RoutingSummary } from './RoutingSummary';

const noop = () => undefined;

function renderConfigurator(config: GeneratorConfig, onUndoPreset: (() => void) | null = null) {
  return renderToStaticMarkup(
    <ConfiguratorTab
      config={config}
      onChange={noop}
      projectContext={DEFAULT_PROJECT_CONTEXT}
      onProjectContextChange={noop}
      activePresetId="traycer-reference"
      onApplyPreset={noop}
      onUndoPreset={onUndoPreset}
      onImportConfig={() => false}
    />,
  );
}

describe('Configurateur', () => {
  it('place « Accord explicite » juste après la revue croisée, avant l’option suivante', () => {
    const html = renderConfigurator(DEFAULT_CONFIG);
    const parent = html.indexOf('Revue croisée multi-harnais');
    const child = html.indexOf('Accord explicite utilisateur obligatoire');
    const next = html.indexOf('Injection sélective des pièges');
    expect(parent).toBeGreaterThan(-1);
    expect(child).toBeGreaterThan(parent);
    expect(next).toBeGreaterThan(child);
  });

  it('masque la sous-option et la retire du compte si la revue croisée est désactivée', () => {
    expect(renderConfigurator(DEFAULT_CONFIG)).toContain('6/6 actives');
    const html = renderConfigurator({ ...DEFAULT_CONFIG, includeCrossReview: false });
    expect(html).not.toContain('Accord explicite utilisateur obligatoire');
    expect(html).toContain('4/5 actives');
  });

  it('propose d’annuler un profil seulement quand un retour est possible', () => {
    expect(renderConfigurator(DEFAULT_CONFIG)).not.toContain('Vos réglages précédents');
    expect(renderConfigurator(DEFAULT_CONFIG, noop)).toContain('Vos réglages précédents');
  });
});

describe('Résumé du générateur', () => {
  it('affiche chaque famille avec son modèle principal', () => {
    const compiled = compileGuide(DEFAULT_CONFIG);
    const html = renderToStaticMarkup(
      <RoutingSummary compiled={compiled} leadEffort={DEFAULT_CONFIG.leadEffort} includeCrossReview />,
    );
    for (const row of compiled.routing) {
      expect(html).toContain(row.familyLabel.replace('&', '&amp;'));
      if (row.primary) expect(html).toContain(row.primary.id);
    }
  });
});

describe('Modèles & Capacités', () => {
  it('la légende couvre toutes les notes présentes dans le catalogue', () => {
    const html = renderToStaticMarkup(
      <ModelsCatalogTab enabledModelIds={[]} onToggleModelInConfig={noop} />,
    );
    const legend = html.slice(html.indexOf('Notes (Rapport 02)'), html.indexOf('Densité du tableau'));
    const used = new Set(MODELS.flatMap((m) => Object.values(m.scores)));
    for (const score of used) expect(legend).toContain(`>${score}</span>`);
  });
});
