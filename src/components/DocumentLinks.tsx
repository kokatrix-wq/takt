import type { ReactNode } from 'react';
import { getCardMeta } from '../data/cards';
import { MODEL_DOSSIERS, type ModelDossierMeta } from '../data/modelReportsLoader';
import { getModelById, governanceData } from '../data/ssot';
import { dossierHref, reportHref } from '../dossierLink';
import { NOTATION_PAGE, PITFALLS_PAGE } from '../navigation';
import { formatDate } from './catalog/format';
import { modelName } from './catalog/ModelBadges';
import { HARNESS_STYLES } from './harnessStyles';

const references = [
  { href: PITFALLS_PAGE, label: 'Registre des pièges' },
  { href: NOTATION_PAGE, label: 'Notation' },
];
const sources = governanceData.reportMeta.map(({ id, shortTitle }) => ({
  href: reportHref(id), label: shortTitle,
}));

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="mb-1 px-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">{title}</h3>
      {children}
    </div>
  );
}

export default function DocumentLinks({
  itemStyle,
  dossiers = MODEL_DOSSIERS,
  href,
}: {
  dossiers?: readonly Pick<ModelDossierMeta, 'id' | 'researchedAt'>[];
  itemStyle?: string;
  href: string;
}) {
  return (
    <div className="grid gap-4 md:grid-cols-[1.3fr_1.2fr_1fr]">
      <Group title="Modèles étudiés">
        {dossiers.map(({ id, researchedAt }) => {
          const model = getModelById(id);
          return (
            <a key={id} href={dossierHref(id)} aria-current={href === dossierHref(id) ? 'page' : undefined} className={itemStyle}>
              {model && <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${HARNESS_STYLES[model.harness].dot}`} />}
              {getCardMeta(id)?.name ?? (model ? modelName(model) : id)}
              <time dateTime={researchedAt} className="ml-auto shrink-0 text-xs tabular-nums text-ink-muted">
                {formatDate(researchedAt, 'short').replace(/ \d{4}$/, '')}
              </time>
            </a>
          );
        })}
      </Group>
      {[{ title: 'Rapports', items: sources }, { title: 'Référence', items: references }].map(({ title, items }) => (
        <Group key={title} title={title}>
          {items.map((item) => (
            <a key={item.href} href={item.href} aria-current={href === item.href ? 'page' : undefined} className={itemStyle}>
              {item.label}
            </a>
          ))}
        </Group>
      ))}
    </div>
  );
}
