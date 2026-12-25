import { useId, useRef, useState } from 'react';
import { Copy, FileText, X } from 'lucide-react';
import { renderAgentMd } from '../agent/agentMd';
import { useModalDialog } from './useModalDialog';

export function siteOrigin(location?: Pick<Location, 'protocol' | 'origin'>) {
  return location && ['http:', 'https:'].includes(location.protocol)
    ? location.origin
    : 'https://takt-rose.vercel.app';
}

export function projectPrompt(origin: string, project: string, full = false) {
  const description = project.trim().replace(/\s+/g, ' ') || '[décrivez-le en une phrase]';
  const instruction = `cette méthode pour lancer mon projet : ${description}`;
  return full
    ? `${renderAgentMd(origin)}\n\nSuis ${instruction}`
    : `Lis ${origin}/agent.md en entier et suis ${instruction}`;
}

type CopyResult = { message: string; manualText?: string };

export async function copyPrompt(text: string, full: boolean): Promise<CopyResult> {
  try {
    await navigator.clipboard.writeText(text);
    return { message: full ? 'Méthode et projet copiés.' : 'Phrase copiée.' };
  } catch {
    return {
      message: 'Copie impossible. Copiez manuellement le texte ci-dessous.',
      manualText: text,
    };
  }
}

export default function GiveToAiDialog({ onClose }: { onClose: () => void }) {
  const dialogRef = useModalDialog(onClose);
  const titleId = useId();
  const helpId = useId();
  const [project, setProject] = useState('');
  const [result, setResult] = useState<CopyResult | null>(null);
  const request = useRef(0);
  const origin = siteOrigin(typeof window === 'undefined' ? undefined : window.location);
  const phrase = projectPrompt(origin, project);

  async function copy(full: boolean) {
    const id = ++request.current;
    setResult(null);
    const next = await copyPrompt(full ? projectPrompt(origin, project, true) : phrase, full);
    if (id === request.current) setResult(next);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-xs" onClick={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
        className="max-h-full w-full max-w-xl overflow-y-auto rounded-xl border border-border bg-bg p-4 text-sm text-ink shadow-2xl sm:p-6"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 id={titleId} className="text-xl font-semibold tracking-tight">Donner Takt à mon IA</h2>
          <button type="button" aria-label="Fermer" onClick={onClose} className="rounded-md p-2 text-ink-muted hover:bg-surface-active hover:text-ink">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <p className="mt-1 text-ink-secondary">
          Collez la phrase dans Claude Code, Codex, Antigravity ou un chat. Votre IA vous pose ses questions et prépare les fichiers.
        </p>
        <label className="mt-5 block font-medium">
          Votre projet en une phrase <span className="font-normal text-ink-muted">(facultatif)</span>
          <textarea
            data-autofocus
            rows={2}
            autoComplete="off"
            spellCheck={false}
            placeholder="Ex. Un calendrier partagé pour mon association"
            className="mt-2 block w-full resize-y rounded-lg border border-border-strong bg-surface px-3 py-2 text-base font-normal placeholder:text-ink-muted sm:text-sm"
            value={project}
            onChange={(event) => {
              request.current++;
              setResult(null);
              setProject(event.target.value);
            }}
          />
        </label>
        <p className="mt-4 font-medium">Aperçu de la phrase</p>
        <p className="mt-2 max-h-32 select-all overflow-y-auto rounded-lg border border-border bg-surface p-3 text-ink-secondary [overflow-wrap:anywhere]">{phrase}</p>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={() => copy(false)}
            className="inline-flex grow items-center justify-center gap-2 rounded-lg bg-action px-3 py-2.5 font-semibold text-action-ink hover:bg-action-hover"
          >
            <Copy className="h-4 w-4" aria-hidden="true" />
            Copier la phrase
          </button>
          <button
            type="button"
            onClick={() => copy(true)}
            aria-describedby={helpId}
            className="inline-flex grow items-center justify-center gap-2 rounded-lg border border-border-strong bg-surface px-3 py-2.5 font-medium hover:bg-surface-active"
          >
            <FileText className="h-4 w-4" aria-hidden="true" />
            Mon IA n'ouvre pas les liens
          </button>
        </div>
        <p id={helpId} className="mt-2 text-[13px] text-ink-muted">
          Le second bouton copie toute la méthode avec votre projet, y compris pour les agents sans accès au réseau.
        </p>
        <p role="status" aria-live="polite" className={`mt-2 min-h-5 font-medium ${result?.manualText ? 'text-danger-text' : 'text-action-text'}`}>
          {result?.message}
        </p>
        {result?.manualText && (
          <textarea
            aria-label="Texte à copier manuellement"
            readOnly
            rows={5}
            value={result.manualText}
            onFocus={(event) => event.target.select()}
            className="mt-2 block w-full rounded-lg border border-border bg-surface p-3"
          />
        )}
      </div>
    </div>
  );
}
