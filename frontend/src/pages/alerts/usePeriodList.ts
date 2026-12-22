import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { useAnomalyPages } from '../../api/queries';
import type { Anomaly } from '../../api/types';
import { firstNewRow, firstRows, groupByMonth, hasMore, lastShown, rowsShown, showMore, type Month, type Shown } from './months';

interface View {
  /** Rows shown by month, once the reader asked for more than the first ones. */
  shown: Shown | null;
  loading: boolean;
  failure: unknown;
}

const START: View = { shown: null, loading: false, failure: null };

export const periodKey = (a: Anomaly) => `${a.key}|${a.date}|${a.kind}`;

export interface VisibleMonth extends Month {
  /** How many of its rows are shown. */
  count: number;
  /** What its own button would bring. 0 for the last month, which "Show more" opens. */
  hidden: number;
}

/**
 * Which flagged periods are on the page. `filterKey` names the filter: each one keeps its
 * own place, and an answer that comes late never lands in the list of another.
 */
export function usePeriodList(filterKey: string, pages: ReturnType<typeof useAnomalyPages>) {
  const [views, setViews] = useState<Readonly<Record<string, View>>>({});
  const view = views[filterKey] ?? START;
  const change = (part: Partial<View>) =>
    setViews((all) => ({ ...all, [filterKey]: { ...(all[filterKey] ?? START), ...part } }));

  // The first of the rows that a button brought takes the focus, because the button may be gone.
  // Once: not again when the reader comes back to this filter, or turns the screen.
  const toFocus = useRef<string | null>(null);
  const onScreen = useRef(filterKey);
  useEffect(() => {
    onScreen.current = filterKey;
    toFocus.current = null;
  }, [filterKey]);
  /** For the link of every row, inside an element with its `periodKey` as `data-period`. */
  const linkRef = useCallback((link: HTMLElement | null) => {
    if (!link || toFocus.current === null || link.closest<HTMLElement>('[data-period]')?.dataset.period !== toFocus.current) return;
    toFocus.current = null;
    link.focus();
  }, []);

  const { data, hasNextPage, fetchNextPage } = pages;
  const months = useMemo(() => groupByMonth(data?.pages.flatMap((p) => p.items) ?? [], !hasNextPage), [data, hasNextPage]);
  const shown = view.shown ?? firstRows(months);
  const last = lastShown(months, shown);

  const show = (all: readonly Month[], next: Shown) => {
    const first = firstNewRow(all, shown, next);
    if (first && onScreen.current === filterKey) toFocus.current = periodKey(first);
    change({ shown: next, loading: false, failure: null });
  };

  return {
    months: months.flatMap((m): VisibleMonth[] => {
      const rows = shown[m.key];
      if (rows === undefined) return [];
      const count = Math.min(rows, m.items.length);
      return [{ ...m, count, hidden: m.key === last?.key ? 0 : m.items.length - count }];
    }),
    count: rowsShown(months, shown),
    total: data?.pages.at(-1)?.total ?? 0,
    more: hasMore(months, shown, !hasNextPage),
    loading: view.loading,
    failure: view.failure,
    linkRef,

    openMonth: (month: Month) => show(months, { ...shown, [month.key]: month.items.length }),

    /** Asks for older periods until there are enough. The rows on the page stay meanwhile. */
    showMore: async () => {
      if (view.loading) return;
      let all = months;
      let left = hasNextPage;
      let next = showMore(all, shown);
      if (next.short && left) change({ loading: true, failure: null });
      while (next.short && left) {
        const answer = await fetchNextPage();
        if (answer.isError || !answer.data) {
          change({ loading: false, failure: answer.error });
          return;
        }
        left = answer.hasNextPage;
        all = groupByMonth(answer.data.pages.flatMap((p) => p.items), !left);
        next = showMore(all, shown);
      }
      show(all, next.shown);
    },
  };
}

export type PeriodListView = ReturnType<typeof usePeriodList>;
