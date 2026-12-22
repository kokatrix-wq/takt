import report01Raw from './reports/01-orchestrateurs-a2a.md?raw';
import report02Raw from './reports/02-modeles-capacites.md?raw';
import report03Raw from './reports/03-pieges-bugs-terrain.md?raw';
import report04Raw from './reports/04-standards-agents-md.md?raw';
import manifestRaw from './reports/manifest.json';
import { governanceData } from './ssot';

export interface TocHeading {
  id: string;
  level: 2 | 3;
  text: string;
}

export interface ReportImageMeta {
  fileName: string;
  publicPath: string;
  bytes: number;
}

export interface LoadedReport {
  id: string;
  code: string;
  shortTitle: string;
  title: string;
  summary: string;
  sourceFile: string;
  updatedAt: string;
  lineCount: number;
  wordCount: number;
  tableCount: number;
  imageCount: number;
  images: ReportImageMeta[];
  markdown: string;
  toc: TocHeading[];
}

export interface ReportSearchMatch {
  index: number;
  preview: string;
  heading: string;
}

export interface ReportSearchResult {
  query: string;
  count: number;
  matches: ReportSearchMatch[];
  filteredMarkdown: string;
}

const RAW_BY_ID: Record<string, string> = {
  '01-orchestrateurs-a2a': report01Raw,
  '02-modeles-capacites': report02Raw,
  '03-pieges-bugs-terrain': report03Raw,
  '04-standards-agents-md': report04Raw,
};

/** Appels de note générés à l'ingestion (`[5](#source-5)`). */
const CITATION_CALL_RE = /\[\d+\]\(#source-\d+\)/g;

/** Retire les appels de note `[N](#source-N)` sans coller deux mots séparés par des espaces. */
export function stripCitationCalls(text: string): string {
  return text.replace(CITATION_CALL_RE, '').replace(/[ \t]{2,}/g, ' ').trim();
}

/** Nettoie un titre Markdown pour le sommaire, les ancres et les titres d'extraits de recherche. */
export function cleanHeadingText(rawHeading: string): string {
  return stripCitationCalls(rawHeading)
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\*/g, '')
    .replace(/\*/g, '')
    .replace(/`/g, '')
    .replace(/\\/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/**
 * Ramène un bloc Markdown au texte effectivement lu par l'utilisateur : sans appels `(#source-N)`,
 * sans chemins d'images ni syntaxe de lien caché, afin que la recherche ne porte que sur le contenu.
 */
export function toSearchableReportText(block: string): string {
  return block
    .replace(CITATION_CALL_RE, '')
    .replace(/!\[symbole-inline-[^\]]*\]\([^)]+\)/g, '')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*|__/g, '')
    .replace(/[*`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Recherche plein texte sur le texte lu d'un rapport (ignore la syntaxe `(#source-N)`). */
export function searchReportBlocks(
  markdown: string,
  fallbackTitle: string,
  rawQuery: string,
): ReportSearchResult | null {
  const query = rawQuery.trim();
  const q = query.toLowerCase();
  if (!q || q.length < 2) return null;

  const normalized = markdown.replace(/\r\n?/g, '\n');
  const blocks = normalized.split(/\n\n+/);
  const matchingBlocks: ReportSearchMatch[] = [];
  let currentHeading = cleanHeadingText(fallbackTitle);

  blocks.forEach((block, idx) => {
    const headingMatch = block.match(/^#{1,3}\s+(.+)$/m);
    if (headingMatch?.[1]) {
      const cleaned = cleanHeadingText(headingMatch[1]);
      if (cleaned) currentHeading = cleaned;
    }
    const readable = toSearchableReportText(block);
    if (readable.toLowerCase().includes(q)) {
      matchingBlocks.push({
        index: idx,
        heading: currentHeading,
        preview: readable.length > 260 ? `${readable.slice(0, 260)}…` : readable,
      });
    }
  });

  return {
    query,
    count: matchingBlocks.length,
    matches: matchingBlocks,
    filteredMarkdown:
      matchingBlocks.length > 0
        ? matchingBlocks
            .map((m) => `> **Extrait — ${m.heading}**\n\n${blocks[m.index]}`)
            .join('\n\n---\n\n')
        : '',
  };
}

export function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

export function extractTocHeadings(markdown: string): TocHeading[] {
  const headings: TocHeading[] = [];
  const counts = new Map<string, number>();
  const normalized = markdown.replace(/\r\n?/g, '\n');

  for (const line of normalized.split('\n')) {
    const match = line.match(/^(#{2,3})\s+(.+)$/);
    if (!match) continue;
    const level = match[1]!.length as 2 | 3;
    const cleanText = cleanHeadingText(match[2]!);
    const baseSlug = slugifyHeading(cleanText) || 'section';
    const seen = counts.get(baseSlug) ?? 0;
    counts.set(baseSlug, seen + 1);
    const id = seen === 0 ? baseSlug : `${baseSlug}-${seen}`;
    headings.push({ id, level, text: cleanText });
  }

  return headings;
}

export function resolveReportAssetUrl(src: string | undefined): string {
  if (!src) return '';
  if (/^https?:\/\//i.test(src) || src.startsWith('data:')) {
    return src;
  }
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const normalizedSrc = src.replace(/^\/+/, '');
  return `${normalizedBase}${normalizedSrc}`;
}

export const LOADED_REPORTS: readonly LoadedReport[] = manifestRaw.reports.map((entry) => {
  const meta = governanceData.reportMeta.find((m) => m.id === entry.id);
  const markdown = RAW_BY_ID[entry.id] ?? '';
  return {
    id: entry.id,
    code: meta?.code ?? entry.id,
    shortTitle: meta?.shortTitle ?? entry.title,
    title: entry.title,
    summary: meta?.summary ?? '',
    sourceFile: entry.sourceFile,
    updatedAt: entry.updatedAt,
    lineCount: entry.lineCount,
    wordCount: entry.wordCount,
    tableCount: entry.tableCount,
    imageCount: entry.imageCount,
    images: entry.images,
    markdown,
    toc: extractTocHeadings(markdown),
  };
});

export const REPORTS_GENERATED_AT: string = manifestRaw.generatedAt;
