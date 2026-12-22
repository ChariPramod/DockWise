# DockWise frontend

Web interface for the DockWise US port-queue monitor: a national overview, a page per
port, side-by-side comparison, flagged days, the grounded advisor and a methods page.
It reads everything from the DockWise API (`/api/v3`) and never computes a figure or a
status itself.

Vite, React 19, TypeScript (strict), React Router, TanStack Query, Leaflet
(react-leaflet) and Recharts. Plain CSS in one stylesheet. No UI kit, analytics, trackers
or external fonts. The only third-party requests are map tiles (USGS National Map, no key
needed, credited on the map).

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
| `VITE_TILE_URL` | USGS National Map | Map tile URL template |
| `VITE_TILE_ATTRIBUTION` | none | Credit for the tiles of `VITE_TILE_URL` (HTML). The default tiles carry their own |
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

## How figures are shown

- **Status comes from the API.** `src/lib/display.ts` only maps `normal`, `elevated` and
  `high` to a label, a colour and a shape. A missing or unknown status is shown as
  "No status", never "Normal". Ports with `monitored: false` show "Not monitored".
- **Colour is never the only cue.** Status: blue circle (normal), amber triangle
  (elevated), red diamond (high), always with the word. The usual green/amber/red fails
  colour-vision checks (red vs green ΔE 4.0 under deuteranopia); these three are at least
  19 apart. Chart series use four validated categorical colours plus marker shapes, and
  never reuse a status colour. Every chart has a legend and a table version.
- **Missing is not zero.** A null figure shows as a dash, with "Not available: reason"
  for screen readers and on hover.
- **Every panel names its data date.** The banner gives the snapshot's data date and how
  old it is. The archive is months old, so pages describe that date, not today.
- **Failures never look calm.** Each panel has loading, empty, "not published yet" and
  error states. An error is red, with a warning sign, a plain title and "Error:" for
  screen readers, and it replaces the figures rather than showing an empty map or zeros. If a refresh fails, the older figures stay up with a
  warning. A render error inside one panel is contained by an error boundary.
- **Accessible.** Skip link, visible focus, labelled controls, `aria-sort` on table
  headers, keyboard-reachable port markers, a link past the map to the table, 44 px
  buttons, nav links and form fields (no target under 24 px), and layouts that work from
  375 px wide.

## Layout

```
frontend/
├── index.html, vite.config.ts, vitest.config.ts, eslint.config.js, tsconfig*.json
├── .env.example
├── public/favicon.svg
└── src/
    ├── main.tsx              entry: QueryClientProvider, styles
    ├── App.tsx, routes.tsx   router; pages other than the overview load lazily
    ├── styles.css            the one stylesheet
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
    │   └── misc.ts           page titles, docs links, stable colour slots
    ├── components/
    │   ├── Layout, DataDateBanner, Panel, QueryView, States, ErrorBoundary, Num,
    │   │   StatusBadge, SegmentedControl, KeyValue, AnomalyList
    │   ├── charts/           QueueChart, ForecastChart, CompareChart, ValidationChart, common
    │   └── maps/             BaseMap, PortMap, VesselMap, markers
    ├── pages/                OverviewPage, PortPage (+ port/ panels), ComparePage,
    │                         AlertsPage, AdvisorPage, MethodsPage (+ methodNotes), NotFoundPage
    └── test/                 setup, fixtures (copied from a live API), fetch mock, render helper
```

Tests sit next to the code they cover (`*.test.ts(x)`). `routes.smoke.test.tsx` renders
every route twice: with the current snapshot (forecasts, wait times, flagged days and
model cards not published) and with every output published.
