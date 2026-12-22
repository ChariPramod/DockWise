import type { UseQueryResult } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { isApiError } from '../api/client';
import { describeOutage } from '../api/errors';
import { useMeta } from '../api/queries';
import { cx } from '../lib/misc';
import { Band } from './Band';
import { Icon } from './Icon';

type AnyQuery = Pick<UseQueryResult<unknown>, 'data' | 'error' | 'errorUpdateCount' | 'isFetching' | 'refetch'>;

export interface OutageState {
  error: unknown;
  /** How often it has failed, so that a second failure is read out again. */
  failures: number;
  retrying: boolean;
  retry: () => void;
}

/** Failed, with nothing to show from before. Stays true while it is asked for again. */
const failed = (query: AnyQuery) => query.data === undefined && query.errorUpdateCount > 0;

/** "No such port" and "not like this" are answers: the API can be reached. */
const answered = (error: unknown) => isApiError(error) && (error.kind === 'not_found' || error.kind === 'bad_request');

/**
 * Whether the page has nothing at all to show: the data date and the main request of the page
 * both failed. Then show the head of the page and <Outage>, and no section. Without `main`,
 * the data date is the main request.
 */
export function useOutage(main?: AnyQuery): OutageState | null {
  const meta = useMeta();
  const queries: AnyQuery[] = main ? [meta, main] : [meta];
  const down = queries.every((query) => failed(query) && !answered(query.error));
  // A query forgets its error while it is asked for again. The panel must not.
  const [last, setLast] = useState<unknown>(null);
  if (meta.error && meta.error !== last) setLast(meta.error);
  if (!down) return null;
  return {
    error: meta.error ?? last,
    failures: meta.errorUpdateCount,
    retrying: queries.some((query) => query.isFetching),
    retry: () => queries.forEach((query) => void query.refetch()),
  };
}

/** One panel in place of every section, when the API gives nothing. */
export function Outage({ outage }: { outage: OutageState }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const { title, message, help, command } = describeOutage(outage.error);
  return (
    <Band space="none" className="outage-band">
      <section className="slab slab-seam outage" aria-label={title}>
        <div className="outage-body">
          <div role="alert" key={outage.failures}>
            <h2>{title}</h2>
            <p>{message}</p>
          </div>
          <button
            type="button"
            className="button button-lg"
            aria-disabled={outage.retrying || undefined}
            onClick={() => (outage.retrying ? undefined : outage.retry())}
          >
            {outage.retrying ? 'Trying again' : 'Try again'}
          </button>
        </div>
        <button type="button" className={cx('outage-toggle', open && 'is-open')} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
          <Icon name="chevron-down" size={14} />
          For developers
        </button>
        <div id={id} className="outage-help" hidden={!open}>
          <p>{help}</p>
          {command ? <pre>{command}</pre> : null}
        </div>
      </section>
    </Band>
  );
}
