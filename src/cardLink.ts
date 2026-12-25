/** Lien profond vers une fiche de l'Encyclopédie : `#fiche=<id>`. Partagé entre l'Onglet 1 (alertes) et l'Onglet 2. */
const CARD_HASH_PREFIX = 'fiche=';

export function cardHref(modelId: string): string {
  return `#${CARD_HASH_PREFIX}${encodeURIComponent(modelId)}`;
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
