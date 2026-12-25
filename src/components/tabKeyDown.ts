import type { KeyboardEvent } from 'react';

/**
 * Motif ARIA « onglets » : flèches gauche/droite (avec bouclage), Début et Fin déplacent la
 * sélection ET le focus ; seul l'onglet actif est dans l'ordre de tabulation (tabindex itinérant).
 */
export function tabKeyDown<T extends string>(
  event: KeyboardEvent<HTMLElement>,
  ids: readonly T[],
  current: T,
  select: (id: T) => void,
  domId: (id: T) => string,
) {
  const index = ids.indexOf(current);
  let nextIndex: number;
  switch (event.key) {
    case 'ArrowRight':
      nextIndex = (index + 1) % ids.length;
      break;
    case 'ArrowLeft':
      nextIndex = (index - 1 + ids.length) % ids.length;
      break;
    case 'Home':
      nextIndex = 0;
      break;
    case 'End':
      nextIndex = ids.length - 1;
      break;
    default:
      return;
  }
  event.preventDefault();
  const next = ids[nextIndex];
  if (next === undefined) return;
  select(next);
  document.getElementById(domId(next))?.focus();
}
