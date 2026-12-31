import type React from 'react';
import { useRef, type ReactNode, type RefObject } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileJson,
  Link2,
  Upload,
} from 'lucide-react';
import type { ShareFallback } from './configuratorLogic';

interface ShareProps {
  open: boolean;
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
  linkCopied: boolean;
  includeContext: boolean;
  setIncludeContext: (include: boolean) => void;
  /** Lien à copier à la main, `null` s'il n'y en a pas ou s'il ne correspond plus à l'état. */
  fallback: ShareFallback | null;
  fallbackInputRef: RefObject<HTMLInputElement | null>;
  onCopyLink: () => Promise<void>;
}

/** Barre d'export : pack ZIP (action principale), don à une IA, partage, JSON. */
export function ExportBar({
  ids,
  zipButton,
  giveButton,
  jsonDownloaded,
  onExportJson,
  onImportJson,
  share,
}: {
  ids: { sharePanel: string; shareHint: string; shareCheckbox: string; shareFallback: string };
  zipButton: ReactNode;
  giveButton: ReactNode;
  jsonDownloaded: boolean;
  onExportJson: () => void;
  onImportJson: (event: React.ChangeEvent<HTMLInputElement>) => void;
  share: ShareProps;
}) {
  const {
    open: shareOpen,
    setOpen: setShareOpen,
    linkCopied: sharedLink,
    includeContext: includeContextInLink,
    setIncludeContext: setIncludeContextInLink,
    fallback: shareFallback,
    fallbackInputRef: shareFallbackInputRef,
    onCopyLink: handleCopyShareLink,
  } = share;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const shareToggleRef = useRef<HTMLButtonElement>(null);

  const closeSharePanel = () => {
    setShareOpen(false);
    shareToggleRef.current?.focus();
  };

  return (
    <div
      className="shrink-0 border-b border-border-subtle px-3 py-2"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && shareOpen) {
          e.stopPropagation();
          closeSharePanel();
        }
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Masqués sous `lg` : les boutons du haut de page prennent le relais. */}
        {zipButton}
        {giveButton}

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            ref={shareToggleRef}
            type="button"
            onClick={() => setShareOpen((v) => !v)}
            aria-expanded={shareOpen}
            aria-controls={ids.sharePanel}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[13px] font-semibold transition ${
              sharedLink
                ? 'border-action bg-action text-action-ink'
                : 'border-action/40 bg-action-surface/75 text-action-text-strong hover:border-action hover:bg-action-surface'
            }`}
            title="Partager cette configuration par un lien (#config=..., zéro stockage local)"
          >
            {sharedLink ? (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{sharedLink ? 'Lien copié !' : 'Partager le lien'}</span>
            {shareOpen ? (
              <ChevronUp className="h-3 w-3" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3 w-3" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={onExportJson}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface-active px-2.5 py-1.5 text-[13px] font-medium text-ink-secondary transition hover:border-border-strong hover:text-ink"
            title="Exporter la configuration Takt et le contexte projet en JSON"
          >
            {jsonDownloaded ? (
              <Check className="h-3.5 w-3.5 text-ink-secondary" aria-hidden="true" />
            ) : (
              <FileJson className="h-3.5 w-3.5 text-ink-secondary" aria-hidden="true" />
            )}
            .json
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface-active px-2.5 py-1.5 text-[13px] font-medium text-ink-secondary transition hover:border-border-strong hover:text-ink"
            title="Importer une configuration Takt (.json)"
          >
            <Upload className="h-3.5 w-3.5 text-ink-secondary" aria-hidden="true" />
            Importer
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={onImportJson}
            className="hidden"
            aria-label="Fichier de configuration Takt à importer"
          />
        </div>
      </div>

      {shareOpen && (
        <div
          id={ids.sharePanel}
          className="mt-2.5 border-t border-border-subtle pt-2.5"
        >
          <label htmlFor={ids.shareCheckbox} className="flex cursor-pointer items-start gap-2.5">
            <input
              id={ids.shareCheckbox}
              type="checkbox"
              checked={includeContextInLink}
              onChange={(e) => setIncludeContextInLink(e.target.checked)}
              aria-describedby={ids.shareHint}
              className="mt-0.5 h-3.5 w-3.5 rounded border-border-strong bg-bg accent-action"
            />
            <span className="text-sm font-medium text-ink">
              Inclure le contexte projet dans le lien partagé
            </span>
          </label>
          <p id={ids.shareHint} className="mt-1 pl-6 text-[13px] text-ink-muted">
            Le nom du projet, la stack, les répertoires clés et les Non-Goals deviennent lisibles par
            toute personne qui reçoit le lien.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2 pl-6">
            <button
              type="button"
              onClick={() => void handleCopyShareLink()}
              className="inline-flex items-center gap-1 rounded-md border border-action/50 bg-action-surface px-2.5 py-1 text-[13px] font-semibold text-action-text-strong transition hover:border-action"
            >
              <Copy className="h-3 w-3" aria-hidden="true" />
              Copier le lien
            </button>
            <button
              type="button"
              onClick={closeSharePanel}
              className="rounded-md px-2 py-1 text-[13px] text-ink-muted hover:text-ink"
            >
              Fermer
            </button>
          </div>
          {shareFallback && (
            <div className="mt-2 pl-6">
              <label
                htmlFor={ids.shareFallback}
                className="mb-0.5 block text-xs font-medium text-warning-text"
              >
                Lien à copier manuellement (Ctrl+C)
              </label>
              <input
                ref={shareFallbackInputRef}
                id={ids.shareFallback}
                type="text"
                readOnly
                value={shareFallback.url}
                onFocus={(e) => e.currentTarget.select()}
                className="w-full rounded-md border border-warning/40 bg-bg px-2.5 py-1.5 font-mono text-[13px] text-ink focus:border-warning"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
