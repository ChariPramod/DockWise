# 02. Users and use cases: who needs US port-queue information, for what, and how

*Research note, 14 December 2026. This is input to the plan of record ([PLAN.md](../PLAN.md)), not a decision. All sources were accessed on 14 December 2026. The evidence labels are explained after the summary.*

## Executive summary

1. **There are two kinds of user.** Carriers, terminals and commodity traders need hourly, berth-level data that they already own or buy ([Kpler method](https://help.kpler.com/en/articles/4533779-congestion-methodology)). Small and mid-size importers, forwarders, truckers, public agencies, reporters and researchers piece the picture together from weekly government counts, single-port pages, vendor teasers and news (section 3).
2. **A waiting day is expensive.** In late 2026, charter hire runs from \$17,298 a day for a 1,100 TEU container ship to \$71,556 for a 6,500 TEU one ([New ConTex wk 40](https://www.hellenicshippingnews.com/wp-content/uploads/2026/10/New-Contex-Commentary-2026-week-40.pdf)). Bulkers earn \$18,838–42,798 a day ([Baltic via ShipUniverse](https://www.shipuniverse.com/?p=27832)). With Hormuz effectively closed, VLCCs earned \$103,500 a day in Q1 2026 and had booked \$181,700 for Q2 ([Frontline Q1 2026](https://finance.yahoo.com/markets/stocks/articles/frontline-fro-q1-2026-earnings-155604564.html)).
3. **Cargo and invoices add to the cost.** Each day of delay is worth 0.6–2.3% of the value of the goods ([Hummels & Schaur · summary · old](https://www.nber.org/papers/w17758)). Nine carriers collected about \$15.4 billion in detention and demurrage between April 2020 and March 2025 ([FMC D&D page](https://www.fmc.gov/detention-and-demurrage/)).
4. **The billing rules reward documented delays (inference).** The FMC's 2024 rule gives billed parties at least 30 days to dispute an invoice ([FMC 2024 rule · old](https://www.fmc.gov/fmc-publishes-final-rule-on-detention-and-demurrage-billing-practices/)). Its "properly issued invoices" section was removed in December 2025 after a court ruling ([FMC 2025 rule](https://public-inspection.federalregister.gov/2025-23920.pdf)).
5. **Waiting burns fuel and pollutes the air.** The 2021 San Pedro Bay queue added about 20 t/day of NOx, about a fifth of the cut the region needs to meet the ozone standard ([CARB 2021 · old](https://ww2.arb.ca.gov/sites/default/files/2021-11/SPBP_Congestion_Anchorage_Emissions_Final.pdf)). Just-in-time arrival could save about 10% of fuel for container ships and bulkers, and up to 25% for chemical tankers ([UCL via Maritime Executive · old](https://maritime-executive.com/article/study-just-in-time-arrival-could-improve-fuel-efficiency-10-25-percent)).
6. **The 2021-22 LA-LB queue has no public all-in cost.** It reached 96 container ships on 3 Dec 2021 under the new count ([FreightWaves Dec 2021 · old](https://www.freightwaves.com/news/its-official-96-container-ships-are-waiting-to-dock-at-socal-ports)). Only partial costs are public, such as \$2.1 billion of lost California farm exports ([UConn · summary · old](https://today.uconn.edu/?p=180438)).
7. **What visibility saves is measured mainly in fuel.** After LA-LB moved to a queue ordered by calculated arrival time, CO2 per voyage fell 24% in 2022. Not all of that fall is due to the queue. Advance sight of inbound ships grew from 2–4 days to as much as 16 ([Rhodes 2025](https://doi.org/10.1016/j.marpolbul.2025.118151)). I found no independent dollar figure for what visibility saves shippers.
8. **US queues are short right now.** In the week of 7 Dec 2026, 12 container ships were awaiting berth nationally. The bottleneck is in yards and on rail: 29.7% of Los Angeles import containers had dwelled 9 days or more ([FreightWaves 9 Dec 2026](https://freightwaves.com/news/port-of-los-angeles-container-dwell-hits-29-7-at-9-days-as-rail-backlog-builds)). A queue tool must be useful in quiet times and must say what it cannot see.
9. **Five complaints recur.** Counts change definition, as at LA-LB in November 2021. Ships wait beyond the range of shore AIS receivers. Data arrive months late: in February 2023 CARB still had no AIS for the second half of 2022 ([CARB 2023 · old](https://ww2.arb.ca.gov/sites/default/files/2023-02/SPBP_Freight_Congestion_Emissions_Feb2023_ADA.pdf)). Vendor methods are partly undisclosed. ETAs are poor: 8.43% are missing and the mean error is 15.4 h ([Tradlinx ETA · vendor](https://www.tradlinx.com/blog/posts/carrier-eta-missing-1-in-12-ocean-shipments)). I found no public forum posts.
10. **Target three groups first.** They are small and mid-size importers with their forwarders and NVOCCs; journalists, researchers and public agencies; and macro and independent commodity analysts. Give them:
    - daily per-port queues and waiting-time distributions, compared with normal;
    - freshness and coverage flags, and a public methods and validation page;
    - open CSV and API access;
    - forecasts only where they beat persistence;
    - alerts that fire when arrivals stop, as well as when queues grow.

## How to read the evidence labels

Every factual claim links to its source. The link text says how far I checked it.

| In the link text | Meaning |
|---|---|
| source name only | I opened and read the source myself |
| `summary` | I saw only a search engine's summary of the page. The site refused automated access, or I did not open it. BTS, USDOT, USDA and some news sites returned HTTP 403. Treat these as unverified |
| `via X` | I read X, which relays another party's data or statement |
| `old` | About two years old or older (before about January 2025), so possibly outdated |
| `vendor` | The source sells a product related to the claim |

Other markers:

- **(inference)** marks my own reasoning from the cited evidence.
- **(arithmetic)** marks my own calculation from cited inputs.
- "Not public" means I looked and found no public figure.
- [PLAN.md](../PLAN.md) is cited for this project's own measurements.

## Persona overview

The latency, horizon and format columns are inferred from each persona's decisions and the examples in section 1, unless a source states them. The budget column gives published prices, or "not public".

| Persona | Decisions | Metrics they need | Latency | Horizon | Format | Budget signal |
|---|---|---|---|---|---|---|
| Beneficial cargo owners, shippers, retailers | Port and coast routing; order timing and buffer stock; drayage and warehouse labor; chartering or expediting; free-time planning | Expected wait in days, with a range; queue against normal; trend; berth estimate for a named vessel | Daily | 1–14 days for cargo at sea; weeks to months for routing (history, not forecasts) | Alerts and weekly digest; API into a TMS for large shippers | Enterprise visibility: not public. Price points \$12–1,399 a year ([VesselFinder](https://www.vesselfinder.com/get-premium)) and \$2,340 a year ([Drewry CCI 2026](https://www.drewry.co.uk/AcuCustom/Sitename/DAM/032/Drewry_Container_Capacity_Insight_Product_Brochure_April_20261.pdf)) |
| Forwarders, NVOCCs, 3PLs | Routing advice; space, drayage and transload booking; D&D billing and disputes; customer advisories | Wait and queue by port and terminal; TEU-days waiting; schedule reliability; dwell | Daily; advisories weekly | 1–14 days | API into their own portal; forwardable digest; embeddable charts | Big firms build their own ([K+N indicator via AJOT · summary · old](https://www.ajot.com/news/new-kuehnenagel-sea-freight-disruption-indicator-points-to-persistent-supply-chain-challenges)); reports cost €2,200–2,600 a year each ([Sea-Intelligence services](https://www.sea-intelligence.com/services)) |
| Ocean carriers | Speed and just-in-time arrival; port omission and rotation; schedule recovery; waiting terms in charters | Berth wait hours by terminal; berth windows; queue position; fuel and CO2 | Hourly | 3–16 days | Terminal EDI and API; port-call platforms | Enterprise; not public |
| Terminal operators, port authorities | Berth plans; anchorage assignment and safety; labor shifts; pop-up yards; dwell fees; capital plans; public reporting | Ships at anchor by type; berth occupancy; time at berth; arrivals forecast; peer benchmarks | Real time for operations; weekly to annual for reporting | Days to 3 weeks; months for planning | Own systems; public dashboards; annual reports | Fund their own platforms; cost not public |
| Drayage, trucking, rail | Drivers and chassis; appointments; pricing; train planning | Ships arriving per day by terminal; ships at berth; dwell by mode; turn times | Daily to intraday | 1–7 days | Text or email alerts; mobile page | Thin margins ([Transport Topics 2026](https://www.ttnews.com/articles/ports-may-2026)); a self-serve data product at \$24.99 a month exists ([SONAR Quick Rates](https://www.freightwaves.com/news/sonar-launches-self-serve-quick-rates-freight-intelligence-without-the-sales-call)) |
| Commodity traders and analysts | Trade timing; freight fixing; export estimates; laytime and demurrage claims | Waiting ships by size class and terminal; waiting days; loadings | Hourly for traders; daily to weekly for analysts | Days to weeks | API, spreadsheets, trading terminals | Enterprise, not public ([PLAN.md](../PLAN.md)); the USDA weekly report is free ([USDA GTR Nov 2026 · summary](https://www.ams.usda.gov/sites/default/files/media/GTR11192026.pdf)) |
| Marine insurers, financiers | Accumulation limits; delay terms; underwriting; earnings assumptions | Vessel-days at anchor and how concentrated they are; durations; weather; value at risk (not in AIS) | Daily to weekly | Weeks to a season | Feeds into exposure models; reports | Not public |
| Macro and financial analysts | Nowcasting trade and supply pressure; inflation; sector research | Long, consistent series of queues, waits and calls, with vintages | Weekly or better | Nowcast to 3 months | CSV and API with revision history | Free baselines exist ([IMF WP 26/99](https://www.imf.org/en/publications/wp/issues/2026/05/19/nowcasting-country-level-trade-estimates-using-imf-portwatch-576176)); institutional spending not public |
| Government: USDOT and FLOW, BTS, MARAD, FMC, task forces, CARB, USDA, ports | Crisis response; regulation; grants; air quality; anchorage safety; official statistics | Ships awaiting berth; time at berth; dwell; emissions at anchor | Weekly; daily in a crisis | Nowcast to weeks; annual reports | Public dashboards, data.gov, reports to Congress; FLOW API for members only | Their own collection and purchases ([MARAD ports · summary](https://www.maritime.dot.gov/data-reports/ports)); amounts not public |
| Journalists, researchers | What to report; research design | Counts against history; waits; emissions; effects of events | Daily during events | Now, and "when will it clear?" | Charts, CSV, a methods page, Q&A | Near zero; rely on free or donated data ([Rhodes 2025](https://doi.org/10.1016/j.marpolbul.2025.118151)) |

## 1. Personas: decisions, metrics and needs (question 1)

### 1.1 Beneficial cargo owners, shippers and retailers

**Decisions**

- **Port and coast routing.** In 2021-22 importers moved Asian cargo away from the West Coast.
  - Flexport data reported by Bloomberg put East and Gulf Coast ports at 44% of Asian imports by mid-2022 and the West Coast at 56%. The article compares this with about 75% for the West Coast earlier.
  - Newell Brands aimed to bring 50% of its imports through the East Coast and was spending \$100 million on warehouses.
  - Now Foods paid about 30% more to route through Charleston ([Bloomberg via gCaptain · old](https://gcaptain.com/east-and-gulf-coast-ports-gain-as-retailers-rewire-shipping-routes/)).
- **Chartering and expediting.** Walmart, Home Depot, Costco, Target and Dollar Tree chartered small ships of about 1,000 containers, at nearly twice the cost per container. Walmart used the port of Mobile. Some of the chartered ships still waited two weeks or more ([WSJ via NACS · old](https://www.convenience.org/Stay-Current/News/2021/Oct/12/3-US-Retail-Charter-Vessel-Skirt-Delays_Operations)).
- **Landside commitments.** In October 2021 several companies committed to more night and weekend moves at LA-LB, together "over 3,500 additional containers per week" ([White House Oct 2021 · old](https://bidenwhitehouse.archives.gov/briefing-room/statements-releases/2021/10/13/fact-sheet-biden-administration-efforts-to-address-bottlenecks-at-ports-of-los-angeles-and-long-beach-moving-goods-from-ship-to-shelf)):
  - Walmart, up to 50% more throughput;
  - UPS, up to 20% more containers;
  - Samsung, about 60% more over 90 days;
  - Home Depot, up to 10% more a week;
  - Target, a 10% higher night share.
- **Buffer stock, order timing, delivery promises and free-time planning.** These follow from the expected arrival delay **(inference)**. No public source quantifies how importers use queue data for them.
- **Survey evidence.** The only shipper survey on congestion response I found dates from the 2014-15 West Coast labor dispute. Of more than 400 shippers and about 200 logistics providers, over 40% planned to shift volume from West Coast to East Coast ports ([American Shipper · old](https://www.freightwaves.com/news/shippers-and-bcos-divert-cargo-to-avoid-west-coast-port-congestion)).

**Metrics**

- Expected wait at the discharge port, in days, with a range.
- The queue compared with normal, and whether it is building or clearing.
- A berth estimate for a named vessel.
- Landside dwell, which AIS cannot see. Kpler calls 3–5 days of container dwell normal and 7–10 days or more congested ([Kpler guide](https://kpler.com/blog/port-congestion-guide-measurement-causes-impact)).

**Latency.** Daily **(inference)**.

**Horizon**

- 1–14 days for cargo already at sea. The LA-LB queue system gave sight of inbound ships up to 16 days out ([Rhodes 2025](https://doi.org/10.1016/j.marpolbul.2025.118151)).
- Routing choices are made weeks to months ahead. History and seasonality help more there than a forecast **(inference)**.

**Accuracy tolerance.** Not public as a stated requirement. The benchmark is the carrier ETA that importers plan with today, and it is poor:

- In 508,055 shipments, 8.43% had no carrier ETA and the mean absolute error was 15.4 h.
- 4.99% missed by 48 h or more, with an average miss of 90 h ([Tradlinx ETA · vendor](https://www.tradlinx.com/blog/posts/carrier-eta-missing-1-in-12-ocean-shipments); [DC Velocity 2026](https://www.dcvelocity.com/transportation/maritime-ocean/study-ocean-carrier-etas-are-often-inaccurate-or-missing-completely)).
- Beacon reports that only 13.9% of 2025 ocean ETAs were within 12 h ([Beacon · summary · vendor](https://www.beacon.com/resources/how-accurate-were-etas-in-2025-for-ocean-freight)).

**Inference:** a port-level waiting estimate that is good to about a day, with an honest range, would add value.

**Format**

- Small importers: alerts and a short weekly digest.
- Large importers: API feeds. The FMC's data work reports about 180 million shipper-carrier API track-and-trace calls, against none in 2022 ([FreightWaves FMC data · summary](https://www.freightwaves.com/news/fmc-building-case-for-new-container-data-sharing-rules); [FMC MTDS · summary · old](https://www.fmc.gov/wp-content/uploads/2024/12/Final-Recommendations-on-the-MTDS-Requirements.pdf)).

**Budget.** No public figure exists for what importers will pay for congestion data. Published price points:

- VesselFinder costs \$12–1,399 a year. ETA prediction comes only with the \$1,399 tier ([VesselFinder](https://www.vesselfinder.com/get-premium)).
- Drewry Container Capacity Insight costs \$2,340 a year. It includes port congestion and average waiting time for about 200 ports ([Drewry CCI 2026](https://www.drewry.co.uk/AcuCustom/Sitename/DAM/032/Drewry_Container_Capacity_Insight_Product_Brochure_April_20261.pdf)).
- FreightWaves SONAR sells trucking data:
  - Quick Rates costs \$24.99 a month ([SONAR Quick Rates](https://www.freightwaves.com/news/sonar-launches-self-serve-quick-rates-freight-intelligence-without-the-sales-call));
  - the supply-chain intelligence base package costs \$30,000 a year ([SONAR SCI · old](https://knowledge.gosonar.com/wp-content/uploads/2025/01/SCI-Service-Packages.pdf)).
- Enterprise visibility platforms: prices not public.

### 1.2 Freight forwarders, NVOCCs and 3PLs

**Decisions**

- **Advising customers and publishing advisories.**
  - K+N publishes weekly port operational updates ([K+N port updates · summary](https://mykn.kuehne-nagel.com/news/article/port-operational-updates-from-25-08-2026)).
  - C.H. Robinson's November 2026 drayage update explains how bunched vessel arrivals concentrate demand for trucks, chassis and appointments. It reports September import dwell at LA-LB of 7.19 days for containers going by rail, against 3.18 days for those going by truck, and a chassis shortage at Savannah ([C.H. Robinson Nov 2026](https://www.chrobinson.com/en-gb/resources/insights-and-advisories/north-america-freight-insights/nov-2026-freight-market-update/drayage/)).
- **Booking space, drayage and transloading, and deciding where to split cargo** **(inference)**.
- **Detention and demurrage.** Carriers bill NVOCCs, and NVOCCs bill their customers. Under the 2024 rule, NVOCCs must invoice within 30 days of receiving the carrier's invoice ([FMC 2024 rule · old](https://www.fmc.gov/fmc-publishes-final-rule-on-detention-and-demurrage-billing-practices/)).
- **Building indicators that also market their services.**
  - K+N's Sea Explorer counts TEU-days of container capacity waiting at the top 45 ports. At launch it showed 11.6 million TEU-days and 612 ships. It requires registration ([K+N indicator via AJOT · summary · old](https://www.ajot.com/news/new-kuehnenagel-sea-freight-disruption-indicator-points-to-persistent-supply-chain-challenges)).
  - C.H. Robinson's October 2026 Edge Report estimated that about 12% of global container capacity was absorbed by port congestion, the highest level in four years. East Asia, Northern Europe and the Indian Subcontinent were worst hit ([C.H. Robinson via gCaptain](https://gcaptain.com/port-congestion-ties-up-12-of-global-global-container-shipping-capacity/)).

**Metrics**

- Queue and wait by port and terminal.
- TEU-days waiting.
- Schedule reliability. Sea-Intelligence put global on-time performance at 62.8% in December 2025 ([Sea-Intelligence via FreshPlaza · summary](https://www.freshplaza.com/north-america/article/9805174/global-liner-schedule-reliability-slips-to-62-8-in-december-2025/)).
- Container dwell.
- Berth estimates per vessel.

**Latency.** Daily for operations and weekly for advisories, matching the cadence of the advisories above.

**Horizon.** 1–14 days.

**Accuracy tolerance.** Not public. **Inference:** they pass numbers on to customers, so stable definitions and stated uncertainty matter as much as precision.

**Format**

- API into their own portals, a weekly digest they can forward, and charts they can embed.
- A December 2026 vendor release aimed at "shippers and freight forwarders" shows the trend. It separated time at anchorage from time at berth for 684 ports, container ships only, and delivered it to existing API customers ([Tradlinx release · vendor](https://www.uniindia.com/business-wire-india/tradlinx-separates-anchorage-from-berth-to-help-shippers-act-on-port-delays-102918/262598)).

**Budget**

- Large forwarders build their own tools (above).
- Smaller ones buy reports, licensed company-wide ([Sea-Intelligence services](https://www.sea-intelligence.com/services)):
  - Sea-Intelligence's Global Liner Performance, from €2,400 a year;
  - Sunday Spotlight, €2,200 a year;
  - Trade Capacity Outlook, €2,600 a year.

### 1.3 Ocean carriers

**Decisions**

- **Speed and arrival time.** After LA-LB moved to a queue ordered by calculated arrival time, average arrival speed fell from 18.6 knots to 15.9 in 2022, and was 17.6 in 2023 ([Rhodes 2025](https://doi.org/10.1016/j.marpolbul.2025.118151)).
- **Port rotation.** In October 2021, with 23 ships at anchor off Savannah, Hapag-Lloyd's AL3 service dropped Savannah for Jacksonville. CMA CGM moved its call to Charleston, citing "severe congestion in this port (8-10 days)" ([Maritime Executive 2021 · old](https://maritime-executive.com/article/port-congestion-prompts-hapag-and-cma-cgm-to-drop-savannah-port-calls)).
- **Contract terms on waiting.**
  - BIMCO publishes a Just-in-Time Arrival Clause (2021) and a Virtual Arrival Clause (2013) ([BIMCO JIT 2021 · summary · old](https://www.bimco.org/contractual-affairs/bimco-clauses/current-clauses/just-in-time-arrival-clause-for-voyage-charter-parties-2021/)).
  - BIMCO's August 2026 draft on a "virtual" notice of readiness (NOR) notes that a valid NOR normally requires physical arrival, which works against digital queues. The draft adds sharing of fuel savings ([BIMCO 2026](https://www.bimco.org/news-insights/bimco-news/2026/08/21-virtual-nor/)).

**Metrics**

- Berth wait hours by terminal. Hapag-Lloyd publishes weekly terminal waits, for example up to 12 h at APM Pier 400 in week 36 of 2026 ([Watchdesk · summary](https://buttondown.com/watchdesk/archive/triple-14-ports-2026-09-14/)).
- Berth windows, queue position, and fuel and CO2 per voyage.

**Latency.** Hourly or real time.

**Horizon.** 3–16 days. Ships typically give ports 72–96 h of advance notice, and the LA-LB system extended sight of inbound ships to as much as 16 days ([Rhodes 2025](https://doi.org/10.1016/j.marpolbul.2025.118151)).

**Accuracy tolerance.** Hours. Kpler treats berth waits of 6–12 h at major hubs as efficient, and waits of several days as significant ([Kpler guide](https://kpler.com/blog/port-congestion-guide-measurement-causes-impact)).

**Format.** Direct links with terminals, and port-call platforms. PortXchange says it connects ">50 parties" and has handled "over 100.000 port calls" ([PortXchange · vendor](https://port-xchange.com/shipping-decarbonization/)).

**Budget.** High; not public.

**Fit for this project.** Low **(inference)**. Carriers hold earlier and better data on their own ships. A public series is useful to them mainly as a neutral benchmark.

### 1.4 Terminal operators and port authorities

**Decisions**

- **Queue and anchorage management.** From 16 November 2021, the Marine Exchange of Southern California, the Pacific Merchant Shipping Association and the Pacific Maritime Association ran a new queue at LA-LB. About 92 vessels were then anchored or awaiting a berth. The scheme worked as follows ([MX SoCal 2021 · old](https://mxsocal.org/assets/pdf/web-container-vessel-queuing-release-final-and-executive-summary.pdf)):
  - A ship's place in line was set by its departure time from its last port of call.
  - Ships waited about 150 miles off the coast until a berth was within about 72 hours. Before, a ship joined the queue when it crossed a 20 nm line.
  - The target was 25–35 ships at anchor, with anchorages 40–60% full, within 4–6 weeks.
  - Participation was voluntary.

  The system was extended to Oakland in January 2022 ([gCaptain Oakland · summary · old](https://gcaptain.com/los-angeles-and-long-beach-ship-queuing-process-expanded-to-oakland)).
- **Anchorage safety.** The NTSB investigated the October 2021 pipeline release off Huntington Beach ([NTSB · old](https://www.ntsb.gov/investigations/Pages/DCA22FM001.aspx)):
  - About 588 barrels were released, and damage including clean-up came to about \$160 million.
  - The container ships *MSC Danit* and *Beijing* had dragged anchor in high winds on 25 January 2021.
  - The probable cause included "the proximity of established anchorage positions to the pipeline".
  - The NTSB recommended restructuring the anchorages and adding Marine Exchange alarms for anchored ships that encroach on pipelines.

  **Inference:** CARB's charts show anchorage use already elevated in January 2021. The NTSB page does not link the incident to the queue.
- **Labor, space and fees.**
  - The Port of Los Angeles added night and weekend shifts that "nearly doubled the hours" ([White House Oct 2021 · old](https://bidenwhitehouse.archives.gov/briefing-room/statements-releases/2021/10/13/fact-sheet-biden-administration-efforts-to-address-bottlenecks-at-ports-of-los-angeles-and-long-beach-moving-goods-from-ship-to-shelf)).
  - Savannah received more than \$8 million for five pop-up yards able to handle over 500,000 containers a year ([White House Nov 2021 · old](https://bidenwhitehouse.archives.gov/briefing-room/blog/2021/11/10/recent-progress-and-actions-on-port-congestion)).
  - LA and Long Beach announced a fee on long-dwelling containers on 25 October 2021, postponed it repeatedly and never collected it. Meanwhile aging cargo fell 33% ([Port of LA dwell fee · summary · old](https://portoflosangeles.org/references/2022-news-releases/news_082622_dwell_fee); [FreightWaves dwell fee · summary · old](https://www.freightwaves.com/news/la-long-beach-ports-delay-excess-container-dwell-fees-until-nov-29)).
- **Performance reporting.**
  - The Georgia Ports Authority's website reported vessels at anchor: about 40 in mid-2022 and 17 by 13 December 2022 ([GPB 2022 · summary · old](https://www.gpb.org/news/2022/07/26/savannah-port-breaks-cargo-records-amid-import-surge); [FreightWaves Savannah · summary · old](https://www.freightwaves.com/news/port-of-savannah-clearing-record-volumes-despite-vessel-backlog)).
  - The World Bank's 2021 Container Port Performance Index ranked Los Angeles and Long Beach last of 370 ports ([FreightWaves CPPI · summary · old](https://www.freightwaves.com/news/southern-california-ports-rank-dead-last-on-global-efficiency-index?p=432361); [World Bank CPPI · summary](https://www.worldbank.org/en/topic/transport/publication/cppi)).

**Metrics**

- Ships at anchor by type, berth occupancy, time at berth and wait before berth.
- Arrivals forecasts. The Port of LA's Port Optimizer forecasts arrivals about three weeks out, updated daily, and its Horizon tool looks up to six months ahead. A pilot reportedly saw ships two weeks out instead of two days ([Port of LA Horizon · summary · old](https://portoflosangeles.org/references/news_071921_ct_horizon); [Wabtec · summary · vendor](https://www.wabteccorp.com/digital-electronics/network-logistics/port-optimizer)).

**Latency**

- Real time for operations, because ports hold the ground truth.
- Weekly to annual for reporting. BTS reports port performance to Congress every year ([BTS PPFS 2026 · summary](https://www.bts.gov/newsroom/2026-port-performance-freight-statistics-program-annual-report-congress)).

**Horizon.** Days to three weeks for operations; months for planning.

**Accuracy tolerance.** Exact for their own port. For comparisons between ports, they need definitions they accept **(inference)**.

**Format.** Their own systems, public pages and annual reports.

**Budget.** Ports fund their own platforms. The sources reviewed give no costs.

**Fit for this project.** Medium **(inference)**. It suits smaller ports without dashboards, and any port that wants a neutral benchmark with a transparent method.

### 1.5 Drayage, trucking and rail

**Decisions.** Truckers allocate drivers and chassis, book terminal appointments, decide whether to take loads at congested terminals, and set prices. Railroads plan trains and cars.

**Evidence**

- C.H. Robinson (November 2026) explains how bunched vessel arrivals concentrate demand for trucks, chassis and appointments. In September at LA-LB, containers going by rail dwelled 7.19 days, against 3.18 for those going by truck ([C.H. Robinson Nov 2026](https://www.chrobinson.com/en-gb/resources/insights-and-advisories/north-america-freight-insights/nov-2026-freight-market-update/drayage/)).
- As of 4 December 2026 ([FreightWaves 9 Dec 2026](https://freightwaves.com/news/port-of-los-angeles-container-dwell-hits-29-7-at-9-days-as-rail-backlog-builds)):
  - 13,294 of 44,686 import containers at Los Angeles (29.7%) had dwelled 9 days or more;
  - so had 42.3% of the 18,199 boxes waiting for on-dock rail;
  - the article says: "Bottlenecks are shifting from the water to the yard and the train".
- NRF's Global Port Tracker put September 2026 US imports at 2.37 million TEU, up 12.6% year on year. It described West Coast cargo "sitting for extended periods before being transferred to rail cars" ([FashionUnited Nov 2026](https://fashionunited.com/news/retail/us-ports-face-congestion-as-extended-retail-import-peak-winds-down/2026110975659)).
- July 2026 reporting ([Transport Topics 2026](https://www.ttnews.com/articles/ports-may-2026)):
  - The Harbor Trucking Association described a "freight recession".
  - The drayage firm IMC reported 2.5 hours per gate move and waits of 1.5 days or more for appointments.
  - The association added: "what the ports don't report is what goes on dock…".
- The FMC's data work found that container pickup and return information was hard to get, and that trucks were turned away because of bad information ([FMC MTDS · summary · old](https://www.fmc.gov/wp-content/uploads/2024/12/Final-Recommendations-on-the-MTDS-Requirements.pdf); [FreightWaves FMC data · summary](https://www.freightwaves.com/news/fmc-building-case-for-new-container-data-sharing-rules)).

**Metrics.** Ships arriving per day by terminal (the bunching), ships at berth, container dwell by mode, appointment availability and turn times.

**Latency.** Daily, ideally intraday.

**Horizon.** 1–7 days.

**Accuracy tolerance.** Not public. **Inference:** day-level bunching of arrivals is what they act on.

**Format.** Text or email alerts and a page that works on a phone.

**Budget.** Low, because margins are thin. A self-serve data product exists at \$24.99 a month ([SONAR Quick Rates](https://www.freightwaves.com/news/sonar-launches-self-serve-quick-rates-freight-intelligence-without-the-sales-call)).

**Fit for this project.** Medium to low. For truckers the vessel queue is only a leading indicator. What actually limits them (yard, rail, chassis, appointments) is invisible in AIS.

### 1.6 Commodity traders and analysts

**Decisions.** Timing trades and freight fixtures, estimating export volumes, and claiming laytime and demurrage under voyage charters.

**Why tanker queues are a market signal: 2026**

- The Strait of Hormuz effectively closed at the end of February, and tankers headed for the US Gulf.
- March 2026 was the busiest month in Corpus Christi's history, with 50–60 VLCCs heading to US ports ([HSN crude · summary](https://www.hellenicshippingnews.com/u-s-crude-oil-exports-surge-to-record-as-tankers-flock-to-gulf-coast-during-iran-war/)).
- By late November, Gulf Coast crude exports had fallen to 2.6 MMb/d, with Corpus Christi at a four-year low ([RBN Nov 2026 · summary](https://rbnenergy.com/my-content/reports/market-reports/crude-voyager/weekly-2026-11-24)).
- A Texas port executive said that in one week "not a single VLCC" entered the Gulf ([BGOV · summary](https://news.bgov.com/texas-brief/supertanker-squeeze-crimping-us-oil-exports-texas-port-ceo-says)).

**Agricultural shippers and analysts.** USDA's weekly Grain Transportation Report counts ocean grain vessels loaded in the Gulf, and those due to load in the next 10 days.

- 27 were loaded in the week ending 12 November 2026 ([USDA GTR Nov 2026 · summary](https://www.ams.usda.gov/sites/default/files/media/GTR11192026.pdf)).
- 30 were expected over the 10 days from 7 August 2026, 9% fewer than a year earlier ([USDA GTR Aug 2026 · summary](https://www.ams.usda.gov/sites/default/files/media/GTR08132026.pdf)).

This is the only public series on bulk vessels I found, and it counts loadings, not waiting.

**Metrics.** Waiting ships by size class, commodity and terminal; waiting days; loading rates. Kpler's method shows what professional users get ([Kpler method](https://help.kpler.com/en/articles/4533779-congestion-methodology)):

- It maps waiting zones from history and starts the clock when a ship enters a zone.
- It counts a ship as waiting only when its next port call is known.
- It refreshes hourly, warns of false positives from berth operations, and does not disclose some criteria.

**Latency.** Hourly for traders; daily to weekly for analysts and agricultural shippers.

**Horizon.** Days to weeks.

**Accuracy tolerance.** High for trading: at the level of the ship and the terminal. The exact tolerance is not public.

**Format.** API, spreadsheet add-ins and trading terminals.

**Budget.** High.

- Kpler and Spire prices are not public. This project set them aside for enterprise pricing ([PLAN.md](../PLAN.md)).
- MarineTraffic user plans are listed at £10–100 per user per month. API prices are not public ([G2 MarineTraffic · summary](https://g2.com/products/kpler-marinetraffic/pricing)).
- The stakes justify the spend. Frontline's VLCCs earned \$103,500 a day in Q1 2026 and had 82% of Q2 days booked at \$181,700 ([Frontline Q1 2026](https://finance.yahoo.com/markets/stocks/articles/frontline-fro-q1-2026-earnings-155604564.html)).

**Fit for this project**

- Low for trading desks, which buy global, hourly, terminal-level data.
- Medium for independent analysts, agricultural shippers and reporters who want a free history of US tanker and bulk queues **(inference)**.
- This is where the project stands out: the official BTS series counts container ships only.

### 1.7 Marine insurers and financiers

**Decisions**

- Accumulation limits for value concentrated at one port or anchorage.
- Delay terms and underwriting.
- Hull and P&I claims, such as anchor dragging (section 1.4).
- For lenders and investors, assumptions about vessel earnings.

**Evidence**

- In 2021 underwriters said they were "uncomfortable with a lot of risk at one spot". They pointed to "aggregation of risk" and noted that "the marine market doesn't insure pure delays". Large port losses cited include Tianjin (about \$4 billion), Beirut (\$1.1 billion) and Sandy (over \$3 billion) ([Business Insurance 2021 · old](https://www.businessinsurance.com/port-logjams-exacerbate-supply-chain-risks/)).
- A March 2026 article, by an author from a cargo-risk vendor, says cargo now sits at risk for two to three times the normal period ([ANZIIF 2026 · vendor](https://anziif.com/professional-development/articles/2026/03/global-port-congestion-crisis-implications-for-marine-cargo-insurance)):
  - it recommends "dynamic accumulation controls that account for extended port dwell times";
  - it recommends delay-related limits of 7–14 or 21 days;
  - both require routing data.
- Allianz counted about 300 freighters waiting outside ports in June 2021 and said waits had more than doubled since 2019 ([Allianz 2021 · summary · old](https://commercial.allianz.com/news-and-insights/expert-risk-articles/shipping-safety-21-supply-chain.html)).
- AM Best: "cargo sitting idle is cargo at risk" ([AM Best · summary · old](https://news.ambest.com/articlecontent.aspx?refnum=314271)).

**Metrics.** Vessel-days at anchor and how concentrated they are by location, the distribution of durations, and weather exposure. Value at risk needs cargo values, which AIS does not carry.

**Latency.** Daily to weekly; monthly for portfolio reviews **(inference)**.

**Horizon.** Weeks to a season, such as the hurricane season **(inference)**.

**Format.** Feeds into exposure models, plus reports.

**Budget.** Not public.

**Fit for this project.** Low to medium. The project can supply vessel-days at anchor by place and ship class, but not value exposure.

### 1.8 Macro and financial analysts nowcasting trade

**Decisions.** Nowcasting imports, exports and supply pressure before official statistics appear. Analyzing inflation. Researching ports, shipping lines and retailers.

**Evidence**

- **The NY Fed's Global Supply Chain Pressure Index** combines shipping-cost indices (Baltic Dry, Harpex), BLS airfreight prices and PMI components. It has no input for port queues ([NY Fed GSCPI · summary · old](https://libertystreeteconomics.newyorkfed.org/2022/01/a-new-barometer-of-global-supply-chain-pressures)).
- **IMF PortWatch.**
  - Launched with Oxford in November 2023, it estimates port calls and trade volumes from AIS ([IMF PortWatch launch · summary · old](https://imf.org/en/News/Articles/2023/11/13/pr23390-imf-university-oxford-launch-portwatch-platform-monitor-simulate-trade-disruptions)).
  - A World Bank notebook describes daily data for 1,648 ports ([World Bank PortWatch notebook · summary](https://worldbank.github.io/alternative-data-for-crisis/notebooks/disruptions-business-trade/maritime-port-activity.html)).
  - An IMF paper of May 2026 produces monthly trade nowcasts by country within 7 working days. They "perform well compared to the official statistics", and were validated for Brazil, Jamaica, Japan, Samoa and the United States ([IMF WP 26/99](https://www.imf.org/en/publications/wp/issues/2026/05/19/nowcasting-country-level-trade-estimates-using-imf-portwatch-576176)). See also [IMF WP 25/93 · summary](https://www.imf.org/en/publications/wp/issues/2025/05/16/nowcasting-global-trade-from-space-566957).
- **The Kiel Trade Indicator** uses ship-position data for about 75 countries, twice a month, up to two months ahead of official data. It is being revised ([Kiel Trade Indicator · summary](https://ifw-kiel.de/index.php?id=10)).
- **Research builds congestion measures from AIS:**
  - a high-frequency congestion index for 2017–2023 ([CESifo 10930 · summary](https://www.cesifo.org/DocDL/cesifo1_wp10930.pdf));
  - estimates that congestion shifts time in port by up to about 50 hours ([Zhang 2024 · summary · old](https://ideas.repec.org/a/taf/marpmg/v51y2024i5p669-697.html));
  - an anchorage-based method for port traffic ([ADB-KMI · summary](https://aric.adb.org/database/porttraffic/methodology));
  - a 2026 IMF working paper on shipping delays measured from AIS and US inflation ([IMF WP 26/26 · summary](https://www.imf.org/-/media/files/publications/wp/2026/english/wpiea2026026-source-pdf.pdf)).
- **Federal Reserve analysis.**
  - In 2022 the Federal Reserve's analysis of bottlenecks used Sea-Intelligence data on schedule reliability ([FEDS Notes 2022 · old](https://www.federalreserve.gov/econres/notes/feds-notes/bottlenecks-shortages-and-soaring-prices-in-the-us-economy-20220624.htm)).
  - The St. Louis Fed found that shipping prices rose by amounts that varied more by origin than by US port of entry. US port congestion was therefore not the only driver ([St. Louis Fed 2022 · old](https://www.stlouisfed.org/on-the-economy/2022/apr/do-congested-ports-cause-higher-shipping-costs)).

**Metrics.** Long, consistent daily or weekly series of queues, waits, berth arrivals and calls. They also need vintages, meaning what was known on each date, for backtests.

**Latency.** Weekly or better. The value lies in being weeks ahead of official trade data.

**Horizon.** Nowcast to about three months.

**Accuracy tolerance.** Judged against official statistics after the fact, as the IMF does. Methods and revisions must therefore be documented **(inference)**.

**Format.** CSV and API, with revision history and stable definitions.

**Budget.** Free baselines exist (GSCPI, PortWatch). Institutional spending is not public.

**Fit for this project.** High. No free source offers a measure of queues and waits at the level of individual US ports. This project has daily history from 2015 ([PLAN.md](../PLAN.md)).

### 1.9 Government

**USDOT and FLOW**

- FLOW launched in March 2022 with 18 founding members ([FLOW launch · summary · old](https://www.transportation.gov/briefing-room/usdot-supply-chain-companies-launch-new-data-exchange-strengthen-supply-chains)).
- How it works ([FLOW FAQ · summary](https://www.transportation.gov/mission/office-secretary/office-policy/freight/flow/frequently-asked-questions-about-flow)):
  - Members include cargo owners, intermodal equipment providers, logistics real estate firms, marine terminal operators, motor carriers, ocean carriers, railroads, 3PLs and port authorities.
  - They share purchase-order, demand and throughput data. In return they see aggregated inbound container demand and the availability of assets: terminal slots, tractors, chassis and warehouse space.
  - The data are protected under CIPSEA, and are not subject to FOIA, subpoena or regulatory use.
  - Members join by memorandum of agreement, and share data daily if automated or weekly if manual.
- The FY2026 report (November 2026) adds trend reports, visualizations and an API ([FLOW FY2026 · summary](https://www.bts.gov/sites/bts.dot.gov/files/2026-11/FLOW-Report-FY2026.pdf)).
- A renewal notice for FLOW's information collection appeared on 2 March 2026 ([FR 2026-03996 · summary](https://public-inspection.federalregister.gov/2026-03996.pdf)).
- Outputs go to members only. I found no public FLOW product.

**Inference:** FLOW covers container demand and landside assets, not vessel queues, so a public queue series complements it.

**The 2021 Supply Chain Disruptions Task Force**

- It launched in June 2021, and a Port Envoy was appointed in August. It pushed for 24/7 operations at LA and Long Beach, which handle 40% of US container imports ([White House Oct 2021 · old](https://bidenwhitehouse.archives.gov/briefing-room/statements-releases/2021/10/13/fact-sheet-biden-administration-efforts-to-address-bottlenecks-at-ports-of-los-angeles-and-long-beach-moving-goods-from-ship-to-shelf)).
- By November it reported ([White House Nov 2021 · old](https://bidenwhitehouse.archives.gov/briefing-room/blog/2021/11/10/recent-progress-and-actions-on-port-congestion)):
  - average container dwell of about 6 days in September, against under 3 before the pandemic;
  - after fees on long-dwelling containers were announced, boxes dwelling 9 days or more fell "over twenty percent" in a week;
  - the infrastructure bill held \$17 billion for ports.

**Inference:** in a crisis the federal government needed daily, port-level numbers with history, and had to improvise them.

**BTS**

- BTS publishes a weekly indicator of "containerships awaiting berths", built from MARAD and Marine Exchange data ([BTS indicators · summary](https://www.bts.gov/freight-indicators)):
  - LA-LB totals include drift and holding areas;
  - data have been reported more often since 18 October 2021.
- The indicator still appears in BTS's monthly releases in late 2026 ([BTS Nov 2026 · summary](https://www.bts.gov/newsroom/supply-chain-indicators-november-2026)).
- By August 2023 the count was near its lowest since tracking began ([BTS TSAR 2025 · summary](https://www.bts.gov/sites/bts.dot.gov/files/2025-12/BTS_TSAR-2025_Annual-Report_123125.pdf)). A copy on data.gov covers July 2021 to September 2023 ([data.gov queue series · summary](https://catalog-beta.data.gov/dataset/weekly-number-of-container-ships-awaiting-to-dock-at-all-u-s-ports-july-2021-to-septe-2023)).
- The Port Performance Freight Statistics program measures vessel time at berth from Coast Guard AIS, using port boundary boxes, and reports to Congress every year ([BTS PPFS methods · summary](https://www.bts.gov/PPFS-Tech-Docs); [BTS PPFS 2025 · summary](https://www.bts.gov/sites/bts.dot.gov/files/2025-03/BTS_Port-Performance-2025_Annual-Report_for%20web_20250224-1232.pdf); [BTS PPFS 2026 · summary](https://www.bts.gov/newsroom/2026-port-performance-freight-statistics-program-annual-report-congress)).
- Monthly dwell datasets for the top 25 container ports run only from January 2019 to June 2023 ([data.gov dwell · summary](https://catalog.data.gov/dataset/monthly-average-container-vessel-dwell-times-at-the-top-25-u-s-container-ports-januar-2023)).
- A TRB project says these indicators "require synthesis and analysis" ([TRB project · summary](https://trid.trb.org/View/2499068)).

**Other agencies**

- **MARAD** runs a port data hub. It draws on the PPFS program, the Waterborne Commerce Statistics Center and MARAD's own proprietary data on vessel calls ([MARAD ports · summary](https://www.maritime.dot.gov/data-reports/ports)).
- **FMC** publishes D&D data and rules (section 2.2). Its Fact Finding 29 final report (May 2022) made 12 recommendations ([FMC FF29 · summary · old](https://www.fmc.gov/wp-content/uploads/2022/06/FactFinding29FinalReport.pdf)).
- **State air regulators (CARB)** estimated anchorage emissions from NOAA AIS. In February 2023 CARB relied on Marine Exchange posts instead, because "AIS data is not yet available for the second half of 2022" ([CARB 2023 · old](https://ww2.arb.ca.gov/sites/default/files/2023-02/SPBP_Freight_Congestion_Emissions_Feb2023_ADA.pdf)).
- **USDA** publishes weekly grain vessel loadings and a 10-day outlook (section 1.6).

**Needs in brief**

- Metrics: ships awaiting berth, time at berth, dwell and emissions at anchor.
- Latency: weekly normally, daily in a crisis.
- Format: public dashboards, data.gov tables and reports to Congress.
- Budget: their own data collection and purchases; amounts not public.

**Fit for this project.** High, as a complement and a validator rather than a customer **(inference)**. State DOTs, metropolitan planners, air regulators and small ports lack daily queue data by port.

### 1.10 Journalists and researchers

**Decisions.** What to report and how to frame it. How to design research on emissions, inflation and labor.

**Evidence**

- **Reporters had to explain shifting counts.**
  - FreightWaves noted that the old LA-LB count covered ships anchored or loitering within 40 miles. The new count added ships outside the Safety and Air Quality Area whose calculated arrival time had passed.
  - On 3 December 2021 there were 40 ships near the coast and 56 far off, a then-record of 96, with 31 more at berth ([FreightWaves Dec 2021 · old](https://www.freightwaves.com/news/its-official-96-container-ships-are-waiting-to-dock-at-socal-ports)).
  - In late November it counted 93: 36 at anchor, 25 loitering and 32 with calculated arrival times, some "over 400 miles out". It quoted an 18.6-day wait from anchorage to berth from Port Optimizer, and warned that counts were not comparable between the two systems ([FreightWaves Nov 2021 · old](https://www.freightwaves.com/news/california-port-pileup-still-piling-up-but-out-of-sight-over-horizon)).
- **The press relies on vendor counts during events.** In the October 2024 East and Gulf Coast port strike, Everstream counted 45 ships on day one and 54 by 3 October, and projected more than 100 ([NBC 2024 · summary · old](https://www.nbcnews.com/news/us-news/ship-queue-grows-us-ports-dockworker-strike-enters-third-day-rcna173772); [gCaptain 2024 · summary · old](https://gcaptain.com/ships-queue-at-ports-as-u-s-dockworker-strike-enters-third-day)).
- **Academic work depends on proprietary or donated data.** The main study of the LA-LB queue used Spire AIS supplied through Global Fishing Watch, and its data are not public. Some of its co-authors administer the queue system ([Rhodes 2025](https://doi.org/10.1016/j.marpolbul.2025.118151)).

**Metrics.** Counts against history and records, waits, emissions and the effects of events.

**Latency.** Daily during events.

**Horizon.** Now, and "when will it clear?"

**Accuracy tolerance.** Numbers they can defend, with a methods note and a log of corrections **(inference)**.

**Format.** Charts, CSV downloads, embeddable graphics, a methods page and plain-language Q&A. An LLM advisor helps only if it cites the data rows behind its answers **(inference)**.

**Budget.** Near zero.

**Fit for this project.** High.

## 2. The economics of waiting (question 2)

### 2.1 What a waiting day costs

Who pays depends on the contract:

- A time charterer pays hire whether or not the ship moves.
- An owner-operator loses what the ship could earn elsewhere.
- The cargo owner bears the time value of the goods.
- Fuel burns throughout.

These points are background framing **(inference)**. Under voyage charters, whether waiting counts against laytime depends on when a valid notice of readiness is tendered ([BIMCO 2026](https://www.bimco.org/news-insights/bimco-news/2026/08/21-virtual-nor/)).

**Ship time, late 2026**

| Ship | Daily hire or earnings | Source and notes |
|---|---|---|
| Container ship, 1,100 TEU, geared | \$17,298 | 12-month time-charter rate, 1 Oct 2026 ([New ConTex wk 40](https://www.hellenicshippingnews.com/wp-content/uploads/2026/10/New-Contex-Commentary-2026-week-40.pdf)) |
| Container ship, 2,700 TEU | \$41,591 | same |
| Container ship, 4,250 TEU | \$59,300 | same |
| Container ship, 6,500 TEU | \$71,556 | same; the largest size in the index |
| Handysize bulker | \$18,838 | Baltic Exchange average earnings, 13 Nov 2026 ([Baltic via ShipUniverse](https://www.shipuniverse.com/?p=27832)) |
| Panamax bulker | \$19,063 | same |
| Supramax bulker | \$23,203 | same |
| Capesize bulker | \$42,798 | same |
| LR2 tanker | \$50,700 in Q1 2026; 68% of Q2 days booked at \$125,000 | Frontline results ([Frontline Q1 2026](https://finance.yahoo.com/markets/stocks/articles/frontline-fro-q1-2026-earnings-155604564.html)) |
| Suezmax tanker | \$72,400 in Q1 2026; 79% of Q2 days booked at \$131,300 | same |
| VLCC | \$103,500 in Q1 2026; 82% of Q2 days booked at \$181,700. DHT booked 68% of its Q4 spot days at \$579,900 | [Frontline Q1 2026](https://finance.yahoo.com/markets/stocks/articles/frontline-fro-q1-2026-earnings-155604564.html); [DHT Q4 · summary](https://www.seatrade-maritime.com/tankers/dht-books-68-of-vlcc-q4-spot-days-at-a-staggering-579-900-average). Hormuz "effectively closed" after 28 Feb 2026 |

**Owner running costs.** These are operating expenses as reported by each company, so the definitions differ. All come from [OpEx via ShipUniverse](https://www.shipuniverse.com/?p=27573).

| Company (fleet) | Operating cost per day | Period |
|---|---|---|
| Diana Shipping (dry bulk) | \$6,203 | H1 2026 |
| Genco (dry bulk) | \$6,855 | Q3 2026 |
| TORM (product tankers) | \$7,680 | Q3 2026 |
| Global Ship Lease (container ships) | \$7,851; \$8,309 over nine months | Q3 2026 |
| FLEX LNG (LNG carriers) | \$16,260 | as reported |

**Fuel at anchor.** These figures come from [maritimepage](https://maritimepage.com/fuel-consumption-how-much-fuel-cargo-ship-use/), a trade explainer rather than primary data.

- Panamax: about 3.2 t a day while idle.
- Ultramax: about 2.5 t of IFO plus 0.1 t of MDO.
- Capesize: about 3.0 t of IFO plus 0.2 t of MGO.
- Container ships and tankers: I found no reliable public figure per ship.
- Price: a Houston VLSFO stem traded at about \$710/t around 9 December 2026 ([ENGINE Dec 2026 · summary](https://engine.online/news/americas-market-update-11-dec-856c)).

**Arithmetic:** 2.5–3.2 t × \$710 ≈ \$1,800–2,300 a day for a bulker, or about a tenth of a Panamax's daily earnings.

**Cargo time.** Hummels and Schaur estimate that each day in transit is equivalent to an ad-valorem tariff of 0.6–2.3% ([Hummels & Schaur · summary · old](https://www.nber.org/papers/w17758)).

- **Arithmetic:** that is \$60,000–230,000 a day for every \$10 million of cargo aboard.
- **Inference:** the estimate comes from importers' choices between air and ocean freight for manufactured goods. It probably overstates the cost for bulk commodities.

**Worked examples (arithmetic, illustrative)**

- A 6,500 TEU ship on a 12-month charter waits 5 days: 5 × \$71,556 ≈ \$358,000 of hire, before fuel and cargo time.
- Fifty such ships wait one day: about \$3.6 million of hire per day.
- A Panamax waits one day: \$19,063 + about \$2,000 of fuel ≈ \$21,000.
- A VLCC at Frontline's booked Q2 2026 rate: \$181,700 of lost earnings per day. At DHT's booked Q4 average: \$579,900.

**The system view**

- **October 2021** ([Clarksons 2021 · old](https://www.clarksons.com/home/news-and-insights/2021/congestion-index-reaches-new-high/)):
  - 37.3% of container fleet capacity was in port, against a 2016–19 average of 31.4%. For bulkers the figures were 36.2% against 29.9%.
  - US West Coast ports held 0.87 million TEU of ship capacity, against a 0.32 million average.
  - Clarksons called congestion a "major contributor to the record freight rates", with its ClarkSea earnings index at \$42,114 a day.
- **October 2026.** C.H. Robinson estimated that about 12% of global container-ship capacity was absorbed by port congestion, the most in four years ([C.H. Robinson via gCaptain](https://gcaptain.com/port-congestion-ties-up-12-of-global-global-container-shipping-capacity/)).
- **Waiting share.** Dimerco says nearly a quarter of time in port is spent waiting ([Dimerco · summary](https://dimerco.com/blog-post/why-is-port-congestion-not-easing/)).

### 2.2 Demurrage and detention (D&D)

**What they are.** Demurrage is charged for containers left in the terminal beyond the free time. Detention is charged for carrier equipment kept outside beyond the free time ([FMC D&D page](https://www.fmc.gov/detention-and-demurrage/)).

**Scale**

- Nine carriers collected about \$15.4 billion in D&D between 1 April 2020 and 31 March 2025: CMA CGM, COSCO, Evergreen, Hapag-Lloyd, HMM, Maersk, MSC, ONE and Yang Ming ([FMC D&D page](https://www.fmc.gov/detention-and-demurrage/)).
  - From Q2 2020 to Q1 2022, amounts billed rose about ninefold and collections about tenfold.
  - A later peak, in Q4 2024, was 85% above Q2 2020.
  - In Q1 2025 billings fell 24% and collections 19%, while waivers rose 7%.
- The 2024 rule's preamble puts 2020–2022 charges at about \$8.9 billion, of which about \$6.9 billion was collected ([89 FR 14330 · summary · old](https://www.govinfo.gov/content/pkg/FR-2024-02-26/pdf/2024-02926.pdf)).
- Container xChange put the average D&D charge per container at \$2,008 in 2023, against \$2,692 in 2022, with US ports the highest. I could not confirm its definition ([Container xChange via AJOT · summary · old](https://www.ajot.com/news/average-demurrage-and-detention-charges-witness-a-25-dip-globally-in-2023-7-u.s-ports-rank-highest)).

**The 2024 billing rule** ([FMC 2024 rule · old](https://www.fmc.gov/fmc-publishes-final-rule-on-detention-and-demurrage-billing-practices/))

- **Dates.** It was posted on 23 February 2024, published as 89 FR 14330 on 26 February, and took effect on 28 May 2024.
- **Who can be billed.** Only the contracting party or the consignee, and not several parties at once.
- **Deadlines to invoice.** Ocean carriers and terminal operators must invoice within 30 days of when charges were last incurred. NVOCCs must invoice within 30 days of receiving the invoice they pass on.
- **Disputes.** Billed parties get at least 30 days to dispute, and the billing party must try to resolve a dispute within 30 days.
- **Missing information.** An invoice that omits required information does not have to be paid.

**The 2025 change**

- A rule published on 29 December 2025 removes 46 CFR 541.4 ("properly issued invoices") ([FMC 2025 rule](https://public-inspection.federalregister.gov/2025-23920.pdf)).
- It follows *World Shipping Council v. FMC*, 152 F.4th 215 (D.C. Cir., 23 September 2025), which concerned the rule's unexplained categorical bar on billing motor carriers. The other provisions remain.
- Check the current text before relying on any single provision.

**Earlier history.** FMC Fact Finding 29 (final report, May 2022) made 12 recommendations ([FMC FF29 · summary · old](https://www.fmc.gov/wp-content/uploads/2022/06/FactFinding29FinalReport.pdf)).

**Why this matters here (inference)**

- D&D builds up when the landside cannot absorb what ships deliver.
- Bunched arrivals after a queue clears are an early sign of pressure on free time.
- A dated, public record of port conditions is useful evidence within the 30-day dispute window.
- AIS cannot see container dwell itself.

### 2.3 Fuel and emissions while waiting

**Global estimates**

- IMO says ships spend "up to 9% of their time waiting at anchorage" ([IMO 2020 · old](https://imo.org/en/MediaCentre/Pages/WhatsNew-1502.aspx)).
- UCL and UMAS (December 2024) found that ships spend up to 6% of their operating life at anchor ([UCL via Maritime Executive · old](https://maritime-executive.com/article/study-just-in-time-arrival-could-improve-fuel-efficiency-10-25-percent)):
  - just-in-time arrival could save about 10% of fuel for bulkers and container ships, 16% for oil tankers and 25% for chemical tankers;
  - the article cites a figure of about 6 Mt of CO2 a year for container ships.
- Container ships spend about 5.5% of their time at anchor and tankers 4.5%, roughly 15–22 days a year ([Hellenic Shipping News waiting · summary](https://www.hellenicshippingnews.com/waiting-time-in-port-represents-major-inefficiency-and-ghg-savings-opportunity-for-international-shipping/)).
- Literature cited by Rhodes et al. puts just-in-time fuel savings at 8–19%. A 2022 IMO GIA study found 14% per container voyage ([Rhodes 2025](https://doi.org/10.1016/j.marpolbul.2025.118151)).
- A PortXchange study reports the following ([Splash247 · summary · vendor](https://splash247.com/just-in-time-port-calls-could-slash-boxship-emissions-by-at-least-5/)):
  - idle time cut by about 40% at Algeciras and 20% at Rotterdam;
  - a modelled saving of 24,000 t of CO2 and \$6 million across 323 vessels;
  - a potential cut of at least 5% in global container-ship emissions.

**San Pedro Bay (Los Angeles and Long Beach)**

- **CARB, November 2021** ([CARB 2021 · old](https://ww2.arb.ca.gov/sites/default/files/2021-11/SPBP_Congestion_Anchorage_Emissions_Final.pdf)):
  - In October 2021 up to 79 container ships, and 109 vessels in all, were at anchor.
  - Congestion added 20 t/day of NOx and 0.5 t/day of PM.
  - That NOx is about 20% of the 108 t/day reduction needed to meet the ozone standard, and equal to 5.8 million cars. The PM equalled almost 100,000 Class 8 trucks.
  - Under normal conditions, anchored container ships emit 0.09 t/day of NOx.
- **CARB, February 2023.** The update notes that the queue had moved "150 nautical miles off the shore", and estimates excess NOx by month ([CARB 2023 · old](https://ww2.arb.ca.gov/sites/default/files/2023-02/SPBP_Freight_Congestion_Emissions_Feb2023_ADA.pdf)):

  | Month | Excess NOx from vessels at anchor (t/day) |
  |---|---|
  | Nov 2021 | 17.9 |
  | Dec 2021 | 7.0 |
  | Jan 2022 | 4.3 |
  | Feb 2022 | 3.5 |
  | Mar 2022 | 2.6 |
  | Apr 2022 | 2.0 |
  | May 2022 | 0.9 |
  | Jun 2022 | 0.4 |

  - Counting all sources, excess NOx was 19.9 t/day in November 2021, 9.0 in December and 7.2 in January 2022.
  - PM from vessels at anchor was 0.452 t/day in November 2021.
  - Normal NOx at anchorage was 0.2 t/day for container ships, 0.6 for cruise ships and 1.5 for tankers. Tanker anchorage use was not affected by the congestion.
  - CARB used NOAA AIS within 100 nm of shore.
- **Port of LA inventory.** The port's 2021 emissions inventory reported 5,956 tons of NOx from ocean-going vessels, up from 2,879 (+107%) ([Port of LA 2021 inventory · summary · old](https://portoflosangeles.org/references/news_100622_aei)).
- **After the new queue started** ([Rhodes 2025](https://doi.org/10.1016/j.marpolbul.2025.118151)):
  - CO2 per voyage fell 24% in 2022 and 15.7% in 2023. CO2 per nautical mile fell 22% and 9.6%.
  - Average speed fell from 18.6 to 15.9 knots in 2022, and was 17.6 in 2023.
  - Emissions at control ports also fell, so not all of the drop is due to the queue.
  - In scenarios that set the calculated-arrival speed at 17 knots instead of 18, CO2 fell 9% (307,805 t). At 16 knots it fell 17.7% (594,532 t).
  - Carriers' fuel efficiency varied about 1.7-fold.

**The contract barrier.** Under voyage charters a valid NOR normally needs physical arrival. BIMCO's August 2026 draft clause addresses this and adds sharing of fuel savings ([BIMCO 2026](https://www.bimco.org/news-insights/bimco-news/2026/08/21-virtual-nor/)).

### 2.4 Economic impact of the 2021-22 LA-LB queue

**Scale**

| When | Count | Source |
|---|---|---|
| Typical before 2021 | 0–4 ships waiting | [Rhodes 2025](https://doi.org/10.1016/j.marpolbul.2025.118151) |
| October 2021 | up to 79 container ships at anchor, 109 vessels in all | [CARB 2021 · old](https://ww2.arb.ca.gov/sites/default/files/2021-11/SPBP_Congestion_Anchorage_Emissions_Final.pdf) |
| Week of 11 Nov 2021 | about 92 anchored or awaiting a berth | [MX SoCal 2021 · old](https://mxsocal.org/assets/pdf/web-container-vessel-queuing-release-final-and-executive-summary.pdf) |
| 16 Nov 2021 | 86 under the new count | [FreightWaves Dec 2021 · old](https://www.freightwaves.com/news/its-official-96-container-ships-are-waiting-to-dock-at-socal-ports) |
| 3 Dec 2021 | 96 (40 near, 56 far), a record at the time; 31 at berth | same |
| Early 2022 | 109, falling to 56 by March 2022 (I could not verify the dates) | [Martin/PMA 2022 · summary · old](https://pmanet.org/wp-content/uploads/2025/03/Martin-Congestion-Report-May-2022.pdf) |

**Costs and consequences**

- LA and Long Beach handle 40% of US container imports ([White House Oct 2021 · old](https://bidenwhitehouse.archives.gov/briefing-room/statements-releases/2021/10/13/fact-sheet-biden-administration-efforts-to-address-bottlenecks-at-ports-of-los-angeles-and-long-beach-moving-goods-from-ship-to-shelf)).
- CNN estimated that about \$24 billion of goods were on ships waiting off LA-LB in October 2021 ([CNN via Entrepreneur · summary · old](https://www.entrepreneur.com/business-news/shipping-port-backlog-to-continue-at-least-through/393379)).
- project44 estimated that \$238 billion of cargo was significantly delayed from January to November 2021, adding interest costs for shippers ([project44 via Maritime Executive · summary · old](https://www.maritime-executive.com/article/port-congestion-cost-shippers-millions-in-added-interest-expenses)).
- Container dwell doubled, from under 3 days to about 6 ([White House Nov 2021 · old](https://bidenwhitehouse.archives.gov/briefing-room/blog/2021/11/10/recent-progress-and-actions-on-port-congestion)).
- California farm exports lost about \$2.1 billion over five months ([UConn · summary · old](https://today.uconn.edu/?p=180438)).
- Clarksons called congestion a "major contributor to the record freight rates" ([Clarksons 2021 · old](https://www.clarksons.com/home/news-and-insights/2021/congestion-index-reaches-new-high/)).
- Cargo shifted east (section 1.1), and carriers dropped port calls (section 1.3).
- There were emissions costs (section 2.3) and anchorage safety risks (section 1.4).
- Research links supply-chain disruption to pandemic-era inflation ([NBER Digest 2024 · summary · old](https://www.nber.org/digest/202404/supply-chain-disruptions-and-pandemic-era-inflation); [FEDS Notes 2022 · old](https://www.federalreserve.gov/econres/notes/feds-notes/bottlenecks-shortages-and-soaring-prices-in-the-us-economy-20220624.htm)). But the St. Louis Fed found that shipping-price increases varied more by origin than by US port ([St. Louis Fed 2022 · old](https://www.stlouisfed.org/on-the-economy/2022/apr/do-congested-ports-cause-higher-shipping-costs)).

**Not public.** I found no comprehensive, independent estimate of the queue's total cost. I could not open the industry-commissioned Martin Associates report: the request timed out twice.

### 2.5 What better congestion visibility saves

The evidence, strongest first:

1. **Fuel and CO2 from managing arrivals at LA-LB.** The savings are real but not wholly due to the queue, and the scenarios show more was possible (section 2.3; [Rhodes 2025](https://doi.org/10.1016/j.marpolbul.2025.118151)).
2. **Just-in-time arrival estimates.** These range from 8–19% in the literature and 10–25% by ship type ([UCL via Maritime Executive · old](https://maritime-executive.com/article/study-just-in-time-arrival-could-improve-fuel-efficiency-10-25-percent)).
3. **Port-call platforms (vendor claims).** Idle time fell about 40% at Algeciras and 20% at Rotterdam ([Splash247 · summary · vendor](https://splash247.com/just-in-time-port-calls-could-slash-boxship-emissions-by-at-least-5/)). In a PortXchange testimonial, MSC's berth-visit efficiency rose from 91% to 95% ([PortXchange · vendor](https://port-xchange.com/shipping-decarbonization/)).
4. **Planning lead time.** The Port Optimizer pilot saw ships two weeks out instead of two days ([Port of LA Horizon · summary · old](https://portoflosangeles.org/references/news_071921_ct_horizon)). The LA-LB queue extended sight of inbound ships to 16 days ([Rhodes 2025](https://doi.org/10.1016/j.marpolbul.2025.118151)).
5. **Fewer wasted truck trips.** The FMC found that trucks were turned away because of bad information, but did not quantify the cost ([FMC MTDS · summary · old](https://www.fmc.gov/wp-content/uploads/2024/12/Final-Recommendations-on-the-MTDS-Requirements.pdf)).
6. **Smaller ETA errors.** A vendor claims its model cuts the mean error from 15.4 h to 10.6 h, 31.4% lower ([Tradlinx ETA · vendor](https://www.tradlinx.com/blog/posts/carrier-eta-missing-1-in-12-ocean-shipments)).
7. **Off-peak operations.** Coordinated night work added "over 3,500 additional containers per week" ([White House Oct 2021 · old](https://bidenwhitehouse.archives.gov/briefing-room/statements-releases/2021/10/13/fact-sheet-biden-administration-efforts-to-address-bottlenecks-at-ports-of-los-angeles-and-long-beach-moving-goods-from-ship-to-shelf)).

**Not public.** I found no independent dollar estimate of what congestion visibility saves a shipper, forwarder or trucker.

**Inference:** the value claims this project can defend are:

- fuel and emissions avoided, using a published method;
- time saved finding and reconciling numbers;
- earlier warnings.

Savings on D&D would need users' own data.

## 3. How users get the information today, and what they complain about (question 3)

### 3.1 Channels

| Channel | Examples | Cost to user | Coverage | Latency | How open the method is |
|---|---|---|---|---|---|
| Federal statistics | BTS weekly count of container ships awaiting berths ([BTS indicators · summary](https://www.bts.gov/freight-indicators)); PPFS time at berth, annual ([BTS PPFS 2025 · summary](https://www.bts.gov/sites/bts.dot.gov/files/2025-03/BTS_Port-Performance-2025_Annual-Report_for%20web_20250224-1232.pdf)); USDA weekly grain vessels ([USDA GTR Nov 2026 · summary](https://www.ams.usda.gov/sites/default/files/media/GTR11192026.pdf)) | Free | BTS weekly: container ships only. USDA: grain only. PPFS: annual | Weekly; annual | Short notes; PPFS has technical documentation |
| International public | IMF PortWatch daily port calls, and disaster alerts by email ([PortWatch FAQ · summary](https://portwatch.imf.org/pages/faqs)) | Free | Global; calls, not queues | Weekly, about 6 days behind ([PLAN.md](../PLAN.md)) | Documented |
| Marine exchanges | Marine Exchange of Southern California queue reports; the Delaware River exchange, with about 300 members ([Delaware River exchange · summary](https://maritimedelriv.com)) | Membership; login and bot protection ([PLAN.md](../PLAN.md)) | One port region | Real time | Local rules, changed in November 2021 |
| Port pages | Port of LA Port Optimizer and Signal ([Wabtec · summary · vendor](https://www.wabteccorp.com/digital-electronics/network-logistics/port-optimizer)); Georgia Ports vessels at anchor ([GPB 2022 · summary · old](https://www.gpb.org/news/2022/07/26/savannah-port-breaks-cargo-records-amid-import-surge)) | Free, or login | One port | Daily | Proprietary |
| Carrier advisories | Hapag-Lloyd weekly terminal waits ([Watchdesk · summary](https://buttondown.com/watchdesk/archive/triple-14-ports-2026-09-14/)); CMA CGM rotation notices ([Maritime Executive 2021 · old](https://maritime-executive.com/article/port-congestion-prompts-hapag-and-cma-cgm-to-drop-savannah-port-calls)) | Free | The carrier's own network | Weekly or ad hoc | None |
| Forwarder content | K+N Sea Explorer, with registration ([K+N indicator via AJOT · summary · old](https://www.ajot.com/news/new-kuehnenagel-sea-freight-disruption-indicator-points-to-persistent-supply-chain-challenges)); K+N weekly updates ([K+N port updates · summary](https://mykn.kuehne-nagel.com/news/article/port-operational-updates-from-25-08-2026)); C.H. Robinson monthly ([C.H. Robinson Nov 2026](https://www.chrobinson.com/en-gb/resources/insights-and-advisories/north-america-freight-insights/nov-2026-freight-market-update/drayage/)) | Free, as a way to win customers | Top ports | Weekly or monthly | Partial |
| Vendors | Kpler, hourly ([Kpler method](https://help.kpler.com/en/articles/4533779-congestion-methodology)); Tradlinx, 684 ports, container ships only ([Tradlinx release · vendor](https://www.uniindia.com/business-wire-india/tradlinx-separates-anchorage-from-berth-to-help-shippers-act-on-port-delays-102918/262598)); Tradlinx index, 1,253 ports ([Tradlinx PCI · summary · vendor](https://www.tradlinx.com/blog/posts/tradlinx-tracks-global-congestion-across-1253-ports-with-the-port-congestion-index)); Portcast ([Portcast · summary · vendor](https://www.portcast.io/global-port-congestion-tracker)); Drewry, \$2,340 a year ([Drewry CCI 2026](https://www.drewry.co.uk/AcuCustom/Sitename/DAM/032/Drewry_Container_Capacity_Insight_Product_Brochure_April_20261.pdf)); VesselFinder, \$12–1,399 a year ([VesselFinder](https://www.vesselfinder.com/get-premium)); Sea-Intelligence, €2,200–2,600 per report ([Sea-Intelligence services](https://www.sea-intelligence.com/services)) | From free teasers to enterprise prices, often not public | Varies | Hourly to weekly | Varies; often partial |
| News | FreightWaves, gCaptain, and NBC relaying vendor counts ([NBC 2024 · summary · old](https://www.nbcnews.com/news/us-news/ship-queue-grows-us-ports-dockworker-strike-enters-third-day-rcna173772)) | Free or paywall | Driven by events | Daily | Relays others' numbers |
| Indices | Clarksons congestion index ([Clarksons 2021 · old](https://www.clarksons.com/home/news-and-insights/2021/congestion-index-reaches-new-high/)); NY Fed GSCPI ([NY Fed GSCPI · summary · old](https://libertystreeteconomics.newyorkfed.org/2022/01/a-new-barometer-of-global-supply-chain-pressures)) | Subscription, or free | Global | Weekly or monthly | Documented |

### 3.2 What users complain about

**Cost**

- Most enterprise prices are not public, including Kpler, Spire, Linerlytica, project44 and MarineTraffic's API. This project set Kpler, MarineTraffic and Spire aside for enterprise pricing ([PLAN.md](../PLAN.md)).
- The cheapest congestion-specific subscription I found was Drewry's, at \$2,340 a year ([Drewry CCI 2026](https://www.drewry.co.uk/AcuCustom/Sitename/DAM/032/Drewry_Container_Capacity_Insight_Product_Brochure_April_20261.pdf)). VesselFinder's ETA prediction needs its \$1,399 tier ([VesselFinder](https://www.vesselfinder.com/get-premium)).
- project44 offered its Port Intel tool "free for a limited time" in 2021 ([project44 2021 · old](https://www.freightwaves.com/?p=326552)). **Inference:** the pattern is free teasers and paid depth.
- I found no survey that quantifies complaints about price (not public).

**Coverage**

- **Queues move out of sight.** In November 2021 some ships waited "over 400 miles out" ([FreightWaves Nov 2021 · old](https://www.freightwaves.com/news/california-port-pileup-still-piling-up-but-out-of-sight-over-horizon)). This project's shore-based count tracked the official LA-LB count with a correlation of 0.953 before 16 November 2021. After that date the correlation was only 0.651, with a mean gap of 18.9 ships ([PLAN.md](../PLAN.md)).
- **Container ships only.** This applies to the BTS series, to Tradlinx's anchorage product ([Tradlinx release · vendor](https://www.uniindia.com/business-wire-india/tradlinx-separates-anchorage-from-berth-to-help-shippers-act-on-port-delays-102918/262598)), and to K+N's indicator of container ships at anchor at the top 45 ports ([K+N Hormuz](https://mykn.kuehne-nagel.com/news/article/container-vessels-locked-in-the-persian-gulf)).
- **Stale or national-only data.** BTS dwell datasets end in 2023 ([data.gov dwell · summary](https://catalog.data.gov/dataset/monthly-average-container-vessel-dwell-times-at-the-top-25-u-s-container-ports-januar-2023)).
- **Landside blind spots.** "what the ports don't report is what goes on dock…" ([Transport Topics 2026](https://www.ttnews.com/articles/ports-may-2026)). The bottleneck is now in the yard and on the train ([FreightWaves 9 Dec 2026](https://freightwaves.com/news/port-of-los-angeles-container-dwell-hits-29-7-at-9-days-as-rail-backlog-builds)).

**Latency**

- In February 2023 CARB wrote: "AIS data is not yet available for the second half of 2022" ([CARB 2023 · old](https://ww2.arb.ca.gov/sites/default/files/2023-02/SPBP_Freight_Congestion_Emissions_Feb2023_ADA.pdf)).
- NOAA MarineCadastre is published quarterly, 3–5 months behind. PortWatch is weekly, about 6 days behind ([PLAN.md](../PLAN.md)).

**Opaque or shifting definitions**

- **Counting changes.** LA-LB's count changed on 16 November 2021, and FreightWaves warned that counts were not comparable between systems ([FreightWaves Nov 2021 · old](https://www.freightwaves.com/news/california-port-pileup-still-piling-up-but-out-of-sight-over-horizon); [FreightWaves Dec 2021 · old](https://www.freightwaves.com/news/its-official-96-container-ships-are-waiting-to-dock-at-socal-ports)).
- **Undisclosed criteria.** Kpler does not disclose some of its waiting-zone criteria, and warns of false positives ([Kpler method](https://help.kpler.com/en/articles/4533779-congestion-methodology)).
- **Accuracy claims.** Visibility vendors commonly claim about 90% ETA accuracy; measured accuracy ranged from 76% to 99% ([Loadstar · summary](https://theloadstar.com/supply-chain-visibility-roi-in-2025-what-buyers-should-know/)).
- **Raw official indicators.** BTS's port indicators "require synthesis and analysis" ([TRB project · summary](https://trid.trb.org/View/2499068)).
- **Different answers for the same weeks.** Tradlinx says LA-LB container ships averaged 35.8 h at anchor before berthing in the two weeks to 24 November 2026 ([Tradlinx release · vendor](https://www.uniindia.com/business-wire-india/tradlinx-separates-anchorage-from-berth-to-help-shippers-act-on-port-delays-102918/262598)). Reporting based on the official series showed no ships awaiting berth at LA-LB in the week of 30 November ([FreightWaves 9 Dec 2026](https://freightwaves.com/news/port-of-los-angeles-container-dwell-hits-29-7-at-9-days-as-rail-backlog-builds)). Both can be true: one is a normal operational wait, the other is a queue. That is why definitions must be explicit **(inference)**.
- **Anchorage counts can miss a disruption.** K+N wrote that the Hormuz closure "represents a flow interruption rather than a port congestion event". About 130 container ships, about 2% of the fleet, were locked in the Gulf, and K+N called a single waiting ship at Jebel Ali "misleading" ([K+N Hormuz](https://mykn.kuehne-nagel.com/news/article/container-vessels-locked-in-the-persian-gulf)).

**Accuracy**

- **Carrier ETAs** are poor (section 1.1). project44 says 15–40% of carrier data is wrong ([project44 data quality · summary · vendor](https://www.freightwaves.com/news/common-misconceptions-impede-actionable-ocean-visibility)).
- **Terminal information.** Pickup and return data were hard to get, and trucks were turned away ([FMC MTDS · summary · old](https://www.fmc.gov/wp-content/uploads/2024/12/Final-Recommendations-on-the-MTDS-Requirements.pdf)).

**Forums and surveys**

- I searched for practitioner forum threads about port-congestion data and found no relevant public posts. That is an absence of evidence in what I could reach, not evidence that nobody complains.
- The only shipper survey I found is from 2014–15 ([American Shipper · old](https://www.freightwaves.com/news/shippers-and-bcos-divert-cargo-to-avoid-west-coast-port-congestion)). I found no recent public survey of what users need from congestion information (not public).

### 3.3 Gaps a free, transparent tool can fill (inference)

1. **Daily queues and waits for 25–30 US ports and port complexes.** It would cover all ship classes, including tankers and bulkers, with history from 2015 ([PLAN.md](../PLAN.md)). No free source offers this.
2. **Open methods and validation**, including where the method fails.
3. **Early warning when arrivals stop**, as well as when queues grow.
4. **Machine-readable access, with revisions.**

Three things are out of reach without money or partners:

- queues beyond shore range, which need satellite AIS;
- conditions in terminals and yards;
- real-time precision for individual ships.

## 4. Which personas to target first (question 4)

**Recommendation: three groups, in this order.**

1. **Small and mid-size importers, with the forwarders, NVOCCs and customs brokers who serve them.** They make real decisions on a daily-to-weekly cycle: routing, drayage and free time. What they can afford serves them poorly. Forwarders pass a good digest on to many customers.
2. **Journalists, researchers and public-sector analysts.** These include state DOTs, metropolitan planners, air regulators and small port authorities, with BTS and MARAD as validators. Transparency is what they value most, and they have almost no budget. Their citations build the tool's credibility.
3. **Macro analysts and independent commodity analysts,** including agricultural shippers who follow Gulf grain and tanker queues. They need long, consistent history with vintages. Among free sources, only this project covers tankers and bulkers.

**Not first**

- Carriers, terminal operators and trading desks have better data and need hourly precision.
- Insurers need value at risk, which AIS does not carry.
- Drayage is limited mainly by landside conditions. It is the natural fourth group once landside links exist (R16).

**How the groups compare.** These ratings are my judgments from the evidence in sections 1–3 **(inference)**.

| Test | Importers and forwarders | Journalists, researchers, agencies | Macro and commodity analysts | Carriers, terminals, traders | Insurers | Drayage |
|---|---|---|---|---|---|---|
| Decisions run on a daily-to-weekly cycle | Yes | Yes | Yes | No: hourly | Yes | Partly: intraday |
| Not served by what they can afford | Yes: the cheapest congestion product found costs \$2,340 a year | Yes: they rely on donated data | Partly: PortWatch has calls, not queues | No | Partly | Partly |
| The project's accuracy is enough | Yes, at port level: the mean gap is 2.2–5.5 ships where the queue is visible ([PLAN.md](../PLAN.md)) | Yes, with methods | Yes, with vintages | No: they need hours, per berth | No: they need value | Partly |
| Transparency is a selling point | Medium | High | High | Low | Medium | Low |
| They spread the tool | Forwarders resend digests | High: citations | Medium | Low | Low | Low |

**What this implies**

- All three groups need waits per port in days, with a range, compared with normal. The numbers must be refreshed daily, explained in plain language and downloadable.
- Importers and forwarders also need a berth estimate per vessel, and alerts.
- Journalists and agencies need a methods page and a citable archive.
- Analysts need long history with vintages, and an API.

## 5. Implications for this project

### 5.1 Prioritized product requirements

**P0: before anyone outside the team relies on it**

| ID | Requirement | Serves | Evidence | Done when |
|---|---|---|---|---|
| R1 | Daily per-port nowcast by class: ships waiting (cargo ships of 200 m or more as the container proxy, other cargo, tankers), ships at berth, and queue share | All three groups | BTS counts container ships only, and no public queue series exists for tankers or bulkers (sections 1.6 and 3.2) | Every port-day row has counts by class and the number of ships behind them |
| R2 | Distribution of waiting times: the median and p90 of completed waits over a trailing window, plus the age of waits still open | Importers, journalists | Users act on "how long" (section 1.1). A wait is known only once the ship berths, so the age of open waits is the leading signal **(inference)** | Both are shown for every port-day, with definitions |
| R3 | Comparison with normal: the percentile against the port's trailing two years (tiers as in [PLAN.md](../PLAN.md)) and the same week last year. Draw a line between normal operational waits and a queue | All three groups | Kpler: 6–12 h is efficient and several days is significant ([Kpler guide](https://kpler.com/blog/port-congestion-guide-measurement-causes-impact)). The 35.8 h wait coexisted with a zero queue (section 3.2) | Each port page states the threshold that defines a "queue" |
| R4 | Freshness and provenance on every number: the "as of" time, the source (live feed or NOAA archive), the lag and the revision status. The quarterly NOAA backfill lands as versioned revisions with a changelog | Analysts, agencies | CARB's latency problem. The IMF judges nowcasts against official statistics (sections 1.8 and 3.2) | The API returns vintage and source fields, and revisions are listed |
| R5 | Coverage flags: the queue may extend beyond shore range; the port shares an anchorage complex; the container proxy is not exact | All three groups | The correlation was 0.651 after 16 Nov 2021. In held-out LA-LB data the official mean was 0.7 ships and the pipeline's 3.8 ([PLAN.md](../PLAN.md)) | Flags appear on the page, in the CSV and in advisor answers |
| R6 | A public methods and validation page: definitions, thresholds, the attribution rule, validation against BTS including failures, and version history | Journalists, agencies, analysts | Complaints about opaque methods (section 3.2) | The page exists, and every threshold change re-runs history |
| R7 | Open data: daily CSV or Parquet by port and class from 2015; a read-only JSON API with no key or a free key; a documented schema; stable port IDs; citation text; a licence | Analysts, researchers, large importers | Shipper-carrier API track-and-trace now runs at about 180 million calls ([FreightWaves FMC data · summary](https://www.freightwaves.com/news/fmc-building-case-for-new-container-data-sharing-rules)). FLOW added an API in FY2026 ([FLOW FY2026 · summary](https://www.bts.gov/sites/bts.dot.gov/files/2026-11/FLOW-Report-FY2026.pdf)) | The schema is published, and a backtest can be reproduced from the downloads |
| R8 | Forecasts only where they show skill: 1–14 day forecasts with 80% and 95% intervals, only for port and horizon pairs that pass the release gate. Elsewhere, show "no forecast; today's level is the best guess". Publish skill per port | All three groups | The release gate in [PLAN.md](../PLAN.md). Showing forecasts without skill would cost trust **(inference)** | The skill table is public, and ports that fail show no forecast |

**P1: makes it useful for decisions**

| ID | Requirement | Serves | Evidence | Done when |
|---|---|---|---|---|
| R9 | Alerts by email, RSS or webhook, chosen per port, for: crossing a tier (80th and 95th percentile); a rapid build-up, with thresholds tuned on history to a stated false-alarm rate; arrivals collapsing while there is no queue; and disruption events (PortWatch, NWS, NHC), as links | Importers, forwarders, journalists | During Hormuz, an empty anchorage was "misleading" ([K+N Hormuz](https://mykn.kuehne-nagel.com/news/article/container-vessels-locked-in-the-persian-gulf)). Journalists relied on vendor counts during the 2024 strike ([NBC 2024 · summary · old](https://www.nbcnews.com/news/us-news/ship-queue-grows-us-ports-dockworker-strike-enters-third-day-rcna173772)). PortWatch already emails disaster alerts ([PortWatch FAQ · summary](https://portwatch.imf.org/pages/faqs)) | The false-alarm rate is measured on 2015–2026 history and published |
| R10 | A wait estimate per vessel: for an IMO number or MMSI, show its state (approaching, waiting since when, at berth) and the days to berth, with an interval | Importers, forwarders | Carrier ETAs miss by 15.4 h on average, and 8.43% are missing ([Tradlinx ETA · vendor](https://www.tradlinx.com/blog/posts/carrier-eta-missing-1-in-12-ocean-shipments)) | The error against actual berthing is published in hours. This needs the live feed, because NOAA data lack destination and ETA ([PLAN.md](../PLAN.md)) |
| R11 | A weekly digest and embeddable charts: ports above normal, the biggest movers, the outlook | Forwarders, journalists | Forwarders already publish weekly updates ([K+N port updates · summary](https://mykn.kuehne-nagel.com/news/article/port-operational-updates-from-25-08-2026)) | The digest can be forwarded as it is, with a link back to the data |
| R12 | A grounded advisor. It answers only from rows returned by tool calls, cites port, date and table, and repeats the lag and coverage flags. It declines questions the data cannot answer, such as dwell, appointments or D&D liability | Importers, journalists | The advisor design in section 5.7 of [PLAN.md](../PLAN.md) | Every number in an answer traces to a row |

**P2: extensions once the core is trusted**

| ID | Requirement | Serves | Evidence |
|---|---|---|---|
| R13 | Emissions at anchor per port-day, computed from waiting hours and class factors as CARB did, with caveats on the method | Researchers, air regulators | CARB used NOAA AIS and ran into the latency problem ([CARB 2023 · old](https://ww2.arb.ca.gov/sites/default/files/2023-02/SPBP_Freight_Congestion_Emissions_Feb2023_ADA.pdf)). Note 05 also recommends this ([05-scope-expansion.md](05-scope-expansion.md)) |
| R14 | A cost-of-waiting calculator with inputs users can edit and sourced defaults: charter rate, fuel at anchor, bunker price, time value of cargo | Importers, journalists | Section 2.1 |
| R15 | Commodity views: tanker and grain queues in the Gulf and the Lower Mississippi, next to USDA's weekly counts | Commodity analysts | Section 1.6 |
| R16 | Landside context (container and rail dwell, gate times), shown as links rather than estimates | Importers, drayage | The bottleneck has moved to the yard and rail ([FreightWaves 9 Dec 2026](https://freightwaves.com/news/port-of-los-angeles-container-dwell-hits-29-7-at-9-days-as-rail-backlog-builds)) |

**Out of scope by design:** terminal berth schedules, cargo value at risk, and hourly feeds good enough for trading.

### 5.2 Metrics

- Lead with waits in days and hours, not counts: the median, the p90 and the age of open waits. Show counts by class beside them.
- Always pair a number with its normal range: the percentile, and the same week last year.
- Report shared anchorages as complexes ([PLAN.md](../PLAN.md)).
- Plot the official BTS series on the same chart wherever it exists.

### 5.3 Horizons

- Show 1, 3, 7 and 14 days, with the emphasis on 3–7 days for planning arrivals **(inference)**.
- 14 days roughly matches the 16-day advance sight of inbound ships under the LA-LB queue ([Rhodes 2025](https://doi.org/10.1016/j.marpolbul.2025.118151)).
- Beyond 14 days, show seasonal context only.

### 5.4 Alert design

- Each alert states what changed, against what normal, how sure we are and what the data cannot see. It links to the rows.
- Group alerts into a daily digest by default, and allow instant alerts per port. **Inference:** alert fatigue is the main risk for a free tool with few users.
- Alert on absence too, when arrivals collapse (R9).

### 5.5 Explanations

- Each number gets a definition, the number of ships behind it, a comparison with normal, its data lag and its caveat flags.
- Forecasts show their drivers (the trend in arrivals, berth throughput, weather), the interval, and their skill against persistence.
- Give each port a one-line summary in plain language for small importers. Do not translate waits into container availability, which depends on landside conditions **(inference)**.

### 5.6 API and downloads

- Read-only endpoints for:
  - ports;
  - daily metrics by port, class and date range;
  - forecasts;
  - vessel status (P1);
  - alerts, as RSS or webhook;
  - bulk files.
- JSON and CSV, a versioned schema, rate limits, and attribution.
- Publish derived aggregates only. Input licences are covered in [05-scope-expansion.md](05-scope-expansion.md).
- [PLAN.md](../PLAN.md) marks some inputs as non-commercial: Global Fishing Watch, and the free tier of Open-Meteo. They need care if commercial importers and forwarders are a first target **(inference)**.

### 5.7 Update cadence

- **Nowcast:** publish once a day at a fixed, stated time. The collector can run hourly, but publishing hourly invites over-reading of noisy counts **(inference)**.
- **Forecasts:** daily.
- **Digest:** weekly.
- **History:** a quarterly NOAA backfill, with revision notes ([PLAN.md](../PLAN.md)).
- **Methods:** versioned. A threshold change triggers a re-run of history and a note.

### 5.8 Risks to these requirements

1. **The live feed.** aisstream.io shuts down on 31 December 2026. The free tier of Open Waters covers 800 square degrees, while the current five subscription boxes total about 890, so they must be redrawn ([PLAN.md](../PLAN.md)). Without a live feed the nowcast is 3–5 months late, which fails all three target groups.
2. **Offshore queues.** Shore AIS misses ships waiting far out (section 3.2). Flag them rather than undercounting silently.
3. **Ground truth.** Validation exists only for container ships at LA-LB and Savannah ([PLAN.md](../PLAN.md)). There is none for tankers or bulkers. USDA loadings and PortWatch calls are partial cross-checks.
4. **Quiet times.** The national queue is near its lows, at 12 ships in the week of 7 December 2026 ([FreightWaves 9 Dec 2026](https://freightwaves.com/news/port-of-los-angeles-container-dwell-hits-29-7-at-9-days-as-rail-backlog-builds)). The product has to earn its place through baselines and alerts, not drama.
5. **Conflicting public numbers.** Publish a crosswalk to the BTS, Marine Exchange and vendor definitions.

## 6. Limits of this research

- **Blocked sites.** Several primary sites refused automated access: BTS, USDOT, USDA AMS, the IMF PortWatch press pages, the Port of LA, Seatrade and AJOT. Claims from them are marked `summary`. The Martin Associates PDF timed out.
- **Not public, or not found:**
  - vendor prices for Kpler, Spire, Linerlytica, project44 and the MarineTraffic API;
  - any survey of what users will pay for congestion data;
  - a comprehensive cost of the 2021-22 queue;
  - fuel burned at anchor by container ships and tankers;
  - FLOW's member list and outputs.
- **No forum evidence** was found.
- **Old sources.** Many core sources date from 2021-22 and are flagged `old`. They describe behavior during a crisis, which may not recur at the same scale.
- **Vendor sources** are flagged, and their numbers are self-reported.
- **Searches were generic.** No project name, person's name, university or email address was used in any query.

## References

All URLs were accessed on 14 December 2026. The status field means:

- **Read:** I read the source myself.
- **Summary:** I saw only a search engine's summary.
- **Secondary:** I read a report that relays another party's data.
- **Old:** about two years old or older.

### Project documents

- **PLAN.md**: this project's plan of record, sections 1, 5 and 6. [../PLAN.md](../PLAN.md). Read.
- **05-scope-expansion.md**: the sibling research note on data sources and licences. [05-scope-expansion.md](05-scope-expansion.md). I read only its summary, and cite it only as a cross-reference.

### US government and regulators

- **BTS indicators**: US DOT Bureau of Transportation Statistics, *Latest Supply Chain and Freight Indicators*, continuously updated. <https://www.bts.gov/freight-indicators>. Summary (HTTP 403). Accessed 14 Dec 2026.
- **BTS Nov 2026**: BTS, *Supply Chain Indicators, November 2026*. <https://www.bts.gov/newsroom/supply-chain-indicators-november-2026>. Summary. Accessed 14 Dec 2026.
- **BTS TSAR 2025**: BTS, *Transportation Statistics Annual Report 2025*, December 2025. <https://www.bts.gov/sites/bts.dot.gov/files/2025-12/BTS_TSAR-2025_Annual-Report_123125.pdf>. Summary. Accessed 14 Dec 2026.
- **BTS PPFS 2025**: BTS, *Port Performance Freight Statistics Program: 2025 Annual Report*, February 2025. <https://www.bts.gov/sites/bts.dot.gov/files/2025-03/BTS_Port-Performance-2025_Annual-Report_for%20web_20250224-1232.pdf>. Summary. Accessed 14 Dec 2026.
- **BTS PPFS 2026**: BTS, news release on the 2026 PPFS annual report to Congress, 2026. <https://www.bts.gov/newsroom/2026-port-performance-freight-statistics-program-annual-report-congress>. Summary. Accessed 14 Dec 2026.
- **BTS PPFS methods**: BTS, PPFS technical documentation, undated. <https://www.bts.gov/PPFS-Tech-Docs>. Summary. Accessed 14 Dec 2026.
- **data.gov queue series**: data.gov, *Weekly Number of Container Ships Awaiting to Dock at All U.S. Ports: July 2021 to September 2023*. <https://catalog-beta.data.gov/dataset/weekly-number-of-container-ships-awaiting-to-dock-at-all-u-s-ports-july-2021-to-septe-2023>. Summary; the page returned 404 when fetched. Accessed 14 Dec 2026.
- **data.gov dwell**: data.gov, monthly average container vessel dwell times at the top 25 US container ports, January 2019 to June 2023. <https://catalog.data.gov/dataset/monthly-average-container-vessel-dwell-times-at-the-top-25-u-s-container-ports-januar-2023>. Summary. Accessed 14 Dec 2026.
- **TRB project**: Transportation Research Board, TRID project record 2499068, completion due February 2026. <https://trid.trb.org/View/2499068>. Summary. Accessed 14 Dec 2026.
- **FLOW launch**: USDOT, *USDOT, supply chain companies launch new data exchange to strengthen supply chains*, March 2022. <https://www.transportation.gov/briefing-room/usdot-supply-chain-companies-launch-new-data-exchange-strengthen-supply-chains>. Summary. Old. Accessed 14 Dec 2026.
- **FLOW FAQ**: USDOT, *Frequently asked questions about FLOW*, undated. <https://www.transportation.gov/mission/office-secretary/office-policy/freight/flow/frequently-asked-questions-about-flow>. Summary. Accessed 14 Dec 2026.
- **FLOW FY2026**: BTS and USDOT, *FLOW Report FY2026*, November 2026. <https://www.bts.gov/sites/bts.dot.gov/files/2026-11/FLOW-Report-FY2026.pdf>. Summary. Accessed 14 Dec 2026.
- **FR 2026-03996**: Federal Register public inspection, renewal notice for the FLOW information collection (ICR 2138-0049), 2 March 2026. <https://public-inspection.federalregister.gov/2026-03996.pdf>. Summary. Accessed 14 Dec 2026.
- **MARAD ports**: US Maritime Administration, *Ports* data and reports, undated. <https://www.maritime.dot.gov/data-reports/ports>. Summary. Accessed 14 Dec 2026.
- **White House Oct 2021**: The White House (archived), fact sheet on efforts to address bottlenecks at the ports of Los Angeles and Long Beach, 13 October 2021. <https://bidenwhitehouse.archives.gov/briefing-room/statements-releases/2021/10/13/fact-sheet-biden-administration-efforts-to-address-bottlenecks-at-ports-of-los-angeles-and-long-beach-moving-goods-from-ship-to-shelf>. Read. Old. Accessed 14 Dec 2026.
- **White House Nov 2021**: The White House (archived), *Recent progress and actions on port congestion*, 10 November 2021. <https://bidenwhitehouse.archives.gov/briefing-room/blog/2021/11/10/recent-progress-and-actions-on-port-congestion>. Read. Old. Accessed 14 Dec 2026.
- **FMC D&D page**: Federal Maritime Commission, *Detention and Demurrage*, with data through Q1 2025. <https://www.fmc.gov/detention-and-demurrage/>. Read. Accessed 14 Dec 2026.
- **FMC 2024 rule**: FMC, *FMC publishes final rule on detention and demurrage billing practices*, 23 February 2024. <https://www.fmc.gov/fmc-publishes-final-rule-on-detention-and-demurrage-billing-practices/>. Read. Old. Accessed 14 Dec 2026.
- **89 FR 14330**: Federal Register, final rule on demurrage and detention billing requirements, 26 February 2024. <https://www.govinfo.gov/content/pkg/FR-2024-02-26/pdf/2024-02926.pdf>. Summary. Old. Accessed 14 Dec 2026.
- **FMC 2025 rule**: Federal Register public inspection, FR Doc. 2025-23920, the FMC rule removing 46 CFR 541.4, published 29 December 2025. <https://public-inspection.federalregister.gov/2025-23920.pdf>. Read. Accessed 14 Dec 2026.
- **FMC FF29**: FMC, *Fact Finding Investigation No. 29, Final Report*, 31 May 2022. <https://www.fmc.gov/wp-content/uploads/2022/06/FactFinding29FinalReport.pdf>. Summary. Old. Accessed 14 Dec 2026.
- **FMC MTDS**: FMC, *Final Recommendations on the Maritime Transportation Data System Requirements*, December 2024. <https://www.fmc.gov/wp-content/uploads/2024/12/Final-Recommendations-on-the-MTDS-Requirements.pdf>. Summary. Old. Accessed 14 Dec 2026.
- **FreightWaves FMC data**: FreightWaves, *FMC building case for new container data-sharing rules*, date not confirmed. <https://www.freightwaves.com/news/fmc-building-case-for-new-container-data-sharing-rules>. Summary. Accessed 14 Dec 2026.
- **USDA GTR Aug 2026**: USDA Agricultural Marketing Service, *Grain Transportation Report*, 13 August 2026. <https://www.ams.usda.gov/sites/default/files/media/GTR08132026.pdf>. Summary. Accessed 14 Dec 2026.
- **USDA GTR Nov 2026**: USDA AMS, *Grain Transportation Report*, 19 November 2026. <https://www.ams.usda.gov/sites/default/files/media/GTR11192026.pdf>. Summary. Accessed 14 Dec 2026.
- **CARB 2021**: California Air Resources Board, fact sheet on San Pedro Bay Ports congestion and anchorage emissions, November 2021. <https://ww2.arb.ca.gov/sites/default/files/2021-11/SPBP_Congestion_Anchorage_Emissions_Final.pdf>. Read. Old. Accessed 14 Dec 2026.
- **CARB 2023**: CARB, update on San Pedro Bay Ports freight congestion emissions, February 2023. <https://ww2.arb.ca.gov/sites/default/files/2023-02/SPBP_Freight_Congestion_Emissions_Feb2023_ADA.pdf>. Read. Old. Accessed 14 Dec 2026.
- **NTSB**: National Transportation Safety Board, investigation DCA22FM001 (Marine Investigation Report MIR-24-01), 2024. <https://www.ntsb.gov/investigations/Pages/DCA22FM001.aspx>. Read. Old. Accessed 14 Dec 2026.
- **Port of LA dwell fee**: Port of Los Angeles, news release on the container dwell fee, 26 August 2022. <https://portoflosangeles.org/references/2022-news-releases/news_082622_dwell_fee>. Summary. Old. Accessed 14 Dec 2026.
- **Port of LA Horizon**: Port of Los Angeles, news release on the Port Optimizer Horizon tool, 19 July 2021. <https://portoflosangeles.org/references/news_071921_ct_horizon>. Summary. Old. Accessed 14 Dec 2026.
- **Port of LA 2021 inventory**: Port of Los Angeles, news release on the 2021 air emissions inventory, 6 October 2022. <https://portoflosangeles.org/references/news_100622_aei>. Summary. Old. Accessed 14 Dec 2026.

### Queue operators, research and international bodies

- **MX SoCal 2021**: Marine Exchange of Southern California, Pacific Merchant Shipping Association and Pacific Maritime Association, release and executive summary on container vessel queuing, 11 November 2021. <https://mxsocal.org/assets/pdf/web-container-vessel-queuing-release-final-and-executive-summary.pdf>. Read. Old. Accessed 14 Dec 2026.
- **Rhodes 2025**: Rhodes et al., study of the San Pedro Bay container vessel queuing system and its emissions effects, *Marine Pollution Bulletin* 218:118151, 2025. <https://doi.org/10.1016/j.marpolbul.2025.118151>. Read. Some co-authors administer the queue system, and the data are proprietary. Accessed 14 Dec 2026.
- **IMO 2020**: International Maritime Organization, news on the Just In Time Arrival Guide, 11 August 2020. <https://imo.org/en/MediaCentre/Pages/WhatsNew-1502.aspx>. Read. Old. Accessed 14 Dec 2026.
- **IMF PortWatch launch**: IMF, Press Release 23/390, on the IMF and University of Oxford launching PortWatch, 13 November 2023. <https://imf.org/en/News/Articles/2023/11/13/pr23390-imf-university-oxford-launch-portwatch-platform-monitor-simulate-trade-disruptions>. Summary. Old. Accessed 14 Dec 2026.
- **PortWatch FAQ**: IMF PortWatch, *FAQs*, undated. <https://portwatch.imf.org/pages/faqs>. Summary. Accessed 14 Dec 2026.
- **World Bank PortWatch notebook**: World Bank, *Alternative data for crisis*, maritime port activity notebook, undated. <https://worldbank.github.io/alternative-data-for-crisis/notebooks/disruptions-business-trade/maritime-port-activity.html>. Summary. Accessed 14 Dec 2026.
- **IMF WP 25/93**: IMF Working Paper 25/93, *Nowcasting global trade from space*, May 2025. <https://www.imf.org/en/publications/wp/issues/2025/05/16/nowcasting-global-trade-from-space-566957>. Summary. Accessed 14 Dec 2026.
- **IMF WP 26/99**: IMF Working Paper 26/99, *Nowcasting country-level trade estimates using IMF PortWatch*, May 2026. <https://www.imf.org/en/publications/wp/issues/2026/05/19/nowcasting-country-level-trade-estimates-using-imf-portwatch-576176>. Read. Accessed 14 Dec 2026.
- **IMF WP 26/26**: IMF Working Paper 26/26, on AIS-measured shipping delays and US inflation, 2026. <https://www.imf.org/-/media/files/publications/wp/2026/english/wpiea2026026-source-pdf.pdf>. Summary. Accessed 14 Dec 2026.
- **World Bank CPPI**: World Bank, *Container Port Performance Index*, undated page. <https://www.worldbank.org/en/topic/transport/publication/cppi>. Summary. Accessed 14 Dec 2026.
- **NY Fed GSCPI**: Federal Reserve Bank of New York, Liberty Street Economics, *A new barometer of global supply chain pressures*, January 2022. <https://libertystreeteconomics.newyorkfed.org/2022/01/a-new-barometer-of-global-supply-chain-pressures>. Summary. Old. Accessed 14 Dec 2026.
- **FEDS Notes 2022**: Federal Reserve Board, FEDS Notes, on bottlenecks, shortages and soaring prices in the US economy, 24 June 2022. <https://www.federalreserve.gov/econres/notes/feds-notes/bottlenecks-shortages-and-soaring-prices-in-the-us-economy-20220624.htm>. Read. Old. Accessed 14 Dec 2026.
- **St. Louis Fed 2022**: Federal Reserve Bank of St. Louis, On the Economy, *Do congested ports cause higher shipping costs?*, 19 April 2022. <https://www.stlouisfed.org/on-the-economy/2022/apr/do-congested-ports-cause-higher-shipping-costs>. Read. Old. Accessed 14 Dec 2026.
- **NBER Digest 2024**: NBER Digest, *Supply chain disruptions and pandemic-era inflation*, April 2024. <https://www.nber.org/digest/202404/supply-chain-disruptions-and-pandemic-era-inflation>. Summary. Old. Accessed 14 Dec 2026.
- **Hummels & Schaur**: D. Hummels and G. Schaur, *Time as a Trade Barrier*, NBER Working Paper 17758 (2012), published in the *American Economic Review* in 2013. <https://www.nber.org/papers/w17758>. Summary. Old. Accessed 14 Dec 2026.
- **Kiel Trade Indicator**: Kiel Institute for the World Economy, *Kiel Trade Indicator*, undated. <https://ifw-kiel.de/index.php?id=10>. Summary. Accessed 14 Dec 2026.
- **CESifo 10930**: CESifo Working Paper 10930, a high-frequency AIS congestion index, date not confirmed. <https://www.cesifo.org/DocDL/cesifo1_wp10930.pdf>. Summary. Accessed 14 Dec 2026.
- **Zhang 2024**: Zhang et al., *Maritime Policy & Management* 51(5):669–697, 2024. <https://ideas.repec.org/a/taf/marpmg/v51y2024i5p669-697.html>. Summary. Old. Accessed 14 Dec 2026.
- **ADB-KMI**: Asian Development Bank and Korea Maritime Institute, methodology for port traffic, undated. <https://aric.adb.org/database/porttraffic/methodology>. Summary. Accessed 14 Dec 2026.
- **Martin/PMA 2022**: Martin Associates for the Pacific Maritime Association, congestion report, May 2022. <https://pmanet.org/wp-content/uploads/2025/03/Martin-Congestion-Report-May-2022.pdf>. Summary; the PDF timed out. Old. Accessed 14 Dec 2026.

### Industry, vendors and trade press

- **Kpler method**: Kpler Help Center, *Congestion methodology*, updated 30 September 2026. <https://help.kpler.com/en/articles/4533779-congestion-methodology>. Read. Vendor. Accessed 14 Dec 2026.
- **Kpler guide**: Kpler blog, port congestion guide covering measurement, causes and impact, 25 November 2025. <https://kpler.com/blog/port-congestion-guide-measurement-causes-impact>. Read. Vendor. Accessed 14 Dec 2026.
- **K+N Hormuz**: Kuehne+Nagel, *Container vessels locked in the Persian Gulf*, 2026; the page shows no date. <https://mykn.kuehne-nagel.com/news/article/container-vessels-locked-in-the-persian-gulf>. Read. Accessed 14 Dec 2026.
- **K+N port updates**: Kuehne+Nagel, *Port operational updates from 25-08-2026*. <https://mykn.kuehne-nagel.com/news/article/port-operational-updates-from-25-08-2026>. Summary. Accessed 14 Dec 2026.
- **K+N indicator via AJOT**: AJOT, on the launch of a new Kuehne+Nagel sea freight disruption indicator, date not confirmed. <https://www.ajot.com/news/new-kuehnenagel-sea-freight-disruption-indicator-points-to-persistent-supply-chain-challenges>. Summary; secondary. Old. Accessed 14 Dec 2026.
- **C.H. Robinson Nov 2026**: C.H. Robinson, November 2026 freight market update on drayage, 5 November 2026. <https://www.chrobinson.com/en-gb/resources/insights-and-advisories/north-america-freight-insights/nov-2026-freight-market-update/drayage/>. Read. Accessed 14 Dec 2026.
- **C.H. Robinson via gCaptain**: gCaptain, *Port congestion ties up 12% of global container shipping capacity*, reporting C.H. Robinson's October Edge Report, 2 October 2026. <https://gcaptain.com/port-congestion-ties-up-12-of-global-global-container-shipping-capacity/>. Read; secondary. Accessed 14 Dec 2026.
- **Tradlinx ETA**: Tradlinx blog, on carrier ETAs missing in 1 in 12 ocean shipments, 7 October 2026. <https://www.tradlinx.com/blog/posts/carrier-eta-missing-1-in-12-ocean-shipments>. Read. Vendor. Accessed 14 Dec 2026.
- **DC Velocity 2026**: DC Velocity, *Study: ocean carrier ETAs are often inaccurate or missing completely*, 7 October 2026. <https://www.dcvelocity.com/transportation/maritime-ocean/study-ocean-carrier-etas-are-often-inaccurate-or-missing-completely>. Read; secondary of the Tradlinx study. Accessed 14 Dec 2026.
- **Tradlinx release**: Business Wire India via UNI India, on Tradlinx separating anchorage time from berth time, 1 December 2026 (date read as dd/mm). <https://www.uniindia.com/business-wire-india/tradlinx-separates-anchorage-from-berth-to-help-shippers-act-on-port-delays-102918/262598>. Read. Vendor press release. Accessed 14 Dec 2026.
- **Tradlinx PCI**: Tradlinx blog, on its Port Congestion Index tracking 1,253 ports, date not confirmed. <https://www.tradlinx.com/blog/posts/tradlinx-tracks-global-congestion-across-1253-ports-with-the-port-congestion-index>. Summary. Vendor. Accessed 14 Dec 2026.
- **Beacon**: Beacon, *How accurate were ETAs in 2025 for ocean freight?*, 2026. <https://www.beacon.com/resources/how-accurate-were-etas-in-2025-for-ocean-freight>. Summary. Vendor. Accessed 14 Dec 2026.
- **Loadstar**: The Loadstar, on supply chain visibility ROI in 2025, 2025. <https://theloadstar.com/supply-chain-visibility-roi-in-2025-what-buyers-should-know/>. Summary. Accessed 14 Dec 2026.
- **project44 data quality**: FreightWaves, *Common misconceptions impede actionable ocean visibility*, with project44, date not confirmed. <https://www.freightwaves.com/news/common-misconceptions-impede-actionable-ocean-visibility>. Summary. Vendor. Accessed 14 Dec 2026.
- **project44 2021**: FreightWaves, on the launch of project44's Port Intel, 16 March 2021. <https://www.freightwaves.com/?p=326552>. Read. Old. Accessed 14 Dec 2026.
- **Portcast**: Portcast, *Global port congestion tracker*, undated. <https://www.portcast.io/global-port-congestion-tracker>. Summary. Vendor. Accessed 14 Dec 2026.
- **Wabtec**: Wabtec, *Port Optimizer* product page, undated. <https://www.wabteccorp.com/digital-electronics/network-logistics/port-optimizer>. Summary. Vendor. Accessed 14 Dec 2026.
- **PortXchange**: PortXchange, shipping decarbonization page, undated. <https://port-xchange.com/shipping-decarbonization/>. Read. Vendor. Accessed 14 Dec 2026.
- **Splash247**: Splash247, *Just-in-time port calls could slash boxship emissions by at least 5%*, reporting a PortXchange study, date not confirmed. <https://splash247.com/just-in-time-port-calls-could-slash-boxship-emissions-by-at-least-5/>. Summary. Vendor study. Accessed 14 Dec 2026.
- **BIMCO JIT 2021**: BIMCO, *Just in Time Arrival Clause for Voyage Charter Parties 2021*. <https://www.bimco.org/contractual-affairs/bimco-clauses/current-clauses/just-in-time-arrival-clause-for-voyage-charter-parties-2021/>. Summary. Old. Accessed 14 Dec 2026.
- **BIMCO 2026**: BIMCO, news on a draft virtual notice of readiness and JIT clause, 21 August 2026. <https://www.bimco.org/news-insights/bimco-news/2026/08/21-virtual-nor/>. Read. Accessed 14 Dec 2026.
- **New ConTex wk 40**: New ConTex container charter index commentary for week 40 of 2026, hosted by Hellenic Shipping News, 2 October 2026. <https://www.hellenicshippingnews.com/wp-content/uploads/2026/10/New-Contex-Commentary-2026-week-40.pdf>. Read. Accessed 14 Dec 2026.
- **Baltic via ShipUniverse**: ShipUniverse, Baltic Exchange dry bulk earnings for 13 November 2026. <https://www.shipuniverse.com/?p=27832>. Read; secondary of the Baltic Exchange. Accessed 14 Dec 2026.
- **OpEx via ShipUniverse**: ShipUniverse, comparison of vessel operating expenses as reported by companies, 11 November 2026. <https://www.shipuniverse.com/?p=27573>. Read; secondary of company reports. Accessed 14 Dec 2026.
- **Frontline Q1 2026**: Yahoo Finance, coverage of Frontline's Q1 2026 earnings, May 2026. <https://finance.yahoo.com/markets/stocks/articles/frontline-fro-q1-2026-earnings-155604564.html>. Read; secondary of company results. Accessed 14 Dec 2026.
- **DHT Q4**: Seatrade Maritime, *DHT books 68% of VLCC Q4 spot days at a staggering \$579,900 average*, Q4 2026. <https://www.seatrade-maritime.com/tankers/dht-books-68-of-vlcc-q4-spot-days-at-a-staggering-579-900-average>. Summary. Accessed 14 Dec 2026.
- **maritimepage**: Maritime Page, on how much fuel a cargo ship uses, September 2026. <https://maritimepage.com/fuel-consumption-how-much-fuel-cargo-ship-use/>. Read; a trade explainer. Accessed 14 Dec 2026.
- **ENGINE Dec 2026**: ENGINE, *Americas market update 11 Dec*, 11 December 2026. <https://engine.online/news/americas-market-update-11-dec-856c>. Summary for the price figure. Accessed 14 Dec 2026.
- **Clarksons 2021**: Clarksons Research, *Congestion index reaches new high*, 21 October 2021. <https://www.clarksons.com/home/news-and-insights/2021/congestion-index-reaches-new-high/>. Read. Old. Accessed 14 Dec 2026.
- **Container xChange via AJOT**: AJOT, reporting Container xChange data, on average demurrage and detention charges dipping 25% globally in 2023 with 7 US ports ranking highest, early 2024. <https://www.ajot.com/news/average-demurrage-and-detention-charges-witness-a-25-dip-globally-in-2023-7-u.s-ports-rank-highest>. Summary; secondary. Old. Accessed 14 Dec 2026.
- **Dimerco**: Dimerco, *Why is port congestion not easing?*, date not confirmed. <https://dimerco.com/blog-post/why-is-port-congestion-not-easing/>. Summary. Accessed 14 Dec 2026.
- **Sea-Intelligence services**: Sea-Intelligence, *Services*, undated. <https://www.sea-intelligence.com/services>. Read. Vendor. Accessed 14 Dec 2026.
- **Sea-Intelligence via FreshPlaza**: FreshPlaza, *Global liner schedule reliability slips to 62.8% in December 2025*, early 2026. <https://www.freshplaza.com/north-america/article/9805174/global-liner-schedule-reliability-slips-to-62-8-in-december-2025/>. Summary; secondary. Accessed 14 Dec 2026.
- **Watchdesk**: Watchdesk newsletter, port and terminal waits for 14 September 2026, relaying Hapag-Lloyd data. <https://buttondown.com/watchdesk/archive/triple-14-ports-2026-09-14/>. Summary; secondary. Accessed 14 Dec 2026.
- **SONAR Quick Rates**: FreightWaves, on SONAR launching self-serve Quick Rates, date not confirmed. <https://www.freightwaves.com/news/sonar-launches-self-serve-quick-rates-freight-intelligence-without-the-sales-call>. Read. Vendor. Accessed 14 Dec 2026.
- **SONAR SCI**: FreightWaves SONAR, SCI service packages (PDF), January 2025. <https://knowledge.gosonar.com/wp-content/uploads/2025/01/SCI-Service-Packages.pdf>. Read. Vendor. Old. Accessed 14 Dec 2026.
- **Drewry CCI 2026**: Drewry, *Container Capacity Insight* product brochure, April 2026. <https://www.drewry.co.uk/AcuCustom/Sitename/DAM/032/Drewry_Container_Capacity_Insight_Product_Brochure_April_20261.pdf>. Read. Vendor. Accessed 14 Dec 2026.
- **VesselFinder**: VesselFinder, premium plans, undated. <https://www.vesselfinder.com/get-premium>. Read. Vendor. Accessed 14 Dec 2026.
- **G2 MarineTraffic**: G2, pricing page for Kpler MarineTraffic, undated. <https://g2.com/products/kpler-marinetraffic/pricing>. Summary. Accessed 14 Dec 2026.
- **Delaware River exchange**: Maritime Exchange for the Delaware River and Bay, website, undated. <https://maritimedelriv.com>. Summary. Accessed 14 Dec 2026.
- **Business Insurance 2021**: Business Insurance, *Port logjams exacerbate supply chain risks*, 1 November 2021. <https://www.businessinsurance.com/port-logjams-exacerbate-supply-chain-risks/>. Read. Old. Accessed 14 Dec 2026.
- **ANZIIF 2026**: ANZIIF (Covered), on the global port congestion crisis and its implications for marine cargo insurance, 5 March 2026. <https://anziif.com/professional-development/articles/2026/03/global-port-congestion-crisis-implications-for-marine-cargo-insurance>. Read. The author is from a cargo-risk vendor. Accessed 14 Dec 2026.
- **Allianz 2021**: Allianz Commercial, *Shipping Safety 21*, supply chain section, 2021. <https://commercial.allianz.com/news-and-insights/expert-risk-articles/shipping-safety-21-supply-chain.html>. Summary. Old. Accessed 14 Dec 2026.
- **AM Best**: AM Best news article 314271, date not confirmed. <https://news.ambest.com/articlecontent.aspx?refnum=314271>. Summary. Old. Accessed 14 Dec 2026.

### News and secondary reports

- **FreightWaves Nov 2021**: FreightWaves, on the California port pileup still growing but out of sight over the horizon, 23 November 2021. <https://www.freightwaves.com/news/california-port-pileup-still-piling-up-but-out-of-sight-over-horizon>. Read. Old. Accessed 14 Dec 2026.
- **FreightWaves Dec 2021**: FreightWaves, *It's official: 96 container ships are waiting to dock at SoCal ports*, 5 December 2021. <https://www.freightwaves.com/news/its-official-96-container-ships-are-waiting-to-dock-at-socal-ports>. Read. Old. Accessed 14 Dec 2026.
- **FreightWaves dwell fee**: FreightWaves, on LA and Long Beach delaying excess container dwell fees until 29 November, November 2021. <https://www.freightwaves.com/news/la-long-beach-ports-delay-excess-container-dwell-fees-until-nov-29>. Summary. Old. Accessed 14 Dec 2026.
- **FreightWaves Savannah**: FreightWaves, on the Port of Savannah clearing record volumes despite a vessel backlog, 2022. <https://www.freightwaves.com/news/port-of-savannah-clearing-record-volumes-despite-vessel-backlog>. Summary. Old. Accessed 14 Dec 2026.
- **FreightWaves CPPI**: FreightWaves, on Southern California ports ranking last on a global efficiency index, 2022. <https://www.freightwaves.com/news/southern-california-ports-rank-dead-last-on-global-efficiency-index?p=432361>. Summary. Old. Accessed 14 Dec 2026.
- **FreightWaves 9 Dec 2026**: FreightWaves, on Port of Los Angeles container dwell reaching 29.7% at 9+ days as a rail backlog builds, 9 December 2026. <https://freightwaves.com/news/port-of-los-angeles-container-dwell-hits-29-7-at-9-days-as-rail-backlog-builds>. Read. Accessed 14 Dec 2026.
- **Transport Topics 2026**: Transport Topics, ports report, 2 July 2026. <https://www.ttnews.com/articles/ports-may-2026>. Read. Accessed 14 Dec 2026.
- **FashionUnited Nov 2026**: FashionUnited, on US ports facing congestion as an extended retail import peak winds down, reporting the NRF and Hackett Global Port Tracker, November 2026. <https://fashionunited.com/news/retail/us-ports-face-congestion-as-extended-retail-import-peak-winds-down/2026110975659>. Read; secondary. Accessed 14 Dec 2026.
- **GPB 2022**: Georgia Public Broadcasting, on Savannah's port breaking cargo records amid an import surge, 26 July 2022. <https://www.gpb.org/news/2022/07/26/savannah-port-breaks-cargo-records-amid-import-surge>. Summary. Old. Accessed 14 Dec 2026.
- **NBC 2024**: NBC News, on the ship queue growing at US ports as the dockworker strike entered its third day, October 2024. <https://www.nbcnews.com/news/us-news/ship-queue-grows-us-ports-dockworker-strike-enters-third-day-rcna173772>. Summary. Old. Accessed 14 Dec 2026.
- **gCaptain 2024**: gCaptain, on ships queueing at ports as the US dockworker strike entered its third day, October 2024. <https://gcaptain.com/ships-queue-at-ports-as-u-s-dockworker-strike-enters-third-day>. Summary. Old. Accessed 14 Dec 2026.
- **gCaptain Oakland**: gCaptain, on the Los Angeles and Long Beach queuing process being expanded to Oakland, January 2022. <https://gcaptain.com/los-angeles-and-long-beach-ship-queuing-process-expanded-to-oakland>. Summary. Old. Accessed 14 Dec 2026.
- **Maritime Executive 2021**: The Maritime Executive, on port congestion prompting Hapag-Lloyd and CMA CGM to drop Savannah calls, 13 October 2021. <https://maritime-executive.com/article/port-congestion-prompts-hapag-and-cma-cgm-to-drop-savannah-port-calls>. Read. Old. Accessed 14 Dec 2026.
- **UCL via Maritime Executive**: The Maritime Executive, on a UCL and UMAS study finding that just-in-time arrival could improve fuel efficiency by 10–25%, December 2024. <https://maritime-executive.com/article/study-just-in-time-arrival-could-improve-fuel-efficiency-10-25-percent>. Read; secondary. Old. Accessed 14 Dec 2026.
- **project44 via Maritime Executive**: The Maritime Executive, on port congestion costing shippers millions in added interest expenses, using project44 data, 2021. <https://www.maritime-executive.com/article/port-congestion-cost-shippers-millions-in-added-interest-expenses>. Summary; secondary. Old. Accessed 14 Dec 2026.
- **Hellenic Shipping News waiting**: Hellenic Shipping News, on waiting time in port as a major inefficiency and GHG savings opportunity, date not confirmed. <https://www.hellenicshippingnews.com/waiting-time-in-port-represents-major-inefficiency-and-ghg-savings-opportunity-for-international-shipping/>. Summary. Accessed 14 Dec 2026.
- **HSN crude**: Hellenic Shipping News, on US crude oil exports surging to a record as tankers flocked to the Gulf Coast during the Iran war, 2026. <https://www.hellenicshippingnews.com/u-s-crude-oil-exports-surge-to-record-as-tankers-flock-to-gulf-coast-during-iran-war/>. Summary. Accessed 14 Dec 2026.
- **RBN Nov 2026**: RBN Energy, *Crude Voyager* weekly, 24 November 2026. <https://rbnenergy.com/my-content/reports/market-reports/crude-voyager/weekly-2026-11-24>. Summary. Accessed 14 Dec 2026.
- **BGOV**: Bloomberg Government, Texas brief, on a supertanker squeeze crimping US oil exports, 2026. <https://news.bgov.com/texas-brief/supertanker-squeeze-crimping-us-oil-exports-texas-port-ceo-says>. Summary. Accessed 14 Dec 2026.
- **Bloomberg via gCaptain**: gCaptain, reporting Bloomberg and Flexport data, on East and Gulf Coast ports gaining as retailers rewire shipping routes, 1 September 2022. <https://gcaptain.com/east-and-gulf-coast-ports-gain-as-retailers-rewire-shipping-routes/>. Read; secondary. Old. Accessed 14 Dec 2026.
- **WSJ via NACS**: NACS, relaying The Wall Street Journal, on US retailers chartering vessels to skirt delays, 12 October 2021. <https://www.convenience.org/Stay-Current/News/2021/Oct/12/3-US-Retail-Charter-Vessel-Skirt-Delays_Operations>. Read; secondary. Old. Accessed 14 Dec 2026.
- **American Shipper**: FreightWaves (American Shipper archive), on shippers and BCOs diverting cargo to avoid West Coast port congestion; the page is dated 2015. <https://www.freightwaves.com/news/shippers-and-bcos-divert-cargo-to-avoid-west-coast-port-congestion>. Read. Old, very. Accessed 14 Dec 2026.
- **CNN via Entrepreneur**: Entrepreneur, relaying CNN, on the shipping port backlog, 2021. <https://www.entrepreneur.com/business-news/shipping-port-backlog-to-continue-at-least-through/393379>. Summary; secondary. Old. Accessed 14 Dec 2026.
- **UConn**: UConn Today, on losses to California agricultural exports during the 2021 shipping disruptions, date not confirmed. <https://today.uconn.edu/?p=180438>. Summary. Old. Accessed 14 Dec 2026.
