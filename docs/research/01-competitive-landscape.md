# Competitive landscape: port congestion and vessel-queue analytics

*Research note, 14 December 2026. Prepared for a small team building an open, low-cost monitor of ship queues at US seaports (NOAA AIS, validated against the BTS/MARAD weekly series). All web sources accessed 14 Dec 2026.*

## Executive summary

1. **The field has consolidated.** Kpler now owns MarineTraffic and FleetMon (2023) and Spire Maritime (Apr 2025); Windward went private (Mar 2025); Xeneta bought eeSea (Aug 2025); Sinay became Safecube. Kiel's congestion tracker and project44's free Port Intel appear to have stopped.
2. **About 40 offerings measure or publish congestion, but their numbers do not agree.** Each uses its own waiting-zone rule, statistic, vessel scope and port attribution. Beacon's 2025 global anchor time is 0.33 days as a mean but 0.11 days as a median. Estimates of the share of the fleet tied up run from about 5% to 30% or more, depending on whether ships at berth are counted.
3. **The detailed data is paywalled, and most prices are not published.** Kpler, Vortexa, Signal Ocean, Oceanbolt, Lloyd's List Intelligence, Windward, S&P Global and Clarksons publish no prices. List prices exist only for research subscriptions (Linerlytica USD 1,500, Drewry USD 2,170–2,340, Sea-Intelligence EUR 2,200–2,600 a year), Freightos Terminal (from USD 119 a month) and the Marine Exchange's LA-LB reports (USD 55–95 a month).
4. **Free tools are limited and mostly cover container ships.** The options are Portcast's weekly 600-port tracker, GoComet's 3 searches a week, Safecube's 14-day trial and Beacon's annual review. IMF PortWatch is free but counts port calls, not queues.
5. **The official US benchmark is narrow.** BTS publishes MARAD's weekly counts of container ships only: a Tuesday-afternoon AIS snapshot of inbound ships with status "anchored", plus an LA-LB count taken from the Marine Exchange queue, which includes ships in drift/holding areas. It has 309 dates since Jul 2021 with gaps of up to 49 days, is public domain, and has a free API.
6. **US container queues are near zero while global congestion is at a record.** On 8 Dec 2026, 12 container ships were waiting nationally (LA-LB 1, Savannah 6; 2026 mean 8.4), against a record 4.31m TEU waiting worldwide in late Aug 2026. At these low counts, false positives are the project's main credibility risk: on held-out LA-LB data the pipeline gave 3.8 ships against 0.7 official.
7. **Nobody publishes accuracy.** None of the offerings reviewed publishes how well its queue counts match an independent series, or how skilful its congestion forecasts are. The only accuracy claim found is for ETAs: Windward says about 87% of ETAs made 10 days ahead land within ±48 h (vendor claim).
8. **The open gap is real.** No free source offers daily, per-port US queues for all cargo classes with history back to 2015. BTS's one tanker snapshot (Apr 2025) is "not ongoing", tanker and bulk congestion data is enterprise-only, and three public US port series ended between 2015 and 2023.
9. **The biggest project risk is the live feed.** NOAA's archive is 3–5 months behind, and aisstream.io has disabled sign-ups and key creation; the plan records a 31 Dec 2026 shutdown. "Daily nowcasts" therefore depend on securing and archiving a replacement feed this month.
10. **Recommendation: position the project as the open, validated reference series for ships waiting at US ports.** P0: secure the feed, automate the BTS benchmark and fix the low-count bias. P1: publish a methods crosswalk, a full validation scorecard (301 + 258 official dates) and per-port pages. P2: add tanker and bulk complexes, alerts, forecasts only with published skill, and a grounded advisor.

**Evidence tags used throughout:**

| Tag | Meaning |
|---|---|
| *read* | I opened the page or PDF myself. "Partly summarised" means the fetch tool condensed a long page. |
| *API* | I queried the data API myself. |
| *search* | Taken from a search-engine result summary; I did not open the page. |
| *secondary* | A news report relaying the claim. |
| *vendor claim* | A marketing statement I could not verify. |
| ⚠ | Dated before Dec 2024, or undated and probably older, so possibly outdated. |
| *inference* | My own reasoning, not a sourced fact. |

Prices and customers are reported only where a source states them; otherwise the report says "not public" or "not stated".

**Contents:** §1 who is in the market (Q1) · §2 profiles (Q2) · §3 comparison table · §4 metrics and definitions (Q3) · §5 gaps, table stakes and differentiators (Q4) · §6 implications for this project · §7 limits · references.

---

## 1. Who measures, publishes or forecasts congestion (Q1)

### 1.1 Market map

| Group | Offerings reviewed | What they sell around congestion |
|---|---|---|
| A. AIS and commodity intelligence | Kpler (incl. MarineTraffic, FleetMon, former Spire Maritime), Vortexa, Signal Ocean, Oceanbolt (Veson), Lloyd's List Intelligence, Windward, S&P Global, Clarksons Research | Global vessel-level data for traders, owners, charterers and insurers. Congestion is one module among many. |
| B. Container visibility | project44, Portcast, Shippeo, GoComet, ShipsGo, Vizion, Safecube (formerly Sinay), Windward, Kpler Container Intelligence | Shipment ETAs and exception alerts. Congestion feeds the ETA and is often given away as a free tracker. |
| C. Container research and indicators | Linerlytica, Sea-Intelligence, Drewry, Xeneta (incl. eeSea), Beacon, Freightos Terminal, Kuehne+Nagel, Flexport, Descartes | Weekly or monthly market intelligence: capacity waiting, waiting days, schedule reliability. |
| D. Port operations and port-call optimisation | Port of Los Angeles Port Optimizer (Wabtec), Port of Long Beach, Marine Exchange of Southern California, PortXchange | Local operational truth (queue lists, berth plans) for port stakeholders. |
| E. Public, multilateral and academic | BTS and MARAD, US DOT FLOW, IMF PortWatch, UNCTAD, World Bank–S&P Global CPPI, ADB ARIC, Global Port Congestion (academic) | Official or open statistics. Mostly weekly to annual, and national or global rather than daily per port. |
| F. Free building blocks (inputs, not competitors) | NOAA MarineCadastre AIS, aisstream.io (closing), Open Waters, Global Fishing Watch, Datalastic, Open-Meteo | Raw AIS, port-visit events and weather. |

**What this means for a free monitor.** Users with no budget have four realistic substitutes:
- the BTS/MARAD weekly series: official, free, narrow;
- the free container trackers (Portcast, GoComet);
- IMF PortWatch: free, but port calls only;
- at LA-LB only, the Marine Exchange: authoritative, paid, and no republication allowed.

The commercial platforms are not substitutes at that price, but they set the feature bar that users will compare the project against.

### 1.2 What changed since 2023

| When | Change | What it means here | Evidence |
|---|---|---|---|
| Feb–Mar 2023 | Kpler acquired MarineTraffic and FleetMon: announced 15 Feb, closed 7 Mar and 13 Mar 2023, terms undisclosed. | MarineTraffic continues as a Kpler product. FleetMon is no longer a separate source. | [KPA1] (search ⚠) |
| Nov 2024 – Apr 2025 | Kpler acquired Spire Maritime: announced 13 Nov 2024, completed 25 Apr 2025, ≈USD 241m (USD 233.5m upfront plus USD 7.5m for services). | Spire's "top ports congestion" page now redirects to a Kpler product page. Spire Maritime is no longer listed separately. | [KPA2] (search), [SP1] (read) |
| Apr–Jul 2025 | The UK CMA issued an initial enforcement order (16 Apr 2025) and opened an inquiry (19 Jun 2025). On 25 Jul 2025 it found the turnover test was not met (neither party had UK turnover above £10m in FY2024) and revoked the order. | The deal stands. Three of the best-known AIS brands now sit in one company. | [CMA1] (search) |
| Dec 2024 – Mar 2025 | FTV Capital took Windward private: announced 30 Dec 2024, completed 18 Mar 2025, ≈£216m (≈USD 270m), delisted from London. | The product continues. Listed-company disclosure ends. | [WWA] (search) |
| Aug 2025 | Xeneta acquired eeSea (announced 18 Aug 2025, terms undisclosed). It is now "eeSea by Xeneta". | eeSea is profiled under Xeneta. Xeneta's product page says "our 2024 acquisition", which conflicts with the 2025 announcement. | [XEA1], [XEA2] (search), [XE2] (read) |
| 2021 (context) | Veson acquired Oceanbolt (announced 1 Sep 2021). project44 acquired Ocean Insights and launched a free Port Intel service (Mar 2021). | Oceanbolt is profiled under Veson. Port Intel is now demo-only inside project44, and its old address serves the homepage, so the free service appears to have ended (inference). | [OB3], [P44b] (search ⚠), [P44a], [P44c] (read) |
| undated, seen Dec 2026 | sinay.ai redirects (via seadex.ai) to Safecube's port congestion tool (© 2026 Sinay SAS). | Profiled as Safecube. | [SC1] (read) |
| undated, seen Dec 2026 | PortXchange's homepage now leads with "Digital Emissions Monitoring Platform". | Synchronizer (berth planning, just-in-time arrival) is still offered. | [PX2], [PX1] (read) |
| undated, seen Dec 2026 | Beacon's port congestion page is now a monthly freight briefing, not an index. | The 2025 annual review was still published (Jan 2026). | [BC2], [BC1] (read) |
| after 2022 | No Kiel Trade Indicator container-congestion releases found after 2022. | Treated as dormant. | [KIEL] (search ⚠) |
| 2023 | BTS's "Weekly Number of Container Ships Awaiting to Dock" ended Sep 2023. Its national container dwell series ends Jun 2023. | MARAD's weekly series is the only regular public US queue count left. | [BTS4], [BTS5] (API) |
| Apr 2025 | BTS ran one-off live monitoring of tanker calls (4 Apr 2025), described as "not ongoing". | No public tanker queue series exists. | [BTS6] (search) |
| undated, seen Dec 2026 | aisstream.io: "New account sign-ups and API key creation are currently disabled". | The project plan records a shutdown on 31 Dec 2026. I found no public announcement of that date. | [AIS1] (read), [PLAN] |

### 1.3 Status of every name in the brief

| Name in the brief | Status, Dec 2026 | Where covered |
|---|---|---|
| Kpler and MarineTraffic | Active; MarineTraffic is a Kpler product | §2.1 |
| Spire Maritime | Acquired by Kpler; its congestion page redirects to Kpler | Merged into the Kpler profile |
| Windward | Active; private since Mar 2025 | §2.1 |
| Portcast | Active | §2.2 |
| project44 | Active; the free Port Intel appears discontinued | §2.2 |
| Flexport | Active; Ocean Timeliness Indicator still published for media | §2.3 |
| Linerlytica | Active | §2.3 |
| Sea-Intelligence | Active | §2.3 |
| eeSea | Owned by Xeneta | Merged into the Xeneta profile |
| Beacon | Active; index replaced by a briefing | §2.3 |
| Vizion | Active | §2.2 |
| Clarksons Research | Active; supplies UNCTAD's port data | §2.1 |
| Drewry | Active | §2.3 |
| Signal Ocean | Active (congestion page dated 2023 ⚠) | §2.1 |
| Oceanbolt / Veson | Active | §2.1 |
| Lloyd's List Intelligence | Active (brochure dated 2023 ⚠) | §2.1 |
| S&P Global | Active | §2.1 |
| GoComet | Active | §2.2 |
| ShipsGo | Active (Jul 2026 blog); its ports page blocked automated access | §2.2, not verified |
| Xeneta | Active | §2.3 |
| Freightos | Active (Freightos Terminal) | §2.3 |
| PortXchange | Active; repositioned towards emissions | §2.4 |
| Port of Los Angeles Port Optimizer | Active (Wabtec) | §2.4 |
| IMF PortWatch | Active | §2.5 |
| UNCTAD | Active | §2.5 |
| BTS | Active; weekly queue series continues | §2.5 |
| Marine Exchange of Southern California | Active | §2.4 |
| US DOT FLOW | Active (FY2026 report) | §2.5 |
| World Bank CPPI | Active (CPPI 2025; method note Jun 2026) | §2.5 |
| MARAD | Active; produces the BTS queue counts | §2.5 |

### 1.4 Added, dropped and not profiled

- **Added**, because they publish congestion measures for the same audiences:
  - Vortexa
  - Shippeo
  - Safecube (formerly Sinay)
  - Kuehne+Nagel (Disruption Indicator)
  - Descartes (Global Shipping Report)
  - Port of Long Beach
  - ADB ARIC port traffic (Korea Maritime Institute method)
  - the academic Global Port Congestion project
- **Dropped as separate entries:**
  - Spire Maritime and FleetMon (now Kpler)
  - eeSea (now Xeneta)
  - Sinay (now Safecube)
  - Kiel Trade Indicator congestion releases (dormant)
  - project44's free Port Intel (discontinued as a free service; inference)
  - Beacon's congestion index (replaced by a briefing)
- **Not profiled** for lack of time; they exist and may matter: Searoutes, Awake.AI, Portchain, Navis, Tradlinx, FreightWaves SONAR, LSEG, Bloomberg, Everstream, FourKites, Terminal49 and carrier customer advisories.

---

## 2. Profiles (Q2)

Each profile covers, where the source publishes them:
- what is measured and how "congestion" is defined;
- data sources and method;
- coverage;
- cadence and latency;
- delivery;
- pricing;
- stated customers.

"Not public" means I looked and found nothing.

### 2.1 AIS and commodity-intelligence platforms

#### Kpler (with MarineTraffic, FleetMon and the former Spire Maritime)

- **Definition.** Source: help article "Congestion methodology", dated 30 Sep 2026 [KP1], *read*.
  - Waiting zones are mapped from "historical positions and behavior of the vessels".
  - Zones are bounded by a "Maximum vessel speed in the waiting area" and a "Maximum/minimum distance from the port". Berths are excluded.
  - Waiting time starts "when the vessel enters the waiting area and stops when it leaves it". Re-entry starts a new wait.
  - A vessel is tagged only "when information on the next port call is available".
  - Lay-ups are excluded unless the user ticks "Include all vessels in the waiting zone".
- **Metrics** [KP1]:
  - Count: distinct vessels per day, week or month.
  - Duration: an average; weekly and monthly views use each vessel's maximum.
  - Deadweight: sum of DWT waiting.
  - Freight Analytics adds a filter "between true congestion and vessels in the waiting zone for other purposes" [KP4].
- **Coverage and cadence:**
  - "any port in the world", "computed and refreshed every hour" [KP1];
  - 36k+ vessels, 1bn+ AIS positions and 5+ years of history for tankers, bulk and gas [KP4];
  - Port Call Trends also offers 5 years of history [KP5] (search).
