import React, {
  createContext,
  memo,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { createPortal } from 'react-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Maximize2, X } from 'lucide-react';
import { resolveReportAssetUrl, slugifyHeading } from '../data/reportsLoader';
import { anchorHref, jumpToAnchor } from '../hashLink';
import { useModalDialog } from './useModalDialog';

export type EditorialSourcesMode = 'full' | 'excerpt';

interface MarkdownViewProps {
  markdown: string;
  compact?: boolean;
  className?: string;
  /**
   * Active la mise en page éditoriale et le traitement des appels `[N](#source-N)` :
   * - `'full'` : rapport complet (ancres `source-N`, retours vers le texte, notes en marge ≥ 1280 px).
   * - `'excerpt'` : extraits filtrés de recherche (exposants cliquables renvoyant vers le rapport complet).
   * Non défini par défaut : aucun traitement des sources (indispensable pour les guides `#config=` non fiables).
   */
  editorialSources?: EditorialSourcesMode;
  /** Appelé au clic sur un appel de note en mode `'excerpt'` pour revenir au rapport complet à `#source-N`. */
  onSourceJump?: (sourceNumber: number) => void;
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
// Identifiants de titres (ancres du sommaire) & traitement éditorial des sources
//
// Calculés une seule fois par document, dans le pipeline remark (fonction pure de l'arbre),
// et non par un compteur modifié pendant le rendu : stable sous StrictMode (double rendu),
// lors d'un re-rendu partiel et avec des titres en double (`x`, `x-1`, `x-2`…).
// ---------------------------------------------------------------------------

interface MdNode {
  type: string;
  value?: string;
  url?: string;
  alt?: string;
  depth?: number;
  ordered?: boolean;
  start?: number | null;
  children?: MdNode[];
  data?: { hProperties?: Record<string, unknown> } & Record<string, unknown>;
}

interface MarginSourceEntry {
  num: number;
  title: string;
  url: string | null;
  host: string | null;
}

function mdastText(node: MdNode): string {
  if (typeof node.value === 'string') return node.value;
  return (node.children ?? []).map(mdastText).join('');
}

/** Reconnaît un appel de note `[N](#source-N)` généré à l'ingestion des rapports. */
function parseCitationLink(node: MdNode): number | null {
  if (node.type !== 'link' || typeof node.url !== 'string') return null;
  const match = /^#source-([1-9]\d*)$/.exec(node.url);
  if (!match) return null;
  if (mdastText(node).trim() !== match[1]) return null;
  return Number(match[1]);
}

function mdastHeadingTextWithoutCitations(node: MdNode): string {
  if (parseCitationLink(node) !== null) return '';
  if (typeof node.value === 'string') return node.value;
  return (node.children ?? []).map(mdastHeadingTextWithoutCitations).join('');
}

function walkHeadings(node: MdNode, visit: (heading: MdNode) => void): void {
  if (node.type === 'heading') visit(node);
  for (const child of node.children ?? []) walkHeadings(child, visit);
}

function setNodeProp(node: MdNode, props: Record<string, unknown>): void {
  const data = node.data ?? (node.data = {});
  data.hProperties = { ...data.hProperties, ...props };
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
      setNodeProp(heading, { id: seen === 0 ? base : `${base}-${seen}` });
    });
  };
}

/** Variante pour les rapports : ignore les appels `[N](#source-N)` dans le calcul des ancres h2/h3. */
function remarkEditorialHeadingIds() {
  return (tree: MdNode) => {
    const counts = new Map<string, number>();
    walkHeadings(tree, (heading) => {
      if (heading.depth !== 2 && heading.depth !== 3) return;
      const base = slugifyHeading(mdastHeadingTextWithoutCitations(heading).trim()) || 'section';
      const seen = counts.get(base) ?? 0;
      counts.set(base, seen + 1);
      setNodeProp(heading, { id: seen === 0 ? base : `${base}-${seen}`, tabIndex: -1 });
    });
  };
}

