# DockWise design handoff: Chart Room

This file says how to build the Chart Room design for DockWise. It gives the order of the parts on each page, their sizes, what can be pressed, and the API field behind every figure.

The drawings use real data. The data date is September 30, 2026, the last day in the archive when they were made.

## How to read it

- "1440" is the desktop layout and "390" the phone layout. Sizes are in px at a 16px root.
- `--name` is a token of the theme. All of them are in "Additions to the theme" or in the theme file.
- "Proposal" marks something that is described but not drawn. Change it if the code shows a better way.
- Text in quotation marks is the wording on the page.

## Contents

- [Foundations and shell](#foundations-and-shell)
- [Overview](#overview)
- [Port page](#port-page)
- [Compare](#compare)
- [Alerts](#alerts)
- [Advisor](#advisor)
- [Methods](#methods)
- [Phone layout: Compare, Alerts, Advisor, Methods](#phone-layout-compare-alerts-advisor-methods)
  - [Compare at 390](#compare-at-390)
  - [Alerts at 390](#alerts-at-390)
  - [Advisor at 390](#advisor-at-390)
  - [Methods at 390](#methods-at-390)
  - [Checks before release](#checks-before-release)
- [States](#states)
- [Open states and small features](#open-states-and-small-features)

## The screens

| Page | 1440 | 390 |
| --- | --- | --- |
| Overview | [Overview](images/overview-1440.webp), [dark](images/overview-1440-dark.webp) | [Overview](images/overview-390.webp) |
| Port page | [Port page](images/port-1440.webp) | [Port page](images/port-390.webp) |
| Compare | [Compare](images/compare-1440.webp) | [Compare](images/compare-390.webp) |
| Alerts | [Alerts](images/alerts-1440.webp) | [Alerts](images/alerts-390.webp) |
| Advisor | [Advisor](images/advisor-1440.webp) | [Advisor](images/advisor-390.webp), [first open](images/advisor-first-390.webp) |
| Methods | [Methods](images/methods-1440.webp) | [Methods](images/methods-390.webp) |

The States part and the last part have 30 more pictures, linked under their headings: loading, errors, missing figures, open cards, search, a picked region, and the three small features.

## Questions that are settled

These came up while the pages were described. The page parts follow them.

1. **Links.** Every link and button uses `--accent`. `--link` stays in the theme, but no page uses it.
2. **Arrow or chevron.** An arrow leads to another page. A chevron opens something in place.
3. **Quiet text** is `--ink-2` on light and on dark. `--ink-soft` is only for the second sentence of the hero.
4. **Section titles on the phone** are 32 / 36 on every page, also where 1440 uses 29. One column needs only one title style.
5. **Rails** run at both outer margins of every band from 1024 up. The third rail is only in the two Overview bands that have a heading column.
6. **The hero shows Houston** in the first version. Its label places are set by hand.
7. **Maps** are Leaflet in Web Mercator. The pictures were drawn in other projections, so take colours, marks, labels and notes from them, not the outline.
8. **The correlation for all US ports** is 0.945 in the data and reads 0.94 everywhere, as `toFixed(2)` gives it.
9. **The page is called "Methods"**, in the menu, in the title and in the browser tab.
10. **Dark is drawn for the Overview only.** The other pages follow from the tokens: use the same names, and add 1px `--line` where two dark bands meet. The Overview and Port page parts list the few places that need more.

## What the API cannot supply yet

The first version works without these. Each page part gives the fallback. They are in order of how much the reader gains.

| Missing | Where it shows | What would fix it |
| --- | --- | --- |
| Which port a number in an answer belongs to | Advisor: labelled boxes under an answer, a later step | Issue 20. Until then the check line and the source line are the design |
| Names of places and water on the port maps | Hero map, port map | A short list per port with latitude and longitude. The one for Houston is in the Port page part |
| Reasons in plain words | A port without a forecast or an estimate | A list in the app that turns the known reasons into sentences |
| A note for "p90" and "percentile" | The word that opens a note | An entry in the glossary behind `/explain` |
| The test result of the advisor, 36 of 40 | Methods: last row of the model table | A card for the advisor in `/models`. Until then leave the row out, or type it with the date of the test |
| Events with dates, places and sources | Alerts and port page: only the name is known | A list of events. Not needed for the first version |
| Ships waiting in the last hour, as a field | Hero, port map | Not needed. Count the ship list |

## Foundations and shell

DockWise counts cargo ships and tankers that wait for a berth at US ports. The design is called Chart Room. It borrows from printed nautical charts: water names in italics, buff land, magenta notes, depth lines, a scale along the border.

Two widths are drawn, 1440 and 390. The Overview is also drawn in dark. This part holds what every page shares. The page parts only describe what differs.

**About the numbers.** Sizes are in px at a 16px root. The design has fractions of a pixel, for example 14.48 or 59.01. This text rounds to whole pixels, except where the fraction matters for the grid or a formula. "390" means the phone layout, "1440" the desktop layout. "Proposal" marks something that is not drawn.

### The grid at 1440

| Thing | Value |
| --- | --- |
| Side margin | 59, `--margin` |
| Main width | 1322, from x 59 to x 1381 |
| First column | 330.5, from x 59 to x 389.5 |
| Second column | 991.5, from x 389.5 to x 1381 |
| Cell padding | 21.6, `--cell` |
| Content of the second column | 948 wide, from x 411 to x 1359 |

The first column holds a heading and a sentence. The second holds the evidence: a chart, a map, a table.

At 390 there is one column. The side margin is 24 and the content is 342 wide. Panels are wider: margin 12, width 366.

### What the colours mean

| Colour | Meaning | Where |
| --- | --- | --- |
| Magenta, `--waiting`, `--waiting-text` | Ships waiting. Nothing else. | Lines, bars, dots, figures of ships waiting, anchorage outlines |
| Teal, `--berth` | Ships at berth. | Line, square marks, the key next to a figure |
| Slate circle, `--status-normal` | Status Normal | Mark plus the word |
| Amber triangle, `--status-elevated` | Status Elevated | Mark plus the word |
| Red diamond, `--status-high` | Status High | Mark plus the word |
| Navy on light, buff on dark, `--accent` | Something to press: filled button, link, focus ring | |
| Buff land and pale blue water | Map only | Maps on light surfaces |

The logo mark is the one place where magenta is not a count.

### Rules to keep

1. Never use magenta for a button, a link or decoration.
2. Never show a status by colour alone. Always the shape and the word.
3. Use `--waiting-text` for magenta text and `--waiting` for lines and fills. On dark, `--waiting` is too dark for text.
4. Amber and red marks have low contrast (2.9 to 1 on white, 3.5 to 1 on the dark page). Use them for marks only. Words use `--status-elevated-text` and `--status-high-text`.
5. Italic is for names of water and for figures of ships waiting. Everything else is upright.
6. One filled button per group. Often a section has none.
7. Corners are 2, 3 or 4 px. Nothing is a pill.
8. Always show the data date near a figure. Never write "live", "now" or "today" about the data.
9. A missing figure is a dash with a reason, never 0.
10. Charts have one vertical axis that starts at 0. Two or more series need a legend, and labels at the line ends where there is room.
11. Every chart can show its figures as a table.
12. Tables and tools sit on a light or dark page colour without a box around them. Boxes are only for the panel that crosses the seam and the slab of four pages.
13. Everything that can be pressed is at least 44 high at 390.
14. With reduced motion, nothing moves. `--hover` already handles this.

### Fonts

Public Sans (300, 400, 500, 600, 700, upright and italic) and IBM Plex Mono (400, 500). Both are under the SIL Open Font License. Host them with the app. `--font` and `--mono` name them.

Set `font-synthesis: none`, `-webkit-font-smoothing: antialiased` and `-moz-osx-font-smoothing: grayscale` on the page.

### Text styles

Weight is 400 and tracking is 0 unless noted. The CSS names marked "new" are defined in "Additions to the theme".

#### Display and headings

| Style | Size / line, 1440 | Size / line, 390 | Weight | Tracking | Colour | CSS |
| --- | --- | --- | --- | --- | --- | --- |
| Port name (page title) | 96 / 96 | 60 / 64 | 300 | -0.035em | `--ink` | `--text-page` (new) |
| Hero title | 51.12 / 51.12 | 42 / 44 | 300 | -0.025em, -0.03em at 390 | `--ink` | `--text-hero` (new) |
| Hero count, "49" | 120 / 104 | 92 / 84 | 300 italic | -0.04em | `--waiting-text` | `--text-count` (new) |
| Section title | 38.46 / 39.23 | 32 / 36 | 300 | -0.025em | `--ink` | `--text-section` (new) |
| Tool section title (port page, port table) | 29.04 / 33.4 | 32 / 36 | 300 | -0.025em | `--ink` | `--text-h3`, and `--text-section` in the one-column layout |
| Panel title | 22.4 / 28 | 20 / 26 | 400 | -0.025em | `--ink` | `--text-panel` (new) |
| Chart title | 22.4 / 28 | 22.4 / 28 | 400 | -0.025em | `--ink` | `--figure-sm` (new) |
| Card title | 22.4 / 25.76 | 16 / 24, weight 500 | 400 | -0.025em | `--ink`, `--accent` at 390 | `--text-lead` |

#### Running text

| Style | Size / line, 1440 | Size / line, 390 | Weight | Colour | CSS |
| --- | --- | --- | --- | --- | --- |
| Hero lead | 22.4 / 31.67, tracking -0.01em | 17.73 / 25.07 | 400 | `--ink`, second sentence `--ink-soft` | `--text-hero-lead` (new) |
| Section lede | 17.73 / 25.07 | 16 / 24 | 400 | `--ink-2`, on light and on dark | `--text-body` (new) |
| Text link, large | 17.73 / 25.07 | 16 / 24 | 500 | `--accent` | `--text-body` (new) |
| Body in tables, cards, labels | 14.48 / 20.47 | same | 400 | `--ink` | `--text-sm` |
| Strong body (port names) | 14.48 / 20.47 | same | 500 | `--ink` | `--text-sm` |
| Lead of a stacked item | not used | 15 / 24 | 500 | `--ink` | `--text-item` (new) |
| Small text, legends, notes, nav | 13 / 20 | same | 400 | `--ink` or `--ink-2` | `--text-ui` (new) |
| Field labels, table control | 13 / 20 | same | 500 | `--ink` | `--text-ui` (new) |
| Column titles in the footer | 13 / 20 | same | 600 | `--ink` | `--text-ui` (new) |
| Tiny text, axis labels, table heads | 12 / 16 | same | 400 | `--ink-2` | `--text-xs` |
| Large button | 16 / 24 | same | 500 | see Buttons | `--text-base` |

#### Figures

Figures keep their size at every width. Weight 300 and tracking -0.025em, except the smallest. Figures of ships waiting, and of waiting times, are italic in `--waiting-text`. Others are upright in `--ink`.

| Size | Size / line | Unit size | Weight | CSS |
| --- | --- | --- | --- | --- |
| Small | 22.4 / 28 | 13 | 400 | `--figure-sm` (new) |
| Row | 29.04 / 33.4 (line 40 in the result rows at 390) | none | 300 | `--figure-row` (new) |
| Medium | 38.46 / 39.23 | 17.73 | 300 | `--figure-md` (new) |
| Large | 53.12 / 54.18 | 22.4 | 300 | `--figure-lg` (new) |
| Extra large | 96 / 96 | 29.04 | 300 | `--figure-xl` (new) |

#### Mono

| Style | Size / line | Weight | Tracking | Colour | CSS |
| --- | --- | --- | --- | --- | --- |
| Data date label, capitals | 11 / 20 | 400 | 0.05em | `--ink-2` | `--text-2xs` (new) |
| Data date value | 12 / 20 | 500 | 0 | `--ink` | `--text-xs` |
| Data date in the header | 12 / 17 | 400 | 0 | `--ink-2` | `--text-xs` |
| Dispatch label, capitals | 12 / 20 | 500 | 0.06em | `--accent` | `--text-xs` |
| Dates on charts, port codes in rows, map border | 11 / 16 | 400 | 0 | `--ink-2` | `--text-2xs` (new) |
| Port code in a page head | 13 / 20 | 400 | 0 | `--ink` | `--text-ui` (new) |

#### Where the CSS differs from the drawing

| Drawn | In the CSS | Use |
| --- | --- | --- |
| Body 14.48 | `--text-sm` is 14 | `--text-sm`. Half a pixel does not matter. |
| 11.98 | `--text-xs` is 12 | `--text-xs` |
| Lede 17.73 at 1440, 16 at 390 | `--text-base` is 16 | `--text-body` (new) for ledes and large links. Keep `--text-base` for buttons and fields. |
| Hero title 51.12 at 1440, 42 at 390 | `--text-h1` is 53.12 and 33.1 | `--text-hero` (new). `--text-h1` stays for the title of the other pages. |
| Section title 38.46 at 1440, 32 at 390 | `--text-h2` is 38.4 and 27.7 | `--text-section` (new) |
| Hero lead 17.73 at 390 | `--text-lead` is 19.2 | `--text-hero-lead` (new) |
| Chart title 22.4 at 390 | `--text-lead` is 19.2 | `--figure-sm` (new) |
| Side margin 24 at 390 | `--margin` is 16 | `--margin-phone` (new) under 1024 |
| Links in navy or buff | `--link` is blue | `--accent` for every link described here. `--link` is not used on these pages. |

### Additions to the theme

Paste this after the theme's own `:root` block. It adds names and changes none.

```css
:root {
  /* Text and surfaces */
  --ink-soft: light-dark(#0c1a24b8, #eaf1f4ad);      /* the second sentence of the hero, nothing else */
  --surface-lift: light-dark(#ffffff, #152533);      /* chart readout, keycap, popups */

  /* Lines */
  --line-card: light-dark(#0c1a2424, #eaf1f424);     /* edge of a panel, cell dividers inside it */
  --line-control: light-dark(#0c1a244d, #eaf1f440);  /* edge of an outlined button, field or select */
  --line-readout: light-dark(#0c1a2466, #eaf1f440);  /* edge of the chart readout */
  --line-band: var(--line);                          /* between two bands of the same colour */

  /* Shadow of the panel that crosses the seam */
  --shadow-panel:
    0 0 0 1px var(--line-card),
    0 16px 36px -20px light-dark(#0c1a2433, #00000099);

  /* Shadow of a card on a map, a note and an open list */
  --shadow-popup:
    0 0 0 1px var(--rail),
    0 14px 30px -12px light-dark(#0c1a2440, #00000099);

  /* Washes */
  --wash-row: color-mix(in srgb, var(--ink) 4%, transparent);         /* table row, hover */
  --wash-hover: color-mix(in srgb, var(--ink) 5%, transparent);       /* outlined and ghost buttons, fields, hover */
  --wash-track: color-mix(in srgb, var(--ink) 7%, transparent);       /* segmented track, selected row */
  --wash-bar: color-mix(in srgb, var(--ink) 6%, transparent);         /* track of a comparison bar */
  --wash-question: color-mix(in srgb, var(--ink) 9%, transparent);    /* question bubble */
  --wash-button: color-mix(in srgb, var(--ink) 8%, transparent);      /* secondary button */
  --wash-button-hover: color-mix(in srgb, var(--ink) 15%, transparent);
  --segment-on: light-dark(#ffffff, #eaf1f429);                       /* chosen segment */
  --accent-hover: color-mix(in srgb, var(--accent) 86%, transparent);
  --accent-underline: color-mix(in srgb, var(--accent) 55%, transparent);

  /* Charts */
  --chart-grid: var(--line);
  --chart-axis: var(--ink-2);      /* axis, ticks, dashed guides */
  --chart-pointer: var(--ink);
  --chart-official: var(--ink);    /* the official count */
  --chart-observed: var(--ink);    /* the last observed day in a forecast */
  --interval: light-dark(#a0279b2e, #c03bc952);         /* forecast interval: waiting at 18% and 32% */
  --zone-normal: light-dark(#5d6c7829, #7f909c29);      /* percentile bar, 16% */
  --zone-elevated: light-dark(#d9820042, #c7932b42);    /* 26% */
  --zone-high: light-dark(#cf2f2f42, #d7103342);        /* 26% */

  /* Maps */
  --anchorage-tint: light-dark(#a0279b12, #c03bc924);   /* waiting at 7% and 14% */
  --graticule: light-dark(#3b4a5538, #8b846338);        /* coast at 22% */

  /* Type that follows the window: first number at 390, second at 1440 */
  --text-page: clamp(3.75rem, 2.914rem + 3.43vw, 6rem);        /* 60, 96 */
  --text-hero: clamp(2.625rem, 2.413rem + 0.869vw, 3.195rem);  /* 42, 51 */
  --text-count: clamp(5.75rem, 5.1rem + 2.667vw, 7.5rem);      /* 92, 120 */
  --text-section: clamp(2rem, 1.85rem + 0.615vw, 2.404rem);    /* 32, 38 */
  --text-hero-lead: clamp(1.108rem, 1.0rem + 0.445vw, 1.4rem); /* 18, 22 */
  --text-panel: clamp(1.25rem, 1.194rem + 0.229vw, 1.4rem);    /* 20, 22 */
  --text-body: clamp(1rem, 0.96rem + 0.165vw, 1.108rem);       /* 16, 18 */

  /* Type that stays */
  --text-2xs: 0.6875rem;   /* 11 */
  --text-ui: 0.8125rem;    /* 13 */
  --text-item: 0.9375rem;  /* 15 */
  --text-value: 1.108rem;  /* 18, figures in the Compare lists */
  --figure-sm: 1.4rem;     /* 22.4 */
  --figure-row: 1.815rem;  /* 29 */
  --figure-md: 2.404rem;   /* 38 */
  --figure-lg: 3.32rem;    /* 53 */
  --figure-xl: 6rem;       /* 96 */

  /* Tracking */
  --tracking-page: -0.035em;
  --tracking-count: -0.04em;
  --tracking-lead: -0.01em;
  --tracking-label: 0.05em;     /* DATA DATE */
  --tracking-dispatch: 0.06em;

  /* Space and shape */
  --margin-phone: 24px;
  --margin-panel: 12px;    /* a panel at 390 */
  --seam: 56px;            /* how far a panel reaches into the band above */
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-6: 24px;
  --radius-md: 3px;
  --touch: 44px;
}
```

`light-dark()` follows the nearest `color-scheme`, so all of these switch inside a `data-band`.

The names built on `var()` or `color-mix()` follow too, because the browser keeps `light-dark()` unresolved until a colour is used. That holds only while no name is registered with `@property`. Do not register them.

### Bands

A page is a stack of full-width bands. Each band sets `data-band="light"` or `data-band="dark"` and fills with `--page`.

- Light and dark alternate on the Overview: dark, light, dark, light, dark.
- The port page has a dark head, then one long light body, then a light footer. Dense figures stay on one light surface.
- Where two bands have the same colour, draw 1px `--line` between them (`--line-band`).
- Vertical padding of a normal band is 86 at 1440 (`--section`), and 60 at 390.
- Sections inside the body of the port page are not bands. They have 56 padding above and below and 1px `--line` across the full window. At 390: 44 above, 40 below.

**Dark mode.** A visitor with a dark system setting gets the dark version. Every light band then turns to the dark `--page`. Bands that were already dark stay as they are. Leave `data-band="light"` out in the code: a light band needs no attribute, it follows the system. Only the bands that are always dark carry `data-band="dark"`.

#### The panel on the seam

A panel links the head of a page to its body. It holds the most important figures.

| | 1440 | 390 |
| --- | --- | --- |
| Width | 1322 | 366 |
| Left edge | x 59 | x 12 |
| Overlap | its top is 56 above the body | the same |
| Fill | `--surface` | |
| Radius | 4 | 4 |
| Shadow | `--shadow-panel` | the same |
| Dividers inside | 1px `--line-card` | the same |

Use `position: relative; top: -56px`. The design does this too, so the panel still takes its full height and leaves 56 of free space under it. `margin-top: -56px` would remove that space.

### Graduated rails

Rails are thin vertical scales, like the latitude scale at the edge of a chart. They are decoration: hide them from screen readers.

**Shape.** A 1px line in `--rail` at 70% opacity. Ticks in `--rail`, 1px thick, one every 36px. The first is 36 below the top of the band. Each is 5 long, every fifth is 9 long. The scale starts again at the top of every band.

**Direction.** On the left rail and the column rail the ticks point left, away from the content. On the right rail they point right.

| Place at 1440 | Rails |
| --- | --- |
| Hero, page head | x 59 and x 1381, from y 48, under the header |
| Hero, right rail only | from y 698, because the map covers the space above |
| Every other band, port page body and footer included | x 59 and x 1381, full height |
| "Does it match the official count?" and "Go further than one day" | also x 389.5 |

At 390 there are no rails.

**Other widths** (proposal). The outer rails follow `--margin`. Hide them under 1024, when the layout becomes one column. The column rail goes at the same point.

**In code.** Use one small SVG as a repeating mask, 180 high, which is five steps. The colour then comes from the theme.

```css
.rail {
  position: absolute;
  inset-block: 0;
  width: 10px;
  background: var(--rail);
  mask: url("rail.svg") repeat-y top right / 10px 180px;
  pointer-events: none;
}
.rail-left { left: calc(var(--margin) - 9px); }
.rail-right { right: calc(var(--margin) - 9px); transform: scaleX(-1); }
```

```html
<!-- rail.svg -->
<svg xmlns="http://www.w3.org/2000/svg" width="10" height="180" fill="none" stroke="#000">
  <path d="M9.5 0V180" stroke-opacity=".7"/>
  <path d="M9 35.5H4M9 71.5H4M9 107.5H4M9 143.5H4M9 179.5H0"/>
</svg>
```

The ticks are 1px higher here than in the design, so that the long one fits in the tile.

### Icons and marks

#### The DockWise mark

A leaning square of water with one ship in it. ViewBox `0 0 24 24`, no fill on the square.

```html
<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
  <path d="M4.4 4.6L20.8 2.9L19.4 19.2L2.9 21Z" stroke="var(--waiting)" stroke-width="1.8" stroke-linejoin="miter"/>
  <circle cx="11.2" cy="12.6" r="2.7" fill="var(--waiting)"/>
</svg>
```

| | Header | Footer |
| --- | --- | --- |
| Mark | 20 x 20 | 38 x 38 |
| Stroke width in the viewBox | 1.8 | 1.5 |
| Gap | 7 | 12 |
| Word "DockWise" | 17 / 20 | 36 / 44 |

The word is Public Sans, weight 600, tracking -0.025em, `--ink`.

#### Icons

ViewBox `0 0 24 24`, `fill="none"`, `stroke="currentColor"`, stroke width 1.75, round caps and joins.

| Name | Path data |
| --- | --- |
| arrow-right | `M5 12h14M13 6l6 6-6 6` |
| arrow-left | `M19 12H5M11 6l-6 6 6 6` |
| arrow-up-right | `M7 17L17 7M8.5 7H17v8.5` |
| chevron-right | `M9 6l6 6-6 6` |
| chevron-left | `M15 6l-6 6 6 6` |
| chevron-down | `M6 9l6 6 6-6` |
| chevron-up | `M6 15l6-6 6 6` |
| search | `M18 11a7 7 0 1 1-14 0a7 7 0 1 1 14 0M20.5 20.5L16 16` |
| menu | `M4 8.5h16M4 15.5h16` |
| close | `M6 6l12 12M18 6L6 18` |
| check | `M5 12.5l4.5 4.5L19 7.5` |
| plus | `M12 5v14M5 12h14` |
| info | `M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0M12 11v5.5M12 7.75v.01` |

The Overview and the port page use arrow-right, arrow-left, chevron-right, chevron-down, chevron-up, search, menu, and close in the popups.

#### Status marks

ViewBox `0 0 24 24`, filled with the status colour. The three shapes have the same area.

| Status | Shape | Path data |
| --- | --- | --- |
| Normal | circle | `M3.5 12a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0-17 0z` |
| Elevated | triangle | `M12 1.6L23.4 21.4H0.6z` |
| High | diamond | `M12 1.35L22.65 12L12 22.65L1.35 12z` |
| No status | dashed ring | `M4.5 12a7.5 7.5 0 1 0 15 0a7.5 7.5 0 1 0-15 0z`, no fill, stroke `--ink-2` 2.5, dash `4.4 3.45` |

Sizes: small 10, medium 14, large 20, extra large 28.

### Header

#### 1440

One row, 48 high, with 1px `--line` at the bottom. No fill: it lies on the dark band of the page head.

| Part | Details |
| --- | --- |
| Logo | 24 from the left edge of the window. Small wordmark. Links to `/`. |
| Nav | 28 after the logo. Links side by side without a gap. |
| Nav link | 13 / 16, padding 0 12, height 47 |
| Data date | mono 12 / 17, `--ink-2`: "Data date Sep 30, 2026" |
| Search field | 16 after the data date, 24 from the right edge of the window |

Nav links and targets: "Overview" `/`, "Compare" `/compare`, "Alerts" `/alerts`, "Advisor" `/advisor`, "Methods" `/methods`.

| Nav link state | Look |
| --- | --- |
| Rest | `--ink-2` |
| Hover | `--ink` |
| Current | `--ink`, weight 500, a 2px `--accent` bar that covers the header's bottom line, 12 in from both sides. `aria-current="page"` |
| Focus | 2px `--focus` outline, offset 2, radius 2 |

On a port page no link is current.

**Search field.** 176 x 30, radius 2, 1px `--line-card`, padding 4 5 4 9, 8 between the parts. Fill `--surface`; on dark `#111f2b` at 80%. From left to right: search icon 16 in `--ink-2`, "Find a port" 13 / 20 in `--ink-2`, and at the far right a keycap.

The keycap is 19 high and at least 19 wide, padding 0 4, radius 2, 1px `--line-card`, fill `--surface-lift`. It says "/" in 11 / 11, weight 500, `--ink-2`. Pressing the slash key anywhere outside a text field moves the focus here.

Hover: the fill becomes `--wash-hover` and the border `--line-control`. Focus: 2px `--focus` outline, offset 2.

**Results.** A panel under the field, 360 wide, right edges in line. Up to 8 ports. Each shows the name with the typed part in bold, the code, the region, the status mark and word, and ships waiting in italic. Up and down arrows move, Enter opens `/ports/{slug}`, Escape closes. No match: "No port matches", then the list of regions. Search over `ports[].port`, `ports[].locode` and `ports[].region` from `GET /ports`. There is no search endpoint.

#### 390

56 high, 1px `--line` at the bottom, padding 24 left and 12 right. Small wordmark on the left. On the right two icon buttons without a gap, each 44 x 44, radius 3: search, then menu. The icons are 20 in `--ink-2`. Hover: `--ink` and `--wash-hover`.

- Search opens the same results, filling the screen under the header.
- The open menu is not drawn. Proposal: a list under the header with the five pages, rows 48 high, 16 / 24, the current one marked with a 2px `--accent` bar at the left, and the data date as the last line.

The data date is not in the phone header. Each page head shows it instead, with its age.

### Page head

The head is always dark. The header lies on top of it. Behind the text is a quiet drawing of depth lines, described in the Overview part.

| Page | 1440 | 390 |
| --- | --- | --- |
| Overview | 826 high, title, map and count | text, then a strip of the map |
| Port | 404 high, breadcrumb, port name, facts, one button | back link, port name, facts, button |

The Compare, Alerts, Advisor and Methods parts describe their own head.

**Breadcrumb** (1440 only). 14 / 20, 8 between the parts: "Overview / Gulf Coast / Houston". The first is a link in `--ink-2`, underlined in `--ink-2` at 40%. The region is plain text in `--ink-2`. Slashes are `--ink-2` at 60%. The last is `--ink`, weight 500, `aria-current="page"`. Proposal: make the region a link to `/?region=Gulf%20Coast`.

At 390 the breadcrumb becomes one link, 44 high: arrow-left 16, 8 gap, "Overview" 14 / 20, both `--ink-2`.

### Section heading

**1440.** Padding 0 21.6 left and right. The marker is a bar on the rail: 3 wide, as tall as the title, `--ink` at 50%, left edge 1px outside the cell. Under the title, 16 lower, the lede: 17.73 / 25.07, `--ink-2`, at most 576 wide.

**390.** No marker. Title 32 / 36, then 10, then the lede 16 / 24.

The marker belongs to the title alone, not to the lede.

```css
.section-title { position: relative; }
.section-title::before {
  content: '';
  position: absolute;
  inset: 0 auto 0 calc(-1 * var(--cell) - 1px);
  width: 3px;
  background: var(--ink);
  opacity: .5;
}
```

### Buttons

Public Sans, weight 500, 1px border, 4 between label and icon, centred.

| Size | Padding | Text | Radius | Icon | Height |
| --- | --- | --- | --- | --- | --- |
| Small | 4 8 | 12 / 16 | 2 | 14 | 26 |
| Medium | 4 10 | 13 / 20 | 2 | 16 | 30 |
| Large | 6 14, right 10 with an arrow | 16 / 24 | 3 | 18 | 38 |
| Large or medium at 390 | 6 14 | 16 / 24 | 3 or 2 | 18 | 46 |

| Variant | Rest | Hover and pressed |
| --- | --- | --- |
| Primary | fill `--accent`, text `--accent-ink`, border clear | fill `--accent-hover` |
| Secondary | fill `--wash-button`, text `--ink`, border clear on light and `--line-control` on dark | fill `--wash-button-hover` |
| Outline | no fill, text `--ink`, border `--line-card` | fill `--wash-hover` |
| Outline strong | no fill, text `--ink`, border `--line-control` | fill `--wash-hover` |
| Ghost | no fill, text `--ink` at 80%, border clear | text `--ink`, fill `--wash-hover` |

Focus: 2px `--focus` outline, offset 2. Disabled: opacity 0.5 and `disabled`. Changes take `--hover`.

Used on these two pages:

| Button | Variant | Size |
| --- | --- | --- |
| "See the map" | primary with arrow-right | large |
| "Compare ports", "Show all 76 ports", "Compare with other ports" | outline strong | large |
| "Estimate" | primary | medium, 46 high at 390 |

A button that leads to another page is a real link with this look.

### Segmented control

A track with choices, one chosen. Build it as radio buttons in a `fieldset`.

| | Small (over charts) | Medium (filters, forms) |
| --- | --- | --- |
| Track | `--wash-track`, radius 3, padding 2, gap 2 | padding 3 |
| Item | padding 7 12, text 12 / 14 | padding 5 12, text 13 / 17 |
| Item radius | 2 | 2 |
| Total height | 32 | 33 |

Chosen: weight 500, `--ink`, fill `--segment-on`, 1px ring `--line-card`. The rest: `--ink-2`, no fill, hover `--ink`. Focus: 2px `--focus` outline, offset 2.

Give each label the width it needs in weight 500, so nothing shifts when the choice changes.

**390.** The control is as wide as the content. Items share the width and are 44 high. Where five or more choices do not fit, use a select instead.

**Select at 390.** Label 13 / 20 weight 500, 6 below it the box: 46 high, `--surface`, 1px `--line-control`, radius 3, padding 14 left and 12 right, value 16 / 24, chevron-down 18 in `--ink`. Use a native `<select>`.

### Text links

| Size | Text | Gap | Arrow |
| --- | --- | --- | --- |
| Large | 17.73 / 25.07 | 6 | 16 |
| Medium | 14.48 / 20.47 | 5 | 14 |
| Small | 12 / 17 | 4 | 12 |

`--accent`, weight 500, no underline. Hover: text and arrow turn `--ink`, a 1px underline in `--accent-underline` appears 0.22em under the text, and the arrow moves 3px to the right. Focus: 2px `--focus` outline, offset 2, radius 2.

At 390 a link that stands alone is a row 44 high: 16 / 24, weight 500, 8 gap, icon 16.

A link inside a sentence needs an underline at all times (proposal, none is drawn).

### Data date

The label is mono 11 / 20 in capitals, tracking 0.05em, `--ink-2`. Then 8, then the date in mono 12 / 20, weight 500, `--ink`: "DATA DATE Sep 30, 2026". Write the label as "Data date" in the HTML and use `text-transform`. Wrap the date in `<time datetime="2026-09-30">`.

Other labels in the same style: "Forecast from", "For a ship arriving", "Latest day compared".

Dates read "Sep 30, 2026" in the interface and "September 30, 2026" in full sentences and the footer.

#### How old the data is

Every page says it once, in its head, right beside the data date. There is no bar under the header.

| Page | Where | Words |
| --- | --- | --- |
| Overview | dispatch line of the hero | "September 30, 2026, the latest day in the archive, 83 days ago". At 390 "September 30, 2026, 83 days ago" |
| Port | after the data date in the facts row | "Archive, 83 days old" |
| Compare, Alerts, Advisor, Methods | after the data date, at the right of the page head. At 390 on the date line | "Archive, 83 days old" |

"Archive, 83 days old" is 13 / 20, `--ink-2`, 8 after the date. It stays on one line. If it does not fit beside the date, it goes under it as a whole.

- The number is `freshness.days_old`. 1 reads "1 day old" and "1 day ago". At 0 leave the age out.
- The header keeps the short date only. So the date stays in sight of the search on every page, and the age is said once.
- The long sentence in `freshness.note` is not printed. Its three facts have their places: the date and the age are in the page head, "NOAA publishes the archive quarterly" is in the footer of every page, and Methods says it again under "This snapshot" and "Known limitations".
- While `/meta` loads, the date reads "Loading…" and there is no age. When it fails, the line reads "Data date unknown", as an alert. The header and the footer say the same.
- Panels, tables and charts show their date without the age.

### Dispatch line

One line under the hero's buttons. "DATA DATE" in mono 12 / 20, weight 500, capitals, tracking 0.06em, `--accent`. Then 10, a 1 x 12 bar in `--line-control`, 10, and the text in 13 / 20, `--ink`: "September 30, 2026, the latest day in the archive, 83 days ago". At 390 "September 30, 2026, 83 days ago". It is text, not a link.

### Status label

The mark, a gap, the word, and sometimes a note.

| Size | Mark | Text | Gap |
| --- | --- | --- | --- |
| Small | 10 | 12 / 16 | 6 |
| Medium | 14 | 14.48 / 20.47 | 8 |
| Large | 20 | 22.4 / 31.67, tracking -0.02em | 10 |

"Normal" is weight 400 in `--ink`. "Elevated" is weight 500 in `--status-elevated-text`. "High" is weight 500 in `--status-high-text`. The note, for example "+56% against normal", is `--ink-2`, weight 400.

The status always comes from the API field `status`. Never work it out in the browser. `null` shows the dashed ring with "No status".

### Figure

A label with a small key, the figure, a note.

- Label: 14 / 20, `--ink` (13 / 20 for the small size). For ships waiting an 8 x 8 magenta dot stands before it, for ships at berth an 8 x 8 teal square, then 7.
- Figure: see Text styles. A unit such as "h" follows, smaller, upright or italic like the figure.
- Note: 13 / 20, `--ink-2`.
- Space between label, figure and note: 1, 2, 4 and 6 for small, medium, large and extra large. 6 between figure and unit.

**Missing figure.** A drawn dash in `--ink-2`, 9 to 24 wide depending on the size, then in small text the reason: "Not available: {reason}". A port with no normal level says "Normal level under 0.5 ships". Screen readers get the words, not the dash.

**Number format.** One decimal for ship counts, "0.0" included. A real minus sign (U+2212). A plus sign on changes above zero. No decimals on percentages. Hours without decimals. A comma in thousands.

### Legend items

A key in a 24 x 14 box, 8 gap, a label in 13 / 20 `--ink`. When a value follows, the label is `--ink-2` and the value `--ink` weight 500, italic for waiting.

| Key | Drawing in the 24 x 14 box |
| --- | --- |
| Ships waiting, line | `M0 7H24`, 2px `--waiting` |
| Ships at berth, line | `M0 7H24`, 2px `--berth` |
| Official count, line | `M0 7H24`, 2px `--ink` |
| Percentile guide | `M0 7H24`, 1.5px `--ink-2`, dash 6 4 |
| Median forecast | the waiting line with a dot in the middle, r 3.75, `--waiting`, 1.5px `--page` ring |
| Interval | rectangle 24 x 12 at y 1, `--interval` |
| Observed | dot r 4.5, `--ink` |
| Ship waiting | dot r 4.5, `--waiting` |
| Ship at berth | square 8 x 8 at 8, 3, `--berth`, 1px `--ink` outline |
| Ship idle | ring r 3.75, 1.75px `--status-normal` |
| Charted anchorage | `M3 12.5L7 1.5H21L17 12.5z`, 1.25px `--waiting`, dash 4 2.5 |

Items stand in a row that wraps. Column gap 22 over charts and 20 under maps, row gap 6.

### Tables

Use real tables. No box, no stripes.

| | Port table | Figures of a chart |
| --- | --- | --- |
| Head | 36 high, 12 / 16, `--ink-2`, bottom line 1px `--rail` | 12 / 20, `--ink-2`, padding 5 0, bottom line 1px `--line` |
| Row | 44 high, 14 / 20, bottom line 1px `--line` | 13 / 20, padding 5 0, bottom line 1px `--line` |
| Side padding | 12 | 0 |
| Numbers | right aligned, `tabular-nums` | right aligned, `tabular-nums` |
| Waiting | italic, weight 500, `--waiting-text` | italic, `--waiting-text`, in every column of waiting figures |

Row states in the port table: hover `--wash-row` with the port's name underlined, selected `--wash-track` with a 3px `--accent` edge at the left, focus 2px `--focus` outline drawn inside (offset -2).

A sorted column head is `--ink`, weight 500, with a 12px chevron: down for highest first, up for lowest first. Set `aria-sort`.

Names wrap to a second line. Never cut them. A port without a code leaves no gap.

### Chart frame

Every chart sits in the same frame. From top to bottom, 20 between the parts (16 at 390):

1. **Head.** Title 22.4 / 28 as an `h3`, 5 below it the data date. On the right, in line with the bottom: a control, such as the range switch. At 390 the control goes under the title, 14 lower, full width.
2. **Legend.**
3. **Plot.**
4. **Footnote.** 13 / 20, `--ink-2`, at most 620 wide.
5. **Table control.** 1px `--line` on top, 11 below it a button: chevron-down 14, 7 gap, "Show the figures as a table" in 13 / 20 weight 500. At 390 it is 44 high.

When open the words are "Hide the table", the chevron points up, `aria-expanded` is true, and the table follows 12 lower. The table is 480 wide, 342 at 390. The queue and validation tables show the newest 7 rows, with a note below in 12 / 16: "Newest first. 90 days in all." Proposal: hold all rows in a box that scrolls after seven, with `tabindex="0"` and a label, so the table keeps every figure.

A "Download CSV" button may stand to the right of the table control. It is an extra and is described with the small features.

**Readout.** The box that follows the pointer over a chart.

- At 390 there is no box. The legend shows the figures of the picked day instead. See "Charts at 342" in the phone part.
- 188 wide, 216 for the forecast. Padding 9 12 10, radius 3, fill `--surface-lift`, 1px `--line-readout`.
- First line: the full date in mono 11 / 16. Then one legend item per series, 6 apart, with the value at the far right.
- Its top is 4 below the top of the plot. It stands 12 right of the pointer. When the pointer is past 55% of the plot width, it stands 12 left of it.
- The pointer is a 1px `--ink` line through the plot. The point on each line grows to r 5 with a 2px `--page` ring.
- Left and right arrow keys move the pointer one day when the plot has focus. On touch, a tap picks the nearest day.

### Footer

#### 1440

Padding 56 59, 1px `--line` on top. Dark on the Overview, light on the port page. The outer rails run through the dark one. The light one is drawn without rails. Give both the rails.

| Cell | Width | Content |
| --- | --- | --- |
| Brand | 330.5, padding 0 21.6 | large wordmark at the top; at the bottom the two data lines |
| Empty | 330.5 | |
| Links | the rest, padding 0 21.6 | three columns, spread from edge to edge |

Data lines, 12 / 16, 8 apart: a slate dot (r 3.75 in a 10 box), 8 gap, "Data through September 30, 2026" in `--ink`; then "NOAA publishes the archive quarterly" in `--ink-2`.

Column title: 13 / 20, weight 600, `--ink`. Then 16. Links: 13 / 18, `--ink-2`, 8 apart, hover `--ink`.

| Pages | Target | Sources | Methods | Target |
| --- | --- | --- | --- | --- |
| Overview | `/` | NOAA AIS archive | When a ship is waiting | `/methods#waiting` |
| Compare | `/compare` | NOAA charted anchorages | Validation | `/methods#validation` |
| Alerts | `/alerts` | USACE port facilities | Models and their limits | `/methods#models` |
| Advisor | `/advisor` | IMF PortWatch | Known limitations | `/methods#limitations` |
| Methods | `/methods` | BTS freight indicators | | |

The API does not give addresses for the sources. Keep the names and links in the app.

#### 390

Padding 44 24 48, 28 between the blocks.

1. Large wordmark.
2. Two columns, 24 apart: "Pages", 130 wide, and "Sources", the rest. Titles 13 / 20 weight 600 with 6 below. Links 14 / 20, each row 44 high. The "Methods" column is left out: its pages are all behind "Methods" under "Pages".
3. 1px `--line`, 20 below it "Data through September 30, 2026" 14 / 20 `--ink`, 6 lower "NOAA publishes the archive quarterly" 13 / 20.

Link and note colour: `--ink-2`, on light and on dark.

#### Data for the footer

| Text | API |
| --- | --- |
| "Data through September 30, 2026" | `GET /meta`, `as_of` |
| "NOAA publishes the archive quarterly" | not a field. `freshness.note` says it inside a longer sentence. Keep it as fixed text. |
| Data date in the header | `GET /meta`, `as_of` |

### Widths between 390 and 1440

All of this is a proposal. It follows from the space the parts need.

| From | To | Layout |
| --- | --- | --- |
| 1200 | and up | As drawn at 1440. Past 1440 keep the main width at 1322 plus growing margins, or let `--margin` grow to its limit. Bands always fill the window. |
| 1024 | 1199 | Still two columns, 260 and the rest. Charts and maps take the width they get. |
| 768 | 1023 | One column. Headings go above their content, side margin 24, no rails. |
| 390 | 767 | As drawn at 390. |
| 320 | 389 | The same with a side margin of 16. |

Single parts have their own limits:

| Part | Needs | Below that |
| --- | --- | --- |
| Header with nav, date and search | 960 | phone header |
| Port table with all columns | 1060 | stacked rows, in two columns 24 apart while each has 342 |
| Hero with text beside the map | 1200 | text, then the map strip under it |
| Region filter as segments | about 620 | select |
| Waiting-time estimate, form beside result | 720 | form above result |
| Maps with a border scale, Hawaii and size notes inside | 560 | no border scale, notes under the map, fewer names |
| Chart with end labels | 560 | compact chart: no end labels, values in the legend |
| Key figures panel, two columns | 900 | figures above each other |

Charts measure their own box, not the window. Use a `ResizeObserver` and draw again. Do not scale the SVG, or the text and the lines change size.

## Overview

![Overview, 1440 wide](images/overview-1440.webp)

Route `/`. A region can be in the address: `/?region=Gulf%20Coast`. Document title "Ships waiting at US ports · DockWise".

The page answers one question first: how many ships were waiting, and where. Then it shows which ports had more than their own normal, the map, the table, the check against the official count, and the four other pages.

Shared parts (header, footer, buttons, headings, rails, chart frame, status label) are in Foundations and shell. Sizes are rounded to whole pixels as explained there.

### Page order at 1440

| Part | Band | Height or padding |
| --- | --- | --- |
| Header and hero | dark | 826 high in total, the header is its first 48 |
| Status panel, map, port table | light | 0 above, 86 below, the panel reaches 56 into the hero |
| "Does it match the official count?" | dark | 86 above and below |
| "Go further than one day" | light | 86 above and below |
| Footer | dark | see the shell |

The page is about 5090 high with twelve ports in the table.

### Hero

#### 1440

The band is 1440 x 826 and cuts off what sticks out. From back to front:

1. The depth drawing over the whole band. See "Depth drawing".
2. The Houston map, 760 x 650, at x 680, y 48. See "The hero map".
3. The rails.
4. The header.
5. The text, the count and the key.

**Text.** x 59, 620 wide, its top 172 under the header. 20 between the parts. Everything but the title has 22 padding at the left.

| Part | Text | Style |
| --- | --- | --- |
| Title, `h1` | "Ships waiting at US ports" | hero title, with the marker on the rail |
| Lead, first sentence | "Cargo ships and tankers at anchor, waiting for a berth." | hero lead, `--ink`, at most 580 wide |
| Lead, second sentence, same paragraph | "Counted at 76 monitored ports, and compared with each port’s own past year." | `--ink-soft` |
| Buttons, 4 lower, 8 apart | "See the map" with arrow, "Compare ports" | primary and outline strong, large |
| Dispatch line | "DATA DATE", "September 30, 2026, the latest day in the archive, 83 days ago" | see the shell |

**Count.** At x 950, y 534, on the open water of the map. "49" in 120 / 104, weight 300, italic, `--waiting-text`. 2 below and 6 to the right, 14 / 20 in `--ink`, on two lines: "ships waiting for Houston" and "at 23:00 UTC on Sep 30, 2026".

**Key.** At x 680, y 710, a row with 22 between the items: "49 waiting", "55 at berth", "1 idle for over 30 days", "Charted anchorage".

**Why 49 and not 51.4.** The map shows one hour, the last one in the data. The rest of the page shows daily averages. So the count under the map is the number of dots on it, 49, and the table says 51.4 for the same port and day. Always keep the time next to the 49.

#### 390

The band grows with its content and ends with 96 of padding, because the status panel covers 56 of it.

1. Phone header, 56 high.
2. Text: padding 36 24 32, 18 between the parts. Title 42 / 44, tracking -0.03em. Lead 18 / 25. The two buttons share the width, 8 apart, 46 high, "See the map" with its arrow. Dispatch line "September 30, 2026, 83 days ago".
3. Map strip: 390 x 356, 1px `--ink-2` on top. It shows the part of the map around the anchorages.
4. On the strip: "Galveston" at 46, 173 (13 / 16, weight 500). "Galveston Entrance anchorages" on three lines at 302, 152 (13 / 16 italic, `--waiting-text`). "49" at 22, 222 in 92 / 84. Its two lines of text at 24, 306.
5. Key: padding 14 24 0, wraps with 18 and 6 between. "Ship waiting", "Charted anchorage", "Idle for over 30 days". No counts. There is no key for ships at berth, because this part of the map holds none: all 49 waiting ships and the idle one are on it, and the berths lie further up the bay. If you move the crop so that a berth shows, add "Ship at berth".

#### The hero map

The same map as on the port page, described there with all its rules. Settings here:

| | 1440 | 390 |
| --- | --- | --- |
| Map width | 761 (761 x 650) | 680 (680 x 581) |
| Position | left edge at x 680 | shifted 271 left and 226 up in the strip |
| Bounds, north west to south east | 29.862, -95.469 to 28.933, -94.221 | 29.501, -94.972 to 28.931, -94.256 |
| Scale of latitude and longitude at the edge | off | off |
| Names on the map | on, without the name of the gulf | off, the two names above are set by hand: Galveston at 29.224, -94.887, and the anchorages at 29.258, -94.417 |
| Legend and footnote | off | off |
| Colours | dark set | dark set |

The hero always shows one port. The design uses Houston, which had the longest queue. Proposal: show the port with the most ships waiting in `GET /ports`, and take the title of the count from it. For another port the place of the count and of the names has to be chosen again, so a safe first version is Houston only.

#### Depth drawing

Original artwork, not a survey: a grid, depth lines and a few soundings. Decorative, so `aria-hidden="true"`. It is one SVG with viewBox `0 0 1440 816`, drawn larger than its box and cut off by the band.

| | Overview | Port page head |
| --- | --- | --- |
| Drawn size | 1600 x 907 | 2016 x 1142 |
| Position | left 0, top 0 | left 0, top 0 |
| Opacity of the lines | 0.5 | 0.5 |
| Opacity of the soundings | 0.45 | 0.45 |

Four paths, in this order. Give each line `vector-effect="non-scaling-stroke"` and a width of 1.

| Layer | Look on dark |
| --- | --- |
| Banks | fill `--surface-2` |
| Grid | stroke `--line` |
| Depth lines | stroke `--line-card` |
| Main depth lines | stroke `--line-control` |

```text
Grid
M120 0V816M360 0V816M600 0V816M840 0V816M1080 0V816M1320 0V816M0 96H1440M0 336H1440M0 576H1440

Banks
M986 70Q1004 60 1022 60Q1040 60 1070 70Q1100 80 1106 90Q1112 100 1096 112Q1080 124 1050 124Q1020 124 1000 114Q980 104 974 92Q968 80 986 70ZM702 310Q736 280 788 270Q840 260 882 280Q924 300 932 344Q940 388 912 424Q884 460 852 488Q820 516 790 538Q760 560 710 574Q660 588 638 554Q616 520 622 470Q628 420 648 380Q668 340 702 310ZM108 680Q116 660 148 650Q180 640 220 648Q260 656 280 674Q300 692 290 708Q280 724 250 732Q220 740 186 740Q152 740 126 720Q100 700 108 680Z

Depth lines
M500 -28Q440 0 380 4Q320 8 270 10Q220 12 190 44Q160 76 142 108Q124 140 82 156Q40 172 -20 200M774 370Q788 360 814 358Q840 356 844 388Q848 420 834 434Q820 448 800 462Q780 476 768 478Q756 480 748 450Q740 420 750 400Q760 380 774 370ZM680 -20Q620 20 580 46Q540 72 500 76Q460 80 410 68Q360 56 300 62Q240 68 228 114Q216 160 214 200Q212 240 172 260Q132 280 86 300Q40 320 -20 360M738 350Q768 320 824 320Q880 320 890 360Q900 400 880 426Q860 452 830 478Q800 504 750 520Q700 536 690 498Q680 460 694 420Q708 380 738 350ZM1116 -20Q1168 40 1174 86Q1180 132 1150 150Q1120 168 1060 170Q1000 172 944 176Q888 180 914 212Q940 244 966 282Q992 320 982 360Q972 400 946 430Q920 460 886 490Q852 520 816 550Q780 580 748 600Q716 620 668 632Q620 644 584 632Q548 620 504 602Q460 584 438 622Q416 660 398 700Q380 740 330 760Q280 780 240 788Q200 796 150 802Q100 808 -20 808M326 160Q336 140 358 146Q380 152 396 166Q412 180 426 202Q440 224 440 242Q440 260 410 258Q380 256 360 240Q340 224 328 202Q316 180 326 160ZM1240 -20Q1252 60 1238 110Q1224 160 1192 178Q1160 196 1120 208Q1080 220 1064 270Q1048 320 1032 360Q1016 400 988 428Q960 456 930 482Q900 508 870 534Q840 560 804 590Q768 620 740 640Q712 660 666 678Q620 696 576 708Q532 720 492 740Q452 760 416 774Q380 788 330 804Q280 820 200 840M1460 72Q1416 140 1388 174Q1360 208 1336 234Q1312 260 1286 292Q1260 324 1230 356Q1200 388 1168 414Q1136 440 1098 466Q1060 492 1030 512Q1000 532 970 556Q940 580 906 610Q872 640 842 670Q812 700 786 724Q760 748 726 774Q692 800 620 840M1468 280Q1404 340 1382 362Q1360 384 1328 412Q1296 440 1258 466Q1220 492 1190 510Q1160 528 1120 552Q1080 576 1050 596Q1020 616 990 642Q960 668 930 700Q900 732 878 756Q856 780 800 844M1460 488Q1380 524 1340 546Q1300 568 1260 594Q1220 620 1188 650Q1156 680 1136 720Q1116 760 1080 840M1460 552Q1380 580 1340 602Q1300 624 1274 652Q1248 680 1264 728Q1280 776 1300 844

Main depth lines
M80 -24Q60 -8 50 -2Q40 4 26 12Q12 20 -20 32M904 -20Q840 20 798 40Q756 60 726 80Q696 100 660 130Q624 160 582 174Q540 188 500 168Q460 148 420 126Q380 104 330 102Q280 100 274 140Q268 180 288 220Q308 260 334 298Q360 336 340 368Q320 400 272 410Q224 420 182 436Q140 452 110 476Q80 500 56 530Q32 560 -28 620M986 70Q1004 60 1022 60Q1040 60 1070 70Q1100 80 1106 90Q1112 100 1096 112Q1080 124 1050 124Q1020 124 1000 114Q980 104 974 92Q968 80 986 70ZM702 310Q736 280 788 270Q840 260 882 280Q924 300 932 344Q940 388 912 424Q884 460 852 488Q820 516 790 538Q760 560 710 574Q660 588 638 554Q616 520 622 470Q628 420 648 380Q668 340 702 310ZM108 680Q116 660 148 650Q180 640 220 648Q260 656 280 674Q300 692 290 708Q280 724 250 732Q220 740 186 740Q152 740 126 720Q100 700 108 680ZM1360 -24Q1328 60 1314 108Q1300 156 1270 184Q1240 212 1204 236Q1168 260 1148 290Q1128 320 1104 358Q1080 396 1050 424Q1020 452 990 476Q960 500 924 530Q888 560 854 590Q820 620 790 646Q760 672 724 696Q688 720 654 738Q620 756 580 772Q540 788 492 804Q444 820 360 844M1460 412Q1388 460 1354 482Q1320 504 1280 528Q1240 552 1200 576Q1160 600 1130 622Q1100 644 1070 674Q1040 704 1010 740Q980 776 936 840
```

**Soundings.** Numbers in 13 / 18, italic, `--ink-2`, tabular, centred on their point. Points are in the units of the viewBox. Multiply by the drawn scale: 1.111 on the Overview, 1.4 on the port page. Do not scale the text itself.

| x, y, depth | x, y, depth | x, y, depth |
| --- | --- | --- |
| 180, 158, 30 | 44, 415, 34 | 186, 700, 35 |
| 433, 103, 34 | 279, 365, 35 | 482, 700, 42 |
| 720, 166, 38 | 653, 450, 34 | 728, 629, 42 |
| 1085, 150, 38 | 957, 391, 38 | 974, 719, 58 |
| 1363, 114, 50 | 1248, 425, 54 | 1314, 653, 70 |

Leave out the ones that would run into text: 44, 415 and 279, 365 and 728, 629 on the Overview, and 180, 158 on the port page. The map covers most of the soundings on the right of the Overview.

### Status panel

"Each port against its own past year". The panel that crosses the seam, 1322 wide at 1440 and 366 at 390.

#### Summary, 1440

Padding 26 28 30, 18 between the parts.

- Head: the title (22 / 28) on the left, the data date on the right, on one baseline.
- Counts: a row on one baseline, 36 apart, in the order High, Elevated, Normal. Each is the mark (14), 7, the count (29 / 33, weight 300), 7, the word (14 / 20). Values drawn: 2, 12, 62. At the far right "of 76 monitored ports" in 14 / 20 `--ink-2`.
- 14 below, the strip: 1266 wide, 12 high, one bar per status in the same order, 2 between them. The widths are in proportion to the counts. Fill with the status colours.

If a monitored port has no status, add a fourth group "No status" at the end, with the dashed ring and an `--ink-2` bar.

#### Ports with status High, 1440

A row under the summary, 1px `--line-card` on top. Two cells of 661 with 1px `--line-card` between. Padding 22 46 24 28, 24 between the two sides, centred vertically.

- Left: the port's name as a large text link with arrow, 6 below it the status label, medium: "High", "+56% against normal".
- Right: the percentile bar, 330 wide.

| Port | Waiting | Median | 75th | 90th | Against normal |
| --- | --- | --- | --- | --- | --- |
| Sabine Pass | 23.4 | 14.3 | 17.3 | 21.3 | +56% |
| Corpus Christi | 6.4 | 3.2 | 4.6 | 6.4 | +79% |

Corpus Christi is High because 6.4 equals its 90th percentile. The rule is "at or above".

How many ports are High changes with the data. Proposal: two cells per row, sorted by ships waiting, at most four, then a link "All ports with status High" that sorts the table. With one port, its cell takes the full width. With none, leave the row out and say under the strip "No port was High on this date."

#### 390

Summary padding 20 16 22, 14 between the parts. The title is 20 / 26, the data date 4 below it. Counts: mark 10, count 22 / 28, word 13 / 20, 20 apart. The total wraps to the left on its own line. The strip is 10 high and 12 below the counts.

Each High port is one row that can be pressed, at least 76 high, padding 0 14 0 16, 12 between the parts, 1px `--line-card` on top. Left: the name (16 / 22, weight 500, `--accent`), 4, the status label, small. Right: "23.4" (22 / 28 italic, `--waiting-text`) over "ships waiting" (12 / 16, `--ink-2`), then chevron-right 18 in `--accent`. There is no percentile bar.

### Percentile bar

Shows one port's queue against its own past 365 days. It comes in two sizes. Neither may be used to compare lengths between ports.

#### Full size

104 high, any width: 330 in the status panel, 948 on the port page, 308 on the port page at 390.

**Scale.** It starts at 0. Its end is the largest of three numbers: the 90th percentile times 1.25, the ships waiting times 1.1, and 1. A value sits at `value / end x width`. For Sabine Pass the two candidates are 26.6 and 25.7, so the bar ends at 26.6, and 23.4 ships end at 290 of 330.

| Part | y | Rule |
| --- | --- | --- |
| Count | 0 to 28 | "23.4" in 22 / 28 italic, tracking -0.025em, 6 gap, "waiting" in 13 / 28 italic. Both `--waiting-text`. 8 to the right of the pointer. When the bar passes 72% of the width, 8 to the left of it |
| Pointer | 6 to 42 | 1.5px `--waiting`, at the end of the bar |
| Queue bar | 34 to 42 | from 0 to the count, `--waiting` |
| Zones | 46 to 60 | from 0 to the 75th `--zone-normal`, 75th to 90th `--zone-elevated`, 90th to the end `--zone-high`. 2 of space between zones |
| Status marks | 48 to 58 | size 10, in the middle of each zone. Left out where a zone is under 16 wide |
| Ticks | 46 to 68 | 1px `--ink` at the median, the 75th and the 90th |
| Labels | 72 to 104 | 12 / 16, the name in `--ink-2` over the figure in `--ink` |

"Median" is right aligned to its tick. "75th" is centred on its tick. "90th percentile" is left aligned to its tick. So the three do not collide while the 75th is close to one of them.

If the percentiles are missing, draw only the count, the pointer and the bar, with the reason under it.

#### Inline size

20 high. 180 wide in the table, 342 in a stacked row.

**Scale.** The 90th percentile always stands at three quarters of the width. So the end is the 90th percentile times 4/3.

| Part | y | Rule |
| --- | --- | --- |
| Queue bar | 6 to 13 | `--waiting` |
| Baseline | 13.5 | 1px `--ink-2` at 45%, full width |
| Median tick | 14 to 17 | 1px `--ink` |
| 75th tick | 14 to 19 | 1px `--ink` |
| 90th tick | 1 to 20 | 1px `--ink` |

A queue above the scale fills the width and ends in a point 7 long: `M0 6H{w-7}L{w} 9.5L{w-7} 13H0z`.

Text for screen readers: "23.4 waiting. Median 14.3, 75th percentile 17.3, 90th percentile 21.3."

### Map section

Anchor `#map`, the target of "See the map".

#### 1440

1322 wide, starts 32 below the space the panel leaves, 32 between head and map.

**Head.** Two sides on one bottom line, 22 padding right.
- Left, 640 wide: section title "Where ships were waiting", lede "The mark is each port’s status against its own past year. The bigger it is, the more ships were waiting."
- Right: the label "Region, for the map and the table" (13 / 20, weight 500), 8 lower a medium segmented control: "All 76", "East Coast 26", "Gulf Coast 23", "West Coast 19", "Great Lakes 6", "Hawaii 2".

**Map.** 1278 x 760, centred (806 in the picture, see below). 20 below it the status counts as medium status labels, 24 apart: "Normal 62 ports", "Elevated 12", "High 2".

#### 390

Padding 0 24, 20 between the parts. Heading 32 / 36, lede 16 / 24. The filter is a select with the label "Region, for the map and the list" and the value "All regions, 76 ports". The map is 342 x 216. Under it, 16 apart: the status counts as small labels, then a row with the Hawaii note at the left and the size scale at the right.

#### Drawing rules for the US map

**The map itself.** The app draws its maps with Leaflet in Web Mercator. That gives zoom, pop-ups and the keyboard. The picture of the Overview was drawn in another projection, a conic one, so its country looks a little different in the north. Do not copy its outline. Everything else holds: colours, mark sizes, labels, size scale and notes.

- The first view fits the lower 48 states: 24.5 to 49.4 north, 124.8 to 66.9 west. In Web Mercator that shape is about 0.55 times as high as it is wide: 700 at 1278, 187 at 342.
- Map height at 1440: 760, so that the Hawaii note and the size scale stand in open water below the coast (proposal). At 390: 216 as drawn.
- `s = map width / 1322` in the formulas below, 0.967 at 1440 and 0.259 at 390. It follows the width of the map, not the zoom.

**Land.** `--land`, outline 1px `--coast` on screen (0.75 under 560 wide). Round joins. No state borders, no names of states, no tiles.

**First view and zoomed view.** The first view shows the land of the US alone, without a frame. The water has no fill, the page shows through. That is what gives the page its quiet shape, so leave Canada and Mexico out there, also when the map file has them.

As soon as the map is closer than the first view, by a region or by hand, land runs off its edge. Then it needs three more things, faded in with `--hover`: water filled with `--water`, a frame of 1px `--ink-2`, and the land of the neighbour countries in the same `--land`, without a name or a border. "All 76" takes them away again.

**Marks.** One per port, in its status colour and shape, with an outline of 1.25px `--page` (0.75 under 560) that keeps neighbours apart.

The area grows with the number of ships waiting. In px on screen:

```text
unit = 2.9 x s^0.45
R    = unit x sqrt(ships waiting)
```

R does not change with the zoom. So zooming in pulls close ports apart. R is at least 2.3, or 1.7 under 560 wide. The power 0.45 makes marks shrink more slowly than the map. At 1278 wide the unit is 2.86, so Houston's 51.4 ships give R 20.5. At 342 wide the unit is 1.58 and Houston gets 11.3.

The three shapes have the same area for the same R:

| Status | Shape around the port's point |
| --- | --- |
| Normal | circle with radius R |
| Elevated | triangle, 2.694 R wide and 2.333 R high, its top 1.4 R above the point |
| High | diamond, 1.253 R from the middle to each corner |

A port without a figure gets the dashed ring, size 10 (proposal).

**Order.** Draw large marks first and small ones last, so none is hidden: 20 ships and more, 10 to 20, 5 to 10, 2 to 5, under 2. Sorting all ports by ships waiting, highest first, does the same.

**Labels.** Name in weight 500 `--ink`, 5 gap, the figure in weight 500 italic `--waiting-text`. 13 / 16, or 12 / 16 under 560. Never wrap them. The label stands 6 from the edge of the mark, centred on it.

The places in the picture were set by hand for its projection and its date. Do not copy them. Use this rule for every date and every zoom:

1. Take the ports in view by ships waiting, highest first.
2. Try right, left, above, below. Take the first place that covers no other label and no mark larger than R 5, and that stays inside the map.
3. Skip the port if none fits.
4. In the first view stop at 9 names over 1000 wide, 7 over 760, 5 over 620 and 3 below. After a zoom, name every port that has room.

Under 560 wide "Los Angeles-Long Beach" is written "LA-Long Beach". A name drawn above or below its mark is centred on it. The picture has lead lines at New Orleans and Corpus Christi. The rule needs none.

**Hawaii.** The two ports are not on the map. A note at the lower left, 18 x s from the bottom: "Hawaii, off this map" (12 / 16, `--ink-2`), then per port a small mark, the name and the figure (13 / 16): "Barbers Point 1.9", "Honolulu 0.0".

**Size scale.** At the lower right, 18 x s from the bottom: "Ships waiting" (12 / 16, `--ink-2`), 6 lower three rings for 50, 20 and 5 ships, drawn with the same formula, standing on one point, 1px `--ink-2`, each with a thin line to its number (12 / 16 italic, `--ink`).

Under 560 both notes move below the map.

#### Region picked

- The map zooms to the ports of the region: fit their bounds with 40 of padding (24 at 390), 300ms, at once with reduced motion. It shows only the ports of the region and names every port that has room.
- The table shows the same region. The counts of the key and the table change with it.
- "All 76" brings the first view back. "Hawaii 2" zooms to the two islands, and the Hawaii note goes away while they are in view.
- The choice goes into the address as `region`, so it can be shared. "All" leaves it out.
- The status panel does not change. It is about the whole country.

#### Press a port

The mark is a button with the name "Houston, 51.4 ships waiting, Normal". Its touch area is at least 24 at 1440 and 44 at 390. Where two areas overlap, the smaller mark wins.

A press puts a ring on the mark and opens a card with the figures of the port and a link to its page. At 1440 the card stands beside the mark, at 390 under the map. It is drawn and described under "A port mark is open" in the last part.

### Port table

#### 1440

1322 wide, starts 76 below the map section, 28 between head, table and foot.

**Head.** "Ports with the longest queues" (29 / 33, weight 300, with the marker), and the data date at the right, 12 from the edge.

**Columns.** 1298 between the paddings of 12.

| Column | Width | Alignment | Cell |
| --- | --- | --- | --- |
| Port | the rest, 350 | left | name (weight 500), 10, code (mono 11, `--ink-2`) |
| Region | 116 | left | `--ink-2` |
| Ships waiting | 116 | right | weight 500 italic, `--waiting-text` |
| Against its own year | 236, padding 32 left | left | percentile bar, inline, 180 wide. In the head, "90th" (mono 11) stands over the 90th line |
| At berth | 88 | right | |
| Status | 140, padding 32 left | left | status label, medium |
| Change, 7 days | 128 | right | signed |
| Against normal | 124 | right | signed, in percent |

Rows are 44 high. All columns except the bar can be sorted. The first order is "Ships waiting", highest first. Missing figures go last in both directions.

Twelve rows are drawn:

| Port | Code | Waiting | At berth | Status | Change | Against normal |
| --- | --- | --- | --- | --- | --- | --- |
| Houston | USHOU | 51.4 | 57.6 | Normal | +6.0 | +9% |
| Sabine Pass | USNSS | 23.4 | 3.6 | High | +3.8 | +56% |
| New Orleans | USMSY | 17.4 | 34.8 | Normal | −2.8 | −24% |
| Port of Virginia | USNFF | 14.3 | 3.4 | Normal | −3.9 | 0% |
| Galveston | USGLS | 13.0 | 3.0 | Normal | −2.7 | −5% |
| Port Aransas | USTZS | 12.1 | 3.8 | Normal | +0.1 | +7% |
| Plaquemines | none | 12.0 | 3.6 | Elevated | +1.9 | +36% |
| Longview | USJLG | 11.5 | 2.9 | Normal | 0.0 | +17% |
| Los Angeles-Long Beach | USLAX | 11.2 | 28.7 | Normal | −1.7 | −13% |
| Mobile | USMOB | 10.5 | 12.7 | Normal | −0.7 | +10% |
| Baltimore | USBAL | 8.5 | 14.5 | Elevated | +0.1 | +35% |
| Freeport, TX | USXAS | 8.5 | 4.1 | Normal | +1.0 | −25% |

**Foot.** Padding 0 12. Left: the button "Show all 76 ports", 14, "Top 12 by ships waiting" (14 / 20, `--ink-2`). Right, 620 wide, 13 / 20 `--ink-2`: "Ship counts are daily averages. The bar shows ships waiting against the port’s own past 365 days: short ticks at the median and 75th percentile, a full line at the 90th."

The button shows all rows in place and then reads "Show the top 12" (proposal). With a region picked it says "Show all 23 ports".

The whole row leads to the port. Make the name the link and stretch its area over the row, so there is one tab stop per row.

#### 390

A list of stacked rows, 342 wide. It starts 64 below the map notes, 20 between the parts. Heading "Ports with the longest queues" 32 / 36, 10 lower the data date. Then a select with the label "Sort by" and the value "Ships waiting, most first". Six rows. Then the button, 342 x 46, and 14 lower the note, which starts "Top 6 by ships waiting. Counts are daily averages." The band ends 56 below.

A row has padding 14 0 16 and 1px `--line` below, 12 between its three parts:

1. Left: name (14 / 20, weight 500), 8, code; 4 lower the status label. Right: the figure (22 / 28 italic, `--waiting-text`) over "ships waiting" (12 / 16, `--ink-2`).
2. The inline percentile bar, 342 wide.
3. Three facts, spread over the width: "At berth", "Change, 7 days", "Against normal". The name is 12 / 16 `--ink-2`, the figure 1 lower in 14 / 20.

Hover and selected washes reach 12 past the row on both sides. The region is not shown.

### Does it match the official count?

#### 1440

Dark band. Rails at x 59, 389.5 and 1381.

**First column,** 330.5 wide: the title with the marker, the lede "The US Department of Transportation counts container ships waiting for a berth. We count the same ships our own way and compare.", and 24 lower the large link "How we checked".

**Second column,** 948 wide, 40 between the parts:

1. The validation chart, 948 x 300, in a chart frame. Title "Savannah, our count against the official one". Date label "Latest day compared", "Sep 22, 2026". Legend "Official BTS count", "DockWise count". Footnote "Container ships waiting for Savannah on 131 dates, January 2024 to September 2026. None of these dates set a counting rule."
2. Three large figures, each 297 wide, 28 apart, without a key:

| Label | Figure | Note |
| --- | --- | --- |
| Correlation at Savannah | 0.95 | "1 would mean the two counts always move together." |
| Dates within 2 ships at Savannah | 97% | "The official mean is 4.2 ships and ours is 4.4." |
| Correlation for all US ports | 0.94 | "Same dates. The official mean is 14.3 ships and ours is 15.6." |

3. One sentence, 14 / 20, at most 620 wide: "The official count leaves out tankers, bulk ships and car carriers, so that part of our queue has no outside check."

#### 390

Padding 60 24 52, 28 between the parts. The lede is `--ink-2`. The chart is compact, 342 x 240, with the footnote "131 dates, January 2024 to September 2026. None of these dates set a counting rule."

The three results are rows with 1px `--line` between, above and below, padding 14 0, 16 between the sides. Left, 92 wide: the figure, 29 / 40, weight 300. Right: the label (14 / 20, weight 500), 2 lower the note (13 / 20, `--ink-2`).

Then the sentence about the limit, and 10 lower the link "How we checked", 44 high.

#### Drawing rules for the validation chart

| | 1440 | 390 |
| --- | --- | --- |
| Size | 948 x 300 | 342 x 240 |
| Margins: left, right, top, bottom | 32, 92, 26, 30 | 32, 8, 26, 30 |
| Plot | 824 x 244 | 302 x 184 |

**Vertical scale.** From 0. Take the largest figure of both series, at least 1, times 1.02. Try the steps 1, 2, 5, 10, 25, 50, 100 and take the first that needs five steps or fewer, else 200. The top is the figure rounded up to a whole step. Savannah: step 5, top 25.

**Horizontal scale.** By date, from January 1, 2024 to the last day compared. The official count comes about once a week, not every day.

**Lines.** 2px, round joins and caps. The official count in `--chart-official`, then ours in `--waiting` on top of it. A line stops where two dates are more than 21 days apart.

**Axis.** 1px `--chart-axis`. A tick at the first day of every quarter, 4 long. Ticks with a label are 9 long: January and July, only January at 390. Labels "Jan 2024" in mono 11 / 16, 13 below the axis. Grid lines 1px `--chart-grid` at every step except 0.

**Other labels.** "Container ships waiting" at the top left corner, 12 / 16, `--ink-2`. Step numbers 12 / 16, right aligned, 8 left of the plot. End labels 10 right of the plot: "Official 2" and "Ours 2.3" in italic, name `--ink-2`, figure `--ink` weight 500. If they are closer than 16, push them apart around their middle, and keep the lower one above the axis.

**At 390** the end labels drop out. The legend shows the last figures instead.

**Readout.** "Official" and "Ours" for the date nearest to the pointer. The official count has no decimals.

**Table.** Date, Official, Ours. Newest first. Note: "Container ships waiting. Newest first. 131 dates in all."

### Go further than one day

#### 1440

Light band, three rails. First column: the title, the lede "Four more pages use the same counts."

Second column: a slab, 991.5 wide, `--surface`, radius 4, `--shadow-panel`. Two by two cells with 1px `--line-card` between. Each cell is 495 wide and at least 345 high. It is one link.

A cell has a picture area, 192 high with 22 padding left and right and 14 on top, and the text: padding 24 22, title (22 / 26, tracking -0.025em), 10 lower the line (14 / 20, `--ink-2`). Hover: the title turns `--accent`. Focus: the outline is drawn inside, offset -2.

| Title | Line | Target | Picture |
| --- | --- | --- | --- |
| Compare ports | "Put up to four ports side by side over 90 days, a year or the whole archive." | `/compare` | three bars |
| Check the alerts | "Days when a queue passed the 95th percentile of the port’s own past year, with any listed event at the same time." | `/alerts` | one stacked flagged period |
| Ask the advisor | "Put a question in plain words. Each answer names its data date, and its numbers are checked against the data." | `/advisor` | a question and an answer |
| Read the methods | "The sources, the rules, the models and how well they scored are all on one page." | `/methods` | three figures |

**Pictures.**

- *Bars*, 10 apart. Text line 14 / 20: the name at the left, the figure at the right (italic, weight 500, `--waiting-text`). 6 lower a track, 16 high, `--wash-bar`, filled with `--waiting`. Houston 51.4 fills 100%, Sabine Pass 23.4 fills 46%, New Orleans 17.4 fills 34%. The fill is the figure divided by the largest of the three.
- *Flagged period*: see the port page, stacked form, with the port's name first and no line below. "Sabine Pass", "Sep 6 to 7, 2026", 29.3 against a threshold of 22.1, "Coincides with Tropical Storm Edouard (Sabine-Neches Waterway and Lake Charles)".
- *Talk*, 10 apart, 12 / 17, bubbles at most 253 wide, padding 6 9, radius 4. The question at the right on `--wash-question`: "Is Houston busier than usual?" The answer at the left on `--surface` with a 1px `--line-card` ring, after an 18 x 18 mark (radius 2, fill `--accent`, "D" in `--accent-ink`, 10 / 12, weight 600): "A little. On September 30, 2026 it had 51.4 ships waiting. The median day of the past year had 45.9."
- *Figures*, 44 apart: "1,065" days in the archive, "76" monitored ports, "131" dates checked. 38 / 38, weight 300; the label 8 lower, 14 / 20, `--ink-2`.

Hide the picture of the talk from screen readers. It is an example, not an answer from the API.

#### 390

Padding 60 24, 24 between head and slab. The slab is 342 wide, `--surface`, radius 4, with `--shadow-panel` (drawn with the ring only; use the same token as at 1440). Four rows, 1px `--line-card` between. Padding 16 14 18 16, 16 before the arrow (arrow-right 18, `--accent`). Title 16 / 24, weight 500, `--accent`; 3 lower the line, 14 / 20, `--ink-2`. No pictures. The lines are shorter:

- Compare ports: "Up to four ports side by side, over 90 days, a year or the whole archive."
- Check the alerts: "Days when a queue passed the 95th percentile of the port’s own past year."
- Ask the advisor: "Put a question in plain words. Each answer names its data date."
- Read the methods: "The sources, the rules, the models and how well they scored."

### Everything that can be pressed

| Element | Target |
| --- | --- |
| "See the map" | `#map` on this page |
| "Compare ports" (button and slab) | `/compare` |
| Port name in the status panel | `/ports/{slug}` |
| Region choices, region select | filters map and table, sets `?region=` |
| Mark on the map | opens the card with a link to `/ports/{slug}` |
| Column heads, "Sort by" | sorts the table |
| Row of the table or list | `/ports/{slug}` |
| "Show all 76 ports" | shows all rows |
| "How we checked" | `/methods#validation` (proposal for the anchor) |
| "Show the figures as a table" | opens the table |
| "Check the alerts", "Ask the advisor", "Read the methods" | `/alerts`, `/advisor`, `/methods` |

A ship on the hero map is not pressable. The map is a picture with a text alternative: "Map of the waters off Houston with 49 ships waiting and 55 at berth."

### Where the figures come from

All paths start with `/api/v3`.

| Figure or label | Endpoint | Field |
| --- | --- | --- |
| Data date everywhere | `GET /meta` | `as_of` |
| "83 days ago" | `GET /meta` | `freshness.days_old` |
| "76 monitored ports", "All 76" | `GET /meta` | `ports_monitored` |
| "49", "49 waiting" | `GET /ports/houston/vessels` | count the `items` whose `state` is "waiting" |
| "55 at berth" | same | count of `state` "berth" |
| "1 idle for over 30 days" | same | count of `state` "idle" |
| "23:00 UTC on Sep 30, 2026" | same | `as_of_hour` |
| Dots on the hero map | same | `items[].lat`, `lon`, `state` |
| Status counts, strip, key of the map | `GET /ports?monitored=true` | count `ports[].status` |
| High ports | same | `ports[]` with `status` "high" |
| "+56% against normal" | same | `vs_normal_pct` |
| Percentile bars | same | `waiting`, `normal.waiting_median`, `normal.waiting_p75`, `normal.waiting_p90` |
| Counts of the region filter | same | count `ports[].region` |
| Marks on the US map | same | `lat`, `lon`, `waiting`, `status` |
| Table: port, code, region | same | `port`, `locode`, `region` |
| Table: ships waiting, at berth | same | `waiting`, `at_berth` |
| Table: change, 7 days | same | `change_vs_prior_7d` |
| Validation lines | `GET /validation` | `series[]`: `date`, `bts_awaiting_berth`, `waiting_container_mean`. Keep `port` "Savannah" and `segment` "Savannah, held-out period" |
| "131 dates", "Latest day compared" | same | number of those points, the last `date` |
| 0.95, 97%, 4.2, 4.4 | same | `agreement[]` with `segment` "Savannah awaiting berth, held-out period" and `measure` "waiting_container_mean": `pearson`, `within_2`, `official_mean`, `ais_mean` |
| 0.94, 14.3, 15.6 | same | the row with `segment` "All U.S. ports awaiting berth, held-out period" and the same `measure` |
| Bars in the slab | `GET /ports` | the three highest `waiting` |
| Flagged period in the slab | `GET /anomalies?limit=50`, the first item with an `event` | `port`, `date`, `end_date`, `peak_date`, `observed` (peak), `expected` (threshold), `event` |
| "1,065 days in the archive" | `GET /meta` | `days_built` |

The correlation for all US ports is 0.945 in the data. The design shows 0.94, which is what `toFixed(2)` returns. Rounding by hand gives 0.95. Keep `toFixed(2)`, so that all pages show the same.

`agreement[]` is typed as a free record. Read it with care, and leave the figures out if a row is missing.

#### What the API does not supply

| Needed | What to do |
| --- | --- |
| Outline of the United States | A static file in the app, made from US Census shapes. No map tiles from another site. |
| Coast, anchorage outlines and place names for the hero map | Static files, see the port page |
| The hourly count as a field | Count the ship list as shown above. `waiting` in `/ports` is the daily average, not this count. |
| Places for the map labels | The rule above |
| The depth drawing | The paths above |
| Which port the hero shows | Fixed, or the highest `waiting` |
| Short names such as "LA-Long Beach" | A small list in the app |
| The example talk | Fixed text. Update its figures with the data date, or it goes stale: fill in `waiting` and `normal.waiting_median` of Houston. |
| "January 2024 to September 2026" | Write it from the first and last date of the points |
| A list of events with dates, places and sources | The API gives only the name of an event, in `event` of a flagged period |

### Loading, errors and gaps

Headings, controls and frames appear at once at their final height. The area of a figure says in words what is being loaded. No grey placeholder numbers, no zeros.

The States part has the drawings and the words: loading, the API not reachable, one failed section, a refresh that failed. The hero map and the table do not depend on each other, so one can fail alone.

A port with a missing figure stays in the table with a dash.

### Dark version

Drawn at 1440 down to the port table. The layout does not change. What does:

| Part | Light | Dark |
| --- | --- | --- |
| Hero | dark | the same |
| Map and table band | `--page` light | `--page` dark, plus 1px `--line` on top, because two dark bands meet |
| Status panel | white, shadow at 20% | `--surface` `#111f2b`, shadow `#000000` at 60%, ring `#eaf1f4` at 14% |
| Links | navy | buff |
| Marks, bars | light values | dark values of the same names |
| Figures of ships waiting | `#a0279b` | `#eda6f0` |
| Land | buff `#f3e8c6` | dark olive `#2b2a1f`, coast `#8b8463` |
| Outline of the map marks | light page colour | dark page colour |
| Chosen region | white | `--ink` at 16% |
| Rails | `--ink` at 40% | `#eaf1f4` at 22% |

The three bands below the table are not drawn in dark. Proposal: the validation band stays as it is, "Go further than one day" turns to the dark `--page`, the slab uses `--surface`, and each band gets 1px `--line` on top.

## Port page

![Port page, 1440 wide](images/port-1440.webp)

Route `/ports/{slug}`, for example `/ports/houston`. Document title "Houston · DockWise". The design uses Houston. Every figure and sentence below changes with the port.

The page goes from the short answer to the detail: the queue on the data date, how unusual it is, where the ships were, the past 90 days, the next 14, one ship's own wait, and the days that were flagged.

Shared parts are in Foundations and shell. The percentile bar is described in the Overview part. Sizes are rounded to whole pixels.

### Page order at 1440

| Part | Surface | Padding | Line on top |
| --- | --- | --- | --- |
| Header and page head | dark | 404 high in total | |
| Key figures panel | on the seam | reaches 56 into the head | |
| Where the ships were | light | 16 top, 60 bottom | none |
| Queue history | light | 56, 56 | 1px `--line` |
| Forecast | light | 56, 56 | 1px `--line` |
| How long one ship waits | light | 56, 56 | 1px `--line` |
| Recent flagged periods | light | 56 top, 48 bottom | 1px `--line` |
| End of the body | light | 24 | |
| Footer | light | see the shell | 1px `--line` |

The lines run across the full window. Every section has the same two columns: heading and lede in 330.5, content in 991.5 with 22 padding at the left. Titles are 29 / 33 at 1440 with the marker, 32 / 36 at 390 without it. The page is about 4450 high.

At 390 every section is one column: padding 44 24 40, 24 between heading and content, 1px `--line` on top. Differences are noted below.

### Page head

#### 1440

Dark, 404 high, with the depth drawing at scale 1.4 behind it and the two outer rails from y 48. No nav item is current.

A row from x 59, 1322 wide, 52 under the header, 22 padding right, both sides on one bottom line.

Left, 14 between the parts:

1. Breadcrumb "Overview / Gulf Coast / Houston", 22 padding left.
2. The port's name, `h1`, 96 / 96, weight 300, tracking -0.035em. It is 15 from the rail, not 22, so that the stem of a large letter lines up with the text below. The marker on the rail is 3 wide and leaves 8 free at top and bottom.
3. Facts, 6 lower, 22 padding left, 24 apart, centred: the status label, large ("Normal"); the region (14 / 20); the code (mono 13 / 20); the data date with "Archive, 83 days old".

Right: the button "Compare with other ports", outline strong, large.

**Long names.** Up to 16 characters use 96. Longer names use 64 / 68 at 1440 and 40 / 44 at 390, and wrap at spaces. Let the head grow with a second line instead of fixing it at 404. A port without a code shows no code and no gap.

#### 390

Phone header, then padding 8 24 0:

1. Back link, 44 high: arrow-left 16, 8, "Overview", both `--ink-2`.
2. Name, 60 / 64, tracking -0.035em.
3. 10 lower: status label, medium, region, code, 18 apart. Let them wrap.
4. 8 lower the data date, then "Archive, 83 days old" on the same line.
5. 22 lower the button, 342 x 46.

The band ends 88 below, of which the panel covers 56. No depth drawing and no rails.

### Key figures panel

#### 1440

1322 wide, on the seam. Two cells with 1px `--line-card` between.

**Left, 330.5 wide,** padding 28 22, centred vertically. An extra large figure: label "Ships waiting" with the magenta dot, "51.4" in 96 / 96 italic, note "Daily average, Sep 30, 2026".

**Right, 991.5 wide.**

Top: padding 24 22, 10 between the parts. The title "Against its own past year" (22 / 28), the full percentile bar, 948 wide, and 6 lower one sentence in 14 / 20 `--ink-2`: "The queue is below the 75th percentile of the past 365 days, so the status is Normal."

Bottom: three cells of 330.5 with 1px `--line-card` on top and between. Padding 20 0 22 22. Medium figures:

| Label | Key | Figure | Note |
| --- | --- | --- | --- |
| Ships at berth | teal square | 57.6 | "Daily average" |
| Change in ships waiting | none | +6.0 | "Last 7 days against the 7 before" |
| Against normal | none | +9% | "Normal is the past year’s mean, 47.1" |

**The sentence** comes from `status`:

| Status | Sentence |
| --- | --- |
| normal | "The queue is below the 75th percentile of the past 365 days, so the status is Normal." |
| elevated | "The queue is at or above the 75th percentile of the past 365 days, so the status is Elevated." |
| high | "The queue is at or above the 90th percentile of the past 365 days, so the status is High." |
| null | "This port has no status." with the reason, if the API gives one |

Only the first is drawn. One exception for a very quiet port: Elevated needs at least 1 ship waiting and High at least 2. A port can be above its percentile and still be Normal. Then write "Too few ships were waiting for a status above Normal."

#### 390

366 wide, margin 12. The parts stand above each other with 1px `--line-card` between:

1. Padding 20 16 22, 18 between: the extra large figure (still 96 / 96), then the title in 20 / 26, 8, the bar, 308 wide, 12, the sentence. The panel's content is 334 wide; the bar is narrower so that "90th percentile" fits at the right.
2. Padding 16 16 18: "Ships at berth".
3. Two cells of 183, padding 16 10 18 16: "Change, 7 days" with "Against the 7 days before", and "Against normal" with "Past year’s mean, 47.1".

### Where the ships were

#### 1440

First column: title, the lede "Positions at 23:00 UTC on Sep 30, 2026, the last hour in the data. 49 ships were waiting and 55 were at berth.", 20 lower the medium link "List the 105 ships" with a chevron-down 14. A chevron opens something in place. An arrow leads to another page.

Second column: the map, 958 wide.

#### 390

Padding 0 24 44, no line on top, 20 between the parts. The map is 342 wide, with legend and footnote under it. Then the link "List the 105 ships" with a chevron-down, 44 high.

The link opens the list in place, under the map. The list itself is described with the open states.

#### Drawing rules for the port map

**Frame.** The app draws the map with Leaflet in Web Mercator. The picture uses a plain grid of latitude and longitude, true to scale in the middle. Over one harbour the two look the same.

For Houston the area is longitude -95.4691 to -94.2209 and latitude 28.9327 to 29.8621. The drawing units are 991 x 846.9. Its other sizes are on screen.

| | 1440 | 390 | Hero, 1440 |
| --- | --- | --- | --- |
| Total width | 958 | 342 | 761 |
| Space around the map: left, right, top, bottom | 60, 10, 10, 30 | none | none |
| Map | 888 x 759 | 342 x 292 | 761 x 650 |
| Scale `s`, map width / 991 | 0.896 | 0.345 | 0.768 |

All widths below are px on screen and do not change with the zoom.

**Layers, from back to front.**

| Layer | Look | Under 560 wide |
| --- | --- | --- |
| Water | `--water` | same |
| Anchorage tint | `--anchorage-tint` | same |
| Anchorage outline | 1.25px `--waiting`, dash 6 4 | same |
| Land | `--land` | same |
| Grid | 1px `--graticule`, at every 20 minutes of latitude and longitude | off |
| Coastline | 1px `--coast`, round joins, only where land meets water, not along the frame | same |
| Ships at berth | square 7 x 7, `--berth`, 1px `--ink` outline | 4.5 x 4.5, outline 0.6 |
| Ships idle | ring r 4, 1.75px `--status-normal`, filled with `--water` | r 2.75 |
| Ships waiting | dot r 4.5, `--waiting`, 1px `--water` ring | r 2.75, ring 0.5 |
| Frame | 1px `--ink-2` around the map | same |

Marks do not grow with the ship. Waiting ships lie on top.

Anchorages lie under the land. NOAA's shapes overlap the shore at some ports, for example New York and San Francisco, and the land hides that part.

**Scale at the edge** (560 and wider). Ticks outside the frame, on all four sides, 1px `--ink-2`. One every 5 minutes, 4 long. Every 20 minutes 8 long, with a label at the left and below: mono 11 / 16, `--ink-2`, "29°40′N", "95°00′W". Latitude labels start at the left edge of the component. Longitude labels are centred on their tick, 12 below the map.

**Scale bar.** 10 nautical miles, in two halves of 5: the first filled with `--ink`, 6 high, the second an outline of 1px `--ink`. Numbers 0, 5, 10 below in mono 11 / 16, `--ink`. "nautical miles" above at the right end, 12 / 16 (11 / 16 under 560). In Leaflet its length is `18520 / (156543.034 x cos(latitude of the map centre) / 2^zoom)`. Draw it again after a zoom, and take the longest of 1, 2, 5, 10 and 20 miles that stays under a quarter of the map width. For Houston at 1440 10 miles are 136.

It stands at the lower right, its right end 44 from the frame and its top 34 above the lower edge. Under 560 it moves to the empty corner at the upper right, 16 from the frame and 27 from the top.

**Names.** 13 / 16, or 11 / 16 under 560. They never wrap.

| Kind | Look | Houston |
| --- | --- | --- |
| Main places | `--ink`, weight 500 | Houston, Galveston |
| Other places | `--ink` | Baytown, La Porte, Texas City, Freeport |
| Water | `--ink-2`, italic | Galveston Bay, Trinity Bay; East Bay and West Bay from 700 wide |
| Anchorage | `--waiting-text`, italic, three lines | "Galveston Entrance anchorages" |

Under 560 only the main places stay, at their own positions. The gulf is not named.

Positions for Houston. "Left" means the text starts there, "right" that it ends there. The place is the middle of the line.

| Name | Latitude | Longitude | Anchor |
| --- | --- | --- | --- |
| Houston | 29.761 | -95.371 | centre |
| Houston, under 560 | 29.660 | -95.280 | centre |
| Baytown | 29.735 | -94.963 | left |
| La Porte | 29.660 | -95.038 | right |
| Texas City | 29.379 | -94.927 | right |
| Galveston | 29.232 | -94.761 | right |
| Galveston, under 560 | 29.142 | -94.960 | left |
| Freeport | 28.964 | -95.386 | centre |
| Galveston Bay | 29.568 | -94.872 | centre |
| Trinity Bay | 29.697 | -94.776 | centre |
| East Bay | 29.510 | -94.663 | centre |
| West Bay | 29.232 | -94.985 | centre |
| Galveston Entrance anchorages | 29.261, top of the first line | -94.421 | left |

These are places for the text, not the places themselves. Houston stands left of its berths, so that it covers none. Check them once against the finer outline.

**Legend.** 14 under the map (12 at 390), indented by the same 60 as the map, 20 between the items, 6 between the lines: "49 waiting", "55 at berth", "1 idle for over 30 days", "Charted anchorage", then the time in mono 11 / 16, `--ink-2`: "Sep 30, 2026, 23:00 UTC".

**Footnote.** 13 / 20, `--ink-2`, at most 620 wide, the same indent: "Ships in the last hour of the data, so the counts differ from the daily averages."

The coastline of the app shows the ship channels, so Houston needs no more than that. The outline in the picture is coarser: there the berths of the ship channel stand on land. In the app they stand at the water.

At a few ports, such as Fourchon, some berths still fall on land, because the source misses newer slips. Add a second sentence there (proposal): "The map misses some newer slips, so a few berths show on land." Show it only when a ship at berth in the list falls inside the land shapes.

#### Other ports

Only Houston is drawn. For the rest (proposal):

- **Area.** The smallest box that holds the port, all its ships and the anchorages near it, plus 5% on each side. "Near" means within 10 nautical miles of the port or of one of its ships. At least 12 nautical miles high. Widen the shorter side until the height is between 0.70 and 0.90 of the width.
- **Scale bar.** The longest of 1, 2, 5, 10 and 20 nautical miles that stays under a quarter of the map width.
- **Labels at the edge.** Every 20 minutes, or every 5 if fewer than two would show.
- **Names.** The port's own name only, until someone places more.
- **No ships.** No map. One line: "No ships at this port in the last hour of the data."
- **No charted anchorage.** By the same meaning of "near" this is so at 18 of the 76 monitored ports. The map stays without outlines, the legend leaves out "Charted anchorage", and a note says "NOAA charts no anchorage near this port. A ship counts as waiting here when it stays in one small area for at least 2 hours."

#### Press a ship

A dot opens a card. It says what the ship is, for example "Tanker, 180 m", its state, how long it has waited, and its chance of a berth within 24 hours. It never shows the name or the number of the ship. It is drawn and described under "A ship mark is open" in the last part.

Dots lie on top of each other in busy places. The list is the reliable way to reach every ship, so the dots need no tab stops of their own.

### Queue history

#### 1440

First column: title, the lede "Jul 3 to Sep 30, 2026. Every one of the 90 days had at least one ship waiting.", 28 lower three small figures, 18 apart:

| Label | Figure | Note |
| --- | --- | --- |
| Average waiting | 47.7 | |
| Peak waiting | 62.6 | "Sep 8, 2026" |
| Average at berth | 59.0 | |

Second column: the queue chart, 948 x 320. Title "Houston queue, past 90 days". Legend "Ships waiting", "At berth". Footnote "Daily averages of cargo ships and tankers. A ship that has waited for more than 30 days is idle and is left out."

If some days had no queue, the lede says "On 74 of the 90 days at least one ship was waiting." (proposal).

#### 390

The three figures stand side by side, 114 wide each: "Average", 47.7, "waiting"; "Peak", 62.6, "Sep 8, 2026"; "Average", 59.0, "at berth". The chart is 342 x 240. The range switch is 342 wide with items 44 high, between title and legend. The legend shows the last figures: "Ships waiting 51.4", "At berth 57.6".

#### Drawing rules for the queue chart

| | 1440 | 390 |
| --- | --- | --- |
| Size | 948 x 320 | 342 x 240 |
| Margins: left, right, top, bottom | 32, 104, 26, 30 | 32, 6, 26, 30 |
| Plot | 812 x 264 | 304 x 184 |

**Vertical scale.** One axis for both series, from 0. Take the largest figure of both, at least 1, times 1.02. Try the steps 1, 2, 5, 10, 20, 25, 50, 100, 200 and take the first that needs four steps or fewer, else 500. The top is the figure rounded up to a whole step. For Houston the largest is 72.7 ships at berth. Times 1.02 is 74.2. Step 10 needs more than seven, step 20 needs 3.7, so the axis runs 0, 20, 40, 60, 80.

A figure sits at `y = 290 - figure / top x 264` at 1440.

**Horizontal scale.** By date. The first day is at the left edge of the plot, the last at the right edge. One of the 90 days is 9.1 wide at 1440 and 3.4 at 390.

**Lines.** 2px, round joins and caps. At berth in `--berth` first, then ships waiting in `--waiting` on top. A day without a figure breaks the line. Never draw it as 0. Each line ends in a dot, r 4, with a 2px `--page` ring.

**Grid and axis.** Grid 1px `--chart-grid` at every step except 0. Axis 1px `--chart-axis`. Ticks go down from the axis: 4 long every 7 days counted from the first day; 9 long at the first day, at the first of a month and at the last day. Leave out a month tick in the first and the last 8% of the window.

**Labels.**

| Label | Style | Place |
| --- | --- | --- |
| "Ships" | 12 / 16, `--ink-2` | top left corner of the drawing |
| Steps | 12 / 16, `--ink-2`, tabular | right aligned, 8 left of the plot, centred on the line |
| Dates "Jul 3", "Aug 1", "Sep 1", "Sep 30" | mono 11 / 16, `--ink-2` | 13 below the axis; first left aligned, months centred, last right aligned |
| End labels "At berth 57.6", "Waiting 51.4" | 12 / 16, name `--ink-2`, 5 gap, figure `--ink` weight 500; waiting in italic | 10 right of the plot, centred on the end of the line |

End labels stay at least 16 apart. The lower one moves down.

At 390 the end labels drop out. Everything else stays.

**Readout.** Date, "Ships waiting", "At berth". See the chart frame in the shell.

**Table.** Date, Ships waiting, At berth. Newest first. "Newest first. 90 days in all."

**Range switch.** "90 days", "1 year", "All". Only the first is drawn. Rules for the others (proposal):

- Titles: "Houston queue, past year", "Houston queue, all days since July 27, 2021".
- The figures at the left and the lede follow the chosen range.
- The older part of the archive has gaps, because only some days were built. Break a line where two points are more than 21 days apart, or more than three times the usual distance if that is longer. Say under the chart "The line breaks where days are missing."
- Labels: every second month for a year ("Nov 2025"), each January for all days ("Jan 2024"). No 7-day ticks.
- Keep the old chart on screen, at half opacity, while the new range loads.

An option in the drawing adds the port's own percentiles as dashed guides: 1.25px `--ink-2`, dash 6 4, labelled "90th 58.4", "75th 52.9", "Median 45.9" at the right, with a right margin of 206. The page does not use it.

### Forecast

#### 1440

First column: title and lede: "Seven days after the data date the queue is expected to be rising: a median of 53.0 ships waiting, 1.6 more than on the data date."

The sentence comes from `summary`. "rising" and "falling" are used as they are. "about flat" reads "Seven days after the data date the queue is expected to be about flat: a median of 53.0 ships waiting, against 51.4 on the data date." (proposal).

Second column: the forecast chart, 948 x 330. Title "Houston, 14-day forecast". Date label "Forecast from", "Sep 30, 2026". No range switch. Legend "Median forecast", "80% interval", "Observed". Footnote: "The 80% interval is the range that should hold the daily average 8 times in 10. On days 13 and 14 it comes from the AR(1) baseline instead of the model, so it is wider there."

#### 390

The chart is 342 x 250. The rest is the same.

#### Drawing rules for the forecast chart

| | 1440 | 390 |
| --- | --- | --- |
| Size | 948 x 330 | 342 x 250 |
| Margins: left, right, top, bottom | 32, 104, 26, 44 | 32, 8, 26, 44 |
| Plot | 812 x 260 | 302 x 180 |

**Vertical scale.** As in the queue chart, over the observed figure and the upper end of the interval. The steps are 1, 2, 5, 10, 25, 50, 100, 200, without 20. Houston: the largest is 83.3, step 25, top 100.

**Horizontal scale.** Day 0 is the data date and stands 10 right of the axis start. Day 14 stands at the right edge. So `x = 42 + day / 14 x 802` at 1440 and `x = 42 + day / 14 x 292` at 390.

**From back to front.**

1. Grid, 1px `--chart-grid` at every step except 0.
2. The interval: a filled shape in `--interval`, along the upper values and back along the lower ones, from day 1. If the method changes, draw two shapes, one per method, with a gap of one day between them.
3. The change: a dashed 1px `--chart-axis` line, dash 2 3, halfway between the last day of one method and the first of the next.
4. The axis, with ticks at every day: 4 long, and 9 long on days 0, 7 and 14.
5. The median, 2px `--waiting`, with a dot at every day, r 3, 1.25px `--page` ring.
6. The observed figure on day 0: a dot r 5.5 in `--chart-observed`, 2px `--page` ring.

No line joins the observed dot to day 1. One is a count, the other a forecast.

**Labels.**

| Label | Style | Place |
| --- | --- | --- |
| "Ships waiting" | 12 / 16, `--ink-2` | top left corner |
| Steps | as in the queue chart | |
| "Observed 51.4" | 12 / 16, figure weight 500 italic `--ink` | starts 5 left of the dot, its top 34 above the dot |
| "The interval changes method on day 13" | 12 / 16, `--ink-2` | ends 7 left of the dashed line, 5 below the top of the plot. At 390: "Other method from day 13" |
| "Sep 30" over "data date", "Oct 7" over "day 7", "Oct 14" over "day 14" | date in mono 11 / 16, second line 12 / 16, both `--ink-2` | 12 below the axis; left, centred, right |
| "90th 83.3", "Median 53.3", "10th 32.2" | name `--ink-2`, figure italic `--ink`, the median in weight 500 | 10 right of the plot, each at its value on day 14 |

At 390 only "53.3" stays, at the right end, 24 above the median.

The drawing does not push the end labels apart. For ports with a narrow interval add the rule of the queue chart, at least 16 apart.

**When does the method change?** Read `horizons[].model`. The part that starts with " with " and ends in " interval" names the source of the interval. If it is missing, the interval comes from the named baseline. For Houston days 1 to 12 say "baseline:ar1 with gbm_quantile_cqr_v1 interval" and days 13 and 14 say "baseline:ar1". The first day whose source differs from the day before is the change. No change: no dashed line, one shape, and the second sentence of the footnote goes away.

**Readout,** 216 wide: the date, "Median, day 7", "80% interval" with "34.5–55.3".

**Table.** Date, Day, 10th, Median, 90th. All 14 days, the nearest first. Note: "Ships waiting, daily average."

**A port without a forecast.** The section stays, with a box in place of the chart. See the States part for its look and its words.

### How long one ship waits

First column: title and lede: "A cargo ship arriving on Oct 1 had a 46% chance of having to wait. If it did, 36 hours was typical." The past tense is on purpose: October 1 is the day after the data date and is over when someone reads it. The lede shows the first estimate and does not change with the form.

#### The estimate, 1440

948 wide, no box. Head: "Waiting-time estimate" (22 / 28), 5 lower "FOR A SHIP ARRIVING Oct 1, 2026" in the data date style. 22 lower a row: the form, 44, the result.

**Form,** 232 wide, 18 between the parts:

1. "Vessel class" (13 / 20, weight 500), 6 lower a medium segmented control "Cargo", "Tanker". First choice: Cargo.
2. "Length in metres (optional)" (13 / 20, weight 500), 6 lower the field, 6 lower the hint "20 to 450 m. Leave empty for a typical ship of the class." (13 / 20, `--ink-2`). The field is 34 high, `--surface`, 1px `--line-control`, radius 2, padding 0 10, text 13 / 20, placeholder "Typical" in `--ink-2`. Use `inputmode="numeric"`.
3. The button "Estimate", primary, medium.

**Result,** the rest of the width, 20 between the parts:

1. One sentence, 14 / 20, at most 520 wide: "For a cargo ship of about 200 m (a typical size, as none was given) arriving at Houston on Oct 1, 2026, the day after the data date." With a length given, leave out the words in brackets.
2. Three medium figures, 32 apart, 18 when they wrap:

| Label | Figure | Note |
| --- | --- | --- |
| Chance of having to wait | 46% | "Any wait at all" |
| Median wait | 0 h | "Over all ships" |
| 90th percentile wait | 83 h | "3.5 days" from 48 hours up, otherwise "1 in 10 waits longer" |

3. Three rows with 1px `--line` above, between and below. Padding 7 0, 13 / 20, name `--ink-2` at the left, figure at the right:

| Name | Figure |
| --- | --- |
| Typical wait for ships that do wait | 36 h, italic, `--waiting-text` |
| Ships waiting on the data date | 51.4, italic, `--waiting-text` |
| Based on | 5,818 past calls, `--ink` |

The median is 0 because more than half of the ships do not wait. That is a real 0, not a missing figure.

#### 390

Form above result, 18 between the head and the form, 24 between form and result. Fields and controls take the full 342. Segments are 44 high. The field is 46 high with 16 / 24 text and padding 14 left. The button is 342 x 46 with 16 / 24 text. The figures wrap with 24 between them. The section has 44 padding above and below.

#### States

| State | What shows |
| --- | --- |
| First load | cargo ship, typical length, asked for right away |
| Loading | the button is disabled, the result area says "Loading the estimate…" with the moving mark of the States part |
| Length out of range | field with a 2px `--ink` edge. The hint is replaced by "Enter a length from 20 to 450 metres, or leave it empty." in weight 500 `--ink`. No request. The last result stays |
| No estimate | the box of the States part, "No wait estimate for this port". The form goes away |

Check the length when the form is sent, not at every key. Put `aria-invalid` on the field and tie the message to it with `aria-describedby`. Announce the new result with `aria-live="polite"`.

### Recent flagged periods

#### 1440

First column: title and lede: "Days when more ships were waiting than on 95% of the 365 days before. A listed event at the same time is not proof of the cause."

Second column: a table, 972 wide between paddings of 10. The newest eight periods.

**Head.** 36 high, padding 0 12, 20 between the columns, 12 / 16 `--ink-2`, 1px `--ink-2` below.

| Column | Width | Cell |
| --- | --- | --- |
| Flagged period | 208 | "Mar 18 to 23, 2026" (14 / 20) over "6 days, peak on Mar 21" (13 / 20, `--ink-2`). A single day: "May 7, 2026" over "1 day" |
| Peak | 64, right | 14 / 20, weight 500, italic, `--waiting-text` |
| Peak against its own threshold | 3 parts of the rest, at least 160 | the bar |
| Threshold | 84, right | 14 / 20 |
| Coincides with | 4 parts of the rest, at least 200 | 13 / 20, or "No listed event" in `--ink-2` |

A row is at least 58 high, padding 8 12, 1px `--line` below. A row cannot be pressed, so it has no hover look.

**The bar.** 20 high. A 1px `--line` track in the middle. The threshold is a tick at 40% of the width, 1.5 x 18, `--ink`. The peak is a bar from 0, 8 high, `--waiting`. Its length is `peak / threshold x 40%`, at most 100%. So bars of different ports compare how far each passed its own limit. A peak of 85.6 against 53.1 gives 64%.

**The eight rows.**

| Period | Peak | Threshold | Coincides with |
| --- | --- | --- | --- |
| May 7, 2026 | 63.4 | 62.6 | none |
| Mar 29, 2026 | 63.5 | 61.7 | none |
| Mar 18 to 23, 2026 | 73.0 | 58.6 | none |
| Mar 11, 2026 | 57.8 | 57.7 | March 2026 dense fog closures (Houston Ship Channel) |
| Mar 9, 2026 | 58.1 | 57.0 | the same |
| Mar 6, 2026 | 64.4 | 56.5 | the same |
| Feb 27 to Mar 1, 2026 | 59.2 | 54.6 | February 2026 dense fog closures (Houston-Galveston, 19-21 Feb) |
| Feb 16 to 22, 2026 | 85.6 | 53.1 | February 2026 dense fog closures (Houston Ship Channel, 13-14 Feb) |

Under the table, padding 18 0 0 12: the medium link "All flagged periods for Houston" with an arrow.

#### 390

Padding 44 24 48, 16 between the parts. The newest four periods as stacked rows, padding 14 0 15, 1px `--line` below, 6 between the lines:

1. "Mar 18 to 23, 2026" (15 / 24, weight 500), at the right "6 days" (mono 12 / 20, `--ink-2`).
2. The bar, 342 wide.
3. "73.0" (as above), 6, "waiting at the peak, Mar 21" (13 / 20, `--ink-2`), at the right "threshold 58.6" (13 / 20, `--ink`).
4. "Coincides with March 2026 dense fog closures (Houston Ship Channel)" (13 / 20). Left out when there is no event.

Then the link, 44 high.

**No periods:** the box "No flagged periods for this port" of the States part, and the link goes away.

### Everything that can be pressed

| Element | Target |
| --- | --- |
| "Overview" in the breadcrumb, back link at 390 | `/` |
| "Compare with other ports" | `/compare?ports={slug}` |
| "List the 105 ships" | opens the list under the map |
| Dot on the map | opens the ship card |
| "90 days", "1 year", "All" | loads another range |
| "Show the figures as a table" | opens the table under the queue or forecast chart |
| Plot of a chart | moves the pointer, opens the readout |
| "Cargo", "Tanker", length, "Estimate" | loads another estimate when "Estimate" is pressed |
| "All flagged periods for Houston" | `/alerts?port={slug}` |

A flagged row is not a link here. Eight rows with one and the same target would be eight stops for the keyboard. The link under the table does that job.

### Where the figures come from

All paths start with `/api/v3`. `{port}` is the slug.

| Figure or label | Endpoint | Field |
| --- | --- | --- |
| Name, region, code | `GET /ports/{port}` | `port`, `region`, `locode` |
| Data date | same | `date` |
| "Archive, 83 days old" | same | `freshness.days_old` |
| Status and its sentence | same | `status` |
| Ships waiting 51.4 | same | `waiting` |
| Ships at berth 57.6 | same | `at_berth` |
| Change +6.0 | same | `change_vs_prior_7d` |
| Against normal +9% | same | `vs_normal_pct` |
| "mean, 47.1" | same | `normal.waiting_mean` |
| Percentile bar | same | `normal.waiting_median`, `normal.waiting_p75`, `normal.waiting_p90` |
| "past 365 days" | same | `normal.window_days` |
| Dots on the map | `GET /ports/{port}/vessels` | `items[].lat`, `lon`, `state` |
| "49 waiting", "55 at berth", "1 idle" | same | count of `items` per `state`: "waiting", "berth", "idle" |
| "105 ships" | same | `count` |
| "23:00 UTC on Sep 30, 2026" | same | `as_of_hour`, in UTC |
| Ship card | same | `items[].class`, `length_m`, `state`, `waited_hours`, `p_berth_24h`, `no_estimate_reason` |
| Queue lines, 90 days | `GET /ports/{port}/queue?days=90` | `series[]`: `date`, `waiting`, `at_berth` |
| 1 year | `?days=365` | same |
| All | `?start={first_day}` with `first_day` from `GET /meta` | same |
| "Jul 3 to Sep 30, 2026" | the queue answer | `start`, `end` |
| "Every one of the 90 days" | same | `stats.days_with_queue` against `stats.days` |
| 47.7, 62.6, "Sep 8, 2026", 59.0 | same | `stats.waiting_avg`, `waiting_peak`, `waiting_peak_date`, `at_berth_avg` |
| "Forecast from" | `GET /ports/{port}/forecast` | `origin` |
| Lede of the forecast | same | `summary.horizon_days`, `direction`, `p50`, `change_vs_today`, `waiting_on_origin` |
| Median and interval | same | `horizons[]`: `horizon_days`, `date`, `p10`, `p50`, `p90` |
| "80% interval" | same | `interval.coverage_pct` |
| Day on which the method changes | same | worked out from `horizons[].model` |
| Observed 51.4 | same | `summary.waiting_on_origin`, or `waiting` of the port |
| Chance 46% | `GET /ports/{port}/wait-time?vessel_class=cargo&length_m=` | `probability_of_waiting`, times 100 |
| Median 0 h, 90th 83 h | same | `wait_hours_p50`, `wait_hours_p90` |
| Typical 36 h | same | `typical_wait_if_waiting_hours` |
| 51.4 on the data date | same | `queue_now` |
| 5,818 past calls | same | `n_history` |
| "about 200 m", "as none was given" | same | `length_m`, `length_assumed` |
| "Oct 1, 2026" | same | `arrival_date` |
| Flagged periods | `GET /anomalies?port={port}&limit=8` | `items[]`: `date`, `end_date`, `days`, `peak_date`, `observed` (peak), `expected` (threshold), `event` |

Do not use `recent_anomalies` of the port for the last section. It covers only the past 30 days.

`change_vs_today` is measured from the data date in spite of its name. The page says "than on the data date".

`peak_date` can be null for a run of several days. Then leave out "peak on Mar 21".

Leave `length_m` out of the address when the field is empty. The API answers 422 for a length outside 20 to 450.

#### What the API does not supply

| Needed | What to do |
| --- | --- |
| Coastline and land around each port | A static file per port, shipped with the app and loaded with the page. Made from US Census and NOAA shapes |
| Anchorage outlines and their names | In the same file. The source is the NOAA list of charted anchorages, which the project already uses to count |
| Names of places and water, and where they stand | In the same file, placed by hand. Only Houston exists |
| The area each map shows | The rule under "Other ports", or a box in the same file |
| The hourly counts 49, 55 and 1 | Count the ship list. They differ from the daily averages 51.4 and 57.6. Say so, as the footnote does |
| The sentence under the percentile bar | Write it from `status` |
| A flag for the change of method in the forecast | Work it out from `horizons[].model` |
| A list of events with dates, places and sources | Only the name of an event, in `event` |
| The reason for a missing forecast in plain words | `reason` is technical. Map the known reasons to plain sentences |

If the file for a port's map is missing, draw the ships and the scale on plain `--water`, and say "No coast outline for this port."

### Loading, errors and gaps

The head, the headings and the frames appear at once at their final height. Each section loads and fails on its own. The States part has the drawings and the words, also for a port without ships, without a charted anchorage, without a forecast, and with a long name.

An unknown port gives 404 with `candidates`. Show "No port with this name" and link the candidates.

A port that is not monitored has `note` and no status. Show the note under the facts, and leave out the panel and the sections that have no data.

A missing "Against normal" shows a dash and "Normal level under 0.5 ships".

### Dark version

The port page is not drawn in dark. It follows from the dark Overview and the dark values of the parts, which all exist:

- The body turns to the dark `--page`, with 1px `--line` under the head, because two dark bands meet.
- The panel uses `--surface` with the dark shadow.
- The map uses the colours of the hero map: water is the page colour, land dark olive.
- In the charts the interval is stronger, 32% instead of 18%.
- Links and the "Estimate" button turn buff.

## Compare

![Compare, 1440 wide](images/compare-1440.webp)

Route `/compare`. Document title "Compare ports · DockWise".

The design has fractions of a pixel in places. All sizes in the Compare, Alerts, Advisor and Methods sections are rounded to whole pixels. The exact values matter only for the grid: margin 59.01 (`--margin`), cell padding 21.6 (`--cell`), first column 330.5.

At 390: see the phone section.

### Text styles used on these four pages

Short names for the text styles of the shell. Family is `--font` unless the row says mono. Weight is 400 and colour is `--ink` unless noted. The Alerts, Advisor and Methods sections use the same names.

| Name | Size / line | Extra |
| --- | --- | --- |
| Page title | `--text-h1`, 53 / 54 at 1440 | weight 300, tracking -0.025em |
| Section title | `--text-h3`, 29 / 33 at 1440 | weight 300, tracking -0.025em |
| Group title | `--figure-sm`, 22 / 26 | tracking -0.02em |
| Chart title | `--figure-sm`, 22 / 28 | tracking -0.025em |
| Lede | `--text-body`, 18 / 25 at 1440 | `--ink-2` |
| Value | `--text-body`, 18 / 25 at 1440 | tabular figures |
| Body | `--text-sm`, 14 / 20 | |
| Body strong | `--text-sm`, 14 / 20 | weight 500 |
| Lead-in | `--text-item`, 15 / 22 | weight 500 |
| Small | `--text-ui`, 13 / 20 | |
| Small strong | `--text-ui`, 13 / 20 | weight 500 |
| Tiny | `--text-xs`, 12 / 16 | |
| Mono date | mono `--text-2xs`, 11 / 16 | `--ink-2` |

A section title has a tick on the left rail: 3 wide, as tall as the title, `--ink` at 50% opacity, left edge 1px outside the rail. Its text starts 22 to the right of the rail.

"Card border" is `--line-card`. "Radius 3" is `--radius-md`, "radius 2" is `--radius-sm`.

### Page order at 1440

| Part | Box | Padding | Bottom line |
| --- | --- | --- | --- |
| Header and page head | the shell | | |
| Port picker | 1440 wide | 32 top and bottom, 59 left and right | 1px `--line` |
| History | 1440 wide | 48 top and bottom, 59 left and right | 1px `--line` |
| Side by side | 1440 wide | 48 top, 56 bottom, 59 left and right | none |
| Footer | the shell | | |

Every part uses the same two columns. The first is 331 wide and starts at x 59. The second starts at x 411 and is 948 wide, so it ends at x 1359. The working surface is `--page`. The two rails run its whole height.

Page head text: "Compare ports". Lede: "Pick two to four ports to see their figures side by side and their history on one chart."

### Port picker

A row, items centred vertically.

**Left cell**, 331 wide, 22 padding left and right, 2 between the lines.
- "Ports to compare", group title.
- "2 of 4 selected", small, `--ink-2`. The first number is the number of ports chosen. Announce changes with `aria-live="polite"`.

**Slots**, from x 411, 12 between them.

| Slot | Size | Look |
| --- | --- | --- |
| Chosen port | 226 x 64 | `--surface`, 1px card border, radius 3, padding 14 left and 10 right |
| Add a port | 472 x 64 | no fill, 1px dashed `--ink-2`, radius 3, padding 14 left and right |

Chosen port, left side: the port's line marker (24 x 14, see "Port markers"), 8 gap, the port's name in small. Under it the region, small, `--ink-2`, indented 32 so it sits under the name. Right side: a remove button, 26 x 26, no border, a 14px cross in `--ink-2`. Hover: cross `--ink`, fill `--ink` at 5%.

Add a port, left side: an 18px plus in `--accent`, 12 gap, then "Add a port" (small strong) above "Room for two more, from the other 74 monitored ports" (small, `--ink-2`). Right side: a 16px chevron down in `--ink-2`.

#### Slots with two, three and four ports

Two ports are drawn. The rest is a proposal, not drawn.

| Ports | Port slot | Add slot | Second line of the add slot |
| --- | --- | --- | --- |
| 2 | 226 | 472 | "Room for two more, from the other 74 monitored ports" |
| 3 | 226 | 234 | "Room for one more" |
| 4 | 228 | not shown | |

With three ports the long sentence does not fit a 234 slot, so it is shorter.

**Long names.** The space for a name in a 226 slot is 130px. "Los Angeles-Long Beach" and "Calcasieu Pass LNG Terminal" need more. Let the name wrap to a second line. Set `min-height: 64px` instead of a fixed height and let all slots in the row stretch to the tallest. Never cut a name.

### History

A row: text on the left, chart on the right.

#### Left column

331 wide, 16 between title and text. The text has 22 padding left, 28 right, and 12 between paragraphs. All three paragraphs are body. The first two are `--ink-2`, the third is `--ink`.

- Title, section title: "Each port is judged by its own past"
- "These two ports are not the same size. Houston’s median over the past year is 45.9 ships waiting. Sabine Pass’s is 14.3."
- "So the higher line is not the worse queue. We compare each port with its own past 365 days, never with the other port."
- "By that measure Houston’s 51.4 is normal, and Sabine Pass’s 23.4 is high."

The page writes these sentences from the `/compare` answer. Rules (proposal):
1. Write "These two ports are not the same size." only when the largest median is at least 1.5 times the smallest. Otherwise leave that sentence out, and the words "So the higher line is not the worse queue."
2. With three or four ports write "These three ports" or "These four ports", list every median, and end with "never with the other ports".
3. In the last paragraph list every port with its status word: "Houston’s 51.4 is normal, Sabine Pass’s 23.4 is high, and Savannah’s 3.1 is normal."
4. Leave a port out of a sentence when its median, its count or its status is missing.
5. These sentences are always about ships waiting on the data date. They do not change with the two switches.

#### Chart frame

948 wide. From top to bottom, 20 between the parts:

1. **Head.** Left: chart title, 5 gap, then the data date: "DATA DATE" (mono 11 / 20, capitals, tracking 0.05em, `--ink-2`), 8 gap, "Sep 30, 2026" (mono 12 / 20, weight 500). Right, bottom aligned: the measure switch, 12 gap, the range switch.
2. **Legend.** One item per port: line marker, 8 gap, name in small. 22 between items, 6 between rows when it wraps.
3. **Plot.** 948 x 340.
4. **Footnote.** Small, `--ink-2`, at most 620 wide: "Daily averages. Each port keeps its colour and shape while it is on the page."
5. **Table control.** 1px `--line` on top, 11 padding, a 14px chevron, 7 gap, "Show the figures as a table" in small strong. When open the words are "Hide the table", the chevron points up, and the table sits 12 below.

The switches are the small segmented control of the shell: 32 high, 2 padding, items with 7 / 12 padding and 12 / 14 text.

| Switch | Choices | First choice |
| --- | --- | --- |
| Measure | "Waiting", "At berth" | Waiting |
| History window | "90 days", "1 year", "All" | 90 days |

The title follows the switches. Only the first is drawn: "Ships waiting, past 90 days". Proposal for the others: "Ships at berth, past 90 days", "Ships waiting, past year", "Ships waiting, all days since July 27, 2021".

#### Compare chart, drawing rules

**Plot area.** Margins inside 948 x 340: left 32, right 124, top 26, bottom 30. So the plot is 792 x 284, from x 32 to 824 and from y 26 to 310.

**Vertical scale.** It starts at 0. Take the largest figure of all ports in the window, at least 1, and multiply it by 1.02. Try the steps 1, 2, 5, 10, 20, 25, 50, 100, 200 in that order, then 500. Use the first step that needs four steps or fewer. The top of the axis is that number rounded up to a whole step. Example: the peak is 62.6. Times 1.02 is 63.9. A step of 10 needs 6.4 steps, too many. A step of 20 needs 3.2. So the axis runs 0, 20, 40, 60, 80. There is one axis for all ports.

A figure sits at `y = 310 - figure / axis top x 284`. Houston's 51.4 is at y 127.5.

**Horizontal scale.** Time, by calendar date, not by position in the list. The first day of the window is at x 32 and the last at x 824. In the 90-day window one day is 8.9px. The drawn sample spaces the entries evenly. That is right only when no day is missing, so use dates.

**Grid.** 1px `--line` at every step except 0. No vertical grid lines.

**Axis.** 1px `--ink-2` at the bottom of the plot. Ticks go down from it, 1px `--ink-2`: 4 long every 7 days counted from the first day, 9 long at the first day, at the first of each month and at the last day. A month tick and its label are left out in the first 8% and the last 8% of the window, so they cannot meet the end labels.

**Labels.**
- "Ships waiting", tiny, `--ink-2`, at the top left corner of the frame (0, 0). With "At berth" it says "Ships at berth".
- Step labels: tiny, `--ink-2`, tabular figures, right aligned 8 left of the plot, centred on their line.
- Dates: mono date, 13 below the axis. First day aligned left at the plot's left edge ("Jul 3"). Months centred on their tick ("Aug 1", "Sep 1"). Last day aligned right at the plot's right edge ("Sep 30").

**Lines.** 2px, round joins and caps, in the port's colour. The line stops at a day without a figure and starts again after it. Also stop the line where two figures are more than 21 days apart. Never draw a missing day as 0.

**Port markers.** Colour and shape always go together.

| Slot | Shape | Light | Dark | Path around the point (0, 0) |
| --- | --- | --- | --- | --- |
| 1 `--port-1` | square, 8 x 8 | `#4174bf` | `#467ac6` | `m-4 -4h8v8h-8z` |
| 2 `--port-2` | cross, 10 x 10, arms 3.2 thick | `#05a388` | `#19aa8e` | `m-1.6 -5h3.2v3.4h3.4v3.2h-3.4v3.4h-3.2v-3.4h-3.4v-3.2h3.4z` |
| 3 `--port-3` | five-point star, 11.6 wide | `#446b00` | `#4a710a` | `m0 -5.8l1.5 4 4.3 .2 -3.4 2.6 1.2 4.1 -3.6 -2.4 -3.6 2.4 1.2 -4.1 -3.4 -2.6 4.3 -.2z` |
| 4 `--port-4` | wye, three arms, 11.2 wide | `#c57542` | `#cb7b48` | `m-1.6 5.6v-4.7l-4 -2.3 1.6 -2.8 4 2.3 4 -2.3 1.6 2.8 -4 2.3v4.7z` |

In the chart each marker is filled with the port's colour and has a 1.25px outline in `--page` (`#f3f7f9` light, `#0b1620` dark). The shapes are the same in both schemes. In a legend, a slot and a table head the same shape sits at the middle of a 24px line, 2px thick, in a 24 x 14 box, with a 1px `--page` outline.

**Marker spacing.** One marker every 7 days, counted back from the last day, so the newest figure always has one. A day without a figure gets no marker. In the 90-day window that is 13 markers per line, 62px apart. Only that window is drawn. For longer windows keep about the same distance (proposal): every 28 days for "1 year", every 147 days for "All".

**Month labels in longer windows** (proposal). "1 year": every second month, as "Nov 2025". "All": each January, as "Jan 2024". Leave out the 7-day ticks in both.

**End labels.** At the right end of each line: the port's name (tiny, `--ink`), 5 gap, the last figure (tiny, weight 500, `--ink`, italic for waiting, upright for at berth). They start 12 right of the plot, at x 836. Each is centred on its line's last point. A port without a figure on the last day has no end label.

How they avoid each other: sort them from top to bottom. The first stays. Each next label moves down until it is at least 16 below the one before. The sample stops there, so four small ports could push labels below the axis. Add one step: if the last label would be lower than the axis, set it on the axis and move the ones above it up, 16 apart.

**Long names at the line end.** The right margin leaves 112px. "Los Angeles-Long Beach" with a figure needs about 160, and "Calcasieu Pass LNG Terminal" about 190. Measure the widest label and set the right margin to 124 or that width plus 12, whichever is larger. The plot gets narrower. Do not cut or wrap the name.

**Pointer.** Moving over the plot, or touching it, picks the nearest day.
- A 1px `--ink` line from the top of the plot to the axis on that day.
- The regular markers go away. Each line shows one marker, on that day.
- A readout, 188 wide, padding 9 / 12 / 10, radius 3, fill `--surface-lift`, 1px border `--line-readout`. Top line: the date in full, mono 11 / 16. Then one row per port, 6 apart, in the order of the legend: marker, name (small, `--ink-2`), figure at the far right (small strong, italic for waiting). A missing figure is a dash.
- The readout is 12 right of the line and 4 below the top of the plot. When the day is past the middle of the plot it sits 12 left of the line. Other charts switch at 55%. This one switches at 50%, because its end labels take more room.

**Figures as a table.** Columns: Date, then one per port. The newest day is first. The sample is 480 wide and shows 7 days with the note "Ships waiting, daily average. Newest first. 90 days in all." The current site lists every day with data. Keep that: put all days in a box that scrolls after about 7 rows. With three or four ports use the full 948 and let long port names wrap.

**In code.** Lines and markers are easier as plain SVG than with the chart library. If you keep the library, set its margins and domains to the numbers above.

### Side by side

A real `<table>`. The box is 1322 wide, from x 59 to 1381.

**Columns.** The first is 331 with 22 padding left and right. The port columns share the 948 from x 411, left aligned.

| Ports | Column width | Columns start at x |
| --- | --- | --- |
| 2 (drawn) | 474 | 411, 885 |
| 3 (proposal) | 316 | 411, 727, 1043 |
| 4 (proposal) | 237 | 411, 648, 885, 1122 |

**Head.** Bottom aligned, 16 padding below, then 1px `--ink-2`. First cell: "Side by side" as section title, 8 gap, the data date. Port cells: line marker, 8 gap, name in small. Names wrap in narrow columns.

**Bar row.** 24 padding above, 20 below, 1px `--line`. First cell: "Against its own past 365 days" (body), "Each bar is drawn to that port’s own scale, so do not read one length against the other." (small, `--ink-2`). Each port cell has a percentile bar, 430 wide.

**Figure rows.** At least 60 high, centred vertically, 1px `--line` below. First cell: a name in body and a note in small, `--ink-2`. Figures are "value".

| Name | Note | Drawn | Look |
| --- | --- | --- | --- |
| Status | none | Normal, High | mark 14, 8 gap, word in body. Elevated and High are weight 500 in their text colour |
| Ships waiting | Daily average | 51.4, 23.4 | italic, `--waiting-text` |
| Ships at berth | Daily average | 57.6, 3.6 | upright |
| Change | Last 7 days against the 7 before | +6.0, +3.8 | always signed, a real minus sign |
| Against normal | Against the mean of the past year | +9%, +56% | always signed, no decimals |
| Median | Half the days were below this | 45.9, 14.3 | |
| 75th percentile | Elevated starts here | 52.9, 17.3 | |
| 90th percentile | High starts here | 58.4, 21.3 | |
| Forecast for Oct 7 | Median, 7 days after the data date | 53.0, 21.2 | italic, `--waiting-text` |
| Chance of having to wait | Cargo ship of typical size, arriving on Oct 1 | 46%, dash | upright, no decimals |

**Foot.** 20 padding above. First cell, 28 padding right: "Means, medians and percentiles cover the 365 days up to the data date." (small, `--ink-2`). Port cells: a text link with an arrow, "See Houston", "See Sabine Pass".

A missing figure is a dash in `--ink-2`, never 0. Its reason goes in small under the dash. For "Against normal" that is "Normal level under 0.5 ships". For the last two rows it is "No forecast for this port" and "No estimate for this port". Sabine Pass has no estimate, and it is drawn that way. The word "Oct 7" comes from the data date plus `forecast_horizon_days`, "Oct 1" from the data date plus one day.

#### Percentile bar, drawing rules

Size 430 x 104 in this table.

**Scale.** It starts at 0. Its end is the largest of three numbers: the 90th percentile times 1.25, the ships waiting times 1.1, and 1. Houston: 58.4 x 1.25 = 73.0, so 51.4 ships end at 51.4 / 73.0 x 430 = 303px. Each port has its own end.

From top to bottom:

| Part | y | Rule |
| --- | --- | --- |
| Count label | 0 to 28 | "51.4" 22 / 28 italic, 6 gap, "waiting" 13 / 28 italic, both `--waiting-text`. 8 right of the pointer. When the count is past 72% of the width, 8 left of it |
| Pointer | 6 to 42 | 1.5px `--waiting`, at the end of the bar |
| Queue bar | 34 to 42 | from 0 to the count, `--waiting`, 8 high |
| Zones | 46 to 60 | 14 high, 2px gap between zones |
| Ticks | 46 to 68 | 1px `--ink` at the median, the 75th and the 90th percentile |
| Labels | from 72 | tiny. Name in `--ink-2`, figure under it in `--ink` |

Zones: 0 to the 75th percentile in `--status-normal` at 16% opacity, the 75th to the 90th in `--status-elevated` at 26%, the 90th to the end in `--status-high` at 26%. Each zone has its 10px status mark in the middle. A zone under 16px wide has no mark.

Labels: "Median" is right aligned and ends at its tick. "75th" is centred on its tick in a 40px box. "90th percentile" starts at its tick.

When the 90th percentile is 0, draw only the queue bar, the pointer and the count. When the count is missing, draw a dash and no bar.

**Three and four ports** (proposal). Bar width is the column width minus 44: 272 for three, 193 for four. The labels under the bar do not fit at those widths. Leave them out, make the box 68 high, and keep the zones, ticks and count. The three percentile rows below give the same figures.

**The status word comes from the API, not from the bar.** A small port can sit in the red zone and still be "Normal", because High also needs at least 2 ships and Elevated at least 1.

### What can be clicked

| Element | Action | URL |
| --- | --- | --- |
| Remove button in a slot | Takes the port out. Label "Remove Houston" | rewrites `ports` |
| Add a port | Opens the list of monitored ports that are not chosen yet. Picking one adds it. A native select that covers the slot is enough for the first version | rewrites `ports` |
| Measure switch | Changes chart, title, legend and table | none today |
| Range switch | Loads the other window for every port | none today |
| Plot | Shows the readout | none |
| Show the figures as a table | Opens the table | none |
| See Houston | Goes to the port page | `/ports/{slug}` |

**URL.** `?ports=houston,sabine-pass`. A comma list of slugs. The page trims it, removes repeats and keeps the first four. Each change replaces the current history entry. Measure and range are kept in the page only. They reset on reload.

**Colour slots.** A port keeps its slot while it stays chosen. A new port takes the lowest free slot. Removing Houston leaves Sabine Pass with the green cross, and the next port gets the blue square. After a reload the slots follow the order in the URL.

### States

- **No port chosen.** The picker, then "Pick at least two ports" and "Or start from a common pair:" with three links: Savannah and Charleston, Los Angeles-Long Beach and Oakland, Houston and New Orleans.
- **One port chosen.** The same with the title "Add one more port to compare". No chart, no table.
- **A name in the URL that matches no port.** A notice above the table: "No port matches “…”", with "Did you mean: …?" when the API sends candidates. The other ports still show.
- **New port loading.** The old columns stay, dimmed. Pair every column with its port by slug, never by position, so a figure never shows under another name.
- **One history request fails.** The other lines stay. A notice says which port failed, with "Try again".

### Where the figures come from

All paths start with `/api/v3`.

| On the page | Request | Field |
| --- | --- | --- |
| Data date in the head and in the table | `GET /compare?ports=a,b` | `as_of` |
| "Archive, 83 days old" | the same, or `/meta` | `freshness.days_old` |
| Port name | the same | `ports[].port` |
| Region | the same, or `/ports` | `ports[].region` |
| "2 of 4 selected" | the page | length of the list. 4 is the page's own limit. The API takes 2 to 8 |
| "the other 74 monitored ports" | `GET /ports` | `count` minus the ports chosen |
| List of ports to add | `GET /ports` | `ports[].port`, `.slug`, `.region` |
| Lines, waiting | `GET /ports/{slug}/queue`, one request per port | `series[].date`, `series[].waiting` |
| Lines, at berth | the same | `series[].date`, `series[].at_berth` |
| 90 days | `?days=90` | |
| 1 year | `?days=365` | |
| All | `?start={first_day}` | `first_day` from `/meta` |
| Data date of the chart | `/queue` | `end` |
| End label | `/queue` | last entry of `series`, only if its date is `end` |
| Percentile bar | `/compare` | `ports[].waiting`, `.normal.waiting_median`, `.normal.waiting_p75`, `.normal.waiting_p90` |
| Status | `/compare` | `ports[].status` |
| Ships waiting | `/compare` | `ports[].waiting` |
| Ships at berth | `/compare` | `ports[].at_berth` |
| Change | `/compare` | `ports[].change_vs_prior_7d` |
| "Last 7 days" | `/compare` | `ports[].recent_window_days` |
| Against normal | `/compare` | `ports[].vs_normal_pct` |
| Median | `/compare` | `ports[].normal.waiting_median` |
| 75th percentile | `/compare` | `ports[].normal.waiting_p75` |
| 90th percentile | `/compare` | `ports[].normal.waiting_p90` |
| Forecast | `/compare` | `ports[].forecast_7d_p50`, `ports[].forecast_horizon_days` |
| Chance of having to wait | `/compare` | `ports[].probability_of_waiting`, times 100 |
| "365 days" | `/compare` | `ports[].normal.window_days` |
| Sentences beside the chart | `/compare` | the median, count and status fields above |

**What the API cannot supply:** nothing on this page. The sentences are written by the page, with the rules above.

### Differences from the current site

- The current table also has the average of the last 7 days, the direction of the forecast, and the median wait for a cargo ship. The design leaves these out. The change row and the forecast row already say the first two. The median wait at Houston is 0 hours, although 46% of the ships have to wait. That is correct and easy to misread, so only the chance is shown. Region moves to the slot.
- The current site ends the table with "Fewest ships waiting". The design leaves it out on purpose: the page says that ports of different size should not be compared by count.
- The current table heads link to the port. In the design the links are at the foot.
- Status and "Against normal" use two different measures. Status compares with percentiles. "Against normal" compares with the mean, which is 47.1 for Houston, not with the median of 45.9 in the row below it.

## Alerts

![Alerts, 1440 wide](images/alerts-1440.webp)

Route `/alerts`. Document title "Alerts · DockWise".

Sizes are rounded and text styles are named as in the Compare section. At 390: see the phone section.

### Page order at 1440

| Part | Padding | Bottom line |
| --- | --- | --- |
| Header and page head | the shell | |
| How to read a flag | 48 top, 44 bottom, 59 left and right | 1px `--line` |
| Flagged periods | 48 top, 56 bottom, 59 left and right | none |
| Footer | the shell | |

Page head text: "Alerts". Lede: "Runs of one or more days when a port’s queue was unusual for that port, newest first."

### How to read a flag

A row with three columns.

| Column | x | Width |
| --- | --- | --- |
| Title and note | 59 | 331, 16 between them |
| First explanation | 411 | 452 |
| Second explanation | 907 | 452 |

**Left.** "How to read a flag", section title. Below, body in `--ink-2`, padding 22 left and 28 right: "The tick on each bar is that port’s own threshold. An event listed beside a flag happened at the same time. We do not say it was the cause."

**Each explanation**, 6 between its parts: a lead-in, a paragraph (body, `--ink-2`, at least 62 high so that both examples start on one line), then one flagged period in its stacked form, 452 wide.

| | First | Second |
| --- | --- | --- |
| Lead-in | "A flag looks back one year" | "A flag is not the port’s status" |
| Paragraph | "A day is flagged when more ships wait than the port’s 95th percentile for the 365 days before it, and at least 2. Flagged days in a row make one period." | "Status describes the data date only. Port Arthur was flagged from September 4 to 9, and its status on September 30 is normal, with 3.6 ships waiting." |
| Example | Sabine Pass, Sep 6 to 7, 2026, peak 29.3 on Sep 6, threshold 22.1 | Port Arthur, Sep 4 to 9, 2026, peak 11.2 on Sep 5, threshold 9.1 |
| Event | "Coincides with Tropical Storm Edouard (Sabine-Neches Waterway and Lake Charles)" | the same |

The examples are real periods. Pick them from the data, so they do not go stale:
1. First: the newest period that has an event. If none has one, the newest period.
2. Second: the newest period of 3 days or more at a port whose status on the data date is "normal". The sentence is filled from that period and from the port's `status` and `waiting`.
3. If the second has no match, leave out its last sentence and its example.

The filters below do not change the examples. Take them from the first, unfiltered answer.

#### Stacked flagged period

A column, 6 between the parts, padding 14 top and 15 bottom, 1px `--line` below. Also the form for narrow screens.

1. Port name (lead-in size, weight 500) on the left. Dates on the right, mono 12 / 20, `--ink-2`: "Sep 6 to 7, 2026".
2. The bar, full width (rules below).
3. Left: the peak, body strong, italic, `--waiting-text`, 6 gap, "waiting at the peak, Sep 6" in small, `--ink-2`. Right: "threshold 22.1", small, `--ink`.
4. "Coincides with …", small, `--ink`. Left out when there is no event.

### Flagged periods

#### List head

Bottom aligned, 20 padding below.

- **Left cell**, 331 wide, 6 between: "Flagged periods" (section title), then "Showing 14 of 1,196, at all ports" (small, `--ink-2`).
- **Filters** from x 411, 16 between them. Each has a label (small strong) 6 above the field.

| Label | Width | First value | Kind |
| --- | --- | --- | --- |
| Port | 260 | "All ports" | select, all monitored ports by name |
| Region | 200 | "All regions" | select, only regions with a monitored port |
| Under way on or after | 200 | "Any date" in `--ink-2` | date |

A field is 34 high, `--surface`, 1px `--ink` at 30%, radius 2, padding 10 left and 9 right, with a 15px chevron down. Use native controls. The date runs from the first day in the data to the data date.

#### Columns

The list is 1322 wide, from x 59 to 1381. Rows have 22 padding left and right and 20 between columns.

| Column head | x | Width | Align |
| --- | --- | --- | --- |
| Flagged period | 81 | 208 fixed | left |
| Port | 309 | 190 fixed | left |
| Peak | 519 | 64 fixed | right |
| Peak against its own threshold | 603 | 277, grows (`flex: 3 1 160px`) | left |
| Threshold | 900 | 84 fixed | right |
| Coincides with | 1004 | 356, grows (`flex: 4 1 200px`) | left |

Head row: 36 high, 12 / 20, `--ink-2`, 1px `--ink-2` below.

#### Rows

At least 58 high, 8 padding top and bottom, centred vertically, 1px `--line` below.

- **Flagged period.** Dates in body, then a second line in small, `--ink-2`.
- **Port.** Body strong.
- **Peak.** Body strong, italic, tabular, `--waiting-text`, one decimal.
- **Bar.** See below.
- **Threshold.** Body, tabular, one decimal.
- **Coincides with.** Small. The event name in `--ink`, or "No listed event" in `--ink-2`.

| Case | First line | Second line |
| --- | --- | --- |
| One day | Sep 27, 2026 | 1 day |
| Same month | Sep 28 to 29, 2026 | 2 days, peak on Sep 28 |
| Two months | Aug 31 to Sep 1, 2026 | 2 days, peak on Sep 1 |
| Two years (proposal) | Dec 30, 2025 to Jan 2, 2026 | 4 days, peak on Jan 1 |

When `peak_date` is missing write only "2 days".

**Long text.** Port and event wrap. The row grows. Nothing is cut. An event can be long, for example "Tropical Storm Edouard (Sabine-Neches Waterway and Lake Charles)" takes two lines in 356.

#### Flagged period bar, drawing rules

A box 20 high, as wide as its column (277 at 1440, 452 in the stacked form).

| Part | Rule |
| --- | --- |
| Track | 1px `--line`, full width, at y 9.5 |
| Peak bar | `--waiting`, 8 high, y 6 to 14, starts at 0, square ends |
| Threshold tick | `--ink`, 1.5 wide, 18 high, y 1 to 19, always at 40% of the width |

The bar's width is the peak divided by the threshold, times 40%, and at most 100%. So every threshold sits at the same place, and the bar shows how many times the port went over its own limit. Example: Sabine Pass, 29.3 / 22.1 x 40 = 53% of the width. A peak of 2.5 times the threshold or more fills the box. The figures beside it give the real size.

If the threshold is 0 or missing, draw the track and the figures only.

#### Month groups

Rows are grouped by the month in which the period began. Newest first. Within a day the higher score comes first. That is the order of the API.

Month head: padding 28 top, 12 bottom, 22 left and right, baseline aligned, 14 between, 1px `--line` below. The month is a group title (`h3`), "September 2026". The note is small, `--ink-2`.

| Drawn month | Note | Rows | Button |
| --- | --- | --- | --- |
| September 2026 | "36 periods, the newest 10 shown. 3 coincide with a listed event." | 10 | "Show 26 more in September" |
| August 2026 | "The newest 4 shown. The first one ran into September." | 4 | none |

Rules for the note:
- All rows shown: "36 periods. 3 coincide with a listed event."
- Leave out the event sentence when the number is 0.
- "The first one ran into September." appears when the newest period of the month ended in the next month.
- When the full count of a month is not known, leave the count out, as in August.

"Show 26 more in September" is a medium outline button. It sits in a block with 14 padding top and bottom and 22 left and right, and opens the rest of that month in place.

**Foot.** 24 padding above, 22 left, 16 between: the primary button "Show more" and "14 of 1,196 flagged periods shown. Pick a port to reach older ones sooner." (small, `--ink-2`).

Steps:

1. Ask for 100 periods (`limit=100`). Show 10 of the newest month and 4 of the next.
2. "Show more" first opens what is left of the last month shown, then adds one month at a time, 10 rows each.
3. When the loaded periods run out, ask for the next 100 with `offset`. Keep the rows on screen while it loads, and write "Loading older periods" in the place of the button's words.
4. When every period is on screen, "Show more" goes away and the line says "All 1,196 flagged periods are shown."

A month's count is exact as soon as one period of an older month is loaded, because the list is sorted by the first day. Until then leave the count out.

### What can be clicked

| Element | Action | URL parameter |
| --- | --- | --- |
| Port | Shows one port | `port={slug}`, removed for "All ports" |
| Region | Keeps the ports of one region. The port list then shows only its ports, and a chosen port from another region goes back to "All ports" | `region=Gulf%20Coast`, removed for "All regions" |
| Under way on or after | Keeps periods that were still under way on that day or began later | `since=YYYY-MM-DD`, removed for "Any date" |
| A row | Goes to `/ports/{slug}`. The whole row is the target, and the port name is the link text. Hover: fill `--ink` at 5%. Focus: 2px `--focus`, 2px inside the row | none |
| Show 26 more in September | Opens the rest of the month | none |
| Show more | Adds older rows | none |

Changing a filter replaces the history entry. The current site also has "Clear filters" when a filter is set. Keep it, as a text link after the filters.

### States

- **Loading.** Keep the head and the filters. Use the shell's loading words, never a zero.
- **No match.** "No flagged periods match", with "Clear filters".
- **Nothing published** (`available` is false). "Flagged periods are not published yet".
- **Unknown port in the URL.** The API answers 404 with candidates. "No port matches “…”", then "Did you mean: …?".
- **Request failed.** The shell's error panel with "Try again".

### Where the figures come from

All paths start with `/api/v3`.

| On the page | Request | Field |
| --- | --- | --- |
| Rows | `GET /anomalies?port=&region=&since=&limit=100&offset=0` | `items[]` |
| First day, last day | the same | `date`, `end_date` |
| "2 days" | the same | `days` |
| "peak on Sep 28" | the same | `peak_date`, can be null |
| Port | the same | `port` |
| Link of a row | `GET /ports?monitored=false` | `slug`, joined by `key` |
| Peak | `/anomalies` | `observed` |
| Threshold | the same | `expected` |
| Bar | the same | `observed`, `expected` |
| Coincides with | the same | `event`, null when none |
| "1,196", with any filter | `/anomalies` | `total` |
| Choices of the region field | `GET /ports` | the regions in `ports[].region`. Do not type a list: "Alaska" is a region of the API, but has no monitored port in this data |
| "36 periods" | the page | count of loaded `items` that began in that month |
| "3 coincide with a listed event" | the page | those with an `event` |
| "Port Arthur … is normal, with 3.6 ships waiting" | `GET /ports` | `status`, `waiting` |
| Data date | `GET /meta` | `as_of`. `/anomalies` has no `as_of`, it sends the same date as `freshness.data_through` |
| First possible day in the filter | `GET /meta` | `first_day` |
| "95th percentile", "365 days", "at least 2" | typed text | |

The note "coincides with a listed event" is real data. The API sends the event name in `event`. It says only that the dates and the place match.

**Other kinds of flag.** All drawn rows have the kind `queue_above_95th_percentile`. For any other `kind`, `expected` is a recent median and not a threshold, and `observed` can be ships at berth. Then the words "Peak" and "Threshold" are wrong. For those rows show `explanation` in the last column and leave the bar out.

### What the API cannot supply

The count of each month. The page counts the loaded rows, see "Steps" above. Everything else is in the answer.

### Differences from the current site

- The current page asks for 200 rows and says "Showing the newest 200". The design pages through all of them.
- The current page has two filters, port and date. The design adds region.
- The current page shows the score and the API's sentence in each row. The design shows neither.
- The current list is not grouped by month and has no bar.

## Advisor

![Advisor, 1440 wide](images/advisor-1440.webp)

Route `/advisor`. Document title "Advisor · DockWise". No URL parameters.

Sizes are rounded and text styles are named as in the Compare section. At 390: see the phone section.

### Page order at 1440

Header, page head and footer come from the shell. Page head text: "Advisor". Lede: "Ask about ship queues, berths and waiting times at US ports. Every number in an answer is checked against the data."

Between them is one row with two columns.

| Column | x | Width | Padding | Edge |
| --- | --- | --- | --- | --- |
| Conversation | 59 | 881 | 48 top, 56 bottom | 1px `--line` on the right |
| Help | 940 | 441 | 52 top, 22 left and right, 56 bottom | none |

The conversation is as tall as its content. The page scrolls, not a box inside it.

### Conversation column

#### Head

"Conversation" as section title on the left. "New chat" on the right, a medium outline button, 44 from the column's right edge.

#### Messages

Padding 32 top, 22 left, 44 right. So the content is about 815 wide. 28 between messages. Every question after the first has 12 more above it.

**Question.** On the right, at most 538 wide, padding 10 top and bottom, 14 left and right, fill `--wash-question`, radius `--radius`, lead-in size at weight 400, `--ink`. Line breaks that the reader typed stay.

**Answer.** On the left, 728 wide, no box. 16 between its two parts.

1. The text, 18 / 27, `--ink`. Line breaks stay. The API sends plain text. Do not read it as HTML or Markdown.
2. The check block: 1px `--line` on top, 13 padding, 10 between its lines.
   - **Check line.** A 15px icon, 7 gap, the result in small strong.
   - **Source line**, 8 lower. The data date ("DATA DATE" and "Sep 30, 2026"), 16 gap, "Source: Port status, Savannah" in small, `--ink-2`. It wraps with 2 between the lines.

When a number is not found, the check line says so and the numbers follow it, separated by commas: "2 numbers not found in the data: 17, 240". No colour. The icon is the info mark. Under it, 10 lower, stands one sentence in small, `--ink`: "Check them against the port pages before you rely on them." With one number: "1 number not found in the data: 11%" and "Check it against the port pages before you rely on it." The States part has a drawing.

#### Drawn example

Question 1: "How many ships are waiting at Savannah?"

Answer 1: "On September 30, 2026, Savannah had 3.1 ships waiting for a berth on average and 9.5 at berth. That is normal for this port: over the past year the median was 3.5 waiting and the 90th percentile 7.4. The weekly average is 2.9, down 1.1 on the week before."

- Check line: "6 numbers checked, all found in the data"
- "Source: Port status, Savannah"

Question 2: "Compare Charleston and Savannah."

Answer 2: "On September 30, 2026, Charleston had 0.1 ships waiting on average and Savannah 3.1. Both had 9.5 at berth, and both are normal for their own past year, when the median was 1.8 at Charleston and 3.5 at Savannah. Charleston had the fewest waiting."

- Check line: "5 numbers checked, all found in the data"
- "Source: Port comparison, Charleston and Savannah"

These answers are samples. The page prints whatever `answer` holds.

#### Question field

The last item of the messages, with the same left and right edges. 48 below the last answer (the 28 between messages and 20 more). 8 between its parts.

1. "Your question", small strong, the `label` of the field.
2. The field, full width: `--surface`, radius `--radius`, 1px ring in `--ink` at 24%, at least 88 high. Padding 12 top, 10 right, 10 bottom, 14 left. 10 between text and foot.
   - Text in lead-in size, weight 400. Placeholder in `--ink-2`: "For example: how many ships are waiting at Savannah?"
   - Foot, left: "Enter sends, Shift and Enter starts a new line" in tiny, `--ink-2`.
   - Foot, right: the send button, 28 x 28, radius 2, a 16px arrow up with a 2px line. Give it the label "Send".
3. 4 lower: "The conversation is kept for this browser tab only." in small, `--ink-2`.

| Field state | Send button |
| --- | --- |
| Empty | fill `--ink` at 10%, arrow `--ink-2`, not usable |
| With text | fill `--accent`, arrow `--accent-ink` |
| Focus in the field | the field gets a 2px `--focus` outline, 2 away |
| Waiting for an answer | field and button at 50% opacity, not usable |

A question can have 1 to 2,000 characters. Show the number left only for the last 200, as the current site does, in place of the hint. Let the field grow to about 8 lines, then scroll inside it.

### Help column

48 between the two blocks.

**Example questions.** Group title, 14 below it. Six rows, each at least 44 high, 1px `--line` on top, body text on the left, a 15px arrow right in `--ink-2` on the right, 12 between. A 1px `--line` closes the list.

1. "How many ships are waiting at Savannah?"
2. "Will the queue at Houston grow next week?"
3. "How long would a 300 m container ship wait at LA/LB?"
4. "Compare Charleston and Savannah."
5. "Which Gulf Coast ports are busiest?"
6. "How do you decide a ship is waiting?"

16 below: "The advisor only covers US port queues and how these figures are made." (small, `--ink-2`).

**How answers are checked.** Group title, 14 between items. Each item has a title in body strong and text in body, `--ink-2`, 2 between.

- "Every number is looked up." "A number in an answer must match a published figure or come from your question."
- "Then the answer is checked." "The result stands under the answer. A number that is not found in the data is listed there."
- "Words can still be wrong." "The check covers numbers, not words, and not which port a number belongs to. The port pages show the same figures in full."

### What can be clicked

| Element | Action |
| --- | --- |
| Send, or Enter | Sends the question. Shift and Enter starts a new line. Do not send while an input method is composing a character |
| An example question | Sends it at once. Not usable while an answer is on its way |
| New chat | Clears the conversation and forgets its id. Not usable when the conversation is empty |
| Try again, after an error | Sends the same question again |

Nothing on this page changes the URL. The conversation is in the tab's `sessionStorage`, at most the last 60 entries, and comes back after a reload. The id from the first answer goes with each next question.

### States

- **No question yet.** "No questions yet. Type one below or start from an example."
- **Waiting.** In the place of the answer, body, `--ink-2`: "The advisor is looking this up…". After 8 seconds add "This is taking longer than usual." Use a live region that announces new messages.
- **Error.** "The advisor could not answer", the reason in one sentence, and "Try again". The question stays.
- **New answer.** Scroll so that the top of the question is in view. Do not jump to the end of a long answer.

### Long text

- A long word or a pasted address in a question must break inside the bubble (`overflow-wrap: anywhere`).
- Answers can be lists of ten lines or more. They keep their line breaks and grow in height.
- With many ports the source line lists up to three names, then "and 2 more" (proposal).

### Where the figures come from

`POST /api/v3/advisor/chat` with `{ "message": "…", "session_id": "…" }`. The second field is left out for the first question.

| On the page | Field |
| --- | --- |
| Answer text | `answer` |
| "6 numbers checked" | `grounding.numbers_checked` |
| "all found in the data" | `grounding.grounded` is true |
| Numbers that were not found | `grounding.ungrounded[]`, the numbers as text |
| Data date | `as_of`, can be null. Then leave it out |
| "Port status" in the source line | `tool_calls[].name`, only those with `ok` true, translated with the table below |
| Port names in the source line | `tool_calls[].args.port` or `.ports`, else `ports[]`. `ports[]` holds registry keys. Find the name in `GET /ports` by `key` |
| Conversation id | `session_id` |
| Example questions, help texts | typed text |

Words for the source line:

| `name` | Words |
| --- | --- |
| `get_port_status` | Port status |
| `get_queue_history` | Queue history |
| `get_forecast` | 14-day forecast |
| `get_wait_estimate` | Waiting-time estimate |
| `compare_ports` | Port comparison |
| `rank_ports` | Port ranking |
| `get_anomalies` | Flagged periods |
| `list_ports` | Port list |
| `explain_method` | Method notes |
| `get_model_quality` | Model results |

Name each source once. Leave the line out when no lookup was made.

Words for the check line:

| Case | Icon | Words |
| --- | --- | --- |
| All found, more than one | check | "6 numbers checked, all found in the data" |
| All found, one | check | "1 number checked, found in the data" |
| One not found | info | "1 number not found in the data: 11%", then the sentence with "it" |
| More not found | info | "2 numbers not found in the data: 17, 240", then the sentence with "them" |
| No numbers | none | "No figures to check" |

Say "found in the data", not "match the data" or "correct". The check knows that a number exists in the looked-up figures. It does not know yet which port it belongs to.

### What the count means

Print `numbers_checked` as it comes. The two drawn counts are what the check gives for the two drawn texts. It leaves out dates, years and ordinals such as "90th". It counts every other number, also the "7" in "7-day average".

The drawn answers are samples. When no language model is used, the server writes its answers from fixed sentences, with dates such as 2026-09-30, and lists one port per line in a comparison. Plan for that form too.

### A later step: labelled figures

Small boxes under the check line could name each figure, for example "Waiting, Sep 30 3.1". They would name a port or a date, so they need a check that knows which port a number belongs to. That is issue 20. Until it is solved, do not build them and do not guess labels from the text.

The answer would then carry a list with `label`, `value`, `unit`, `port` and `ok`. The box: padding 3 top and bottom, 7 left, 9 right, 7 between its parts, 1px `--line-card`, `--radius-sm`, fill `--surface-lift`. A 13px check, the label in small `--ink-2`, the value in small strong. A figure that is not found has a dashed `--ink-2` border and a cross.

### Not in the design, but in the current site

- **A note when the language model was not used** (`fallback_used`, `fallback_reason`). The current title is "The language model was not used for this answer". Keep it, as one line in small, `--ink-2`, above the source line. It tells the reader why the wording is plain.
- The name of the provider, the list of data lookups and the conversation id. These help developers more than readers. Leave them out.

## Methods

![Methods, 1440 wide](images/methods-1440.webp)

Route `/methods`. Document title "Methods · DockWise". No URL parameters today.

Sizes are rounded and text styles are named as in the Compare section. At 390: see the phone section.

### Page layout at 1440

Header, page head and footer come from the shell. Page head text: "Methods". Lede: "How the figures on this site are made, how they compare with official statistics, and what the models can and cannot tell you."

Between them is one row with two columns.

| Column | x | Width | Notes |
| --- | --- | --- | --- |
| On this page | 59 | 331 | 22 padding left, 56 above. Sticky while the page scrolls |
| Sections | 390 | 992 | 1px `--line` on the left. This line is the rail for the ticks of the section titles |

Each section has 48 padding top and bottom and 1px `--line` below, except the last. The content has 22 padding left and right. It starts at x 411 and is 948 wide.

| Section | Anchor | Space between its parts |
| --- | --- | --- |
| This snapshot | `#snapshot` | 28 |
| When a ship is waiting | `#waiting` | 32 |
| Validation | `#validation` | 32 |
| Models and their limits | `#models` | 32 |
| Sources | `#sources` | 24 |
| Known limitations | `#limitations` | 24 |

Titles are section titles (`h2`). A lede sits 16 below its title and is at most 576 wide.

#### On this page

A `<nav>`, 216 wide. "ON THIS PAGE": mono 11 / 16, weight 500, capitals, tracking 0.05em, `--ink-2`. 12 below it the six links, one for each section, with the names above.

A link is 26 high, 4 padding top and bottom, 13 / 18. The current section is `--ink` at weight 500 and has `aria-current="true"`. The others are `--ink-2`. Hover: `--ink`. Focus: 2px `--focus`, 2 away. A long name wraps.

The current section is the last one whose title has passed the top quarter of the window. A click scrolls to the section and sets the anchor in the URL. Give sections a `scroll-margin-top` of the header's height plus 24.

### 1. This snapshot

**Three figures** in a row, each in the medium figure size of the shell (`--figure-md`, 38 / 38, weight 300, tracking -0.025em), 8 above a body label in `--ink-2`.

| Figure | Label | Cell width |
| --- | --- | --- |
| 76 | monitored ports | 331 |
| 1,065 | days processed | 220 |
| Sep 30, 2026 | latest day in the data | 441 |

**Four facts.** Rows with 1px `--line` on top and 10 padding top and bottom. The label is 331 wide, body, `--ink-2`. The value takes the rest, body, `--ink`, and wraps.

| Label | Value |
| --- | --- |
| Days covered | "Every day from January 1, 2024 on, and selected days from July 27, 2021" |
| Built | "December 22, 2026, 19:56 UTC" |
| Kind of data | "Archive only. NOAA publishes it once a quarter." |
| Counting rules | "rules_v3.2" in mono 13 / 20 |

### 2. When a ship is waiting

Lede: "Each hour, every ship is placed by its reported position and speed. It counts as waiting when all four of these hold." Title and lede sit in a box 620 wide, padding included.

**A row, 43 between: tests on the left, map on the right.**

The tests are 465 wide. Each has 1px `--line` on top, 14 padding top and bottom, and 16 between number and text. The number is mono 13 / 20, `--ink-2`, 16 wide. Title in body strong, 2 gap, text in body, `--ink-2`. Use an `<ol>`.

1. "It is standing still." "Its median speed is 0.5 knots or less inside an anchorage on the NOAA charts. A ship that drifts under 3 knots in a small area for at least 2 hours also counts."
2. "It is near a port." "The port is within 60 nautical miles. Where several are, the ship goes to one by distance and by how often ships of its class call there."
3. "It is not at a berth." "A ship is at berth when it is still within 500 m of a listed dock, or when it reports itself moored outside an anchorage."
4. "It is large enough and still queueing." "Ships under 100 m are left out. A ship that has waited over 30 days is idle, and is left out too."

The map is 440 x 376. It shows Houston in the last hour of the data. Drawing rules are those of the port page's map, with four differences: ships at berth are squares of 4.5, waiting and idle ships are circles of radius 2.75, there is no degree scale on the border, and there is no name on the sea. 12 below it the legend: "49 waiting", "55 at berth", "1 idle for over 30 days", "Charted anchorage", and the time in mono, "Sep 30, 2026, 23:00 UTC". Then a footnote in small, `--ink-2`: "Houston in the last hour of the data. This count is for one hour, so it differs from the daily average."

The map is a picture here. No zoom, no readout, no click. Give it a text alternative with the three counts.

**Paragraph**, body, `--ink`, at most 638 wide: "The daily figure is the average over 24 hours, so 3.5 means three or four ships at a time. A port’s status compares that figure with its own past year."

**Status words.** Three equal columns, 24 between. Each has 1px `--line` on top, 12 padding, a 14px status mark, 8 gap, the word in body strong, then 4 lower a sentence in small, `--ink-2`.

| Word | Sentence |
| --- | --- |
| Normal | "Every other day, usually below the 75th percentile of the port’s own past year." |
| Elevated | "At or above the 75th percentile, with at least 1 ship waiting." |
| High | "At or above the 90th percentile, with at least 2 ships waiting." |

### 3. Validation

Lede: "The US Department of Transportation publishes how many container ships wait for a berth. We compare our count of container ships with it, date by date." Title and lede sit in a box 660 wide, padding included.

In order, 32 between them unless noted:

1. **Savannah chart**, 948 wide. Title "Savannah, our count against the official one". Footnote: "131 dates that we did not use to set our counting rules. The official mean is 4.2 ships and ours is 4.4. The two are within 2 ships on 97% of the dates."
2. **"Where our count falls short"**, group title (`h3`), 16 more above it. 10 below, body, at most 640 wide: "From November 16, 2021 the queue for Los Angeles-Long Beach was held far offshore, beyond the shore receivers. On 36 dates in that period the official mean is 30.8 ships and ours is 6.3. Before that, with the queue near shore, we were still 11.0 ships short on average."
3. **Los Angeles-Long Beach chart**, 948 wide. Title "Los Angeles-Long Beach, our count against the official one". Footnote: "187 dates. From November 2021 the queue was held far offshore, beyond the shore receivers, so our count falls well short there."
4. **"All comparisons"**, group title (`h3`), 16 more above it, 12 gap, the table.

Both charts use the chart frame of the Compare page: title, date, legend, plot, footnote, table control, 20 between them. There are no switches. The date label is "LATEST DAY COMPARED", not "DATA DATE", and the date is Sep 22, 2026. The legend has two items: a line in `--ink` with "Official BTS count" and a line in `--waiting` with "DockWise count".

#### Validation chart, drawing rules

**Plot area.** The box is 948 x 300. Margins: left 32, right 92, top 26, bottom 30. So the plot is 824 x 244, from x 32 to 856 and from y 26 to 270.

**Vertical scale.** From 0. Take the largest figure of both lines times 1.02. Use the first step of 1, 2, 5, 10, 25, 50, 100, then 200, that needs five steps or fewer. The top is that number rounded up to a whole step. Savannah: the peak is 20.9, so the step is 5 and the top 25. Los Angeles-Long Beach: the peak is 101, so the step is 25 and the top 125.

**Horizontal scale.** By calendar date.

| Range | First day | Last day | Used for |
| --- | --- | --- | --- |
| held-out | January 1, 2024 | last point | Savannah |
| all | first point, July 27, 2021 | last point | Los Angeles-Long Beach |

**Lines.** Two, each 2px with round joins and caps. The official count is `--ink`, ours is `--waiting`. No markers: the points are too close, and the end labels name the lines. A line stops where two figures are more than 21 days apart. It also skips a date that lacks its figure.

**Grid and axis.** 1px `--line` at every step except 0. 1px `--ink-2` at the bottom. Ticks at the first of January, April, July and October: 4 long, or 9 long where there is a label.

| Range | Labels |
| --- | --- |
| held-out | January and July of each year |
| all | January of each year |

**Labels.** "Container ships waiting" in tiny, `--ink-2`, at the top left corner. Step labels in tiny, `--ink-2`, right aligned 8 left of the plot. Dates in the mono date style, 13 below the axis: "Jan 2024". A label is centred on its tick, in a 48px box. Within 20px of the left edge it starts at the tick.

**Boundary.** Only in the "all" range: a 1px vertical line in `--ink-2`, dashes 2 and gaps 3, at January 1, 2024. 7 right of it, at y 31, "Not used to set our counting rules" in tiny, `--ink-2`. The words go away while the readout shows.

**End labels.** They start 10 right of the plot, at x 866. Name and figure are 5 apart, both tiny. Names are `--ink-2`, figures are `--ink` at weight 500. "Official" has the last official count without decimals. "Ours" has our last count with one decimal, and both its words are italic. Each is centred on its line's last point. When the two are closer than 16, put the pair around their middle, 16 apart. The centre of the upper one stays at least 24 above the axis. Drawn: Savannah "Official 2" and "Ours 2.3", Los Angeles-Long Beach "Official 2" and "Ours 2.2".

**Pointer.** The nearest date with a figure. A 1px `--ink` line, a dot of radius 5 on each line with a 2px outline in `--page`, and the readout of the Compare chart with the full date and two rows, "Official" and "Ours". It is 12 right of the line, or 12 left when the date is past 55% of the plot.

**Figures as a table.** Columns Date, Official, Ours. Newest first. The sample shows 7 rows and the note "Container ships waiting. Newest first. 131 dates in all." List all dates in a box that scrolls.

#### All comparisons

A real `<table>`, 948 wide, seven equal columns of about 122 with 16 between. Rows have 5 padding top and bottom and 1px `--line` below. Heads 12 / 20, `--ink-2`. Cells small, tabular. The first column is left aligned, the others right aligned. "Our mean" is italic, `--waiting-text`.

| Series | Dates | Official mean | Our mean | Average gap | Within 2 ships | Correlation |
| --- | --- | --- | --- | --- | --- | --- |
| Savannah | 131 | 4.2 | 4.4 | 0.7 | 97% | 0.95 |
| LA-LB | 131 | 0.9 | 0.9 | 0.3 | 100% | 0.81 |
| National | 131 | 14.3 | 15.6 | 2.2 | 57% | 0.94 |
| National, 2021 to 2023 | 56 | 86.9 | 66.3 | 21.2 | 12% | 0.76 |
| LA-LB, near shore | 20 | 57.7 | 46.7 | 11.0 | 20% | 0.94 |
| LA-LB, offshore | 36 | 30.8 | 6.3 | 24.5 | 28% | 0.57 |

Note under the table, tiny, `--ink-2`, 10 above: "Container ships waiting. LA-LB is Los Angeles-Long Beach. The first three rows cover dates from January 2, 2024 to September 22, 2026, which were not used to set our counting rules. The last three cover July 27, 2021 to March 28, 2023. The Los Angeles-Long Beach queue moved offshore on November 16, 2021."

### 4. Models and their limits

Lede: "Each model is kept only where it beats a simple rule on dates it had not seen. Most of the gains are small." Title and lede sit in a box 620 wide, padding included.

A `<table>`, 948 wide, 32 between columns.

| Column | Width | Style |
| --- | --- | --- |
| Model | 230 | name in body strong, 4 gap, version in mono 11 / 16, `--ink-2` |
| How well it did | 370 | body, `--ink` |
| What to keep in mind | 284, the rest | body, `--ink-2` |

Heads: small, `--ink-2`, 8 padding below, then 1px `--ink-2`. Rows: 16 padding top and bottom, top aligned, 1px `--line` below. A long version name may break.

| Model | How well it did | What to keep in mind |
| --- | --- | --- |
| Queue forecast, `gbm_quantile_cqr_v1` | "The error is 1.2 to 1.9% below the best simple rule on days 2 to 14, except day 12. On days 1 and 12 it is level. The 80% interval held 82% of actual values at 7 days." | "The gain is small. Where 3 or more ships normally wait, the median comes from a simple rule and the model mostly adds the interval." |
| Wait for an arriving ship, `hurdle_gbm_v1` | "On 77,890 test calls the Brier score is 0.171, against 0.186 for the port’s own history. Lower is better. 92% of waits stayed under the predicted 90th percentile." | "It assumes that the queue stays as it was when the forecast was made." |
| Remaining wait, `hazard_gbm_v2` | "The log loss is 2.9 to 3.3% lower than a table of past waits by port, class and hours waited. Lower is better." | "It covers 73 ports, and waits up to day 14. Other waiting ships get a reason instead of an estimate." |
| Unusual days, `robust_z_cusum_v1.1` | "The site uses a simple threshold. On 56 known disruptions it caught 48 of 109 event and port pairs, or 44%. The detectors we built caught 34, or 31%, so they are kept for tests only." | "More than half of the pairs were missed. A port without a flag can still have a problem." |
| Advisor, no version | "On 40 questions written without access to the code, 36 answers passed every check." | "The check covers numbers, not wording." |

### 5. Sources

Four rows in the style of the facts in section 1.

| Label | Drawn value |
| --- | --- |
| Ship positions | "NOAA Office for Coastal Management, MarineCadastre nationwide AIS, published quarterly" |
| Ports | "IMF PortWatch ports database" |
| Anchorages and docks | "NOAA charted anchorages, and USACE port facilities" |
| Official counts | "US DOT BTS Supply Chain and Freight Indicators, container ships waiting" |

### 6. Known limitations

Two columns of 452, 43 between, filled row by row. Each item has 1px `--line` on top, 14 padding top and 18 bottom, a title in body strong, 4 gap, and text in body, `--ink-2`.

- "Queues far offshore are missed" "Shore receivers reach roughly 40 to 60 nautical miles. Ships beyond that are not counted."
- "The main count is not the official one" "It covers cargo ships and tankers. The official series covers container ships, which are only a part."
- "Some container ships are not recognised" "AIS does not say which ships carry containers. We tell by the docks they use, so a ship that never berthed in the data is missed."
- "Small ports swing more" "Some ports have too few ships for stable statistics."
- "The archive is months old" "The data ends 83 days before this snapshot was built."
- "A flag shows timing, not cause" "An event listed beside a flag happened at the same time. We do not say it was the reason."

### What can be clicked

| Element | Action | URL |
| --- | --- | --- |
| A link under "On this page" | Scrolls to the section | anchor, proposed |
| Either plot | Shows the readout | none |
| "Show the figures as a table", twice | Opens the table | none |

Nothing else on the page is a link.

### States

The page makes several requests. Each section waits and fails alone. Typed text shows at once.

- While loading, use the shell's loading words in the place of figures, charts and tables.
- If `/validation` fails, keep the lede and the text "Where our count falls short" only if its numbers are known. Show the error panel with "Try again" in the place of the charts and the table.
- If `/models` fails or lacks a model, see the fallback below.

### Where the figures come from

All paths start with `/api/v3`.

#### Snapshot, sources and limits

| On the page | Request | Field |
| --- | --- | --- |
| 76 | `GET /meta` | `ports_monitored` |
| 1,065 | the same | `days_built` |
| Sep 30, 2026 | the same | `as_of` |
| "July 27, 2021" | the same | `first_day` |
| "January 1, 2024" | none | typed. The current site has it as a constant |
| Built | `/meta` | `built_at`, shown in UTC |
| "Archive only" | the same | `live_feed` is false |
| "NOAA publishes it once a quarter" | none | typed |
| Counting rules | `/meta` | `models.labels` |
| Four sources | the same | `sources.positions`, `.port_registry`, `.geofences`, `.validation` |
| "83 days" in the limitations | the same | days between `as_of` and `built_at` |
| "Archive, 83 days old" in the page head | the same | `freshness.days_old`, counted up to the day of reading |

The two figures of 83 are equal only on the day the snapshot was built. After that the one in the head grows and the one in the limitations stays. Do not fill both from one field.

#### When a ship is waiting

| On the page | Request | Field |
| --- | --- | --- |
| 0.5 knots | `GET /models` | `labels.thresholds.still_kn` |
| 3 knots | the same | `labels.thresholds.loiter_kn` |
| 500 m | the same | `labels.thresholds.berth_dock_m` |
| 100 m | the same | `labels.thresholds.min_length_m` |
| 30 days | the same | `labels.thresholds.max_wait_days` |
| 60 nautical miles, 2 hours | none | typed |
| Ships on the map | `GET /ports/houston/vessels` | position and `state` of each ship |
| 49, 55 and 1 | the same | count of ships per `state` |
| "Sep 30, 2026, 23:00 UTC" | the same | `as_of_hour` |
| Land and anchorages | static files | see the port page |

The sentences are typed. If you type the five numbers too, add a test that compares them with `/models`.

#### Validation

`GET /validation` sends `series[]` for the charts and `agreement[]` for the table.

| On the page | Field |
| --- | --- |
| Official line | `series[].bts_awaiting_berth` |
| Our line | `series[].waiting_container_mean` |
| Date and port | `series[].date`, `series[].port` |
| Savannah's 131 dates | entries with `port` "Savannah" whose `segment` ends with "held-out period". There are 56 older ones, which are not drawn |
| Los Angeles-Long Beach's 187 dates | all entries with that `port` |
| "Latest day compared" | last `date` with both figures |
| Dates | `agreement[].days` |
| Official mean | `agreement[].official_mean` |
| Our mean | `agreement[].ais_mean` |
| Average gap | `agreement[].mean_abs_diff` |
| Within 2 ships | `agreement[].within_2`, times 100 |
| Correlation | `agreement[].pearson` |

The API sends 45 rows, with three ways of counting. Keep those with `measure` equal to `waiting_container_mean`, then pick six by name:

| Drawn name, typed | `agreement[].segment` |
| --- | --- |
| Savannah | "Savannah awaiting berth, held-out period" |
| LA-LB | "LA-LB awaiting berth, held-out period" |
| National | "All U.S. ports awaiting berth, held-out period" |
| National, 2021 to 2023 | "All U.S. ports awaiting berth" |
| LA-LB, near shore | "LA-LB awaiting berth, queue near shore" |
| LA-LB, offshore | "LA-LB awaiting berth, queue held offshore" |

If a name is not found, leave the row out. Do not show an empty one. The figures in the footnotes and in "Where our count falls short" come from the same rows: 36, 30.8 and 6.3 from the offshore row, 11.0 from the near shore row.

#### Models

`GET /models`. The sentences are typed. The numbers in them are in the API.

| Number | Field |
| --- | --- |
| Version names | `/meta` `models`, or `version` in each card |
| 1.2 to 1.9%, and which days are level | `queue_forecast.served_out_of_sample.by_horizon[].skill` times 100. A day is level when `skill_lo` is 0 or less |
| 82% at 7 days | the same list, day 7, `coverage_served` |
| 77,890 | `wait_time.calls.test` |
| 0.171 and 0.186 | `wait_time.scores.model.brier`, `wait_time.scores.history.brier` |
| 92% | `wait_time.scores.model.share_below_p90` |
| 2.9 to 3.3% | `remaining_wait.scores.improvement_ci95`. This is the 95% interval of one gain, not a range over cases |
| 73 ports | `remaining_wait.data.ports` |
| 56 disruptions | number of entries in `anomaly.by_event` |
| 109 pairs | `anomaly.gate.event_ports` |
| 48 and 34 | `anomaly.gate.detected_by_baseline`, `anomaly.gate.detected_by_detectors` |
| 36 of 40 | not in the API |

### What the API cannot supply

| Drawn | What is missing | Fallback for the first version |
| --- | --- | --- |
| Sentences about the models | `/models` has numbers and a technical `summary`, not these sentences | Type the sentences and fill the numbers from the fields above. If a field is missing, or the version differs from the one the sentence was written for, show the card's own `summary` instead |
| Advisor row, 36 of 40 | No card for the advisor. The figure comes from the project's own test notes | Type it, with the date of the test, and update it by hand. Or leave the row out |
| "January 1, 2024" as the start of daily data | No field | Keep the constant in one place in the code |
| Short names in the table | The API has longer names | The typed list above |
| Source names as drawn | The API text differs in punctuation, for example "(published quarterly)" and "containerships awaiting berths and anchored" | Show the API's text as it comes, beside the typed labels |
| The six limitations | `GET /explain?topic=limitations` sends one paragraph | Type the six items. Fill only the number of days |

### Long text

- Values in the fact and source rows wrap inside their column. They are never cut.
- The first column of the comparison table wraps. "National, 2021 to 2023" already takes two lines in 122.
- Below about 1100 wide the map moves under the tests, and the tables scroll sideways inside their own box (proposal).

### Differences from the current site

- The current validation charts draw four lines: the official count and three of ours (large cargo ships, all cargo ships, container ships). The design draws two, the only pair that counts the same kind of ship.
- The current page has a glossary with a search field, the full model cards and a list of the tables in the snapshot. The full model cards stay: put a closed row "Show the full model cards" under the table in section 4, in the style of the table control of the charts (not drawn). The search field goes, because a hard word now opens its own note where it stands. The list of tables goes too. It helps developers, and `GET /meta` has it.
- The current page title is "Methods and validation". The design says "Methods".
- The footer links now carry the names of these sections.

## Phone layout: Compare, Alerts, Advisor, Methods

These four pages at 390 wide. The Overview and the port page describe their own phone layout. Wording, formulas, states and API details are in the part of each page. This part says what changes at 390.

Side margin 24 (`--margin-phone`), content 342. One column, no rails, no ticks beside the titles. The layout holds from 390 to 767. From 320 to 389 the side margin is 16. Everything with a fixed width of 342 below is really "as wide as the content".

"Proposal" marks something that is not drawn.

### Shared by the four pages

#### Order

1. Header, 56 high (shell).
2. Page head, dark.
3. The page.
4. Footer (shell), light, 1px `--line` on top. It is the same on all four pages.

#### Page head

Dark band, `data-band="dark"`. No depth lines behind the text on these pages.

| Part | Style | Space |
| --- | --- | --- |
| Title | `--text-page`, 60 / 64, weight 300, `--tracking-page`, `--ink` | 36 above, 24 left and right |
| Lede | `--text-body`, 16 / 24, `--ink-2` | 12 above |
| Date line | data date, 8 gap, "Archive, 83 days old" in `--text-ui`, `--ink-2` | 16 above, 32 below |

- The Compare part gives `--text-h1` for the title. That is the 1440 size. At 390 use `--text-page`.
- "Compare ports" takes two lines at this size. That is intended.
- A title of more than 16 characters is 40 instead of 60 and wraps at spaces. None of the four needs it.
- `--text-page` grows to 96 at 1440. On these pages switch to `--text-h1` at 768 (proposal).

| Text | API |
| --- | --- |
| Data date | `GET /meta`, `as_of`. `/compare` sends the same `as_of` |
| "83 days old" | `freshness.days_old` |

#### Sections

A section has 44 above, 24 left and right, and 1px `--line` on top. The space below differs and is given for each one. The first section after the page head has less space above, also given there, and no line.

| Style | Size / line | Extra | CSS |
| --- | --- | --- | --- |
| Section title, `h2` | 32 / 36 | weight 300, `--tracking-display` | `--text-section` |
| Lede, 10 under the title | 16 / 24 | `--ink-2` | `--text-body` |
| Group title, `h3` | 22 / 28 | `--tracking-display` | `--figure-sm` |
| Item name | 16 / 24 | weight 500, `--ink` | `--text-base` |
| Item detail | 14 / 20 | `--ink-2` | `--text-sm` |
| Small label or note | 13 / 20 | `--ink-2` | `--text-ui` |
| Value in a list | 18 / 25 | tabular figures | `--text-value` |

`--text-body` is 18 at 1440 and 16 here. Two things stay at 18 (17.73) on the phone: the figures in "Side by side" and the text of an answer. Use `--text-value` for them.

#### Closed row

Text that stands open at 1440 folds into a row that opens. It is used four times.

| Page | Label | Height | Drawn |
| --- | --- | --- | --- |
| Alerts | "How to read a flag" | 48 | closed |
| Advisor, both screens | "How answers are checked" | 48 | closed |
| Advisor, conversation | "Example questions" | 44 | closed, opens upward |
| Methods | "On this page" | 52 | closed, sticky |

The normal form (the first two): 342 wide, 1px `--line` above and below, label 16 / 24 weight 500 at the left, chevron-down 16 in `--ink-2` at the right, 12 between.

Build it as `<details>` with `<summary>`, or as a button with `aria-expanded` and `aria-controls`. The whole row is the target. Open (proposal): the chevron points up, the content starts 16 below the row, 20 of space at its end, and the lower line moves under the content. With `--hover` the chevron turns. With reduced motion it does not.

At 768 and wider the content is always open and the row is not shown. With `<details>` that needs a second copy of the text or a script that sets `open`. The button form needs only one CSS rule. Use the button form.

```css
.fold-toggle { display: none; }
@media (max-width: 767px) {
  .fold-toggle { display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%; height: 48px; border-block: 1px solid var(--line); }
  .fold-toggle[aria-expanded="false"] + .fold-body { display: none; }
}
```

#### Touch

Every target is at least 44 high (`--touch`). Drawn heights:

| Target | Height |
| --- | --- |
| Header buttons, remove button, send button | 44 x 44 |
| Switch segments | 44, the whole switch is 50 |
| Selects and the date field | 46 |
| Full-width buttons | 46 |
| "New chat" | 44 |
| "Show the figures as a table", "Download CSV" | 44, as wide as the content |
| Links that stand alone, footer links | 44 |
| Example questions | 52 or more |
| Flagged period | about 103, the whole row |

There is no hover on touch. Give pressed rows `--wash-row` with `:active`. Put hover styles inside `@media (hover: hover)`.

#### Charts at 342

The Compare chart and the two validation charts use the chart frame of the shell in its phone form, 16 between the parts. The plot is 342 x 240.

| | 390 | 1440 |
| --- | --- | --- |
| Margins inside the plot box, left, right, top, bottom | 32, 8, 26, 30 | right is 124 (Compare) or 92 (Methods) |
| Drawing area | 302 x 184, from x 32 to 334 and from y 26 to 210 | |
| End labels at the lines | none | name and last figure |
| Legend | name, 8 gap, last figure in weight 500, italic for ships waiting | name only |
| Port markers, Compare | every 14 days, so 7 in the 90-day window | every 7 days |
| Date labels, Methods | only January of each year | January and July |

Scales, steps, lines, ticks, colours and broken lines are the same as at 1440. Without a figure on the last day the legend shows a dash.

**Readout.** The box of the shell is 188 wide and stands 12 beside the pointer. At 342 it has no room on either side while the pointer is between x 143 and 199, about a fifth of the drawing area. So at 390 there is no box (not drawn). A tap picks the nearest day, the pointer line and the points show on that day, and the legend changes to the figures of that day with the date in front, in mono 11 / 16. A tap outside the plot brings the last day back. Announce the date and the figures in a polite status region. This works for every chart at 390.

**Table and CSV rows.** Under the footnote are two rows, 342 x 44 each, 1px `--line` on top of each:

1. Chevron-down 14, 7 gap, "Show the figures as a table", 13 / 20 weight 500. The open table is 342 wide.
2. Arrow-down 14, 7 gap, "Download CSV", same text style.

At 1440 the two stand on one line. "Download CSV" is an extra. When it is not built, leave the second row out. Nothing else moves.

The API has no CSV. The page writes the file from the `series` it has already loaded, with every row of the window and not only the visible ones. Leave a missing figure empty, not 0. Proposal for the name: `dockwise-compare-waiting-2026-07-03-to-2026-09-30.csv`.

#### A word that opens

An extra, drawn at both widths. See "A word that opens" in the last part.

---

## Compare at 390

Drawn with two ports, Houston and Sabine Pass. 4451 high.

### Parts in order

| Part | Padding above, below | Space between |
| --- | --- | --- |
| Port picker | 32, 36 | 8 |
| History | 44, 40 | 32 |
| Side by side | 44, 48 | none, lines divide it |

### Port picker

**Head.** One line, baseline aligned, 6 more below it. "Ports to compare" as group title at the left, "2 of 4 selected" 13 / 20 `--ink-2` at the right.

**Port rows.** One for each chosen port, 8 apart.

- 342 x 64, `--surface`, 1px `--line-card`, `--radius-md`, padding 14 left and 8 right.
- Left: the port's line marker (24 x 14), 8 gap, name 13 / 20. Under it the region 13 / 20 `--ink-2`, indented 32, so it starts under the name.
- Right: remove button 44 x 44, no border, a 16 cross.
- A name has 242 of width. The longest one, "Calcasieu Pass LNG Terminal", fits on one line. Use `min-height` all the same, for larger text.

**Add a port.** The last row. 342 wide, at least 64 high, 82 with the drawn text. No fill, 1px dashed `--ink-2`, `--radius-md`, padding 10 above and below, 14 left, 22 right.

- Plus 20 in the first line, 12 gap, "Add a port" 13 / 20 weight 500, the note 13 / 20 `--ink-2` below it. The note wraps.
- Chevron-down 16 in `--ink-2` at the right, centred. Its middle is in line with the crosses above.
- With four ports this row is gone.

### History

1. **Text.** Title "Each port is judged by its own past", then three paragraphs 16 / 24, 12 between all of them. The first two are `--ink-2`, the third is `--ink`. The rules for the sentences are in the Compare part.
2. **Chart.** 32 lower.
   - Chart title 22 / 28, 5 lower the data date.
   - 14 lower the two switches, one above the other, 12 between.
   - Legend, plot, footnote, table row, CSV row.

**The switches.** Each is 342 wide: `--wash-track`, `--radius-md`, padding 3, 2 between the segments. The segments share the width and are 44 high.

| Switch | Segments | Width of one |
| --- | --- | --- |
| Measure | "Waiting", "At berth" | 167 |
| Range | "90 days", "1 year", "All", "Custom" | 82.5 |

**Custom dates.** An extra. "Custom" is drawn as the fourth segment. What it opens is a proposal: 12 under the switch two date fields side by side, "From" and "To", 165 wide each, 12 between, in the look of the select (46 high). 6 lower, 13 / 20 `--ink-2`: "Data from July 27, 2021 to September 30, 2026." Use `<input type="date">` with `min` and `max`. The chart changes when both dates are valid. When the start is after the end, one sentence takes the place of the limits, "The start is after the end.", and the chart stays as it is. Without this feature the switch has three segments of 111.

### Side by side

At 1440 this is a table with one column for each port. Here the figures are listed measure by measure, so that the figures to compare stand right under each other. It works the same for two, three and four ports.

**Head.** Title "Side by side", 10 lower the data date, 20 lower 1px `--ink-2`.

**The bars.** Padding 20 above and below, 20 between the parts, 1px `--line` below.

- "Against its own past 365 days", 16 / 24 weight 500, 2 lower the note 13 / 20.
- For each port: its marker and name, 4 lower its percentile bar, 342 x 104, with its own scale.

**The bar at 342.** Drawing rules as in the Compare part, with these changes:

- The third label is "90th", not "90th percentile". The full words need about 85 and only 68 is free. Screen readers get the full words.
- Proposal: "Median" is about 40 wide and ends at its tick. When the tick is left of x 40, start the label at x 0. This happens at about a third of the ports.
- Proposal: leave the "75th" label out when it would touch one of the others. This happens at about one port in ten. The same figure stands in the list below.

**The measures.** Ten blocks. Each has 18 above, 14 below, 6 between name and figures, and 1px `--line` below.

- Name 16 / 24 weight 500, note 13 / 20 `--ink-2` right under it. "Status" has no note.
- One line for each port, 32 high: marker and name at the left, the figure at the right edge, 18 / 25, tabular.

| Name | Note | Figure looks like |
| --- | --- | --- |
| Status | | status label, medium |
| Ships waiting | Daily average | italic, `--waiting-text` |
| Ships at berth | Daily average | upright, `--ink` |
| Change | Last 7 days against the 7 before | upright, always with a sign |
| Against normal | Against the mean of the past year | upright, always with a sign |
| Median | Half the days were below this | upright |
| 75th percentile | Elevated starts here | upright |
| 90th percentile | High starts here | upright |
| Forecast for Oct 7 | Median, 7 days after the data date | italic, `--waiting-text` |
| Chance of having to wait | Cargo ship of typical size, arriving on Oct 1 | upright, no decimals |

A missing figure is a dash at the right edge. Its reason goes under the line, 13 / 20 `--ink-2`, right aligned.

**Foot.** 16 above. The note about the 365 days 13 / 20, 12 lower the links "See Houston" and "See Sabine Pass". Each link is a row 44 high, 16 / 24 weight 500 `--accent`, 8 gap, arrow-right 16.

**One markup for both widths.** Keep the `<table>` and turn its rows into blocks. Put the port's marker and name into every cell and hide them at 768 and wider. `display: block` can take the table meaning away from screen readers, so write the roles out: `role="table"` on the table, `role="rowgroup"` on its parts, and these in the rows.

```html
<tr role="row">
  <th role="rowheader" scope="row">Ships waiting <small>Daily average</small></th>
  <td role="cell"><span class="cell-port">Houston</span> <span class="figure figure-waiting">51.4</span></td>
</tr>
```

```css
.cell-port { display: none; }
@media (max-width: 767px) {
  .side-by-side, .side-by-side tbody, .side-by-side tr, .side-by-side th { display: block; }
  .side-by-side thead { position: absolute; clip-path: inset(50%); }
  .side-by-side tr { padding: 18px 0 14px; border-bottom: 1px solid var(--line); }
  .side-by-side td { display: flex; align-items: center; justify-content: space-between; min-height: 32px; }
  .cell-port { display: inline-flex; }
}
```

### What differs from 1440

| 1440 | 390 |
| --- | --- |
| Ports stand in a row, remove button 26 | Ports stand in rows, remove button 44 |
| Text beside the chart | Text above the chart |
| Switches at the right of the chart title, 32 high | Under the title, full width, 50 high |
| Figures in columns by port | Figures in lines by measure |
| Links in the port's column | Links in a list at the end |

### What can be clicked

| Target | What happens |
| --- | --- |
| Remove button, label "Remove Houston" | Takes the port out and rewrites `?ports=`. Focus moves to the next remove button, or to "Add a port" |
| Add a port, the whole row | Opens the list of ports. A native `<select>` over the whole row, with its look taken away, is enough. On a phone it opens the system's own list |
| Measure switch | Changes chart, title, legend, table and CSV |
| Range switch | Loads the other window for every port |
| Plot | Picks a day, see "Charts at 342" |
| Table row, CSV row | Opens the table, saves the file |
| See Houston | `/ports/{slug}` |

Nothing on this page is sticky. No text is folded away. The figure table under the chart starts closed.

### Where the figures come from

| On the screen | Request | Field |
| --- | --- | --- |
| Data date, "83 days old" | `GET /compare?ports=` | `as_of`, `freshness.days_old` |
| Name, region | the same | `ports[].port`, `ports[].region` |
| "other 74" | `GET /ports` | `count` minus the ports chosen |
| Lines | `GET /ports/{slug}/queue`, one for each port | `series[].date`, `.waiting` or `.at_berth` |
| Figure in the legend | the same | last entry of `series`, only if its date is `end` |
| Range | the same | `days=90`, `days=365`, `start={first_day}`; Custom: `start` and `end` |
| Limits of the custom dates | `GET /meta` | `first_day`, `as_of` |
| Status | `/compare` | `ports[].status` |
| Ships waiting, pointer of the bar | the same | `ports[].waiting` |
| Ships at berth | the same | `ports[].at_berth` |
| Change | the same | `ports[].change_vs_prior_7d`, days from `recent_window_days` |
| Against normal | the same | `ports[].vs_normal_pct` |
| Median, 75th, 90th, zones of the bar | the same | `ports[].normal.waiting_median`, `.waiting_p75`, `.waiting_p90` |
| "365 days" | the same | `ports[].normal.window_days` |

---

## Alerts at 390

Drawn with no filter set and 14 periods. 3253 high.

### Parts in order

| Part | Padding above, below |
| --- | --- |
| What a flag means | 32, 36 |
| Flagged periods | 44, 48 |

### What a flag means

One paragraph, 16 / 24 `--ink`: "A day is flagged when more ships wait than the port’s 95th percentile for the 365 days before it, and at least 2. Flagged days in a row make one period." 20 lower the closed row "How to read a flag".

**Open** (proposal). Everything else that the 1440 page says about flags, in this order, 20 between the blocks:

1. "The tick on each bar is that port’s own threshold. An event listed beside a flag happened at the same time. We do not say it was the cause." 16 / 24.
2. "A flag looks back one year", 16 / 24 weight 500, then the first example as a flagged period.
3. "A flag is not the port’s status", 16 / 24 weight 500, its paragraph 14 / 20 `--ink-2`, then the second example.

The paragraph under the second point is not repeated, because it stands above the row. The rules for picking the two examples are in the Alerts part.

### Flagged periods

**Head.** Title, 10 lower "Showing 14 of 1,196, at all ports" 16 / 24 `--ink-2`.

**Filters.** 24 lower. Selects in the look of the shell: label 13 / 20 weight 500, 6 lower a box 46 high.

| Field | Width | First value |
| --- | --- | --- |
| Port | 342 | "All ports" |
| Region | 165 | "All regions" |
| Under way on or after | 165 | "Any date", in `--ink-2` |

16 between the two lines, 12 between Region and the date. The label "Under way on or after" just fits in 165. If a translation is longer, let it wrap and align the boxes at the bottom.

**Month groups.** The first month starts 40 under the filters, the next ones 44 under the last row or button. Head: month as group title, 4 lower the note 13 / 20 `--ink-2`, 14 lower 1px `--ink-2`.

**A flagged period.** The stacked form from the Alerts part, 342 wide: 14 above, 15 below, 6 between its lines, 1px `--line` below.

| Line | Left | Right |
| --- | --- | --- |
| 1 | port, `--text-item`, 15 / 20, weight 500 | dates, mono 12 / 20, `--ink-2` |
| 2 | bar, 342 x 20, threshold tick at 40%, so at x 137 | |
| 3 | peak, 14 / 20, weight 500, italic, `--waiting-text`; 6 gap; "waiting at the peak, Sep 28" 13 / 20 `--ink-2` | "threshold 1.9", 13 / 20, `--ink`, tabular |
| 4 | "Coincides with ..." 13 / 20, only with an event | |

- At least 12 between left and right. A long port name wraps. The dates do not.
- "2 days" and "No listed event" are not shown at 390. The dates say the first, and a missing fourth line says the second. Add both to the text for screen readers.
- For kinds of flag without a threshold, show `explanation` in the place of lines 2 and 3.

**More.** "Show 26 more in September": outline button, 342 x 46, 20 above. At the end of the list "Show more": primary button, 342 x 46, 24 above, and 12 lower "14 of 1,196 flagged periods shown. Pick a port to reach older ones sooner." 13 / 20 `--ink-2`.

### What differs from 1440

| 1440 | 390 |
| --- | --- |
| Three columns explain a flag, always open | One paragraph, the rest in a closed row |
| A row starts with the dates | A row starts with the port's name |
| Six columns with a head | Stacked lines without a head. "Threshold" stands beside its figure |
| Filters in one line, 34 high | Two lines, 46 high |
| Buttons as wide as their words | Buttons as wide as the content |

### What can be clicked

| Target | What happens |
| --- | --- |
| How to read a flag | Opens in place |
| Port, region, date | Filters the list and sets `?port=`, `?region=` or `?since=`. Announce the new count |
| A flagged period, the whole row | `/ports/{slug}` |
| Show 26 more in September | Opens the rest of the month in place. Focus moves to the first new row |
| Show more | Adds older rows, same focus rule |
| Clear filters (proposal: a link row 44 high under the filters) | Only shown with a filter set |

Nothing is sticky.

### Where the figures come from

| On the screen | Request | Field |
| --- | --- | --- |
| Data date, "83 days old" | `GET /anomalies` | `freshness.data_through`, `freshness.days_old`. This answer has no `as_of` |
| Port, dates | the same | `items[].port`, `.date`, `.end_date` |
| Peak and its day | the same | `items[].observed`, `.peak_date` |
| Threshold | the same | `items[].expected` |
| Bar | the same | `observed / expected x 40%`, at most 100% |
| Event | the same | `items[].event` |
| Link of a row | `GET /ports?monitored=false` | `slug`, joined by `key` |
| "1,196" | `GET /anomalies` | `total`, with any filter |
| "36 periods", "3 coincide" | the page | counted from the loaded `items` |
| Port Arthur's status and count in the closed text | `GET /ports` | `status`, `waiting` |

---

## Advisor at 390

Two screens are drawn: in conversation (1982 high) and first open (1526 high). Both are one page in two states. The second shows while the conversation is empty.

### Parts in order

| In conversation | First open |
| --- | --- |
| Conversation, padding 36 above, 40 below | Example questions, padding 36 above, 40 below |
| Closed row "How answers are checked", 40 below | the same |
| Ask bar with "Example questions" | Ask bar without that row |
| Footer | Footer |

### Conversation

28 between its parts.

**Head.** "Conversation" as section title and "New chat" at the right, centred on each other. "New chat" is an outline button, 44 high, `--line-card`, `--radius-sm`, 10 left and right, 13 / 20 weight 500. 8 lower: "The conversation is kept for this browser tab only." 13 / 20 `--ink-2`. At 1440 this line stands under the question field.

**Question.** At the right, at most 300 wide, padding 10 and 14, `--wash-question`, `--radius`, 15 / 22. Every question after the first has 12 more above it.

**Answer.** 342 wide, no box, 18 / 27. 16 lower the check block: 1px `--line`, 13, then 10 between its lines.

- Check line: check 15, 7 gap, 13 / 20 weight 500.
- Data date and source line, 8 lower: they wrap, 16 between side by side, 2 between lines.

No boxes with single figures. They are a later step, see the Advisor part.

### Example questions, first open

"Example questions" as section title, 20 lower the six questions.

- A row is 342 wide and at least 52 high, 10 above and below, 1px `--line` on top.
- Question 16 / 24 `--ink`, 16 gap, arrow-right 16 in `--ink-2`. A question of two lines makes a row of about 69.
- After the last row 1px `--line`, 16 lower: "The advisor only covers US port queues and how these figures are made." 14 / 20 `--ink-2`.

### How answers are checked

The closed row in its normal form. Open (proposal): the three points of the Advisor part, 14 between, title 16 / 24 weight 500, text 14 / 20 `--ink-2`.

### Ask bar

It sticks to the bottom of the screen, on both screens.

| | In conversation | First open |
| --- | --- | --- |
| Size | 390 x 121 | 390 x 85 |
| Padding above, below | 4, 16 | 16, 16 |
| Row "Example questions" | 44 high, 4 above the field | none, the list is on the page |

Full width, `--page`, 1px `--ink-2` on top, 24 left and right.

**Example questions row.** 13 / 20 weight 500, chevron-up 16. Open (proposal): the six questions appear above the row, inside the bar, in rows of 44, 14 / 20. The bar may cover at most 60% of the screen. Above that the list scrolls. Picking a question sends it and closes the list.

**Field.** 342 wide, at least 52 high, `--surface`, `--radius-md`, a 1px ring in `--ink` at 24%, padding 14 left and 4 right.

- Text 16 / 24. Never smaller, or iOS zooms into the page.
- Placeholder "Ask about a port or its queue" in `--ink-2`. It is shorter than at 1440, so that it fits in one line.
- Send button 44 x 44, `--radius-sm`, arrow-up 18, label "Send". Empty: `--ink` at 10%, arrow `--ink-2`. With text: `--accent` and `--accent-ink`.
- The label "Your question" is there for screen readers only.
- The hint about Enter is left out. On a phone Enter starts a new line and the button sends.
- The field grows to 4 lines, then scrolls inside. The button stays at the bottom.

```css
.ask-bar {
  position: sticky;
  bottom: 0;
  background: var(--page);
  border-top: 1px solid var(--ink-2);
  padding: 4px var(--margin-phone) max(16px, env(safe-area-inset-bottom));
}
@media (max-width: 767px) {
  html:has(.ask-bar) { scroll-padding-bottom: 136px; }
}
```

- The bar is the last child of `<main>`. It lets go when the footer comes up, so it never covers the footer.
- No parent may have `overflow: hidden`, or it does not stick.
- `env()` needs `viewport-fit=cover` in the viewport tag.
- `scroll-padding-bottom` keeps a focused link from hiding behind the bar.
- After sending, scroll the new question to the top of the screen. Do not jump to the end of a long answer.

### What differs from 1440

| 1440 | 390 |
| --- | --- |
| Conversation and help side by side | One column |
| Question field at the end of the messages | Bar at the bottom of the screen |
| Six examples always open | Open before the first question, then folded into the bar |
| "How answers are checked" open | Closed row after the conversation |
| Field 88 high with a hint, send button 28 | Field 52 high, send button 44 |

### What can be clicked

| Target | What happens |
| --- | --- |
| Send | Sends the question. Not usable when empty or while waiting |
| An example question | Sends it at once. The first-open screen becomes the conversation |
| Example questions row | Opens the list above the field |
| New chat | Clears the conversation and shows the first-open screen |
| How answers are checked | Opens in place |

### Where the figures come from

| On the screen | Source | Field |
| --- | --- | --- |
| Data date in the page head | `GET /meta` | `as_of`, `freshness.days_old` |
| Answer | `POST /advisor/chat` | `answer` |
| "6 numbers checked" | the same | `grounding.numbers_checked` |
| "all found in the data" | the same | `grounding.grounded` |
| Numbers not found | the same | `grounding.ungrounded[]` |
| Data date under an answer | the same | `as_of` |
| Source line | the same | `tool_calls[]` with `ok` true, and `ports[]` |
| Conversation after a reload | the browser tab | `sessionStorage` |

---

## Methods at 390

8725 high. The longest of the four, so it has its own way to move around.

### Parts in order

| Part | Anchor | Padding above, below | Space between |
| --- | --- | --- | --- |
| On this page | | 52 high | |
| This snapshot | `#snapshot` | 40, 44 | 24 |
| When a ship is waiting | `#waiting` | 44, 44 | 28 |
| Validation | `#validation` | 44, 44 | 32 |
| Models and their limits | `#models` | 44, 44 | 24 |
| Sources | `#sources` | 44, 32 | 24 |
| Known limitations | `#limitations` | 44, 34 | 24 |

"This snapshot" has no line on top. The row above it has one.

### On this page

A row right under the page head, 390 x 52, `--page`, 1px `--line` below, 24 left and right. "On this page" 13 / 24 `--ink-2`, 12 gap, the current section 16 / 24 weight 500, chevron-down 16 at the right.

It sticks to the top of the screen while the page scrolls. The site header scrolls away, so `top: 0` is right.

```css
@media (max-width: 767px) {
  .on-this-page { position: sticky; top: 0; z-index: 2; background: var(--page); }
  .methods section { scroll-margin-top: 52px; }
}
```

- The name in the row changes with the section, by the rule in the Methods part. Do not announce the change.
- Open (proposal): a list under the row, over the page, `--surface-lift` with `--shadow-popup`. Six rows of 48, 16 / 24, the current one weight 500 with a 2px `--accent` bar at the left. A tap scrolls to the section, closes the list, sets the anchor and moves the focus to the section title. Escape and a tap outside close it.
- "Models and their limits" is the longest name. It fits beside the label.

### This snapshot

**Three figures.** "76" and "1,065" side by side, 171 each. 20 lower "Sep 30, 2026" alone. Figures 38 / 38, weight 300, `--figure-md`. Labels 8 lower, 14 / 20 `--ink-2`.

**Four facts.** Label 13 / 20 `--ink-2`, 2 lower the value 16 / 24. 12 above and below, 1px `--line` on top of each. The version of the counting rules is mono 14 / 24. The last one has no space below.

### When a ship is waiting

1. Title and lede.
2. **Four tests**, an `<ol>`. Each has 14 above and below and 1px `--line` on top. Number mono 13 / 24 `--ink-2`, 12 wide, 16 gap. Title 16 / 24 weight 500, 2 lower the text 14 / 20 `--ink-2`.
3. **Map of Houston**, 342 x 292. Drawing rules of the small port map: ships at berth are squares of 4.5, waiting and idle ships are circles of radius 2.75, only "Houston" and "Galveston" are named, no degree scale, no name on the sea, the mile scale at the top right. 12 lower the legend, 20 between items and 6 between lines, then the footnote 13 / 20.
4. One paragraph, 16 / 24 `--ink`.
5. **Three status words**, one under the other. Each has 14 above and below and 1px `--line` on top: mark 14, 8 gap, word 16 / 24 weight 500, 2 lower the sentence 14 / 20 `--ink-2`.

### Validation

1. Title and lede.
2. **Savannah chart**, with table row and CSV row.
3. **"Where our count falls short"**, group title, 10 lower the text 16 / 24 `--ink`.
4. **Los Angeles-Long Beach chart**, the same. The dashed line at January 1, 2024 stays. Its words are shorter here: "Not used for rules".
5. **"All comparisons"**.

Both charts follow "Charts at 342". The legend has the last figure of each line: "Official BTS count 2", "DockWise count 2.3".

**All comparisons.** The table of seven columns becomes six blocks. There is no sideways scrolling.

- Head: group title, 4 lower "Container ships waiting. LA-LB is Los Angeles-Long Beach." 13 / 20, 14 lower 1px `--ink-2`.
- A block has 16 above and below, 10 between its lines, 1px `--line` below.
- The name of the series 16 / 24 weight 500. Then two lines of three figures, each 114 wide: label 13 / 20 `--ink-2` above the figure 16 / 24, tabular.

| | First | Second | Third |
| --- | --- | --- | --- |
| Line 1 | Dates | Official mean | Our mean, italic, `--waiting-text` |
| Line 2 | Average gap | Within 2 ships | Correlation |

- 14 under the last block the note about the dates, 13 / 20 `--ink-2`. It says "The first three rows". The blocks have the same order as the rows, so the sentence can stay.

Use the way of "Side by side" on the Compare page: one `<table>`, roles written out, each row a grid of three columns with the name across all of them, and the column name repeated in each cell for this width.

### Models and their limits

Title and lede, then five blocks. Each has 18 above and below, 12 between its parts, 1px `--line` on top.

- Name 16 / 24 weight 500, 2 lower the version in mono 12 / 16 `--ink-2`. The Advisor has no version, and no empty line in its place.
- "How well it did" 13 / 20 `--ink-2`, 2 lower the text 14 / 20 `--ink`.
- "What to keep in mind", the same. At 1440 this text is `--ink-2`. Here the label is the quiet part and both texts are `--ink`.

A long version name breaks after an underscore (`<wbr>`).

### Sources

Like the four facts: label 13 / 20 above the value 16 / 24, 12 above and below.

### Known limitations

Six items, one under the other. 14 above and below, 1px `--line` on top, name 16 / 24 weight 500, 2 lower the text 14 / 20 `--ink-2`.

### What differs from 1440

| 1440 | 390 |
| --- | --- |
| List of sections at the left, sticky | One closed row, sticky at the top |
| Tests beside the map | Tests above the map |
| Status words in three columns | One under the other |
| Two tables | Blocks |
| Limitations in two columns | One column |
| "Not used to set our counting rules" | "Not used for rules" |

### What can be clicked

| Target | What happens |
| --- | --- |
| On this page | Opens the list of sections |
| Plot, two charts | Picks a date, see "Charts at 342" |
| Table row and CSV row, two of each | Opens the table, saves the file |

The map is a picture. A tap does nothing.

### Where the figures come from

| On the screen | Request | Field |
| --- | --- | --- |
| Data date, "83 days old" in the page head | `GET /meta` | `as_of`, `freshness.days_old` |
| 76, 1,065 | the same | `ports_monitored`, `days_built` |
| First day, built, kind of data | the same | `first_day`, `built_at`, `live_feed` |
| Counting rules | the same | `models.labels` |
| Sources | the same | `sources.positions`, `.port_registry`, `.geofences`, `.validation` |
| Ships on the map, 49, 55 and 1 | `GET /ports/houston/vessels` | `items[].lat`, `.lon`, `.state`, counted by `state`; `as_of_hour`. Show no ship names or numbers |
| Lines and legend figures | `GET /validation` | `series[].date`, `.bts_awaiting_berth`, `.waiting_container_mean` |
| Dates, both means | the same | `agreement[].days`, `.official_mean`, `.ais_mean` |
| Average gap, within 2 ships, correlation | the same | `agreement[].mean_abs_diff`, `.within_2` times 100, `.pearson` |
| Figures in the model texts | `GET /models` | see the table in the Methods part |
| "83 days" in the limitations | `GET /meta` | days between `as_of` and `built_at` |

Sentences, labels, tests and limitations are typed text, the same strings as at 1440.

---

## Checks before release

1. At 390 and at 320 the page does not scroll sideways, also with "Calcasieu Pass LNG Terminal" and "Los Angeles-Long Beach" chosen.
2. With text at 200%, nothing is cut. Rows grow.
3. Every target is at least 44 high.
4. Compare with two, three and four ports, and with one port that has no normal level.
5. The ask bar leaves the footer free, and the field stays in view when the keyboard is open.
6. A link to `/methods#models` lands with the title below the sticky row.
7. With the keyboard: closed rows open with Enter and Space, and no focused element hides behind a sticky bar.

## States

What a page shows while it loads, when the API fails, and when a figure is missing. The Overview and the port page are drawn. The other pages use the same parts.

Text styles, buttons, links, the data date and the select are those of the shell. Lines and washes use the names from "Additions to the theme". "Proposal" marks something that is not drawn.

### Which state applies

| Situation | How to tell | What shows |
| --- | --- | --- |
| Nothing has arrived yet | first request still open | Loading |
| No data at all | `GET /meta` and the page's main request failed, nothing in the cache | API not reachable, for the whole page |
| One request failed, others worked | that request failed, nothing in the cache for it | The error of one section |
| A refresh failed | the request failed, older figures are in the cache | Refresh failed |
| The API answered without a figure | the field is `null` | Missing figure |
| The API answered that an output does not exist | `available` is false, with `reason` | No forecast, no estimate |
| The API answered with an empty list | `items` is empty and `available` is true | No ships, no flagged periods |

Never mix the last three with an error. A failed request says nothing about a port. A real zero is written "0.0".

### Loading

Pictures: [1440](images/loading-1440.webp), [390](images/loading-390.webp).

#### When

On the first load of a request. When a new range or port loads over old figures, the old ones stay at half opacity instead.

#### What appears at once

Everything that does not depend on data, at its final height: header, page title, lead, buttons, section headings and ledes without figures, controls, frames, map keys. Nothing moves when the figures arrive.

- No grey blocks in the shape of text or figures.
- No zeros and no dashes. A dash means "no figure".
- Counts inside controls are left out: "All", "East Coast", "Gulf Coast" instead of "All 76". The control is right aligned, so it grows to the left when the counts arrive.
- The data date is left out of panel heads.
- The second sentence of the hero says "Counted at the monitored ports" until the number 76 is known. The same when the API is not reachable.

#### The loading words

One line in the middle of the area that is being filled.

| Part | Look |
| --- | --- |
| Moving mark | 16 x 16. A ring, r 6.5, 1.5px `--ink` at 18%, and a quarter arc of the same circle at full strength with round ends: `M8 1.5A6.5 6.5 0 0 1 14.5 8`. One turn in 900ms, linear (proposal) |
| Gap | 9 |
| Words | 14 / 20, `--ink-2`. They name what is loading and end in "…" |
| Slow line | 6 lower, 14 / 20, weight 500, `--ink`: "This is taking longer than usual." |

The slow line appears after 8 seconds. Its space is not kept free, because the words are centred. In a left aligned area it starts 25 from the left, in line with the words.

With reduced motion the mark stands still. The words carry the meaning.

#### The areas on the Overview

| Area | Size at 1440 | Size at 390 | Words |
| --- | --- | --- | --- |
| Header | data date in mono 12 / 17, `--ink-2` | not in the header | "Loading the data date" |
| Dispatch line | as in the shell | the same | "DATA DATE", then "Loading…" |
| Hero map | 760 x 650, 1px `--line-control` at the top, left and bottom | 390 x 354 between two lines of 1px `--ink-2` | "Loading the ships waiting for Houston…" |
| Status panel, under its title | 1266 x 211 | 334 x 251 | "Loading each port’s status…" |
| Map of the US | 1278 wide, as high as the map, 1px `--line` around it. The words stand 120 from the top, so that they are on the screen | 342 x 216, 1px `--line` around it | "Loading the map…" |

The key of the hero map stands there without counts: "Ship waiting", "Ship at berth", "Idle for over 30 days", "Charted anchorage". At 1440 it is 12 below the map, 22 between the items. At 390 "Ship at berth" is left out, as in the finished page. There the gaps are 18 and 6.

At 390 the region select says "All regions".

#### Words on the other pages (proposal)

| Page | Words |
| --- | --- |
| Port page | "Loading the port’s figures…", "Loading the ship positions…", "Loading the queue history…", "Loading the forecast…", "Loading the estimate…", "Loading the flagged periods…" |
| Compare | "Loading the ports…", "Loading the queue history…" |
| Alerts | "Loading the flagged periods…" |
| Methods | "Loading the snapshot…", "Loading the validation…", "Loading the model results…" |

#### For screen readers

The area is a `role="status"` region with the words in it. The mark is hidden. Put `aria-busy="true"` on the section. The slow line is read when it appears. Do not move the focus when the figures arrive.

### API not reachable

Pictures: [1440](images/api-down-1440.webp), [390](images/api-down-390.webp).

#### When

`GET /meta` and the main request of the page both failed, and there is nothing in the cache. Then no figure appears anywhere on the page, not even an old one from another section.

#### What stays

- The header with its links. In place of the data date: "Data date unknown". The search field is at 50% opacity and `disabled`, because it has no list of ports. At 390 the search button is disabled in the same way and the menu still works.
- The title and the lead of the page.
- The footer. Its data line says "Data date unknown". It has no mark in front, at both widths. Red and amber are for ports only.

#### What goes

- On the Overview: both buttons and the dispatch line of the hero, the hero map and its key. The hero becomes the plain dark band with the depth drawing, 404 high at 1440. The title starts 76 below the header.
- Every section below the hero.

At 390 the hero keeps its height for the text, with 96 of padding at the bottom. "Data date unknown" stands under the lead in mono 12 / 17, `--ink-2`.

#### The panel

It stands on the seam, like the status panel: 56 above the light band. `--surface`, radius 4, `--shadow-panel`.

| Part | 1440 | 390 |
| --- | --- | --- |
| Width | 661, from x 59 | 366, from x 12 |
| Padding | 32 32 28 | 24 20 20 |
| Title | 29 / 33, weight 300, `--text-h3` | 22 / 28, weight 400, `--figure-sm` |
| Sentence, 8 lower | 18 / 25, `--ink-2` | 16 / 24, `--ink-2` |
| Button, 20 below the sentence | "Try again", primary, large, 38 high | the same, 46 high, full width |
| Row "For developers" | 44 high, side padding 32 | 48 high, side padding 20 |

The light band ends 120 below the place of the panel at 1440.

| Text | Words |
| --- | --- |
| Title | "Cannot reach the DockWise API" |
| Sentence | "No figures are shown until it answers." |
| Button | "Try again" |
| Closed row | chevron-down 14, 7 gap, "For developers" in 13 / 20, weight 500, `--ink` |

**The row for developers** has 1px `--line` on top and is closed at first. The whole row is the button, with `aria-expanded`. Open, the chevron points up and below it, 10 apart, with 24 of padding at the end (the open row is made but not in the page drawing):

1. "Start the API with this command, or set VITE_API_BASE to where it runs." 14 / 20, `--ink-2`.
2. The command in a box: `uv run dockwise serve api`, mono 13 / 20, padding 10 12, fill `--wash-hover`, radius 2.

#### Behaviour

- "Try again" asks for everything that failed. While it runs, the button is disabled and its words are "Trying again" (proposal). The panel stays.
- When the API answers, the page goes to its loading state and then fills.
- Give the panel `role="alert"`. The focus stays where it was. After a failed second try the panel is read again.
- Keyboard order: header links, "Try again", "For developers", footer.

#### Other failures with the same panel (proposal)

The kinds come from the existing error texts. Only the first is drawn.

| `kind` | Title | Sentence | In the row for developers |
| --- | --- | --- | --- |
| `network` | "Cannot reach the DockWise API" | "No figures are shown until it answers." | `uv run dockwise serve api` |
| `timeout` | "The API took too long to answer" | "Try again in a moment." | the address of the API |
| `no_snapshot` | "No data snapshot is published" | "The API is running but has no data to serve yet, so no figures are shown." | `uv run dockwise serve publish` |
| `bad_response` | "Unexpected answer from the API" | "No figures are shown." | "Check that VITE_API_BASE points at the DockWise API." |
| `http` | "The API failed" with the number in brackets | "No figures are shown until it answers." | the number and the path |

### The error of one section (proposal)

When `/meta` works and one request does not, only its section changes. The heading stays. In place of the content stands the box from "A port without a forecast, an estimate or a flag", with three differences: the edge is 1px solid `--ink`, the mark is a cross (icon close, 17, 2px, `--ink`), and 14 below the sentence stands "Try again", outline strong, medium, 44 high at 390.

The words say what is missing: "The forecast could not be loaded." Never "No forecast", which is an answer.

### Refresh failed

Pictures: [1440](images/refresh-failed-1440.webp).

#### When

Figures are on the page and a later request for them failed. The query then has `isError` and still has its `data`.

#### The bar

The figures stay as they are, at full strength. Above them stands one bar. On the port page it takes the place on the seam, 56 above the light band, and the key figures panel follows 16 lower.

| Part | 1440 | 390 |
| --- | --- | --- |
| Size | 1322 wide, 56 high | 366 wide |
| Look | `--surface`, 1px `--ink` at 40%, radius 3, no shadow | the same |
| Padding | 11 12 11 21 | 16 |
| Layout | one row, 24 between text and button | text, then 14 lower the button |
| Icon | info, 18, `--ink`, 10 before the text, in line with its first line | the same |
| Text | 15 / 22, `--ink`. The first sentence is weight 500 | the same |
| Button | outline strong, 32 high | 44 high, full width |

The bar at 390 is made but not drawn in a page.

Words: "Could not refresh. The figures below were loaded at 2:40 pm and may be out of date." and "Try again".

#### Behaviour

- One bar per page, even if several requests failed. Take the oldest load time.
- "Try again" asks for all failed requests again. The bar goes away when they all work. The page moves up then, so do it only after a press, never by itself while someone reads.
- `role="status"`, so it is read without interrupting.
- After more than 24 hours write the day too: "were loaded on Dec 21 at 2:40 pm" (proposal).
- The bar has no colour. Amber and red are for port status.

### Missing figure

Pictures: [1440](images/missing-figures-1440.webp).

The API sends `null`. The page shows a dash and the reason in words. It never shows 0 and never leaves the place empty.

On September 30, 2026, 29 of the 76 ports had no "Against normal". This state is common.

| Place | Dash | Reason |
| --- | --- | --- |
| Key figure, medium | 24 x 2, in the middle of the 39 high line of the figure | the note of the figure: "Normal level under 0.5 ships", 13 / 20, `--ink-2` |
| Table row | about 11 x 1.5, right aligned like the figures | opens as a word, see below |
| Compare column | 12 x 1.5 in a line 20 high, left aligned | under it, 13 / 20, `--ink-2`. The row stays at least 60 high |
| Percentile bar | 18 x 2, `--ink-2`, 10 gap, at the left, in a line that starts 11 below the top | "No figure for this port on the data date" beside it, 13 / 20, `--ink-2` |
| Card on a map | 11 x 1.5 at the right end of the row | under the row, 13 / 18, `--ink-2` |

The dash is a drawn line in `--ink-2`, not a character. Screen readers get "Not available" and the reason.

**In a table row** there is no room for a reason under the dash. So the dash is a button with the dotted underline of a word that opens (see "A word that opens"). Its note:

- Title: "No figure"
- Text: "The normal level of this port is under 0.5 ships. That is too low for a percentage to mean much." This is new text.
- Link: "More in Methods", to `/methods#waiting` (proposal for the anchor).

The row itself leads to the port page. The button lies above the stretched link of the row, so a press on the dash opens the note and not the port. At 390 the stacked row has the room, so the reason stands under the dash (proposal).

**In a percentile bar without a count** the scale with its three marks stays. The bar, the pointer and the count go. This case does not occur in the data of September 30, 2026: every monitored port had a count. The drawing uses real percentiles and leaves the count out.

**In a percentile bar without a scale,** when the 90th percentile is 0, it is the other way round. The count, the pointer and the bar stay, 46 high in all, and the zones, ticks and labels go. The sentence under it says "The median, 75th and 90th percentile of the past 365 days are all 0.0, so there is no scale to draw. The status is Normal." This was the case at 7 ports.

**Sorting.** Missing figures go last in both directions.

#### A number that could not be checked

In an advisor answer. The API sends `grounding.ungrounded` with the numbers it did not find.

| Part | Look |
| --- | --- |
| Check line | info icon 15, 7 gap, "1 number not found in the data: 11%", 13 / 20, weight 500 |
| Sentence, 10 lower | "Check it against the port pages before you rely on it." 13 / 20, `--ink` |
| Source line, 16 lower | as on the Advisor page |

With more numbers: "2 numbers not found in the data: 17, 240", "Check them against the port pages before you rely on them."

The 11% in the drawing is an example. No published answer had it.

The answer itself is not changed. No colour marks the number, because red and amber mean port status.

### A port without a forecast, an estimate or a flag

Pictures: [1440](images/no-forecast-1440.webp), [390](images/no-forecast-390.webp).

Drawn for Calcasieu Pass LNG Terminal, at both widths.

The section stays, with its heading and a lede that needs no figures. In place of the content stands one box.

| Part | Look |
| --- | --- |
| Box | 620 wide at 1440, 342 at 390. Radius 3, no fill, padding 18 20 20 18, 14 between mark and text |
| Edge, no output | 1px dashed, `--ink-2` at 70% |
| Edge, a real zero | 1px solid, `--ink` at 24% |
| Mark, no output | a dash 14 x 1.5, `--ink-2`, in a cell 20 x 22 |
| Mark, a real zero | "0" in `--ink` in the same cell |
| Title | 15 / 22, weight 500, `--ink` |
| Reason, 5 lower | 14 / 20, `--ink-2` |

| Section | Lede | Title in the box | Reason |
| --- | --- | --- | --- |
| Forecast | "Ships waiting on each of the 14 days after the data date." | "No forecast for this port" | "The forecast covers only ports with enough waiting ships in the year it was built on. This port had too few." |
| How long one ship waits | "The chance that an arriving ship has to wait, and for how long." | "No wait estimate for this port" | "The estimate covers only ports with enough waiting ships in the year it was built on. This port had too few." |
| Recent flagged periods | the usual one | "No flagged periods for this port" | "Nothing is flagged at this port in the published data. A queue is flagged only from 2 ships up." |

The first two are "no output". The third is a real zero. The form of the estimate and the link to all flagged periods go away.

**The reason** in the API is technical: "the models cover the ports that were busy enough over the year their ports were chosen on, and this is not one of them". Keep a short list in the app from known reasons to plain sentences. For a reason that is not in the list, show the API's own text with a capital and a full stop.

### A long port name

Drawn on the same page as the missing forecast.

Three ports have names of more than 16 characters: Calcasieu Pass LNG Terminal, Los Angeles-Long Beach, New York-New Jersey.

| Place | Up to 16 characters | Longer |
| --- | --- | --- |
| Port page, 1440 | 96 / 96 | 64 / 68 |
| Port page, 390 | 60 / 64 | 40 / 44 |
| Tables, cells, lists | wrap to a second line, never cut | the same |
| Labels on a map | never wrap | the same |

Weight 300, tracking -0.035em, `--ink`, as for the short names. The name wraps at spaces only. At 1440 this one takes one line, at 390 two.

In the head at 1440:

- Padding above the breadcrumb 52, then 14 between breadcrumb, name and facts, and 6 more above the facts.
- The name starts 18 from the rail. The short names start at 15. The smaller letters need less correction.
- The marker on the rail leaves 6 free at the top and bottom of the name.
- The head is 376 high here and not 404. Let it follow its content.

**No code.** 11 ports have no code. The facts row then has the status, the region and the data date with its age, with the usual 24 between them. Leave the element out, so that its gap goes too.

**Other parts of this page**

| Part | What it shows |
| --- | --- |
| Ships waiting | "0.0" in the usual size, italic, `--waiting-text`. It is a real zero |
| Against normal | dash, "Normal level under 0.5 ships". At 390 it wraps to two lines in its cell, and the cell grows |
| Lede of the map | "Positions at 23:00 UTC on Sep 30, 2026, the last hour in the data. No ship was waiting and 1 was at berth." |
| Link to the list | "List the ship". With more ships "List the 4 ships" |
| Map key | "1 at berth", "Charted anchorage". Groups with no ship are left out |
| Lede of the history | "Jul 3 to Sep 30, 2026. 16 of the 90 days had at least one ship waiting." |

Write numbers and verbs together: "1 was", "2 were", "No ship was". Use one function for all these sentences.

### A port without ships

Pictures: [1440](images/no-ships-1440.webp), [390](images/no-ships-390.webp).

Drawn for Ashtabula. `items` is empty and `available` is true.

The heading "Where the ships were" stays. There is no lede, no map, no key and no link. One sentence: "No ships at this port in the last hour of the data."

| | 1440 | 390 |
| --- | --- | --- |
| Place | second column, 5 below the top of the title, so that both stand on one line | 10 below the title |
| Text | 18 / 26, `--ink-2` | 16 / 24, `--ink-2` |
| Height of the section | 154, with 56 above and below | 182 |

The rest of the page stays as it is.

If `available` is false, the list was not published. That is a different message: "Ship positions are not published", with the reason. Use the dashed box.

### A port without a charted anchorage

Pictures: [1440](images/no-anchorage-1440.webp), [390](images/no-anchorage-390.webp).

Drawn for Morehead City. "Near" means within 10 nautical miles of the port or of one of its ships. The map stays, without outlines. The key leaves out "Charted anchorage". The footnote is replaced:

"NOAA charts no anchorage near this port. A ship counts as waiting here when it stays in one small area for at least 2 hours."

Then the hour of the data stays in the key, "Sep 30, 2026, 23:00 UTC".

This was also the first port map that is not Houston. What it needed:

| | 1440 | 390 |
| --- | --- | --- |
| Whole width | 958 | 342 |
| Map | 888 x 788, with the scale at the edge | 342 x 304, no scale at the edge |
| Labels at the edge | every 5 minutes, because every 20 would show fewer than two | none |
| Waiting | dot r 5 | r 3.5 |
| At berth | square 8 x 8 | 6 x 6 |
| Idle | ring r 4 | r 3 |
| Scale bar | 4 nautical miles in two halves, lower right | 2 nautical miles, lower left |
| Port name | 13 / 16, weight 500 | the same |
| Key | 14 below, starts at the left edge of the map | 12 below |
| Footnote | 13 / 20, at most 620 wide | 342 wide |

The marks are a little larger than on the Houston map, because there are only four. In the app use one size for all ports. The Houston sizes are fine.

The picture uses 4 miles where the rule in the port page part gives 1, 2, 5, 10 or 20. Follow the rule.

### Where the figures come from

All paths start with `/api/v3`.

| On the page | Request | Field |
| --- | --- | --- |
| "loaded at 2:40 pm" | none | the time of the last good answer in the browser: `dataUpdatedAt` of the query |
| "Data date unknown" | `GET /meta` failed | |
| Dash at "Against normal" | `GET /ports`, `GET /ports/{port}`, `GET /compare` | `vs_normal_pct` is `null` |
| "Normal level under 0.5 ships" | the same | not a field, see below |
| 0.2, 0.6, 1.0 at the bar | the same | `normal.waiting_median`, `normal.waiting_p75`, `normal.waiting_p90` |
| "all 0.0" | the same | the same three are 0 |
| 0.0, 1.0, −0.6 | `GET /ports/{port}` | `waiting`, `at_berth`, `change_vs_prior_7d` |
| No code | the same | `locode` is `null` |
| No forecast | `GET /ports/{port}/forecast` | `available` false, `reason` |
| No estimate | `GET /ports/{port}/wait-time` | `available` false, `reason` |
| No flagged periods | `GET /anomalies?port={port}&limit=8` | `total` is 0 |
| No ships | `GET /ports/{port}/vessels` | `items` is empty, `available` true |
| "1 was at berth" | the same | count of `items[].state` |
| "16 of the 90 days" | `GET /ports/{port}/queue?days=90` | `stats.days_with_queue`, `stats.days` |
| "1 number not found" | the advisor's answer | length of `grounding.ungrounded` |
| 11% | the same | `grounding.ungrounded[]` |

#### What the API cannot supply

| Needed | What to do |
| --- | --- |
| Why "Against normal" is missing | The rule is fixed: the API leaves it out when `normal.waiting_mean` is under 0.5. If the mean is 0.5 or more and the figure is still `null`, write "No figure for this port on the data date" |
| Reasons in plain words | The list in the app, see above |
| Whether NOAA charts an anchorage near a port | Not in the answer. The app knows it from the map file of the port |
| When the server last had figures | Only the browser's own load time is known, and the bar says that |

### What differs from the current site

- The bar under the header with the data date goes. The date and its age stand in the page head, see "How old the data is".
- `Loading` draws grey blocks for charts, rows and figures. They go. The words and the kept height take their place.
- `QueryView` shows the load time and the error in one paragraph with the address of the API. The bar shows one sentence.
- Each section shows its own error with a command in it. With the API down that is the same text several times. The page shows one panel.
- The dash gives its reason in a `title`, which touch and the keyboard do not reach. The reason becomes visible text, or a note in tables.

## Open states and small features

What opens when a reader presses something on a map, in the search field or on a word, and three small features: words that open, "Download CSV" and custom dates. The features are extras. The pages work without them, and the drawings of whole pages do not show them, except "Download CSV" on Compare and Methods at 390.

Text styles, buttons, links, status labels and selects are those of the shell. "Proposal" marks something that is not drawn.

### Shared by everything that opens

**Look.** Cards and notes lie over the page. They push nothing, except the card under a map at 390.

`--shadow-popup` is in "Additions to the theme". Use it for the cards on a map and for the notes. It has a stronger edge than `--shadow-panel`, because a white card on pale water needs one. The value for dark is a proposal.

Fill `--surface-lift`, radius 4 (`--radius`).

**Rules for all of them**

- One at a time. Opening a second one closes the first.
- Escape, the close button and a press anywhere else close it.
- After Escape or the close button, the focus goes back to what opened it. After a press elsewhere it goes where the reader pressed.
- It opens on press and on Enter or Space. Never on hover alone.
- It closes when the page changes, the map is moved or a region is picked.
- Use `position: absolute` in the section, so that it scrolls with the page. Keep it 8 away from the edge of the window.
- It may appear with `--hover` as a fade. With reduced motion it is there at once.

**Close button.** Icon close in `--ink`. At 1440 28 x 28 with an icon of 15, at 390 44 x 44 with an icon of 18. Radius 2, no fill, hover `--wash-hover`. It stands further right than the text, so that the cross lines up with the edge of the content. Label "Close".

### A port mark is open

Pictures: [1440](images/port-mark-1440.webp), [390](images/port-mark-390.webp).

#### 1440

Drawn on the national map with Sabine Pass.

**Ring.** The open mark gets a ring: 2px `--ink`, no fill, 6 outside the mark. For Sabine Pass the radius is 24.

**Card.**

| Part | Look |
| --- | --- |
| Size | 264 wide, as high as its content, here 262 |
| Padding | 10 18 16, 10 between the parts |
| Title | the port's name, 15 / 22, weight 500, `--accent`, underlined at all times: 1px `--accent-underline`, 0.22em below. A link to `/ports/{slug}` |
| Status | status label, medium |
| "Ships waiting" | 13 / 20 `--ink-2`, under it the figure in `--figure-md`, 38 / 39, weight 300, italic, `--waiting-text` |
| "At berth", "Against normal" | one line each: name 13 / 20 `--ink-2` at the left, figure 14 / 20 weight 500 `--ink` at the right |
| Last row | 1px `--line` on top, 12 below it the medium text link "See this port" with an arrow |

Drawn: "High", 23.4, 3.6, "+56%".

**Missing figure:** a dash 11 x 1.5 at the right end, and under the row the reason in 13 / 18 `--ink-2`: "Normal level under 0.5 ships".

**Pointer.** A triangle at the side of the card that faces the mark, 16 along the edge and 9 out of it, `--surface-lift` with the same 1px edge. Its tip is at the height of the mark.

**Place** (rule, from the drawing)

1. Right of the mark, 12 from the ring. If the card would leave the map, left of it.
2. The pointer is always at the height of the mark. The card moves up or down along it, to stay 8 inside the map. The pointer stays at least 16 from a corner of the card.
3. The card covers names and marks next to it. That is fine.

The default popup of the map library opens above the mark and moves the map. Turn that off and place the card yourself: ask the map for the position of the port in px, and ask again after a zoom.

#### 390

The card stands under the map, in the page, and not over it.

- Order: map, status counts, the Hawaii note with the size scale, then 20 lower the card. So it stands under the key and not directly under the map. The key belongs to the map and stays with it.
- 342 wide, radius 4, `--surface-lift`, 1px `--line-card`, no shadow, no pointer.
- Padding 8 18 18, 6 between head and content, 10 between the facts.
- The name is 18 / 25, weight 500, in a line 44 high with the close button.
- The last part is a button and not a link: "See this port", outline strong, large, 46 high, full width, 12 below the facts, no line.
- The ring is 5 outside the mark.
- What follows moves down. If the card is not on the screen, scroll until it is, with `block: 'nearest'`.
- Pressing another mark fills the same card.

#### Keyboard and screen readers

- Each mark is a button with the name "Sabine Pass, 23.4 ships waiting, High" and `aria-expanded`.
- 76 marks are many stops. Keep the link that stands before the map on the current site: "Skip map: same figures in the table". It shows when it has the focus.
- The order of the stops is by ships waiting, highest first.
- The card is a `role="dialog"` without `aria-modal`, named by its title. When it opens from the keyboard, the focus moves to the title. Tab goes to the close button, then to "See this port", then to the next mark, which closes the card.

| Text | API |
| --- | --- |
| Name, link | `GET /ports?monitored=true`, `ports[].port`, `.slug` |
| Status | `ports[].status` |
| 23.4 | `ports[].waiting` |
| 3.6 | `ports[].at_berth` |
| "+56%" | `ports[].vs_normal_pct` |

No request is needed. The map already has these figures.

### A ship mark is open

Pictures: [1440](images/ship-mark-1440.webp).

Drawn at 1440 on the map of Houston, for four kinds of ship. The same card as for a port, with these differences:

- The title is not a link. It says what the ship is: "Tanker, 180 m", in `--ink`.
- No large figure and no last row. A ship has no page of its own.
- The ring has a radius of 10, 2px `--ink`. The card stands 7 to 12 from the ring.

**State line.** Mark 12, 9 gap, 14 / 20, weight 500, `--ink`.

| State | Mark in 12 x 12 | Words |
| --- | --- | --- |
| `waiting` | dot r 5, `--waiting` | "Waiting" |
| `berth` | square 9 x 9, `--berth`, 1px `--ink` edge | "At berth" |
| `idle` | ring r 4.5, 2px `--status-normal`, filled with `--surface` | "Idle for over 30 days" |

**Content**

| Ship | Title | Facts |
| --- | --- | --- |
| Waiting, with an estimate | "Tanker, 180 m" | "Waited so far" 4 hours, "Chance of a berth within 24 hours" 27% |
| Waiting, without one | "Tanker, 298 m" | "Waited so far" 353 hours, then "Chance of a berth within 24 hours" with a dash, and under it "Waited too long to judge. The estimate covers only the first 336 hours of a wait." |
| At berth | "Cargo ship, 304 m" | none |
| Idle | "Tanker, 230 m" | "Not counted as waiting." in 13 / 18 `--ink-2` |

The facts have the form of "At berth" in the port card. A long name wraps, and the figure stays on its first line. These figures are upright and in `--ink`. Italic magenta is for counts and times of queues in general, not for one ship.

**Never show the name or the number of a ship in the card.** The site publishes counts. The list of ships is the only place for a name.

**Overlapping dots** (proposal). A press takes the mark whose middle is nearest, within 12 (22 at 390).

**390** (proposal). The docked card of the port, under map and key, with the title in `--ink` and no button. Ring 5 outside the mark.

**Keyboard.** The dots are no tab stops. The list of ships has the same facts. Its link "List the 105 ships" stands before the map at 1440 and after it at 390. Hide the dots from screen readers. The map has one text: "Map of the waters off Houston with 49 ships waiting and 55 at berth."

| Text | API: `GET /ports/{port}/vessels` |
| --- | --- |
| "Tanker", "Cargo ship" | `items[].class`, "tanker" or "cargo" |
| "180 m" | `items[].length_m`. Without a length only "Tanker" |
| State | `items[].state` |
| "4 hours" | `items[].waited_hours`, whole hours |
| "27%" | `items[].p_berth_24h`, times 100, no decimals |
| Reason | `items[].no_estimate_reason` |

**The reasons** in plain words. The API sends a short reason, then a detail after a semicolon.

| The reason starts with | On the page |
| --- | --- |
| "waited" | "Waited too long to judge. The estimate covers only the first 336 hours of a wait." |
| "waiting again after a berth" | "Waiting again after a berth. The estimate covers only the wait before the first berth of a visit." |
| anything else | the text before the semicolon, with a capital and a full stop |
| nothing | "No estimate for this ship." |

Take the 336 from the reason if it is there, and not from the code.

### The list of ships

Not drawn. All of it is a proposal, so that the link "List the 105 ships" has a target.

- It opens in place, under the map section, over the full 1322, with 28 above it. The link then reads "Hide the list", the chevron points up, and `aria-expanded` is true.
- The table has the look of "Figures of a chart" in the shell. Columns: "State" with its mark, "Ship" as in the title of the card, "Name", "Waited so far", "Chance of a berth within 24 hours". Keep the number of the ship if the current list needs it.
- First the waiting ships, longest wait first. Then idle, then at berth.
- A missing chance is a dash. Its reason stands beside it in `--ink-2`, not in a tooltip.
- After twelve rows the box scrolls, with `tabindex="0"` and the label "Ships at Houston in the last hour of the data".
- 390: stacked rows, 1px `--line` between, padding 12 0. First line the ship and its state, second line the name, then the two facts.

### Find a port

Pictures: [results, 1440](images/find-port-1440.webp), [results, 390](images/find-port-390.webp), [no match, 1440](images/find-port-no-match-1440.webp), [no match, 390](images/find-port-no-match-390.webp), [empty field, 1440](images/find-port-empty-1440.webp).

#### The field

The search field of the header. It is a combobox. Pressing it, or the slash key, puts the focus there and opens the panel. Enter alone no longer sends a form.

#### The panel, 1440

Under the field, 360 wide. Its top is 46 below the top of the page, so it crosses the bottom line of the header and leaves room for the focus outline of the field. Right edges in line, 24 from the window edge. Drawn on the dark header:

- Fill `--surface`, radius 4, padding 4 on top.
- Edge 1px `--line-control`, shadow `0 18px 40px -16px #00000066`.

It has three views.

**1. Ports match.** Drawn with "new".

| Part | Look |
| --- | --- |
| Head | 32 high, padding 0 16, 12 / 16 `--ink-2`: "4 ports" at the left, "Ships waiting" at the right |
| Row | at least 52 high, padding 0 16 |
| Name | 14 / 20 `--ink`, the typed part in weight 700. Then 8, the code in mono 11 / 16 `--ink-2` |
| Second line, 2 lower | the region in 12 / 16 `--ink-2`, in a lane of 76, 10 gap, the status label, small |
| Figure, right | 18 / 25 italic, `--waiting-text` |
| Active row | fill `--wash-question` and a 3px `--accent` edge at the left |
| Last line | 32 high, 1px `--line` on top, 12 / 16 `--ink-2`: "Arrow keys move, Enter opens, Escape closes" |

Drawn rows: New Haven USHVN, East Coast, Normal, 0.5. New Orleans USMSY, Gulf Coast, Normal, 17.4. New York-New Jersey, without a code, East Coast, Normal, 8.0. Newport News USNNS, East Coast, Normal, 0.0.

**2. No match.** Drawn with "xyz".

- "No port matches" in 15 / 22, weight 500, `--ink`. 2 lower in 13 / 20 `--ink-2`: "DockWise covers 76 US ports. Look through a region instead." Padding 12 16.
- Then the five regions. Row 38 high, 1px `--line` on top, padding 0 16. The name in 14 / 20 `--ink`; at the right "26 ports" in 12 / 16 `--ink-2`, 8 gap, arrow-right 14 in `--ink-2`. The arrow is right, because the row leads to another page.
- 6 below the regions the last line with the keys.

**3. Empty field.** The same list of regions with another head: "Type a port name or its code" and "Or look through a region."

#### Which ports match (proposal)

Compare without upper and lower case and without accents, spaces, commas and hyphens at the ends.

1. Names that start with the text.
2. Names in which a later word starts with it: "beach" finds Los Angeles-Long Beach.
3. Codes that start with it.
4. Regions that start with it.

Inside each group by name. Show at most 8. With more, the head says "8 of 23 ports". Start with the first letter typed.

The API knows short names that are not in the list of ports, for example "LA". So before the page says "No port matches", ask `GET /ports/{text}` once, 300ms after the last key. If it answers, show that port. If it answers 404, `candidates` may hold names.

#### What is pressed, and the keyboard

| Element or key | Action |
| --- | --- |
| Port row | `/ports/{slug}` |
| Region row | `/?region=Gulf%20Coast#map` |
| Down, Up | moves the active row, from the last to the first and back |
| Enter | opens the active row. The first port is active at once. In the two views with regions nothing is active until an arrow key is pressed, and Enter does nothing |
| Escape | closes the panel, the text stays. A second Escape empties the field |
| Tab | closes the panel and moves on |

The focus stays in the field all the time. Use `role="combobox"` with `aria-expanded`, `aria-controls` and `aria-activedescendant`. The rows are `role="option"` in a `role="listbox"`. Give each row a plain name: "New Orleans, Gulf Coast, Normal, 17.4 ships waiting". Announce "4 ports" and "No port matches" in a polite status region.

The pointer over a row makes it active. There is only one highlight.

#### 390

The search button of the header opens a full screen in the dark page colour.

| Part | Look |
| --- | --- |
| Header | 56 high as in the shell. One button instead of two: close, 44 x 44, icon 20, 12 from the edge |
| Field | padding 16 24 12 around it. 342 x 48, radius 2, 1px `--line-card`. Icon 16, then the text in 16 / 24. Under 16 some phones zoom into the field |
| Clear button | in the field at the right, 44 x 44, icon 16. Only when there is text. It empties the field and keeps the focus. Label "Clear" |
| Head of the list | 40 high, padding 0 24 |
| Port row | at least 64 high, padding 0 24. Name 16 / 24, the rest as at 1440 |
| No match, empty field | title 18 / 25, sentence 14 / 20, padding 20 24 12 |
| Region row | 48 high. Name 16 / 24, count 14 / 20 |

There is no line about keys. The view for the empty field is not drawn at 390.

It is a modal dialog, `aria-modal="true"`, with the label "Find a port". The page behind it does not scroll. Focus goes to the field, so that the keyboard of the phone opens. Close or Escape brings the focus back to the search button. The back button of the browser closes it too (proposal).

#### Where the figures come from

| Text | API: `GET /ports?monitored=true` |
| --- | --- |
| Name, code, region | `ports[].port`, `.locode`, `.region` |
| Status, figure | `ports[].status`, `.waiting` |
| "4 ports" | the page counts the matches |
| "26 ports" | the page counts `ports[].region`. The API has no list of regions |
| "76 US ports" | `count`, or `ports_monitored` from `GET /meta` |

The list is only loaded when the field is first used. Until it is there, the panel says "Loading the ports…" with the moving mark. If it fails: "The list of ports could not be loaded." and "Try again".

### A region is picked

Pictures: [1440](images/region-1440.webp), [390](images/region-390.webp).

The rules for zoom, names and address are in the Overview part. This is what the drawing of the Gulf Coast adds.

#### 1440

| Part | Look |
| --- | --- |
| Switch | "Gulf Coast 23" is chosen. The other counts do not change |
| Map | the size of the national map. The picture is 1278 x 620, because it was drawn as a cut-out |
| Water, frame, land of the neighbour country | as described for the zoomed view in the Overview part |
| Marks | the formula of the national map. They do not grow with the zoom |
| Names | 13 / 16, weight 500, with the figure in italic `--waiting-text`. 21 of the 23 ports have room. Port Arthur and Texas City have none |
| Behind the names | a soft halo in the colour under the text, `--land` or `--water`, because the coast runs through some of them: `text-shadow: 0 0 2px, 0 0 2px, 0 0 3px, 0 0 3px` |
| Size scale | in open water, 22 above the lower frame |
| Status counts, 20 below | "Normal 17 ports", "Elevated 4", "High 2" |
| Table title | "Gulf Coast ports with the longest queues" |
| Button under the table | "Show all 23 ports", beside it "Top 12 by ships waiting" |

The gulf has no name on the map.

The view fits the ports of the region, see "Region picked" in the Overview part. The places of the names were set by hand for this picture. In the app use the rule for labels of the Overview part. Ports without room get no name.

A region with twelve ports or fewer has no button under the table. The words are then "All 6 ports" (proposal).

#### 390

The select says "Gulf Coast, 23 ports". The map keeps its 216 height. The picture is 166 high, with 9 names in 12 / 16. 16 below it the counts as small labels, and 16 lower the size scale. The Hawaii note goes away.

At that size many marks lie on each other. A press takes the smaller of two marks. The list under the map is the sure way.

#### Behaviour

- The zoom takes 300ms. With reduced motion the new view is there at once.
- The focus stays on the switch. Announce "Gulf Coast, 23 ports" in a polite status region.
- An open card closes.
- The choice stays in the address, so back returns to the last region.

| Text | API |
| --- | --- |
| "Gulf Coast 23" | count of `ports[].region` |
| "17", "4", "2" | count of `ports[].status` in the region |
| Marks, names, table | `GET /ports?monitored=true`, filtered in the page. No new request |

The land comes from the file of the national map.

### A word that opens

Pictures: [1440](images/word-note-1440.webp), [390](images/word-note-390.webp).

An extra. A hard word gets a dotted underline. A press opens a short note.

#### The word

| State | Look |
| --- | --- |
| Rest | the text as it is, with an underline: dotted, 1.5px, in the colour of the text, 0.24em below. Pointer cursor |
| Open | a wash behind the word, `--wash-question`, 3 wider on each side, radius 2 |
| Focus | 2px `--focus` outline, offset 3 |

```css
.term {
  position: relative;
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  color: inherit;
  text-decoration: underline dotted 1.5px;
  text-underline-offset: .24em;
  cursor: pointer;
}
.term::after { content: ''; position: absolute; inset: -12px -4px; } /* 44 high */
.term[aria-expanded="true"] {
  background: var(--wash-question);
  box-shadow: 0 0 0 3px var(--wash-question);
  border-radius: 2px;
}
```

Only the first use in each panel or section. Never in a heading, a button or a link, and never two in lines next to each other, because their press areas would overlap.

#### The note

| Part | 1440 | 390 |
| --- | --- | --- |
| Width | 300 | 342, from x 24 |
| Padding | 10 16 14 | 6 16 |
| Head | 28 high: the word in 15 / 22, weight 500, `--ink`, and the close button | 44 high |
| Text | 4 lower, 14 / 20, `--ink-2`, one or two sentences | directly under the head, 15 / 22, `--ink-2` |
| Link | "More in Methods" with an arrow, medium text link, 10 below the text | the same, in a line 44 high |

It stands 6 below the wash. At 1440 its left edge is the left edge of the wash. If it does not fit there, its right edge is the right edge of the wash. At 390 it is always as wide as the content. It covers the text below and pushes nothing. It has no pointer.

#### The words and their notes

| Word on the page | Title of the note | Text | Link |
| --- | --- | --- | --- |
| "at berth" in "Ships at berth" | "At berth" | "A ship is at berth when it is stationary within 500 metres of a dock, or reports that it is moored while it lies still outside an anchorage." | `/methods#waiting` |
| "90th" in the head of the forecast table | "90th percentile (p90)" | "The daily average should stay at or below this figure 9 times in 10. It is the upper end of the 80% interval." | `/methods#models` |
| the dash at "Against normal" in a table | "No figure" | "The normal level of this port is under 0.5 ships. That is too low for a percentage to mean much." | `/methods#waiting` |

The first text is a shorter version of the entry `at_berth` in the glossary. **The other two are new text.** The glossary has no entry for "p90" or "percentile", and `/explain` finds nothing for it. Add an entry there with the same words, so that the advisor and the page say the same.

The forecast table says "90th" and not "p90". So the word that opens is "90th", and the note gives both forms.

**A warning about "90th".** In the percentile bar and in the port table "90th" is something else: the 90th percentile of the port's past 365 days. The note above is only for the forecast. For the bar write (proposal, new text): "On 9 of 10 days in the past year the queue was at or below this figure. From here on the status is High, if at least 2 ships are waiting."

More words that can get a note later: "normal" (glossary entry `normal`), "Elevated" (`status`), "Charted anchorage" (`anchorage`), "idle" (`waiting`), "80% interval" (`forecast_method`).

#### Behaviour

- The word is a `<button>` with `aria-expanded` and `aria-controls`. In a table head it stands inside the `<th>`.
- The note follows the word in the HTML, so Tab goes from the word to the close button and the link.
- It has `role="note"`, or `role="dialog"` with the word as its name.
- When it opens, the focus stays on the word. Announce the text by moving the note into a polite status region or by `aria-describedby` on the word while it is open.

#### Where the text comes from

Keep the short texts in the app. The answers of `GET /explain?topic=` are longer, two to four long sentences, and name sources and rules. They fit the Methods page and not a note of 300.

### Download CSV

Pictures: [1440](images/csv-1440.webp), [390](images/csv-390.webp).

An extra. A text button that saves the figures of a chart or a table as a file.

#### Look

Icon, 7 gap, "Download CSV" in 13 / 20, weight 500, `--ink`. The icon is 14, stroke 1.75: an arrow down onto a line, `M12 4v12M6 10.5l6 6 6-6M5 20.5h14`. It looks like the table control beside it.

Hover: 1px underline, 0.22em below. Focus: 2px `--focus` outline, offset 2, radius 2.

#### Place

| Where | 1440 | 390 |
| --- | --- | --- |
| Chart | on the line of "Show the figures as a table", 28 to the right of it | a second row under it: 342 wide, 44 high, 1px `--line` on top |
| Port table | on the line of "Show all 76 ports", 28 to the right of "Top 12 by ships waiting" | centred in a row 44 high, 4 below the button. The note follows 14 lower |

When the table under a chart is open, the button stays on the line of the control, above the table.

Drawn for the queue chart and the national table. Every chart with a table control can have it: forecast, Compare, validation.

#### The file (proposal)

The API has no CSV. The page writes the file from what it has already loaded. No request is made.

| | Queue chart | National table |
| --- | --- | --- |
| Name | `dockwise-houston-queue-2026-07-03-to-2026-09-30.csv` | `dockwise-ports-2026-09-30.csv`, with a region `dockwise-ports-gulf-coast-2026-09-30.csv` |
| Rows | every day of the window, oldest first | every port of the chosen region, in the order on the page. All 76, not only the 12 on the screen |
| Columns | `date`, `ships_waiting`, `ships_at_berth` | `date`, `port`, `code`, `region`, `ships_waiting`, `ships_at_berth`, `status`, `change_7_days`, `against_normal_pct`, `median`, `p75`, `p90` |
| Fields | `series[].date`, `.waiting`, `.at_berth` | `as_of`, then `ports[].port`, `.locode`, `.region`, `.waiting`, `.at_berth`, `.status`, `.change_vs_prior_7d`, `.vs_normal_pct`, `.normal.waiting_median`, `.normal.waiting_p75`, `.normal.waiting_p90` |

Rules:

- A missing figure is an empty cell, never 0.
- A plain hyphen for minus, a point for decimals, no plus sign, no percent sign, no comma in thousands. The signs of the page are for reading, not for a file.
- UTF-8. Names with a comma stand in quotes: `"Freeport, TX"`.
- A day without data inside the window is left out, as in `series`.

#### Behaviour

A `<button>`. It saves at once and changes nothing on the page. Announce "File saved" in a polite status region. It appears together with the figures, not while they load. In a state without figures it is not there.

### Custom dates

Pictures: [1440](images/custom-dates-1440.webp), [390](images/custom-dates-390.webp), [start after the end, 1440](images/custom-dates-error-1440.webp), [start after the end, 390](images/custom-dates-error-390.webp).

An extra. A fourth choice in the range switch of the queue chart. Drawn for Houston, July 1 to 31, 2024.

#### 1440

The switch has "90 days", "1 year", "All" and "Custom". Once "Custom" is chosen, a line opens 14 under it, with its right edge in line with the switch.

The head of the chart then has its title and its control in line at the top, not at the bottom. The line makes the head higher, and the chart moves down.

| Part | Look |
| --- | --- |
| "From", "To" | 13 / 20, weight 500, `--ink`, 7 before the field |
| Field | 118 x 30, `--surface`, 1px `--line-control`, radius 2, padding 0 8 0 9. Date in 13 / 20 with tabular figures, calendar icon 14 at the right, both `--ink` |
| Between the fields | 14 |
| Limits, 14 after the second field | "Data from Jul 27, 2021 to Sep 30, 2026" in 12 / 16, `--ink-2` |

Use `<input type="date">` with `min` and `max`. The browser draws the field and the calendar, and writes the date in the order of the reader's language. The drawing shows "07/01/2024". The width of 118 fits that form. Let the field grow for others.

#### 390

- The switch is 342 wide. Its four choices share the width, 44 high.
- 16 lower the two fields side by side, 165 wide each, 12 between them. The label stands above, 6 gap. The field is 46 high, radius 3, padding 0 12, text 16 / 24, icon 18.
- 8 lower the limits. Then the legend and the chart.

#### The words that change

| Part | Words |
| --- | --- |
| Chart title | "Houston queue, Jul 1 to 31, 2024" |
| Lede | "Jul 1 to 31, 2024. Every one of the 31 days had at least one ship waiting." |
| Figures | Average waiting 60.3. Peak waiting 98.0, "Jul 10, 2024". Average at berth 57.7 |
| Data date under the title | stays "Sep 30, 2026". It says how far the archive goes, not what the chart shows |
| Dates on the axis | "Jul 1" and "Jul 31" |

**How to write a range.** One month: "Jul 1 to 31, 2024". Two months of one year: "Jul 3 to Sep 30, 2026". Two years: "Dec 1, 2025 to Jan 31, 2026". One day: "Jul 10, 2024".

The scale follows the rule of the queue chart. The largest figure is 98.0, so the axis runs 0, 25, 50, 75, 100.

#### Behaviour

1. A press on "Custom" opens the line. Both fields hold the window that was on the screen, so the chart does not change yet (proposal). The focus stays on the switch.
2. When both dates are complete, inside the limits and in order, the page asks for the window at once. There is no button. While it loads, the old chart stays at half opacity.
3. Another choice in the switch closes the line. The page remembers the two dates until it is left (proposal).
4. The choice is not in the address, like the other ranges.

**The start is after the end.** The chart, the title and the figures stay as they were. 8 under the fields one sentence appears:

- Info icon 15, 7 gap, 13 / 20 (14 / 20 at 390), weight 500, `--ink`: "The start is after the end, so the chart still shows Jul 1 to 31, 2024."
- Both fields get a 2px `--ink` edge: the 1px border and 1px inside it. No red. Red means High.
- `aria-invalid="true"` on both fields, and `aria-describedby` with the sentence. The sentence is a polite status region.
- No request is sent. The API would answer 422.
- It goes away when the dates are in order.

Drawn with From August 15, 2024 and To July 31, 2024.

**Other cases** (proposal)

| Case | What shows |
| --- | --- |
| A date outside the limits | the same form: "The data runs from Jul 27, 2021 to Sep 30, 2026." |
| A field is empty or half typed | nothing. Wait |
| Start and end are the same day | one point on each line, no line |
| The window has no days with data | the chart gives way to the dashed box: "No days with data in this window" and "Try a longer window." |
| The window starts before January 1, 2024 | the footnote gets one more sentence: "The archive is processed for every day from Jan 1, 2024, and for sampled days only before that." The lines break where days are missing, by the rule for "All" in the Port part |

#### Where the figures come from

| Text | API |
| --- | --- |
| Limits, `min` and `max` | `GET /meta`, `first_day` and `as_of` |
| Lines | `GET /ports/{port}/queue?start=2024-07-01&end=2024-07-31`, `series[].date`, `.waiting`, `.at_berth` |
| Title, lede | the same, `start` and `end`, `stats.days`, `stats.days_with_queue` |
| 60.3, 98.0, "Jul 10, 2024", 57.7 | the same, `stats.waiting_avg`, `.waiting_peak`, `.waiting_peak_date`, `.at_berth_avg` |
| No data in the window | `series` is empty and `stats` has no fields |

`stats.days` counts the days with data, not the days on the calendar. If the two differ, write "All 20 days with data had at least one ship waiting." (proposal).

The API does not say from which day on the archive is complete. January 1, 2024 is a fixed date in the app.

### What the API cannot supply

| Needed | What to do |
| --- | --- |
| Texts for the notes, and any text for "p90" | Short texts in the app. Add the missing entry to the glossary |
| Reasons for a missing estimate in plain words | The small table above |
| Short names of ports in the search | Ask `GET /ports/{text}` before saying that nothing matches |
| Regions with their number of ports | Count them in the list of ports |
| A CSV file | The page writes it |
| The day from which the archive is complete | A fixed date in the app |

### What differs from the current site

| Current site | Here |
| --- | --- |
| The popup of the map library, above the mark | A card of the page itself beside the mark, docked under the map at 390 |
| The popup of a ship shows its name and its number | Only what it is, its length and its state |
| Names of ports and ships in `title` tooltips | A press opens the card. Nothing depends on hover |
| "Find a port" offers the browser's own list of names | A list of the page itself with code, region, status and figure |
| Ranges `90d`, `1y`, `all` | A fourth, `custom`, with a start and an end |
| No download | "Download CSV" |

### Everything that can be pressed

| Element | Action |
| --- | --- |
| Port mark | opens its card |
| Port's name and "See this port" in the card | `/ports/{slug}` |
| Ship mark | opens its card |
| "List the 105 ships" | opens the list |
| Search field, search button, slash key | opens the search |
| Port row, region row in the search | `/ports/{slug}`, `/?region=…#map` |
| Region switch, region select | zooms the map, filters the table |
| Word with a dotted underline, dash in a table | opens the note |
| "More in Methods" | the section of the Methods page |
| "Download CSV" | saves a file |
| "Custom" | opens the two date fields |
| Close button, Escape, a press elsewhere | closes what is open |
