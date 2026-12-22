# Design: Chart Room

How the web interface looks, and where its styles live. The look comes from printed
nautical charts. NOAA's charts outline anchorages in magenta, and DockWise counts ships at
anchor, so magenta is the one signature colour and it means one thing.

The code is in `frontend/src/`: colours and sizes in `styles/tokens.css`, status and series
colours for charts in `lib/display.ts`, shared parts in `components/`.

The drawings are in [design/HANDOFF.md](design/HANDOFF.md): every page at 1440 and 390 px,
with sizes, words, states and the API field behind each figure. Where the drawings and this
file differ, this file says what the app does. One difference is on purpose: the search has
no slash key, because a single-key shortcut that cannot be turned off fails WCAG 2.1.4.

## Rules

1. **Magenta means waiting**, teal means at berth. Neither is ever a button, a link or
   decoration. The mark beside the name DockWise is the only exception.
2. **Status is a shape and a word**: slate circle Normal, amber triangle Elevated, red
   diamond High. Never colour alone. The level comes from the API, never from the page.
3. **Red and amber belong to the status.** An error, a warning or a failed check is told by
   its border, its mark and its words.
4. **Navy on light and buff on dark is for what can be pressed.** One filled button per
   group. An arrow leads to another page, a chevron opens something in place.
5. **Water leans, land stands.** Figures of waiting ships and names of water are italic,
   everything else is upright.
6. **Buff land and pale blue water** are only used in maps.
7. **A missing figure is a dash with its reason**, never 0. Every group of figures has its
   data date beside it. The data is an archive, so never write "live", "now" or "today".
8. **Charts** have 2 px lines, hairlines for the grid, one vertical axis that starts at 0,
   a legend for two or more series, text in ink colours, and the same figures as a table.
9. **Corners are 2, 3 or 4 px.** Only the round marks are round. Tables and tools stand on
   the page without a box; the only box with a shadow is `.slab`.
10. **No em dashes** and no arrow characters in the text. Arrows are icons.

## Light, dark and bands

The app follows the system setting. Every colour token is a `light-dark()` pair, so no page
needs a rule of its own for dark mode. `data-band="dark"` or `data-band="light"` on an element
fixes the scheme for all it holds.

A page is a stack of bands as wide as the window. The header and the page head are always
dark, and so is the footer of the overview. Every other band sets nothing and follows the
reader. Where two bands may have the same colour, draw a hairline between them
(`line` on `<Band>`).

Colours in SVG, charts and markers are the CSS variables too, by way of `lib/display.ts`. For
a tint use a token, an opacity or `color-mix()`; there is no hex value to add a suffix to.

## Tokens

| Group | Names | For |
|---|---|---|
| Surfaces | `--page`, `--surface`, `--surface-2`, `--surface-lift` | The page; sheets and fields; notes; pop-ups and chart readouts |
| Text | `--ink`, `--ink-2` | Text; quieter text on light and on dark |
| | `--ink-soft` | Only the second sentence at the top of the overview |
| Lines | `--line`, `--line-card`, `--line-control`, `--line-readout`, `--rail` | Hairlines; edge of a sheet; edge of a button or field; edge of a readout; the ruled margins |
| Actions | `--accent`, `--accent-ink`, `--accent-hover`, `--focus` | Filled buttons and all links; the text on them; pressed; the focus ring. `--link` is in the theme but not in use |
| Counts | `--waiting`, `--waiting-text`, `--berth`, `--interval` | Marks and lines of waiting ships; the same as text; ships at berth (with a 1 px `--ink` outline on a map); the forecast interval |
| Status | `--status-normal`, `--status-elevated`, `--status-high` | Marks only |
| | `--status-elevated-text`, `--status-high-text` | The words |
| | `--zone-normal`, `--zone-elevated`, `--zone-high` | The zones of the percentile bar |
| Ports | `--port-1` to `--port-4` | The ports of the Compare page, always with their marker shape |
| Charts | `--chart-grid`, `--chart-axis`, `--chart-pointer`, `--chart-official`, `--chart-observed` | Chart parts that are not a count |
| Maps | `--water`, `--land`, `--coast`, `--graticule`, `--anchorage-tint` | Maps only |
| Washes | `--wash-row`, `--wash-hover`, `--wash-bar`, `--wash-track`, `--wash-button`, `--wash-question` | Tints of the ink from 4% to 9%: hover, tracks, quiet fills |
| Type | `--font`, `--mono` | Public Sans; IBM Plex Mono for port codes, coordinates, dates in labels and model names |
| | `--text-page`, `--text-h1`, `--text-section`, `--text-h3`, `--text-panel` | Titles: a port's name, a page, a section, a section of a tool page, a sheet |
| | `--text-body`, `--text-base`, `--text-item`, `--text-sm`, `--text-ui`, `--text-xs`, `--text-2xs` | Text from 18 to 11 px. The body text is `--text-sm`, labels and notes are `--text-ui` |
| | `--figure-sm`, `--figure-row`, `--figure-md`, `--figure-lg`, `--figure-xl` | Figures, the same size at every width |
| Space | `--margin`, `--cell`, `--section`, `--seam` | Side margin; padding of a column; space above and below a section; how far a `.slab` reaches over the band above |
| | `--gutter`, `--inset` | Set in `shell.css`: from the window to the ruled margin, and from there to the text |
| Shape | `--radius-sm`, `--radius-md`, `--radius` | 2, 3 and 4 px |
| Motion | `--hover` | Every transition. It is 0 for readers who ask for less motion |