function isStandaloneFigureParagraph(paragraph: MdNode): boolean {
  const children = paragraph.children ?? [];
  let hasBlockImage = false;
  for (const child of children) {
    if (child.type === 'image') {
      const alt = typeof child.alt === 'string' ? child.alt : '';
      if (alt.startsWith('symbole-inline-')) return false;
      hasBlockImage = true;
    } else if (child.type === 'text') {
      if ((child.value ?? '').trim() !== '') return false;
    } else {
      return false;
    }
  }
  return hasBlockImage;
}

function findFirstLinkUrl(node: MdNode): string | null {
  if (node.type === 'link' && typeof node.url === 'string') return node.url;
  for (const child of node.children ?? []) {
    const found = findFirstLinkUrl(child);
    if (found !== null) return found;
  }
  return null;
}

function extractCleanSourceTitle(node: MdNode): string {
  if (node.type === 'image') {
    const alt = typeof node.alt === 'string' ? node.alt : '';
    return alt.startsWith('symbole-inline-') ? '' : alt;
  }
  if (node.type === 'link') {
    const label = mdastText(node).trim();
    if (/^https?:\/\//i.test(label)) return '';
    return label;
  }
  if (typeof node.value === 'string') return node.value;
  return (node.children ?? []).map(extractCleanSourceTitle).join('');
}

function extractHost(url: string | null): string | null {
  if (!url || !isSafeLinkHref(url) || !/^https?:/i.test(url)) return null;
  try {
    return new URL(url).hostname.replace(/^www\./i, '');
  } catch {
    return null;
  }
}

function extractSourceEntry(listItem: MdNode, num: number): MarginSourceEntry {
  const rawUrl = findFirstLinkUrl(listItem);
  const safeUrl = rawUrl !== null && isSafeLinkHref(rawUrl) ? rawUrl : null;
  const host = extractHost(safeUrl);
  const rawTitle = extractCleanSourceTitle(listItem)
    .replace(/\s+/g, ' ')
    .replace(/[,\s;]+$/g, '')
    .trim();
  const title = rawTitle || host || rawUrl || `Source ${num}`;
  return { num, title, url: safeUrl, host };
}

function dedupeMarginEntries(
  nums: number[],
  sourcesByNum: Map<number, MarginSourceEntry>,
): MarginSourceEntry[] {
  const seen = new Set<number>();
  const entries: MarginSourceEntry[] = [];
  for (const num of nums) {
    if (seen.has(num)) continue;
    const entry = sourcesByNum.get(num);
    if (!entry) continue;
    seen.add(num);
    entries.push(entry);
  }
  return entries;
}

/**
 * Plugin remark pour les rapports complets :
 * - pose `id="source-N"` sur chaque entrée de la liste « #### Sources des citations » ;
 * - marque chaque appel `[N](#source-N)` avec son identifiant unique `source-N-ref-K` ;
 * - attache aux paragraphes et éléments de liste de premier niveau leurs sources dédupliquées
 *   pour l'affichage en marge à partir de 1280 px (tableaux et titres renvoient directement à la liste).
 */
function remarkEditorialSourcesFull() {
  return (tree: MdNode) => {
    const topChildren = tree.children ?? [];

    // 1. Repérer la section finale « #### Sources des citations » suivie de sa liste numérotée.
    let sourcesHeadingIdx = -1;
    let sourcesListIdx = -1;
    for (let i = topChildren.length - 2; i >= 0; i -= 1) {
      const heading = topChildren[i];
      const next = topChildren[i + 1];
      if (
        heading?.type === 'heading' &&
        heading.depth === 4 &&
        mdastText(heading).trim().toLowerCase() === 'sources des citations' &&
        next?.type === 'list' &&
        next.ordered === true
      ) {
        sourcesHeadingIdx = i;
        sourcesListIdx = i + 1;
        break;
      }
    }

    const sourcesByNum = new Map<number, MarginSourceEntry>();
    const sourceItems: { num: number; node: MdNode }[] = [];

    if (sourcesHeadingIdx >= 0 && sourcesListIdx >= 0) {
      const headingNode = topChildren[sourcesHeadingIdx]!;
      const listNode = topChildren[sourcesListIdx]!;
      setNodeProp(headingNode, { 'data-sources-heading': '' });
      setNodeProp(listNode, { 'data-sources-list': '' });

      const start = typeof listNode.start === 'number' && listNode.start >= 1 ? listNode.start : 1;
      for (const [idx, item] of (listNode.children ?? []).entries()) {
        if (item.type !== 'listItem') continue;
        const num = start + idx;
        sourcesByNum.set(num, extractSourceEntry(item, num));
        setNodeProp(item, { id: `source-${num}`, 'data-source-num': String(num) });
        sourceItems.push({ num, node: item });
      }
    }

    // 2. Annoter tous les appels de note dans le corps (hors liste finale des sources).
    const refCounts = new Map<number, number>();
    const firstRefBySource = new Map<number, string>();

    const annotateCitations = (node: MdNode): number[] => {
      const citeNum = parseCitationLink(node);
      if (citeNum !== null) {
        const occ = (refCounts.get(citeNum) ?? 0) + 1;
        refCounts.set(citeNum, occ);
        const refId = `source-${citeNum}-ref-${occ}`;
        if (!firstRefBySource.has(citeNum)) {
          firstRefBySource.set(citeNum, refId);
        }
        setNodeProp(node, { 'data-cite-num': String(citeNum), 'data-cite-ref': refId });
        return [citeNum];
      }
      const collected: number[] = [];
      for (const child of node.children ?? []) {
        for (const num of annotateCitations(child)) collected.push(num);
      }
      return collected;
    };

    for (let i = 0; i < topChildren.length; i += 1) {
      if (i === sourcesHeadingIdx || i === sourcesListIdx) continue;
      const child = topChildren[i]!;

      if (child.type === 'paragraph') {
        if (isStandaloneFigureParagraph(child)) {
          setNodeProp(child, { 'data-wide-figure': '' });
        }
        const cites = annotateCitations(child);
        const marginEntries = dedupeMarginEntries(cites, sourcesByNum);
        if (marginEntries.length > 0) {
          setNodeProp(child, { 'data-margin-sources': JSON.stringify(marginEntries) });
        }
      } else if (child.type === 'list') {
        setNodeProp(child, { 'data-body-list': '' });
        for (const item of child.children ?? []) {
          if (item.type !== 'listItem') continue;
          const cites = annotateCitations(item);
          const marginEntries = dedupeMarginEntries(cites, sourcesByNum);
          setNodeProp(item, {
            'data-body-li': '',
            ...(marginEntries.length > 0
              ? { 'data-margin-sources': JSON.stringify(marginEntries) }
              : {}),
          });
        }
      } else {
        // Tableaux, titres, citations, blocs de code : appels en exposant renvoyant vers la liste finale.
        annotateCitations(child);
      }
    }

    // 3. Relier chaque source citée à son premier appel (retour statique + surchargé au clic).
    for (const { num, node } of sourceItems) {
      const firstRef = firstRefBySource.get(num);
      if (firstRef) {
        setNodeProp(node, { 'data-first-ref': firstRef });
      }
    }
  };
}

/** Plugin remark pour les extraits de recherche : exposants cliquables et graphiques pleine largeur. */
function remarkEditorialSourcesExcerpt() {
  return (tree: MdNode) => {
    const walk = (node: MdNode) => {
      if (node.type === 'paragraph' && isStandaloneFigureParagraph(node)) {
        setNodeProp(node, { 'data-wide-figure': '' });
      }
      const citeNum = parseCitationLink(node);
      if (citeNum !== null) {
        setNodeProp(node, { 'data-cite-num': String(citeNum) });
        return;
      }
      for (const child of node.children ?? []) walk(child);
    };
    walk(tree);
  };
}

const DEFAULT_REMARK_PLUGINS = [remarkGfm, remarkHeadingIds];
const EDITORIAL_FULL_REMARK_PLUGINS = [
  remarkGfm,
  remarkEditorialHeadingIds,
  remarkEditorialSourcesFull,
];
const EDITORIAL_EXCERPT_REMARK_PLUGINS = [
  remarkGfm,
  remarkEditorialHeadingIds,
  remarkEditorialSourcesExcerpt,
];

// ---------------------------------------------------------------------------
// Store léger de retour source -> dernier appel suivi (évite de re-rendre le rapport)
// ---------------------------------------------------------------------------

class CitationReturnStore {
  private map = new Map<number, string>();
  private listeners = new Map<number, Set<() => void>>();

  get(sourceNum: number, fallback: string): string {
    return this.map.get(sourceNum) ?? fallback;
  }

  set(sourceNum: number, refId: string): void {
    if (this.map.get(sourceNum) === refId) return;
    this.map.set(sourceNum, refId);
    const subs = this.listeners.get(sourceNum);
    if (subs) {
      for (const fn of subs) fn();
    }
  }

  subscribe(sourceNum: number, listener: () => void): () => void {
    let set = this.listeners.get(sourceNum);
    if (!set) {
      set = new Set();
      this.listeners.set(sourceNum, set);
    }
    set.add(listener);
    return () => {
      set?.delete(listener);
      if (set && set.size === 0) this.listeners.delete(sourceNum);
    };
  }
}

const CitationReturnContext = createContext<CitationReturnStore | null>(null);

function SourceBackLink({
  sourceNum,
  defaultRefId,
}: {
  sourceNum: number;
  defaultRefId: string;
}) {
  const store = useContext(CitationReturnContext);
  const subscribe = useCallback(
    (cb: () => void) => (store ? store.subscribe(sourceNum, cb) : () => undefined),
    [store, sourceNum],
  );
  const refId = useSyncExternalStore(
    subscribe,
    () => (store ? store.get(sourceNum, defaultRefId) : defaultRefId),
    () => defaultRefId,
  );

  return (
    <>
      {' '}
      <a
        href={anchorHref(refId)}
        className="takt-source-back"
        aria-label={`Retour au texte (source ${sourceNum})`}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          jumpToAnchor(refId);
        }}
      >
        <span aria-hidden="true">↩</span> Retour
      </a>
    </>
  );
}

