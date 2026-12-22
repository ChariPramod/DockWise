import { useId, useState, type FormEvent } from 'react';
import type { WaitTimeParams } from '../../api/client';
import { useWaitTime } from '../../api/queries';
import type { VesselClass, WaitAvailable, WaitTimeResponse, WaitUnavailable } from '../../api/types';
import { SectionHeading } from '../../components/Headings';
import { DataDate, DateText, Figure, Num } from '../../components/Num';
import { SegmentedControl } from '../../components/SegmentedControl';
import { ErrorState, Loading, Unavailable } from '../../components/States';
import { formatDate, formatInteger, formatLength, formatNumber, formatProbability, isMissing } from '../../lib/display';
import { cx } from '../../lib/misc';
import { plainReason } from '../../lib/reasons';
import { PortSection } from './PortSection';

export const LENGTH_MIN = 20;
export const LENGTH_MAX = 450;
const TITLE = 'How long one ship waits';
const CLASSES = [
  { value: 'cargo', label: 'Cargo' },
  { value: 'tanker', label: 'Tanker' },
] as const satisfies readonly { value: VesselClass; label: string }[];
const FIRST: WaitTimeParams = { vesselClass: 'cargo', lengthM: null };

/** An empty field is null (no length); a number in range is that number; anything else is "invalid". */
export function parseLength(text: string): number | null | 'invalid' {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value < LENGTH_MIN || value > LENGTH_MAX) return 'invalid';
  return value;
}

/** "a cargo ship", "a tanker". */
const oneShip = (kind: string) => (kind === 'tanker' ? 'a tanker' : `a ${kind} ship`);
/** The other class can still have an estimate, so the form stays. */
const onlyThisClass = ({ reason }: WaitUnavailable) => reason.startsWith('too few');

/** The first estimate in a sentence. In the past tense: the day of arrival is over when somebody reads it. */
function lede(wait: WaitTimeResponse | undefined): string {
  const chance = wait?.available ? formatProbability(wait.probability_of_waiting) : null;
  if (!wait?.available || chance === null) return 'The chance that an arriving ship has to wait, and for how long.';
  const day = formatDate(wait.arrival_date)?.replace(/, \d{4}$/, '') ?? 'the day after the data date';
  const typical = formatInteger(wait.typical_wait_if_waiting_hours);
  const { vessel_class: kind } = wait;
  const first = `${kind === 'tanker' ? 'A tanker' : `A ${kind} ship`} arriving on ${day} had a ${chance} chance of having to wait.`;
  return typical === null ? first : `${first} If it did, ${typical} ${typical === '1' ? 'hour' : 'hours'} was typical.`;
}

/** Hours in days from two days up: "3.5 days". */
function inDays(hours: number | null): string | null {
  return isMissing(hours) || hours < 48 ? null : `${formatNumber(hours / 24, 1)} days`;
}

function WaitResult({ wait, portName }: { wait: WaitAvailable; portName: string }) {
  const length = formatLength(wait.length_m);
  const size = length === null ? '' : ` of about ${length}${wait.length_assumed ? ' (a typical size, as none was given)' : ''}`;
  return (
    <>
      <p className="wait-sentence">
        For {oneShip(wait.vessel_class)}
        {size} arriving at {portName} on <DateText iso={wait.arrival_date} />, the day after the data date.
      </p>
      <ul className="wait-figures">
        <Figure as="li" kind="waiting" label="Chance of having to wait" note="Any wait at all">
          <Num waiting value={wait.probability_of_waiting} format={formatProbability} />
        </Figure>
        <Figure as="li" kind="waiting" label="Median wait" note={inDays(wait.wait_hours_p50) ?? 'Over all ships'}>
          <Num waiting value={wait.wait_hours_p50} format={formatInteger} unit="h" />
        </Figure>
        <Figure as="li" kind="waiting" label="90th percentile wait" note={inDays(wait.wait_hours_p90) ?? '1 in 10 waits longer'}>
          <Num waiting value={wait.wait_hours_p90} format={formatInteger} unit="h" />
        </Figure>
      </ul>
      <dl className="wait-facts">
        <div>
          <dt>Typical wait for ships that do wait</dt>
          <dd>
            <Num waiting value={wait.typical_wait_if_waiting_hours} format={formatInteger} unit="h" />
          </dd>
        </div>
        <div>
          <dt>Ships waiting on the data date</dt>
          <dd>
            <Num waiting value={wait.queue_now} />
          </dd>
        </div>
        <div>
          <dt>Based on</dt>
          <dd>{formatInteger(wait.n_history)} past calls</dd>
        </div>
      </dl>
    </>
  );
}

