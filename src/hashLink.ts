/** Conserve les valeurs brutes du routeur (encodage, ordre et clés répétées compris). */
export function withAnchor(hash: string, id: string): string {
  const pairs = hash.replace(/^#/, '').split('&')
    .filter((part) => part.indexOf('=') > 0 && !part.startsWith('ancre='));
  if (id) pairs.push(`ancre=${encodeURIComponent(id)}`);
  return pairs.length ? `#${pairs.join('&')}` : '';
}

export function parseAnchor(hash: string): string | null {
  const part = hash.replace(/^#/, '').split('&').find((p) => p.startsWith('ancre='));
  if (!part) return null;
  try {
    return decodeURIComponent(part.slice('ancre='.length)) || null;
  } catch {
    return null;
  }
}

export function anchorHref(id: string): string {
  return withAnchor(typeof window === 'undefined' ? '' : window.location.hash, id);
}

/** Limiter le saut au texte du lecteur, même pour une adresse fournie par un tiers. */
export function jumpToAnchor(id: string, restoreScroll = false): void {
  const target = document.getElementById(id);
  if (!target?.closest('.takt-prose-editorial')) return;
  document.querySelector('[data-reader-target]')?.removeAttribute('data-reader-target');
  target.setAttribute('data-reader-target', '');
  if (restoreScroll) return;
  window.history.replaceState(window.history.state, '', anchorHref(id));
  target.scrollIntoView({ block: 'start', inline: 'nearest' });
  target.focus({ preventScroll: true });
}