/**
 * Notes de marge affichées uniquement à partir de 1280 px.
 * `aria-hidden="true"` + `tabIndex={-1}` sur les liens évitent la double lecture par les lecteurs
 * d'écran, les doublons d'identifiants et la violation WCAG `aria-hidden-focus`.
 * Les liens externes passent par le même contrôle `isSafeLinkHref` que le corps du texte.
 */
function MarginNotesAside({ notes }: { notes: MarginSourceEntry[] }) {
  return (
    <aside className="takt-margin-notes" aria-hidden="true">
      <ol className="takt-margin-list">
        {notes.map((note) => {
          const safeExternal =
            note.url !== null && isSafeLinkHref(note.url) && /^https?:/i.test(note.url);
          return (
            <li key={note.num} className="takt-margin-note">
              <span className="takt-margin-num">{note.num}</span>
              <span className="takt-margin-body">
                {safeExternal && note.url ? (
                  <a
                    href={note.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    tabIndex={-1}
                    className="takt-margin-link"
                  >
                    {note.title}
                  </a>
                ) : (
                  <span className="takt-margin-text">{note.title}</span>
                )}
                {safeExternal && note.host && (
                  <span className="takt-margin-host">{note.host}</span>
                )}
              </span>
            </li>
          );
        })}
      </ol>
    </aside>
  );
}

function parseMarginSourcesProp(raw: unknown): MarginSourceEntry[] {
  if (typeof raw !== 'string' || raw === '') return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MarginSourceEntry[]) : [];
  } catch {
    return [];
  }
}

