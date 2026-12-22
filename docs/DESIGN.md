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
longer one every fifth. Text starts one `--inset` inside it: put it in a `<Panel>`, in `.inset`,
or in `.split` with `.split-side` (a quarter) and `.split-main` (three quarters). Below 1024 px
there is one column and no ruled lines.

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
| `<PageHead title lede eyebrow aside size>` | The dark band that opens a page, with its only `h1`. `size="lg"` for a port's name |
| `<SectionHeading level size tick lede>` | A heading with the thick mark on the ruled line. `level` is its rank, `size` its look (`h1`, `h2`, `h3`, `lead`) |
| `<Panel title dataDate actions description id>` | A section of a tool page: heading, data date, hairline to the next one. It keeps a rendering error to itself |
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
| `<StatusLegend>` | The three levels, with or without their rules |
| `<PercentileBar waiting normal size>` | A queue against its own past year. `size="inline"` for a table row |
| `<ChartLegend items>`, `<LegendKey item>` | The keys of a chart or map: `line`, `band`, `dot`, `square`, `ring`, `anchorage`, `guide` |
| `<TooltipBox>`, `<TooltipRow>` | The readout of a chart |
| `<DataTableDisclosure>` | "Show the figures as a table" |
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
