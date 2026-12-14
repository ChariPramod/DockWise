import { isRecord } from '../api/client';
import { formatNumber } from '../lib/display';
import { Missing } from './Num';

/** "serving_accuracy" → "Serving accuracy". */
export function humanize(key: string): string {
  const text = key.replace(/[_-]+/g, ' ').trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function Scalar({ value }: { value: unknown }) {
  if (value === null || value === undefined) return <Missing />;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return <Missing />;
    return <span className="num">{Number.isInteger(value) ? value.toLocaleString('en-US') : formatNumber(value, 3)}</span>;
  }
  if (typeof value === 'boolean') return <>{value ? 'yes' : 'no'}</>;
  return <>{String(value)}</>;
}

/** A table for a list of records, columns from the union of their keys. */
function RecordTable({ rows, caption }: { rows: Record<string, unknown>[]; caption?: string }) {
  const columns = Array.from(new Set(rows.flatMap((row) => Object.keys(row))));
  return (
    <div className="table-scroll" role="region" aria-label={caption ?? 'Table'} tabIndex={0}>
      <table className="data-table compact">
        {caption ? <caption>{caption}</caption> : null}
        <thead>
          <tr>
            {columns.map((col) => (
              <th key={col} scope="col">
                {humanize(col)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {columns.map((col) => (
                <td key={col} className={typeof row[col] === 'number' ? 'num-cell' : undefined}>
                  <ValueView value={row[col]} depth={3} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Renders any JSON value readably: scalars as text, lists of records as tables, objects as
 * definition lists. Used for model cards and accuracy reports, whose fields are not fixed.
 */
export function ValueView({ value, depth = 0, caption }: { value: unknown; depth?: number; caption?: string }) {
  if (Array.isArray(value)) {
    if (value.length === 0) return <span className="muted">none</span>;
    if (value.every(isRecord) && depth < 3) return <RecordTable rows={value} caption={caption} />;
    if (value.every((v) => !isRecord(v) && !Array.isArray(v))) {
      return (
        <ul className="plain-list">
          {value.map((v, i) => (
            <li key={i}>
              <Scalar value={v} />
            </li>
          ))}
        </ul>
      );
    }
    return <code className="json">{JSON.stringify(value)}</code>;
  }
  if (isRecord(value)) {
    if (depth >= 3) return <code className="json">{JSON.stringify(value)}</code>;
    const entries = Object.entries(value);
    if (entries.length === 0) return <span className="muted">none</span>;
    return (
      <dl className="kv">
        {entries.map(([key, v]) => (
          <div key={key} className="kv-row">
            <dt>{humanize(key)}</dt>
            <dd>
              <ValueView value={v} depth={depth + 1} caption={humanize(key)} />
            </dd>
          </div>
        ))}
      </dl>
    );
  }
  return <Scalar value={value} />;
}
