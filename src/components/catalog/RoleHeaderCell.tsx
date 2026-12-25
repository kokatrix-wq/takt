import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDown, ArrowUp, ArrowUpDown, Info } from 'lucide-react';
import type { RoleId } from '../../types/schema';
import type { SortDir, SortKey } from './filters';
import type { RoleColumnMeta } from './roles';

interface RoleHeaderCellProps {
  role: RoleColumnMeta;
  sortKey: SortKey;
  sortDir: SortDir;
  onSort: (roleId: RoleId) => void;
}

export function RoleHeaderCell({ role, sortKey, sortDir, onSort }: RoleHeaderCellProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const tooltipId = useId();
  const [tooltipPos, setTooltipPos] = useState<{
    left: number;
    top: number;
    placement: 'above' | 'below';
  } | null>(null);

  const openTooltip = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const tooltipWidth = 288;
    const center = rect.left + rect.width / 2;
    const clampedLeft = Math.max(
      12 + tooltipWidth / 2,
      Math.min(window.innerWidth - 12 - tooltipWidth / 2, center),
    );
    const placeAbove = rect.top > 155;
    setTooltipPos({
      left: clampedLeft,
      top: placeAbove ? rect.top - 10 : rect.bottom + 10,
      placement: placeAbove ? 'above' : 'below',
    });
  };

  const closeTooltip = () => setTooltipPos(null);

  useEffect(() => {
    if (!tooltipPos) return;
    const handleScrollOrResize = () => setTooltipPos(null);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [tooltipPos]);

  const isSorted = sortKey === role.id;

  return (
    <th
      scope="col"
      aria-sort={isSorted ? (sortDir === 'desc' ? 'descending' : 'ascending') : undefined}
      className="border-b border-border bg-bg px-1 py-2 text-center align-bottom"
    >
      <div className="flex flex-col items-center gap-0.5">
        <button
          type="button"
          onClick={() => onSort(role.id)}
          className={`inline-flex min-h-8 items-center justify-center gap-1 rounded-md px-1.5 py-1 text-[13px] font-semibold leading-tight transition ${
            isSorted
              ? 'bg-action-surface text-action-text ring-1 ring-action/50'
              : 'text-ink-strong hover:bg-white/[0.06] hover:text-ink'
          }`}
        >
          <span>{role.shortHeader}</span>
          {isSorted ? (
            sortDir === 'desc' ? (
              <ArrowDown className="h-3 w-3 shrink-0" aria-hidden="true" />
            ) : (
              <ArrowUp className="h-3 w-3 shrink-0" aria-hidden="true" />
            )
          ) : (
            <ArrowUpDown className="h-3 w-3 shrink-0 opacity-50" aria-hidden="true" />
          )}
        </button>
        <button
          ref={triggerRef}
          type="button"
          onClick={openTooltip}
          onMouseEnter={openTooltip}
          onMouseLeave={closeTooltip}
          onFocus={openTooltip}
          onBlur={closeTooltip}
          onKeyDown={(e) => {
            if (e.key === 'Escape') closeTooltip();
          }}
          aria-label={`Définition : ${role.fullLabel}`}
          aria-describedby={tooltipPos ? tooltipId : undefined}
          className="inline-flex h-6 w-6 items-center justify-center rounded-md text-ink-muted transition hover:bg-white/[0.06] hover:text-ink"
        >
          <Info className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {tooltipPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="tooltip"
            id={tooltipId}
            style={{
              left: `${tooltipPos.left}px`,
              top: `${tooltipPos.top}px`,
              transform:
                tooltipPos.placement === 'above'
                  ? 'translate(-50%, -100%)'
                  : 'translate(-50%, 0)',
            }}
            className="pointer-events-none fixed z-[100] w-72 rounded-xl border border-border-strong bg-surface/98 p-3.5 text-left shadow-2xl shadow-black/80 backdrop-blur-md"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-ink">{role.fullLabel}</span>
              <span className="rounded bg-surface-active px-1.5 py-0.5 text-xs font-medium uppercase tracking-wider text-ink-secondary">
                {role.badge}
              </span>
            </div>
            <p className="mt-1.5 text-[13px] leading-relaxed text-ink-secondary">{role.description}</p>
            <div className="mt-2 border-t border-border-subtle pt-1.5 text-xs leading-snug text-ink-muted">
              <strong className="text-ink">Exemples : </strong>
              {role.typicalTasks}
            </div>
          </div>,
          document.body,
        )}
    </th>
  );
}
