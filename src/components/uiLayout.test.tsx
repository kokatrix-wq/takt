import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { App, parseHashChange, readInitialHashState } from '../App';
import { CATALOG_UPDATED_AT, getCardMeta } from '../data/cards';
import { MODELS, ORCHESTRATORS, TARGETS, governanceData, orchestratorsData } from '../data/ssot';
import { DEFAULT_PROJECT_CONTEXT } from '../engine/companion';
import { compileGuide } from '../engine/compiler';
import { DEFAULT_CONFIG } from '../engine/presets';
import { encodeConfigToHash } from '../engine/urlState';
import type { GeneratorConfig } from '../types/schema';
import { ConfiguratorTab } from './ConfiguratorTab';
import { Header, TABS, currentDocument } from './Header';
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

/** Exécute `fn` avec un `window.location.hash` minimal en environnement Node. */
function withWindowHash<T>(hash: string, fn: () => T): T {
  const prevWindow = globalThis.window;
  Object.defineProperty(globalThis, 'window', {
    value: { location: { hash } },
    configurable: true,
    writable: true,
  });
  try {
    return fn();
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      Object.defineProperty(globalThis, 'window', {
        value: prevWindow,
        configurable: true,
        writable: true,
      });
    }
  }
}

afterEach(() => {
  if ('window' in globalThis && globalThis.window !== undefined) {
    delete (globalThis as { window?: unknown }).window;
  }
});

describe('Navigation, page d’accueil et liens partagés', () => {
  it('place le Répertoire en premier dans le menu, suivi de Configurateur .md, sans autre onglet', () => {
    expect(TABS.map((t) => ({ id: t.id, label: t.label }))).toEqual([
      { id: 'models', label: 'Répertoire' },
      { id: 'configurator', label: 'Configurateur .md' },
    ]);

    const html = renderToStaticMarkup(<Header />);
    const modelsPos = html.indexOf('id="takt-tab-models"');
    const configPos = html.indexOf('id="takt-tab-configurator"');
    expect(modelsPos).toBeGreaterThan(-1);
    expect(configPos).toBeGreaterThan(modelsPos);
    expect(html).toContain('href="#section=configurateur"');
    expect(html).toContain('href="#section=modeles"');
  });

  it('retire le lien GitHub de l’en-tête tout en le conservant dans le pied de page', () => {
    const html = renderToStaticMarkup(<App />);
    const header = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
    const footer = html.slice(html.indexOf('<footer'), html.indexOf('</footer>'));
    expect(header).not.toContain('github.com/kokatrix-wq/takt');
    expect(footer).toContain('href="https://github.com/kokatrix-wq/takt"');
    expect(footer).not.toMatch(/SSOT|rapports?\b|orchestrateurs?\b/);
  });

  it('ouvre le Répertoire au chargement par défaut et sur une ancre non-config (#source-N)', () => {
    expect(readInitialHashState('').initialTab).toBe('models');
    expect(readInitialHashState('#source-12').initialTab).toBe('models');

    const defaultHtml = withWindowHash('', () => renderToStaticMarkup(<App />));
    expect(defaultHtml).toContain('id="takt-panel-models"');
    expect(defaultHtml).toContain('id="takt-tab-models" aria-current="page"');
    expect(defaultHtml).toContain('class="takt-bg-halos" aria-hidden="true"');

    const anchorHtml = withWindowHash('#source-4', () => renderToStaticMarkup(<App />));
    expect(anchorHtml).toContain('id="takt-panel-models"');
    expect(anchorHtml).toContain('id="takt-tab-models" aria-current="page"');
  });

  it.each([
    ['section=modeles', 'models', 'models'],
    ['section=orchestrateurs', 'models', 'orchestrators'],
    ['section=pieges', 'models', 'reports'],
    ['section=notation', 'models', 'reports'],
    ['section=configurateur', 'configurator', 'models'],
    ['dossier=claude-fable-5-2', 'models', 'reports'],
    ['rapport=02-modeles-capacites', 'models', 'reports'],
    ['fiche=gpt-6.3-astra', 'models', 'models'],
  ])('conserve la vue #%s avec une ancre', (fragment, initialTab, initialSection) => {
    const href = '#' + fragment;
    expect(readInitialHashState(href + '&ancre=source-1')).toMatchObject({
      initialTab, initialSection, href,
    });
  });

  it('associe à chaque vue du Répertoire sa propre date de mise à jour', () => {
    const card = getCardMeta('gpt-6.3-astra')!;
    expect(currentDocument(readInitialHashState('#section=modeles'), [], [])).toEqual({
      label: 'Modèles', date: CATALOG_UPDATED_AT,
    });
    expect(currentDocument(readInitialHashState('#section=orchestrateurs'), [], [])).toEqual({
      label: 'Orchestrateurs', date: orchestratorsData.updatedAt,
    });
    expect(currentDocument(readInitialHashState('#section=pieges'), [], [])).toEqual({
      label: 'Registre des pièges', date: governanceData.updatedAt,
    });
    expect(currentDocument(readInitialHashState('#section=notation'), [], [])).toEqual({
      label: 'Notation', date: null,
    });
    expect(currentDocument(readInitialHashState('#fiche=gpt-6.3-astra'), [], [])).toEqual({
      label: card.name, date: card.lastVerifiedAt,
    });
  });

  it('ouvre le Configurateur au chargement sur un lien #config=… valide ou en erreur', () => {
    const validHash = encodeConfigToHash(DEFAULT_CONFIG);
    const okState = readInitialHashState(validHash);
    expect(okState.initialTab).toBe('configurator');
    expect(okState.banner?.type).toBe('ok');

    const okHtml = withWindowHash(validHash, () => renderToStaticMarkup(<App />));
    expect(okHtml).toContain('id="takt-panel-configurator"');
    expect(okHtml).toContain('id="takt-tab-configurator" aria-current="page"');

    const errState = readInitialHashState('#config=invalide!!!');
    expect(errState.initialTab).toBe('configurator');
    expect(errState.banner?.type).toBe('err');

    const errHtml = withWindowHash('#config=invalide!!!', () => renderToStaticMarkup(<App />));
    expect(errHtml).toContain('id="takt-panel-configurator"');
    expect(errHtml).toContain('role="alert"');
  });

  it('bascule sur le Configurateur sur hashchange pour #config=… (valide ou erreur) et ignore #source-N', () => {
    const validHash = encodeConfigToHash(DEFAULT_CONFIG);
    const ok = parseHashChange(validHash);
    expect(ok.kind).toBe('ok');
    if (ok.kind === 'ok') expect(ok.nextTab).toBe('configurator');

    const err = parseHashChange('#config=corrompu');
    expect(err.kind).toBe('err');
    if (err.kind === 'err') expect(err.nextTab).toBe('configurator');

    expect(parseHashChange('#source-7')).toEqual({ kind: 'ignore' });
    expect(parseHashChange('')).toEqual({ kind: 'ignore' });
  });
});

