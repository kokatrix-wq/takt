import { Component, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';

interface ChunkErrorBoundaryProps {
  children: ReactNode;
  /** Titre court du message d'échec (français). */
  title: string;
  /** Conseil affiché sous le titre. */
  advice: ReactNode;
  /** Changer cette valeur fait sortir de l'état d'erreur (onglet, mode d'aperçu…). */
  resetKey?: unknown;
  /** Conteneur (marges) du message d'échec ; les enfants, eux, ne sont jamais enveloppés. */
  wrapperClassName?: string;
}

interface ChunkErrorBoundaryState {
  failed: boolean;
  resetKey: unknown;
}

/**
 * Confine l'échec d'un chunk chargé à la demande (`React.lazy` : hors ligne, ancien hash en 404 après
 * redéploiement) : sans lui, React démonterait toute l'application et l'état en cours serait perdu.
 *
 * Pas de bouton « Réessayer » : `React.lazy` mémorise l'import rejeté et le navigateur peut mémoriser
 * l'échec du module, un nouvel essai sur le même composant ne relancerait rien. Jamais de rechargement
 * automatique : l'utilisateur exporte d'abord sa configuration s'il le souhaite.
 */
export class ChunkErrorBoundary extends Component<ChunkErrorBoundaryProps, ChunkErrorBoundaryState> {
  constructor(props: ChunkErrorBoundaryProps) {
    super(props);
    this.state = { failed: false, resetKey: props.resetKey };
  }

  static getDerivedStateFromError(): Partial<ChunkErrorBoundaryState> {
    return { failed: true };
  }

  static getDerivedStateFromProps(
    props: ChunkErrorBoundaryProps,
    state: ChunkErrorBoundaryState,
  ): Partial<ChunkErrorBoundaryState> | null {
    if (props.resetKey !== state.resetKey) {
      return { failed: false, resetKey: props.resetKey };
    }
    return null;
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className={this.props.wrapperClassName}>
        <div
          role="alert"
          className="rounded-lg border border-[#ff6568]/40 bg-[#ff6568]/[0.1] px-4 py-3 text-xs text-[#ff8f91]"
        >
          <p className="inline-flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {this.props.title}
          </p>
          <p className="mt-1 text-[11px] text-[#ff8f91]/90">{this.props.advice}</p>
        </div>
      </div>
    );
  }
}
