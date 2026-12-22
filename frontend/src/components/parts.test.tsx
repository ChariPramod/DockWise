import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import { ChartLegend, DataTableDisclosure, LegendKey, TooltipRow, type LegendItem } from './charts/common';
import { DataDate, DateText, Figure, Missing, Num } from './Num';
import { SegmentedControl } from './SegmentedControl';
import { EmptyState, ErrorNotice, ErrorState, Loading, Unavailable } from './States';
import { StatusBadge } from './StatusBadge';

describe('figures', () => {
  it('sets waiting ships apart from other figures', () => {
    render(
      <>
        <Num value={51.4} waiting />
        <Num value={57.6} />
      </>,
    );
    expect(screen.getByText('51.4')).toHaveClass('figure-waiting');
    expect(screen.getByText('57.6')).not.toHaveClass('figure-waiting');
  });

  it('shows a dash for a missing figure, with the reason in words, and never 0', () => {
    const { container, rerender } = render(<Num value={null} missing="no data" waiting />);
    expect(container.textContent).toBe('Not available: no data');
    expect(container.querySelector('.dash')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByText('Not available: no data')).toHaveClass('visually-hidden');
    rerender(<Missing reason="no data" inline />);
    expect(container.textContent).toBe('Not available: No data');
    expect(screen.getByText('No data')).not.toHaveClass('visually-hidden');
  });

  it('puts the key of its series before the label of a figure', () => {
    const { container } = render(
      <Figure label="Ships waiting" kind="waiting" note="daily average">
        <Num value={3} waiting />
      </Figure>,
    );
    expect(container.querySelector('.figure-key-waiting')).toHaveAttribute('aria-hidden', 'true');
    expect(container).toHaveTextContent('Ships waiting3.0daily average');
  });

  it('writes dates for a label and for a sentence, and the age of the archive', () => {
    const { container, rerender } = render(<DataDate date="2026-09-30" daysOld={83} />);
    expect(container).toHaveTextContent('Data date Sep 30, 2026 Archive, 83 days old');
    expect(container.querySelector('time')).toHaveAttribute('datetime', '2026-09-30');
    rerender(<DataDate date={null} label="Latest day compared" />);
    expect(container).toHaveTextContent('Latest day compared Not available: no date given');
    rerender(<DateText iso="2026-09-30" long />);
    expect(container.textContent).toBe('September 30, 2026');
  });
});

describe('status', () => {
  it('has the word at every size, and room for a note', () => {
    const { container, rerender } = render(<StatusBadge status="high" size="sm" note="+56% against normal" />);
    expect(container).toHaveTextContent('High+56% against normal');
    expect(container.querySelector('svg')).toHaveAttribute('width', '10');
    rerender(<StatusBadge status={null} size="lg" />);
    expect(container).toHaveTextContent('No status');
    expect(container.querySelector('svg')).toHaveAttribute('width', '20');
  });
});

describe('states', () => {
  it('tells a failure, an empty answer and a missing output apart by more than colour', () => {
    const retry = vi.fn();
    const { container } = render(
      <>
        <ErrorNotice title="The map could not be shown" onRetry={retry} />
        <EmptyState title="No flagged periods" />
        <Unavailable title="No forecast is published" />
      </>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Error: The map could not be shown');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledOnce();
    expect([...container.querySelectorAll('.state-mark')].map((m) => m.innerHTML)).toHaveLength(3);
    expect(new Set([...container.querySelectorAll('.state-mark')].map((m) => m.innerHTML)).size).toBe(3);
  });

  it('announces loading in words only, and says so when it takes long', () => {
    vi.useFakeTimers();
    const { container } = render(<Loading label="Loading the forecast" />);
    expect(screen.getByRole('status').textContent).toBe('Loading the forecast…');
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    act(() => void vi.advanceTimersByTime(8000));
    expect(screen.getByRole('status').textContent).toBe('Loading the forecast…This is taking longer than usual.');
    vi.useRealTimers();
  });

  it('says what is missing and why, without a command, when one section fails', () => {
    render(<ErrorState title="The forecast could not be loaded" error={new ApiError('network', 'Could not reach it.', { path: '/x' })} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Error: The forecast could not be loadedCannot reach the DockWise API.');
    expect(screen.getByRole('alert')).not.toHaveTextContent('uv run');
  });
});

describe('chart parts', () => {
  it('draws a key of its own for each kind of mark', () => {
    const kinds: LegendItem['kind'][] = ['line', 'band', 'dot', 'square', 'ring', 'anchorage', 'guide'];
    const drawings = kinds.map((kind) => {
      const { container, unmount } = render(<LegendKey item={{ color: 'red', kind }} />);
      const { innerHTML } = container;
      unmount();
      return innerHTML;
    });
    expect(new Set(drawings).size).toBe(kinds.length);
  });

  it('can end a legend item with the last figure', () => {
    render(<ChartLegend items={[{ label: 'Ships waiting', color: 'red', value: <Num value={51.4} waiting /> }]} />);
    expect(screen.getByRole('listitem')).toHaveTextContent('Ships waiting51.4');
  });

  it('says so when a day has no figure', () => {
    render(
      <dl>
        <TooltipRow label="Ships waiting" color="red" value={null} waiting />
      </dl>,
    );
    expect(screen.getByText('Not available: no figure for this day').closest('dd')).not.toHaveClass('figure-waiting');
  });

  it('changes the words on the table row while the table is open', async () => {
    const { container } = render(<DataTableDisclosure>rows</DataTableDisclosure>);
    expect(container.querySelector('summary')).toHaveTextContent('Show the figures as a table');
    container.querySelector('details')?.setAttribute('open', '');
    await waitFor(() => expect(container.querySelector('summary')).toHaveTextContent('Hide the table'));
  });

  it('keeps the width of the bold label, so a choice moves nothing', () => {
    const choose = vi.fn();
    render(
      <SegmentedControl
        label="Range"
        options={[
          { value: '90', label: '90 days' },
          { value: 'all', label: 'All' },
        ]}
        value="90"
        onChange={choose}
        size="sm"
      />,
    );
    expect(screen.getByRole('button', { name: '90 days' })).toHaveAttribute('aria-pressed', 'true');
    const all = screen.getByRole('button', { name: 'All' });
    expect(all).toHaveAttribute('data-label', 'All');
    fireEvent.click(all);
    expect(choose).toHaveBeenCalledWith('all');
  });
});
