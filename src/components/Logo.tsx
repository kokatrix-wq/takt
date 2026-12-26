interface LogoProps {
  size?: number;
  className?: string;
}

/**
 * Marque Takt : quatre temps d'une mesure (4/4), premier temps accentué.
 * Grille entière 16×16, quatre couleurs d'identité (`--takt-brand-1..4`), décorative par défaut.
 */
export function Logo({ size = 32, className }: LogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 16 16"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <rect x="1" y="1" width="2" height="14" fill="var(--takt-brand-1)" />
      <rect x="5" y="5" width="2" height="6" fill="var(--takt-brand-2)" />
      <rect x="9" y="5" width="2" height="6" fill="var(--takt-brand-3)" />
      <rect x="13" y="5" width="2" height="6" fill="var(--takt-brand-4)" />
    </svg>
  );
}

/** Nom « Takt » en 4 couleurs, commun à l'en-tête et au pied de page. Décoratif : le parent porte le texte accessible. */
export function Wordmark() {
  return (
    <span aria-hidden="true">
      <span className="text-brand-1">T</span><span className="text-brand-2">a</span><span className="text-brand-3">k</span><span className="text-brand-4">t</span>
    </span>
  );
}

export function BackToTop({ compact = false }: { compact?: boolean }) {
  return (
    <button
      type="button"
      aria-label="Revenir en haut de la page"
      onClick={() => {
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        window.scrollTo({ top: 0, behavior: reduced ? 'instant' : 'smooth' });
      }}
      className="inline-flex min-h-10 min-w-10 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-md text-base font-semibold tracking-tight focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
    >
      <Logo className="h-8 w-8 shrink-0" />
      <span className={compact ? 'max-sm:hidden' : undefined}><Wordmark /></span>
    </button>
  );
}
