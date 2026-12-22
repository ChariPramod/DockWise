/* eslint-disable jsx-a11y-x/no-redundant-roles, jsx-a11y-x/no-interactive-element-to-noninteractive-role --
   The styles turn the rows into blocks on a phone, and a table without its display loses its roles. */
import { Fragment, type ReactNode } from 'react';
import { useMeta, useModels } from '../../api/queries';
import type { ModelCard } from '../../api/types';
import { DataTableDisclosure } from '../../components/charts/common';
import { Icon } from '../../components/Icon';
import { humanize, ValueView } from '../../components/KeyValue';
import { Missing } from '../../components/Num';
import { QueryView } from '../../components/QueryView';
import { Unavailable } from '../../components/States';
import { METHOD_SECTIONS } from '../../lib/site';
import { fieldOf } from './cards';
import { MethodSection } from './MethodSection';
import { MODEL_NOTES, type ModelNote } from './modelNotes';

const nameOf = (key: string) => (key === 'labels' ? 'Counting rules' : (MODEL_NOTES.find((note) => note.key === key)?.name ?? humanize(key)));

/** A long version can break after an underscore. */
function Version({ children }: { children: string }) {
  return (
    <span className="method-version">
      {children.split('_').map((part, i) => (
        <Fragment key={i}>
          {i > 0 ? (
            <>
              _<wbr />
            </>
          ) : null}
          {part}
        </Fragment>
      ))}
    </span>
  );
}

/** Our sentences where they fit the card, and otherwise what the card says about itself. */
function describe({ version, result, limits }: ModelNote, card: ModelCard): { did: ReactNode; mind: ReactNode } {
  const [did, mind] = card.version === version ? [result(card), limits(card)] : [null, null];
  if (did && mind) return { did, mind };
  const { summary, caveats } = card;
  return {
    did: typeof summary === 'string' && summary ? summary : <Missing inline reason="the model card has no summary" />,
    mind:
      Array.isArray(caveats) && caveats.length ? (
        <ul className="plain-list">
          {caveats.map((caveat, i) => (
            <li key={i}>{String(caveat)}</li>
          ))}
        </ul>
      ) : (
        <Missing inline reason="the model card lists no limits" />
      ),
  };
}

const RESULT = 'How well it did';
const LIMITS = 'What to keep in mind';

function ModelTable({ cards }: { cards: Record<string, ModelCard> }) {
  return (
    <table role="table" className="model-notes" aria-label="Models, how well they did and what to keep in mind">
      <thead role="rowgroup">
        <tr role="row">
          <th role="columnheader" scope="col">
            Model
          </th>
          <th role="columnheader" scope="col">
            {RESULT}
          </th>
          <th role="columnheader" scope="col">
            {LIMITS}
          </th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        {MODEL_NOTES.map((note) => {
          const card = cards[note.key];
          if (!card) return null;
          const { did, mind } = describe(note, card);
          return (
            <tr role="row" key={note.key}>
              <th role="rowheader" scope="row">
                <span className="model-notes-name">{note.name}</span>{' '}
                {typeof card.version === 'string' ? <Version>{card.version}</Version> : null}
              </th>
              <td role="cell">
                <span className="method-cell-label" aria-hidden="true">
                  {RESULT}
                </span>
                {did}
              </td>
              <td role="cell" className="model-notes-limits">
                <span className="method-cell-label" aria-hidden="true">
                  {LIMITS}
                </span>
                {mind}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Every field, as the training job wrote it. */
function FullCards({ cards }: { cards: Record<string, ModelCard> }) {
  return (
    <DataTableDisclosure summary="Show the full model cards" openSummary="Hide the full model cards">
      <div className="model-cards">
        {Object.entries(cards).map(([key, card]) => {
          const version = fieldOf(card, 'version');
          return (
            <details key={key} className="model-card">
              <summary>
                <Icon name="chevron-down" size={14} />
                <span>
                  {nameOf(key)} {typeof version === 'string' ? <Version>{version}</Version> : null}
                </span>
              </summary>
              <ValueView value={card} />
            </details>
          );
        })}
      </div>
    </DataTableDisclosure>
  );
}

/** No cards, but the snapshot can still name the models that made its figures. */
function NoCards({ reason }: { reason?: string }) {
  const { data } = useMeta();
  const models = Object.entries(data?.models ?? {});
  return (
    <Unavailable title="No model results in this snapshot" reason={reason}>
      {models.length ? (
        <ul className="plain-list">
          {models.map(([key, version]) => (
            <li key={key}>
              {nameOf(key)}: {version ?? 'not part of this snapshot'}
            </li>
          ))}
        </ul>
      ) : null}
    </Unavailable>
  );
}

export function Models() {
  const models = useModels();
  return (
    <MethodSection
      id={METHOD_SECTIONS.models}
      busy={models.isPending}
      lede="Each model is kept only where it beats a simple rule on dates it had not seen. Most of the gains are small."
    >
      <div className="models-body">
        <QueryView query={models} loadingLabel="Loading the model results" errorTitle="The model results could not be loaded">
          {({ available, cards, reason }) =>
            available ? (
              <>
                <ModelTable cards={cards} />
                <FullCards cards={cards} />
              </>
            ) : (
              <NoCards reason={reason} />
            )
          }
        </QueryView>
      </div>
    </MethodSection>
  );
}
