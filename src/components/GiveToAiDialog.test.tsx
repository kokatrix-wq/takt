import { load } from 'cheerio';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderAgentMd } from '../agent/agentMd';
import GiveToAiDialog, { copyPrompt, projectPrompt, siteOrigin } from './GiveToAiDialog';
import { Header } from './Header';

const origin = 'https://exemple.test';
const phrase = 'Lis https://exemple.test/agent.md en entier et suis cette méthode pour lancer mon projet : ';

describe('Donner à mon IA', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('place le bouton hors des deux onglets et conserve uniquement la fraîcheur du catalogue', () => {
    const $ = load(renderToStaticMarkup(<Header activeTab="models" onTabChange={() => {}} />));
    expect($('nav [role="tablist"] button')).toHaveLength(2);
    expect($('nav > button[aria-haspopup="dialog"]').text()).toBe('Donner à mon IA');
    expect($('header').text()).toContain('Radar');
    expect($('header').text()).not.toContain('Rapports');
  });

  it('présente la phrase par défaut, le champ facultatif et les deux actions', () => {
    const $ = load(renderToStaticMarkup(<GiveToAiDialog onClose={() => {}} />));
    expect($('[role="dialog"] h2').text()).toBe('Donner Takt à mon IA');
    expect($('label').text()).toContain('Votre projet en une phrase');
    expect($('textarea[data-autofocus]').is('[required]')).toBe(false);
    expect($('body').text()).toContain(projectPrompt(siteOrigin(), ''));
    expect($('button').text()).toContain('Copier la phrase');
    expect($('button').text()).toContain("Mon IA n'ouvre pas les liens");
    expect($('[aria-live="polite"]')).toHaveLength(1);
  });

  it('conserve les origines web et utilise le site public hors HTTP(S)', () => {
    expect(siteOrigin({ protocol: 'https:', origin })).toBe(origin);
    expect(siteOrigin({ protocol: 'http:', origin: 'http://localhost:5173' })).toBe('http://localhost:5173');
    expect(siteOrigin({ protocol: 'file:', origin: 'null' })).toBe('https://takt-rose.vercel.app');
  });

  it('normalise le projet et propose une description à compléter quand il est vide', () => {
    expect(projectPrompt(origin, '  Mon\n projet\t  local  ')).toBe(phrase + 'Mon projet local');
    expect(projectPrompt(origin, '  \n')).toBe(phrase + '[décrivez-le en une phrase]');
  });

  it('copie la méthode complète suivie du projet, sans attendre de chargement', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const result = copyPrompt(projectPrompt(origin, 'Ma  carte', true), true);
    expect(writeText).toHaveBeenCalledWith(
      renderAgentMd(origin) + '\n\nSuis cette méthode pour lancer mon projet : Ma carte',
    );
    expect(await result).toEqual({ message: 'Méthode et projet copiés.' });
  });

  it('rend le texte exact à sélectionner si la copie est refusée ou indisponible', async () => {
    for (const clipboard of [undefined, { writeText: vi.fn().mockRejectedValue(new Error()) }]) {
      vi.stubGlobal('navigator', { clipboard });
      const text = projectPrompt(origin, 'Mon projet', true);
      const result = await copyPrompt(text, true);
      expect(result.message).toMatch(/^Copie impossible/);
      expect(result.manualText).toBe(text);
    }
  });
});
