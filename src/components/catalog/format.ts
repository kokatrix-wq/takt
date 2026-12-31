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

/** Paire de prix API entrée / sortie par million de tokens ; « Non documenté » si absents. */
export function formatApiPrice(input: number | null, output: number | null, compact = false): string {
  if (input === null && output === null) return UNDOCUMENTED;
  const pair = `${formatUsd(input)} / ${formatUsd(output)}`;
  return compact ? pair : `${pair} par M`;
}

/** Vitesse en tokens/s sans arrondi ; « Non documenté » si absente. */
export function formatSpeed(speed: number | null, compact = false): string {
  if (speed === null) return UNDOCUMENTED;
  return `${String(speed).replace('.', ',')} ${compact ? 'tok/s' : 'tokens/s'}`;
}

/** Libellé du bouton de pile active : profil nommé ou pile personnalisée. */
export function formatStackButtonLabel(presetLabel: string | null | undefined, count: number): string {
  return presetLabel ? `Pile : ${presetLabel} (${count})` : `Ma pile (${count})`;
}

export function plural(count: number, singular: string, many = `${singular}s`): string {
  return `${count} ${count > 1 ? many : singular}`;
}
