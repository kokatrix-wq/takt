import React, { useEffect, useId, useRef } from 'react';
import {
  ShieldAlert,
} from 'lucide-react';
import type { BlindSpotAlert } from '../../engine/analyzer';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Dialogue modal accessible : focus piégé, Échap annule, focus rendu par l'appelant. */
export function CriticalConfirmDialog({
  alerts,
  actionLabel,
  confirmLabel,
  onCancel,
  onConfirm,
}: {
  alerts: readonly BlindSpotAlert[];
  actionLabel: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    cancelRef.current?.focus();
  }, []);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onCancel();
      return;
    }
    if (event.key !== 'Tab' || !dialogRef.current) return;
    const focusables = Array.from(
      dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
    );
    if (focusables.length === 0) return;
    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !dialogRef.current.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !dialogRef.current.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        onKeyDown={handleKeyDown}
        className="w-full max-w-lg rounded-xl border border-danger/40 bg-surface p-5 shadow-2xl shadow-black/75"
      >
        <div className="flex items-start gap-2.5">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-semibold text-ink">
              {alerts.length} alerte{alerts.length > 1 ? 's' : ''} critique{alerts.length > 1 ? 's' : ''} active{alerts.length > 1 ? 's' : ''}
            </h2>
            <p id={descId} className="mt-1 text-sm text-ink-secondary">
              Le fichier généré risque d’être inutilisable ou trompeur en l’état. Voulez-vous vraiment{' '}
              {actionLabel} ?
            </p>
          </div>
        </div>

        <ul className="mt-3 max-h-56 space-y-1.5 overflow-y-auto pr-1">
          {alerts.map((alert) => (
            <li
              key={alert.id}
              className="rounded-lg border border-danger/35 bg-danger/[0.08] px-3 py-2 text-[13px] text-danger-text"
            >
              <div className="font-semibold">{alert.title}</div>
              <div className="mt-0.5 opacity-90">→ {alert.remediation}</div>
            </li>
          ))}
        </ul>

        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-border bg-surface-active px-3 py-1.5 text-sm font-medium text-ink transition hover:border-border-strong"
          >
            Annuler et corriger
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="rounded-lg border border-danger/50 bg-danger/15 px-3 py-1.5 text-sm font-semibold text-danger-text transition hover:border-danger hover:bg-danger/25"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