interface WaitFormProps {
  /** Asks for another estimate. */
  onAsk: (params: WaitTimeParams) => void;
  busy: boolean;
}

/** The length is checked when the form is sent, not while somebody types. */
function WaitForm({ onAsk, busy }: WaitFormProps) {
  const [vesselClass, setVesselClass] = useState<VesselClass>('cargo');
  const [length, setLength] = useState('');
  const [wrong, setWrong] = useState(false);
  const id = useId();

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const lengthM = parseLength(length);
    setWrong(lengthM === 'invalid');
    if (lengthM !== 'invalid') onAsk({ vesselClass, lengthM });
  };
  return (
    <form className="wait-form" onSubmit={onSubmit} noValidate aria-label="Waiting-time estimate options">
      <div className="field">
        <span className="field-label" aria-hidden="true">
          Vessel class
        </span>
        <SegmentedControl label="Vessel class" options={CLASSES} value={vesselClass} onChange={setVesselClass} />
      </div>
      <div className="field">
        <label className="field-label" htmlFor={id}>
          Length in metres (optional)
        </label>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="Typical"
          value={length}
          onChange={(e) => setLength(e.target.value)}
          aria-invalid={wrong || undefined}
          aria-describedby={`${id}-hint`}
        />
        <p className={wrong ? 'field-error' : 'field-hint'} id={`${id}-hint`} role={wrong ? 'alert' : undefined}>
          {wrong
            ? `Enter a length from ${LENGTH_MIN} to ${LENGTH_MAX} metres, or leave it empty.`
            : `${LENGTH_MIN} to ${LENGTH_MAX} m. Leave empty for a typical ship of the class.`}
        </p>
      </div>
      <button type="submit" className="button" aria-disabled={busy || undefined}>
        Estimate
      </button>
    </form>
  );
}

/** What one arriving ship can expect, from past calls at the port and its queue on the data date. */
export function WaitTimePanel({ slug, portName }: { slug: string; portName: string }) {
  const [params, setParams] = useState<WaitTimeParams>(FIRST);
  const first = useWaitTime(slug, FIRST);
  const wait = useWaitTime(slug, params);
  const { data } = wait;

  if (first.data?.available === false && !onlyThisClass(first.data)) {
    return (
      <PortSection title={TITLE} lede={lede(undefined)}>
        <Unavailable title="No wait estimate for this port" reason={plainReason(first.data.reason, 'estimate')} />
      </PortSection>
    );
  }
  const busy = wait.isFetching && (wait.isPlaceholderData || !data);
  return (
    <PortSection title={TITLE} lede={lede(first.data)}>
      <div className="wait">
        <div className="wait-head">
          <SectionHeading level={3} size="lead">
            Waiting-time estimate
          </SectionHeading>
          {data ? <DataDate date={data.arrival_date} label="For a ship arriving" /> : null}
        </div>
        <WaitForm onAsk={setParams} busy={busy} />
        <div className={cx('wait-result query-view', busy && data && 'is-refreshing')} aria-live="polite" aria-busy={busy || undefined}>
          {data?.available ? (
            <WaitResult wait={data} portName={portName} />
          ) : data ? (
            <Unavailable
              title={`No wait estimate for ${data.vessel_class === 'tanker' ? 'tankers' : `${data.vessel_class} ships`} at this port`}
              reason={plainReason(data.reason, 'estimate')}
            />
          ) : wait.isPending ? (
            <Loading label="Loading the estimate" />
          ) : (
            <ErrorState error={wait.error} title="The estimate could not be loaded" onRetry={() => void wait.refetch()} />
          )}
        </div>
      </div>
    </PortSection>
  );
}
