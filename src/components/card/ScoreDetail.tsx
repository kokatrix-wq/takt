import { ChevronRight, ExternalLink } from 'lucide-react';
import type { ReactNode } from 'react';
import type { RoleId } from '../../types/schema';
import type { AdjustmentRule, FiveRuleDetail, GridRoleDetail, MeasureDetail, RoleScoreDetail, TestMeta } from '../../types/score-detail';

const NUM = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
const fmt = (n: number) => NUM.format(Object.is(n, -0) ? 0 : n);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function fmtVal(value: number, meta?: TestMeta): string {
  const n = fmt(value);
  const u = meta?.unite ?? '';
  if (u === '%' || u.startsWith('% ')) return `${n} %`;
  if (u.startsWith('USD')) return `${n} $`;
  if (u === 'Elo') return `${n} Elo`;
  if (u === 'points') return `${n} ${Math.abs(value) < 2 ? 'pt' : 'pts'}`;
  if (u.startsWith('F2')) return `${n} F2`;
  return n;
}

/** Marge ou écart : entre deux valeurs en %, l'écart s'exprime en points. */
function fmtDelta(value: number, meta?: TestMeta): string {
  const u = meta?.unite ?? '';
  if (u === '%' || u.startsWith('% ') || u === 'points') return `${fmt(value)} ${Math.abs(value) < 2 ? 'point' : 'points'}`;
  return fmtVal(value, meta);
}

function positionLabel(value: number, [s2, s3, s4]: [number, number, number], meta?: TestMeta): string {
  if (value < s2) return `sous ${fmtVal(s2, meta)}`;
  if (value < s3) return `entre ${fmtVal(s2, meta)} et ${fmtVal(s3, meta)}`;
  if (value < s4) return `entre ${fmtVal(s3, meta)} et ${fmtVal(s4, meta)}`;
  return `${fmtVal(s4, meta)} ou plus`;
}

function readingNote(m: MeasureDetail, advised: string): { text: string; badge?: string; tone?: string } {
  if (m.lecture === 'exact') return { text: `effort ${m.effort} (conseillé)` };
  if (m.lecture === 'effort non précisé ou unique') return { text: 'effort unique ou non précisé' };
  if (m.lecture === 'interpolé') {
    const b = m.bornes;
    const text = b ? `interpolé pour ${advised} entre ${b.bas.effort} (${fmt(b.bas.valeur)}) et ${b.haut.effort} (${fmt(b.haut.valeur)})` : `interpolé (${m.effort})`;
    return { text, badge: 'Interpolé', tone: 'border-info/40 bg-info/10 text-info-text' };
  }
  return {
    text: `lu à ${m.effort} (${m.lecture} que ${advised} conseillé)`,
    badge: 'Autre effort',
    tone: 'border-warning/40 bg-warning/10 text-warning-text',
  };
}

