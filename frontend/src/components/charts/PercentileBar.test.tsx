import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PercentileBar } from './PercentileBar';

const normal = { waiting_median: 14.3, waiting_p75: 17.3, waiting_p90: 21.3 };
const none = { waiting_median: null, waiting_p75: null, waiting_p90: null };

describe('PercentileBar', () => {
  it('says the figures in words and marks the three levels', () => {
    const { container } = render(<PercentileBar waiting={23.4} normal={normal} />);
    const bar = screen.getByRole('img', { name: '23.4 waiting. Median 14.3, 75th percentile 17.3, 90th percentile 21.3.' });
    expect(bar).toHaveTextContent('23.4');
    expect(container.querySelectorAll('.percentile-tick')).toHaveLength(3);
    expect(container.querySelectorAll('.percentile-zone')).toHaveLength(3);
  });

  it('never names a status: that comes from the API', () => {
    const { container } = render(<PercentileBar waiting={23.4} normal={normal} />);
    expect(container.innerHTML).not.toMatch(/\b(Normal|Elevated|High)\b/);
  });

  it('shows a dash and no bar when the count is missing', () => {
    const { container } = render(<PercentileBar waiting={null} normal={normal} />);
    expect(screen.queryByRole('img')).toBeNull();
    expect(container).toHaveTextContent('Not available: No figure for this port on the data date');
    expect(container).not.toHaveTextContent('0');
  });

  it('keeps the count and gives the reason when the levels are missing', () => {
    const { container } = render(<PercentileBar waiting={3} normal={none} />);
    expect(screen.getByRole('img', { name: '3.0 waiting. Not available: no normal level for this port.' })).toBeInTheDocument();
    expect(container.querySelector('.percentile-zone')).toBeNull();
    expect(container).toHaveTextContent('Not available: No normal level for this port');
  });

  it('draws no levels when the port is empty nine days in ten', () => {
    const { container } = render(<PercentileBar waiting={1.2} normal={{ waiting_median: 0, waiting_p75: 0, waiting_p90: 0 }} />);
    expect(container.querySelector('.percentile-zone')).toBeNull();
    expect(container).toHaveTextContent('1.2');
  });

  it('has the 90th percentile at three quarters in a table row, and a point for more than the scale holds', () => {
    const { container, rerender } = render(<PercentileBar waiting={10} normal={normal} size="inline" />);
    expect(container.querySelector('.percentile-tick-3')).toHaveStyle({ left: '75%' });
    expect(container.querySelector('.is-beyond')).toBeNull();
    rerender(<PercentileBar waiting={40} normal={normal} size="inline" />);
    expect(container.querySelector('.is-beyond')).toHaveStyle({ width: '100%' });
    rerender(<PercentileBar waiting={2} normal={none} size="inline" />);
    expect(container).toHaveTextContent('Not available: no normal level for this port');
  });
});
