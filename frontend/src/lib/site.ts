/** The site's pages and outside sources, as the header and the footer list them. */

export const PAGES = [
  { to: '/', label: 'Overview' },
  { to: '/compare', label: 'Compare' },
  { to: '/alerts', label: 'Alerts' },
  { to: '/advisor', label: 'Advisor' },
  { to: '/methods', label: 'Methods' },
] as const;

/** Links come from DATA_LICENSES.md. A source that has no page of its own there is plain text. */
export const SOURCES: readonly { label: string; href?: string }[] = [
  { label: 'NOAA AIS archive', href: 'https://hub.marinecadastre.gov/pages/vesseltraffic' },
  { label: 'NOAA charted anchorages' },
  { label: 'USACE port facilities' },
  { label: 'IMF PortWatch', href: 'https://portwatch.imf.org/' },
  { label: 'BTS freight indicators', href: 'https://data.bts.gov/d/y5ut-ibwt' },
];

/** Ids on the Methods page. The footer links to them, so each one must stay on that page. */
export const METHOD_SECTIONS = {
  waiting: 'waiting',
  validation: 'validation',
  models: 'models',
  limitations: 'limitations',
} as const;
