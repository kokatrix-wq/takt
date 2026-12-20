import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import AdmZip from 'adm-zip';
import * as cheerio from 'cheerio';
import TurndownService from 'turndown';
import { gfm } from 'turndown-plugin-gfm';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const RAW_DIR = path.join(ROOT_DIR, 'sources', 'raw');
const CLEAN_DIR = path.join(ROOT_DIR, 'sources', 'clean');
const DATA_REPORTS_DIR = path.join(ROOT_DIR, 'src', 'data', 'reports');
const PUBLIC_REPORTS_DIR = path.join(ROOT_DIR, 'public', 'reports');

const SUPERSCRIPT_MAP = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  ',': '˒',
  '-': '⁻',
};

function toUnicodeSuperscript(text) {
  return text
    .trim()
    .split('')
    .map((ch) => SUPERSCRIPT_MAP[ch] ?? ch)
    .join('');
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function cleanDir(dir) {
  if (fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  fs.mkdirSync(dir, { recursive: true });
}

function decodeGoogleRedirectUrl(rawHref) {
  if (!rawHref) return '';
  const trimmed = rawHref.trim();
  try {
    const parsed = new URL(trimmed);
    if (
      (parsed.hostname === 'www.google.com' || parsed.hostname === 'google.com') &&
      parsed.pathname === '/url'
    ) {
      const target = parsed.searchParams.get('q') || parsed.searchParams.get('url');
      if (target) {
        return target.trim();
      }
    }
  } catch {
    // Relative or fragment URL
  }
  return trimmed;
}

/**
 * Parse Google Docs <style> rules to detect semantic formatting classes
 * (bold, italic, monospace, strikethrough) before stripping styles.
 */
function extractStyleSemantics($) {
  const boldClasses = new Set();
  const italicClasses = new Set();
  const codeClasses = new Set();
  const strikeClasses = new Set();

  $('style').each((_, el) => {
    const css = $(el).html() || '';
    const ruleRegex = /\.([a-zA-Z0-9_-]+)\s*\{([^}]*)\}/g;
    let match;
    while ((match = ruleRegex.exec(css)) !== null) {
      const className = match[1];
      const declarations = match[2].toLowerCase();
      if (/font-weight\s*:\s*(700|800|900|bold)/.test(declarations)) {
        boldClasses.add(className);
      }
      if (/font-style\s*:\s*italic/.test(declarations)) {
        italicClasses.add(className);
      }
      if (
        /font-family\s*:[^;]*(courier|consolas|monospace|roboto mono|jetbrains|fira code|source code)/.test(
          declarations,
        )
      ) {
        codeClasses.add(className);
      }
      if (/text-decoration\s*:[^;]*line-through/.test(declarations)) {
        strikeClasses.add(className);
      }
    }
  });

  return { boldClasses, italicClasses, codeClasses, strikeClasses };
}

function hasAnyClass(classAttr, set) {
  if (!classAttr) return false;
  return classAttr.split(/\s+/).some((c) => set.has(c));
}

function cleanGoogleDocsHtml(html, reportId, extractedImageMeta) {
  const $ = cheerio.load(html, { decodeEntities: true });
  const { boldClasses, italicClasses, codeClasses, strikeClasses } = extractStyleSemantics($);

  $('head, style, script, meta, link, noscript').remove();

  // Convert footnote superscripts into clean Unicode superscripts
  $('sup').each((_, el) => {
    const $sup = $(el);
    const txt = $sup.text().trim();
    if (/^[\d,\s-]+$/.test(txt) && txt.length > 0) {
      $sup.replaceWith(toUnicodeSuperscript(txt));
    }
  });

  // Replace Google Docs title/subtitle paragraphs with H1/blockquote
  $('p.title').each((_, el) => {
    const text = $(el).text().trim();
    if (text) {
      $(el).replaceWith(`<h1>${$(el).html()}</h1>`);
    } else {
      $(el).remove();
    }
  });
  $('p.subtitle').each((_, el) => {
    const text = $(el).text().trim();
    if (text) {
      $(el).replaceWith(`<blockquote><p>${$(el).html()}</p></blockquote>`);
    } else {
      $(el).remove();
    }
  });

  // Clean links: unwrap empty anchor targets, decode Google redirect URLs
  $('a').each((_, el) => {
    const $a = $(el);
    const href = $a.attr('href');
    const text = $a.text().trim();
    if (!href) {
      if (!text && $a.find('img').length === 0) {
        $a.remove();
      } else {
        $a.replaceWith($a.contents());
      }
      return;
    }
    if (href.startsWith('#')) {
      if (!text) {
        $a.remove();
      } else {
        $a.replaceWith($a.contents());
      }
      return;
    }
    const cleanHref = decodeGoogleRedirectUrl(href);
    $a.attr('href', cleanHref);
  });

  // Rewrite images to /reports/<id>/<filename>
  let chartIndex = 0;
  $('img').each((_, el) => {
    const $img = $(el);
    const rawSrc = ($img.attr('src') || '').trim();
    if (!rawSrc) {
      $img.remove();
      return;
    }
    const baseName = path.basename(rawSrc.split('?')[0]);
    const meta = extractedImageMeta.get(baseName);
    if (meta) {
      const isInlineGlyph = meta.bytes < 5000;
      if (!isInlineGlyph) {
        chartIndex += 1;
      }
      const fallbackAlt = isInlineGlyph
        ? `symbole-inline-${baseName}`
        : `Graphique ${chartIndex} — ${reportId}`;
      const alt = ($img.attr('alt') || $img.attr('title') || '').trim() || fallbackAlt;
      $img.attr('src', `/reports/${reportId}/${baseName}`);
      $img.attr('alt', alt);
      $img.attr('data-inline', isInlineGlyph ? 'true' : 'false');
      $img.removeAttr('style');
      $img.removeAttr('title');
      $img.removeAttr('width');
      $img.removeAttr('height');
    } else if (rawSrc.startsWith('data:')) {
      $img.remove();
    }
  });

  // Apply semantic tags from Google Docs span classes (outside headings)
  $('span').each((_, el) => {
    const $span = $(el);
    const text = $span.text();
    if (!text || !text.trim()) {
      if ($span.find('img').length === 0) {
        $span.replaceWith(text);
        return;
      }
    }

    const inHeading = $span.parents('h1, h2, h3, h4, h5, h6').length > 0;
    const classAttr = $span.attr('class') || '';
    const styleAttr = ($span.attr('style') || '').toLowerCase();

    const isCode =
      hasAnyClass(classAttr, codeClasses) ||
      /font-family\s*:[^;]*(courier|consolas|monospace|roboto mono)/.test(styleAttr);
    const isBold =
      !inHeading &&
      (hasAnyClass(classAttr, boldClasses) || /font-weight\s*:\s*(700|800|900|bold)/.test(styleAttr));
    const isItalic =
      !inHeading &&
      (hasAnyClass(classAttr, italicClasses) || /font-style\s*:\s*italic/.test(styleAttr));
    const isStrike =
      hasAnyClass(classAttr, strikeClasses) || /text-decoration\s*:[^;]*line-through/.test(styleAttr);

    if ($span.find('img').length > 0) {
      $span.replaceWith($span.contents());
      return;
    }

    let inner = $span.html() || '';
    if (isCode && !inner.includes('<code') && !inner.includes('\n')) {
      inner = `<code>${inner}</code>`;
    } else {
      if (isStrike) inner = `<del>${inner}</del>`;
      if (isItalic) inner = `<em>${inner}</em>`;
      if (isBold) inner = `<strong>${inner}</strong>`;
    }
    $span.replaceWith(inner);
  });

  // Normalize tables for clean GFM output
  $('table').each((_, tableEl) => {
    const $table = $(tableEl);
    const $rows = $table.find('tr');
    if ($rows.length === 0) {
      $table.remove();
      return;
    }

    $table.find('td, th').each((__, cellEl) => {
      const $cell = $(cellEl);
      const parts = [];
      const $blocks = $cell.children('p, div, ul, ol');
      if ($blocks.length > 0) {
        $blocks.each((___, blk) => {
          const $blk = $(blk);
          if ($blk.is('ul, ol')) {
            const items = [];
            $blk.find('li').each((____, li) => {
              const t = ($(li).html() || '').trim();
              if (t) items.push(`• ${t}`);
            });
            if (items.length > 0) parts.push(items.join(' ; '));
          } else {
            const h = ($blk.html() || '').trim();
            if (h && $(blk).text().trim()) {
              parts.push(h);
            }
          }
        });
        $cell.html(parts.join(' · '));
      }
      $cell.find('br').replaceWith(' ');
    });

    if ($table.find('thead').length === 0) {
      const $firstRow = $rows.first();
      const $newHeaderRow = $('<tr></tr>');
      $firstRow.children('td, th').each((__, cellEl) => {
        const $cell = $(cellEl);
        $cell.find('strong').each((___, st) => {
          $(st).replaceWith($(st).contents());
        });
        $newHeaderRow.append(`<th>${$cell.html() || ''}</th>`);
      });
      $firstRow.remove();
      const $thead = $('<thead></thead>').append($newHeaderRow);
      if ($table.find('tbody').length > 0) {
        $table.prepend($thead);
      } else {
        const $remainingRows = $table.find('tr');
        const $tbody = $('<tbody></tbody>').append($remainingRows);
        $table.empty().append($thead).append($tbody);
      }
    }
  });

  // Remove empty headings or empty paragraphs (unless containing images)
  $('h1, h2, h3, h4, h5, h6, p').each((_, el) => {
    const $el = $(el);
    if ($el.find('img').length === 0 && !$el.text().replace(/\u00a0/g, '').trim()) {
      $el.remove();
    }
  });

  $('[style]').removeAttr('style');
  $('[class]').removeAttr('class');
  $('[id]').removeAttr('id');

  const bodyHtml = $('body').length > 0 ? $('body').html() || '' : $.html();
  return bodyHtml;
}

function createTurndown() {
  const td = new TurndownService({
    headingStyle: 'atx',
    hr: '---',
    bulletListMarker: '-',
    codeBlockStyle: 'fenced',
    emDelimiter: '*',
    strongDelimiter: '**',
  });

  td.use(gfm);

  td.addRule('cleanImage', {
    filter: 'img',
    replacement(_content, node) {
      const alt = (node.getAttribute('alt') || '').replace(/[\r\n]+/g, ' ').trim();
      const src = (node.getAttribute('src') || '').trim();
      const isInline = node.getAttribute('data-inline') === 'true';
      if (!src) return '';
      if (isInline) {
        return ` ![${alt}](${src}) `;
      }
      return `\n\n![${alt}](${src})\n\n`;
    },
  });

  return td;
}

function postProcessMarkdown(md) {
  let out = md
    .replace(/\r\n/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/\*\*\s*\*\*/g, ' ')
    .replace(/\*\*\*\*/g, '')
    // Unescape numbered headings and bold numbers (e.g. "## 1\. Title" -> "## 1. Title")
    .replace(/^(#{1,6}\s+\d+)\\\./gm, '$1.')
    .replace(/\*\*(\d+)\\\./g, '**$1.')
    // Remove stray escaped periods after superscripts or punctuation
    .replace(/([⁰¹²³⁴⁵⁶⁷⁸⁹])\\\./g, '$1.')
    .replace(/[ \t]+$/gm, '')
    .replace(/([^\n])\n(#{1,6} )/g, '$1\n\n$2')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  out += '\n';
  return out;
}

function extractTitle(markdown, fallbackId) {
  const match = markdown.match(/^#\s+(.+)$/m);
  if (match && match[1]) {
    return match[1].replace(/\*\*/g, '').trim();
  }
  const h2Match = markdown.match(/^##\s+(.+)$/m);
  if (h2Match && h2Match[1]) {
    return h2Match[1].replace(/\*\*/g, '').trim();
  }
  return fallbackId;
}

function discoverSources() {
  if (!fs.existsSync(RAW_DIR)) {
    throw new Error(`Missing sources directory: ${RAW_DIR}`);
  }
  const files = fs.readdirSync(RAW_DIR).sort();
  const entries = new Map();

  for (const file of files) {
    const ext = path.extname(file).toLowerCase();
    const id = path.basename(file, ext);
    const fullPath = path.join(RAW_DIR, file);
    if (ext === '.zip') {
      entries.set(id, { id, type: 'zip', filePath: fullPath, fileName: file });
    } else if ((ext === '.html' || ext === '.htm') && !entries.has(id)) {
      entries.set(id, { id, type: 'html', filePath: fullPath, fileName: file });
    }
  }

  return Array.from(entries.values()).sort((a, b) => a.id.localeCompare(b.id));
}

function ingestSource(source, turndown) {
  const { id, type, filePath, fileName } = source;
  const imgOutDir = path.join(PUBLIC_REPORTS_DIR, id);
  cleanDir(imgOutDir);

  let htmlContent = '';
  const extractedImages = [];
  const extractedImageMeta = new Map();

  if (type === 'zip') {
    const zip = new AdmZip(filePath);
    const zipEntries = zip.getEntries();

    const htmlEntry = zipEntries.find(
      (entry) => !entry.isDirectory && /\.html?$/i.test(entry.entryName),
    );
    if (!htmlEntry) {
      throw new Error(`No .html file found inside archive: ${fileName}`);
    }
    htmlContent = htmlEntry.getData().toString('utf8');

    for (const entry of zipEntries) {
      if (entry.isDirectory) continue;
      const normalized = entry.entryName.replace(/\\/g, '/');
      if (/^images\/.+/i.test(normalized)) {
        const baseName = path.basename(normalized);
        const destPath = path.join(imgOutDir, baseName);
        const buf = entry.getData();
        fs.writeFileSync(destPath, buf);
        const meta = {
          fileName: baseName,
          publicPath: `/reports/${id}/${baseName}`,
          bytes: buf.length,
        };
        extractedImages.push(meta);
        extractedImageMeta.set(baseName, meta);
      }
    }
  } else {
    htmlContent = fs.readFileSync(filePath, 'utf8');
    const siblingImages = path.join(path.dirname(filePath), 'images');
    if (fs.existsSync(siblingImages)) {
      for (const imgFile of fs.readdirSync(siblingImages)) {
        const srcImg = path.join(siblingImages, imgFile);
        if (fs.statSync(srcImg).isFile()) {
          fs.copyFileSync(srcImg, path.join(imgOutDir, imgFile));
          const meta = {
            fileName: imgFile,
            publicPath: `/reports/${id}/${imgFile}`,
            bytes: fs.statSync(srcImg).size,
          };
          extractedImages.push(meta);
          extractedImageMeta.set(imgFile, meta);
        }
      }
    }
  }

  const cleanedHtml = cleanGoogleDocsHtml(htmlContent, id, extractedImageMeta);
  const rawMarkdown = turndown.turndown(cleanedHtml);
  const markdown = postProcessMarkdown(rawMarkdown);

  const cleanMdPath = path.join(CLEAN_DIR, `${id}.md`);
  const dataMdPath = path.join(DATA_REPORTS_DIR, `${id}.md`);
  fs.writeFileSync(cleanMdPath, markdown, 'utf8');
  fs.writeFileSync(dataMdPath, markdown, 'utf8');

  const stats = fs.statSync(filePath);
  const title = extractTitle(markdown, id);
  const lineCount = markdown.split('\n').length;
  const wordCount = markdown.split(/\s+/).filter(Boolean).length;
  const tableCount = (markdown.match(/^\|(?:\s*:?-+:?\s*\|)+$/gm) || []).length;

  return {
    id,
    title,
    sourceFile: fileName,
    updatedAt: stats.mtime.toISOString().slice(0, 10),
    lineCount,
    wordCount,
    tableCount,
    imageCount: extractedImages.length,
    images: extractedImages,
  };
}

function main() {
  ensureDir(CLEAN_DIR);
  ensureDir(DATA_REPORTS_DIR);
  ensureDir(PUBLIC_REPORTS_DIR);

  const sources = discoverSources();
  if (sources.length === 0) {
    console.error(`No .zip or .html files found in ${RAW_DIR}`);
    process.exit(1);
  }

  const turndown = createTurndown();
  const manifest = {
    generatedAt: new Date().toISOString().slice(0, 10),
    reports: [],
  };

  console.log(`Ingesting ${sources.length} source archive(s) from sources/raw/...`);
  for (const source of sources) {
    const info = ingestSource(source, turndown);
    manifest.reports.push(info);
    console.log(
      `  [OK] ${info.id} -> ${info.lineCount} lines, ${info.wordCount} words, ${info.tableCount} GFM tables, ${info.imageCount} images`,
    );
  }

  const manifestPath = path.join(DATA_REPORTS_DIR, 'manifest.json');
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(`Manifest written to ${path.relative(ROOT_DIR, manifestPath)}`);
}

main();