- **Container Intelligence** [KP3], *read* (page truncated):
  - 8,700+ container vessels, 1,200+ terminals, 770+ ports;
  - waiting time, waiting rate and berth stay "computed from AIS and port geometries";
  - predicted arrivals and departures over a 6+ week window;
  - "refreshed continuously", plus an incidents layer every 3 hours.
  - Another Kpler page lists real-time terminal congestion alerts and terminal yard utilisation for 1,800+ ports and terminals [KP6] (search).
- **Data.** AIS. Since the 2025 deal, Kpler markets the former Spire's data as "the only satellite AIS data on the market" (vendor claim). This sits alongside MarineTraffic's web app, AIS APIs, LiveDB on Snowflake and NMEA streams [SP1]. The congestion article does not say which AIS source feeds which metric.
  - Spire's own former Port Congestion Index compared delays across anchorage, port and terminal areas, using satellite, terrestrial and "Dynamic" AIS, and was sold via API [SP2] (search, undated ⚠). No current Kpler page I found names it.
- **Delivery:** web terminal, Excel add-in, API and Python SDK, Snowflake, LiveDB [KP4].
- **Price:** not public (demo).
- **Customers (stated):**
  - physical and financial commodity markets, and shipping [KP4];
  - carrier and port procurement, terminal commercial and capex teams, and BCO procurement [KP3].
- **Benchmark claim** [KP2] (blog, 25 Nov 2025): berth waiting time "measures the time vessels spend at anchor before securing berth allocation"; "Major hub ports might average 6-12 hours during efficient periods".

#### MarineTraffic (Kpler)

- **API** [MT1], *read*:
  - The Port Congestion endpoint returns median days at anchorage (`time_anch`) and in port (`time_port`), vessel counts and call counts, with history for the "past 12 months".
  - Expected Arrivals lists ships due up to 40 days ahead.
  - Predictive Arrivals adds likely destinations with probability above 0.3.
  - Call allowances are set by contract, with a cap of 100 total requests per minute.
- **Price:**
  - API access is sold as credits through sales; not public [MT2] (search).
  - An aggregator lists web plans at £10 and £100 per user per month [MT3] (search, unverified).
- **Customers:** not stated in the API docs.

#### Windward

- **Measures** [WW1], *read*:
  - congestion levels for container ports and terminals, from geofences of ports, terminals and waiting areas;
  - predicted ETAs, re-checked every 10 minutes;
  - claims "Approximately 87%" of ETAs made 10 days ahead land within ±48 h (vendor claim).
- **Data:** AIS, carrier websites, weather and third-party data [WW1].
- **Delivery:** platform and API [WW2] (search).
- **Price:** not public.
- **Customers:** forwarders and shippers; testimonials include DSV [WW1].
- **Status:** private since Mar 2025 [WWA].

#### Lloyd's List Intelligence: Predictive Fleet Analytics – Port Congestion ⚠

- **Measures** [LLI1], *read* (brochure metadata 23 Aug 2023):
  - arrivals;
  - average and maximum waiting time at anchorage (hours);
  - arrivals at berth;
  - average and maximum time at berth;
  - a congestion level of NORMAL, LOW or HIGH.
- **Features** [LLI1]:
  - time views "Full History", "Last Year", "Last Month", "Forecast" and "Custom Range";
  - filters by vessel type and size;
  - comparison of up to 3 ports;
  - CSV export.
- **Data and method:** not detailed in the brochure.
- **Price:** not public.
- **Segments:** shipping, commodity (alerts) and insurance [LLI1]; a fleet-optimisation use case [LLI2] (search).

#### S&P Global Market Intelligence

- **Port Performance Program** [WB2], *read*:
  - Started in 2009.
  - 10 of the largest liner companies, "approximately 75–80 percent of the global container fleet capacity", send monthly time-stamped data for every port call.
  - S&P checks each call against AIS tracks using geofences and keeps only matched records, with "a reported 95 percent match rate".
  - This is the data behind the CPPI (§2.5).
- **Outputs:**
  - the CPPI with the World Bank; the 2025 edition covers 180,000 calls at 400+ ports [SPG1] (search);
  - quarterly congestion research, e.g., "Q4 2025 port congestion analysis" [SPG2] (search, title only).
- **Price and customers:** not public.

#### Clarksons Research

- **Port Congestion Index** [CL1] (*read*; *secondary* ⚠ 2021):
  - share of fleet capacity "in port or an associated anchorage each day", so ships working at berth are included;
  - reported as a 7-day moving average;
  - it reached 37.3% on 21 Oct 2021, against a 2016–19 average of 31.4%.
  - A Jan 2026 trade-press piece reports congestion tying up at least 30% of fleet capacity at the start of 2025 [CL3] (search).
- **Method**, as documented by UNCTAD, which uses Clarksons data [UN1]:
  - ships of 1,000 GT and above with an IMO number;
  - a call requires the ship to be recorded below 1 knot, and consecutive instances are merged;
  - waiting time runs from first entry into an anchorage associated with a port group to first entry into a berth.
- **Delivery and price:**
  - Shipping Intelligence Network;
  - Shipping Intelligence Weekly cost £1,295/£1,360 a year in 2021 [CL2] (search ⚠);
  - current prices not public.

#### Signal Ocean (The Signal Group) ⚠

- **Measures** [SO1], *read* (22 May 2023): vessel counts, arrivals, departures and "estimated wait times (port days)" for dry bulk and tankers, with 10 years of history.
- **Data:** the platform (since 2018) combines AIS with tonnage and cargo lists, port line-ups and freight rates [SO3] (search).
- **Delivery:** web, REST API, Python SDK; "Get started for free" [SO1].
- **Price:** paid tiers not public.
- **Customers:** dry bulk and tanker operators [SO1].
- **Recent output:** an Oct 2026 note on Gulf congestion, up 75% year on year, with Fujairah holding 28% of waiting bulkers [SO2] (search).

#### Oceanbolt (Veson)

- **Definition** [OB1], *read*:
  - "To be counted as congested, a vessel needs to be in an anchorage polygon".
  - "There is no minimum requirement for how long a vessel has to be inside".
  - Published as a live count and as a daily count at 00:00 UTC.
  - Waiting time is measured from arrival at port.
- **Coverage** [OB2], *read*: global; dry bulk 17,118, tanker 15,006, LNG 1,365 and LPG 1,846 vessels (≈35,300 in total).
- **Delivery:** platform, APIs and Veson IMOS integration [OB4].
- **Customers:** logos include Cargill, Western Bulk and Engie [OB4].
- **Price:** not public.

#### Vortexa (added)

- **Measures** [VX1], *read*: vessel counts, average waiting times, tonnage and history, filtered by location, vessel type and product.
- **Delivery:** web, Enterprise API, Excel add-in.
- **Data, price and customers:** not stated on the page.

### 2.2 Container visibility and supply-chain platforms

#### project44: Port Intel

- **Measures** [P44a], *read*: container import and export dwell, vessel anchor and berthing durations, vessel counts and congestion, with "20-meter precision to 11,800 berths".
- **Delivery and price:**
  - inside the project44 platform, by demo [P44a];
  - launched free in Mar 2021 [P44b] (search ⚠);
  - the old /port-intel address now serves the homepage, which leads with "Meet Mo, the AI harness" [P44c]. The free service appears to have ended (inference).
- **Customers:** shippers and logistics service providers [P44a].

#### Portcast

- **Definitions** [PC1], *read* (5 Feb 2026):
  - waiting means "vessels currently waiting at anchorage or in pre-berth areas";
  - P50 is "the midpoint of all vessel wait times", and P90 captures the long tail.
- **Levels** [PC2], *read* (3 Jul 2025):
  - LOW: median under 1 day;
  - MEDIUM: 1–3 days;
  - HIGH: median above 3 days;
  - LONG-TAIL: median under 3 days, but the slowest 10% wait at least 3× longer.
- **API** [PC2]:
  - JSON keyed on UN/LOCODE;
  - daily vessels berthed, vessels waiting, total waiting time and a 365-day rolling average;
  - up to 2 years of history, "over 1,000 ports".
- **Free tracker** [PC3], *read*:
  - "600+ Ports", "updated weekly";
  - built from "real-time vessel positions, weather signals, and historical port patterns";
  - it showed Los Angeles as "medium", with a median wait of 1.71 days (no date on the page).
- **Price:** tracker free; API not public.
- **Customers:** forwarders, shippers and logistics teams [PC3].

#### Shippeo (added)

- **Data and coverage** [SH1]: 3,000+ geofenced ports, built from "historical, live AIS, terrestrial, and schedule data".
- **Measures:** "dwell time and vessel counts" [SH1]; "early warnings when disruptions arise" [SH2].
- **Delivery:** dashboards and a developer portal [SH1].
- **Price and customers:** price not public; customers not stated on these pages.

#### GoComet

- **Measures** [GC1], *read* (partly summarised):
  - "median delays" that combine the vessel's time near the port with container gate-out time. This is a cargo-delay measure, not a pure ship queue.
  - Colour bands: red above 5 days, orange 3–5, yellow below 3 (search summary).
- **Data and coverage:**
  - about 45k shipments a month;
  - the page states both 400+ and 700+ ports;
  - the US page lists Houston, Charleston, Newark, New York, New Orleans, Long Beach, Los Angeles, Norfolk, Baltimore, Savannah, Memphis, Oakland, Mobile, Chicago and Detroit. Inland hubs such as Memphis and Chicago fit a cargo-delay measure (inference).
- **Delivery and price:** a free tier of "3/3" searches a week, Excel download, weekly email, API on request; paid tiers not public.
- **Industries:** pharma, automotive, chemicals, FMCG.

#### ShipsGo

- A July 2026 blog post points to a public ports page [SG1] (search), but that page returned 403 to automated access [SG2].
- Method, coverage and price: not verified.

#### Vizion: TradeView

- **Measures** [VZ1], *read*:
  - "updated daily";
  - trade signals with a "4–8 week published lead time";
  - claims visibility of "over 50% of all global containers" (vendor claim).
- **Example:** a Sep 2025 analysis put Shanghai at 10.1 days from vessel arrival to container gate-out, of which 2.4 days were waiting to berth [VZ2] (search).
- **Segments:** procurement, finance, insurance, public sector [VZ1].
- **Price:** not public.

#### Safecube (formerly Sinay) (added)

- **Port Congestion Tool** [SC1], *read*:
  - covers "more than 1000 ports";
  - shows a predicted congestion level, averages, berth occupancy and the live vessel queue;
  - inputs are AIS, traffic bulletins, weather and terminal status;
  - updated every 10–15 minutes.
- **Price:** free sign-up with a 14-day trial; price not stated.

Windward and Kpler Container Intelligence, profiled in §2.1, also compete in this group.

### 2.3 Container market research and indicators

#### Xeneta (with eeSea)

- **Port Congestion Map** [XE1], *read* (updated 26 May 2026):
  - "Congestion ratio = vessels waiting ÷ (vessels waiting + vessels in port)".
  - A ship counts as waiting when its declared next port matches, its speed is below 2 knots and it is within 400 nm.
  - Bands: red ≥ 60%, yellow 30–59%, green < 30%.
  - AIS from satellite and terrestrial receivers every 3 hours; the map is refreshed once per weekday.
  - Container terminals only; 30 days of history.
- **eeSea by Xeneta** [XE2], *read*:
  - announced vs actual transit times, reliability by service, port-call performance and delays;
  - 654 ports and 50k+ arrivals a month;
  - sold in the Explore and Achieve bundles, for BCOs, forwarders and carriers.
- **Price:** not public.

#### Linerlytica

- **Company and data** [LL2], *read*: founded 2020; collects "Over 400,000 records" daily; AIS is not named as a source.
- **Price** [LL1], *read*: Weekly Market Pulse USD 1,500 per user per year; other tiers not stated.
- **Headline metric:** container capacity waiting at ports, in TEU and as a share of the fleet.
  - A record 4.31m TEU in late Aug 2026, above the ≈4m TEU peak of 2022 [LL3] (secondary).
  - About 12% of global capacity on 2 Oct 2026, up from about 11% in week 26 [LL4] (secondary).

#### Sea-Intelligence

- **Products** [SI1], *read*:
  - Global Liner Performance: 12,000+ arrivals, 60+ carriers, 34 trades and 300+ services, in a 116-page monthly PDF, from EUR 2,400 a year;
  - Sunday Spotlight: EUR 2,200 a year;
  - Trade Capacity Outlook: EUR 2,600 a year;
  - custom data back to Jan 2012.
- **Definitions:**
  - Schedule reliability is the share of arrivals on time: 50.6% in Sep 2026, with late arrivals averaging 6.65 days late [SI3] (secondary).
  - A Schedule Padding Index; early arrivals enter average delay as "negative delay" [SI2], *read* (24 Jun 2026).
- **Capacity measure:** port delays absorb about 5% of fleet capacity (≈1.7m TEU), against 2.2% in 2011–19. Kuehne+Nagel reports this citing Sea-Intelligence (undated) [SI4], *read*.

#### Drewry

- **Ports and Terminals Insight** [DR1], *read* (Nov 2026):
  - USD 2,170 a year;
  - a quarterly report plus a monthly supplement;
  - covers "Pre-berth waiting time", "Terminal time", "Other time" and congestion heatmaps;
  - "Powered by Drewry AIS analytics".
- **Container Capacity Insight** [DR2], *read* (brochure, Apr 2026):
  - USD 2,340 a year, weekly;
  - port congestion for 7 regions and about 200 ports;
  - average waiting time by port and region, and comparison between neighbouring ports;
  - transit times and schedule reliability;
  - PDF, Excel and an online portal.
- **Recent analysis** [DR3], *read* (27 Aug 2026):
  - waiting time in Jan–Jul 2026 nearly double 2019, and port time up 31%;
  - week 32 averaged 3.6 days of waiting, while typhoons disrupted China.

#### Beacon

- **2025 review** [BC1], *read* (15 Jan 2026):
  - 96 ports; anchor time is "how long vessels wait at anchorage before securing a berth";
  - 2025 average 0.33 days, median 0.11 days;
  - Savannah 1.13 days, with a Feb 2025 peak of 3.80 days; the only North American port in the top 10;
  - North America (15 ports) averaged 0.44 days.
- **Index:**
  - in 2024, Beacon's congestion index was the sum of average anchor and berth times [BC3] (search ⚠);
  - the congestion page is now a monthly freight briefing [BC2].
- **Price and data:** free; data source not stated.

#### Freightos Terminal

- **Metrics** [FR1], *read*: the pricing page lists "Port Congestion", "Anchor Time", "Berthing Time" and announced vs actual transit time under "OPERATIONAL EFFICIENCY".
- **Price:** Individual Starter Ocean USD 119 per month billed annually, Starter Air USD 239, Enterprise on quote. I could not read which tier includes the congestion metrics [FR1].

