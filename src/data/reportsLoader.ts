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

const RAW_BY_ID: Record<string, string> = {
  '01-orchestrateurs-a2a': report01Raw,
  '02-modeles-capacites': report02Raw,
  '03-pieges-bugs-terrain': report03Raw,
  '04-standards-agents-md': report04Raw,
};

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

  for (const line of markdown.split('\n')) {
    const match = line.match(/^(#{2,3})\s+(.+)$/);
    if (!match) continue;
    const level = match[1]!.length as 2 | 3;
    const cleanText = match[2]!
      .replace(/\*\*/g, '')
      .replace(/\*/g, '')
      .replace(/`/g, '')
      .replace(/\\/g, '')
      .trim();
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