const INTERNAL_DOM_PROPS = new Set([
  'node',
  'children',
  'data-cite-num',
  'data-cite-ref',
  'data-margin-sources',
  'data-wide-figure',
  'data-body-li',
  'data-source-num',
  'data-first-ref',
]);

function stripInternalDomProps(props: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(props)) {
    if (!INTERNAL_DOM_PROPS.has(key)) out[key] = value;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Rendu
// ---------------------------------------------------------------------------

/** Tolérance d’un demi-pixel pour les positions fractionnaires au zoom. */
export function tableEdges({ scrollLeft, scrollWidth, clientWidth }: Pick<HTMLElement, 'scrollLeft' | 'scrollWidth' | 'clientWidth'>) {
  const remaining = scrollWidth - clientWidth;
  return {
    left: remaining > 0 && scrollLeft > 0.5,
    right: remaining > 0 && scrollLeft < remaining - 0.5,
  };
}

/** Les indicateurs suivent le conteneur et le tableau sans rendu React au défilement. */
function ScrollableTable({ children }: { children?: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const area = ref.current!;
    const table = area.querySelector('table')!;
    const frame = area.parentElement!;
    const update = () => {
      const remaining = area.scrollWidth - area.clientWidth;
      if (frame.hasAttribute('data-overlay') && remaining > 0) {
        frame.style.setProperty('--table-position', `${100 * area.scrollLeft / remaining}%`);
      }
      const edges = tableEdges(area);
      frame.toggleAttribute('data-left', edges.left);
      frame.toggleAttribute('data-right', edges.right);
    };
    const measure = () => {
      const overflow = area.scrollWidth > area.clientWidth;
      const overlay = overflow && area.offsetHeight === area.clientHeight;
      frame.toggleAttribute('data-overlay', overlay);
      if (overlay) frame.style.setProperty('--table-thumb', `${100 * area.clientWidth / area.scrollWidth}%`);
      if (overflow) {
        area.tabIndex = 0;
        area.setAttribute('role', 'region');
        area.setAttribute('aria-label', 'Tableau à défilement horizontal');
      } else {
        area.removeAttribute('tabindex');
        area.removeAttribute('role');
        area.removeAttribute('aria-label');
      }
      update();
    };
    const observer = new ResizeObserver(measure);
    observer.observe(area);
    observer.observe(table);
    area.addEventListener('scroll', update, { passive: true });
    return () => {
      observer.disconnect();
      area.removeEventListener('scroll', update);
    };
  }, []);

  return (
    <div className="table-wrap">
      <div ref={ref} className="table-scroll">
        <table>{children}</table>
      </div>
    </div>
  );
}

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
        <img
          src={image.src}
          alt={image.alt}
          className="max-h-[82vh] w-auto rounded-lg bg-white object-contain"
        />
      </div>
    </div>,
    document.body,
  );
}

