# DockWise frontend

Web interface for the DockWise US port-queue monitor: a national overview, a page per
port, side-by-side comparison, flagged days, the grounded advisor and a methods page.
It reads everything from the DockWise API (`/api/v3`) and never computes a figure or a
status itself.

Vite, React 19, TypeScript (strict), React Router, TanStack Query, Leaflet
(react-leaflet) and Recharts. Plain CSS. No UI kit, analytics or trackers, and no request
to any other site: the app serves its own maps (see [Maps](#maps)) and fonts.

**[docs/DESIGN.md](../docs/DESIGN.md)** has the rules of the look, the colour and size
tokens, the shared parts, and where the styles of a page go.

## Run it with the backend

You need Node 22.12 or later and the backend's `uv` environment.

```sh
# 0. Once, from the repository root: a ready-made snapshot, if you have not built one
uv run dockwise demo

# 1. The API, from the repository root (http://127.0.0.1:8000, docs at /docs)
uv run dockwise serve api

# 2. The frontend, in another terminal
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173**. Use `localhost`, not `127.0.0.1`: the browser calls
the API directly, and by default the API's CORS settings allow only
`http://localhost:5173` (and `localhost:3000` / `127.0.0.1:3000`).

### Proxy mode (any port, no CORS)

Set `VITE_API_BASE=/` and the page calls its own origin. `npm run dev` and
`npm run preview` then forward `/api` to `DOCKWISE_API_PROXY`:

```sh
# e.g. the API on 8765 because 8000 is taken
uv run dockwise serve api --port 8765
VITE_API_BASE=/ DOCKWISE_API_PROXY=http://127.0.0.1:8765 npm run dev -- --port 5199
```

### Production build

```sh
npm run build      # type-checks, then writes dist/
npm run preview    # serves dist/ on http://localhost:4173
```

`VITE_*` values are fixed into the bundle at build time. To serve `dist/` from another
origin, either rebuild with `VITE_API_BASE` pointing at the API and add that origin to the
API's `DOCKWISE_CORS_ORIGINS`, or put both behind one origin with `/api` routed to the API
and `VITE_API_BASE=/`. The app uses client-side routes, so the web server must answer
every path with `index.html`. For `npm run preview`, build with `VITE_API_BASE=/` (port
4173 is not in the API's default CORS list).

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload on port 5173 |
| `npm run build` | Type-check, then production build into `dist/` (with source maps) |
| `npm run preview` | Serve the built `dist/` on port 4173 |
| `npm run typecheck` | `tsc --noEmit` for the app and for the Vite/Vitest config |
| `npm test` | Unit, component and route tests (Vitest, Testing Library, jsdom) |
| `npm run test:watch` | Same, in watch mode |
| `npm run test:live` | Contract tests against a running API; needs `DOCKWISE_LIVE_API` |
| `npm run lint` | ESLint (typescript-eslint, React Hooks, jsx-a11y) |

`DOCKWISE_LIVE_API=http://127.0.0.1:8000 npm run test:live` calls every endpoint through
the same client the pages use and checks the payload shapes the UI depends on. Pointed at
the dev server in proxy mode (`DOCKWISE_LIVE_API=http://localhost:5173`), it also checks
the proxy. It asks
the advisor one question, so with an LLM provider configured on the API it makes one model
call. The default provider is offline.

## Environment variables

Put them in `.env.local` (see `.env.example`) or in the environment.

| Variable | Default | Used for |
|---|---|---|
| `VITE_API_BASE` | `http://127.0.0.1:8000` | API origin, without `/api/v3`. `/` (or empty) means the page's own origin |
| `DOCKWISE_API_PROXY` | `http://127.0.0.1:8000` | Where the dev and preview servers forward `/api`. Only matters with `VITE_API_BASE=/` |
| `VITE_TILE_URL` | unset | URL template of map tiles to show in place of the app's own land and coast |
| `VITE_TILE_ATTRIBUTION` | none | Credit for the tiles of `VITE_TILE_URL` (HTML) |
| `VITE_DOCS_BASE` | unset | http(s) base that turns docs paths from `/explain` (e.g. `docs/PLAN.md#…`) into links; unset shows them as text |

## Pages

| Route | Shows | API calls |
|---|---|---|
| `/` | Map coloured and shaped by status, sized by ships waiting; sortable table; region filter (`?region=`) | `/ports`, `/meta` |
| `/ports/:slug` | Status and normal levels; queue history (90 days, 1 year, all); forecast fan chart and table; waiting-time estimator; ships at the last observed hour; recent flagged days; quirk note. Names and aliases redirect to the canonical slug | `/ports/{p}`, `/queue`, `/forecast`, `/wait-time`, `/vessels`, `/anomalies?port=` |
| `/compare?ports=a,b` | 2 to 4 ports: figures side by side and overlaid history | `/compare`, `/ports/{p}/queue`, `/ports` |
| `/alerts` | Flagged days, newest first; filter by port (`?port=`) and start date (`?since=`) | `/anomalies` |
| `/advisor` | Chat with the advisor: provider, grounding check, fallback warning, data date, data lookups | `POST /advisor/chat` |
| `/methods` | Snapshot details, AIS vs BTS validation, model cards, method notes, term lookup | `/meta`, `/validation`, `/models`, `/explain` |

The advisor's conversation id comes from `crypto.randomUUID()` and is kept in
`sessionStorage` with the transcript, so it survives moving between pages but not closing
the tab. **New chat** starts a new id.

## Maps

The land, the coast and the anchorage areas are static files in `public/maps/`, drawn by
Leaflet as SVG shapes in the colours of the theme:

- `us.json`: the national map, about 60 kB compressed.
- `ports/<slug>.json`: the coast, rivers and anchorage areas around one port, at most
  32 kB compressed. It loads when that port's map opens.

`docs/make_maps.py` makes them from public domain sources; its first lines say which, how to
run it, and what is in a file. The map names the sources in its corner, and the terms are in
[DATA_LICENSES.md](../DATA_LICENSES.md). They are for orientation, not for navigation.

In `src/components/maps/`, `<ChartMap>` is the map every page uses. With `port` (a slug) it
shows the surroundings of that port, without it the country. It fills its parent, so nothing
moves when the file arrives. `still` makes it a picture, without zoom and dragging. If a file
is missing, the marks stay on plain water. The panes in `PANES` leave room for a grid between
the land and its coast. `usePortArea(slug, points)` says what the map of a port should show,
and which charted anchorages are in it: an empty list if there are none, `undefined` while
that is not known. The drawing itself is styled in `src/styles/coast.css`.

If a new port gets a page, run the script for it: `--only <slug>`.

## How figures are shown

- **Status comes from the API.** `src/lib/display.ts` only maps `normal`, `elevated` and
  `high` to a label, a colour and a shape. A missing or unknown status is shown as
  "No status", never "Normal". Ports with `monitored: false` show "Not monitored".
- **Colour is never the only cue.** Status: slate circle (normal), amber triangle
  (elevated), red diamond (high), always with the word. The usual green/amber/red fails
  colour-vision checks, so normal is not green. Magenta always means ships waiting and teal
  ships at berth; the ports on the Compare page have four checked colours plus marker
  shapes. Every chart has a legend and a table version.
- **Missing is not zero.** A null figure shows as a dash with its reason in words: beside
  it, under it, or in a note that opens from the dash.
- **Every panel names its data date.** The head of every page gives the snapshot's
  data date and says how old it is. The archive is months old, so pages describe that date,
  not today.
- **Failures never look calm.** Each panel has loading, empty, "not published yet" and
  error states. An error has a dark border, a cross, a plain title and "Error:" for screen
  readers, and it replaces the figures rather than showing an empty map or zeros. It is not
  red, because red is the High status. If a refresh fails, the older figures stay up under one
  bar that says when they were loaded. If the API gives nothing at all, the page shows one
  panel in place of its sections. A render error inside one panel is contained by an error boundary.
- **Light and dark.** The app follows the system setting.
- **Accessible.** Skip link, visible focus, labelled controls, `aria-sort` on table
  headers, keyboard-reachable port markers, a link past the map to the table, 44 px
  buttons, nav links and form fields on phones and touch screens (no target under 24 px),
  and layouts that work from 375 px wide.

## Layout

```
frontend/
├── index.html, vite.config.ts, vitest.config.ts, eslint.config.js, tsconfig*.json
├── .env.example
├── public/               favicon, maps/, the licence of the fonts
└── src/
    ├── main.tsx              entry: QueryClientProvider, styles
    ├── App.tsx, routes.tsx   router; pages other than the overview load lazily
    ├── styles/               index.css imports the rest: tokens, fonts, base, shell,
    │                         components, charts, maps, and one file per page in pages/
    ├── api/
    │   ├── client.ts         the only code that calls the API; typed errors (ApiError kinds)
    │   ├── types.ts          response types, mirroring serving/service.py
    │   ├── queries.ts        one TanStack Query hook per endpoint
    │   ├── queryClient.ts    caching and retry policy
    │   └── errors.ts         wording for each error kind
    ├── lib/
    │   ├── display.ts        status labels, colours, shapes, number and date formatting
    │   ├── chart.ts          gap breaking and ticks for sparse daily series
    │   ├── session.ts        advisor session id and transcript (sessionStorage)
    │   ├── site.ts           pages, sources and section links for the header and the footer
    │   └── misc.ts           page titles, docs links, stable colour slots
    ├── components/
    │   ├── Layout, SiteHeader, FindPort, SiteFooter, PageDate, Wordmark, Icon
    │   ├── Band, Headings (PageHead, SectionHeading), Panel
    │   ├── Num (Num, Missing, Figure, DataDate, DateText), StatusBadge, SegmentedControl,
    │   │   KeyValue, AnomalyList, QueryView, States, RefreshBar, Outage, Term, ErrorBoundary
    │   ├── charts/           QueueChart, ForecastChart, CompareChart, ValidationChart,
    │   │                     PercentileBar, common (legend, tooltip, table)
    │   └── maps/             BaseMap (ChartMap), chart (map files), PortMap, VesselMap and their markers
    ├── pages/                OverviewPage, PortPage (+ port/ panels), ComparePage,
    │                         AlertsPage, AdvisorPage, MethodsPage (+ methodNotes), NotFoundPage
    └── test/                 setup, fixtures (copied from a live API), fetch mock, render helper
```

Tests sit next to the code they cover (`*.test.ts(x)`). `routes.smoke.test.tsx` renders
every route twice: with the current snapshot (forecasts, wait times, flagged days and
model cards not published) and with every output published.