A new colour or size goes into `tokens.css` with a comment, not into a page.

## Layout

From 1024 px up, every band has a ruled line at both margins, with a tick every 36 px and a
longer one every fifth. Text starts one `--inset` inside it: put it in `.inset`
or in `.split` with `.split-side` (a quarter) and `.split-main` (three quarters). A band whose
heading has the quarter to itself also gets a ruled line between the two: add `.split-ruled`.
Below 1024 px there is one column and no ruled lines.

| Width | Changes |
|---|---|
| under 1024 px | one column, 24 px side margin, no ruled lines |
| under 960 px | the navigation opens from a button |
| under 768 px | larger page titles, 46 px fields, 44 px buttons, the port search opens from a button |
| under 390 px | 16 px side margin |

## Shared parts

| Part | Use |
|---|---|
| `<Band tone space rails line as>` | A strip as wide as the window |
| `<PageHead title lede eyebrow aside size backdrop>` | The dark band that opens a page, with its only `h1`. `size="lg"` for a port's name. `backdrop` lies behind it all |
| `<DepthDrawing scale without>` | Depth lines and soundings behind a page head, of no real place. `scale` is 1.4 behind the name of a port. `without` leaves out soundings that would run into text, as "x,y" |
| `<SectionHeading level size tick lede>` | A heading with the thick mark on the ruled line. `level` is its rank, `size` its look (`h1`, `h2`, `h3`, `lead`) |
| `.slab`, `.slab-seam` | The white sheet, and the class that pulls it over the band above |
| `<Num value format unit waiting missing>` | A figure, or its dash when the API sent `null`. `waiting` for waiting ships |
| `<Missing reason inline>` | The drawn dash. `inline` writes the reason beside it. Without it only screen readers get the reason, so write it as the note of the figure |
| `<NoFigure title text to>` | The dash in a table, where there is no room for the reason: it opens a note |
| `<Term title text to>` | A word that opens a short note under it. The first use in a section only, never in a heading, a button or a link |
| `<Figure label note kind size>` | A large figure with its label. `kind="waiting"` or `"berth"` adds the key |
| `<DataDate date label>` | The data date in small capitals, for a panel, a table or a chart |
| `<PageDate>` | The data date for the head of a page, with the age of the archive: "Archive, 83 days old". Once on every page. It has its own loading and error states |
| `<DateText iso weekday long>` | A date in a sentence or a table |
| `<StatusBadge status monitored size note>` | Shape, word and an optional note |
| `<PercentileBar waiting normal size>` | A queue against its own past year. `size="inline"` for a table row |
| `<ThresholdBar peak threshold>` | How far a flagged period went over its port's own limit: `observed` and `expected` of an anomaly. A picture only, so write both figures beside it. Not for kinds other than `queue_above_95th_percentile` (`hasThreshold(period)`), which have no threshold |
| `<FlaggedPeriod period lead to>` | One flagged period with its parts under each other. `lead` is `port` (default) or `dates`, for a page about one port. `to` makes the whole block a link. In a list: `<ol className="flagged-list">` |
| `<PeriodDates period>`, `periodNote(period)` | "Sep 28 to 29, 2026" and "2 days, peak on Sep 28", for a table of flagged periods |
| `<Fold label level>` | A row that opens in place, for text that stands open on a wide page and would be long on a phone. Render it only there: `useMediaQuery(PHONE)` |
| `<ChartLegend items>`, `<LegendKey item>` | The keys of a chart or map: `line`, `points`, `band`, `dot`, `square`, `ring`, `anchorage`, `guide` |
| `<TooltipBox>`, `<TooltipRow>` | The readout of a chart |
| `<DataTableDisclosure>` | "Show the figures as a table" |
| `<ChartFrame title level date dateLabel control legend note table busy>` | Around every chart, see [Charts](#charts) |
| `<ChartTable label note wide>`, `<ChartLoading label>` | The figures of a chart, and what stands in its place while they load |
| `.button`, `-secondary`, `-outline`, `-ghost`, `-sm`, `-lg` | Buttons, and links that look like one. The plain class is the filled one |
| `.arrow-link`, `-sm`, `-lg` | A link that leads on: the words, then `<Icon name="arrow-right">` |
| `<SegmentedControl options value size>` | Two to six choices, as wide as the page on a phone |
| `.field`, `.field-label`, `.field-hint`, `.field-error`, `.filter-row` | Form fields |
| `.table-scroll`, `.data-table`, `.compact`, `.num-cell`, `.sticky-first`, `.is-selected` | Tables |
| `<Loading>`, `<ErrorState>`, `<Unavailable>`, `<EmptyState>`, `<RefreshBar>`, `<Outage>` | The states, see [States](#states). `<QueryView>` picks the right one for a request |
| `<ErrorNotice>`, `<Callout>` | A failure that did not come from a request; a note that belongs with the figures |
| `<FindPort onOpen>` | "Find a port" in the header: a field with its list, on a phone a button with a dialog. Its parts are in `components/find/`, the matching rules in `matchPorts.ts`. It has no key of its own, because a single-key shortcut that cannot be turned off fails WCAG 2.1.4 |
| `<Icon name size>` | Line icons. Decoration only: the words beside it say what it means |

The header and the footer come from `Layout.tsx`. Their links, and the ids
of the sections on the Methods page that the footer leads to, are in `lib/site.ts`.

## States

A failed request says nothing about a port, so an error never looks like an empty list or a
zero.

| Situation | Shows |
|---|---|
| The first load | `<Loading label>`: words in the middle of an area that has its final height. No grey shapes, zeros or dashes. After 8 seconds a second line says that it takes longer than usual |
| `/meta` and the main request of the page failed, nothing from before | `useOutage(mainQuery)` and `<Outage>`: the head of the page and one panel, and no section |
| One request failed, others worked | `<ErrorState title error onRetry>` in the place of that section. The title says what is missing: "The forecast could not be loaded", never "No forecast" |
| A refresh failed | The older figures stay, and one `<RefreshBar>` above the first of them says when they were loaded |
| A choice of another range or port loads | The older figures at half opacity |
| The field is `null` | `<Missing>` or `<NoFigure>` with the reason. Never 0, never an empty place |
| `available` is false | `<Unavailable title reason>`, a dashed box. `plainReason()` in `lib/reasons.ts` puts the known reasons in plain words |
| The list is empty | `<EmptyState title>`, a box with "0" |

None of them is red or amber. Those colours are for the status of a port.

## Charts

A chart stands in a `<ChartFrame>`, from `components/charts/ChartFrame.tsx`. The frame has no
data of its own. From top to bottom, and what is left out takes no room:

| Prop | Holds |
|---|---|
| `title`, `level` | What the chart shows and for which window: "Houston queue, past 90 days". An `h3`, unless `level` says 2 or 4 |
| `date`, `dateLabel` | The data date under the title. Leave `date` out while it is not known |
| `control` | One or two `<SegmentedControl size="sm">`: right of the title, on a phone under it |
| `legend` | A `<ChartLegend>` |
| `children` | The chart. While it loads a `<ChartLoading label="Loading the queue history">`, and after a failure an `<ErrorState>`, so the title and the control stay |
| `note` | One or two sentences, at most 620 px wide |
| `table` | A `<ChartTable label note>` with `<thead>` and `<tbody>`, newest day first. It opens from "Show the figures as a table" and shows seven rows of all of them. `wide` for more than three columns |
| `busy` | Figures of an earlier choice are still on screen: the chart is dimmed |

The four charts bring their own frame:

| Chart | Props |
|---|---|
| `<ValidationChart>` | `port` names the place in the title ("Savannah", "All US ports") and `points` are its entries of `/validation`. `period="held-out"` keeps the dates from 2024 on that set no counting rule, the default `"all"` draws every date and marks where they begin. `note` is the sentence under the chart, `title` and `level` replace the title and its rank, `frame={false}` leaves the drawing and its legend only |
| `<QueueChart>` | `data` is the answer of `/ports/{port}/queue`. `title` names the port and the window |
| `<ForecastChart>` | `forecast` is the answer of `/ports/{port}/forecast` with `available: true`, and `observed` the ships waiting on the data date |
| `<CompareChart>` | `series` has two to four ports with `key`, `label`, `points` and a `slot` from 0 to 3, which sets the colour and the marker. `measure` is `waiting` or `at_berth`, `start` and `end` the window |

All four also take `level`, `control` and `busy`. They are drawn as SVG with the parts in
`Plot.tsx`: `usePlotBox` measures the place, `<Plot>` draws the axes and lets a reader pick a
day, `<PlotLine>` draws a series and stops where days are missing. A new chart needs:

- a `name` that says what, where and when, and `words(i)`, the figures of one day as a sentence.
  The arrow keys, Home and End read it to screen readers. Moving the mouse announces nothing.
- no labels in the plot under 560 px of width (`box.compact`): the legend has the figures there.
- a dot only where a day stands alone or the days were sampled, never one on every day.

## Maps

The page of a port has it all in one part: `<VesselMap vessels port portName at hour>` is the
chart with its ships, key, footnotes and the card of a ship. The overview has another:
`<PortMap ports region refit tableId>` is the national map with its marks, names, key, notes and
the card of a port. A new `refit` brings the view back after the reader has moved it.

A map is a `<ChartMap bounds port padding still>` from `components/maps/BaseMap.tsx`, and fills
its parent. `land={false}` leaves its land out, for a map that has its own, and `onMoved` tells
when the reader has moved it away from `bounds`. Everything on it is a child of it, from back to
front: water, anchorages, land, grid, coast, names, marks, cards. Below 490 px of map width
(`SMALL_MAP`) the parts turn small by themselves.

| Part | Use |
|---|---|
| `<PortMarks ports first taken open onPick marks>` | The ports of the national map, as buttons, and their names. `taken` lists the parts of the map with a note on them, where no name may stand |
| `<ShipMarks vessels size onOpen open>` | The ships of one port: magenta dots wait, teal squares are at berth, grey rings are idle. See below |
| `<PlaceNames names>` | Names of places and waters, with their positions in `places.ts`: `PLACES.houston.names`, and `PLACES.houston.bounds` for the area. They were set by hand, so that they cover no ships |
| `<PortName port name at ships>` | The name of a port without such a list. It looks for a free place around the port |
| `<Graticule>` | Lines of latitude and longitude. Not on a small map |
| `<ScaleBar marks part>` | 1 to 20 nautical miles, lower right; upper right on a small map. On the left side where it would lie on one of the `marks`. It stays under a quarter of the width, or under `part` of it |
| `<ZoomButtons map below>` | Plus and minus. After the `<ChartMap>`, in its frame, they take the upper right corner of the map; with `below` they are part of the row under a small one. The national map has none on a phone |
| `<ShipLegend vessels anchorage hour>` | The key of a map of ships, with their counts and the hour. It stands under the map |
| `<EdgeScale map>` | Degrees outside the frame. It stands beside the `<ChartMap>`, not in it |
| `<MapCard at ring title onClose>` | What a mark says when it is open: a card beside the mark, with a pointer to it. `at` is the position, `ring` the radius of the ring around the mark. It closes on Escape, on a press elsewhere and when the map moves |
| `<DockedCard title onClose>` | The same card in the page, under a map that is too narrow for it |

`<ShipMarks>` takes:

| Prop | Holds |
|---|---|
| `vessels` | `items` of `/ports/{port}/vessels`. Ships without a position are left out |
| `size` | `md` or `sm`. Without it the width of the map decides |
| `onOpen` | Makes the marks open. Called with the ship nearest to a press, or `null` for a press beside them all. Without it the marks are a picture |
| `open` | The ship that is open. It gets a ring |

The marks follow the band around them, so they need nothing for a dark one. They are no stops
for the keyboard and say nothing to a screen reader: give the map a label with the counts
(`shipMapLabel`), and where they open also a list of the ships. A card never shows the name or
the number of a ship.

## Where styles go

`styles/index.css` imports everything, in this order:

| File | Holds |
|---|---|
| `tokens.css` | Names and values, bands |
| `fonts.css` | The font files the app serves |
| `base.css` | Plain elements, focus, helpers |
| `states.css` | Loading, empty, not available, failed, and the note of a word |
| `shell.css` | Header, bands, page head, headings, footer |
| `components.css` | Shared parts |
| `find-port.css` | The port search of the header |
| `charts.css`, `maps.css` | Charts and maps. `coast.css` draws the land and comes with the map component |
| `pages/<page>.css` | What only that page uses |

A rule moves from a page's file to `components.css` once a second page needs it.

## Checked colours

Text on the page colour: ink 16.4, quiet text 5.8 and waiting text 6.0 to 1 on light; 16.0,
7.1 and 9.8 on dark. The status marks, the waiting and berth colours and the four ports stay
apart under simulated red and green colour blindness, in both schemes. The distances are in
the comment at the top of `lib/display.ts`. Amber is only 2.7 to 1 on the light page and red
3.5 to 1 on the dark one, so they are marks that always come with their word. If you change
one of these values, check it again.
