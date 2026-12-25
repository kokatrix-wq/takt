import manifestRaw from './model-reports/manifest.json';

export interface ModelDossierImageMeta {
  fileName: string;
  publicPath: string;
  bytes: number;
}

export interface ModelDossierMeta {
  id: string;
  title: string;
  sourceFile: string;
  researchedAt: string;
  releaseDate: string | null;
  lineCount: number;
  wordCount: number;
  tableCount: number;
  imageCount: number;
  images: ModelDossierImageMeta[];
}

export interface ModelDossiersManifest {
  generatedAt: string | null;
  dossiers: ModelDossierMeta[];
}

const parsedManifest = manifestRaw as ModelDossiersManifest;

export const MODEL_DOSSIERS: readonly ModelDossierMeta[] = parsedManifest.dossiers;
export const MODEL_DOSSIERS_GENERATED_AT: string | null = parsedManifest.generatedAt;

const DOSSIER_BY_ID = new Map(MODEL_DOSSIERS.map((d) => [d.id, d]));

export function getModelDossierMeta(id: string): ModelDossierMeta | undefined {
  return DOSSIER_BY_ID.get(id);
}

export function hasModelDossier(id: string): boolean {
  return DOSSIER_BY_ID.has(id);
}

// Sans `eager` : Vite crée un chunk séparé par dossier, téléchargé uniquement à la demande.
const DOSSIER_LOADERS = new Map(
  Object.entries(
    import.meta.glob<string>('./model-reports/*.md', { query: '?raw', import: 'default' }),
  ).map(([filePath, load]) => [
    filePath.slice(filePath.lastIndexOf('/') + 1, -'.md'.length),
    load,
  ]),
);

const cache = new Map<string, Promise<string>>();

/** Charge le Markdown d'un dossier modèle à la demande. Un échec n'est pas mémorisé. */
export function loadModelDossierMarkdown(id: string): Promise<string> {
  const cached = cache.get(id);
  if (cached) return cached;
  const load = DOSSIER_LOADERS.get(id);
  if (!load) return Promise.reject(new Error(`Dossier introuvable : ${id}`));
  const pending = load().then((raw) => raw.replace(/\r\n?/g, '\n'));
  cache.set(id, pending);
  pending.catch(() => cache.delete(id));
  return pending;
}
