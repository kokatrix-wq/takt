import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Maximize2, X } from 'lucide-react';
import { resolveReportAssetUrl, slugifyHeading } from '../data/reportsLoader';
import { useModalDialog } from './useModalDialog';

interface MarkdownViewProps {
  markdown: string;
  compact?: boolean;
  className?: string;
}

// ---------------------------------------------------------------------------
// Sécurité des URL (M-08)
//
// `MarkdownView` affiche aussi des guides issus d'un lien `#config=` NON FIABLE : une image
// distante (`![](https://…)`) serait une requête sortante déclenchée par la simple ouverture du
// lien (pistage, exfiltration par l'URL). Seuls les fichiers locaux sont donc acceptés.
// ---------------------------------------------------------------------------

/** Contrôles C0/C1, espaces (dont Unicode) et caractères invisibles : les navigateurs les ignorent dans une URL. */
function hasControlOrSpace(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (
      code <= 0x20 || // C0 + espace
      (code >= 0x7f && code <= 0xa0) || // DEL, C1, espace insécable
      code === 0x1680 ||
      code === 0x180e ||
      (code >= 0x2000 && code <= 0x200f) || // espaces typographiques, zéro largeur, marques de direction
      (code >= 0x2028 && code <= 0x202f) ||
      (code >= 0x205f && code <= 0x206f) ||
      code === 0x3000 ||
      code === 0xfeff
    ) {
      return true;
    }
  }
  return false;
}
const MAX_DECODE_ROUNDS = 4;

/**
 * La valeur brute puis chacune de ses formes décodées (`%2e%2e` -> `..`, `%252e` -> `%2e` -> `.`).
 * `null` si l'encodage est invalide (`%zz`) ou ne se stabilise pas (empilement d'encodages).
 */
function decodingStages(value: string): string[] | null {
  const stages = [value];
  let current = value;
  for (let round = 0; round < MAX_DECODE_ROUNDS; round += 1) {
    let next: string;
    try {
      next = decodeURIComponent(current);
    } catch {
      return null;
    }
    if (next === current) return stages;
    stages.push(next);
    current = next;
  }
  return null;
}

/** Vue « navigateur » : `\` vaut `/` pour les schémas spéciaux (`/\hôte` == `//hôte`). */
function asBrowserPath(value: string): string {
  return value.replace(/\\/g, '/');
}