/** Barre visuelle 1–4 alignée sur les 3 seuils (décorative : tous les chiffres figurent en texte). */
function ThresholdBar({ value, thresholds, margin }: { value: number; thresholds: [number, number, number]; margin: number | null }) {
  const [s2, s3, s4] = thresholds;
  const pos = (x: number) =>
    x <= s2 ? 25 * clamp(1 - (s2 - x) / Math.max(s3 - s2, 1e-6), 0.04, 1)
      : x <= s3 ? 25 + 25 * ((x - s2) / Math.max(s3 - s2, 1e-6))
      : x <= s4 ? 50 + 25 * ((x - s3) / Math.max(s4 - s3, 1e-6))
      : 75 + 25 * clamp((x - s4) / Math.max(s4 - s3, 1e-6), 0, 0.96);
  const lo = margin != null ? pos(value - margin) : null;
  const hi = margin != null ? pos(value + margin) : null;
  const zones = ['bg-score-low-bg text-score-low-text', 'bg-score-low-bg/60 text-score-low-text', 'bg-score-3-bg text-score-3-text', 'bg-score-4-bg text-score-4-text'];
  return (
    <div aria-hidden="true" data-gauge="" className="my-2 select-none">
      <div className="relative grid h-5 grid-cols-4 overflow-hidden rounded border border-border text-[10px] font-semibold tabular-nums">
        {zones.map((cls, i) => (
          <span key={i} className={`flex items-center justify-center ${cls} ${i > 0 ? 'border-l border-border-strong' : ''}`}>{i + 1}</span>
        ))}
        {lo != null && hi != null && (
          <span className="pointer-events-none absolute inset-y-0 border-x border-ink/45 bg-ink/20" style={{ left: `${lo}%`, width: `${Math.max(hi - lo, 0.8)}%` }} />
        )}
        <span className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-ink" style={{ left: `${pos(value)}%` }} />
      </div>
      <div className="relative mt-0.5 h-4 text-[11px] tabular-nums text-ink-muted">
        {thresholds.map((t, i) => (
          <span key={i} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${(i + 1) * 25}%` }}>{fmt(t)}</span>
        ))}
      </div>
    </div>
  );
}

function TestName({ id, tests }: { id: string; tests: Record<string, TestMeta> }) {
  const meta = tests[id];
  if (!meta) return <span>{id}</span>;
  return (
    <a href={meta.source} target="_blank" rel="noopener noreferrer" className="font-medium text-action-text underline decoration-action/40 underline-offset-2 [overflow-wrap:anywhere] hover:text-action-text-strong">
      {meta.nom}
      <ExternalLink className="ml-0.5 inline size-3 align-[-1px]" aria-hidden="true" />
      <span className="sr-only"> (nouvel onglet)</span>
    </a>
  );
}

function MeasureLine({ measure, advised, tests, extra }: { measure: MeasureDetail; advised: string; tests: Record<string, TestMeta>; extra?: string }) {
  const meta = tests[measure.test];
  const reading = readingNote(measure, advised);
  const scaleHint = measure.seuilsNiveau
    ? `2 dès ${fmtVal(measure.seuilsNiveau[0], meta)} · 3 dès ${fmtVal(measure.seuilsNiveau[1], meta)} · 4 dès ${fmtVal(measure.seuilsNiveau[2], meta)}`
    : measure.paliersPrix
      ? [...measure.paliersPrix].reverse().map(([prix, niv]) => `${fmt(niv)} à ${fmtVal(prix, meta)}`).join(' · ')
      : null;
  return (
    <div className="space-y-0.5">
      <p className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-ink-secondary">
        <TestName id={measure.test} tests={tests} />
        <span className="font-semibold tabular-nums text-ink">{fmtVal(measure.valeur, meta)}</span>
        {measure.marge != null && <span className="text-xs tabular-nums text-ink-muted">(± {fmtDelta(measure.marge, meta)})</span>}
        {reading.badge && <span className={`rounded border px-1.5 text-[11px] font-medium ${reading.tone}`}>{reading.badge}</span>}
      </p>
      <p className="text-xs text-ink-muted">{reading.text}{extra ? ` · ${extra}` : ''}</p>
      {scaleHint && (
        <p className="text-xs tabular-nums text-ink-muted">
          Repères : {scaleHint}{measure.niveau != null && <> → <strong className="font-semibold text-ink-strong">niveau {fmt(measure.niveau)}</strong></>}
        </p>
      )}
    </div>
  );
}

function Step({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="border-t border-border-subtle pt-2 first:border-t-0 first:pt-0">
      <dt className="text-xs font-semibold text-ink-muted">{label}</dt>
      <dd className="mt-1 space-y-1.5 text-[13px] leading-snug text-ink-secondary">{children}</dd>
    </div>
  );
}

function FiveRuleLine({ rule, current, meta, secondaryName, confirmationThreshold, secondaryMeta }: {
  rule: FiveRuleDetail; current: number; meta?: TestMeta; secondaryName?: string; confirmationThreshold?: number; secondaryMeta?: TestMeta;
}) {
  const fVal = (n: number) => (meta ? fmtVal(n, meta) : fmt(n));
  const fDelta = (n: number) => (meta ? fmtDelta(n, meta) : fmt(n));
  const gap = rule.meilleur != null ? Math.max(0, rule.meilleur - current) : null;
  if (rule.obtenu) {
    return (
      <p className="text-ink-strong">
        <strong>Note 5 obtenue :</strong> {gap === 0 ? 'en tête' : gap != null ? `à ${fDelta(gap)} du premier` : 'dans le groupe de tête'}
        {rule.meilleur != null && ` (${fVal(rule.meilleur)}, tolérance ${fDelta(rule.marge)})`}
        {rule.confirme ? ', confirmée par la mesure secondaire.' : `, avec ${rule.nbMesures} mesures.`}
      </p>
    );
  }
  const reasons: string[] = [];
  if (!rule.baseSuffisante) reasons.push(rule.mesuresMin != null ? 'arrondi à 4 requis' : 'départ à 4 sans bonus requis');
  if (rule.mesuresMin != null && (rule.nbMesures ?? 0) < rule.mesuresMin) reasons.push(`${rule.nbMesures ?? 0} mesure (${rule.mesuresMin} requises)`);
  if (rule.confirme === false && secondaryName && confirmationThreshold != null) reasons.push(`confirmation ${secondaryName} ≥ ${fmtVal(confirmationThreshold, secondaryMeta)} non atteinte`);
  if (rule.meilleur != null && !rule.procheDuPremier && gap != null) reasons.push(`écart de ${fDelta(gap)} au premier (${fVal(rule.meilleur)}, max ${fDelta(rule.marge)})`);
  return <p>Non atteint : {reasons.join(' ; ') || 'conditions non réunies'}.</p>;
}

const fmtRule = (r: AdjustmentRule, tests: Record<string, TestMeta>) =>
  `${r.delta > 0 ? '+1' : '−1'} si ${tests[r.test]?.nom ?? r.test} ${r.operateur === '>=' ? '≥' : '<'} ${fmtVal(r.seuil, tests[r.test])}`;

function GridSteps({ detail, tests }: { detail: GridRoleDetail; tests: Record<string, TestMeta> }) {
  const mainMeta = tests[detail.testPrincipal];
  const secMeta = tests[detail.testSecondaire];
  return (
    <>
      <Step label="Mesure principale et seuils">
        {detail.principale ? (
          <>
            <MeasureLine measure={detail.principale} advised={detail.effortConseille} tests={tests} />
            <ThresholdBar value={detail.principale.valeur} thresholds={detail.seuils} margin={detail.principale.marge} />
            <p className="tabular-nums">Position : {positionLabel(detail.principale.valeur, detail.seuils, mainMeta)} → <strong className="font-semibold text-ink-strong">base {detail.base}</strong>.</p>
          </>
        ) : (
          <>
            <p className="flex flex-wrap items-center gap-x-1.5">
              <span>Mesure principale absente :</span>
              <TestName id={detail.testPrincipal} tests={tests} />
            </p>
            {detail.secondaire && (
              <>
                <MeasureLine measure={detail.secondaire} advised={detail.effortConseille} tests={tests} />
                {detail.secondaire.niveau != null && detail.seuilsArrondi && <ThresholdBar value={detail.secondaire.niveau} thresholds={detail.seuilsArrondi} margin={null} />}
                <p>Repli sur la mesure secondaire → <strong className="font-semibold text-ink-strong">base {detail.base}</strong>.</p>
              </>
            )}
          </>
        )}
      </Step>
      {detail.principale && (
        <Step label="Mesure secondaire et confirmation">
          {detail.secondaire ? (
            <MeasureLine measure={detail.secondaire} advised={detail.effortConseille} tests={tests} extra={`confirmation ≥ ${fmtVal(detail.seuilConfirmation, secMeta)} : ${detail.secondaire.confirme ? 'oui' : 'non'}`} />
          ) : (
            <p className="flex flex-wrap items-center gap-x-1.5">
              <TestName id={detail.testSecondaire} tests={tests} />
              <span>absente (≥ {fmtVal(detail.seuilConfirmation, secMeta)} requis pour confirmer un 5).</span>
            </p>
          )}
          {detail.capture && <MeasureLine measure={detail.capture} advised={detail.effortConseille} tests={tests} />}
        </Step>
      )}
      {detail.principale && (detail.reglesAjustement?.length || detail.ajustements.length > 0) && (
        <Step label="Bonus et malus">
          {detail.ajustements.length > 0 ? (
            <>
              {detail.ajustements.map((a, i) => (
                <p key={i} className="tabular-nums">
                  <strong className="font-semibold text-ink-strong">{a.delta > 0 ? '+1' : '−1'}</strong> : {tests[a.test]?.nom ?? a.test} {a.valeur != null ? fmtVal(a.valeur, tests[a.test]) : ''} ({a.operateur === '>=' ? '≥' : '<'} {fmtVal(a.seuil, tests[a.test])}){a.plafonneAvecBonus ? ' — plafonné à +1 au total' : ''}.
                </p>
              ))}
              <p className="tabular-nums">
                Après ajustement ({detail.ajustementTotal > 0 ? `+${detail.ajustementTotal}` : detail.ajustementTotal === 0 ? '0' : `−${Math.abs(detail.ajustementTotal)}`}) : <strong className="font-semibold text-ink-strong">{detail.noteApresAjustement}</strong>{detail.base + detail.ajustementTotal !== detail.noteApresAjustement ? ' (borné à 1–4)' : ''}.
              </p>
            </>
          ) : (
            <p>Aucun bonus ni malus ({detail.reglesAjustement!.map((r) => fmtRule(r, tests)).join(' ; ')}).</p>
          )}
        </Step>
      )}
      {detail.principale && detail.regleDu5 && (
        <Step label="Règle du 5">
          <FiveRuleLine rule={detail.regleDu5} current={detail.principale.valeur} meta={mainMeta} secondaryName={secMeta?.nom ?? detail.testSecondaire} confirmationThreshold={detail.seuilConfirmation} secondaryMeta={secMeta} />
        </Step>
      )}
    </>
  );
}

export function ScoreDetail({ role, roleLabel, detail, tests }: { role: RoleId; roleLabel: string; detail: RoleScoreDetail; tests: Record<string, TestMeta> }) {
  return (
    <details className="group col-span-full border-t border-border-subtle pt-2">
      <summary className="inline-flex min-h-9 cursor-pointer list-none items-center gap-1.5 rounded text-xs font-medium text-action-text hover:text-action-text-strong [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-3.5 shrink-0 transition-transform group-open:rotate-90" aria-hidden="true" />
        Comment cette note est calculée
        <span className="sr-only"> — {roleLabel}</span>
      </summary>
      {detail.nonMesure ? (
        <div className="mt-2 space-y-1.5 rounded-md border border-dashed border-border bg-bg/40 p-2.5 text-[13px] text-ink-secondary">
          <p className="font-semibold text-ink">Non mesuré</p>
          {detail.testRequisAbsent ? (
            <p className="flex flex-wrap items-center gap-x-1.5">
              <TestName id={detail.testRequisAbsent} tests={tests} />
              <span>absent : {detail.mesures[0] ? `${tests[detail.mesures[0].test]?.nom ?? detail.mesures[0].test} (${fmtVal(detail.mesures[0].valeur, tests[detail.mesures[0].test])}) seul ne suffit pas à noter ce rôle.` : 'preuve principale absente.'}</span>
            </p>
          ) : (
            <>
              <p>Aucun test de ce rôle ne couvre ce modèle.</p>
              <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-muted">
                <span>Tests attendus :</span>
                {detail.testsAttendus.map((id) => <TestName key={id} id={id} tests={tests} />)}
              </p>
            </>
          )}
          <p className="text-xs text-ink-muted">Valeur provisoire pour les classements : {detail.note}{role === 'auditor' ? ' (exclu de la relecture croisée).' : '.'}</p>
        </div>
      ) : (
        <dl className="mt-2 space-y-2 rounded-md border border-border-subtle bg-bg/40 p-2.5">
          {detail.mode === 'grille' ? (
            <GridSteps detail={detail} tests={tests} />
          ) : (
            <>
              <Step label="Mesures et niveaux">
                <div className="space-y-2.5">{detail.mesures.map((m) => <MeasureLine key={m.test} measure={m} advised={detail.effortConseille} tests={tests} />)}</div>
              </Step>
              <Step label="Moyenne et arrondi">
                <ThresholdBar value={detail.moyenne} thresholds={detail.seuilsArrondi} margin={null} />
                <p className="tabular-nums">
                  Moyenne{detail.mesures.length > 1 ? ` des ${detail.mesures.length} niveaux` : ''} : <strong className="font-semibold text-ink-strong">{fmt(detail.moyenne)}</strong> → arrondi à <strong className="font-semibold text-ink-strong">{detail.arrondi}</strong>{detail.arrondiBorne ? ' (borné à 1–4 avant règle du 5)' : ''}.
                </p>
              </Step>
              <Step label="Règle du 5"><FiveRuleLine rule={detail.regleDu5} current={detail.moyenne} /></Step>
            </>
          )}
          {detail.plafond && (
            <Step label="Plafond preuve incomplète">
              <p className="flex flex-wrap items-center gap-x-1.5">
                <span>{detail.plafond.applique ? `Note ramenée de ${detail.plafond.noteAvant} à ${detail.plafond.max}` : `Note plafonnée à ${detail.plafond.max} au maximum`} · mesure absente :</span>
                <TestName id={detail.plafond.testManquant} tests={tests} />
              </p>
            </Step>
          )}
          {detail.bruit && (
            <Step label="Malus de bruit">
              <p className="tabular-nums"><strong className="font-semibold text-warning-text">−{Math.abs(detail.bruit.delta)} point</strong> (note ramenée de {detail.bruit.noteAvant} à {detail.note}) : précision sous {fmt(detail.bruit.seuil)} % sur deux sources.</p>
              {detail.bruit.mesures.map((m) => <MeasureLine key={m.test} measure={m} advised={detail.effortConseille} tests={tests} />)}
            </Step>
          )}
          <Step label="Marge d’erreur et cas limite">
            {detail.sensibilite.length > 0 ? detail.sensibilite.map((hit, i) => (
              <p key={i} className="tabular-nums">{hit.sens === 'bas' ? '−' : '+'}{fmtDelta(hit.marge, tests[hit.test])} sur {tests[hit.test]?.nom ?? hit.test} donnerait <strong className="font-semibold text-ink-strong">{hit.note}</strong>.</p>
            )) : <p>Note stable dans les marges d’erreur des mesures.</p>}
          </Step>
          <Step label="Note finale"><p className="font-semibold tabular-nums text-ink">{detail.note}/5</p></Step>
        </dl>
      )}
    </details>
  );
}
