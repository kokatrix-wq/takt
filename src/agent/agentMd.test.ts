import { describe, expect, it } from 'vitest';
import { renderAgentMd, renderLlmsTxt } from './agentMd';

const ORIGIN = 'https://exemple.test';

describe('textes pour le LLM', () => {
  it.each([renderAgentMd, renderLlmsTxt])('%o est pur et ancré sur l’origine reçue', (render) => {
    expect(render(ORIGIN)).toBe(render(ORIGIN));
    expect(render(ORIGIN)).toContain(`${ORIGIN}/`);
  });

  it('llms.txt renvoie vers agent.md', () => {
    expect(renderLlmsTxt(ORIGIN)).toContain(`${ORIGIN}/agent.md`);
  });
});
