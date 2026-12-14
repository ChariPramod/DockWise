/** The glossary topics the Methods page shows, grouped, and what to ask /explain for each. */

export interface Topic {
  /** Glossary entry the note should show. */
  key: string;
  /** What to ask /explain for it. */
  query: string;
}

export const NOTE_GROUPS: { title: string; topics: Topic[] }[] = [
  {
    title: 'What the figures mean',
    topics: [
      { key: 'waiting', query: 'Ships waiting' },
      { key: 'at_berth', query: 'Ships at berth' },
      { key: 'wait_hours', query: 'Waiting time' },
      { key: 'status', query: 'Status levels' },
      { key: 'normal', query: 'Normal level' },
      { key: 'monitored', query: 'Monitored ports' },
      { key: 'vessel_class', query: 'Cargo ships and tankers' },
    ],
  },
  {
    title: 'Where the data comes from',
    topics: [
      { key: 'sources', query: 'Data sources' },
      { key: 'ais', query: 'AIS' },
      { key: 'freshness', query: 'How current the data is' },
      { key: 'anchorage', query: 'Anchorage areas' },
      { key: 'attribution', query: 'Which port a waiting ship belongs to' },
      { key: 'bts', query: 'BTS awaiting-berth series' },
      { key: 'portwatch', query: 'IMF PortWatch' },
    ],
  },
  {
    title: 'Models and checks',
    topics: [
      { key: 'forecast_method', query: 'How forecasts are made' },
      { key: 'wait_method', query: 'How waiting-time estimates are made' },
      { key: 'anomaly_method', query: 'How unusual events are flagged' },
      { key: 'validation', query: 'How well the counts match official data' },
      { key: 'limitations', query: 'Known limitations' },
    ],
  },
];
