import { useMeta } from '../../api/queries';
import type { MetaResponse } from '../../api/types';
import { DAY_MS, formatInteger, parseIsoDate } from '../../lib/display';
import { METHOD_SECTIONS } from '../../lib/site';
import { MethodSection } from './MethodSection';

/**
 * How old the data was when the snapshot was built. This one stays as it is. The age in the
 * head of the page counts up to the day of reading.
 */
function ageWhenBuilt(meta: MetaResponse | undefined): string {
  const [last, built] = [parseIsoDate(meta?.as_of), Date.parse(meta?.built_at ?? '')];
  const days = last === null ? NaN : Math.floor((built - last) / DAY_MS);
  if (!(days > 0)) return 'NOAA publishes it once a quarter, so the latest day is in the past.';
  return `The data ends ${formatInteger(days)} ${days === 1 ? 'day' : 'days'} before this snapshot was built.`;
}

export function Limitations() {
  const { data } = useMeta();
  const items = [
    { title: 'Queues far offshore are missed', text: 'Shore receivers reach roughly 40 to 60 nautical miles. Ships beyond that are not counted.' },
    { title: 'The main count is not the official one', text: 'It covers cargo ships and tankers. The official series covers container ships, which are only a part.' },
    {
      title: 'Some container ships are not recognised',
      text: 'AIS does not say which ships carry containers. We tell by the docks they use, so a ship that never berthed in the data is missed.',
    },
    { title: 'Small ports swing more', text: 'Some ports have too few ships for stable statistics.' },
    { title: 'The archive is months old', text: ageWhenBuilt(data) },
    {
      title: 'A flag shows timing, not cause',
      text: 'An event is listed beside a flag when it was on during the flag, in the 7 days before it or in the 2 days after it. We do not say it was the reason.',
    },
  ];
  return (
    <MethodSection id={METHOD_SECTIONS.limitations}>
      <ul className="limitations">
        {items.map(({ title, text }) => (
          <li key={title}>
            <h3>{title}</h3>
            <p>{text}</p>
          </li>
        ))}
      </ul>
    </MethodSection>
  );
}
