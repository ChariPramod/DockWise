import { useId, useMemo, useState, type FormEvent } from 'react';
import { useExplain, useExplainTopics, useMeta, useModels, useValidation } from '../api/queries';
import type { ExplainMatch, MetaResponse, ValidationPoint } from '../api/types';
import { Band } from '../components/Band';
import { ValidationChart } from '../components/charts/ValidationChart';
import { PageHead } from '../components/Headings';
import { Icon } from '../components/Icon';
import { humanize, ValueView } from '../components/KeyValue';
import { DateText } from '../components/Num';
import { Panel } from '../components/Panel';
import { QueryView } from '../components/QueryView';
import { EmptyState, Loading, Unavailable } from '../components/States';
import { formatDaysOld } from '../lib/display';
import { docsHref, usePageTitle } from '../lib/misc';
import { METHOD_SECTIONS } from '../lib/site';
import { NOTE_GROUPS } from './methodNotes';

const ALL_TOPICS = NOTE_GROUPS.flatMap((g) => g.topics);

function SourceLink({ source }: { source: string }) {
  const href = docsHref(source);
  if (href) {
    return (
      <p className="note-source">
        Full detail: <a href={href}>{source}</a>
      </p>
    );
  }
  return (
    <p className="note-source">
      Full detail in the repository: <code>{source}</code>
    </p>
  );
}

function Note({ match, id }: { match: ExplainMatch; id?: string }) {
  return (
    <article className="note" id={id} tabIndex={id ? -1 : undefined}>
      <h4>{match.title}</h4>
      <p>{match.text}</p>
      {match.source ? <SourceLink source={match.source} /> : null}
    </article>
  );
}

function MethodNotes({ meta }: { meta: MetaResponse | undefined }) {
  const results = useExplainTopics(ALL_TOPICS.map((t) => t.query));
  const byQuery = new Map(ALL_TOPICS.map((t, i) => [t.query, results[i]]));
  const allFailed = results.length > 0 && results.every((r) => r.isError && !r.data);

  return (
    <Panel
      id={METHOD_SECTIONS.waiting}
      title="How the figures are made"
      dataDate={meta ? meta.as_of : undefined}
      dataDateLabel="Snapshot data date"
      description={<p>Plain-language notes from the API&apos;s glossary, with a pointer to the full write-up.</p>}
    >
      {allFailed ? (
        <div id={METHOD_SECTIONS.limitations} tabIndex={-1}>
          <Unavailable title="The method notes could not be loaded" reason="the glossary endpoint did not answer. The rest of this page still works" />
        </div>
      ) : (
        NOTE_GROUPS.map((group) => (
          <section key={group.title} className="note-group" aria-label={group.title}>
            <h3>{group.title}</h3>
            <div className="note-grid">
              {group.topics.map((topic) => {
                const id = topic.key === METHOD_SECTIONS.limitations ? topic.key : undefined;
                const q = byQuery.get(topic.query);
                if (!q || q.isPending) return <Loading key={topic.key} label={`Loading “${topic.query}”`} />;
                const match = q.data?.matches.find((m) => m.key === topic.key) ?? q.data?.matches[0];
                if (!match) {
                  return (
                    <article key={topic.key} className="note" id={id} tabIndex={id ? -1 : undefined}>
                      <h4>{topic.query}</h4>
                      <p className="muted">{q.isError ? 'This note could not be loaded.' : 'No note is available for this topic.'}</p>
                    </article>
                  );
                }
                return <Note key={topic.key} match={match} id={id} />;
              })}
            </div>
          </section>
        ))
      )}
      <TermSearch />
    </Panel>
  );
}

function TermSearch() {
  const [draft, setDraft] = useState('');
  const [term, setTerm] = useState('');
  const explain = useExplain(term);
  const inputId = useId();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTerm(draft.trim());
  };

  return (
    <section className="note-group" aria-label="Look up a term">
      <h3>Look up a term</h3>
      <form className="filter-row" role="search" onSubmit={submit}>
        <label className="field" htmlFor={inputId}>
          <span className="field-label">Term or question</span>
          <input id={inputId} type="search" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="e.g. anchorage, BTS, forecast" />
        </label>
        <button type="submit" className="button" disabled={draft.trim().length < 2}>
          Look up
        </button>
      </form>
      {term.length >= 2 ? (
        <QueryView query={explain} loadingLabel="Looking it up" errorTitle="The lookup failed">
          {(data) =>
            data.matches.length === 0 ? (
              <EmptyState title={`Nothing in the glossary matches “${data.topic}”`}>
                <p>Try a shorter word, such as “waiting”, “berth” or “forecast”.</p>
              </EmptyState>
            ) : (
              <div className="note-grid" aria-live="polite">
                {data.matches.map((m) => (
                  <Note key={m.key} match={m} />
                ))}
              </div>
            )
          }
        </QueryView>
      ) : null}
    </section>
  );
}

function groupByPort(series: ValidationPoint[]): [string, ValidationPoint[]][] {
  const groups = new Map<string, ValidationPoint[]>();
  for (const p of series) {
    const list = groups.get(p.port) ?? [];
    list.push(p);
    groups.set(p.port, list);
  }
  return [...groups.entries()];
}

