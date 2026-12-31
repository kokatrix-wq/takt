import { useId, useRef, useState, type ReactNode } from 'react';
import { Copy, FileText, X } from 'lucide-react';
import { renderAgentMd, renderUpdateMd } from '../agent/agentMd';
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

export function updatePrompt(origin: string, full = false) {
  const instruction = 'cette méthode pour mettre à jour les guides Takt de ce projet.';
  return full
    ? `${renderUpdateMd(origin)}\n\nSuis ${instruction}`
    : `Lis ${origin}/mise-a-jour.md en entier et suis ${instruction}`;
}

/** `manualText` : copie refusée, texte à copier à la main. `failed` : autre échec. */
export type CopyResult = { message: string; manualText?: string; failed?: boolean };

/** Copie `text` ; en cas de refus, le rend pour une copie manuelle. */
export async function copyOrShow(text: string, message: string): Promise<CopyResult> {
  try {
    await navigator.clipboard.writeText(text);
    return { message };
  } catch {
    return {
      message: 'Copie impossible. Copiez manuellement le texte ci-dessous.',
      manualText: text,
    };
  }
}

export const copyPrompt = (text: string, full: boolean) =>
  copyOrShow(text, full ? 'Méthode et projet copiés.' : 'Phrase copiée.');

/** Cadre commun des fenêtres « Donner … à mon IA ». */
export function AiDialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialogRef = useModalDialog(onClose);
  const titleId = useId();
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
          <h2 id={titleId} className="text-xl font-semibold tracking-tight">{title}</h2>
          <button type="button" aria-label="Fermer" onClick={onClose} className="rounded-md p-2 text-ink-muted hover:bg-surface-active hover:text-ink">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Résultat de la copie, annoncé ; en cas de refus, le texte à copier à la main. */
export function CopyStatus({ result }: { result: CopyResult | null }) {
  const failed = result?.failed || result?.manualText !== undefined;
  return (
    <>
      <p role="status" aria-live="polite" className={`mt-2 min-h-5 font-medium [overflow-wrap:anywhere] ${failed ? 'text-danger-text' : 'text-action-text'}`}>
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
    </>
  );
}

const GOALS = [
  { id: 'start', label: 'Lancer un projet' },
  { id: 'update', label: 'Mettre à jour mes guides' },
] as const;
type Goal = (typeof GOALS)[number]['id'];

export default function GiveToAiDialog({ onClose, initialGoal = 'start' }: { onClose: () => void; initialGoal?: Goal }) {
  const helpId = useId();
  const [goal, setGoal] = useState<Goal>(initialGoal);
  const [project, setProject] = useState('');
  const [result, setResult] = useState<CopyResult | null>(null);
  const request = useRef(0);
  const origin = siteOrigin(typeof window === 'undefined' ? undefined : window.location);
  const updating = goal === 'update';
  const promptFor = (full: boolean) => (updating ? updatePrompt(origin, full) : projectPrompt(origin, project, full));
  const phrase = promptFor(false);

  /** Un réglage change : une copie encore en cours ne doit plus annoncer son résultat. */
  function reset() {
    request.current++;
    setResult(null);
  }

  async function copy(full: boolean) {
    const id = ++request.current;
    setResult(null);
    const text = full ? promptFor(true) : phrase;
    const next = await (updating && full ? copyOrShow(text, 'Méthode copiée.') : copyPrompt(text, full));
    if (id === request.current) setResult(next);
  }

  return (
    <AiDialog title="Donner Takt à mon IA" onClose={onClose}>
      <p className="mt-1 text-ink-secondary">
        {updating
          ? 'Collez la phrase dans l’IA qui travaille sur votre projet. Elle compare vos guides Takt au catalogue, puis propose les corrections avant d’écrire.'
          : 'Collez la phrase dans Claude Code, Codex, Antigravity ou un chat. Votre IA vous pose ses questions et prépare les fichiers.'}
      </p>
      <div role="group" aria-label="Que voulez-vous faire ?" className="mt-4 grid grid-cols-2 gap-1 rounded-lg border border-border bg-surface p-1">
        {GOALS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={goal === id}
            onClick={() => {
              reset();
              setGoal(id);
            }}
            className={`rounded-md px-2 py-2 font-medium ${goal === id ? 'bg-surface-active text-ink ring-1 ring-action/45' : 'text-ink-secondary hover:text-ink'}`}
          >
            {label}
          </button>
        ))}
      </div>
      {!updating && (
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
              reset();
              setProject(event.target.value);
            }}
          />
        </label>
      )}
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
        {updating
          ? 'Le second bouton copie toute la méthode. Sans accès au réseau, votre IA vous demandera aussi de coller le catalogue et le pack à jour.'
          : 'Le second bouton copie toute la méthode avec votre projet, y compris pour les agents sans accès au réseau.'}
      </p>
      <CopyStatus result={result} />
    </AiDialog>
  );
}