type ExtraDataProps = {
  'data-cite-num'?: string;
  'data-cite-ref'?: string;
  'data-margin-sources'?: string;
  'data-wide-figure'?: string;
  'data-body-li'?: string;
  'data-source-num'?: string;
  'data-first-ref'?: string;
};

const MemoizedReactMarkdown = memo(function MemoizedReactMarkdown({
  markdown,
  remarkPlugins,
  components,
}: {
  markdown: string;
  remarkPlugins: React.ComponentProps<typeof ReactMarkdown>['remarkPlugins'];
  components: React.ComponentProps<typeof ReactMarkdown>['components'];
}) {
  return (
    <ReactMarkdown remarkPlugins={remarkPlugins} components={components}>
      {markdown}
    </ReactMarkdown>
  );
});

export const MarkdownView = memo(function MarkdownView({
  markdown,
  compact = false,
  className = '',
  editorialSources,
  onSourceJump,
}: MarkdownViewProps) {
  const [zoomedImg, setZoomedImg] = useState<ZoomedImage | null>(null);
  const [returnStore] = useState(() => new CitationReturnStore());
  const onSourceJumpRef = useRef(onSourceJump);

  useEffect(() => {
    onSourceJumpRef.current = onSourceJump;
  }, [onSourceJump]);

  const remarkPlugins = useMemo(() => {
    if (editorialSources === 'full') return EDITORIAL_FULL_REMARK_PLUGINS;
    if (editorialSources === 'excerpt') return EDITORIAL_EXCERPT_REMARK_PLUGINS;
    return DEFAULT_REMARK_PLUGINS;
  }, [editorialSources]);

  // Identité stable : React ne remonte pas les <img>, boutons d'agrandissement ni liens lors
  // des interactions (retour de note, défilement du sommaire, etc.).
  const components = useMemo<React.ComponentProps<typeof ReactMarkdown>['components']>(() => {
    const base: React.ComponentProps<typeof ReactMarkdown>['components'] = {
      table({ children }) {
        return <ScrollableTable>{children}</ScrollableTable>;
      },
      a(props) {
        const {
          href,
          children,
          'data-cite-num': citeNumRaw,
          'data-cite-ref': citeRef,
        } = props as React.ComponentProps<'a'> & ExtraDataProps;

        if (!isSafeLinkHref(href)) {
          // Schéma dangereux ou lien vide : le texte reste lisible, sans destination.
          return <span>{children}</span>;
        }

        if (editorialSources && citeNumRaw) {
          const sourceNum = Number(citeNumRaw);
          const isExcerpt = editorialSources === 'excerpt';
          return (
            <sup className="takt-cite">
              <a
                id={citeRef}
                href={anchorHref(`source-${sourceNum}`)}
                className="takt-cite-link"
                aria-label={`Source ${sourceNum}`}
                title={
                  isExcerpt
                    ? `Voir la source ${sourceNum} dans le rapport complet`
                    : `Aller à la source ${sourceNum}`
                }
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                  if (isExcerpt && !onSourceJumpRef.current) return;
                  e.preventDefault();
                  if (isExcerpt) {
                    onSourceJumpRef.current?.(sourceNum);
                    return;
                  }
                  if (citeRef) returnStore.set(sourceNum, citeRef);
                  jumpToAnchor(`source-${sourceNum}`);
                }}
              >
                {children}
              </a>
            </sup>
          );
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
          <span className="takt-prose-figure my-5 block">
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
                loading={editorialSources ? 'eager' : 'lazy'}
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
    };

    if (!editorialSources) return base;

    return {
      ...base,
      p(props) {
        const typed = props as React.ComponentProps<'p'> & ExtraDataProps;
        const {
          children,
          'data-margin-sources': rawMarginSources,
          'data-wide-figure': wideFigure,
        } = typed;
        const domProps = stripInternalDomProps(typed as Record<string, unknown>);

        if (wideFigure !== undefined) {
          return <div className="takt-prose-wide">{children}</div>;
        }

        const marginNotes =
          editorialSources === 'full' ? parseMarginSourcesProp(rawMarginSources) : [];

        if (marginNotes.length > 0) {
          return (
            <div className="takt-prose-row">
              <p {...domProps}>{children}</p>
              <MarginNotesAside notes={marginNotes} />
            </div>
          );
        }

        return <p {...domProps}>{children}</p>;
      },
      li(props) {
        const typed = props as React.ComponentProps<'li'> & ExtraDataProps;
        const {
          children,
          id,
          'data-source-num': sourceNumRaw,
          'data-first-ref': firstRef,
          'data-body-li': bodyLi,
          'data-margin-sources': rawMarginSources,
        } = typed;
        const domProps = stripInternalDomProps(typed as Record<string, unknown>);

        if (editorialSources === 'full' && sourceNumRaw) {
          const sourceNum = Number(sourceNumRaw);
          return (
            <li {...domProps} id={id} tabIndex={-1} className="takt-source-item">
              {children}
              {firstRef ? <SourceBackLink sourceNum={sourceNum} defaultRefId={firstRef} /> : null}
            </li>
          );
        }

        if (editorialSources === 'full' && bodyLi !== undefined) {
          const marginNotes = parseMarginSourcesProp(rawMarginSources);
          if (marginNotes.length > 0) {
            return (
              <li {...domProps} className="takt-body-li">
                <div className="takt-prose-li-row">
                  <div className="takt-prose-li-main">{children}</div>
                  <MarginNotesAside notes={marginNotes} />
                </div>
              </li>
            );
          }
          return (
            <li {...domProps} className="takt-body-li takt-body-li-plain">
              {children}
            </li>
          );
        }

        return (
          <li {...domProps} id={id}>
            {children}
          </li>
        );
      },
    };
  }, [editorialSources, returnStore]);

  const proseClasses = [
    'takt-prose',
    compact ? 'takt-prose-compact' : '',
    editorialSources === 'full' ? 'takt-prose-editorial' : '',
    editorialSources === 'excerpt' ? 'takt-prose-editorial takt-prose-excerpt' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <CitationReturnContext.Provider value={returnStore}>
      <div className={proseClasses}>
        <MemoizedReactMarkdown
          markdown={markdown}
          remarkPlugins={remarkPlugins}
          components={components}
        />
      </div>

      {zoomedImg && <ImageZoomDialog image={zoomedImg} onClose={() => setZoomedImg(null)} />}
    </CitationReturnContext.Provider>
  );
});
