/** Ancien lien profond vers un dossier (`#dossier=<id>`), toujours accepté et remplacé par `dossierHref`. */
const DOSSIER_HASH_PREFIX = 'dossier=';

/** Adresse d'un dossier de fond modèle : `/dossiers/<id>`. */
export function dossierHref(modelId: string): string {
  return `/dossiers/${encodeURIComponent(modelId)}`;
}

/** Adresse d'un rapport source : `/rapports/<id>`. */
export function reportHref(reportId: string): string {
  return `/rapports/${encodeURIComponent(reportId)}`;
}

/** Id de dossier modèle porté par un ancien fragment, ou `null`. Ne vérifie pas que le dossier existe. */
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