#### Kuehne+Nagel: Disruption Indicator and port updates (added)

- **Disruption Indicator** [KN1], *read*: "focuses on container vessels waiting at anchorage areas at the world's top 45 ports". An undated note counted about 130 container vessels locked in the Persian Gulf.
- **Port updates** [KN2] (partly summarised):
  - use a 7-day average waiting time;
  - "slightly disrupted" above 2 days and "heavily disrupted" above 4 days;
  - Savannah was ≈2.58 days on 13 Mar 2026.
- **At launch** [KN3] (search ⚠): the indicator summed TEU-days waiting (11.6m against under 1m in normal times) and was for registered users.
- **Price:** not stated.

#### Flexport: Ocean Timeliness Indicator ⚠

- **Measures** [FX1], *read* (2022 page ⚠): days from Cargo Ready Date to Destination Port Departure, so it includes origin and destination port dwell. Weekly; built from Flexport platform data.
- **Access:** Flexport "does not post the data", which is offered to media [FX1].
- **Latest edition found:** week ending 10 Aug 2026 [FX2] (search).

#### Descartes: Global Shipping Report (added)

- **Measures** [DS1], *read* (partly summarised): a monthly report on US container imports. "Port transit delay" is the number of days between the Estimated Arrival Date on the bill of lading and the date Descartes receives CBP-processed bill-of-lading data, for the top 10 US ports.
- **Latest:** the November 2026 edition reported October delays up modestly for a third month, with no broad congestion [DS2] (search).
- **Access:** published openly on Descartes' site.

### 2.4 Ports, port-call optimisation and the Marine Exchange

#### Port of Los Angeles: Port Optimizer (Wabtec)

- **Modules** [POLA1], *read*:
  - Track and Trace;
  - Control Tower, with "historical and future forecasted container volumes";
  - Return Signal.
- **Data** [POLA1]: from "9 of the top 10 global shipping lines and all marine terminals", plus CBP, the Marine Exchange and GeoStamp.
- **Access** [POLA1]: access-controlled; available at Port of LA only.
- **The Signal:** a 3-week cargo outlook, updated daily [POLA2] (search ⚠ 2020). Control Tower launched in 2021 [POLA3] (search ⚠).
- **Vessel activity:** the port's vessel-activity page returned 403 [POLA4]. Search summaries say it posts daily vessel activity on weekdays.
- **Price:** not public.

#### Port of Long Beach (added)

- An operations dashboard and CargoNav on the homepage, rendered by JavaScript and not readable by script [POLB1].
- A daily "Vessels at a Glance" report [POLB2] (search ⚠).

#### Marine Exchange of Southern California

- **Reports** [MX1], *read*:

  | Report | Content | Price |
  |---|---|---|
  | R08.1 Master Queuing List | "vessels that are awaiting berth in order from oldest arrival"; issued about 07:00 and 12:00 | USD 65 a month for subscribers, or USD 95 online |
  | R06.1 Harbor Vessel Traffic Update | Vessels in port, at anchor and at berth | USD 65 a month; online USD 20 a week or USD 10 a day |
  | R02 Active Vessels in Port | Active vessels in port | USD 55 a month |
  | R01.1 Vessel Advance Arrival | Advance arrivals | USD 65 a month |

  Also offered: Target Mapping (a VTS display) and the LA/LB/Oakland Container Vessel Queuing Process document.
- **Sample R06.1** for 2 Mar 2026 [MX2], *read*:
  - 46 vessels in port: 13 at anchor, 33 at berth;
  - container ships: 22 in port, 2 at anchor, 20 at berth.
  - The report states "REPRODUCTION OR PUBLICATION OF THIS REPORT WITHOUT EXPRESSED WRITTEN PERMISSION OF THE MARINE EXCHANGE IS PROHIBITED".
- **Role:** its queue is the LA-LB source for the BTS "Awaiting Berths" series [BTS1].

#### PortXchange

- **Synchronizer** [PX1], *read*:
  - "real-time berth planning updates";
  - computes the optimal speed to the pilot boarding place from the berth ETA (just-in-time arrival);
  - API; Hapag-Lloyd logo.
- **Homepage** [PX2], *read*: now headed "Digital Emissions Monitoring Platform"; port logos include Rotterdam and Houston; an MSC testimonial.
- **Standards:** built on IMO standards [PX3] (search).
- **Price:** not public.

### 2.5 Public, multilateral and academic sources

#### BTS and MARAD: Supply Chain and Freight Indicators (the official US benchmark)

- **Dataset:** "Supply Chain and Freight Indicators" (y5ut-ibwt) [BTS1], *API*. Licence "Public Domain U.S. Government"; rows updated 11 Dec 2026.
- **"Number of Containerships Awaiting Berths at all U.S. Ports"** [BTS1]:
  - groups: LA-LB, Savannah, All Other Ports, All U.S. Container Ports;
  - 309 dates, from 27 Jul 2021 to 8 Dec 2026;
  - note: "LA-LB totals include containerships in drift/holding areas. Data reported at more frequent intervals starting October 18, 2021";
  - source: "MARAD Office of Policy and Plans/Marine Exchange of SoCal".
- **"Number of Containerships Anchored off U.S. Ports"** [BTS1]:
  - groups: East, Gulf, West;
  - 266 dates over the same span;
  - note: "This metric shows the number of container ships within US port boundaries, that are inbound (not outbound), that have AIS status "anchored" and are not moored/birthed. This metric is a snapshot; the vessels are counted using AIS live by MARAD on Tuesday afternoons";
  - source: "MARAD Office of Policy and Plans analysis of IHS AIS live data".
- **Recent values** [BTS2], *API*:

  | Date | Awaiting: all US | LA-LB | Savannah | Other ports | Anchored: West / East / Gulf |
  |---|---|---|---|---|---|
  | 8 Dec 2026 (posted 11 Dec) | 12 | 1 | 6 | 5 | 1 / 10 / 1 |
  | 1 Dec 2026 | 6 | 0 | 1 | 5 | 0 / 5 / 1 |
  | 24 Nov 2026 | 7 | 0 | 3 | 4 | 3 / 4 / 0 |

- **Peaks** [BTS2]:
  - all US: 155 (1 Feb 2022);
  - LA-LB: 106 (14 Jan 2022);
  - Savannah: 43 (6 Sep 2022);
  - other ports: 71 (22 Feb 2022).

**Yearly mean / maximum.** My calculation from the API [BTS2]; 2026 covers 43 dates up to 8 Dec.

| Series | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|---|
| Awaiting, all US | 105.9 / 135 | 102.1 / 155 | 18.2 / 43 | 17.3 / 38 | 15.1 / 42 | 8.4 / 19 |
| Awaiting, LA-LB | 68.7 / 102 | 42.5 / 106 | 1.0 / 5 | 0.9 / 3 | 0.8 / 4 | 0.9 / 4 |
| Awaiting, Savannah | 17.4 / 29 | 16.6 / 43 | 5.3 / 16 | 4.4 / 13 | 5.1 / 20 | 2.6 / 9 |
| Awaiting, other ports | 19.8 / 33 | 42.7 / 71 | 11.9 / 32 | 12.0 / 28 | 9.2 / 25 | 4.8 / 15 |
| Anchored, West | 37.7 / 51 | 6.1 / 19 | 2.7 / 9 | 2.2 / 6 | 1.9 / 7 | 1.2 / 5 |
| Anchored, East | 26.0 / 41 | 45.0 / 71 | 11.7 / 27 | 12.6 / 24 | 10.8 / 30 | 6.0 / 16 |
| Anchored, Gulf | 4.7 / 10 | 14.5 / 30 | 3.8 / 14 | 2.5 / 10 | 2.4 / 9 | 1.2 / 7 |