function ValidationPanel({ meta }: { meta: MetaResponse | undefined }) {
  const validation = useValidation();
  const lastDate = useMemo(() => {
    const dates = (validation.data?.series ?? []).map((p) => p.date).sort();
    return dates.at(-1) ?? null;
  }, [validation.data]);

  return (
    <Panel
      id={METHOD_SECTIONS.validation}
      title="Validation: AIS counts against official data"
      dataDate={validation.data ? (validation.data.available ? lastDate : (meta?.as_of ?? null)) : undefined}
      dataDateLabel={validation.data?.available ? 'Latest day compared' : 'Snapshot data date'}
      description={
        <p>
          The Bureau of Transportation Statistics (BTS) publishes how many container ships waited for a berth at a few large ports.
          Our counts come from AIS position reports, so this compares the two series where both exist.
        </p>
      }
    >
      <QueryView query={validation} loadingLabel="Loading the validation series" errorTitle="The validation series could not be loaded">
        {(data) =>
          !data.available || data.series.length === 0 ? (
            <Unavailable
              title="The validation series is not in this snapshot"
              reason="it is published once the labelling job has compared AIS counts with the BTS series"
            />
          ) : (
            <>
              {groupByPort(data.series).map(([port, points]) => (
                <div key={port} className="validation-port">
                  <ValidationChart port={port} points={points} />
                </div>
              ))}
              {data.agreement && data.agreement.length > 0 ? (
                <section className="validation-port" aria-label="Agreement statistics">
                  <h3>Agreement statistics</h3>
                  <ValueView value={data.agreement} caption="How closely AIS counts track the BTS series" />
                </section>
              ) : (
                <p className="muted">Agreement statistics are not published in this snapshot.</p>
              )}
            </>
          )
        }
      </QueryView>
    </Panel>
  );
}

function ModelsPanel({ meta }: { meta: MetaResponse | undefined }) {
  const models = useModels();
  return (
    <Panel
      id={METHOD_SECTIONS.models}
      title="Model cards"
      dataDate={meta ? meta.as_of : undefined}
      dataDateLabel="Snapshot data date"
      description={<p>What each model was trained on and how well it did on held-out data, exactly as the training job recorded it.</p>}
    >
      <QueryView query={models} loadingLabel="Loading model cards" errorTitle="Model cards could not be loaded">
        {(data) =>
          !data.available ? (
            <Unavailable title="No model cards are published yet" reason={data.reason}>
              {meta && Object.keys(meta.models).length ? (
                <ul className="plain-list">
                  {Object.entries(meta.models).map(([name, version]) => (
                    <li key={name}>
                      {humanize(name)}: {version ?? 'not trained in this snapshot'}
                    </li>
                  ))}
                </ul>
              ) : null}
            </Unavailable>
          ) : (
            <div className="model-cards">
              {Object.entries(data.cards).map(([name, card]) => (
                <details key={name} className="model-card">
                  <summary>
                    <Icon name="chevron-down" size={14} />
                    <span className="model-name">{humanize(name)}</span>
                    {meta?.models[name] ? <span className="muted small"> version {meta.models[name]}</span> : null}
                  </summary>
                  <ValueView value={card} />
                </details>
              ))}
            </div>
          )
        }
      </QueryView>
    </Panel>
  );
}

function SnapshotPanel() {
  const meta = useMeta();
  return (
    <Panel title="This snapshot" dataDate={meta.data ? meta.data.as_of : undefined}>
      <QueryView query={meta} loadingLabel="Loading snapshot details" errorTitle="Snapshot details could not be loaded">
        {(m) => (
          <>
            <dl className="facts">
              <div>
                <dt>Data date</dt>
                <dd>
                  <DateText iso={m.as_of} /> <span className="fact-sub">({formatDaysOld(m.freshness.days_old) ?? 'age unknown'})</span>
                </dd>
              </div>
              <div>
                <dt>First day</dt>
                <dd>
                  <DateText iso={m.first_day} />
                </dd>
              </div>
              <div>
                <dt>Days processed</dt>
                <dd>{m.days_built.toLocaleString('en-US')}</dd>
              </div>
              <div>
                <dt>Ports monitored</dt>
                <dd>{m.ports_monitored.toLocaleString('en-US')}</dd>
              </div>
              <div>
                <dt>Built</dt>
                <dd>{m.built_at.replace('T', ' ').replace(/\.\d+/, '').replace(/\+00:00$|Z$/, ' UTC')}</dd>
              </div>
              <div>
                <dt>Live feed</dt>
                <dd>{m.live_feed ? 'yes' : 'no, archive data only'}</dd>
              </div>
            </dl>
            <p>{m.freshness.note}</p>
            <h3>Sources</h3>
            <dl className="kv">
              {Object.entries(m.sources).map(([name, text]) => (
                <div key={name} className="kv-row">
                  <dt>{humanize(name)}</dt>
                  <dd>{text}</dd>
                </div>
              ))}
            </dl>
            <details className="table-disclosure">
              <summary>
                <Icon name="chevron-down" size={14} />
                Tables in this snapshot
              </summary>
              <div className="table-scroll" role="region" aria-label="Snapshot tables" tabIndex={0}>
                <table className="data-table compact">
                  <thead>
                    <tr>
                      <th scope="col">Table</th>
                      <th scope="col" className="num-cell">
                        Rows
                      </th>
                      <th scope="col">Published</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(m.tables).map(([name, t]) => (
                      <tr key={name}>
                        <th scope="row">{humanize(name)}</th>
                        <td className="num-cell">{t.rows.toLocaleString('en-US')}</td>
                        <td>{t.available ? 'yes' : 'no'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        )}
      </QueryView>
    </Panel>
  );
}

export default function MethodsPage() {
  usePageTitle('Methods');
  const meta = useMeta();
  return (
    <>
      <PageHead
        title="Methods and validation"
        lede="How the figures on this site are produced, how they compare with official statistics, and what the models report about themselves."
      />
      <Band space="none">
        <SnapshotPanel />
        <ValidationPanel meta={meta.data} />
        <ModelsPanel meta={meta.data} />
        <MethodNotes meta={meta.data} />
      </Band>
    </>
  );
}
