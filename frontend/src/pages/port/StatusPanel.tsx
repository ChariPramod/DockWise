import type { PortStatusResponse } from '../../api/types';
import { Num } from '../../components/Num';
import { Panel } from '../../components/Panel';
import { StatusBadge } from '../../components/StatusBadge';
import { formatPercentChange, formatSigned, MISSING_REASON, statusMeta } from '../../lib/display';

export function StatusPanel({ port }: { port: PortStatusResponse }) {
  const meta = statusMeta(port.status, port.monitored);
  const n = port.normal;
  return (
    <Panel title="On the data date" dataDate={port.date}>
      <ul className="stat-tiles" aria-label="Figures on the data date">
        <li className="stat-tile">
          <span className="stat-label">Ships waiting</span>
          <span className="stat-value">
            <Num value={port.waiting} missing={MISSING_REASON.waiting} />
          </span>
          <span className="stat-sub">daily average</span>
        </li>
        <li className="stat-tile">
          <span className="stat-label">At berth</span>
          <span className="stat-value">
            <Num value={port.at_berth} missing={MISSING_REASON.waiting} />
          </span>
          <span className="stat-sub">daily average</span>
        </li>
        <li className="stat-tile">
          <span className="stat-label">Status</span>
          <span className="stat-value">
            <StatusBadge status={port.status} monitored={port.monitored} large />
          </span>
          <span className="stat-sub">against this port's previous year</span>
        </li>
      </ul>
      <p className="status-explainer">{meta.description}</p>

      <dl className="facts">
        <div>
          <dt>7-day average waiting</dt>
          <dd>
            <Num value={port.waiting_7d_avg} />
          </dd>
        </div>
        <div>
          <dt>Change vs prior 7 days</dt>
          <dd>
            <Num value={port.change_vs_prior_7d} format={formatSigned} missing={MISSING_REASON.change} />
          </dd>
        </div>
        <div>
          <dt>Compared with the normal mean</dt>
          <dd>
            <Num value={port.vs_normal_pct} format={formatPercentChange} missing={MISSING_REASON.vsNormal} />
          </dd>
        </div>
      </dl>

      <div className="table-scroll" role="region" aria-label="Normal levels" tabIndex={0}>
        <table className="data-table compact">
          <caption>Normal levels: ships waiting per day over the {n.window_days} days up to the data date.</caption>
          <thead>
            <tr>
              <th scope="col" className="num-cell">Median</th>
              <th scope="col" className="num-cell">75th percentile</th>
              <th scope="col" className="num-cell">90th percentile</th>
              <th scope="col" className="num-cell">Mean</th>
              <th scope="col" className="num-cell">Mean at berth</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="num-cell">
                <Num value={n.waiting_median} />
              </td>
              <td className="num-cell">
                <Num value={n.waiting_p75} />
              </td>
              <td className="num-cell">
                <Num value={n.waiting_p90} />
              </td>
              <td className="num-cell">
                <Num value={n.waiting_mean} />
              </td>
              <td className="num-cell">
                <Num value={n.at_berth_mean} />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
