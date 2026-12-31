import type React from 'react';
import {
  AlertOctagon,
  Check,
  ExternalLink,
  Loader2,
  Package,
  X,
} from 'lucide-react';
import { governanceData } from '../../data/ssot';
import type { Notice } from './configuratorLogic';

/** Référence d'issue cliquable via `governanceData.issueUrls` ; texte simple si elle est inconnue. */
export function IssueRefLinks({ issueRef, className }: { issueRef: string; className: string }) {
  const links = Object.prototype.hasOwnProperty.call(governanceData.issueUrls, issueRef)
    ? governanceData.issueUrls[issueRef]
    : undefined;
  if (!links || links.length === 0) {
    return <span className={className}>{issueRef}</span>;
  }
  return (
    <>
      {links.map((link) => (
        <a
          key={link.url}
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
          className={`${className} inline-flex items-center gap-0.5 underline-offset-2 hover:underline`}
          title={`${link.label} (GitHub, nouvel onglet)`}
        >
          {link.label}
          <ExternalLink className="h-2.5 w-2.5 opacity-75" aria-hidden="true" />
          <span className="sr-only"> (nouvel onglet)</span>
        </a>
      ))}
    </>
  );
}

/**
 * Bouton du pack ZIP, rendu à deux endroits (haut de page sous `lg`, studio à partir de `lg`) :
 * `visibilityClass` en masque toujours un en `display:none`, un seul est visible et accessible.
 */
export function ZipButton({
  visibilityClass,
  isLarge,
  zipLoading,
  downloaded,
  onClick,
}: {
  visibilityClass: string;
  isLarge: boolean;
  zipLoading: boolean;
  downloaded: boolean;
  onClick: (event: React.MouseEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-disabled={zipLoading}
      aria-busy={zipLoading}
      className={`${visibilityClass} items-center gap-1.5 rounded-lg bg-action font-bold text-action-ink shadow-md shadow-action/20 transition hover:bg-action-hover aria-disabled:cursor-wait aria-disabled:opacity-75`}
      title={
        isLarge
          ? 'Guide du Lead, SOP, fichiers de chantier (CHANTIER.md, SPEC.md, STATE.md), snippets natifs et INSTALL.md dans une seule archive'
          : 'Guide du Lead, SOP, HANDOFF.md, snippets natifs et INSTALL.md dans une seule archive'
      }
    >
      {zipLoading ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : downloaded ? (
        <Check className="h-4 w-4" aria-hidden="true" />
      ) : (
        <Package className="h-4 w-4" aria-hidden="true" />
      )}
      {zipLoading ? 'Génération du pack…' : 'Télécharger le pack ZIP (+ INSTALL.md)'}
    </button>
  );
}

/** Notice (succès ou erreur) ; `visibilityClass` porte le `display` selon l'emplacement. */
export function NoticeBanner({
  notice,
  visibilityClass,
  extraClass,
  onClose,
}: {
  notice: Notice;
  visibilityClass: string;
  extraClass: string;
  onClose: () => void;
}) {
  return (
    <div
      role={notice.type === 'err' ? 'alert' : 'status'}
      className={`${visibilityClass} items-start justify-between gap-2 px-4 py-2 text-sm ${extraClass} ${
        notice.type === 'ok' ? 'bg-surface-active text-ink-strong' : 'bg-danger/15 text-danger-text'
      }`}
    >
      <span className="inline-flex min-w-0 items-start gap-2">
        {notice.type === 'ok' ? (
          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-secondary" aria-hidden="true" />
        ) : (
          <AlertOctagon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        )}
        <span className="min-w-0 break-words">{notice.text}</span>
      </span>
      <button
        type="button"
        onClick={onClose}
        className="shrink-0 rounded p-0.5 opacity-75 hover:bg-white/10 hover:opacity-100"
        aria-label="Fermer le message"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
