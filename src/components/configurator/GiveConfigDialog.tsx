import { useId, useMemo, useState } from 'react';
import { Copy, Package } from 'lucide-react';
import type { ProjectContextInput } from '../../engine/companion';
import type { CompiledGuideResult } from '../../engine/compiler';
import type { GeneratorConfig } from '../../types/schema';
import { AiDialog, CopyStatus, copyOrShow, siteOrigin, type CopyResult } from '../GiveToAiDialog';
import { buildConfigForAi } from './configForAi';

/** « Donner cette config à mon IA » : chargée à l'ouverture, avec le moteur des packs. */
export default function GiveConfigDialog({
  config,
  compiled,
  projectContext,
  includeContext,
  setIncludeContext,
  onDownload,
  onClose,
}: {
  config: GeneratorConfig;
  compiled: CompiledGuideResult;
  projectContext: ProjectContextInput;
  /** Même accord que pour le lien partagé. */
  includeContext: boolean;
  setIncludeContext: (include: boolean) => void;
  /** Renvoie `false` si le navigateur refuse le téléchargement. */
  onDownload: (blob: Blob, fileName: string) => boolean;
  onClose: () => void;
}) {
  const hintId = useId();
  const helpId = useId();
  const [result, setResult] = useState<CopyResult | null>(null);
  const origin = siteOrigin(typeof window === 'undefined' ? undefined : window.location);
  const { text, fileCount, phrase, zipName, zip } = useMemo(
    () => buildConfigForAi(config, compiled, projectContext, origin, includeContext),
    [config, compiled, projectContext, origin, includeContext],
  );
  const size = `${Math.ceil(new TextEncoder().encode(text).length / 1000)} Ko`;

  // Le texte est prêt avant le clic : la copie part tout de suite, comme l'exigent les navigateurs.
  async function copyFiles() {
    setResult(null);
    setResult(await copyOrShow(text, `Texte copié (${size}). Collez-le dans votre IA.`));
  }

  async function downloadAndCopyPhrase() {
    setResult(null);
    if (!onDownload(new Blob([zip as Uint8Array<ArrayBuffer>], { type: 'application/zip' }), zipName)) {
      setResult({ message: 'Téléchargement impossible dans ce navigateur. Copiez plutôt le texte.', failed: true });
      return;
    }
    const copied = await copyOrShow(phrase, `${zipName} téléchargé et phrase copiée. Joignez le fichier à votre message.`);
    setResult(copied.manualText ? { ...copied, message: `${zipName} téléchargé. ${copied.message}` } : copied);
  }

  return (
    <AiDialog title="Donner cette config à mon IA" onClose={onClose}>
      <p className="mt-1 text-ink-secondary">
        Une IA ne peut pas lire un lien de configuration. Ce texte contient vos {fileCount} fichiers et lui demande
        d’attendre votre accord avant d’écrire.
      </p>
      <label className="mt-5 flex cursor-pointer items-start gap-2.5 font-medium">
        <input
          type="checkbox"
          checked={includeContext}
          onChange={(event) => {
            setResult(null);
            setIncludeContext(event.target.checked);
          }}
          aria-describedby={hintId}
          className="mt-0.5 h-4 w-4 shrink-0 accent-action"
        />
        Inclure le contexte projet
      </label>
      <p id={hintId} className="mt-1 pl-6.5 text-[13px] text-ink-muted">
        Nom du projet, stack, répertoires clés et interdits. Sans lui, votre IA cherchera ces informations ou vous les
        demandera. Ce choix vaut aussi pour le lien partagé. La commande de vérification est toujours incluse.
      </p>
      <p className="mt-4">
        <span className="font-medium">Taille du texte :</span> {size}, soit {text.length.toLocaleString('fr-FR')} caractères.
      </p>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          data-autofocus
          onClick={() => void copyFiles()}
          className="inline-flex grow items-center justify-center gap-2 rounded-lg bg-action px-3 py-2.5 font-semibold text-action-ink hover:bg-action-hover"
        >
          <Copy className="h-4 w-4" aria-hidden="true" />
          Copier le texte
        </button>
        <button
          type="button"
          onClick={() => void downloadAndCopyPhrase()}
          aria-describedby={helpId}
          className="inline-flex grow items-center justify-center gap-2 rounded-lg border border-border-strong bg-surface px-3 py-2.5 font-medium hover:bg-surface-active"
        >
          <Package className="h-4 w-4" aria-hidden="true" />
          Télécharger le ZIP et copier une phrase
        </button>
      </div>
      <p id={helpId} className="mt-2 text-[13px] text-ink-muted">
        Texte trop long pour votre IA ? Joignez-lui le ZIP avec la phrase copiée.{' '}
        <strong className="font-semibold text-ink-secondary">Le ZIP contient toujours le contexte projet</strong>, même si
        la case est décochée.
      </p>
      <CopyStatus result={result} />
    </AiDialog>
  );
}
