/** Lien profond vers un dossier de fond modèle : `#dossier=<id>`. */
const DOSSIER_HASH_PREFIX = 'dossier=';

export function dossierHref(modelId: string): string {
  return `#${DOSSIER_HASH_PREFIX}${encodeURIComponent(modelId)}`;
}

/** Id de dossier modèle porté par un fragment d'URL, ou `null`. Ne vérifie pas que le dossier existe. */
export function parseDossierHash(hash: string): string | null {
  const part = hash
    .replace(/^#/, '')
    .split('&')
    .find((p) => p.startsWith(DOSSIER_HASH_PREFIX));
  if (!part) return null;
  try {
    return decodeURIComponent(part.slice(DOSSIER_HASH_PREFIX.length)) || null;
  } catch {
    return null;
  }
}