/** Syntaxe d'un chemin purement local : ni schéma, ni `//hôte`, ni `..`, ni caractère de contrôle. */
function isLocalPathSyntax(value: string): boolean {
  if (value === '' || hasControlOrSpace(value)) return false;
  const path = asBrowserPath(value);
  if (path.startsWith('//')) return false;
  // Un « : » dans le premier segment est un schéma (`javascript:`, `C:`, `data:`…).
  if ((path.split(/[/?#]/, 1)[0] ?? '').includes(':')) return false;
  const pathname = path.split(/[?#]/, 1)[0] ?? '';
  return !pathname.split('/').includes('..');
}

/**
 * Contrôle de la source AVANT résolution : fichier local uniquement, soit `/reports/…`, soit un
 * chemin relatif. Toute forme décodée (`%2e%2e`, `%5c`, double encodage) est contrôlée aussi.
 */
export function isSafeLocalImagePath(src: string | null | undefined): boolean {
  if (typeof src !== 'string') return false;
  const stages = decodingStages(src);
  if (!stages) return false;
  return stages.every((stage) => {
    if (!isLocalPathSyntax(stage)) return false;
    const path = asBrowserPath(stage);
    return !path.startsWith('/') || path.startsWith('/reports/');
  });
}

/** Contrôle de l'URL APRÈS `resolveReportAssetUrl` (la base `BASE_URL` s'ajoute au chemin). */
export function isSafeResolvedAssetUrl(url: string | null | undefined): boolean {
  if (typeof url !== 'string') return false;
  const stages = decodingStages(url);
  return stages !== null && stages.every(isLocalPathSyntax);
}

/** URL à placer dans `<img src>`, ou `null` si la source est refusée (avant ou après résolution). */
export function resolveSafeImageSrc(src: string | null | undefined): string | null {
  if (!isSafeLocalImagePath(src)) return null;
  const resolved = resolveReportAssetUrl(src ?? undefined);
  return isSafeResolvedAssetUrl(resolved) ? resolved : null;
}

const SAFE_LINK_SCHEMES = new Set(['http', 'https', 'mailto']);

/**
 * Lien `<a>` : `http(s):`, `mailto:`, ancre `#…` ou chemin relatif. Tout autre schéma
 * (`javascript:`, `data:`, `vbscript:`, `blob:`, `file:`…), `//hôte` ou `\\hôte` est refusé.
 */
export function isSafeLinkHref(href: string | null | undefined): boolean {
  // Contrôle/espace : seule la valeur brute compte (un `%20` décodé au milieu d'un chemin est
  // légitime, ex. `Schema%20v1.26.zip`) ; le navigateur ne décode jamais avant d'analyser le schéma.
  if (typeof href !== 'string' || href === '' || hasControlOrSpace(href)) return false;
  // Formes décodées : contrôle de schéma uniquement, par prudence (`javascript%3A…`).
  const stages = decodingStages(href) ?? [href];
  return stages.every((stage) => {
    const path = asBrowserPath(stage);
    if (path.startsWith('//')) return false;
    const firstSegment = path.split(/[/?#]/, 1)[0] ?? '';
    if (!firstSegment.includes(':')) return true;
    const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(firstSegment)?.[1];
    return scheme !== undefined && SAFE_LINK_SCHEMES.has(scheme.toLowerCase());
  });
}

// ---------------------------------------------------------------------------
// Identifiants de titres (ancres du sommaire)
//
// Calculés une seule fois par document, dans le pipeline remark (fonction pure de l'arbre),
// et non plus par un compteur modifié pendant le rendu : stable sous StrictMode (double rendu),
// lors d'un re-rendu partiel et avec des titres en double (`x`, `x-1`, `x-2`…).
// Même algorithme que `extractTocHeadings` (reportsLoader) : slug, puis suffixe `-n`.
// ---------------------------------------------------------------------------

interface MdNode {
  type: string;
  value?: string;
  depth?: number;
  children?: MdNode[];
  data?: { hProperties?: Record<string, unknown> } & Record<string, unknown>;
}

function mdastText(node: MdNode): string {
  if (typeof node.value === 'string') return node.value;
  return (node.children ?? []).map(mdastText).join('');
}

function walkHeadings(node: MdNode, visit: (heading: MdNode) => void): void {
  if (node.type === 'heading') visit(node);
  for (const child of node.children ?? []) walkHeadings(child, visit);
}

/** Plugin remark : pose `id` sur les titres h2/h3 (les seuls repris dans le sommaire). */
function remarkHeadingIds() {
  return (tree: MdNode) => {
    const counts = new Map<string, number>();
    walkHeadings(tree, (heading) => {
      if (heading.depth !== 2 && heading.depth !== 3) return;
      const base = slugifyHeading(mdastText(heading).trim()) || 'section';
      const seen = counts.get(base) ?? 0;
      counts.set(base, seen + 1);
      const data = heading.data ?? (heading.data = {});
      data.hProperties = { ...data.hProperties, id: seen === 0 ? base : `${base}-${seen}` };
    });
  };
}

const REMARK_PLUGINS = [remarkGfm, remarkHeadingIds];

// ---------------------------------------------------------------------------
// Rendu
// ---------------------------------------------------------------------------

function BlockedImage({ alt, inline }: { alt: string; inline: boolean }) {
  return (
    <span
      className={
        inline
          ? 'mx-0.5 inline-block rounded-xs border border-dashed border-border-strong px-1 align-middle text-[max(0.85em,0.75rem)] text-ink-muted'
          : 'my-5 block rounded-xl border border-dashed border-border-strong bg-bg px-4 py-3 text-sm text-ink-muted'
      }
      data-blocked-image=""
    >
      {alt} <span className="text-warning-text">— image externe bloquée</span>
    </span>
  );
}

interface ZoomedImage {
  src: string;
  alt: string;
}

function ImageZoomDialog({ image, onClose }: { image: ZoomedImage; onClose: () => void }) {
  const dialogRef = useModalDialog(onClose);
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={image.alt}
        tabIndex={-1}
        className="relative max-h-[92vh] max-w-[94vw] overflow-auto rounded-xl border border-border-strong bg-surface p-3 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-2 flex items-center justify-between gap-4 px-1">
          <span className="text-sm text-ink-secondary">{image.alt}</span>
          <button
            type="button"
            onClick={onClose}
            data-autofocus=""
            className="rounded-lg border border-border bg-surface-active p-1.5 text-ink-muted hover:border-border-strong hover:text-ink"
            aria-label="Fermer l’image agrandie"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <img src={image.src} alt={image.alt} className="max-h-[82vh] w-auto rounded-lg bg-white object-contain" />
      </div>
    </div>,
    document.body,
  );
}

const MARKDOWN_COMPONENTS: React.ComponentProps<typeof ReactMarkdown>['components'] = {
  table({ children }) {
    return (
      <div className="table-wrap">
        <table>{children}</table>
      </div>
    );
  },
  a({ href, children }) {
    if (!isSafeLinkHref(href)) {
      // Schéma dangereux ou lien vide : le texte reste lisible, sans destination.
      return <span>{children}</span>;
    }
    const isExternal = /^https?:/i.test(href ?? '');
    return (
      <a
        href={href}
        target={isExternal ? '_blank' : undefined}
        rel={isExternal ? 'noopener noreferrer' : undefined}
      >
        {children}
      </a>
    );
  },
};

export function MarkdownView({ markdown, compact = false, className = '' }: MarkdownViewProps) {
  const [zoomedImg, setZoomedImg] = useState<ZoomedImage | null>(null);

  // Identité stable (`setZoomedImg` est stable) : sinon React remonterait chaque <img> et chaque
  // bouton d'agrandissement à chaque rendu (rechargement de l'image, focus et déclencheur perdus).
  const components = useMemo<typeof MARKDOWN_COMPONENTS>(
    () => ({
      ...MARKDOWN_COMPONENTS,
      img({ src, alt }) {
        const altText = alt || 'Illustration';
        const isInlineGlyph = altText.startsWith('symbole-inline-');
        const resolved = resolveSafeImageSrc(src);

        if (resolved === null) {
          return <BlockedImage alt={altText} inline={isInlineGlyph} />;
        }

        if (isInlineGlyph) {
          return (
            <img
              src={resolved}
              alt=""
              aria-hidden="true"
              className="mx-0.5 inline-block h-4 w-auto rounded-xs bg-white/90 px-0.5 align-middle"
              loading="lazy"
            />
          );
        }

        return (
          <span className="my-5 block">
            <button
              type="button"
              onClick={() => setZoomedImg({ src: resolved, alt: altText })}
              className="group relative block w-full cursor-zoom-in overflow-hidden rounded-xl border border-border bg-bg p-2 text-left transition hover:border-action/50"
              aria-label={`Agrandir l’image : ${altText}`}
              aria-haspopup="dialog"
            >
              <img
                src={resolved}
                alt={altText}
                className="mx-auto max-h-[560px] w-auto rounded-lg bg-white object-contain"
                loading="lazy"
              />
              <span className="mt-2 flex items-center justify-between px-1 text-sm text-ink-muted">
                <span className="truncate">{altText}</span>
                <span className="inline-flex items-center gap-1 text-action-text opacity-85 group-hover:opacity-100">
                  <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Agrandir
                </span>
              </span>
            </button>
          </span>
        );
      },
    }),
    [],
  );

  return (
    <>
      <div className={`takt-prose ${compact ? 'takt-prose-compact' : ''} ${className}`}>
        <ReactMarkdown remarkPlugins={REMARK_PLUGINS} components={components}>
          {markdown}
        </ReactMarkdown>
      </div>

      {zoomedImg && <ImageZoomDialog image={zoomedImg} onClose={() => setZoomedImg(null)} />}
    </>
  );
}
