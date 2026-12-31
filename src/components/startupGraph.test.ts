import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Graphe de démarrage : `ModelsCatalogTab` est chargé statiquement par App. Il ne doit atteindre ni
 * `reportsLoader` (≈ 384 Ko de rapports), ni `modelReportsLoader`, ni `MarkdownView`, ni react-markdown
 * par une chaîne d'imports STATIQUES (les `import()` dynamiques / React.lazy sont volontairement ignorés).
 */
const SRC = resolve(process.cwd(), 'src');
const EXTENSIONS = ['', '.ts', '.tsx', '.json', '/index.ts', '/index.tsx'];

/** `import … from 'x'`, `export … from 'x'` et `import 'x'` ; pas `import('x')`. */
function staticSpecifiers(source: string): string[] {
  const noComments = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  const found: string[] = [];
  for (const m of noComments.matchAll(/(?:^|[\s;])(?:import|export)\s+(?:type\s+)?(?:[^'";]*?\s+from\s+)?['"]([^'"]+)['"]/g)) {
    found.push(m[1]!);
  }
  return found;
}

function resolveLocal(from: string, specifier: string): string | null {
  if (!specifier.startsWith('.')) return null;
  const base = resolve(dirname(from), specifier.replace(/\?.*$/, ''));
  for (const ext of EXTENSIONS) {
    const candidate = base + ext;
    if (existsSync(candidate) && !candidate.endsWith('/') && /\.(tsx?|json)$/.test(candidate)) {
      return candidate;
    }
  }
  return null;
}

/** Chemins d'imports statiques depuis `entry` jusqu'à chaque module atteint (clé = fichier ou paquet). */
function reachableFrom(entry: string): Map<string, string[]> {
  const paths = new Map<string, string[]>([[entry, [entry]]]);
  const queue = [entry];
  while (queue.length > 0) {
    const file = queue.shift()!;
    if (!/\.tsx?$/.test(file)) continue;
    for (const spec of staticSpecifiers(readFileSync(file, 'utf8'))) {
      const local = resolveLocal(file, spec);
      const key = local ?? spec;
      if (paths.has(key)) continue;
      paths.set(key, [...paths.get(file)!, key]);
      if (local) queue.push(local);
    }
  }
  return paths;
}

const rel = (p: string) => p.replace(SRC, 'src').replace(/\\/g, '/');
const show = (chain: string[] | undefined) => (chain ?? []).map(rel).join(' -> ');

describe('graphe de démarrage (imports statiques)', () => {
  const entry = resolve(SRC, 'components/ModelsCatalogTab.tsx');
  const reached = reachableFrom(entry);

  it('charge « Donner à mon IA », sa méthode et le comparateur uniquement à l’ouverture', () => {
    const app = reachableFrom(resolve(SRC, 'App.tsx'));
    for (const file of ['components/GiveToAiDialog.tsx', 'agent/agentMd.ts', 'components/catalog/ModelCompareModal.tsx']) {
      expect(show(app.get(resolve(SRC, file)))).toBe('');
    }
  });

  it('ModelsCatalogTab n’atteint ni reportsLoader ni modelReportsLoader', () => {
    const hit = [...reached.keys()].find((k) => /data[\\/](reportsLoader|modelReportsLoader)\.ts$/.test(k));
    expect(hit && show(reached.get(hit)), 'chaîne d’imports vers un chargeur de dossiers').toBeUndefined();
  });

  it('ModelsCatalogTab n’atteint ni MarkdownView, ni ReportReader, ni les rapports Markdown, ni react-markdown', () => {
    const hits = [...reached.keys()].filter(
      (k) =>
        /(MarkdownView|ReportReader|ModelDossiersSection)\.tsx$/.test(k) ||
        /(reports|model-reports)[\\/].+\.md$/.test(k) ||
        /^(react-markdown|remark-gfm)$/.test(k),
    );
    expect(hits.map((h) => show(reached.get(h)))).toEqual([]);
  });

  it('le parcours est bien exécuté (garde-fou contre un test vide)', () => {
    expect(reached.size).toBeGreaterThan(5);
    expect([...reached.keys()].some((k) => /catalog[\\/]CompareDock\.tsx$/.test(k))).toBe(true);
    expect([...reached.keys()].some((k) => /data[\\/]ssot\.ts$/.test(k))).toBe(true);
  });

  it('App n’atteint ni les fiches complètes, ni les dossiers (rapports ou modèles), ni le journal complet ni le contenu de la fiche', () => {
    const app = reachableFrom(resolve(SRC, 'App.tsx'));
    const hits = [...app.keys()].filter((k) =>
      /data[\\/](models|backlog|model-reports)[\\/]|data[\\/]changelog\.json$|(reportsLoader|modelReportsLoader)\.ts$|(KnowledgeBaseTab|OrchestratorsTab|ChangelogTab|ModelCardBody|ReportReader|ModelDossiersSection)\.tsx$/.test(k),
    );
    expect(hits.map((h) => show(app.get(h)))).toEqual([]);
    expect([...app.keys()].some((k) => /data[\\/]cards\.ts$/.test(k))).toBe(true);
  });

  it('le schéma Zod des fiches n’est importé que pour ses types', () => {
    const app = reachableFrom(resolve(SRC, 'App.tsx'));
    const files = [...app.keys(), resolve(SRC, 'components/card/ModelCardBody.tsx')].filter((k) => /\.tsx?$/.test(k));
    const imports = files
      .filter((f) => !/model-card\.schema\.ts$/.test(f))
      .flatMap((f) => readFileSync(f, 'utf8').match(/^import .*model-card\.schema.*$/gm) ?? []);
    expect(imports.length).toBeGreaterThan(0);
    expect(imports.filter((line) => !line.startsWith('import type '))).toEqual([]);
  });

  it('modelReportsLoader charge les Markdown à la demande (import.meta.glob non eager) et n’importe pas reportsLoader', () => {
    const loaderPath = resolve(SRC, 'data/modelReportsLoader.ts');
    const source = readFileSync(loaderPath, 'utf8');
    expect(source).toContain("import.meta.glob<string>('./model-reports/*.md'");
    expect(source).not.toMatch(/\beager\s*:\s*true\b/);

    const loaderReached = reachableFrom(loaderPath);
    const bad = [...loaderReached.keys()].filter(
      (k) => /data[\\/]reportsLoader\.ts$/.test(k) || /\.md$/.test(k),
    );
    expect(bad).toEqual([]);
  });

  it('détecte bien les chaînes vers reportsLoader, modelReportsLoader et ReportReader dans KnowledgeBaseTab (lazy)', () => {
    const kb = reachableFrom(resolve(SRC, 'components/KnowledgeBaseTab.tsx'));
    expect([...kb.keys()].some((k) => /data[\\/]reportsLoader\.ts$/.test(k))).toBe(true);
    expect([...kb.keys()].some((k) => /data[\\/]modelReportsLoader\.ts$/.test(k))).toBe(true);
    expect([...kb.keys()].some((k) => /components[\\/]ReportReader\.tsx$/.test(k))).toBe(true);
  });
});