describe('Identité 4 couleurs (logo et nom Takt)', () => {
  it('colore les 4 temps du logo et les 4 lettres de Takt dans le même ordre, accessible et copiable en un mot', () => {
    const html = renderToStaticMarkup(<Header />);
    expect(html).toContain('fill="var(--takt-brand-1)"');
    expect(html).toContain('fill="var(--takt-brand-2)"');
    expect(html).toContain('fill="var(--takt-brand-3)"');
    expect(html).toContain('fill="var(--takt-brand-4)"');

    expect(html).toContain('<h1 aria-label="Takt">');
    expect(html).toContain('aria-label="Revenir en haut de la page"');
    expect(html).toMatch(/text-brand-1">T.*text-brand-2">a.*text-brand-3">k.*text-brand-4">t/);
  });

  it('reprend dans le pied de page exactement le logo et le nom de l’en-tête', () => {
    const html = renderToStaticMarkup(<App />);
    const header = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
    const footer = html.slice(html.indexOf('<footer'), html.indexOf('</footer>'));
    const logo = header.match(/<svg[^>]*viewBox="0 0 16 16".*?<\/svg>/)![0];
    const wordmark = header.match(/<span aria-hidden="true"><span class="text-brand-1">.*?<\/span><\/span>/)![0];
    expect(footer).toContain(logo);
    expect(footer).toContain(wordmark);
  });
});

describe('Configurateur', () => {
  it('donne une hauteur uniforme aux cadres « Orchestrateur cible » et « Sans orchestrateur »', () => {
    const html = renderConfigurator(DEFAULT_CONFIG);
    expect(ORCHESTRATORS).toHaveLength(8);
    expect(html).toContain('grid grid-cols-2 auto-rows-fr gap-2 sm:grid-cols-4');
    const orchestratorSection = html.slice(
      html.indexOf('Orchestrateur cible'),
      html.indexOf('02 ·'),
    );
    const cardButtons = orchestratorSection.match(/class="flex h-full flex-col justify-start/g) ?? [];
    expect(cardButtons).toHaveLength(TARGETS.length);
  });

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

describe('Répertoire des modèles', () => {
  it('la légende couvre toutes les notes présentes dans le catalogue', () => {
    const html = renderToStaticMarkup(
      <ModelsCatalogTab enabledModelIds={[]} onToggleModelInConfig={noop} />,
    );
    const [start, end] = [html.indexOf('Notes par rôle'), html.indexOf('Affichage du catalogue')];
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    const legend = html.slice(start, end);
    const used = new Set(MODELS.flatMap((m) => Object.values(m.scores)));
    for (const score of used) expect(legend).toContain(`>${score}</span>`);
  });
});
