import React, { useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Maximize2, X } from 'lucide-react';
import { resolveReportAssetUrl, slugifyHeading } from '../data/reportsLoader';

interface MarkdownViewProps {
  markdown: string;
  compact?: boolean;
  className?: string;
}

function flattenChildrenText(children: React.ReactNode): string {
  if (typeof children === 'string' || typeof children === 'number') {
    return String(children);
  }
  if (Array.isArray(children)) {
    return children.map(flattenChildrenText).join('');
  }
  if (React.isValidElement<{ children?: React.ReactNode }>(children)) {
    return flattenChildrenText(children.props.children);
  }
  return '';
}

export function MarkdownView({ markdown, compact = false, className = '' }: MarkdownViewProps) {
  const [zoomedImg, setZoomedImg] = useState<{ src: string; alt: string } | null>(null);

  // Track duplicate slugs deterministically per render pass
  const headingTracker = useMemo(() => {
    return { counts: new Map<string, number>() };
  }, [markdown]);

  headingTracker.counts.clear();

  const nextHeadingId = (children: React.ReactNode): string => {
    const rawText = flattenChildrenText(children);
    const base = slugifyHeading(rawText) || 'section';
    const seen = headingTracker.counts.get(base) ?? 0;
    headingTracker.counts.set(base, seen + 1);
    return seen === 0 ? base : `${base}-${seen}`;
  };

  return (
    <>
      <div className={`takt-prose ${compact ? 'takt-prose-compact' : ''} ${className}`}>
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          components={{
            h2({ children }) {
              const id = nextHeadingId(children);
              return <h2 id={id}>{children}</h2>;
            },
            h3({ children }) {
              const id = nextHeadingId(children);
              return <h3 id={id}>{children}</h3>;
            },
            table({ children }) {
              return (
                <div className="table-wrap">
                  <table>{children}</table>
                </div>
              );
            },
            a({ href, children }) {
              const isExternal = href && /^https?:\/\//i.test(href);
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
              const resolved = resolveReportAssetUrl(src);
              const altText = alt || 'Illustration';
              const isInlineGlyph = altText.startsWith('symbole-inline-');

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
                    className="group relative block w-full cursor-zoom-in overflow-hidden rounded-xl border border-white/[0.1] bg-[#0b0e0c] p-2 text-left transition hover:border-[#00c37b]/45"
                    title="Cliquer pour agrandir"
                  >
                    <img
                      src={resolved}
                      alt={altText}
                      className="mx-auto max-h-[560px] w-auto rounded-lg bg-white object-contain"
                      loading="lazy"
                    />
                    <span className="mt-2 flex items-center justify-between px-1 text-xs text-[#a0a7a2]">
                      <span className="truncate font-mono">{altText}</span>
                      <span className="inline-flex items-center gap-1 text-[#5ee9b5] opacity-80 group-hover:opacity-100">
                        <Maximize2 className="h-3.5 w-3.5" />
                        Agrandir
                      </span>
                    </span>
                  </button>
                </span>
              );
            },
          }}
        >
          {markdown}
        </ReactMarkdown>
      </div>

      {zoomedImg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-xs"
          onClick={() => setZoomedImg(null)}
          role="dialog"
          aria-modal="true"
          aria-label={zoomedImg.alt}
        >
          <div
            className="relative max-h-[92vh] max-w-[94vw] overflow-auto rounded-xl border border-white/15 bg-[#121513] p-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between gap-4 px-1">
              <span className="font-mono text-xs text-[#d6dbd7]">{zoomedImg.alt}</span>
              <button
                type="button"
                onClick={() => setZoomedImg(null)}
                className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-[#a0a7a2] hover:bg-white/10 hover:text-[#f5f5f5]"
                aria-label="Fermer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={zoomedImg.src}
              alt={zoomedImg.alt}
              className="max-h-[82vh] w-auto rounded-lg bg-white object-contain"
            />
          </div>
        </div>
      )}
    </>
  );
}
