import { cx } from '../lib/misc';

/** The name with its mark: an anchorage outline with one ship in it, as a chart draws them. */
export function Wordmark({ size = 'sm' }: { size?: 'sm' | 'lg' }) {
  const large = size === 'lg';
  const px = large ? 38 : 20;
  return (
    <span className={cx('wordmark', large && 'wordmark-lg')}>
      <svg width={px} height={px} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
        <path d="M4.4 4.6L20.8 2.9L19.4 19.2L2.9 21Z" stroke="var(--waiting)" strokeWidth={large ? 1.5 : 1.8} strokeLinejoin="miter" />
        <circle cx="11.2" cy="12.6" r="2.7" fill="var(--waiting)" />
      </svg>
      DockWise
    </span>
  );
}