- **The two MARAD series measure different things.** In 2022 the whole West Coast averaged 6.1 container ships "anchored", against 42.5 "awaiting" at LA-LB alone. This is consistent with the notes: the LA-LB queue list counts ships in drift/holding areas, while the AIS snapshot counts only ships anchored inside port boundaries (my calculation and reading of the notes).
- **Cadence** (the gap's cause is inference):
  - mostly weekly (224 seven-day intervals);
  - 14–21-day gaps in 2024–26;
  - one 49-day gap (30 Sep → 18 Nov 2025), which coincides with the autumn-2025 federal shutdown (inference);
  - posting lag of about 3 days (the 8 Dec value was posted on 11 Dec).
- **API.** This query, tested on 14 Dec 2026, returns 2,034 rows covering both series and all seven groups [BTS2]:

```bash
curl -sG 'https://data.bts.gov/resource/y5ut-ibwt.json' \
  --data-urlencode '$select=date,indicator,measure1,value1,last_updt' \
  --data-urlencode "\$where=indicator like 'Number of Containerships%'" \
  --data-urlencode '$order=date' \
  --data-urlencode '$limit=5000'
```

- **Other BTS port series:**
  - "Weekly Number of Container Ships Awaiting to Dock" ended in Sep 2023 [BTS4].
  - Monthly container vessel dwell time [BTS5] ⚠:
    - one national series for the top-25 ports, Jan 2019 – Jun 2023;
    - computed from USCG AIS as time stationary at berth (e.g., 29 h in Jan 2019);
    - last updated Jan 2024.
  - Tanker dwell series, 2019–2023 [BTS10], [BTS11].
  - "Vessel Berthing Times", with rows from 2021 [BTS12].
  - "Calls by Vessel Type", to Mar 2026 [BTS13].
  - The 2026 Port Performance Freight Statistics report has port profiles with calls and dwell times [BTS7] (search).
- **Tanker spotlight** [BTS6] (search):
  - published 14 Apr 2025; a one-off snapshot for 4 Apr 2025 from BTS's Waterways Intelligence and Monitoring System (WIMS);
  - anchored tankers: Houston 38, LA/LB 15 (plus 5 at berth), Port Arthur 8, NY/NJ 8;
  - explicitly "not ongoing".
- **Access:** www.bts.gov returned 403 to scripted requests [BTS3]; data.bts.gov is open.

#### MARAD

- Produces the weekly counts above [BTS1].
- Its own vessel-call statistics end in 2015 [MARAD1] (search ⚠).

#### US DOT FLOW (Freight Logistics Optimization Works)

- **Programme** [BTS9] (search):
  - launched Mar 2022; BTS is the data steward;
  - participants share data daily or weekly;
  - data are protected under CIPSEA, and outputs are aggregated.
- **Coverage:** the FY2026 report says coverage expanded to East Coast container gateways [BTS8] (search).
- **Participants:** the renewal of its information collection (OMB 2138-0049) estimates about 140 respondents [DOT1] (search).
- **Public outputs:** I could not confirm any, so treat FLOW as member-only.

#### IMF PortWatch

- **Coverage and features** [IMF1], *read* (1 Apr 2026):
  - daily port calls and trade-volume estimates by vessel type, for 1,648 ports and 24 chokepoints;
  - data "sourced from the UNGP" (the UN Global Platform's AIS);
  - disruption data from GDACS and a spillover simulator;
  - access through an ArcGIS REST API.
- **History** [IMF2], *read*: beta since Nov 2023; port coverage grew from 1,378 to 1,666; limitations are documented.
- **Trade nowcast** [IMF3], *read*: monthly, with a 7-working-day lag; "not an official estimate".
- **Latency:** weekly updates, about 6 days behind on 10 Dec 2026 [PLAN].
- **Gaps:** I found no waiting-time or queue metric. The FAQ page could not be read (JavaScript) [IMF4], and the licence is not confirmed.

#### UNCTAD

- **Review of Maritime Transport 2025, chapter IV** [UN1], *read*:
  - Data "provided by Clarksons Research".
  - Port calls cover ships of 1,000 GT and above with an IMO number, recorded below 1 knot, with consecutive instances merged.
  - 2024 median time in port: dry bulk 2.7 days, tankers 1.5, dry breakbulk 0.9, container ships 0.8.
  - Container waiting time is defined as the time "between the vessel first entering an anchorage associated with a port group ... and it first entering a berth". It averaged 6.4 h in developed and 10.9 h in developing countries in Dec 2024, up from 5.2 h and 10.2 h a year earlier.
  - The Port Performance Scorecard, which is port-reported, shows a median "Average waiting time" of 13.4 h for 2024.
- **Earlier editions** [UN2] ⚠: used MarineTraffic data, updated twice a year; the 2018 median container time in port was 23.5 h.
- **Access:** the UNCTADstat port-call viewer could not be read by script [UN3].

#### World Bank and S&P Global: Container Port Performance Index (CPPI)

- **Edition** [WB1], *read*: CPPI 2025 is the sixth edition; published annually.
- **Method note** (10 Jun 2026) [WB2], *read*:
  - Six timestamps per call:
    1. arrival at anchorage or pilot station;
    2. movement to berth;
    3. start of cargo operations;
    4. end of cargo operations;
    5. departure from berth;
    6. exit from port limits.
  - Arrival hours run from event 1 to event 3 ("waiting time (if applicable), and steam-in time"). Berth hours run from event 3 to event 5. Time from event 5 to event 6 is excluded.
  - Five ship-size groups by TEU and ten call-size bands; ports with fewer than 24 container calls a year are excluded.
  - Administrative and statistical (NMF) indices are combined, standardised to reference year 2024.
  - Port-level, not terminal-level.
- **Coverage:** 400+ ports and 180,000 calls [SPG1] (search).

#### Asian Development Bank: ARIC port traffic (added)

- **Korea Maritime Institute method** [ADB1], *read*:
  - container ships within port limits, below 5 knots;
  - a gap of more than 24 h starts a new call; transits are excluded;
  - waiting time is the span from the first to the last AIS record inside the anchorage area;
  - service time is the same span inside the berth area.

#### Global Port Congestion project (academic, added)

- **Measures** [GPC1], *read*: congestion rate = delayed visits ÷ all visits, plus average hours waiting at anchorage.
- **Coverage and cadence:** top 50 container ports; monthly.
- **Method:** AIS with IMA-DBSCAN clustering; cites IEEE (2023) and NBER (2024) papers.
- **Access:** .xlsx downloads on GitHub. US port coverage is not stated.

#### Kiel Trade Indicator (dropped)

- Published container-ship congestion estimates (e.g., North Sea) in 2022; no later releases found [KIEL] (search ⚠).

### 2.6 Free building blocks (inputs, not competitors)

- **NOAA MarineCadastre AIS:** US terrestrial AIS, 2015 to Sep 2026, released quarterly 3–5 months behind; public domain; Alaska excluded [PLAN].
- **aisstream.io:**
  - "New account sign-ups and API key creation are currently disabled";
  - "Up to three open connections per originating IP and three subscribed connections per account" [AIS1], *read*.
  - The project plan gives a shutdown date of 31 Dec 2026 [PLAN]; I found no public notice.
- **Open Waters** (planned replacement): 2 streams of 400 square degrees each, 50 messages a second [PLAN].
- **Global Fishing Watch:** anchorage and port-visit events for all vessel types [GFW1] (search); APIs for non-commercial use [GFW2] (search), with a 72-hour delay [PLAN].
- **Datalastic:** credit plans (Starter 20k, Growth 80k, Developer Pro unlimited); port calls with ETA/ATD; prices not captured [DL1], *read*.
- **Open-Meteo:** weather API for non-commercial use, 10k calls a day [PLAN].

---

## 3. Comparison table

Sources for each row are in the Product column. "n/s" = not stated; "n/p" = not public.

| # | Product | Metrics | Data source | Coverage | Latency / cadence | Delivery | Pricing signal | Customers (stated) |
|---|---|---|---|---|---|---|---|---|
| 1 | Kpler congestion (Freight Analytics) [KP1], [KP4] | Distinct ships waiting; wait duration; DWT waiting; "true congestion" filter | AIS; behaviour-derived waiting zones; needs a known next call | Any port; tankers, bulk, gas; 5+ yrs | Computed hourly | Terminal, Excel add-in, API/SDK, Snowflake | n/p (demo) | Commodity and financial markets, shipping |
| 2 | Kpler Container Intelligence [KP3], [KP6] | Waiting time, waiting rate, berth stay; predicted arrivals 6+ weeks; terminal alerts; yard utilisation | AIS + port geometries | 8,700+ ships; 770+ ports; 1,200+ terminals | "Continuous"; incidents every 3 h | Platform | n/p (demo) | Carriers, ports, terminals, BCO procurement |
| 3 | MarineTraffic API (Kpler) [MT1], [MT2], [MT3] | Median days at anchorage and in port; counts; expected (≤40 days) and predictive arrivals | AIS | Global; 12-month history | On request; 100 requests/min cap | REST API, web app | API credits via sales; web £10–100/user/month (aggregator) | n/s |
| 4 | Windward [WW1], [WW2] | Port/terminal congestion levels; ETAs (≈87% within ±48 h at 10 days, vendor claim) | AIS, carrier sites, weather, third parties | Container ports and terminals | ETAs re-checked every 10 min | Platform, API | n/p | Forwarders, shippers |
| 5 | Lloyd's List Intelligence ⚠ [LLI1] | Arrivals; average/max wait at anchorage and time at berth; NORMAL/LOW/HIGH; forecast view | n/s | Global; by type and size | n/s | Platform, CSV | n/p | Shipping, commodities, insurance |
| 6 | S&P Global Port Performance Program [WB2], [SPG2] | Per-call timestamps, arrival to departure; quarterly congestion notes | 10 liners' call data checked against AIS geofences | ≈75–80% of container capacity; 400+ ports | Monthly data; quarterly notes | Data, research | n/p | n/s |
| 7 | Clarksons Port Congestion Index [CL1], [CL2], [UN1] | % of fleet capacity in port or at anchorage (includes at berth), 7-day average | AIS port calls (≥1,000 GT, <1 kn) | Global, by segment | Daily index | Shipping Intelligence Network; weekly | Shipping Intelligence Weekly £1,295–1,360/yr (2021 ⚠) | Shipping industry; UNCTAD |
| 8 | Signal Ocean ⚠ [SO1], [SO3] | Counts, arrivals, departures, estimated wait (port days) | AIS + tonnage and cargo lists, line-ups | Global bulk and tankers; 10 yrs | n/s | Web, REST API, Python SDK | Free start (2023); paid n/p | Bulk and tanker operators |
| 9 | Oceanbolt (Veson) [OB1], [OB2], [OB4] | Ships in anchorage polygons; waiting time from arrival | AIS + anchorage polygons | Global; ≈35,300 bulk, tanker and gas ships | Live + 00:00 UTC daily | Platform, API, IMOS | n/p | Cargill, Western Bulk, Engie (logos) |
| 10 | Vortexa [VX1] | Counts, average waiting time, tonnage, history by product | n/s | Global; by product | n/s | Web, Enterprise API, Excel add-in | n/p | n/s |
| 11 | project44 Port Intel [P44a], [P44b] | Anchor and berthing durations; counts; import/export box dwell | Vessel positions matched to 11,800 berths (20 m) | Global | n/s | Platform (demo) | n/p (free in 2021 ⚠) | Shippers, LSPs |
| 12 | Portcast [PC1], [PC2], [PC3] | Waiting and berthed counts; total wait; P50/P90; LOW–HIGH/LONG-TAIL bands | AIS, weather, historical patterns | Tracker 600+ ports; API 1,000+; 2 yrs | Tracker weekly; API daily | Web tracker; JSON API (UN/LOCODE) | Tracker free; API n/p | Forwarders, shippers, logistics teams |
| 13 | Shippeo [SH1], [SH2] | Dwell time, vessel counts, early warnings | Historical and live AIS, terrestrial, schedules | 3,000+ ports | Live | Dashboards, developer portal | n/p | n/s |
| 14 | GoComet [GC1] | Median delay (ship near port + box gate-out); colour bands | ≈45k shipments/month + vessel data | 400+ or 700+ ports; 15 US | Weekly email | Web, Excel, API on request | Free 3 searches/week; paid n/p | Pharma, automotive, chemicals, FMCG |
| 15 | ShipsGo [SG1], [SG2] | Not verified | Not verified | Not verified | Not verified | Web | Not verified | Not verified |
| 16 | Vizion TradeView [VZ1], [VZ2] | Box dwell (arrival → gate-out); wait to berth; trade signals | Container tracking events | Global (">50% of containers", vendor claim) | Daily; 4–8-week lead | Platform | n/p | Procurement, finance, insurance, public sector |
| 17 | Safecube (formerly Sinay) [SC1] | Predicted level, averages, berth occupancy, live queue | AIS, traffic bulletins, weather, terminal status | 1,000+ ports | 10–15 min | Web | 14-day free trial; price n/s | n/s |
| 18 | Xeneta Port Congestion Map [XE1] | Waiting ÷ (waiting + in port); 30/60% bands | Satellite + terrestrial AIS (3-hourly); declared destination, <2 kn, ≤400 nm | Container terminals; 30-day history | Refreshed each weekday | Web map | n/p | Xeneta users |
| 19 | eeSea by Xeneta [XE2] | Announced vs actual transit; service reliability; port-call delays | Schedules + arrivals | 654 ports; 50k+ arrivals/month | n/s | Explore and Achieve bundles | n/p | BCOs, forwarders, carriers |
| 20 | Linerlytica [LL1], [LL2], [LL3], [LL4] | TEU waiting and % of fleet; market pulse | 400,000+ records a day; AIS not named | Global container | Weekly | Reports, platform | Market Pulse USD 1,500/user/yr | n/s |
| 21 | Sea-Intelligence [SI1], [SI2], [SI3], [SI4] | Schedule reliability, delay days, capacity absorbed by delays, padding index | Schedules + 12,000+ arrivals/month | 60+ carriers; 34 trades | Monthly; weekly | PDF; custom data from 2012 | EUR 2,200–2,600 per product/yr | n/s |
| 22 | Drewry PTI and CCI [DR1], [DR2] | Pre-berth wait, terminal time, heatmaps; average wait by port and region; reliability | Drewry AIS analytics | ≈200 ports; 7 regions | PTI quarterly + monthly; CCI weekly | PDF, Excel, portal | USD 2,170 and USD 2,340/yr | n/s |
| 23 | Beacon [BC1], [BC2], [BC3] | Anchor time; berth time (2024 index = their sum) | n/s | 96 ports (15 North American) | Annual review; monthly briefing | Web articles | Free | n/s |
| 24 | Freightos Terminal [FR1] | Port congestion, anchor and berthing time, transit times | n/s | n/s | n/s | Web | From USD 119/month (annual); tier unclear | n/s |
| 25 | Kuehne+Nagel [KN1], [KN2], [KN3] | Ships waiting at top 45 ports; 7-day average wait; 2/4-day bands; TEU-days (at launch) | n/s | Top 45 ports | Periodic updates | myKN web (registered users) | n/s | K+N users |
| 26 | Flexport OTI ⚠ [FX1], [FX2] | Days from cargo ready to departure from destination port | Flexport shipments | Flexport's shipments | Weekly | Blog and media; data not posted | n/a | Media |
| 27 | Descartes Global Shipping Report [DS1], [DS2] | US import volume; port transit delay (bill-of-lading ETA → CBP data) | CBP bill-of-lading data | Top 10 US ports | Monthly | Report | Free to read | n/s |
| 28 | PortXchange Synchronizer [PX1], [PX2], [PX3] | Berth-plan updates; just-in-time arrival speed | Port, terminal and agent data (IMO standards) | Subscribing ports (Rotterdam, Houston logos) | Real time | Platform, API | n/p | Carriers, ports |
| 29 | Port of LA Port Optimizer (Wabtec) [POLA1], [POLA2], [POLA3] | Container volumes (history and forecast); 3-week outlook; track and trace | 9 of top 10 lines, all terminals, CBP, Marine Exchange, GeoStamp | Port of LA | Daily | Portal (access-controlled) | n/p | Port stakeholders |
| 30 | Port of Long Beach [POLB1], [POLB2] | Operations dashboard; daily vessel report ⚠ | Port data | Port of Long Beach | Daily ⚠ | Web | Free | Public |
| 31 | Marine Exchange of SoCal [MX1], [MX2] | Master queue (awaiting berth); in port, at anchor, at berth; arrivals | Marine Exchange vessel-traffic records (VTS display) | LA-LB | ≈07:00 and 12:00 daily | Subscription PDF/online | USD 55–95/month per report; no republication | Subscribers |
| 32 | BTS/MARAD queue series [BTS1], [BTS2] | Container ships awaiting berth (4 groups); anchored (3 coasts) | Marine Exchange queue (LA-LB) + MARAD analysis of IHS AIS | US container ports | Weekly Tuesday snapshot; ≈3-day posting; gaps up to 49 days | Socrata dataset and API | Free; public domain | Public |
| 33 | BTS other port series [BTS4], [BTS5], [BTS6], [BTS7] | National dwell (2019–23); berthing times; calls by type; tanker snapshot; annual port profiles | USCG AIS; WIMS | National or top-25 ports | Ended 2023, one-off or annual | Socrata, reports | Free | Public |
| 34 | US DOT FLOW [BTS8], [BTS9], [DOT1] | Supply-chain flow indicators from member data | ≈140 respondents' data; CIPSEA | Expanding to East Coast gateways | Daily/weekly to members | Members only; public outputs unconfirmed | Free to participants | Participating firms |
| 35 | IMF PortWatch [IMF1], [IMF2], [IMF3] | Daily port calls and trade volume by vessel type; disruptions; trade nowcast | AIS via UN Global Platform | 1,666 ports; 24 chokepoints | Weekly, ≈6 days behind | Web, ArcGIS REST API | Free | n/s |
| 36 | UNCTAD [UN1], [UN2], [UN3] | Median time in port; container waiting time; port scorecard | Clarksons AIS; port self-reports | Global, by economy group | Annual | PDF, UNCTADstat | Free | n/s |
| 37 | World Bank–S&P CPPI [WB1], [WB2], [SPG1] | Arrival hours, berth hours; composite efficiency index | Carrier timestamps + AIS | 400+ ports (≥24 calls/yr) | Annual | Report, data | Free | n/s |
| 38 | ADB ARIC port traffic [ADB1] | Waiting time, service time, calls | AIS (KMI method) | Not recorded | n/s | Web database | Free | n/s |
| 39 | Global Port Congestion (academic) [GPC1] | Congestion rate (delayed ÷ all visits); average anchorage wait | AIS + IMA-DBSCAN | Top 50 container ports | Monthly | GitHub .xlsx | Free | Researchers |
| 40 | **This project (planned)** [PLAN] | Daily waiting and at-berth counts (mean, max) by class; queue share; berth arrivals; wait hours mean/P90; tiers against the port's own 80th percentile; outlook only if it beats persistence | NOAA terrestrial AIS (public domain), 679 anchorage polygons, 9,491 USACE berth points, PortWatch; live feed planned | 25–30 US ports/complexes; 2015 – Sep 2026 | Archive 3–5 months behind; live feed planned | Web, downloads/API, advisor | Free; hosting USD 0–20/month | Open (to define) |

---

## 4. Metrics and how their definitions differ (Q3)

### 4.1 Industry-standard metric families

| Metric family | What it measures | Representative definitions | Main differences |
|---|---|---|---|
| Ships waiting (at anchor) | Number of ships in a waiting area | **MARAD:** inbound container ships with AIS status "anchored" inside port boundaries, as a Tuesday-afternoon snapshot [BTS1]. **Marine Exchange (MX) SoCal:** the queue awaiting berth, including drift/holding areas [BTS1], [MX1]. **Kpler:** distinct ships per period in behaviour-derived zones, with a known next call [KP1]. **Oceanbolt:** inside an anchorage polygon, any dwell, counted at 00:00 UTC [OB1]. **Xeneta:** declared next port, below 2 kn, within 400 nm [XE1]. | Zone rule; snapshot vs period; whether a destination is required; vessel types |
| Waiting time | Time from arrival to berth | **UNCTAD/Clarksons:** first anchorage entry to first berth entry [UN1]. **Kpler:** entry to exit of the waiting area; re-entry restarts the clock [KP1]. **ADB/KMI:** first to last AIS record in the anchorage [ADB1]. **Beacon:** "how long vessels wait at anchorage before securing a berth" [BC1]. **MarineTraffic:** median days at anchorage [MT1]. **Drewry:** "Pre-berth waiting time" [DR1]. | Start and stop events; re-entry; mean, median, P90 or max; completed vs ongoing waits |
| Time in port / turnaround | Arrival to departure | **UNCTAD:** median time in port [UN1]. **CPPI:** arrival hours (events 1→3) plus berth hours (3→5) [WB2]. **MarineTraffic:** `time_port` [MT1]. **BTS:** dwell = time stationary at berth [BTS5]. | Which segments count: steam-in, idle at berth, time after leaving berth |
| Capacity waiting | TEU, DWT or % of fleet held up | **Linerlytica:** TEU waiting and % of fleet [LL3], [LL4]. **Clarksons:** % of fleet capacity in port or at anchorage, including at berth [CL1]. **Sea-Intelligence:** capacity absorbed by delays [SI4]. **K+N:** TEU-days waiting [KN3]. **Kpler:** DWT waiting [KP1]. | Whether ships at berth count; stock (TEU) vs flow (TEU-days) |
| Congestion ratio, index or level | A normalised severity score | **Xeneta:** waiting ÷ (waiting + in port) [XE1]. **Beacon (2024):** anchor + berth time [BC3]. **LLI:** NORMAL/LOW/HIGH [LLI1]. **Portcast:** bands by median days [PC2]. **K+N:** 2/4 days [KN2]. **GoComet:** 3/5 days [GC1]. **Global Port Congestion (GPC, academic):** delayed visits ÷ all visits [GPC1]. **CPPI:** efficiency index [WB2]. | Absolute thresholds vs relative to history; what is normalised |
| Berth utilisation / occupancy | Share of berth capacity in use | **Safecube:** "berth occupancy" [SC1]. **Kpler:** terminal yard utilisation (yard, not berth) [KP6]. | Rarely defined in public; needs berth lengths or terminal data |
| Container (cargo) dwell | Box time at the terminal | **project44:** import/export dwell [P44a]. **Vizion:** arrival to gate-out [VZ2]. **GoComet:** ship plus gate-out delay [GC1]. **Flexport:** cargo ready to departure from destination port [FX1]. | Measures cargo, not ships |
| Schedule reliability and delay | Arrivals against schedule | **Sea-Intelligence:** on-time share; early arrivals count as negative delay [SI2], [SI3]. **eeSea:** announced vs actual [XE2]. **Drewry** [DR2]. **Descartes:** bill-of-lading ETA to CBP data [DS1]. | On-time window; carrier vs cargo view |
| ETA accuracy | Predicted vs actual arrival | **Windward:** ≈87% within ±48 h at 10 days (vendor claim) [WW1]. **MarineTraffic:** predictive arrivals [MT1]. **PortXchange:** just-in-time arrival [PX1]. | Horizon and tolerance |

### 4.2 Eight ways the definitions diverge

1. **Waiting only, or everything in port.**
   - Clarksons' index counts capacity "in port or an associated anchorage", so ships working at berth are included [CL1].
   - Xeneta divides waiting ships by waiting plus in-port ships [XE1].
   - MARAD, Oceanbolt, Kpler and Beacon count only waiting ships [BTS1], [OB1], [KP1], [BC1].
   - The CPPI's "arrival hours" include steaming in from the anchorage and run to the start of cargo operations [WB2].
2. **How a waiting ship is detected**, and with which receivers:
   - fixed anchorage polygons with any dwell (Oceanbolt) [OB1];
   - behaviour-derived zones with speed and distance limits (Kpler) [KP1];
   - declared destination, below 2 kn and within 400 nm (Xeneta) [XE1];
   - AIS navigational status "anchored" inside port boundaries (MARAD) [BTS1];
   - a maintained queue that includes drift/holding areas (Marine Exchange, used for LA-LB) [BTS1], [MX1];
   - port limits and below 5 kn (KMI/ADB) [ADB1];
   - this project: inside a NOAA polygon, or slow drift within 60 nm [PLAN].

   Each rule fails differently (inference from how the rules work):
   - Navigational status depends on crews updating AIS.
   - Destination rules miss ships with stale destinations.
   - Polygon rules miss drifting ships.
   - Behavioural rules can catch bunkering or lay-ups unless these are excluded; Kpler excludes lay-ups by default [KP1].

   Receivers matter too. Terrestrial AIS (NOAA, this project) loses ships held far offshore. Xeneta and Kpler add satellite AIS [XE1], [SP1].
3. **Snapshot or period aggregate.**
   - MARAD counts once, on Tuesday afternoon [BTS1].
   - Oceanbolt counts at 00:00 UTC [OB1].
   - Kpler counts distinct ships per day, week or month [KP1].
   - This project uses the daily mean and maximum [PLAN].

   For one port-day, distinct ships ≥ daily maximum ≥ daily mean, and a snapshot can fall anywhere between the day's minimum and maximum. Comparing with MARAD therefore needs a snapshot-matched metric.
4. **Which port a waiting ship belongs to.**
   - Declared destination (Xeneta) [XE1], or a known next port call (Kpler) [KP1].
   - An anchorage associated with a "port group" (UNCTAD/Clarksons) [UN1].
   - Inside port boundaries (MARAD) [BTS1].
   - This project: among ports within 60 nm, the one with the most calls by that vessel class divided by distance squared [PLAN].

   This matters most in shared anchorages: Galveston Bay, Lower Mississippi, Delaware River, Puget Sound.
5. **Vessel scope.**
   - Container ships only: MARAD, Xeneta, Beacon, K+N, Linerlytica, CPPI [BTS1], [XE1], [BC1], [KN1], [LL4], [WB2].
   - Bulk, tanker and gas: Signal Ocean, Oceanbolt, Vortexa, Kpler Freight Analytics [SO1], [OB2], [VX1], [KP4].
   - All ships of 1,000 GT and above with an IMO number: UNCTAD/Clarksons [UN1].
   - This project: cargo, large cargo ≥ 200 m (a container proxy) and tankers [PLAN].

   AIS ship-type codes put container ships in the same "cargo" group as bulkers and car carriers. A length proxy therefore also picks up large non-container ships (inference).
6. **Which statistic.** Mean, median, P90 or maximum:
   - Beacon's 2025 global anchor time is 0.33 days as a mean but 0.11 days as a median [BC1].
   - MarineTraffic and Portcast lead with medians [MT1], [PC2].
   - Kpler's weekly and monthly durations use each vessel's maximum [KP1].
   - LLI shows the average and the maximum [LLI1].
   - K+N uses a 7-day average [KN2].
7. **Which waits count, and when a wait ends.**
   - Completed waits (the ship has berthed) or ongoing ones.
   - Re-entry rules differ:
     - Kpler restarts the clock on re-entry [KP1];
     - UNCTAD runs from first anchorage entry to first berth, so one wait spans re-entries [UN1];
     - ADB measures from the first to the last AIS record in the anchorage [ADB1].
   - Minimum dwell: none at Oceanbolt [OB1].
   - Lay-ups: excluded by Kpler unless the user opts in [KP1].
8. **Units and thresholds.**
   - Units: vessels, TEU, TEU-days, DWT or % of fleet; hours or days.
   - Absolute bands:
     - Portcast 1/3 days [PC2];
     - K+N 2/4 days [KN2];
     - GoComet 3/5 days [GC1];
     - Xeneta 30/60% [XE1].
   - Relative levels: LLI's NORMAL/LOW/HIGH [LLI1]; this project's tier against the port's own 80th percentile [PLAN].

### 4.3 Same market, different numbers

- **Container waiting time, global:**
  - Kpler: "6-12 hours" at major hubs in efficient periods [KP2].
  - UNCTAD/Clarksons: 6.4 h (developed) and 10.9 h (developing) in Dec 2024 [UN1].
  - Beacon 2025: mean 0.33 days (≈8 h), median 0.11 days (≈2.6 h) [BC1].
  - Ports self-reporting to UNCTAD's scorecard: median 13.4 h in 2024 [UN1].
- **Share of the container fleet tied up:**
  - Sea-Intelligence: ≈5% (≈1.7m TEU) absorbed by delays (K+N, undated) [SI4].
  - Linerlytica: ≈12% waiting at ports on 2 Oct 2026 [LL4].
  - Clarksons: at least 30% in port or at anchorage at the start of 2025, counting ships working at berth [CL3] (search), [CL1].
- **Savannah:**
  - Beacon: 2025 average anchor time of 1.13 days [BC1].
  - K+N: ≈2.58 days as a 7-day average wait on 13 Mar 2026 (partly summarised) [KN2].
  - BTS: 6 container ships awaiting berth on 8 Dec 2026 [BTS2].
- **Los Angeles:**
  - Portcast's tracker: "medium", with a median wait of 1.71 days (undated) [PC3].
  - BTS: 1 container ship awaiting berth at LA-LB on 8 Dec 2026 [BTS2].

  These are different quantities (time vs count, and probably different vessel scopes), but the public reads both as "congestion".

**Takeaway:** a number without its definition invites false contradiction. Publishing definitions beside every figure, with a crosswalk to the others, is cheap and rare.

### 4.4 Where this project's metrics sit

| Project metric [PLAN] | Closest convention | What to document or change |
|---|---|---|
| `waiting_mean`, `waiting_max`: daily mean and maximum of ships waiting | Oceanbolt's 00:00 UTC count [OB1]; Kpler's distinct ships per day [KP1]; MARAD's Tuesday snapshot [BTS1] | For one port-day, distinct ships ≥ maximum ≥ mean. Add a snapshot metric for the BTS comparison. |
| `waiting_cargo_mean`, `waiting_large_cargo_mean` (≥ 200 m, container proxy), `waiting_tanker_mean` | MARAD and Xeneta count container ships only [BTS1], [XE1]; Kpler, Oceanbolt and Vortexa split by segment [KP4], [OB2], [VX1] | A length proxy is not a ship type. Tag container ships by their calls at container berths. |
| `at_berth_mean` | LLI arrivals and time at berth [LLI1]; Marine Exchange "at berth" [MX2] | This is a count, not berth utilisation. Utilisation would need berth lengths and is rarely published. |
| `queue_share` = waiting ÷ (waiting + at berth) | Xeneta's congestion ratio [XE1] | Same shape, but Xeneta's denominator is "in port". Publish thresholds if colour-coded (Xeneta uses 30/60%). |
| `berth_arrivals` | PortWatch port calls [IMF1]; LLI arrivals [LLI1]; UNCTAD port calls (<1 kn, merged) [UN1] | State call-merging rules so counts reconcile with PortWatch. |
| `wait_hours_mean`, `wait_hours_p90` | UNCTAD/Clarksons waiting time [UN1]; Portcast P50/P90 [PC1]; MarineTraffic median [MT1] | Add the median, which is the industry headline. Say whether waits are completed or ongoing, and how re-entry is treated. |
| HIGH tier: above the port's own 80th percentile over the trailing two years | LLI NORMAL/LOW/HIGH [LLI1]; absolute bands at Portcast, K+N and GoComet [PC2], [KN2], [GC1] | Relative tiers suit small ports but read differently from absolute ones. Show both the tier and the wait in days. |
| 1–14-day outlook, only if it beats persistence | LLI "Forecast" view [LLI1]; Safecube predicted level [SC1]; Kpler predicted arrivals [KP3] | None of these publishes skill. Publish yours. |

---

## 5. Gaps and differentiation (Q4)

### 5.1 Gaps found

1. **No free, daily, per-port US queue series covering all cargo classes.**
   - BTS publishes a weekly, container-only snapshot for four groups and three coasts [BTS1].
   - PortWatch has port calls but no waiting metric [IMF1].
   - The free trackers cover container ships and are weekly or rationed: Portcast weekly [PC3], GoComet 3 searches a week [GC1], Safecube a 14-day trial [SC1].
   - Tanker and bulk congestion sits in enterprise products: Kpler, Vortexa, Signal Ocean, Oceanbolt [KP4], [VX1], [SO1], [OB1].
2. **No published accuracy for queue counts.** None of the offerings reviewed publishes how well its counts match an independent series. The nearest equivalents are:
   - a data-quality figure: S&P's 95% AIS match rate for CPPI timestamps [WB2];
   - an ETA claim: Windward's ≈87% within ±48 h (vendor claim) [WW1].
3. **No published skill for congestion forecasts.**
   - Forecast-type outputs exist: LLI's "Forecast" view [LLI1], Safecube's predicted level [SC1], Kpler and MarineTraffic predicted arrivals [KP3], [MT1].
   - None reports skill against a naive baseline such as persistence.
4. **Definitions are inconsistent and often undocumented.**
   - Published methods exist for Kpler, Oceanbolt, Xeneta, Portcast, UNCTAD/Clarksons, the CPPI and the ADB.
   - Others report numbers without zone, statistic or vessel-scope definitions. Beacon's data source is not stated [BC1], and Linerlytica does not name its sources [LL2].
5. **Public US data is thinning.**
   - BTS's "awaiting to dock" and national dwell series ended in 2023 [BTS4], [BTS5].
   - MARAD's call statistics end in 2015 [MARAD1].
   - The tanker spotlight is "not ongoing" [BTS6].
   - The remaining weekly series had a 49-day gap in 2025 [BTS2].
   - FLOW data are member-only [BTS9].
6. **Free AIS access is shrinking.**
   - Kpler owns MarineTraffic, FleetMon and Spire [KPA1], [KPA2].
   - aisstream.io stopped issuing new keys [AIS1].
   - project44's free Port Intel appears gone [P44c].

   Independent open numbers are getting scarcer just as global congestion sets records [LL3].
7. **History is shallow in accessible tools.**
   - Xeneta's map keeps 30 days [XE1].
   - MarineTraffic's API keeps 12 months [MT1].
   - Portcast's API keeps up to 2 years [PC2].
   - BTS starts in Jul 2021 [BTS1].

   A free daily series back to 2015 would be unique.

### 5.2 Table stakes (needed just to be taken seriously)

| # | Feature | Why it is table stakes |
|---|---|---|
| T1 | Per-port daily counts of ships waiting and at berth, by vessel class, with a map of the zones used | Every serious product leads with counts: Kpler, Oceanbolt, Vortexa, LLI, Portcast, Safecube, the Marine Exchange [KP1], [OB1], [VX1], [LLI1], [PC2], [SC1], [MX1]. Users check the zones when a number surprises them. |
| T2 | Waiting time as median and P90 (plus mean), with stated start and stop rules | Medians are the headline at MarineTraffic and Portcast [MT1], [PC1]. Beacon shows the mean and median differ three-fold [BC1]. UNCTAD/Clarksons define start and stop [UN1]. |
| T3 | A congestion level with documented thresholds | LLI, Portcast, Xeneta, K+N and GoComet all lead with a level [LLI1], [PC2], [XE1], [KN2], [GC1]. Non-specialists read the colour first. |
| T4 | History and downloads: CSV and a JSON API with stable port keys (UN/LOCODE) | Users expect this from Portcast's API (UN/LOCODE, 2 years) [PC2], LLI's CSV [LLI1], GoComet's Excel [GC1] and BTS's Socrata API [BTS2]. |
| T5 | Freshness and coverage on every page: as-of time, data lag, ports and vessel types covered, exclusions | Competitors advertise their cadence: hourly [KP1], 10–15 min [SC1], each weekday [XE1], weekly [PC3]. With a 3–5-month archive lag [PLAN], hiding latency would destroy trust. |

### 5.3 Differentiators (where a free, transparent US monitor can win)

| # | Differentiator | Reasoning |
|---|---|---|
| D1 | A public, continuously updated validation scorecard against the official BTS/MARAD series | Nobody publishes count accuracy (gap 2). The project already has r = 0.95–0.985 on 134 matched days [PLAN]. Publishing bias and error, including the failure case (LA-LB after 16 Nov 2021, r = 0.651), is a credibility asset no vendor offers. |
| D2 | Open, versioned methodology and code, plus a definitions crosswalk | Journalists, agencies and researchers can cite and reproduce the numbers (gap 4). A crosswalk explaining why the project's number differs from Kpler's, Xeneta's or MARAD's turns the inconsistency in §4 into a service. |
| D3 | Every cargo class at US ports, free, especially tankers and bulk | This fills the gap left by BTS's "not ongoing" tanker spotlight and by enterprise-only products (gap 1). The one public tanker snapshot found 38 tankers anchored at Houston and 15 at LA/LB on 4 Apr 2025 [BTS6]. On the nearest official date, 1 Apr 2025, 23 container ships were awaiting berth at all US ports, and none at LA-LB [BTS2]. Non-container queues are where the US signal is now. |
| D4 | Daily history from 2015 with port-specific baselines | No accessible tool goes past 2 years (gap 7). A baseline from 2015 supports the plan's own-80th-percentile tiers [PLAN], seasonality and event studies; the 2021–22 surge peaked at 155 ships [BTS2]. |
| D5 | Forecasts released only with published skill against persistence, and an advisor that cites the published numbers | No one reviewed publishes forecast skill (gap 3). AI assistants are arriving (project44's "Mo" [P44c]), but none found is tied to an open, validated series. Publishing skill even when the release gate fails is itself a differentiator. |

### 5.4 Where not to compete

- **Global coverage and satellite AIS.** Kpler now owns the main satellite network [SP1]. This is out of budget and not needed for US ports. Do state the offshore blind spot it implies.
- **Vessel-specific ETAs and container tracking** (Windward, Kpler, MarineTraffic, project44, Vizion, PortXchange). These rely on carrier schedules and terminal data the project does not have.
- **Schedule reliability and freight rates** (Sea-Intelligence, eeSea/Xeneta, Drewry, Freightos).
- **Terminal yard and box dwell** (project44, Vizion, Kpler). These need terminal or shipment data.
- **Sub-hourly real time.** A free terrestrial feed and USD 0–20 hosting cannot match Safecube's 10–15 minutes or Kpler's hourly refresh, and daily is enough for a queue monitor.

---

## 6. Implications for this project

Recommendations are ordered by priority. Each has an action, a reason and a "done when" test.

### P0: before 31 Dec 2026

1. **Secure and archive the live AIS feed now.**
   - *Why:* aisstream.io has disabled sign-ups and key creation [AIS1], and the plan records its shutdown on 31 Dec 2026 [PLAN]. Without a live feed, every "nowcast" is 3–5 months old [PLAN], which is weaker than every competitor in §3.
   - *Action:*
     - bring up the planned Open Waters streams (2 × 400 square degrees, 50 messages a second [PLAN]);
     - check that the boxes cover all 25–30 ports plus the 60 nm waiting radius;
     - write raw messages to cheap storage from day one, so the live feed becomes the project's own archive and bridges the NOAA lag;
     - read the provider's terms on publishing derived counts.
   - *Done when:* seven consecutive days are archived for every port box, and there is a written note on redistribution terms.
2. **Automate the official benchmark.**
   - *Why:* the BTS series is the only official US reference. It is public domain and the query in §2.5 already works [BTS1], [BTS2].
   - *Action:*
     - pull both MARAD series from the BTS API in the daily job;
     - store each pull with `last_updt`, so revisions and gaps are visible;
     - add a "MARAD-comparable" metric that mimics the anchored series: inbound container ships with AIS status "anchored" inside port limits, as a Tuesday-afternoon snapshot [BTS1]. Test several afternoon hours, because the local time is not stated.
   - *Done when:* the comparison chart updates itself, and the job fails loudly if the schema changes.
3. **Fix the low-count regime before launch.**
   - *Why:* US container queues are near zero in 2026 (all-US mean 8.4, LA-LB 0.9 [BTS2]), and on held-out data the pipeline reported 3.8 ships at LA-LB against 0.7 official [PLAN]. At these levels a few false positives dominate the error.
   - *Likely causes (inference):*
     - the ≥ 200 m "large cargo" proxy also captures bulkers and car carriers, because AIS type codes do not separate container ships;
     - anchored ships that are not awaiting a berth: bunkering, lay-up, repairs.
   - *Action:*
     - tag container ships by their observed calls at USACE container berths [PLAN] rather than by length alone;
     - exclude lay-ups and ships that never berth, as Kpler does by default [KP1].
   - *Done when:* the held-out mean bias at LA-LB is under one ship.

### P1: January–February 2027

4. **Publish a methods page and a definitions crosswalk.**
   - Align waiting time with UNCTAD/Clarksons: first anchorage entry to first berth [UN1].
   - Report P50 and P90, as Portcast does [PC1].
   - Describe `queue_share` as the analogue of Xeneta's congestion ratio [XE1].
   - State the rules for:
     - re-entry;
     - minimum dwell (Oceanbolt has none [OB1]);
     - drifting ships;
     - lay-ups;
     - port attribution.
   - Say which numbers are daily means, maxima or snapshots, and version every definition.
5. **Publish the validation scorecard on every official date.**
   - Extend from the 134 matched days [PLAN] to all official dates up to 30 Sep 2026: 301 "awaiting" dates and 258 "anchored" dates per group, for all seven groups [BTS2].
   - Report r, mean bias, mean absolute error and the share of weeks within ±2 ships.
   - Use the anchored series (an AIS snapshot) as the like-for-like test, and the awaiting series as the user-facing one.
   - Show LA-LB after 16 Nov 2021 as a known limit (r = 0.651 [PLAN]): ships held offshore are in the official queue [BTS1] but mostly beyond terrestrial AIS range.
   - Note that the Savannah benchmark is probably AIS-based too (inferred from the companion series' stated source [BTS1]), so agreement there is partly AIS against AIS.
6. **Ship per-port pages that meet table stakes T1–T5.** Each page should have:
   - daily waiting and at-berth counts by class;
   - median and P90 waits;
   - a level relative to the port's own history, plus absolute days;
   - CSV and JSON with UN/LOCODE keys;
   - an as-of stamp and the data lag.

### P2: March–June 2027

7. **Add tanker and dry-bulk queues at the shared-anchorage complexes.**
   - Complexes: Galveston Bay, Sabine-Neches, Lower Mississippi, Delaware River, Puget Sound, Columbia River [PLAN].
   - Spot-check against BTS's 4 Apr 2025 tanker snapshot: Houston 38 anchored, LA/LB 15, Port Arthur 8, NY/NJ 8 [BTS6].
8. **Add alerts.**
   - Trigger on breaches of the port's own percentile bands and on fast rises.
   - Attach cause hints from weather data and PortWatch disruption data [IMF1].
9. **Release forecasts only through the plan's gate.**
   - The gate: positive skill against persistence, with a confidence interval excluding zero, at horizons of 3 days or more, on at least 10 ports [PLAN].
   - Publish the skill table whether or not the gate is passed; no one reviewed publishes one (gap 3).
10. **Reframe "per-vessel waiting-time estimates"** as "expected wait for a ship arriving now, by port and class (P50/P90)". Vessel-specific ETAs are the core business of Windward, Kpler/MarineTraffic and PortXchange, which use carrier and terminal data [WW1], [MT1], [PX1].
11. **Build a grounded advisor.**
    - Answer only from the published series.
    - Cite the series and its as-of date in every answer.
    - Say so when data are stale or a port is out of scope.

### Positioning

Proposed line: **"The open reference series for ships waiting at US ports: daily since 2015, every cargo class, validated against the official weekly count."**

Lead with the scorecard and the crosswalk, not with real-time claims.

### Licensing hygiene

- **Marine Exchange:** do not republish its reports, which prohibit reproduction [MX2]. Use the BTS series, which is public domain [BTS1].
- **Global Fishing Watch and Open-Meteo:** non-commercial terms [GFW2], [PLAN]. Fine for a free monitor, but a blocker for any paid tier.
- **NOAA AIS:** public domain [PLAN].
- **PortWatch:** confirm its licence before redistributing its numbers [IMF4].
- **Derived data:** release under an explicit licence such as CC BY 4.0, so others can reuse and cite it.

### Budget check

Every action above uses free data (NOAA, BTS, PortWatch) and fits the USD 0–20/month hosting target. The only optional spend is one month of the Marine Exchange queue list (USD 65–95 [MX1]) for an internal, unpublished spot check at LA-LB. Check the subscription terms first.

---

## 7. Limits of this review

- **Blocked or unreadable sites.**
  - 403 to automated requests: www.bts.gov, portoflosangeles.org, the OECD site, shipsgo.com.
  - JavaScript-only: PortWatch's FAQ, UNCTADstat, the Port of Long Beach dashboard, an S&P marketplace page.
  - Claims from these sites rely on search summaries and are tagged *search*.
- **Summarised pages.** A few long pages were summarised by the fetch tool rather than read in full: GoComet, the Kuehne+Nagel port update and Descartes. Figures from them are marked "partly summarised".
- **Prices and customers.** Prices are list prices where published; enterprise prices are not public. Customer names come from vendor logos and testimonials and are unverified.
- **Conflicting sources.**
  - eeSea's acquisition: an Aug 2025 announcement vs "our 2024 acquisition" on Xeneta's page.
  - GoComet's port count: 400+ vs 700+.
- **aisstream.io shutdown date.** It comes from the project plan; the site shows only that sign-ups and key creation are disabled.
- **Inferences.** Two points are inferences, not sourced facts: the link between the 49-day BTS gap and the 2025 federal shutdown, and the AIS basis of the Savannah benchmark.
- **Not profiled:** Searoutes, Awake.AI, Portchain, Navis, Tradlinx, FreightWaves SONAR, LSEG, Bloomberg, Everstream, FourKites, Terminal49, carrier advisories.

---

## References

All URLs were accessed on 14 Dec 2026. Evidence tags are as defined under the executive summary. Dates in brackets are the source's own date where known.

**Market changes and status**
- **KPA1**: Kpler blog, Kpler acquires MarineTraffic and FleetMon (Feb 2023). *search* ⚠. <https://www.kpler.com/blog/kpler-acquires-marinetraffic-and-fleetmon-for-maritime-sector-expansion> (accessed 14 Dec 2026)
- **KPA2**: Kpler blog, Kpler completes acquisition of Spire Maritime (Apr 2025). *search*. <https://kpler.com/blog/kpler-completes-acquisition-of-spire-maritime-strengthening-maritime-intelligence-capabilities> (accessed 14 Dec 2026)
- **CMA1**: UK Competition and Markets Authority, Kpler / Spire Global merger inquiry (2025). *search*. <https://www.gov.uk/cma-cases/kpler-slash-spire-global-merger-inquiry> (accessed 14 Dec 2026)
- **SP1**: former Spire "top ports congestion" page (<https://insights.spire.com/maritime/top-ports-congestion>), which now redirects to Kpler's Spire/MarineTraffic product page (© 2025 Kpler). *read*. <https://www.kpler.com/spireMT/product> (accessed 14 Dec 2026)
- **SP2**: Spire, Port Congestion Index page (undated). *search* ⚠. <https://spire.com/?p=9266> (accessed 14 Dec 2026)
- **WWA**: FTV Capital, completion of the Windward acquisition (Mar 2025). *search*. <https://ftvcapital.com/2025/ftv-capital-completes-acquisition-of-maritime-ai-leader-windward/> (accessed 14 Dec 2026)
- **XEA1**: FreightWaves, Xeneta acquires eeSea (Aug 2025). *search*. <https://www.freightwaves.com/news/xeneta-expands-into-global-carrier-performance-with-eesea-acquisition> (accessed 14 Dec 2026)
- **XEA2**: Xeneta news, Xeneta acquires eeSea (Aug 2025). *search*. <https://www.xeneta.com/news/xeneta-acquires-eesea> (accessed 14 Dec 2026)
- **OB3**: Veson news, Oceanbolt acquisition (Sep 2021). *search* ⚠. <https://veson.com/news/oceanbolt-acquisition/> (accessed 14 Dec 2026)
- **P44b**: GlobeNewswire, project44 launches free Port Intel (16 Mar 2021). *search* ⚠. <https://globenewswire.com/news-release/2021/03/16/2193384/0/en/project44-Launches-Port-Intel-a-Free-Port-Congestion-Reporting-Service.html> (accessed 14 Dec 2026)
- **KIEL**: Hellenic Shipping News, IfW Kiel on North Sea container-ship congestion (2022). *search* ⚠. <https://www.hellenicshippingnews.com/container-ship-congestion-in-north-sea-increases-again-ifw-kiel/> (accessed 14 Dec 2026)
- **AIS1**: aisstream.io homepage. *read*. <https://aisstream.io/> (accessed 14 Dec 2026)

**Kpler and MarineTraffic**
- **KP1**: Kpler Help Center, "Congestion methodology" (30 Sep 2026). *read*. <https://help.kpler.com/en/articles/4533779-congestion-methodology> (accessed 14 Dec 2026)
- **KP2**: Kpler blog, port congestion guide (25 Nov 2025). *read*. <https://kpler.com/blog/port-congestion-guide-measurement-causes-impact> (accessed 14 Dec 2026)
- **KP3**: Kpler, Container Intelligence solution page. *read* (truncated). <https://www.kpler.com/solutions/fundamental-intelligence/container-intelligence> (accessed 14 Dec 2026)
- **KP4**: Kpler, Freight Analytics product page. *read*. <https://www.kpler.com/product/commodities/freight-analytics> (accessed 14 Dec 2026)
- **KP5**: Kpler, Port Call Trends. *search*. <https://www.kpler.com/solutions/derived-insights/port-call-trends> (accessed 14 Dec 2026)
- **KP6**: Kpler, Container Intelligence product page. *search*. <https://www.kpler.com/product/maritime/container-intelligence> (accessed 14 Dec 2026)
- **MT1**: MarineTraffic API docs, Ports Information. *read*. <https://servicedocs.marinetraffic.com/tag/Ports-Information> (accessed 14 Dec 2026)
- **MT2**: APIs.io, Kpler plans and pricing. *search*. <https://apis.io/plans/kpler/kpler-plans-pricing/> (accessed 14 Dec 2026)
- **MT3**: G2, MarineTraffic pricing (aggregator). *search*. <https://www.g2.com/products/marine-traffic/pricing> (accessed 14 Dec 2026)

**Other AIS and commodity platforms**
- **WW1**: Windward, container congestion and ETA page. *read*. <https://windward.ai/?p=8783> (accessed 14 Dec 2026)
- **WW2**: Windward, predicted ETA landing page. *search*. <https://windward.ai/lp/maritime-ai-predicted-eta/> (accessed 14 Dec 2026)
- **LLI1**: Lloyd's List Intelligence, Predictive Fleet Analytics – Port Congestion brochure (2023). *read* ⚠. <https://image.info.lloydslistintelligence.com/Web/MaritimeInsightsIntelligenceLimited/%7B2105a127-39d7-4bf7-9345-4923f8d70ecb%7D_3_port_congestion_Screen_Reduced.pdf> (accessed 14 Dec 2026)
- **LLI2**: Lloyd's List Intelligence, fleet optimisation use case. *search*. <https://lloydslistintelligence.com/use-cases/fleet-optimisation> (accessed 14 Dec 2026)
- **SPG1**: S&P Global Market Intelligence, CPPI 2025 (Jun 2026). *search*. <https://www.spglobal.com/market-intelligence/en/news-insights/research/2026/06/container-port-performance-index-2025> (accessed 14 Dec 2026)
- **SPG2**: S&P Global Market Intelligence, Q4 2025 port congestion analysis (Mar 2026). *search* (title only). <https://www.spglobal.com/market-intelligence/en/news-insights/research/2026/03/q4-2025-port-congestion-analysis-bigger-calls-tighter-margins-and-one-standout> (accessed 14 Dec 2026)
- **CL1**: Hellenic Shipping News, Clarksons port congestion index reaches new high (2021). *read*, *secondary* ⚠. <https://www.hellenicshippingnews.com/clarksons-port-congestion-index-reaches-new-high/> (accessed 14 Dec 2026)
- **CL2**: Clarksons Research document hosted by Xinde Marine News (Oct 2021). *search* ⚠. <https://www.xindemarinenews.com/uploads/soft/211025/61-211025091Q8.pdf> (accessed 14 Dec 2026)
- **CL3**: JOC magazine, 5 Jan 2026 issue, p. 6. *search*. <https://magazine.joc.com/january-5-2026/0358948001766181019/p6> (accessed 14 Dec 2026)
- **SO1**: The Signal Group, Signal Ocean platform: port congestion (22 May 2023). *read* ⚠. <https://www.thesignalgroup.com/newsroom/the-signal-ocean-platform-port-congestion> (accessed 14 Dec 2026)
- **SO2**: AJOT, Signal Ocean on Gulf congestion (Oct 2026). *search*. <https://www.ajot.com/news/signal-ocean-gulf-congestion-rises-as-fujairah-takes-28-of-waiting-bulkers> (accessed 14 Dec 2026)
- **SO3**: The Signal Group, dry bulk and tanker analytics. *search*. <https://www.thesignalgroup.com/newsroom/dry-bulk-and-tanker-analytics-for-smarter-vessel-tracking> (accessed 14 Dec 2026)
- **OB1**: Veson Help, Oceanbolt congestion methodology. *read*. <https://help.veson.com/oceanbolt/congestion-methology> (accessed 14 Dec 2026)
- **OB2**: Veson Help, vessel types available in Oceanbolt. *read*. <https://help.veson.com/oceanbolt/what-vessel-types-are-available-in-oceanbolt> (accessed 14 Dec 2026)
- **OB4**: Veson, port congestion page. *read*. <https://veson.com/learn-port-congestion> (accessed 14 Dec 2026)
- **VX1**: Vortexa, port congestion data analytics. *read*. <https://www.vortexa.com/feature/port-congestion-data-analytics> (accessed 14 Dec 2026)

**Container visibility**
- **P44a**: project44, Port Intel (TMS platform page). *read*. <https://www.project44.com/platform/tms/port-intel/> (accessed 14 Dec 2026)
- **P44c**: project44, former Port Intel address (serves the homepage). *read*. <https://www.project44.com/port-intel> (accessed 14 Dec 2026)
- **PC1**: Portcast blog, key port congestion metrics (5 Feb 2026). *read*. <https://www.portcast.io/blog/understanding-key-port-congestion-metrics-a-guide-to-interpreting-port-congestion-data-in-real-time> (accessed 14 Dec 2026)
- **PC2**: Portcast blog, port congestion data via API (3 Jul 2025). *read*. <https://www.portcast.io/blog/portcast-port-congestion-data-now-available-via-api-for-reliable-real-time-insights> (accessed 14 Dec 2026)
- **PC3**: Portcast, Global Port Congestion Tracker. *read*. <https://www.portcast.io/global-port-congestion-tracker> (accessed 14 Dec 2026)
- **SH1**: Shippeo, ports and terminals network. *read*. <https://shippeo.com/platform/multimodal-network/ports-terminals> (accessed 14 Dec 2026)
- **SH2**: Shippeo, Ports Insights. *read*. <https://www.shippeo.com/platform/products/ports-insights> (accessed 14 Dec 2026)
- **GC1**: GoComet, real-time port congestion, USA. *read* (partly summarised; colour bands via *search*). <https://www.gocomet.com/real-time-port-congestion/usa> (accessed 14 Dec 2026)
- **SG1**: ShipsGo blog, container shipping delays in 2026 (Jul 2026). *search*. <https://blog.shipsgo.com/container-shipping-delays-causes-impacts-how-to-reduce-them-in-2026.md> (accessed 14 Dec 2026)
- **SG2**: ShipsGo, ports page (returned 403). <https://shipsgo.com/ocean/ports> (accessed 14 Dec 2026)
- **VZ1**: Vizion, TradeView shipping insights. *read*. <https://www.vizionapi.com/global-trade-monitoring/tradeview-shipping-insights> (accessed 14 Dec 2026)
- **VZ2**: Vizion blog, port congestion 2025. *search*. <https://www.vizionapi.com/blog/port-congestion-2025-global-port-performance-data-and-container-dwell-trends> (accessed 14 Dec 2026)
- **SC1**: Safecube (Sinay SAS), Port Congestion Tool. *read*. <https://www.safecube.ai/resource/port-congestion-tool> (accessed 14 Dec 2026)

**Container research and indicators**
- **XE1**: Xeneta Help, Port Congestion Map (updated 26 May 2026). *read*. <https://help.xeneta.com/docs/port-congestion-map> (accessed 14 Dec 2026)
- **XE2**: Xeneta, eeSea product page. *read*. <https://www.xeneta.com/product/eesea> (accessed 14 Dec 2026)
- **LL1**: Linerlytica, subscription page. *read*. <https://www.linerlytica.com/subscription/> (accessed 14 Dec 2026)
- **LL2**: Linerlytica, about page. *read*. <https://www.linerlytica.com/about/> (accessed 14 Dec 2026)
- **LL3**: The Maritime Executive, port congestion record of 4.3m TEU (2026). *secondary*. <https://maritime-executive.com/article/port-congestion-sets-new-record-at-4-3m-teu-in-stranded-volume> (accessed 14 Dec 2026)
- **LL4**: gCaptain, port congestion ties up 12% of capacity (Oct 2026). *secondary*. <https://gcaptain.com/port-congestion-ties-up-12-of-global-global-container-shipping-capacity/> (accessed 14 Dec 2026)
- **SI1**: Sea-Intelligence, services and prices. *read*. <https://www.sea-intelligence.com/services> (accessed 14 Dec 2026)
- **SI2**: Sea-Intelligence press release, tracking true vessel delay (24 Jun 2026). *read*. <https://sea-intelligence.com/press-room/394-tracking-true-vessel-delay> (accessed 14 Dec 2026)
- **SI3**: FreshPlaza, schedule reliability 50.6% in September (2026). *secondary*. <https://www.freshplaza.com/asia/article/9887399/global-shipping-schedule-reliability-improves-to-50-6-in-september/> (accessed 14 Dec 2026)
- **SI4**: Kuehne+Nagel, port congestion idles 1.7m TEU (undated; cites Sea-Intelligence). *read*. <https://mykn.kuehne-nagel.com/news/article/port-congestion-idles-17m-teu-as-landside> (accessed 14 Dec 2026)
- **DR1**: Drewry, Ports and Terminals Insight subscription (Nov 2026). *read*. <https://www.drewry.co.uk/maritime-research-products/ports-and-terminals-insight-annual-subscription> (accessed 14 Dec 2026)
- **DR2**: Drewry, Container Capacity Insight brochure (Apr 2026). *read*. <https://www.drewry.co.uk/AcuCustom/Sitename/DAM/032/Drewry_Container_Capacity_Insight_Product_Brochure_April_20261.pdf> (accessed 14 Dec 2026)
- **DR3**: Drewry, "Port congestion is getting worse in container shipping" (27 Aug 2026). *read*. <https://www.drewry.co.uk/maritime-research-opinion-browser/port-congestion-is-getting-worse-in-container-shipping-who-is-responsible> (accessed 14 Dec 2026)
- **BC1**: Beacon, global port performance 2025 in review (15 Jan 2026). *read*. <https://beacon.com/resources/global-port-performance-2025-in-review> (accessed 14 Dec 2026)
- **BC2**: Beacon, port congestion page (monthly briefing). *read*. <https://beacon.com/port-congestion> (accessed 14 Dec 2026)
- **BC3**: Beacon, container port congestion June 2024. *search* ⚠. <https://beacon.com/resources/container-port-congestion-june-2024> (accessed 14 Dec 2026)
- **FR1**: Freightos Terminal pricing. *read*. <https://www.freightos.com/enterprise/terminal/pricing/> (accessed 14 Dec 2026)
- **KN1**: Kuehne+Nagel, container vessels locked in the Persian Gulf (undated). *read*. <https://mykn.kuehne-nagel.com/news/article/container-vessels-locked-in-the-persian-gulf> (accessed 14 Dec 2026)
- **KN2**: Kuehne+Nagel, port operational updates from 13 Mar 2026. *read* (partly summarised). <https://mykn.kuehne-nagel.com/news/article/port-operational-updates-from-13-03-2026> (accessed 14 Dec 2026)
- **KN3**: AJOT, new Kuehne+Nagel sea freight Disruption Indicator. *search* ⚠. <https://www.ajot.com/news/new-kuehnenagel-sea-freight-disruption-indicator-points-to-persistent-supply-chain-challenges> (accessed 14 Dec 2026)
- **FX1**: Flexport, Ocean Timeliness Indicator page (2022). *read* ⚠. <https://www.flexport.com/indicators/ocean-timeliness-indicator/> (accessed 14 Dec 2026)
- **FX2**: Flexport blog, Ocean Timeliness Indicator (edition for the week ending 10 Aug 2026). *search*. <https://www.flexport.com/blog/flexport-ocean-timeliness-indicator> (accessed 14 Dec 2026)
- **DS1**: Descartes, Global Shipping Report, April 2026. *read* (partly summarised). <https://www.descartes.com/resources/knowledge-center/global-shipping-report-April-2026-container-imports-ease> (accessed 14 Dec 2026)
- **DS2**: AJOT, Descartes November Global Shipping Report (2026). *search*. <https://www.ajot.com/news/descartes-releases-november-global-shipping-report-u.s-container-imports-hit-record-volume-in-october> (accessed 14 Dec 2026)

**Ports, port-call optimisation and the Marine Exchange**
- **PX1**: PortXchange, Synchronizer. *read*. <https://port-xchange.com/synchronizer/> (accessed 14 Dec 2026)
- **PX2**: PortXchange homepage. *read*. <https://port-xchange.com/> (accessed 14 Dec 2026)
- **PX3**: PortXchange, standards page. *search*. <https://port-xchange.com/?p=713> (accessed 14 Dec 2026)
- **POLA1**: Wabtec, Port Optimizer. *read*. <https://www.wabteccorp.com/digital-electronics/network-logistics/port-optimizer> (accessed 14 Dec 2026)
- **POLA2**: Port of Los Angeles, The Signal launch (Sep 2020). *search* ⚠. <https://portoflosangeles.org/references/news_090320_Signal> (accessed 14 Dec 2026)
- **POLA3**: Port of Los Angeles, Control Tower launch (Feb 2021). *search* ⚠. <https://portoflosangeles.org/references/news_022421_controltower_launch> (accessed 14 Dec 2026)
- **POLA4**: Port of Los Angeles, ships and vessel activity page (returned 403; described via *search*). <https://portoflosangeles.org/business/supply-chain/ships> (accessed 14 Dec 2026)
- **POLB1**: Port of Long Beach homepage. *read*. <https://polb.com/> (accessed 14 Dec 2026)
- **POLB2**: AJOT, daily vessel report on the Port of Long Beach website. *search* ⚠. <https://www.ajot.com/news/daily-vessel-report-now-on-port-of-long-beach-website> (accessed 14 Dec 2026)
- **MX1**: Marine Exchange of Southern California homepage and report list. *read*. <https://mxsocal.org/> (accessed 14 Dec 2026)
- **MX2**: Marine Exchange of Southern California, sample R06.1 Harbor Vessel Traffic Update (2 Mar 2026). *read*. <https://mxsocal.org/assets/pdf/sample/R061HarborVesselTrafficUpdate.pdf> (accessed 14 Dec 2026)

**US government**
- **BTS1**: BTS, Supply Chain and Freight Indicators dataset (y5ut-ibwt; rows updated 11 Dec 2026). *API*. <https://data.bts.gov/d/y5ut-ibwt> (accessed 14 Dec 2026)
- **BTS2**: BTS Socrata API endpoint for y5ut-ibwt. *API*. <https://data.bts.gov/resource/y5ut-ibwt.json> (accessed 14 Dec 2026)
- **BTS3**: BTS, freight indicators page (403 to scripts). *search*. <https://www.bts.gov/freight-indicators> (accessed 14 Dec 2026)
- **BTS4**: BTS, Weekly Number of Container Ships Awaiting to Dock (ends Sep 2023). *API*. <https://data.bts.gov/d/iiy2-kmkn> (accessed 14 Dec 2026)
- **BTS5**: BTS, monthly container vessel dwell time (Jan 2019 – Jun 2023; updated Jan 2024). *API* ⚠. <https://data.bts.gov/d/nfsh-p62e> (accessed 14 Dec 2026)
- **BTS6**: BTS Data Spotlight, live monitoring of tanker vessel calls at US ports (14 Apr 2025). *search*. <https://www.bts.gov/data-spotlight/live-monitoring-tanker-vessel-calls-us-ports> (accessed 14 Dec 2026)
- **BTS7**: BTS, 2026 Port Performance Freight Statistics Program annual report to Congress. *search*. <https://www.bts.gov/newsroom/2026-port-performance-freight-statistics-program-annual-report-congress> (accessed 14 Dec 2026)
- **BTS8**: BTS, FLOW report FY2026 (Nov 2026). *search*. <https://www.bts.gov/sites/bts.dot.gov/files/2026-11/FLOW-Report-FY2026.pdf> (accessed 14 Dec 2026)
- **BTS9**: BTS, FLOW FAQs. *search*. <https://www.bts.gov/flow/faqs> (accessed 14 Dec 2026)
- **BTS10**: BTS, tanker dwell series (abu9-jbyq). *API*. <https://data.bts.gov/d/abu9-jbyq> (accessed 14 Dec 2026)
- **BTS11**: BTS, tanker dwell series (ari2-ub6a). *API*. <https://data.bts.gov/d/ari2-ub6a> (accessed 14 Dec 2026)
- **BTS12**: BTS, Vessel Berthing Times (4kd6-2t87). *API*. <https://data.bts.gov/d/4kd6-2t87> (accessed 14 Dec 2026)
- **BTS13**: BTS, Calls by Vessel Type (swpc-s5cu). *API*. <https://data.bts.gov/d/swpc-s5cu> (accessed 14 Dec 2026)
- **DOT1**: Federal Register public inspection, FLOW information collection renewal, OMB 2138-0049 (2026). *search*. <https://public-inspection.federalregister.gov/2026-03996.pdf> (accessed 14 Dec 2026)
- **MARAD1**: MARAD, ports data and reports. *search* ⚠. <https://www.maritime.dot.gov/data-reports/ports> (accessed 14 Dec 2026)

**Multilateral and academic**
- **IMF1**: World Bank, Alternative Data for Crisis notebook "Maritime port activity", describing IMF PortWatch (1 Apr 2026). *read*. <https://worldbank.github.io/alternative-data-for-crisis/notebooks/disruptions-business-trade/maritime-port-activity.html> (accessed 14 Dec 2026)
- **IMF2**: IMF Working Paper WP/25/093 on PortWatch (2025). *read*. <https://www.imf.org/-/media/files/publications/wp/2025/english/wpiea2025093-print-pdf.pdf.md> (accessed 14 Dec 2026)
- **IMF3**: IMF PortWatch monitor (trade nowcast). *read*. <https://data-download.imf.org/ClimateData/portwatch-monitor.html> (accessed 14 Dec 2026)
- **IMF4**: IMF PortWatch FAQs (not readable by script). <https://portwatch.imf.org/pages/faqs> (accessed 14 Dec 2026)
- **UN1**: UNCTAD, Review of Maritime Transport 2025, chapter IV. *read*. <https://unctad.org/system/files/official-document/rmt2025ch4_en.pdf> (accessed 14 Dec 2026)
- **UN2**: UNCTAD news, container ports: fastest, busiest and best connected (2019). *read* ⚠. <https://unctad.org/news/container-ports-fastest-busiest-and-best-connected> (accessed 14 Dec 2026)
- **UN3**: UNCTADstat, port calls data viewer (not readable by script). <https://unctadstat.unctad.org/datacentre/dataviewer/US.PortCalls> (accessed 14 Dec 2026)
- **WB1**: World Bank, Container Port Performance Index page. *read*. <https://www.worldbank.org/en/topic/transport/publication/cppi> (accessed 14 Dec 2026)
- **WB2**: World Bank and S&P Global, CPPI Methodology Note (10 Jun 2026). *read*. <https://thedocs.worldbank.org/en/doc/aac122f6df85534428d66a7b9af4b7f6-0400012026/original/CPPI-Methodology-Note.pdf> (accessed 14 Dec 2026)
- **ADB1**: Asian Development Bank, ARIC port traffic methodology. *read*. <https://aric.adb.org/database/porttraffic/methodology> (accessed 14 Dec 2026)
- **GPC1**: Global Port Congestion project, congestion method page. *read*. <https://globalportcongestion.github.io/blog/congestion.html> (accessed 14 Dec 2026)

**Free building blocks**
- **GFW1**: Global Fishing Watch technical documentation, anchorages, voyages and port visits. *search*. <https://globalfishingwatch.github.io/GFW_technical_documentation/files/anchorages-voyages-port-visits.html> (accessed 14 Dec 2026)
- **GFW2**: Global Fishing Watch, Vessel Viewer and APIs (2024). *search*. <https://globalfishingwatch.org/our-apis/assets/2024_Vessel_Viewer_and_APIs_behind_It.pdf> (accessed 14 Dec 2026)
- **DL1**: Datalastic pricing. *read*. <https://datalastic.com/pricing/> (accessed 14 Dec 2026)

**Internal**
- **PLAN**: project plan of record, [docs/PLAN.md](../PLAN.md) (10 Dec 2026). It is the source for the NOAA, Open Waters, Open-Meteo and Global Fishing Watch delay facts, and for the validation results and metric definitions.

<!-- Link definitions for the in-text citation tags (not rendered). -->

[KPA1]: https://www.kpler.com/blog/kpler-acquires-marinetraffic-and-fleetmon-for-maritime-sector-expansion
[KPA2]: https://kpler.com/blog/kpler-completes-acquisition-of-spire-maritime-strengthening-maritime-intelligence-capabilities
[CMA1]: https://www.gov.uk/cma-cases/kpler-slash-spire-global-merger-inquiry
[SP1]: https://www.kpler.com/spireMT/product
[SP2]: https://spire.com/?p=9266
[WWA]: https://ftvcapital.com/2025/ftv-capital-completes-acquisition-of-maritime-ai-leader-windward/
[XEA1]: https://www.freightwaves.com/news/xeneta-expands-into-global-carrier-performance-with-eesea-acquisition
[XEA2]: https://www.xeneta.com/news/xeneta-acquires-eesea
[OB3]: https://veson.com/news/oceanbolt-acquisition/
[P44b]: https://globenewswire.com/news-release/2021/03/16/2193384/0/en/project44-Launches-Port-Intel-a-Free-Port-Congestion-Reporting-Service.html
[KIEL]: https://www.hellenicshippingnews.com/container-ship-congestion-in-north-sea-increases-again-ifw-kiel/
[AIS1]: https://aisstream.io/
[KP1]: https://help.kpler.com/en/articles/4533779-congestion-methodology
[KP2]: https://kpler.com/blog/port-congestion-guide-measurement-causes-impact
[KP3]: https://www.kpler.com/solutions/fundamental-intelligence/container-intelligence
[KP4]: https://www.kpler.com/product/commodities/freight-analytics
[KP5]: https://www.kpler.com/solutions/derived-insights/port-call-trends
[KP6]: https://www.kpler.com/product/maritime/container-intelligence
[MT1]: https://servicedocs.marinetraffic.com/tag/Ports-Information
[MT2]: https://apis.io/plans/kpler/kpler-plans-pricing/
[MT3]: https://www.g2.com/products/marine-traffic/pricing
[WW1]: https://windward.ai/?p=8783
[WW2]: https://windward.ai/lp/maritime-ai-predicted-eta/
[LLI1]: https://image.info.lloydslistintelligence.com/Web/MaritimeInsightsIntelligenceLimited/%7B2105a127-39d7-4bf7-9345-4923f8d70ecb%7D_3_port_congestion_Screen_Reduced.pdf
[LLI2]: https://lloydslistintelligence.com/use-cases/fleet-optimisation
[SPG1]: https://www.spglobal.com/market-intelligence/en/news-insights/research/2026/06/container-port-performance-index-2025
[SPG2]: https://www.spglobal.com/market-intelligence/en/news-insights/research/2026/03/q4-2025-port-congestion-analysis-bigger-calls-tighter-margins-and-one-standout
[CL1]: https://www.hellenicshippingnews.com/clarksons-port-congestion-index-reaches-new-high/
[CL2]: https://www.xindemarinenews.com/uploads/soft/211025/61-211025091Q8.pdf
[CL3]: https://magazine.joc.com/january-5-2026/0358948001766181019/p6
[SO1]: https://www.thesignalgroup.com/newsroom/the-signal-ocean-platform-port-congestion
[SO2]: https://www.ajot.com/news/signal-ocean-gulf-congestion-rises-as-fujairah-takes-28-of-waiting-bulkers
[SO3]: https://www.thesignalgroup.com/newsroom/dry-bulk-and-tanker-analytics-for-smarter-vessel-tracking
[OB1]: https://help.veson.com/oceanbolt/congestion-methology
[OB2]: https://help.veson.com/oceanbolt/what-vessel-types-are-available-in-oceanbolt
[OB4]: https://veson.com/learn-port-congestion
[VX1]: https://www.vortexa.com/feature/port-congestion-data-analytics
[P44a]: https://www.project44.com/platform/tms/port-intel/
[P44c]: https://www.project44.com/port-intel
[PC1]: https://www.portcast.io/blog/understanding-key-port-congestion-metrics-a-guide-to-interpreting-port-congestion-data-in-real-time
[PC2]: https://www.portcast.io/blog/portcast-port-congestion-data-now-available-via-api-for-reliable-real-time-insights
[PC3]: https://www.portcast.io/global-port-congestion-tracker
[SH1]: https://shippeo.com/platform/multimodal-network/ports-terminals
[SH2]: https://www.shippeo.com/platform/products/ports-insights
[GC1]: https://www.gocomet.com/real-time-port-congestion/usa
[SG1]: https://blog.shipsgo.com/container-shipping-delays-causes-impacts-how-to-reduce-them-in-2026.md
[SG2]: https://shipsgo.com/ocean/ports
[VZ1]: https://www.vizionapi.com/global-trade-monitoring/tradeview-shipping-insights
[VZ2]: https://www.vizionapi.com/blog/port-congestion-2025-global-port-performance-data-and-container-dwell-trends
[SC1]: https://www.safecube.ai/resource/port-congestion-tool
[XE1]: https://help.xeneta.com/docs/port-congestion-map
[XE2]: https://www.xeneta.com/product/eesea
[LL1]: https://www.linerlytica.com/subscription/
[LL2]: https://www.linerlytica.com/about/
[LL3]: https://maritime-executive.com/article/port-congestion-sets-new-record-at-4-3m-teu-in-stranded-volume
[LL4]: https://gcaptain.com/port-congestion-ties-up-12-of-global-global-container-shipping-capacity/
[SI1]: https://www.sea-intelligence.com/services
[SI2]: https://sea-intelligence.com/press-room/394-tracking-true-vessel-delay
[SI3]: https://www.freshplaza.com/asia/article/9887399/global-shipping-schedule-reliability-improves-to-50-6-in-september/
[SI4]: https://mykn.kuehne-nagel.com/news/article/port-congestion-idles-17m-teu-as-landside
[DR1]: https://www.drewry.co.uk/maritime-research-products/ports-and-terminals-insight-annual-subscription
[DR2]: https://www.drewry.co.uk/AcuCustom/Sitename/DAM/032/Drewry_Container_Capacity_Insight_Product_Brochure_April_20261.pdf
[DR3]: https://www.drewry.co.uk/maritime-research-opinion-browser/port-congestion-is-getting-worse-in-container-shipping-who-is-responsible
[BC1]: https://beacon.com/resources/global-port-performance-2025-in-review
[BC2]: https://beacon.com/port-congestion
[BC3]: https://beacon.com/resources/container-port-congestion-june-2024
[FR1]: https://www.freightos.com/enterprise/terminal/pricing/
[KN1]: https://mykn.kuehne-nagel.com/news/article/container-vessels-locked-in-the-persian-gulf
[KN2]: https://mykn.kuehne-nagel.com/news/article/port-operational-updates-from-13-03-2026
[KN3]: https://www.ajot.com/news/new-kuehnenagel-sea-freight-disruption-indicator-points-to-persistent-supply-chain-challenges
[FX1]: https://www.flexport.com/indicators/ocean-timeliness-indicator/
[FX2]: https://www.flexport.com/blog/flexport-ocean-timeliness-indicator
[DS1]: https://www.descartes.com/resources/knowledge-center/global-shipping-report-April-2026-container-imports-ease
[DS2]: https://www.ajot.com/news/descartes-releases-november-global-shipping-report-u.s-container-imports-hit-record-volume-in-october
[PX1]: https://port-xchange.com/synchronizer/
[PX2]: https://port-xchange.com/
[PX3]: https://port-xchange.com/?p=713
[POLA1]: https://www.wabteccorp.com/digital-electronics/network-logistics/port-optimizer
[POLA2]: https://portoflosangeles.org/references/news_090320_Signal
[POLA3]: https://portoflosangeles.org/references/news_022421_controltower_launch
[POLA4]: https://portoflosangeles.org/business/supply-chain/ships
[POLB1]: https://polb.com/
[POLB2]: https://www.ajot.com/news/daily-vessel-report-now-on-port-of-long-beach-website
[MX1]: https://mxsocal.org/
[MX2]: https://mxsocal.org/assets/pdf/sample/R061HarborVesselTrafficUpdate.pdf
[BTS1]: https://data.bts.gov/d/y5ut-ibwt
[BTS2]: https://data.bts.gov/resource/y5ut-ibwt.json
[BTS3]: https://www.bts.gov/freight-indicators
[BTS4]: https://data.bts.gov/d/iiy2-kmkn
[BTS5]: https://data.bts.gov/d/nfsh-p62e
[BTS6]: https://www.bts.gov/data-spotlight/live-monitoring-tanker-vessel-calls-us-ports
[BTS7]: https://www.bts.gov/newsroom/2026-port-performance-freight-statistics-program-annual-report-congress
[BTS8]: https://www.bts.gov/sites/bts.dot.gov/files/2026-11/FLOW-Report-FY2026.pdf
[BTS9]: https://www.bts.gov/flow/faqs
[BTS10]: https://data.bts.gov/d/abu9-jbyq
[BTS11]: https://data.bts.gov/d/ari2-ub6a
[BTS12]: https://data.bts.gov/d/4kd6-2t87
[BTS13]: https://data.bts.gov/d/swpc-s5cu
[DOT1]: https://public-inspection.federalregister.gov/2026-03996.pdf
[MARAD1]: https://www.maritime.dot.gov/data-reports/ports
[IMF1]: https://worldbank.github.io/alternative-data-for-crisis/notebooks/disruptions-business-trade/maritime-port-activity.html
[IMF2]: https://www.imf.org/-/media/files/publications/wp/2025/english/wpiea2025093-print-pdf.pdf.md
[IMF3]: https://data-download.imf.org/ClimateData/portwatch-monitor.html
[IMF4]: https://portwatch.imf.org/pages/faqs
[UN1]: https://unctad.org/system/files/official-document/rmt2025ch4_en.pdf
[UN2]: https://unctad.org/news/container-ports-fastest-busiest-and-best-connected
[UN3]: https://unctadstat.unctad.org/datacentre/dataviewer/US.PortCalls
[WB1]: https://www.worldbank.org/en/topic/transport/publication/cppi
[WB2]: https://thedocs.worldbank.org/en/doc/aac122f6df85534428d66a7b9af4b7f6-0400012026/original/CPPI-Methodology-Note.pdf
[ADB1]: https://aric.adb.org/database/porttraffic/methodology
[GPC1]: https://globalportcongestion.github.io/blog/congestion.html
[GFW1]: https://globalfishingwatch.github.io/GFW_technical_documentation/files/anchorages-voyages-port-visits.html
[GFW2]: https://globalfishingwatch.org/our-apis/assets/2024_Vessel_Viewer_and_APIs_behind_It.pdf
[DL1]: https://datalastic.com/pricing/
[PLAN]: ../PLAN.md
