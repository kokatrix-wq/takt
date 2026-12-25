export const UNDOCUMENTED = 'Non documenté';

/** `2026-12-25` -> « 25 décembre 2026 », `2026-12` -> « décembre 2026 », `null` -> « Non documenté ». */
export function formatDate(date: string | null, month: 'long' | 'short' = 'long'): string {
  if (!date) return UNDOCUMENTED;
  const hasDay = date.length > 7;
  return new Date(`${hasDay ? date.slice(0, 10) : `${date}-01`}T00:00:00Z`).toLocaleDateString('fr-FR', {
    day: hasDay ? 'numeric' : undefined,
    month,
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** Prix tel qu'écrit dans la fiche (aucun arrondi), virgule décimale. */
export function formatUsd(value: number | null): string {
  return value === null ? UNDOCUMENTED : `${String(value).replace('.', ',')} $`;
}

export function plural(count: number, singular: string, many = `${singular}s`): string {
  return `${count} ${count > 1 ? many : singular}`;
}
