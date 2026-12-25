import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import AdmZip from 'adm-zip';
import * as cheerio from 'cheerio';
import TurndownService from 'turndown';
import { gfm } from 'turndown-plugin-gfm';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_ROOT_DIR = path.resolve(__dirname, '..');

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function isValidIsoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function isSafeImageName(fileName) {
  if (!fileName || fileName === '.' || fileName === '..' || fileName.startsWith('.')) {
    return false;
  }
  // Reject path separators, control chars, whitespace, and Windows-forbidden filename chars
  // eslint-disable-next-line no-control-regex
  if (/[<>:"/\\|?*\x00-\x1f\s]/.test(fileName)) {
    return false;
  }
  return /\.(png|jpe?g|gif|webp|svg)$/i.test(fileName);
}

function isSafeSourceId(id) {
  return Boolean(id && id !== '.' && id !== '..' && /^[a-zA-Z0-9._-]+$/.test(id));
}

function parseCliArgs(argv) {
  let date = null;
  let root = DEFAULT_ROOT_DIR;

  for (const arg of argv) {
    if (arg.startsWith('--date=')) {
      const value = arg.slice('--date='.length);
      if (!isValidIsoDate(value)) {
        throw new Error(`Invalid --date value "${value}". Expected valid YYYY-MM-DD.`);
      }
      date = value;
    } else if (arg.startsWith('--root=')) {
      const rawRoot = arg.slice('--root='.length);
      if (!rawRoot) {
        throw new Error('Invalid --root value: path must be non-empty.');
      }
      root = path.resolve(process.cwd(), rawRoot);
    } else {
      throw new Error(
        `Unknown argument "${arg}". Usage: node scripts/ingest-gdocs-zip.mjs [--date=YYYY-MM-DD] [--root=<dir>]`,
      );
    }
  }

  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
    throw new Error(`Root directory does not exist or is not a directory: ${root}`);
  }

  return { date, root };
}

function loadExistingManifestDates(manifestPath) {
  if (!fs.existsSync(manifestPath)) {
    return { exists: false, generatedAt: null, reportDates: new Map(), error: 'manifest.json does not exist' };
  }
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch (err) {
    return {
      exists: true,
      generatedAt: null,
      reportDates: new Map(),
      error: `manifest.json is invalid JSON (${err.message})`,
    };
  }
  if (!parsed || typeof parsed !== 'object') {
    return { exists: true, generatedAt: null, reportDates: new Map(), error: 'manifest.json is not an object' };
  }
  const reportDates = new Map();
  if (Array.isArray(parsed.reports)) {
    for (const report of parsed.reports) {
      if (report && typeof report.id === 'string' && isValidIsoDate(report.updatedAt)) {
        reportDates.set(report.id, report.updatedAt);
      }
    }
  }
  const generatedAt = isValidIsoDate(parsed.generatedAt) ? parsed.generatedAt : null;
  return { exists: true, generatedAt, reportDates, error: null };
}

function resolveDates(sources, cliDate, manifestPath) {
  if (cliDate) {
    const reportDates = new Map();
    for (const source of sources) {
      reportDates.set(source.id, cliDate);
    }
    return { generatedAt: cliDate, reportDates };
  }

  const existing = loadExistingManifestDates(manifestPath);
  if (!existing.exists || existing.error) {
    throw new Error(
      `Cannot determine deterministic dates (${existing.error}). Please pass --date=YYYY-MM-DD.`,
    );
  }
  if (!existing.generatedAt) {
    throw new Error(
      `Missing or invalid generatedAt in ${manifestPath}. Please pass --date=YYYY-MM-DD.`,
    );
  }

  const reportDates = new Map();
  for (const source of sources) {
    const existingDate = existing.reportDates.get(source.id);
    if (!existingDate) {
      throw new Error(
        `Missing or invalid updatedAt for report "${source.id}" in ${manifestPath}. Please pass --date=YYYY-MM-DD.`,
      );
    }
    reportDates.set(source.id, existingDate);
  }

  return { generatedAt: existing.generatedAt, reportDates };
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
  const superClasses = new Set();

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
      // Google Docs exports superscripts as span classes (names change per archive)
      if (/vertical-align\s*:\s*super\b/.test(declarations)) {
        superClasses.add(className);
      }
    }
  });

  return { boldClasses, italicClasses, codeClasses, strikeClasses, superClasses };
}

