import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DOCUMENTED_MODELS } from './data/cards';
import { MODEL_DOSSIERS } from './data/modelReportsLoader';
import { LOADED_REPORTS } from './data/reportsLoader';
import { parseView } from './navigation';

/** Rouet de « Chargement… », commun aux sections, aux dossiers et aux fiches. */
const SPINNER = 'animate-spin';

async function openPage(path: string) {
  const { loadFirstPage } = await import('./firstPage');
  const { EncyclopediaTab } = await import('./components/EncyclopediaTab');
  const view = parseView(path)!;
  const nothing = () => undefined;
  const props = { onCloseCard: nothing, onClearDossierHash: nothing, onToggleModelInConfig: nothing, enabledModelIds: [], restoreScroll: false };
  return {
    load: () => loadFirstPage(view),
    render: () => renderToStaticMarkup(<EncyclopediaTab {...view} {...props} section={view.initialSection} />),
  };
}

describe('premier rendu d’une page ouverte directement', () => {
  // `views` garde les vues chargées : chaque test repart de modules neufs.
  beforeEach(() => { vi.resetModules(); });

  it.each([
    `/dossiers/${MODEL_DOSSIERS[0]!.id}`, `/rapports/${LOADED_REPORTS[0]!.id}`, `/modeles/${DOCUMENTED_MODELS[0]!.id}`,
    '/pieges', '/notation', '/orchestrateurs', '/nouveautes',
  ])('%s : le contenu est là sans passer par « Chargement… »', async (path) => {
    const { load, render } = await openPage(path);
    expect(render()).toContain(SPINNER);
    await load();
    expect(render()).not.toContain(SPINNER);
  });

  it('n’attend rien pour l’accueil et le Configurateur', async () => {
    expect((await openPage('/')).load()).toBeNull();
    expect((await openPage('/configurateur')).load()).toBeNull();
  });

  it('un échec n’empêche pas le rendu : la vue refait l’essai et montre son message', async () => {
    vi.doMock('./components/ChangelogTab', () => { throw new Error('hors ligne'); });
    const { load, render } = await openPage('/nouveautes');
    await load();
    expect(render()).toContain(SPINNER);
  });
});
