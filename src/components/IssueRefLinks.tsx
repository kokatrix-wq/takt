import { Fragment } from 'react';
import { governanceData } from '../data/ssot';

/**
 * `issueRef` cliquable (Q11) : `governanceData.issueUrls[ref]` donne un lien par référence
 * atomique (une ref composite `a / b` donne plusieurs liens). Texte simple si la ref est absente.
 * Le clic ne remonte pas : un lien placé dans une ligne cliquable ne la déclenche pas.
 */
export function IssueRefLinks({ issueRef }: { issueRef: string }) {
  const entries = governanceData.issueUrls[issueRef];
  if (!entries || entries.length === 0) return <>{issueRef}</>;
  return (
    <>
      {entries.map((entry, index) => (
        <Fragment key={entry.url}>
          {index > 0 && <span aria-hidden="true"> / </span>}
          <a
            href={entry.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="underline decoration-dotted underline-offset-2 hover:text-[#f5f5f5]"
          >
            {entry.label}
            <span className="sr-only"> (s’ouvre dans un nouvel onglet)</span>
          </a>
        </Fragment>
      ))}
    </>
  );
}
