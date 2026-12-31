import { useEffect, useRef, type RefObject } from 'react';

/**
 * Boîte de dialogue modale : focus initial, focus piégé, Échap, focus rendu, fond figé.
 * Module autonome (aucune dépendance vers MarkdownView ni reportsLoader) : le catalogue, chargé au
 * démarrage, l'importe sans entraîner react-markdown ni les rapports dans le graphe initial.
 */

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const RECENT_CLICK_MS = 3000;
let lastClickedTrigger: { element: HTMLElement; time: number } | null = null;

const onDocumentClick = (event: MouseEvent) => {
  const trigger =
    event.detail > 0 && event.target instanceof Element
      ? event.target.closest<HTMLElement>(FOCUSABLE_SELECTOR)
      : null;
  lastClickedTrigger = trigger ? { element: trigger, time: Date.now() } : null;
};
const clearClickedTrigger = () => { lastClickedTrigger = null; };

/** Suit le dernier contrôle cliqué : WebKit laisse `activeElement` sur `body` au clic souris. */
export function initModalTriggerTracking(): void {
  document.addEventListener('click', onDocumentClick, true);
  document.addEventListener('keydown', clearClickedTrigger, true);
  if (typeof window !== 'undefined') window.addEventListener('popstate', clearClickedTrigger);
}

function isUsableTrigger(el: HTMLElement | null): el is HTMLElement {
  return Boolean(
    el &&
      el.isConnected &&
      !('disabled' in el && (el as HTMLButtonElement).disabled) &&
      el.getClientRects().length > 0,
  );
}

/** Déclencheur à qui rendre le focus : `activeElement` si présent, sinon le clic souris récent (WebKit). */
export function captureModalTrigger(dialog: HTMLElement, now = Date.now()): HTMLElement | null {
  const clicked = lastClickedTrigger;
  lastClickedTrigger = null;
  const { activeElement } = document;
  if (activeElement instanceof HTMLElement && activeElement !== document.body && !dialog.contains(activeElement)) {
    return activeElement;
  }
  if (clicked && now - clicked.time <= RECENT_CLICK_MS && !dialog.contains(clicked.element) && isUsableTrigger(clicked.element)) {
    return clicked.element;
  }
  return null;
}

function focusableIn(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el.getClientRects().length > 0,
  );
}

interface ModalDialogOptions {
  /** Élément à focaliser si l'élément déclencheur a disparu ou est désactivé à la fermeture. */
  fallbackFocus?: () => HTMLElement | null;
}

export function useModalDialog(
  onClose: () => void,
  options: ModalDialogOptions = {},
): RefObject<HTMLDivElement | null> {
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const fallbackRef = useRef(options.fallbackFocus);
  useEffect(() => {
    onCloseRef.current = onClose;
    fallbackRef.current = options.fallbackFocus;
  });

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;

    // `body` : aucun focus posé (lien direct, ou clic souris sur bouton dans WebKit).
    const trigger = captureModalTrigger(dialog);

    // Fond figé (sans décalage de la mise en page quand la barre de défilement disparaît).
    const { overflow, paddingRight } = document.body.style;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) document.body.style.paddingRight = `${scrollbarWidth}px`;

    // Focus initial : élément marqué `data-autofocus`, sinon premier élément focalisable, sinon la boîte.
    const initial =
      dialog.querySelector<HTMLElement>('[data-autofocus]') ?? focusableIn(dialog)[0] ?? dialog;
    initial.focus({ preventScroll: true });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = focusableIn(dialog);
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const active = document.activeElement;
      if (!dialog.contains(active) || active === dialog) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    // Si le focus s'échappe malgré tout (clic dans le fond, lecteur d'écran), on le ramène.
    const onFocusIn = (event: FocusEvent) => {
      if (event.target instanceof Node && !dialog.contains(event.target)) {
        (focusableIn(dialog)[0] ?? dialog).focus({ preventScroll: true });
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('focusin', onFocusIn);

    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('focusin', onFocusIn);
      document.body.style.overflow = overflow;
      document.body.style.paddingRight = paddingRight;
      if (lastClickedTrigger && dialog.contains(lastClickedTrigger.element)) lastClickedTrigger = null;
      (isUsableTrigger(trigger) ? trigger : (fallbackRef.current?.() ?? null))?.focus({
        preventScroll: true,
      });
    };
  }, []);

  return dialogRef;
}