const SUPERSCRIPT_STYLE_RE = /vertical-align\s*:\s*super\b/;
// Numeric note calls only: "5" or a list such as "5, 12" / "5;12" (no ranges, no text).
const NOTE_CALL_RE = /^[1-9]\d*(?:\s*[,;]\s*[1-9]\d*)*$/;

function noteLinkHtml(number) {
  return `<a href="#source-${number}" data-note-call="true">${number}</a>`;
}

// A bare URL (autolink literal) runs until the next whitespace in GFM, so a note
// call written right after it would be swallowed into the URL.
const BARE_URL_TAIL_RE = /(?<![A-Za-z0-9])(?:https?:\/\/|www\.)[^\s<]*$/i;
const NON_AUTOLINK_ELEMENTS = new Set(['a', 'code', 'pre', 'img', 'br']);

function escapeHtml(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Apply the GFM autolink rules that exclude trailing punctuation and unbalanced ")". */
function trimBareUrl(candidate) {
  let url = candidate;
  for (;;) {
    const previous = url;
    url = url.replace(/[?!.,:*_~'"]+$/, '');
    if (url.endsWith(')')) {
      const open = (url.match(/\(/g) || []).length;
      const close = (url.match(/\)/g) || []).length;
      if (close > open) url = url.slice(0, -1);
    }
    if (url === previous) return url;
  }
}

/**
 * Turn a bare URL that is immediately followed by a note call into an explicit
 * link, so the Markdown renderer cannot extend the URL over the note call.
 * Text and destination of the URL are unchanged.
 */
function terminateBareUrlsBeforeNoteCalls($) {
  let terminated = 0;
  $('a[data-note-call]').each((_, el) => {
    let node = el.prev;
    while (
      node &&
      node.type === 'tag' &&
      !NON_AUTOLINK_ELEMENTS.has(node.name) &&
      node.children.length > 0
    ) {
      node = node.children[node.children.length - 1];
    }
    if (!node || node.type !== 'text') return;

    // Adjacent text nodes (left by span flattening) form one text run.
    while (node.prev && node.prev.type === 'text') {
      node.data = node.prev.data + node.data;
      $(node.prev).remove();
    }

    const match = BARE_URL_TAIL_RE.exec(node.data);
    if (!match) return;
    const url = trimBareUrl(match[0]);
    if (!url) return;

    const before = node.data.slice(0, match.index);
    const after = node.data.slice(match.index + url.length);
    const href = /^www\./i.test(url) ? `http://${url}` : url;
    $(node).replaceWith(
      `${escapeHtml(before)}<a href="${escapeHtml(href)}">${escapeHtml(url)}</a>${escapeHtml(after)}`,
    );
    terminated += 1;
  });
  return terminated;
}

/**
 * Convert numeric superscripts (Google Docs span classes detected from the
 * stylesheet, inline styles, or real <sup> tags) into links to the report's
 * source list. One link per number; separators are kept as-is.
 * Non-numeric superscripts keep their text untouched.
 * Returns the number of converted note calls.
 */
function convertNoteCalls($, superClasses) {
  let converted = 0;
  const candidates = $('sup, span').filter((_, el) => {
    if (el.tagName === 'sup') return true;
    const $el = $(el);
    return (
      hasAnyClass($el.attr('class'), superClasses) ||
      SUPERSCRIPT_STYLE_RE.test(($el.attr('style') || '').toLowerCase())
    );
  });

  candidates.each((_, el) => {
    const $el = $(el);
    if ($el.children().length > 0) return;
    const text = $el.text().replace(/\u00a0/g, ' ').trim();
    if (!NOTE_CALL_RE.test(text)) return;
    // A link cannot nest inside another link in Markdown: leave the text as-is.
    if ($el.closest('a').length > 0) {
      console.warn(`  [WARN] note call "${text}" is inside a link and was not converted`);
      return;
    }
    const html = text.replace(/[1-9]\d*/g, (n) => {
      converted += 1;
      return noteLinkHtml(n);
    });
    $el.replaceWith(html);
  });

  return converted;
}

function hasAnyClass(classAttr, set) {
  if (!classAttr) return false;
  return classAttr.split(/\s+/).some((c) => set.has(c));
}

function extractHtmlTitle(html) {
  const $ = cheerio.load(html, { decodeEntities: true });
  const raw = $('head > title').first().text() || $('title').first().text() || '';
  const cleaned = raw.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned || null;
}

function cleanGoogleDocsHtml(html, reportId, extractedImageMeta, options = {}) {
  const imageUrlPrefix = (options.imageUrlPrefix ?? '/reports').replace(/\/+$/, '');
  const $ = cheerio.load(html, { decodeEntities: true });
  const { boldClasses, italicClasses, codeClasses, strikeClasses, superClasses } =
    extractStyleSemantics($);

  $('head, style, script, meta, link, noscript').remove();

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

  // Convert numeric note calls (superscripts) into links to the source list.
  // Must run after the anchor cleanup above, which drops "#..." links.
  const noteCalls = convertNoteCalls($, superClasses);

  // Rewrite images to <imageUrlPrefix>/<id>/<filename>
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
      $img.attr('src', `${imageUrlPrefix}/${reportId}/${baseName}`);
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

  // Spans are flattened: bare URLs followed by a note call can now be isolated.
  terminateBareUrlsBeforeNoteCalls($);
  $('[data-note-call]').removeAttr('data-note-call');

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
  return { html: bodyHtml, noteCalls };
}

function escapeTableCellPipes(content) {
  return content.replace(/(\\*)(\|)/g, (match, slashes) =>
    slashes.length % 2 === 1 ? match : `${slashes}\\|`,
  );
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

  td.addRule('tableCell', {
    filter: ['th', 'td'],
    replacement(content, node) {
      const index = Array.prototype.indexOf.call(node.parentNode.childNodes, node);
      const prefix = index === 0 ? '| ' : ' ';
      return `${prefix}${escapeTableCellPipes(content)} |`;
    },
  });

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

function stripTitleMarkup(text) {
  return text
    .replace(/\[\d+\]\(#source-\d+\)/g, '') // note calls are not part of a title
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1') // any other link keeps its label only
    .replace(/\*\*/g, '')
    .trim();
}

function extractTitle(markdown, fallbackId) {
  const match = markdown.match(/^#\s+(.+)$/m);
  if (match && match[1]) {
    return stripTitleMarkup(match[1]);
  }
  const h2Match = markdown.match(/^##\s+(.+)$/m);
  if (h2Match && h2Match[1]) {
    return stripTitleMarkup(h2Match[1]);
  }
  return fallbackId;
}

function discoverSources(rawDir) {
  if (!fs.existsSync(rawDir) || !fs.statSync(rawDir).isDirectory()) {
    throw new Error(`Missing sources directory: ${rawDir}`);
  }
  const files = fs.readdirSync(rawDir).sort();
  const entries = new Map();

  for (const file of files) {
    const fullPath = path.join(rawDir, file);
    if (!fs.statSync(fullPath).isFile()) {
      continue;
    }
    const ext = path.extname(file).toLowerCase();
    const id = path.basename(file, ext);
    if (ext === '.zip') {
      if (!isSafeSourceId(id)) {
        throw new Error(`Unsafe source identifier "${id}" from file "${file}"`);
      }
      entries.set(id, { id, type: 'zip', filePath: fullPath, fileName: file });
    } else if ((ext === '.html' || ext === '.htm') && !entries.has(id)) {
      if (!isSafeSourceId(id)) {
        throw new Error(`Unsafe source identifier "${id}" from file "${file}"`);
      }
      entries.set(id, { id, type: 'html', filePath: fullPath, fileName: file });
    }
  }

  return Array.from(entries.values()).sort((a, b) => a.id.localeCompare(b.id));
}

function validateAndReadZipSource(source) {
  const { filePath, fileName } = source;
  const zip = new AdmZip(filePath);
  const zipEntries = zip.getEntries();

  if (zipEntries.length === 0) {
    throw new Error(`Empty ZIP archive: ${fileName}`);
  }

  const htmlEntries = [];
  const imagePayloads = [];
  const seenImageKeys = new Set();

  for (const entry of zipEntries) {
    const rawName = entry.entryName;
    // eslint-disable-next-line no-control-regex
    if (!rawName || /[\x00-\x1f]/.test(rawName)) {
      throw new Error(`Invalid ZIP entry name "${rawName}" in ${fileName}`);
    }
    const normalized = rawName.replace(/\\/g, '/');
    if (normalized.startsWith('/')) {
      throw new Error(`Absolute path entry "${rawName}" is not allowed in ${fileName}`);
    }

    const segments = normalized.split('/');
    // Directory entries may end with a single trailing '/'
    const trimmedSegments = entry.isDirectory && normalized.endsWith('/') ? segments.slice(0, -1) : segments;
    if (trimmedSegments.some((seg) => seg === '' || seg === '.' || seg === '..')) {
      throw new Error(`Unsafe path segment in ZIP entry "${rawName}" (${fileName})`);
    }

    if (entry.isDirectory) {
      if (trimmedSegments.length !== 1 || trimmedSegments[0].toLowerCase() !== 'images') {
        throw new Error(`Unexpected directory entry "${rawName}" in ${fileName}`);
      }
      continue;
    }

    if (trimmedSegments.length === 1 && /\.html?$/i.test(trimmedSegments[0])) {
      const htmlName = trimmedSegments[0];
      if (htmlName.startsWith('.')) {
        throw new Error(`Hidden HTML entry "${rawName}" is not allowed in ${fileName}`);
      }
      htmlEntries.push(entry);
      continue;
    }

    if (trimmedSegments.length === 2 && trimmedSegments[0].toLowerCase() === 'images') {
      const baseName = trimmedSegments[1];
      if (!isSafeImageName(baseName)) {
        throw new Error(`Unsafe or unsupported image filename "${rawName}" in ${fileName}`);
      }
      const key = baseName.toLowerCase();
      if (seenImageKeys.has(key)) {
        throw new Error(`Duplicate image filename "${baseName}" in ${fileName}`);
      }
      seenImageKeys.add(key);
      const buf = entry.getData();
      imagePayloads.push({ baseName, buf });
      continue;
    }

    throw new Error(`Unexpected ZIP entry "${rawName}" in ${fileName}`);
  }

  if (htmlEntries.length === 0) {
    throw new Error(`No .html file found inside archive: ${fileName}`);
  }
  if (htmlEntries.length > 1) {
    throw new Error(
      `Expected exactly 1 .html file inside archive ${fileName}, found ${htmlEntries.length}`,
    );
  }

  const htmlContent = htmlEntries[0].getData().toString('utf8');
  if (!htmlContent.trim()) {
    throw new Error(`Empty HTML content inside archive: ${fileName}`);
  }

  return { htmlContent, imagePayloads };
}

function validateAndReadHtmlSource(source) {
  const { filePath, fileName } = source;
  const htmlContent = fs.readFileSync(filePath, 'utf8');
  if (!htmlContent.trim()) {
    throw new Error(`Empty HTML file: ${fileName}`);
  }

  const imagePayloads = [];
  const seenImageKeys = new Set();
  const siblingImages = path.join(path.dirname(filePath), 'images');

  if (fs.existsSync(siblingImages)) {
    if (!fs.statSync(siblingImages).isDirectory()) {
      throw new Error(`Expected images directory at ${siblingImages}`);
    }
    for (const imgFile of fs.readdirSync(siblingImages).sort()) {
      const srcImg = path.join(siblingImages, imgFile);
      if (!fs.statSync(srcImg).isFile()) {
        throw new Error(`Unexpected non-file entry in images directory: ${imgFile}`);
      }
      if (!isSafeImageName(imgFile)) {
        throw new Error(`Unsafe or unsupported image filename "${imgFile}" in ${siblingImages}`);
      }
      const key = imgFile.toLowerCase();
      if (seenImageKeys.has(key)) {
        throw new Error(`Duplicate image filename "${imgFile}" in ${siblingImages}`);
      }
      seenImageKeys.add(key);
      imagePayloads.push({ baseName: imgFile, buf: fs.readFileSync(srcImg) });
    }
  }

  return { htmlContent, imagePayloads };
}

function computeMarkdownStats(markdown) {
  const lineCount = markdown.split('\n').length;
  const wordCount = markdown.split(/\s+/).filter(Boolean).length;
  const tableCount = (markdown.match(/^\|(?:\s*:?-+:?\s*\|)+$/gm) || []).length;
  return { lineCount, wordCount, tableCount };
}

function stageSource(source, turndown, stageDirs, updatedAt) {
  const { id, type, fileName } = source;
  const { htmlContent, imagePayloads } =
    type === 'zip' ? validateAndReadZipSource(source) : validateAndReadHtmlSource(source);

  const imgOutDir = path.join(stageDirs.publicReportsDir, id);
  ensureDir(imgOutDir);

  const extractedImages = [];
  const extractedImageMeta = new Map();

  for (const { baseName, buf } of imagePayloads) {
    const destPath = path.join(imgOutDir, baseName);
    fs.writeFileSync(destPath, buf);
    const meta = {
      fileName: baseName,
      publicPath: `/reports/${id}/${baseName}`,
      bytes: buf.length,
    };
    extractedImages.push(meta);
    extractedImageMeta.set(baseName, meta);
  }

  const { html: cleanedHtml, noteCalls } = cleanGoogleDocsHtml(htmlContent, id, extractedImageMeta);
  const rawMarkdown = turndown.turndown(cleanedHtml);
  const markdown = postProcessMarkdown(rawMarkdown);

  const cleanMdPath = path.join(stageDirs.cleanDir, `${id}.md`);
  const dataMdPath = path.join(stageDirs.dataReportsDir, `${id}.md`);
  fs.writeFileSync(cleanMdPath, markdown, 'utf8');
  fs.writeFileSync(dataMdPath, markdown, 'utf8');

  const title = extractTitle(markdown, id);
  console.log(`  [notes] ${id}: ${noteCalls} note call(s) converted to #source-N links`);
  const { lineCount, wordCount, tableCount } = computeMarkdownStats(markdown);

  return {
    id,
    title,
    sourceFile: fileName,
    updatedAt,
    lineCount,
    wordCount,
    tableCount,
    imageCount: extractedImages.length,
    images: extractedImages,
  };
}

function carryOverForeignEntries(existingDir, stagedDir, generatedNames) {
  if (!fs.existsSync(existingDir) || !fs.statSync(existingDir).isDirectory()) {
    return;
  }
  for (const entry of fs.readdirSync(existingDir, { withFileTypes: true })) {
    if (generatedNames.has(entry.name)) {
      continue;
    }
    const srcPath = path.join(existingDir, entry.name);
    const destPath = path.join(stagedDir, entry.name);
    if (fs.existsSync(destPath)) {
      continue;
    }
    fs.cpSync(srcPath, destPath, {
      recursive: true,
      preserveTimestamps: true,
      verbatimSymlinks: true,
    });
  }
}

function replaceDestinationsAtomically(replacements, backupDir) {
  ensureDir(backupDir);
  const completed = [];
  const rollbackErrors = [];

  try {
    for (const item of replacements) {
      ensureDir(path.dirname(item.dest));
      let hadOld = false;
      if (fs.existsSync(item.dest)) {
        ensureDir(path.dirname(item.backup));
        fs.renameSync(item.dest, item.backup);
        hadOld = true;
      }
      if (item.staged !== null) {
        try {
          fs.renameSync(item.staged, item.dest);
        } catch (err) {
          if (hadOld && fs.existsSync(item.backup) && !fs.existsSync(item.dest)) {
            try {
              fs.renameSync(item.backup, item.dest);
            } catch (restoreErr) {
              rollbackErrors.push(
                `restore ${item.dest} from ${item.backup}: ${
                  restoreErr instanceof Error ? restoreErr.message : String(restoreErr)
                }`,
              );
            }
          }
          throw err;
        }
      }
      completed.push({ ...item, hadOld });
    }
    return { allRestorationsSucceeded: true };
  } catch (err) {
    for (let i = completed.length - 1; i >= 0; i -= 1) {
      const prev = completed[i];
      try {
        if (prev.staged !== null && fs.existsSync(prev.dest)) {
          fs.renameSync(prev.dest, prev.staged);
        }
        if (prev.hadOld && fs.existsSync(prev.backup)) {
          fs.renameSync(prev.backup, prev.dest);
        }
      } catch (rollbackErr) {
        rollbackErrors.push(
          `rollback ${prev.dest} from ${prev.backup}: ${
            rollbackErr instanceof Error ? rollbackErr.message : String(rollbackErr)
          }`,
        );
      }
    }

    const origMsg = err instanceof Error ? err.message : String(err);
    if (rollbackErrors.length > 0) {
      const absBackupDir = path.resolve(backupDir);
      const failure = new Error(
        `${origMsg}; rollback also failed (${rollbackErrors.join('; ')}). Backup preserved at: ${absBackupDir}`,
      );
      failure.backupPreserved = true;
      throw failure;
    }
    throw err;
  }
}

function main(argv = process.argv.slice(2)) {
  const { date: cliDate, root: rootDir } = parseCliArgs(argv);

  const rawDir = path.join(rootDir, 'sources', 'raw');
  const cleanDirPath = path.join(rootDir, 'sources', 'clean');
  const dataReportsDir = path.join(rootDir, 'src', 'data', 'reports');
  const publicReportsDir = path.join(rootDir, 'public', 'reports');
  const existingManifestPath = path.join(dataReportsDir, 'manifest.json');

  const sources = discoverSources(rawDir);
  if (sources.length === 0) {
    throw new Error(`No .zip or .html files found in ${rawDir}`);
  }

  const { generatedAt, reportDates } = resolveDates(sources, cliDate, existingManifestPath);

  const runId = `${process.pid}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const stageDir = path.join(rootDir, `.ingest-tmp-${runId}`);
  const backupDir = path.join(rootDir, `.ingest-bak-${runId}`);
  let canDeleteBackup = true;

  const stageDirs = {
    cleanDir: path.join(stageDir, 'clean'),
    dataReportsDir: path.join(stageDir, 'data-reports'),
    publicReportsDir: path.join(stageDir, 'public-reports'),
  };

  try {
    ensureDir(stageDirs.cleanDir);
    ensureDir(stageDirs.dataReportsDir);
    ensureDir(stageDirs.publicReportsDir);

    const turndown = createTurndown();
    const manifest = {
      generatedAt,
      reports: [],
    };

    console.log(`Ingesting ${sources.length} source archive(s) from ${path.relative(rootDir, rawDir) || 'sources/raw'}...`);
    for (const source of sources) {
      const info = stageSource(source, turndown, stageDirs, reportDates.get(source.id));
      manifest.reports.push(info);
      console.log(
        `  [OK] ${info.id} -> ${info.lineCount} lines, ${info.wordCount} words, ${info.tableCount} GFM tables, ${info.imageCount} images`,
      );
    }

    const stagedManifestPath = path.join(stageDirs.dataReportsDir, 'manifest.json');
    fs.writeFileSync(stagedManifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

    const generatedCleanNames = new Set(sources.map((s) => `${s.id}.md`));
    const generatedDataNames = new Set([...sources.map((s) => `${s.id}.md`), 'manifest.json']);
    const generatedPublicNames = new Set(sources.map((s) => s.id));

    carryOverForeignEntries(cleanDirPath, stageDirs.cleanDir, generatedCleanNames);
    carryOverForeignEntries(dataReportsDir, stageDirs.dataReportsDir, generatedDataNames);
    carryOverForeignEntries(publicReportsDir, stageDirs.publicReportsDir, generatedPublicNames);

    canDeleteBackup = false;
    try {
      replaceDestinationsAtomically(
        [
          { staged: stageDirs.cleanDir, dest: cleanDirPath, backup: path.join(backupDir, 'clean') },
          {
            staged: stageDirs.dataReportsDir,
            dest: dataReportsDir,
            backup: path.join(backupDir, 'data-reports'),
          },
          {
            staged: stageDirs.publicReportsDir,
            dest: publicReportsDir,
            backup: path.join(backupDir, 'public-reports'),
          },
        ],
        backupDir,
      );
      canDeleteBackup = true;
    } catch (err) {
      canDeleteBackup = !(err && typeof err === 'object' && 'backupPreserved' in err && err.backupPreserved);
      throw err;
    }

    console.log(`Manifest written to ${path.relative(rootDir, existingManifestPath)}`);
  } finally {
    fs.rmSync(stageDir, { recursive: true, force: true });
    if (canDeleteBackup) {
      fs.rmSync(backupDir, { recursive: true, force: true });
    }
  }
}

export {
  cleanGoogleDocsHtml,
  computeMarkdownStats,
  createTurndown,
  ensureDir,
  extractHtmlTitle,
  isSafeImageName,
  isSafeSourceId,
  isValidIsoDate,
  main as runIngestReports,
  postProcessMarkdown,
  replaceDestinationsAtomically,
  stripTitleMarkup,
  validateAndReadZipSource,
};

// Run only when executed directly (not when imported by the tests).
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  try {
    main();
  } catch (err) {
    console.error(`[ERROR] ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 1;
  }
}
