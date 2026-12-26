/** Lien profond vers une fiche du Répertoire : `#fiche=<id>`. Partagé entre l'Onglet 1 (alertes) et l'Onglet 2. */
const CARD_HASH_PREFIX = 'fiche=';

export const CARD_TABS = ['essentiel', 'notes', 'mesures', 'couts', 'bugs', 'sources', 'tout'] as const;
export type CardTab = (typeof CARD_TABS)[number];

export function parseCardTab(hash: string): CardTab {
  const value = new URLSearchParams(hash.replace(/^#/, '')).get('onglet');
  return CARD_TABS.find((tab) => tab === value) ?? 'essentiel';
}

export function cardHref(modelId: string, tab: CardTab = 'essentiel'): string {
  const suffix = tab === 'essentiel' ? '' : `&onglet=${tab}`;
  return `#${CARD_HASH_PREFIX}${encodeURIComponent(modelId)}${suffix}`;
}

/** Id de fiche porté par un fragment d'URL, ou `null`. Ne vérifie pas que la fiche existe. */
export function parseCardHash(hash: string): string | null {
  const part = hash
    .replace(/^#/, '')
    .split('&')
    .find((p) => p.startsWith(CARD_HASH_PREFIX));
  if (!part) return null;
  try {
    return decodeURIComponent(part.slice(CARD_HASH_PREFIX.length)) || null;
  } catch {
    return null;
  }
}
