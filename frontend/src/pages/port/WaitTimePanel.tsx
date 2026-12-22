import { useId, useState, type FormEvent } from 'react';
import type { WaitTimeParams } from '../../api/client';
import { useWaitTime } from '../../api/queries';
import type { VesselClass, WaitAvailable } from '../../api/types';
import { DateText, Num } from '../../components/Num';
import { Panel } from '../../components/Panel';
import { QueryView } from '../../components/QueryView';
import { Unavailable } from '../../components/States';
import { formatCount, formatHours, formatLength, formatProbability } from '../../lib/display';

export const LENGTH_MIN = 20;
export const LENGTH_MAX = 450;

/** "" → null (no length); a number in range → that number; anything else → "invalid". */
export function parseLength(text: string): number | null | 'invalid' {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value < LENGTH_MIN || value > LENGTH_MAX) return 'invalid';
  return value;
}

function WaitResult({ wait, portName }: { wait: WaitAvailable; portName: string }) {
  const size = wait.length_m ? ` of about ${formatLength(wait.length_m)}${wait.length_assumed ? ' (a typical size, as none was given)' : ''}` : '';
  return (
    <div className="wait-result">
      <p className="summary-line">
        For a {wait.vessel_class} ship{size} arriving at {portName} on <DateText iso={wait.arrival_date} /> (the day after the
        data date, <DateText iso={wait.as_of} />):
      </p>
      <ul className="stat-tiles" aria-label="Waiting-time estimate">
        <li className="stat-tile">
          <span className="stat-label">Chance of having to wait</span>
          <span className="stat-value">
            <Num value={wait.probability_of_waiting} format={formatProbability} />
          </span>
        </li>
        <li className="stat-tile">
          <span className="stat-label">Median wait</span>
          <span className="stat-value">
            <Num value={wait.wait_hours_p50} format={formatHours} />
          </span>
        </li>
        <li className="stat-tile">
          <span className="stat-label">90th percentile wait</span>
          <span className="stat-value">
            <Num value={wait.wait_hours_p90} format={formatHours} />
          </span>
        </li>
      </ul>
      <dl className="facts">
        <div>
          <dt>Typical wait for ships that do wait</dt>
          <dd>
            <Num value={wait.typical_wait_if_waiting_hours} format={formatHours} />
          </dd>
        </div>
        <div>
          <dt>Based on</dt>
          <dd>
            {wait.n_history.toLocaleString('en-US')} past calls ({wait.basis})
          </dd>
        </div>
        <div>
          <dt>Ships waiting on the data date</dt>
          <dd>
            <Num value={wait.queue_now} format={formatCount} />
          </dd>
        </div>
      </dl>
    </div>
  );
}

/** Shown if a payload for a port that is not monitored carries an estimate anyway. */
const NOT_MONITORED = 'this port is not monitored';

export function WaitTimePanel({ slug, portName, monitored = true }: { slug: string; portName: string; monitored?: boolean }) {
  const [params, setParams] = useState<WaitTimeParams>({ vesselClass: 'cargo', lengthM: null });
  const [vesselClass, setVesselClass] = useState<VesselClass>('cargo');
  const [length, setLength] = useState('');
  const [error, setError] = useState<string | null>(null);
  const wait = useWaitTime(slug, params);
  const ids = { length: useId(), hint: useId(), error: useId(), legend: useId() };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = parseLength(length);
    if (parsed === 'invalid') {
      setError(`Enter a length from ${LENGTH_MIN} to ${LENGTH_MAX} metres, or leave it empty.`);
      return;
    }
    setError(null);
    setParams({ vesselClass, lengthM: parsed });
  };

  return (
    <Panel title="Waiting-time estimate" dataDate={wait.data?.arrival_date} dataDateLabel="For a ship arriving">
      <form className="wait-form" onSubmit={onSubmit} noValidate aria-label="Waiting-time estimate options">
        <fieldset className="field">
          <legend className="field-label" id={ids.legend}>
            Vessel class
          </legend>
          <div className="radio-row">
            {(['cargo', 'tanker'] as const).map((value) => (
              <label key={value} className="radio">
                <input
                  type="radio"
                  name={`vessel-class-${slug}`}
                  value={value}
                  checked={vesselClass === value}
                  onChange={() => setVesselClass(value)}
                />
                {value === 'cargo' ? 'Cargo' : 'Tanker'}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="field">
          <label className="field-label" htmlFor={ids.length}>
            Length in metres (optional)
          </label>
          <input
            id={ids.length}
            type="number"
            inputMode="numeric"
            min={LENGTH_MIN}
            max={LENGTH_MAX}
            step={1}
            value={length}
            onChange={(e) => setLength(e.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${ids.error} ${ids.hint}` : ids.hint}
          />
          <p className="field-hint" id={ids.hint}>
            {LENGTH_MIN} to {LENGTH_MAX} m. Leave empty for a typical ship of the class.
          </p>
          {error ? (
            <p className="field-error" id={ids.error} role="alert">
              {error}
            </p>
          ) : null}
        </div>
        <button type="submit" className="button">
          Estimate
        </button>
      </form>
      <QueryView query={wait} loadingLabel="Loading the estimate" errorTitle="The estimate could not be loaded">
        {(w) =>
          // Never an estimate for a port that is not monitored, whatever the payload says.
          w.available && monitored ? (
            <WaitResult wait={w} portName={portName} />
          ) : (
            // For a port that is not monitored the API's reason says why; no estimate is to come.
            <Unavailable title="No waiting-time estimate" reason={w.available ? NOT_MONITORED : w.reason}>
              {monitored ? (
                <p className="state-hint">
                  Once published, the estimate gives the chance of waiting and the median and 90th-percentile hours for a ship arriving
                  the day after the data date.
                </p>
              ) : null}
            </Unavailable>
          )
        }
      </QueryView>
    </Panel>
  );
}
