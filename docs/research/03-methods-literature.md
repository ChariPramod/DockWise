# Measuring and forecasting port congestion from AIS: literature and methods review

Research note 03 · prepared 14 December 2026 · covers questions (a)–(f) of the research brief · reading-status tags are explained after the summary

## Executive summary

1. **Detection is not the main risk.** The best-validated published pipeline is the IMF's, and its rules are close to this pipeline's: stops under 0.5 kn plus nav status, weighted DBSCAN, then a random-forest filter. It captured 94.3% of official US port calls, and its misses cluster in bulk carriers, lightering and riverine ports ([Cerdeiro et al. 2020](https://www.imf.org/en/publications/wp/issues/2020/05/14/world-seaborne-trade-in-real-time-a-proof-of-concept-for-building-ais-based-nowcasts-from-49393)).
2. **AIS shows only the visible queue.** Terrestrial AIS reaches about 50 nm, so it misses ships held far offshore, slowed to arrive later ("virtual arrival"), or drifting in holding areas. The LA–LB offshore queuing system from November 2021 is the textbook case, and it fits the pipeline's 0.65 correlation after 16 Nov 2021 ([FreightWaves 2021](https://www.freightwaves.com/news/its-official-96-container-ships-are-waiting-to-dock-at-socal-ports); [PLAN.md](../PLAN.md)).
3. **The BTS benchmark is partly AIS-derived.** "Awaiting berths" comes from MARAD and the Marine Exchange of SoCal, and "anchored" is MARAD's Tuesday snapshot of AIS nav status. Both count containerships only, while the pipeline counts all cargo ships. A correlation of 0.95–0.985 therefore validates plumbing, not ground truth ([BTS dataset y5ut-ibwt](https://data.bts.gov/Research-and-Statistics/Supply-Chain-and-Freight-Indicators/y5ut-ibwt)).
4. **Official definitions match the pipeline's episodes.** The World Bank/S&P CPPI splits a port call into six timestamps. Its "arrival hours" (anchorage or pilot station to start of cargo work) are the closest official analogue of the wait-then-berth episodes ([CPPI methodology note 2026](https://thedocs.worldbank.org/en/doc/aac122f6df85534428d66a7b9af4b7f6-0400012026/original/CPPI-Methodology-Note.pdf)). PortWatch and UNCTAD publish port calls or time in port; none publishes daily US queue forecasts.
5. **No published benchmark exists to beat.** I found no study that benchmarks AIS queue-length forecasts against persistence or seasonal-naive baselines. Published accuracies ("95.57%", AUC 0.76) come without defined metrics or strong baselines ([Zhang et al. 2025](https://doi.org/10.1080/03088839.2025.2483993); [Xue et al. 2026](https://arxiv.org/abs/2603.04818)). A rolling-origin benchmark at 30 ports that respects publication lag would itself be a contribution.
6. **Pool one model across ports.** For about 30 short, related count series, the best transferable evidence favours one pooled gradient-boosted model, placed behind naive, AR(1) and stock-flow queue-balance baselines ([M5](https://doi.org/10.1016/j.ijforecast.2021.11.013); [Montero-Manso & Hyndman 2021](https://doi.org/10.1016/j.ijforecast.2021.03.004)). Zero-shot foundation models (Chronos-2, TiRex, TimesFM) are cheap CPU challengers.
7. **Skill has to come from queue state.** Arrivals in this data are near-Poisson ([PLAN.md](../PLAN.md)), so forecast skill must come from the current queue and berth throughput. Expect it mainly at 1–7 days and at congested ports. In the calm 2024–25 regime, many ports will not beat damped persistence with an interval that excludes zero (my judgement; I found no published number).
8. **Model per-vessel waits as survival.** Ships still waiting at the forecast origin are right-censored. About 22% of waits do not berth at the attributed port, which is a competing outcome. Use discrete-time hazards on vessel-hours and XGBoost AFT, and evaluate with Uno's C, integrated Brier score and D-calibration. I found no applied survival study of AIS waiting times.
9. **Disruption detection has a working US template.** Studies flag days when cargo-vessel counts fall at least 20% below normal, or below a 90% trend-plus-season prediction interval. Hurricane disruptions last a median 5–6 days, plus about 2 days per extra metre of surge ([Verschuur et al. 2020](https://doi.org/10.1016/j.trd.2020.102393); [Li, Zhang & Wang 2023](https://rosap.ntl.bts.gov/view/dot/73003)). Add CUSUM or BOCPD on residuals, and score per event, never with point adjustment.
10. **The biggest risks are evaluation risks.** These are: training on the quarterly archive but serving from a live feed; publication-lag leakage; episode labels that use future berthing; thresholds tuned on Savannah; MAPE on low counts; detection rates claimed from about ten events; and two mostly calm years of history (backfill 2021–23).

---

## How to read this review

**Reading-status tags.** Each source carries one tag:

| Tag | Meaning |
|---|---|
| [F] | Full text read. For official notes and datasets, the complete document or the metadata and data were inspected. |
| [P] | Partial full text: specific sections or tables were read. |
| [A] | Abstract only. |
| [A+S] | Abstract read; specific figures come from a secondary summary of the full text. Verify before quoting. |
| [S] | Secondary report: press, blog, search-result snippet, or API or help pages seen only via snippets. |
| [M] | Bibliographic metadata only. |
| [K] | Standard methods reference cited from background knowledge. Its identifier was checked to resolve on 14 Dec 2026, but it was not re-read for this review. |

**Age flags.** [old→X] means older than about five years and superseded by X. [old, current] means older than about five years but still the reference.

**Search hygiene.** Searches used generic topic terms only, and primary sources were preferred. Every DOI below was checked against doi.org. Some publisher pages and official sites (bts.gov, imf.org article pages, Bloomberg) block automated access; where that forced reliance on snippets, the tag says so.

**Gaps I could not close:**
- Paywalled full texts: most Elsevier, Taylor & Francis, Springer and IEEE items are [A].
- The BTS Port Performance handbook (HTTP 403).
- GFW technical documentation (HTTP 404).
- The CPPI annex dataset: the link was found but not opened.

---

## (a) Port-call, berth and anchorage detection

### a1. Published pipelines

| Pipeline | Stop rule | Spatial model | Validation reported | Read |
|---|---|---|---|---|
| IMF port calls ([Cerdeiro, Komaromi, Liu & Saeed 2020, IMF WP/20/57](https://www.imf.org/en/publications/wp/issues/2020/05/14/world-seaborne-trade-in-real-time-a-proof-of-concept-for-building-ais-based-nowcasts-from-49393)) | AIS down-sampled to hourly. Candidate stop: speed < 0.5 kn and nav status "moored"; "anchored" also used for large bulk carriers and tankers | Weighted DBSCAN (ε = 2 km, N = 1,000), then convex hulls of port areas; random-forest port-call classifier | Classifier: accuracy 91.3%, precision 89.4%, recall 91.1% (472,085 labelled visits). Against USACE/CBP entrance records (IMO match within ±2 days): 94.3% of official US calls captured. False-negative rate: 2.79% containerships, 9.22% bulk, 6.03% oil/chemical tankers, 17.95% self-discharging bulk. 52.6% of AIS-detected visits had no official counterpart (the authors note these are not necessarily false). Stated limits: constant-density DBSCAN (OPTICS suggested), riverine ports, lightering | [F] [old, current: basis of PortWatch] |
| [Global Fishing Watch anchorages](https://globalfishingwatch.org/datasets-and-code-anchorages/) | Stationary = moved < 0.5 km in ≥ 12 h. Visit stops start below 0.2 kn and end above 0.5 kn; gaps ≥ 4 h flagged | S2 level-14 cells (~0.5 km) used by ≥ 20 distinct stationary vessels become anchorages: > 160,000 anchorages grouped into ~32,000 ports. Port entry within 3 km, exit beyond 4 km | No accuracy figures on the dataset page. Port-visit events cover all vessel types, carry confidence levels 1–4 and appear about 72 h late ([events API](https://globalfishingwatch.org/our-apis/documentation/docs/v3/events); [data caveats](https://api-doc.globalfishingwatch.org/our-apis/documentation/docs/v3/general-api-doc/data-caveats)) | [F] page; [S] API |
| [CSO Ireland port visits](https://www.cso.ie/en/releasesandpublications/fp/fp-pvrts/portvisitsusingreal-timeshippingdata/datasourcemethodsandquality/) | Stops inside port geofences; satellite plus terrestrial AIS from the UN Global Platform | H3 resolution 10 (~150 m), k-ring 3 | Dublin: 128/128 vessels found; 110/128 with the correct number of arrivals; 12 over-counts in 622 calls (1.9%), caused by repeated stops | [F] |
| [Yan, Cheng, He & Yang 2022](https://doi.org/10.1016/j.oceaneng.2022.111004) | Stop-extraction rules | Random forest (15 features) labels stops as berth or anchorage | Stop detection: accuracy 0.94, recall 0.91, F1 0.92. Berth-vs-anchorage: accuracy 0.93, κ 0.87 | [A] |
| [Peng, Bai, Yang, Yuen & Wu 2023](https://doi.org/10.1080/03088839.2022.2057608) | Low-speed points | DBSCAN plus convex hulls for berths and anchorages | Areas built from 3,957 containerships at the top 20 ports, Mar–Apr 2017, then fed to LSTM congestion prediction (§c) | [A] |
| [Hadjipieris, Dimitriou & Arandjelović 2025](https://doi.org/10.3390/s25226845) ([arXiv](https://arxiv.org/abs/2505.12046)) | Stationary points | DBSCAN plus Gaussian mixtures to place individual berths | A Bhattacharyya-based score of 0.85 against reference berth positions (metric direction not checked) | [A] |
| [Qiang, Niu, Peng, Li & Yang 2026, "PortMiner"](https://doi.org/10.1016/j.tre.2026.104715) | Not checked | Unsupervised extraction of port functional areas | Not checked | [M] |
| [Belcore & Polimeni 2026](https://doi.org/10.3389/ffutr.2025.1735788) | Rule-based | Splits one container terminal's AIS into underway, anchoring and at-berth stages (Port of Los Angeles, per snippets) | Not checked | [S] |
| [Millefiori, Zissis, Cazzanti & Arcieri 2016](https://doi.org/10.1109/ICDMW.2016.0060) | Not checked | Kernel density estimation of port operating areas | Not checked | [S] [old→Hadjipieris 2025; PortMiner 2026] |

The clustering primitives are all [K] [old, current]:
- DBSCAN ([Ester, Kriegel, Sander & Xu 1996](https://cdn.aaai.org/KDD/1996/KDD96-037.pdf))
- OPTICS ([Ankerst et al. 1999](https://doi.org/10.1145/304181.304187))
- ST-DBSCAN ([Birant & Kut 2007](https://doi.org/10.1016/j.datak.2006.01.013))
- HDBSCAN ([Campello, Moulavi & Sander 2013](https://doi.org/10.1007/978-3-642-37456-2_14))

HDBSCAN and OPTICS remove the constant-density limitation that the IMF authors flag for DBSCAN.

### a2. Reliability of manually entered AIS fields

- **Navigational status is set by the crew and often goes stale.**
  - [Harati-Mokhtari, Wall, Brooks & Wang 2007](https://doi.org/10.1017/S0373463307004298) compared AIS broadcasts with observations from vessel traffic services. They documented errors in navigational status and other manually entered fields [S] [old; I found no newer study that quantifies status error rates].
  - [Emmens, Amrit, Abdi & Ghosh 2021](https://doi.org/10.1016/j.eswa.2021.114975) review AIS data quality and advise corroborating AIS with other sources [A].
  - **Implication (my heuristic):** use status only as corroboration and require kinematic stationarity. Treat "moored" at speed, or "under way" while stationary at a berth, as stale.
- **Declared destination is unreliable.**
  - Nearly 40% of destination reports by Capesize and Panamax bulk carriers were wrong ([Yang, Wu & Wang 2021](https://doi.org/10.1016/j.tre.2021.102308)) [P]. A discrete-choice model judged correctness with 84.1% accuracy and caught 72.5% of the wrong reports.
  - On a global satellite-AIS dataset, the declared destination was right 53.5% of the time, against 99.0% for high-order Markov chains on port history ([Pellemans, Slik & Bhulai 2025](https://doi.org/10.1016/j.mlwa.2025.100751)) [F].

### a3. Coverage and sampling of free US AIS

- **MarineCadastre content.** It distributes US Coast Guard NAIS data filtered to one position per vessel per minute within the EEZ ([MarineCadastre](https://marinecadastre.gov/ais); InPort records [73064](https://www.fisheries.noaa.gov/inport/item/73064) and [77594](https://www.fisheries.noaa.gov/inport/item/77594)) [S]. Alaska is removed from the 2024 data. The metadata note a multi-day gap in 2018 and a missing hour in 2023.
- **Terrestrial reception range.** An archived USCG fact sheet gives about 50 nm for terrestrial NAIS reception (24 nm transmit) and describes a satellite increment out to 2,000 nm ([USCG NAIS fact sheet, archived c. 2012](https://webarchive.library.unt.edu/web/20120916073501/http:/www.uscg.mil/hq/cg9/nais/pdf/nais.pdf)) [S] [old; I found no newer official statement of range]. In practice the archive sees inbound ships only hours before they anchor.
- **Offshore queues.**
  - From mid-November 2021, LA–LB asked arriving containerships to wait far offshore, outside a "Safety and Air Quality Area" reported as about 150 miles out ([FreightWaves 2021](https://www.freightwaves.com/news/its-official-96-container-ships-are-waiting-to-dock-at-socal-ports); [gCaptain 2021](https://gcaptain.com/new-counting-method-suggests-u-s-ship-logjam-longer-than-ever)) [S]. The Marine Exchange's count combined those ships with ships within about 40 miles and reported 96 waiting.
  - BTS notes that its LA–LB totals "include containerships in drift/holding areas" ([BTS y5ut-ibwt](https://data.bts.gov/Research-and-Statistics/Supply-Chain-and-Freight-Indicators/y5ut-ibwt)) [F].
- **Waiting at sea.** Under Virtual Arrival agreements, ships slow down instead of anchoring ([Jia, Adland, Prakash & Smith 2017](https://doi.org/10.1016/j.trd.2017.04.037)) [A] [old, current]. That waiting never appears in anchorage counts.

### a4. Applicability to this pipeline (free US AIS, daily outputs)

**Resolution and rules.**
- One-minute positions are ample: the IMF method works on hourly samples, and vessel-hour aggregation is standard.
- Stationary-in-polygon plus loitering rules match GFW and IMF practice.
- The under-3-kn loiter rule is what catches drift and holding areas outside NOAA anchorage polygons. BTS's LA–LB note implies such areas matter.

**Error modes to test explicitly.**
1. Cargo work at anchor (lightering, bunkering, anchorage discharge) is counted as "waiting". The IMF flags lightering.
2. Along riverine berth strings (Lower Mississippi, Houston Ship Channel), a 500 m radius touches many dock points. The IMF flags riverine ports.
3. Repeated stops get counted as separate calls, which is CSO's over-count mode.
4. Nav status goes stale (§a2).

**Cheap upgrades.**
1. Run HDBSCAN on stationary vessel-hours to find informal waiting areas and to audit the 500 m berth rule.
2. Add speed hysteresis (start below about 0.2 kn, end above about 0.5 kn, as GFW does) so spells do not fragment.
3. Use separate rules and reports for container ships, tankers and dry bulk.
4. Replace the gravity-score attribution with a learned next-berth classifier trained on completed episodes; see the destination-prediction literature in §d. Score it by the share of waits that berth at the attributed port, currently 78% per [PLAN.md](../PLAN.md).

---

## (b) Measuring congestion and waiting

### b1. Official and institutional measures

| Source | What is measured | "Waiting" definition | Data and cadence | US relevance | Read |
|---|---|---|---|---|---|
| [World Bank/S&P CPPI methodology note (Jun 2026)](https://thedocs.worldbank.org/en/doc/aac122f6df85534428d66a7b9af4b7f6-0400012026/original/CPPI-Methodology-Note.pdf) ([CPPI page](https://www.worldbank.org/en/topic/transport/publication/cppi)) | Hours in port per container call, aggregated into a port index | Six timestamps: (1) arrival at anchorage or pilot station, (2) move to berth, (3) start of cargo work, (4) end of cargo work, (5) departure from berth, (6) exit from port limits. **Arrival hours = 1→3**; **berth hours = 3→5**; 5→6 excluded | Carrier-supplied timestamps from S&P's Port Performance Program, mapped to AIS geofences; only verified calls are kept (95% match rate). Five ship-size groups (< 1,500 to > 13,500 TEU) × ten call-size bands. Filters: 10–650 moves/h, ≥ 24 calls/yr, bands with < 0.5% of calls dropped. Administrative index weighted by a fuel-consumption index (0.46–2.57); statistical index uses NMF ([Ashley et al. 2023](https://doi.org/10.1057/s41278-022-00248-4) [M]). Annual; standardised multi-year series from 2020 against a fixed reference year | Annual and container-only, so a definitional anchor, not a daily benchmark. North American ports scored low in the 2022 edition [S] | [F] |
| [IMF: Komaromi, Cerdeiro & Liu 2022 (WP/22/59)](https://www.imf.org/en/Publications/WP/Issues/2022/03/25/Supply-Chains-and-Port-Congestion-Around-the-World-515673) | Delay in port-to-port travel time | Travel time from leaving the origin port polygon to leaving the destination polygon, minus the 2019 capacity-weighted average for that origin–destination pair | > 2 billion AIS messages, 2015–2021, 1,634 ports. Average delay > 1.5 days by Dec 2021 (≈ +25% travel time). About two-thirds came from longer anchorage waits and one-third from slower work at berth. Tariff-equivalent 0.9–3.1%. LA is an outlier; the US and China were most affected. The authors call it a lower bound | A template for "delay against a baseline"; no forecasts | [P] |
| IMF PortWatch ([platform](https://portwatch.imf.org/); [UN Global Platform webinar 2025](https://unstats.un.org/bigdata/events/2025/ai-data-science/webinar1/presentations/Mario%20and%20Alessandra%20-%20PortWatch%20-%20UNGP.pdf); [Arslanalp, Koepke et al. 2025, WP/25/93](https://www.imf.org/-/media/files/publications/wp/2025/english/wpiea2025093-print-pdf.pdf)) | Daily port calls and trade-volume estimates by port; disruption pages | Port call = arrival at a berth, bunkering stops excluded ([FAQ](https://portwatch.imf.org/pages/faqs) [S]) | Covers 99% of maritime trade (~$14 trn). Updates moved from weekly to daily; about 42 min from extraction to publication [F slides]. WP/25/93 expanded coverage from 1,378 to 1,666 ports and applies a netting adjustment at 83 container ports. Its nowcasts correlate with CPB trade data at 0.95 (value) and 0.80 (volume), published 7 working days after month end [F] | An independent AIS pipeline for cross-checking port calls. The method papers I read describe no waiting-time indicator | mixed |
| UNCTAD port-call statistics ([methodology](https://unctad.org/node/35551); [news](https://unctad.org/news/container-ports-fastest-busiest-and-best-connected); [Review of Maritime Transport chapter](https://www.un-ilibrary.org/content/books/9789210019156c006)) | Time in port by country and ship type | MarineTraffic AIS plus port mapping; ships ≥ 1,000 GT | Median time in port 0.97 days in 2018; containerships 0.7 days; dry bulk 2.05 days | National context only | [S] [old data year; newer editions exist] |
| BTS/MARAD "Number of Containerships Awaiting Berths at all U.S. Ports" ([y5ut-ibwt](https://data.bts.gov/Research-and-Statistics/Supply-Chain-and-Freight-Indicators/y5ut-ibwt)) | Containerships awaiting berth: LA–LB, Savannah, All Other Ports, All U.S. Container Ports | Not documented in the dataset beyond source and note | Source: "MARAD Office of Policy and Plans/Marine Exchange of SoCal". 309 dated observations per geography, 27 Jul 2021 to 8 Dec 2026 (roughly weekly; "reported at more frequent intervals starting October 18, 2021"). LA–LB includes drift and holding areas | The pipeline's main external benchmark | [F] metadata and data |
| BTS/MARAD "Number of Containerships Anchored off U.S. Ports" (same dataset) | East, Gulf, West | "Container ships within US port boundaries, that are inbound … AIS status 'anchored' and are not moored", counted on Tuesday afternoons | Source: "MARAD Office of Policy and Plans analysis of IHS AIS live data"; 266 dated observations per region | A nav-status AIS count, i.e. a sibling pipeline, not ground truth | [F] |
| BTS container vessel dwell times ([nfsh-p62e](https://data.bts.gov/d/nfsh-p62e)) | Monthly average hours at berth, top 25 container ports combined | AIS "stationary at a port terminal berth" | Jan 2019 to Jun 2023, one national series (e.g. Jan 2019: 29 h). The predecessor indicator table is [iiy2-kmkn](https://data.bts.gov/d/iiy2-kmkn) | National context only | [F] |
| [Kiel Trade Indicator](https://www.ifw-kiel.de/index.php?id=10) | Share of global container capacity stuck in congestion | AIS-based | Monthly | Global context | [S] |

### b2. Academic AIS measures of waiting and congestion

- **Average Congestion Rate.** [Bai, Fernández-Villaverde, Li & Zanetti (NBER w32098)](https://www.nber.org/papers/w32098) build an "Average Congestion Rate" from spatial clustering of containerships near ports ([VoxEU summary](https://cepr.org/voxeu/columns/causal-effects-and-policy-implications-global-supply-chain-disruptions)) [S].
- **"Shipping to America".** The follow-up, ["Shipping to America" (NBER w35808, 2026)](https://www.nber.org/papers/w35808), adds Marto as a co-author; I did not verify the author order. As summarised by the [St. Louis Fed](https://www.stlouisfed.org/on-the-economy/2026/oct/measuring-shipping-disruptions-satellite-data) [S]:
  - it covers about 59,000 US-bound container trips from Jan 2016 to Mar 2025;
  - effective capacity fell from about 89% of potential to below 70%, and from 92% to 53% on Asia–West Coast routes;
  - typical time at anchor rose from about 6 h before the pandemic to over 60 h on Asia–West Coast routes in 2021.
- **US port-to-port shipping times.** [Jiao, Lan, Liu & Zhou 2026 (IMF WP/26/26)](https://www.imf.org/-/media/files/publications/wp/2026/english/wpiea2026026-source-pdf.pdf) build them from AIS for 93 US mainland seaports, 2017–2023 [P]:
  - West Coast times were about 400 h before the pandemic and peaked near 700 h in early 2022;
  - Northeast ports show no clear congestion episode;
  - a 100-hour delay raises inflation by about 0.5 percentage points at its five-month peak.
- **Rotterdam anchorage waits.** [Franzkeit, Pache & Jahn 2020](https://doi.org/10.1007/978-3-030-44783-0_7) find that the number of ships waiting correlates with the average wait [A] [old, current; I found no newer equivalent]. This is Little's law seen in data.
- **Houston capacity with anchorage queues.** [Bagchi et al. 2025](https://arxiv.org/abs/2509.22961) use Port of Houston AIS for 2022–2024 [A]:
  - a queueing model gives an operating capacity of about 0.9 vessels per hour;
  - an ODE fitted to simulation output gives an ultimate capacity of about 1.4;
  - liquid-bulk terminals are the bottleneck in normal operation, and pilot availability after disruptions;
  - a secondary summary of the full text says the queueing model is multiclass G/M/1 with Kingman's approximation, validated against AIS-derived waits with a maximum relative error of 1.24% [S].
- **Propagation between ports.** [Peng et al. 2023](https://doi.org/10.1080/03088839.2022.2057608) estimate congestion from AIS anchorage occupancy. Adding congestion-propagation features between ports improves LSTM prediction [A].

### b3. Applicability

- **Publish a stock and a flow.** The stock is the daily queue count, comparable to BTS "awaiting berths". The flow is waiting hours per episode, comparable to CPPI arrival hours and to the IMF and NBER anchorage times. Little's law links them: mean queue ≈ arrival rate × mean wait ([Little 1961](https://doi.org/10.1287/opre.9.3.383) [K]). Check it per port-month as a data-quality test.
- **Note the definitional offset.** AIS cannot see the start of cargo work. The AIS wait (first waiting hour to first at-berth hour) therefore approximates CPPI events 1→2, not 1→3. Say so whenever CPPI is cited.
- **Strengthen the BTS comparison in four steps:**
  1. Build a container-only series.
  2. Use every overlapping dated observation. There are 309 per geography, while [PLAN.md](../PLAN.md) uses 11–56 per comparison.
  3. Report bias and MAE alongside correlation. In 2024–25 the official LA–LB counts are 0–2 while the pipeline reads 1–7, a level bias that correlation hides.
  4. Treat LA–LB after November 2021 as a known regime in which the visible queue diverges.

---

## (c) Forecasting queue length, congestion and waiting time

### c1. Port-specific studies

| Study | Target | Method | Data | Baselines and horizon | Reported result | Read |
|---|---|---|---|---|---|---|
| [Peng et al. 2023](https://doi.org/10.1080/03088839.2022.2057608) | Anchorage congestion | DBSCAN areas + LSTM with propagation features | 3,957 containerships, 20 ports, Mar–Apr 2017 | Not given in abstract | Propagation features help | [A] |
| [Zhang, Su, Li, Su & Bae 2025](https://doi.org/10.1080/03088839.2025.2483993) | Port congestion | CNN-BiLSTM with attention | 21,120 daily observations, 2016–2023 | None named in abstract | "95.57% accuracy" (metric undefined) | [A] |
| [Xue, Wang & Huo 2026](https://arxiv.org/abs/2603.04818) | Binary bottleneck early warning | Temporal graph attention network + LLM explanations | Daily AIS graphs of maritime hubs, six months | Unnamed "baseline models"; chronological split | AUC 0.761, AP 0.344, recall 0.504 | [A] |
| [Li et al. 2023](https://doi.org/10.3390/jmse11071379) | Multi-port ship traffic | Spatio-temporal GNN (graph attention + dilated causal convolutions) | Not checked | Not checked | Not checked | [A] |
| [MIT CTL 2024 (Aristov & Li)](https://ctl.mit.edu/publications/elucidating-us-import-supply-chain-dynamics-spatio-temporal-graph-neural-network) | Congestion and ETA, Boston and NY/NJ | Spatio-temporal GNN | US import supply chain data | Not retrieved | Not retrieved | [M] |
| [Liu, He, Tang & Wang 2026](https://arxiv.org/abs/2601.08013) | Durations of future voyage segments | Multi-task transformer; destination vessel count as a congestion proxy | Global, 2021 | LightGBM, XGBoost, CatBoost, LSTM, Autoformer, FEDformer and others | MAE −4.7% vs sequential deep models and −7.0% vs gradient boosting (abstract). From the paper's table: 6.08 h vs LightGBM 6.62 h and LSTM 6.39 h [S] | [A+S] |
| [Rao, Wang & Gupta 2024](https://arxiv.org/abs/2401.14498) | Stay and delay time per call | Random forest and others | 153,331 Brazilian port-call records (not AIS) | Per call | Total time R² 0.82; delay R² ≈ 0.61. Top features: berth, mooring type, cargo | [P] |
| [Choi & Yoon 2025](https://doi.org/10.1109/ACCESS.2025.3566429) | Ship waiting time | ML (a snippet mentions SHAP-based feature selection) | Not checked | Not checked | Not checked | [M] |

**Takeaway.** None of these papers reports skill over persistence or seasonal-naive baselines on AIS queue counts. None gives skill by horizon, evaluates probabilistic forecasts, or uses rolling origins. Their accuracy claims do not transfer to a daily US setting, and I found no maritime source that says how much better than naive one can expect to do on queue length.

### c2. Queueing theory and simulation

- **Theory.** Little's law ([Little 1961](https://doi.org/10.1287/opre.9.3.383) [K]) and Kingman's heavy-traffic approximation ([Kingman 1961](https://doi.org/10.1017/S0305004100036094) [K]) give the structure. Waiting grows roughly like ρ/(1−ρ) as utilisation ρ nears capacity. A port near capacity therefore has persistent, long-memory queues; a lightly used port forgets shocks within days.
- **Simulation.** It is the standard tool for terminal-capacity questions ([Dragović, Tzannatos & Park 2017](https://doi.org/10.1007/s10696-016-9239-5) [M]). [Bagchi et al. 2025](https://arxiv.org/abs/2509.22961) show that a simple queueing model calibrated on AIS can locate bottlenecks.
- **What to build here: a daily stock-flow model.**
  - Equation: Q(t+1) = Q(t) + A(t+1) − B(t+1) − L(t+1). Here A is new waiting episodes, B is berthings from the queue, and L is ships leaving without berthing.
  - A follows a negative-binomial weekday profile, consistent with the near-Poisson arrivals reported in [PLAN.md](../PLAN.md).
  - B is capped by recent berth throughput while the queue is non-empty. When the queue is empty, berthings measure arrivals, not capacity.
  - Monte Carlo paths give forecast quantiles and allow scenarios such as "capacity halves for three days".

### c3. General forecasting evidence that transfers

- **Pooled ("global") models across series.**
  - Global models can match or beat per-series models even for heterogeneous groups ([Montero-Manso & Hyndman 2021](https://doi.org/10.1016/j.ijforecast.2021.03.004) [A]).
  - In the M5 competition on Walmart sales, LightGBM-based global models dominated the top ranks ([Makridakis, Spiliotis & Assimakopoulos 2022](https://doi.org/10.1016/j.ijforecast.2021.11.013) [A]).
  - 30 ports × ~730 days ≈ 22,000 port-days. That is small data, which suits regularised trees.
- **Count-aware models.**
  - INGARCH and negative-binomial GLMs ([tscount; Liboschik, Fokianos & Fried 2017](https://doi.org/10.18637/jss.v082.i05) [K]).
  - ETS and ARIMA ([Hyndman & Khandakar 2008](https://doi.org/10.18637/jss.v027.i03) [K]; Python: [statsforecast](https://github.com/Nixtla/statsforecast)).
  - DeepAR's negative-binomial likelihood ([Salinas et al. 2020](https://doi.org/10.1016/j.ijforecast.2019.07.001) [K]).
- **Deep and graph models.**
  - TFT ([Lim et al. 2021](https://doi.org/10.1016/j.ijforecast.2021.03.012) [K]), DCRNN ([Li, Yu, Shahabi & Liu 2018](https://arxiv.org/abs/1707.01926) [K]) and Graph WaveNet ([Wu et al. 2019](https://arxiv.org/abs/1906.00121) [K]) were built for many long series.
  - A one-layer linear model rivalled transformers on long-horizon benchmarks ([Zeng et al. 2023](https://arxiv.org/abs/2205.13504) [K]).
  - With about 30 nodes and two years of data, expect overfitting unless the models are heavily regularised.
- **Zero-shot foundation models.**
  - Chronos-2 accepts covariates. On GIFT-Eval its paper reports an average win rate of 81.5% (skill 26.5%), against 71.6% (23.3%) for TimesFM-2.5 and 67.1% (22.2%) for TiRex ([Ansari et al. 2025](https://arxiv.org/abs/2510.15821) [A+S]; [GIFT-Eval](https://arxiv.org/abs/2410.10393) [M]). The [fev-bench](https://arxiv.org/abs/2509.26468) authors also rank Chronos-2 first [S].
  - A 2026 capability-focused re-evaluation ([CaFE; Zhang et al. 2026](https://arxiv.org/abs/2610.26251)) argues that static leaderboards reward benchmark-specific tuning, so model choice should depend on the structure of the series. A secondary summary of its tables puts TimesFM 3.0 first on most structural features [A+S].
  - None of these models has been tested on port queues; treat them as cheap challengers, not favourites. Check each licence ([Chronos](https://github.com/amazon-science/chronos-forecasting), [TiRex](https://github.com/NX-AI/tirex), [TimesFM](https://github.com/google-research/timesfm); papers: [TiRex](https://arxiv.org/abs/2505.23719), [TimesFM](https://arxiv.org/abs/2310.10688)) and whether pretraining data could overlap with test data.
- **Hierarchies.** If port, complex and coast totals are all published, reconcile them with MinT ([Wickramasuriya, Athanasopoulos & Hyndman 2019](https://doi.org/10.1080/01621459.2018.1448825) [K]).
- **Priors by analogy.** In the US COVID-19 Forecast Hub ([Cramer et al. 2022](https://doi.org/10.1073/pnas.2113561119) [A]), the multimodel ensemble was the most consistently accurate. Only two-thirds of 27 individual models beat a naive baseline, and probabilistic error at a 20-week horizon was 3–5 times that at one week. These are priors for ensembles and horizon decay, not port numbers.

### c4. Horizons and accuracy against naive baselines

No AIS queue-forecasting study reports skill over persistence. The structure in §c2 suggests:
- **1–2 days:** persistence is hard to beat. The only information it lacks is the visible inbound flow.
- **3–7 days:** persistence decays while climatology ignores the current state. State-aware models (AR(1), stock-flow, pooled GBM) have the most room here.
- **8–14 days:** forecasts converge to climatology, except in long episodes such as strike backlogs, hurricane recovery or sustained congestion.

R5 below turns this into expectations.

---

## (d) ETA prediction

| Study | Setting | Method | Result | Read |
|---|---|---|---|---|
| [Pellemans, Slik & Bhulai 2025](https://doi.org/10.1016/j.mlwa.2025.100751) | Global routes, satellite AIS | SVR, quantile regression, RF, XGBoost and LightGBM vs the captain's ETA; Markov chains for destination | MAE: SVR 16.01 h, quantile regression 16.56 h, LightGBM 21.60 h, XGBoost 23.90 h, captain 22.15 h (RMSE 27.15 vs 159.36 h). ML is better when more than 75 h from arrival; the captain's ETA is better in the final three days, thanks to manual updates. Destination: Markov chains 99.0% vs declared 53.5% | [F] |
| [Kolley, Rückert, Kastner, Jahn & Fischer 2023](https://doi.org/10.1007/s10696-022-09462-x) | Port of Miami, NOAA AIS 2018–2020 | Linear regression, kNN, decision tree and ANN feeding robust berth scheduling | Simple ML predicts arrivals accurately; time buffers in the berth plan reduce waiting | [A] |
| [Arbabkhah, Sedaghat, Jafari Kang & Hamidi 2024](https://doi.org/10.3390/jmse12020215) | Houston Ship Channel, MarineCadastre | XGBoost travel time | MAPE ≈ 5%, MAE ≈ 6.5 min | [P] |
| [Alessandrini, Mazzarella & Vespe 2019](https://doi.org/10.1109/TITS.2017.2789279) | Route-based ETA from historical AIS + LRIT | Path-finding on historical tracks | No error figures in abstract | [A] [old→Pellemans 2025; Dimitriou 2026] |
| [Dimitriou 2026](https://arxiv.org/abs/2605.18408) | Global AIS knowledge graph | Speed distributions on a geohash graph | Median RMSE 22.75 min per segment and 30.90 min per trajectory; 69.1% of trajectories within 20% of actual | [A] |
| [Wenzel, Chu & Schulte 2026 (TRID record 2728122)](https://trid.trb.org/View/2728122) | Inland waterways | ML | MAE 17.06 h (reported ETA) → 3.49 h | [S] |
| [Zhang et al. 2020](https://doi.org/10.1016/j.trc.2020.102729) | Destination prediction | Random forest on AIS | Abstract only | [A] [old→Pellemans 2025] |
| [Liu et al. 2026](https://arxiv.org/abs/2601.08013) | Future voyage segments | Multi-task transformer | See §c1 | [A+S] |

**Relevance to forecasting arrivals.**
- **The archive gives little lead time.** MarineCadastre has no destination or ETA fields and roughly 50 nm terrestrial reach, so a ship appears only hours before anchoring. Counts of inbound ships within the receiver horizon ("approach-zone" counts) can sharpen 1-day forecasts. No archive feature carries information several days ahead.
- **A live feed would help most at 1–3 days.** Declared ETAs and destinations could extend arrival forecasts to about 1–3 days, and that is exactly where captains' ETAs beat ML ([Pellemans et al. 2025](https://doi.org/10.1016/j.mlwa.2025.100751)).
- **Infer destinations; don't trust declared ones.** Declared destinations are unreliable (§a2). Infer the destination from track and history, and use the declared value only as a feature.
- **Start logging the live feed now.** These features do not exist in the archive, so they can only be trained after months of live data.

---

## (e) Anomaly and disruption detection

### e1. AIS disruption studies relevant to US ports

- **Verschuur, Koks & Hall 2020** ([paper](https://doi.org/10.1016/j.trd.2020.102393); [open access](https://ora.ox.ac.uk/objects/uuid:5f339482-629f-4e2f-8580-a8c083e3bce6)) [F] [old, current: still the most complete multi-event AIS study; complemented by CyPort 2025].
  - **Data:** MarineCadastre for the US (raw data 2009–2017) plus other national AIS archives.
  - **Signal and method:**
    - daily counts of unique cargo and tanker vessels in each port area, compared with normal operations;
    - reductions under 20%, and ambiguous cases, were dropped;
    - each incident is split into reduction, closure and recovery phases, giving total affected days (TAD).
  - **Durations:** 141 incidents at 74 ports in 27 disasters; overall median 6 days (95th percentile 22.2).
    - The 69 ports that closed had a median TAD of 6 days (5–95%: 4–22.2).
    - The 72 partially affected ports had a median of 5 days (2–11).
  - **Severity:** each extra 1.0 m of storm surge or 10 m/s of wind adds about two days (US ports, N = 54).
  - **Patterns:** every event hit several ports at once. Ports rarely substituted for one another, and recapture after reopening was common. Fog and similar events last hours and are hard to detect in daily data.
- **Li, Zhang & Wang 2023, MarTREC report** ([report](https://rosap.ntl.bts.gov/view/dot/73003)) [F].
  - **Data:** Gulf ports, 2017–2022 (2020 excluded).
  - **Impact day:** a day whose vessel count falls below the lower bound of a 90% prediction interval from an additive trend-plus-seasonality model trained on one year, during a hurricane. Days above the upper bound (recapture) are not counted.
  - **Findings:** Harvey affected Port Houston for 6 days. Across ports and storms, impact days averaged 0.79 (SD 1.53, maximum 9).
  - **Ranking:** a recommendation-system ranking of the ports most at risk reports precision for the top 10.
- **Kuai et al. 2025, CyPort** ([paper](https://arxiv.org/abs/2509.22656); [CyPortQA repository](https://github.com/ChenchenMobility/MLLM-Bench-CyPortQA)) [A].
  - **Data:** disruption outcomes for 145 US principal ports in 90 tropical cyclones, 2015–2023; same research group as the MarTREC report.
  - **Model:** random-parameter negative-binomial Lindley.
  - **Findings:** disruptions escalate sharply from Category 4. Gulf ports are most vulnerable; ports with high betweenness are more resilient.
- **Kuai et al. 2026** ([paper](https://arxiv.org/abs/2611.07296)) [A]. Using AIS-derived impact days for 37 Gulf ports and 31 storms, a retrieval-then-ranking system with Wide & Deep beat a distance-only baseline on ranking agreement by 85.5% (Nicole) and 55.5% (Ian). This shows that port impacts can be ranked before landfall.
- **Earlier US case studies** [old→Verschuur 2020; Kuai 2025]:
  - Hurricane Matthew, empirical AIS resilience with changepoint analysis ([Touzinsky, Scully, Mitchell & Kress 2018](https://doi.org/10.1061/(ASCE)WW.1943-5460.0000446)) [S];
  - NAIS-based resilience during Hurricane Sandy ([Farhadi, Parr, Mitchell & Wolshon 2016](https://doi.org/10.3141/2549-02)) [S].
- **Context.** COVID-19 shows how large AIS shocks can be ([Millefiori et al. 2021](https://doi.org/10.1038/s41598-021-97461-7); [March et al. 2021](https://doi.org/10.1038/s41467-021-22423-6)) [K]. Vessel-level anomaly detection is a different problem ([Riveiro, Pallotta & Vespe 2018](https://doi.org/10.1002/widm.1266) review) [K].

### e2. Generic methods

- **Robust seasonal baselines.**
  - STL and MSTL decomposition ([Bandara, Hyndman & Bergmeir 2021](https://arxiv.org/abs/2107.13462) [K]).
  - Additive trend-plus-seasonality regression in the Prophet family ([Taylor & Letham 2018](https://doi.org/10.1080/00031305.2017.1380080) [K]), as used by MarTREC.
  - Seasonal-hybrid ESD ([Hochenbaum, Vallis & Kejariwal 2017](https://arxiv.org/abs/1704.07706) [K]).
- **Changepoint methods.**
  - PELT ([Killick, Fearnhead & Eckley 2012](https://doi.org/10.1080/01621459.2012.737745) [K]).
  - Binary segmentation and related offline methods ([Truong, Oudre & Vayatis 2020](https://doi.org/10.1016/j.sigpro.2019.107299) [K]; software: [ruptures](https://centre-borelli.github.io/ruptures-docs/)).
  - Bayesian online changepoint detection, BOCPD ([Adams & MacKay 2007](https://arxiv.org/abs/0710.3742) [K]).
  - FOCuS, a fast online CUSUM ([Romano, Eckley, Fearnhead & Rigaill 2023](https://arxiv.org/abs/2110.08205) [K]).
- **Benchmark evidence.** On 37 human-annotated series, binary segmentation and BOCPD were among the best methods ([van den Burg & Williams 2020](https://arxiv.org/abs/2003.06222)) [A].
- **Evaluation traps.**
  - Point adjustment inflates scores so much that random scores can look state of the art ([Kim et al. 2022](https://doi.org/10.1609/aaai.v36i7.20680) [A]).
  - Popular benchmarks have structural flaws ([Wu & Keogh](https://doi.org/10.1109/TKDE.2021.3112126) [A]).
  - Range-aware measures such as VUS-PR are preferable ([Liu & Paparrizos 2024](https://proceedings.neurips.cc/paper_files/paper/2024/file/c3f3c690b7a99fba16d0efd35cb83b2c-Paper-Datasets_and_Benchmarks_Track.pdf); [TSB-AD](https://github.com/TheDatumOrg/TSB-AD) [A]).

### e3. Target events and their expected AIS signatures

| Event | What sources report | Expected AIS signature (hypothesis unless cited) | Label sources |
|---|---|---|---|
| ILA strike at East and Gulf Coast container ports, 1–3 Oct 2024 | 60 containerships (363,620 TEU) at anchor or loitering under 5 kn; backlog clearing over weeks; contract extended to 15 Jan 2025 ([Lloyd's List a](https://www.lloydslist.com/LL1150860/US-port-strike-ends-after-three-days-but-backlog-could-take-weeks-to-clear), [b](https://www.lloydslist.com/LL1150874/Ship-queues-fall-after-US-ports-reopen-limiting-carrier-rate-upside); [gCaptain](https://gcaptain.com/ships-queue-at-ports-as-u-s-dockworker-strike-enters-third-day)) [S]. Week of 17–23 Oct: Savannah 13 at anchor, New York 6 ([Kuehne+Nagel](https://mykn.kuehne-nagel.com/news/article/port-operational-updates-from-around-the-worl-23-Oct-2024)) [S] | Container berth occupancy near zero; container waiting count climbing day by day; tankers and bulk largely unchanged; a surge in berthings after the strike | Press; union and employer statements |
| Key Bridge collapse, Baltimore, 26 Mar 2024 | Main channel blocked, with phased reopening over the following weeks ([BTS port information page](https://www.bts.gov/current-transportation-statistics/information-about-port-baltimore)); ships diverted to other ports ([Bloomberg graphic](https://www.bloomberg.com/graphics/2024-baltimore-bridge-collapse-ship-diverted-routes/)) [S] | Deep-draft arrivals at Baltimore near zero for weeks; ships trapped at berth; more arrivals at alternative East Coast ports. A level shift, not a spike | BTS page; USCG notices |
| 2024 hurricanes: Beryl (TX, Jul), Debby (FL/GA/SC, Aug), Francine (LA, Sep), Helene (FL, Sep), Milton (FL, Oct) | Dates from background knowledge; **verify against [NHC tropical cyclone reports](https://www.nhc.noaa.gov/data/tcr/)** | Arrivals and berth activity drop 1–2 days before landfall; median recovery 5–6 days ([Verschuur et al. 2020](https://doi.org/10.1016/j.trd.2020.102393)); waiting surges after reopening; several ports hit at once | NHC reports; USCG port-condition notices ([Homeport](https://homeport.uscg.mil/)) |
| 2025 hurricane season | No US hurricane landfall; Tropical Storm Chantal made landfall in South Carolina on 6 Jul 2025 ([NOAA NESDIS](https://www.nesdis.noaa.gov/news/2025-atlantic-hurricane-season-marked-high-powered-storms-no-us-landfalling-hurricanes)) [S] | A near-null year, useful for measuring false-alarm rates | NESDIS/NHC |
| 2025 tariff-driven volume swings | Port of LA, May 2025: 716,619 TEU, −5% year on year and −19% on April ([Port of LA](https://portoflosangeles.org/references/2025-news-releases/news_061325_may_cargo)) [S] | Fewer arrivals and shorter queues: a demand anomaly, not congestion | Port press releases |

### e4. Applicability

- **Resolution:** daily resolution matches the US literature, which detects disruptions in daily counts.
- **Small ports:** Verschuur et al. excluded them, and this project should expect the same problem. Poisson noise swamps a 20% drop.
- **Vessel class:** a detector run on all vessel types dilutes a container-only event such as the strike. Run detectors per vessel class.
- **Coverage outages:** hurricanes may also cut power to shore receivers (hypothesis), which looks like a closure. Check counts of all vessel types and at neighbouring ports, and keep a calendar of data outages (the 2018 gap and the 2023 missing hour in MarineCadastre are known).

---

## (f) Evaluation methodology

**Baselines to beat.**
- For forecasts:
  - persistence;
  - seasonal naive (same weekday last week);
  - trailing 7- and 28-day means;
  - weekday profile;
  - damped persistence, i.e. AR(1) toward the trailing mean.
- For detection: fixed-threshold rules such as a drop of at least 20%.

**Rolling-origin backtests.**
- Use expanding windows, an origin every weekday, and horizons of 1–14 days ([Tashman 2000](https://doi.org/10.1016/S0169-2070(00)00065-0) [K]).
- Follow the pitfalls checklist in [Hewamalage, Ackermann & Bergmeir 2023](https://doi.org/10.1007/s10618-022-00894-5) [A]: leakage, unsuitable metrics and missing baselines.
- K-fold cross-validation is valid only for purely autoregressive models with uncorrelated errors ([Bergmeir, Hyndman & Koo 2018](https://doi.org/10.1016/j.csda.2017.11.003) [K]), so keep evaluation time-ordered.

**Publication-lag and label leakage.** Build every feature as of the forecast origin, using the real latency of the feed the model will be served from ([Croushore & Stark 2001](https://doi.org/10.1016/S0304-4076(01)00072-0) on data vintages; [Kaufman et al. 2012](https://doi.org/10.1145/2382577.2382579); [Kapoor & Narayanan 2023](https://doi.org/10.1016/j.patter.2023.100804); all [K]). Leaks specific to this project:
1. The 3–5-month lag of the NOAA archive.
2. Episode and attribution labels that use the eventual berth port.
3. Tier thresholds (80th percentile) computed with future data.
4. Hyperparameters tuned on test origins.
5. Revised PortWatch or BTS values. Use first-release vintages; [PLAN.md](../PLAN.md) already keeps PortWatch revisions.

**Metrics for low counts.**
- Point and scale-free: MASE ([Hyndman & Koehler 2006](https://doi.org/10.1016/j.ijforecast.2006.03.001) [K]) and WAPE.
- Probabilistic: pinball loss and the weighted interval score ([Bracher, Ray, Gneiting & Reich 2021](https://doi.org/10.1371/journal.pcbi.1008618) [K]); CRPS and other proper scoring rules ([Gneiting & Raftery 2007](https://doi.org/10.1198/016214506000001437) [K]); calibration and sharpness ([Gneiting, Balabdaoui & Raftery 2007](https://doi.org/10.1111/j.1467-9868.2007.00587.x) [K]); randomised PIT for counts ([Czado, Gneiting & Held 2009](https://doi.org/10.1111/j.1541-0420.2009.01191.x) [K]).
- Caution: point metrics can reward biased count forecasts. MAE favours the median, which is often zero ([Kolassa 2016](https://doi.org/10.1016/j.ijforecast.2015.12.004) [K]).
- Comparing models: Diebold–Mariano tests with the Harvey–Leybourne–Newbold small-sample correction ([Diebold & Mariano 1995](https://doi.org/10.1080/07350015.1995.10524599); [Harvey, Leybourne & Newbold 1997](https://doi.org/10.1016/S0169-2070(96)00719-4); both [K]), plus the block bootstrap over origins already in [PLAN.md](../PLAN.md).
- Tier alerts: Brier score and a reliability diagram of P(queue ≥ tier).

**Conformal calibration.**
- Methods:
  - conformalised quantile regression ([Romano, Patterson & Candès 2019](https://arxiv.org/abs/1905.03222) [K]);
  - adaptive conformal inference, which keeps coverage under drift ([Gibbs & Candès 2021](https://arxiv.org/abs/2106.00170) [A]);
  - AgACI, which aggregates ACI learning rates ([Zaffran et al. 2022](https://proceedings.mlr.press/v162/zaffran22a.html) [A]);
  - multi-horizon coverage ([Stankevičiūtė, Alaa & van der Schaar 2021](https://proceedings.neurips.cc/paper/2021/hash/312f1ba2a72318edaaa995a67835fad5-Abstract.html) [A]);
  - conformal PID control ([Angelopoulos, Candès & Tibshirani 2023](https://arxiv.org/abs/2307.16895) [K]).
- Primer: [Angelopoulos & Bates 2021](https://arxiv.org/abs/2107.07511) [K]. Software: [MAPIE](https://github.com/scikit-learn-contrib/MAPIE).
- Practice: calibrate per horizon, pooled across ports on a normalised scale, and report coverage by port and regime.

**Survival evaluation.**
- Concordance: Harrell's C ([Harrell et al. 1982](https://doi.org/10.1001/jama.1982.03320430047030) [K]) is biased under heavy censoring. Prefer Uno's C, which uses inverse-probability-of-censoring weights and is truncated at a horizon τ ([Uno et al. 2011](https://doi.org/10.1002/sim.4154) [K]).
- Accuracy and calibration: integrated Brier score ([Graf et al. 1999](https://doi.org/10.1002/(SICI)1097-0258(19990915/30)18:17/18%3C2529::AID-SIM274%3E3.0.CO;2-5) [K]) and D-calibration ([Haider, Hoehn, Davis & Greiner 2020](https://www.jmlr.org/papers/v21/18-772.html) [A]).
- Guaranteed lower bounds: conformal survival methods ([Candès, Lei & Ren 2023](https://arxiv.org/abs/2103.09763) [A]; [Gui, Hore, Ren & Barber](https://arxiv.org/abs/2211.01227) [K]).
- Models:
  - XGBoost AFT ([Barnwal, Cho & Hocking 2022](https://doi.org/10.1080/10618600.2022.2067548) [A]; [tutorial](https://xgboost.readthedocs.io/en/latest/tutorials/aft_survival_analysis.html));
  - random survival forests ([Ishwaran et al. 2008](https://doi.org/10.1214/08-AOAS169) [K]);
  - censored quantile regression ([Portnoy 2003](https://doi.org/10.1198/016214503000000954); [Peng & Huang 2008](https://doi.org/10.1198/016214508000000355); both [K]);
  - censored quantile regression neural networks, CQRNN ([Pearce et al. 2022](https://arxiv.org/abs/2205.13496) [A]).
- Framing tools: landmarking for residual-time prediction ([van Houwelingen 2007](https://doi.org/10.1111/j.1467-9469.2006.00529.x) [K]); discrete-time hazards ([Tutz & Schmid 2016](https://doi.org/10.1007/978-3-319-28158-2) [K]); competing risks ([Fine & Gray 1999](https://doi.org/10.1080/01621459.1999.10474144) [K]).
- Libraries: [lifelines](https://doi.org/10.21105/joss.01317), [scikit-survival](https://jmlr.org/papers/v21/20-729.html) and [pycox](https://jmlr.org/papers/v20/18-424.html).

---

## Key papers

| # | Citation | Task | Method | Data | Result (as reported) | Relevance here | Read |
|---|---|---|---|---|---|---|---|
| 1 | [Cerdeiro, Komaromi, Liu & Saeed 2020 (IMF WP/20/57)](https://www.imf.org/en/publications/wp/issues/2020/05/14/world-seaborne-trade-in-real-time-a-proof-of-concept-for-building-ais-based-nowcasts-from-49393) | Port-call detection | Speed/status stops, weighted DBSCAN, random forest | MarineTraffic AIS 2015–2020 (hourly) | 94.3% of official US calls; classifier accuracy 91.3% | Design template and US validation method | F |
| 2 | [Global Fishing Watch anchorages](https://globalfishingwatch.org/datasets-and-code-anchorages/) | Anchorage and visit detection | S2 cells, stationarity, speed hysteresis | Global AIS | > 160,000 anchorages, ~32,000 ports | Independent port visits; hysteresis rules | F/S |
| 3 | [CSO Ireland](https://www.cso.ie/en/releasesandpublications/fp/fp-pvrts/portvisitsusingreal-timeshippingdata/datasourcemethodsandquality/) | Port visits | H3 geofences | UN Global Platform AIS | Dublin: 128/128 vessels; 1.9% over-count | Repeated-stop over-counting | F |
| 4 | [Yan, Cheng, He & Yang 2022](https://doi.org/10.1016/j.oceaneng.2022.111004) | Stop detection; berth vs anchorage | Rules + random forest | AIS | F1 0.92; berth/anchorage accuracy 0.93 | Supervised check on berth/wait labels | A |
| 5 | [Yang, Wu & Wang 2021](https://doi.org/10.1016/j.tre.2021.102308) | Destination reliability | Discrete choice | AIS, Capesize/Panamax | ~40% of destinations wrong; model 84.1% | Don't trust declared destinations | P |
| 6 | [World Bank CPPI methodology note 2026](https://thedocs.worldbank.org/en/doc/aac122f6df85534428d66a7b9af4b7f6-0400012026/original/CPPI-Methodology-Note.pdf) | Port-time metric | Six-event decomposition; administrative + NMF indices | Carrier timestamps + AIS geofences | 95% AIS match; annual index | Definitions to align with | F |
| 7 | [Komaromi, Cerdeiro & Liu 2022 (IMF WP/22/59)](https://www.imf.org/en/Publications/WP/Issues/2022/03/25/Supply-Chains-and-Port-Congestion-Around-the-World-515673) | Congestion delay | O–D travel time vs 2019 | AIS 2015–2021, 1,634 ports | > 1.5 days delay by Dec 2021; ~2/3 at anchor | Delay-against-baseline design | P |
| 8 | [Arslanalp, Koepke et al. 2025 (IMF WP/25/93)](https://www.imf.org/-/media/files/publications/wp/2025/english/wpiea2025093-print-pdf.pdf) | Trade nowcasts (PortWatch) | AIS port calls → volumes | 1,666 ports | Correlation with CPB 0.95 (value), 0.80 (volume) | PortWatch as a cross-check source | F |
| 9 | [Jiao, Lan, Liu & Zhou 2026 (IMF WP/26/26)](https://www.imf.org/-/media/files/publications/wp/2026/english/wpiea2026026-source-pdf.pdf) | US shipping-time delays | AIS port-to-port times | 93 US ports, 2017–2023 | West Coast ~400 → ~700 h (early 2022) | US congestion history | P |
| 10 | [NBER w35808, "Shipping to America" (2026)](https://www.nber.org/papers/w35808) | Capacity lost to disruptions | AIS route-level capacity | ~59,000 US-bound trips, 2016–2025 | Time at anchor ~6 h → > 60 h (Asia–West Coast, 2021) | US historical benchmark | S |
| 11 | [Bagchi et al. 2025](https://arxiv.org/abs/2509.22961) | Capacity with anchorage queues | Queueing model + ODE on simulation | Houston AIS 2022–2024 | ≈ 0.9 / ≈ 1.4 vessels per hour | Queue structure; bottlenecks | A+S |
| 12 | [Franzkeit, Pache & Jahn 2020](https://doi.org/10.1007/978-3-030-44783-0_7) | Anchorage waits | AIS waiting-time analysis | Rotterdam | Queue size tracks mean wait | Little's-law sanity check | A |
| 13 | [Peng, Bai, Yang, Yuen & Wu 2023](https://doi.org/10.1080/03088839.2022.2057608) | Congestion estimation and prediction | DBSCAN + LSTM | 3,957 containerships, 20 ports, 2017 | Propagation features help; no baseline in abstract | Cross-port features | A |
| 14 | [Zhang, Su, Li, Su & Bae 2025](https://doi.org/10.1080/03088839.2025.2483993) | Congestion prediction | CNN-BiLSTM-attention | 21,120 daily observations, 2016–2023 | "95.57% accuracy" | Example of weak baseline reporting | A |
| 15 | [Xue, Wang & Huo 2026](https://arxiv.org/abs/2603.04818) | Bottleneck early warning | Temporal graph attention + LLM | Daily AIS graphs, six months | AUC 0.761, AP 0.344 | Graph models: modest skill so far | A |
| 16 | [Liu, He, Tang & Wang 2026](https://arxiv.org/abs/2601.08013) | Voyage-segment durations | Multi-task transformer | Global, 2021 | MAE 6.08 h vs LightGBM 6.62 h | Destination congestion as a feature | A+S |
| 17 | [Rao, Wang & Gupta 2024](https://arxiv.org/abs/2401.14498) | Stay and delay time | Random forest | 153,331 Brazilian port-call records | R² 0.82 (stay), ≈ 0.61 (delay) | Features for waiting-time models | P |
| 18 | [Makridakis, Spiliotis & Assimakopoulos 2022 (M5)](https://doi.org/10.1016/j.ijforecast.2021.11.013) | Forecasting competition | Many | Walmart unit sales | LightGBM-based methods dominated | Supports a pooled GBM | A |
| 19 | [Montero-Manso & Hyndman 2021](https://doi.org/10.1016/j.ijforecast.2021.03.004) | Global vs local models | Theory + experiments | Many collections | Global models competitive | Pool across ports | A |
| 20 | [Ansari et al. 2025 (Chronos-2)](https://arxiv.org/abs/2510.15821) | Zero-shot forecasting | Pretrained transformer with covariates | Public benchmarks | GIFT-Eval average win rate 81.5% | Cheap challenger | A+S |
| 21 | [Cramer et al. 2022](https://doi.org/10.1073/pnas.2113561119) | Forecast evaluation | Ensemble vs 27 models | US COVID-19 deaths | Two-thirds beat naive; ensemble most consistent | Evaluation design; priors | A |
| 22 | [Pellemans, Slik & Bhulai 2025](https://doi.org/10.1016/j.mlwa.2025.100751) | ETA and destination | SVR, QR, GBMs; Markov chains | Global satellite AIS | MAE 16.0 h vs captain 22.2 h; captain better within 75 h | Value of a live ETA feed | F |
| 23 | [Kolley et al. 2023](https://doi.org/10.1007/s10696-022-09462-x) | ETA → berth plan | Simple ML + robust scheduling | NOAA AIS, Miami, 2018–2020 | Accurate ETAs; buffers cut waiting | Precedent using free US AIS | A |
| 24 | [Arbabkhah et al. 2024](https://doi.org/10.3390/jmse12020215) | Channel ETA | XGBoost | MarineCadastre, Houston Ship Channel | MAPE ≈ 5% | Transit times within the channel | P |
| 25 | [Verschuur, Koks & Hall 2020](https://doi.org/10.1016/j.trd.2020.102393) | Disruption detection | Daily counts vs normal | MarineCadastre + others, 2009–2017 | Median 6 days; +2 days per m of surge | Detection template | F |
| 26 | [Li, Zhang & Wang 2023 (MarTREC)](https://rosap.ntl.bts.gov/view/dot/73003) | Hurricane impact days | 90% PI on trend + seasonality | Gulf AIS 2017–2022 | Harvey: 6 days at Houston | Detection template | F |
| 27 | [Kuai et al. 2025 (CyPort)](https://arxiv.org/abs/2509.22656) | Cyclone disruptions | RPNB-Lindley | 145 ports, 90 storms | Tipping point at Category 4 | Labelled event set | A |
| 28 | [Kuai et al. 2026](https://arxiv.org/abs/2611.07296) | Cyclone impact ranking | Retrieval + Wide & Deep | 37 ports, 31 storms | +85.5% / +55.5% vs distance baseline | Ranking impacts before landfall | A |
| 29 | [van den Burg & Williams 2020](https://arxiv.org/abs/2003.06222) | Changepoint evaluation | Benchmark | 37 annotated series | Binary segmentation and BOCPD strong | Choice of detector | A |
| 30 | [Kim et al. 2022](https://doi.org/10.1609/aaai.v36i7.20680) | Anomaly-detection evaluation | Analysis | Public benchmarks | Point adjustment inflates; random scores ≈ state of the art | Avoid point adjustment | A |
| 31 | [Gibbs & Candès 2021](https://arxiv.org/abs/2106.00170) | Online calibration | Adaptive conformal inference | Theory + data | Coverage under distribution shift | Interval calibration | A |
| 32 | [Candès, Lei & Ren 2023](https://arxiv.org/abs/2103.09763) | Survival prediction intervals | Conformalised survival | Theory + data | Calibrated lower bounds | "At least X hours" statements | A |
| 33 | [Barnwal, Cho & Hocking 2022](https://doi.org/10.1080/10618600.2022.2067548) | Censored regression | XGBoost AFT | Benchmarks | Censoring-aware boosting | Waiting-time model | A |
| 34 | [Haider, Hoehn, Davis & Greiner 2020](https://www.jmlr.org/papers/v21/18-772.html) | Survival evaluation | D-calibration | Several | Calibration test for survival curves | Waiting-time quality check | A |

---

## Recommendations for this project

### R0. Changes to PLAN.md suggested by this review

1. Add an **AR(1)/damped-persistence baseline** and a **stock-flow queue-balance model** to the baseline set.
2. **Validate against BTS on a container-only series**, using all overlapping dated observations, and report bias and MAE as well as correlation.
3. **Backfill training history to 2021–2023**, or earlier. The archive reaches back to at least 2015 per [PLAN.md](../PLAN.md), and to 2009 in [Verschuur et al. 2020](https://doi.org/10.1016/j.trd.2020.102393). Calm years teach little about congestion dynamics; keep evaluation focused on 2024–25 if desired.
4. **Model waiting time as survival** with censoring and competing outcomes (R2).
5. **Build an independent event table** for anomaly evaluation; PortWatch's AIS-derived events are not ground truth (R3).
6. **Pilot a learned next-berth attribution model** against the gravity score, and **start logging the live feed now** so that ETA and destination features can be trained later.

### R1. Daily queue forecasting at ~30 ports with ~2 years of history: models in priority order

**Step 0: fix the target and protocol first.**
- Define the target:
  - build both container-only and all-cargo series;
  - use complexes where anchorages are shared;
  - compute both a daily mean of hourly waiting counts and a fixed-hour snapshot.
- Build every feature as of the origin, under the live feed's latency.
- This costs nothing, and the evaluation decides everything else.

Then try the models in this order:

| Priority | Model | Why | Laptop cost |
|---|---|---|---|
| 1 | Baselines: persistence, seasonal naive, 7- and 28-day mean, weekday profile, **AR(1) toward the trailing mean** | The yardstick. AR(1) combines persistence with mean reversion and is usually the toughest cheap baseline beyond 1–2 days (judgement) | Seconds |
| 2 | Count models per port: negative-binomial GLM or INGARCH with lags and weekday ([tscount](https://cran.r-project.org/package=tscount)); damped ETS on log1p ([statsforecast](https://github.com/Nixtla/statsforecast)) | A classical reference with calibrated count distributions | Seconds per port |
| 3 | **Stock-flow queue balance** (§c2): negative-binomial arrivals, capacity-limited berthing, Monte Carlo quantiles | Uses the queue physics; interpretable; supports scenarios such as capacity −50% for three days; doubles as a Little's-law check | Minutes |
| 4 | **Pooled LightGBM** ([docs](https://lightgbm.readthedocs.io/)), direct multi-horizon (one model per horizon, or horizon as a feature). Use quantile objectives (0.1/0.5/0.9), or a Tweedie mean plus conformal intervals. Scale the target by each port's trailing mean | The best-supported general approach for many short series ([M5](https://doi.org/10.1016/j.ijforecast.2021.11.013); [global models](https://doi.org/10.1016/j.ijforecast.2021.03.004)) | Minutes |
| 5 | Zero-shot Chronos-2 (with covariates), TiRex, TimesFM | No training needed; a cheap challenger and ensemble member | CPU inference; minutes to hours across all origins |
| 6 | Median ensemble of the 2–3 models with the best validation skill | Ensembles were the most consistent performers ([Cramer et al. 2022](https://doi.org/10.1073/pnas.2113561119)) | Trivial |
| 7 | DeepAR, TFT or a small spatio-temporal GNN, only if cross-port lag features help in step 4 | Little evidence that they win on ~22,000 port-days | Hours |

**Calibration.** Wrap the final quantiles with ACI or AgACI per horizon. Report:
- coverage at 80% and 95%;
- the weighted interval score;
- the Brier score of P(queue ≥ tier) for the 80th-percentile tiers in [PLAN.md](../PLAN.md).

### R2. Per-vessel waiting time: survival versus quantile approaches

**Framing.**
- **Unit and event:** the unit is a waiting episode at a port or complex; the event is the first at-berth hour at that port.
- **Right-censoring** applies when the ship:
  - is still waiting at the forecast origin;
  - is still waiting when the data end;
  - disappears from coverage for more than G hours.
- **Competing outcomes:**
  - berthing at another port (about 22% of waits do not berth at the attributed port per [PLAN.md](../PLAN.md));
  - leaving without berthing;
  - cargo work at anchor.
- **Two products:**
  1. The distribution of the total wait, predicted when a ship joins the queue.
  2. For every ship already waiting at the forecast origin, the residual wait P(T > t+u | T > t, current state). Landmarking and discrete-time hazards handle this natively.

**Models in priority order.**
1. Kaplan–Meier curves by port × vessel class × queue-length bin (Aalen–Johansen for competing outcomes; [lifelines](https://lifelines.readthedocs.io/)). This is the baseline and sanity check.
2. **A discrete-time hazard on episode-hours or episode-6-hours** ([Tutz & Schmid 2016](https://doi.org/10.1007/978-3-319-28158-2)): logistic regression first, then LightGBM.
   - Time-varying covariates:
     - queue position (same-class ships that started waiting earlier and are still waiting);
     - queue length;
     - recent berth-start rate;
     - berth occupancy;
     - weather;
     - port events;
     - hour and weekday.
   - It reuses the tabular stack from R1, handles censoring and changing state natively, and extends to competing risks through a multinomial outcome.
3. XGBoost AFT (log-normal or log-logistic; [tutorial](https://xgboost.readthedocs.io/en/latest/tutorials/aft_survival_analysis.html)), trained on landmark datasets for residual waits. It is fast and censoring-aware, but its covariates are fixed at the landmark time.
4. Random survival forests ([scikit-survival](https://scikit-survival.readthedocs.io/)) as a non-linear check.
5. If the product is a "P90 wait", use censored quantile regression ([Portnoy 2003](https://doi.org/10.1198/016214503000000954); [Peng & Huang 2008](https://doi.org/10.1198/016214508000000355); [CQRNN](https://arxiv.org/abs/2205.13496)), not plain quantile regression.
6. Conformal survival lower bounds ([Candès, Lei & Ren 2023](https://arxiv.org/abs/2103.09763); [Gui et al.](https://arxiv.org/abs/2211.01227)) for guaranteed "at least X hours" statements.

**Verdict: survival first.** Long waits are exactly the episodes still open at the forecast origin, so plain quantile or regression models trained on completed waits are biased toward short waits. Use censoring-aware quantile methods only where quantiles are the product.

**Evaluation.**
- Uno's C truncated at τ = 7 days.
- Time-dependent AUC at 24, 48 and 72 h.
- Integrated Brier score to τ.
- D-calibration.
- Censoring-adjusted coverage of P50, P80 and P90: compare predicted survival with Kaplan–Meier survival within risk-score deciles.
- All of it per port, with rolling origins as in R1; never shuffle episodes across time.

**Container vs tanker and bulk.** Report container ships separately from tankers and bulk carriers. Anchorage time for tankers and bulk carriers often mixes commercial waiting (orders, cargo readiness) with congestion. This is a hypothesis; I found no study that quantifies the split.

### R3. Anomaly detection evaluated against known events

1. **Signals**, per port and vessel class, daily:
   - arrivals (new waiting or berth episodes);
   - berthings;
   - at-berth vessel-hours;
   - waiting count;
   - departures;
   - an all-traffic count, as a control for coverage.
2. **Baseline.** Fit a robust weekday-plus-trend model per signal on a trailing 8–12-week window that excludes already-flagged days. Options:
   - MSTL with robust fitting;
   - a negative-binomial GLM with weekday effects, giving a 90% prediction interval as in MarTREC.
   Use robust residuals (median and MAD).
3. **Detectors, in order:**
   - (a) a rule: at least 20% below baseline for at least 2 days, as in [Verschuur et al. 2020](https://doi.org/10.1016/j.trd.2020.102393);
   - (b) a count below the 5th percentile of the predictive distribution, MarTREC-style;
   - (c) CUSUM or FOCuS on residuals, to catch persistent shifts;
   - (d) BOCPD for online changepoints with a run-length posterior;
   - (e) retrospective PELT or binary segmentation, used only to label start and end dates.
4. **Interpretation layer:**
   - fewer arrivals but more waiting: a strike or berth outage;
   - fewer arrivals and fewer berthings: a closure;
   - fewer arrivals alone: a demand shock;
   - simultaneous anomalies along a coast: weather;
   - all traffic down, tugs included: a coverage outage.
5. **Labels.** Build the event table from independent sources, using news, NHC reports and USCG notices for start and end dates. PortWatch's AIS-derived disruption list (132 events in [PLAN.md](../PLAN.md)) is a sibling pipeline, useful only for comparison. Core set:
   - the ILA strike, 1–3 Oct 2024;
   - Baltimore from 26 Mar 2024;
   - the five 2024 hurricanes (verify dates);
   - Tropical Storm Chantal, 6 Jul 2025;
   - the 2025 tariff dips, labelled "demand", not "disruption".
6. **Scoring:**
   - event recall within a tolerance window, for example −1 to +3 days around the start;
   - detection delay;
   - alarm precision, i.e. the share of alarms that overlap an event window;
   - false alarms per port-year in quiet periods (2025 is useful here);
   - no point adjustment, and VUS-PR when comparing many detectors.
7. **Small-sample honesty.** Expect about 20–40 port-events in total. Freeze thresholds on 2024 and test on 2025, or use leave-one-event-out. Report a per-event table with exact binomial intervals, not a single F1.

### R4. Which features matter

| Feature | Evidence | Expected value |
|---|---|---|
| Current queue and its recent trend | Queueing theory ([Little 1961](https://doi.org/10.1287/opre.9.3.383); [Kingman 1961](https://doi.org/10.1017/S0305004100036094)); persistence of congested queues | Highest, at all horizons |
| Service capacity: berth-start rate, at-berth occupancy, queue-to-throughput ratio | [Bagchi et al. 2025](https://arxiv.org/abs/2509.22961) (terminal and pilot bottlenecks); [Komaromi et al. 2022](https://www.imf.org/en/Publications/WP/Issues/2022/03/25/Supply-Chains-and-Port-Congestion-Around-the-World-515673) (two-thirds of delay at anchor, one-third at berth); CPPI berth hours | High, especially at 2–7 days |
| Arrivals: approach-zone counts within the receiver horizon; later, declared ETA and destination from the live feed | ETA literature (§d); near-Poisson arrivals in [PLAN.md](../PLAN.md) | High at h = 1 only with the archive; up to 1–3 days once live data exist |
| Calendar: weekday, US holidays, month | Standard; v2's weekday profile | Moderate |
| Weather: wind, waves, surge, visibility, NHC advisories | [Verschuur 2020](https://doi.org/10.1016/j.trd.2020.102393) (surge and wind lengthen disruptions; fog is too short to see in daily data); [Bagchi 2025](https://arxiv.org/abs/2509.22961) (pilot availability after disruptions); [Kuai 2025](https://arxiv.org/abs/2509.22656) and [Kuai 2026](https://arxiv.org/abs/2611.07296) (cyclone features) | High during events, low otherwise. Free sources: [Open-Meteo](https://open-meteo.com/), [NDBC](https://www.ndbc.noaa.gov/), [CO-OPS](https://tidesandcurrents.noaa.gov/), [NHC](https://www.nhc.noaa.gov/data/tcr/) |
| Upstream and network congestion: neighbouring ports and complexes, PortWatch chokepoints and export-port calls | [Peng 2023](https://doi.org/10.1080/03088839.2022.2057608) (propagation helps); [Kuai 2025](https://arxiv.org/abs/2509.22656) (centrality and resilience) | Unproven for US daily queues; keep only if an ablation shows skill, as [PLAN.md](../PLAN.md) requires |
| Vessel mix and size | CPPI size bands; [Rao 2024](https://arxiv.org/abs/2401.14498) (berth, mooring type, cargo) | Moderate for waiting times, low for counts |
| Schedule reliability | No free port-level source found | Skip unless a free proxy, such as the spread of liner arrival times from repeat calls, helps in ablation |
| Tide and draft windows at deep-draft ports | Hypothesis | Try at Savannah, Houston and the Columbia River |

### R5. What accuracy is realistic

I found no published number to anchor on. What follows is reasoned judgement from §c2 and the facts in [PLAN.md](../PLAN.md).

- **h = 1 day.** Persistence and AR(1) are hard to beat. Any gain comes from approach-zone arrivals and from berthings already under way.
- **h = 3–7 days.** This is the best chance of skill over the best naive baseline with an interval that excludes zero. It is most likely at ports with real queues and during build-ups and clear-downs. In the calm 2024–25 regime, many ports will hover near zero skill against AR(1).
- **h = 8–14 days.** Forecasts sit close to climatology. Skill appears only in long episodes such as strike backlogs or sustained congestion.
- **The release gate.** The gate in [PLAN.md](../PLAN.md) (positive skill with an interval excluding zero, at h ≥ 3, on ≥ 10 ports) is a sound bar that may not be met. If only the busiest ports pass, report that as the finding; do not loosen the gate.
- **Waiting times.** Calibrated distributions look achievable; sharp point accuracy does not, because berth windows, cargo readiness and commercial waiting are unobserved. Rank-based C will be driven mostly by port and queue position. The informative tests are calibration and coverage within each port.
- **Detection.**
  - Expect high recall for full closures at medium and large ports (hurricanes, Baltimore).
  - For the strike, expect high recall only if detectors run per vessel class.
  - Expect low recall for short or partial events (fog, single-terminal outages) and at small ports.

### R6. Pitfalls to avoid

1. **Circular benchmarks.** BTS "anchored" counts, PortWatch and GFW are all AIS pipelines, so agreement with them is not truth. Get at least one non-AIS check: CBP entrance dates, terminal berth line-ups where their terms allow, or the official LA–LB Marine Exchange counts.
2. **The invisible queue.** Offshore holding areas, slow steaming, Virtual Arrival and the ~50 nm reception horizon all hide waiting. Mark structural breaks such as LA–LB in Nov 2021, and label outputs as the "visible queue".
3. **Training–serving skew.** The archive and the live feed differ in receivers, sampling, fields and latency. Run both in parallel for a period and measure the gap before switching.
4. **Leakage:**
   - publication lag;
   - episode and attribution labels that use the eventual berth;
   - tier thresholds computed on future data;
   - tuning on test origins.
5. **Waits that are not congestion:**
   - lightering, bunkering and cargo work at anchor;
   - commercial waiting by tankers and bulk carriers.
   Report container and non-container ships separately.
6. **Attribution in shared anchorages.** Forecast and report complexes where waits are shared. Carry the attribution uncertainty through, since 22% of waits do not berth at the attributed port.
7. **Low counts:**
   - never use MAPE;
   - MAE can reward forecasting zero, so prefer probabilistic scores;
   - pooled metrics are dominated by the busiest ports, so report results per port.
8. **Few events, many comparisons.** 30 ports × 14 horizons × several models invites false discoveries.
   - Pre-register the primary horizons and metrics.
   - Use DM/HLN tests and the origin-block bootstrap.
9. **Tuning on one port.** The 60 nm radius and other thresholds were tuned on Savannah. Validate them on other ports and coasts before reuse.
10. **Coverage outages mistaken for closures**, especially during storms (§e4).
11. **Foundation-model hazards:**
    - pretraining data may overlap with benchmarks;
    - licence terms;
    - leaderboard fragility ([CaFE](https://arxiv.org/abs/2610.26251)).
12. **History too calm to learn from.** Two mostly uncongested years cannot teach congestion dynamics; backfill (R0.3).

### R7. Public datasets that could add ground truth for US port queues and waits

| Dataset | What it can validate | Granularity and coverage | Caveat | Read |
|---|---|---|---|---|
| BTS "Containerships Awaiting Berths" ([y5ut-ibwt](https://data.bts.gov/Research-and-Statistics/Supply-Chain-and-Freight-Indicators/y5ut-ibwt)) | Queue counts | LA–LB, Savannah, All Other, All US; 309 observations each, 27 Jul 2021 to 8 Dec 2026 | MARAD/Marine Exchange; containerships only; LA–LB includes offshore holding | [F] |
| BTS "Containerships Anchored off U.S. Ports" (same dataset) | Regional anchored counts | East, Gulf, West; 266 observations; Tuesday snapshot | Based on AIS nav status, so a sibling pipeline | [F] |
| BTS "Capacity of Containerships Calling at U.S. Ports" (same dataset) | Arrival volume (TEU) | National; 412 observations from 6 Jan 2019 | Drawn from CBP vessel-management data, independent of AIS | [F] |
| BTS container vessel dwell times ([nfsh-p62e](https://data.bts.gov/d/nfsh-p62e)) | Time at berth | National monthly, Jan 2019 to Jun 2023 | A single aggregate series | [F] |
| CBP vessel entrances and clearances ([reports](https://www.cbp.gov/newsroom/accountability-and-transparency/cbp-reports-search?page=0)) | Per-vessel arrival dates by port (foreign trade) | Port-level | Arrivals, not waits; the IMF's benchmark for port-call detection | [S] |
| USACE Waterborne Commerce Statistics ([CISA page](https://www.cisa.gov/mts-resilience-resources/waterborne-commerce-statistics-center-wcsc-public-domain-data)) | Vessel trips and entrances | Port-level, annual | Slow release | [S] |
| USACE Lock Performance Monitoring System ([CISA](https://www.cisa.gov/mts-resilience-resources/lock-performance-monitoring-system-lpms); [data.gov](https://catalog.data.gov/dataset/waterway-locks)) | Queue delays at locks with official timestamps | Per lockage, inland | An analogue for testing survival models, not seaports; level of public detail uncertain | [S] |
| CPPI annex ([World Bank](https://openknowledge.worldbank.org/bitstreams/9cf20807-7dcd-4de7-9de2-fdb2d0589a73/download)) | Annual container-port time in port and index | Per port per year, from 2020 | Annual, containerships only, carrier data | Link found, not opened |
| UNCTADstat ([portal](https://unctadstat.unctad.org/)) | Time in port by country and ship type | National | Coarse | [S] |
| IMF PortWatch ([portal](https://portwatch.imf.org/)) | Daily port calls; disruption events | Per port per day | AIS-derived: use for comparison only | [S] |
| GFW port visits ([anchorages](https://globalfishingwatch.org/datasets-and-code-anchorages/); [events API](https://globalfishingwatch.org/our-apis/documentation/docs/v3/events)) | Port visits with confidence levels | Per visit; ~72 h delay | AIS-derived; free API key; check terms | [F]/[S] |
| CyPort / CyPortQA ([paper](https://arxiv.org/abs/2509.22656); [repository](https://github.com/ChenchenMobility/MLLM-Bench-CyPortQA)) | Hurricane impact outcomes | 145 ports, 90 storms, 2015–2023 | AIS-derived impact measures | [A] |
| Verschuur et al. event set ([paper](https://doi.org/10.1016/j.trd.2020.102393)) | Disruption episodes with phases | 141 incidents at 74 ports (data 2009–2017) | Must be rebuilt from the paper's tables and figures | [F] |
| MarTREC impact days ([report](https://rosap.ntl.bts.gov/view/dot/73003)) | Hurricane impact days at Gulf ports | 2017–2022 | AIS-derived; 90% PI rule | [F] |
| NHC tropical cyclone reports ([NHC](https://www.nhc.noaa.gov/data/tcr/)) and USCG port-condition notices ([Homeport](https://homeport.uscg.mil/)) | Event timing | Per storm or notice | Timing labels, not queue truth | [K] |

---

## References

Each entry ends with its reading-status tag. Links were checked on 14 Dec 2026; some publisher and agency pages (bts.gov, imf.org, Wiley, ASCE, Bloomberg, Port of LA) refuse scripted requests but open in a browser.

- Adams, MacKay (2007). Bayesian online changepoint detection. arXiv:0710.3742. https://arxiv.org/abs/0710.3742 [K]
- Aksu, Woo, Liu, Liu, Liu et al. (2024). GIFT-Eval: a benchmark for general time series forecasting model evaluation. arXiv:2410.10393. https://arxiv.org/abs/2410.10393 [M]
- Alessandrini, Mazzarella, Vespe (2019). Estimated time of arrival using historical vessel tracking data. IEEE Transactions on Intelligent Transportation Systems 20(1):7–15. https://doi.org/10.1109/TITS.2017.2789279 [A]
- Angelopoulos, Bates (2021). A gentle introduction to conformal prediction and distribution-free uncertainty quantification. arXiv:2107.07511. https://arxiv.org/abs/2107.07511 [K]
- Angelopoulos, Candès, Tibshirani (2023). Conformal PID control for time series prediction. arXiv:2307.16895. https://arxiv.org/abs/2307.16895 [K]
- Ankerst, Breunig, Kriegel, Sander (1999). OPTICS: ordering points to identify the clustering structure. ACM SIGMOD Record 28(2):49–60. https://doi.org/10.1145/304181.304187 [K]
- Ansari, Shchur, Küken, Auer, Han et al. (2025). Chronos-2: from univariate to universal forecasting. arXiv:2510.15821. https://arxiv.org/abs/2510.15821 [A+S]
- Arbabkhah, Sedaghat, Jafari Kang, Hamidi (2024). Automatic Identification System-based prediction of tanker and cargo estimated time of arrival in narrow waterways. Journal of Marine Science and Engineering 12(2):215. https://doi.org/10.3390/jmse12020215 [P]
- Aristov, Li (2024). MIT Center for Transportation & Logistics publication page on US import supply-chain dynamics with a spatio-temporal graph neural network. https://ctl.mit.edu/publications/elucidating-us-import-supply-chain-dynamics-spatio-temporal-graph-neural-network [M]
- Arslanalp, Koepke et al. (2025). Nowcasting global trade from space. IMF Working Paper WP/25/93. https://www.imf.org/-/media/files/publications/wp/2025/english/wpiea2025093-print-pdf.pdf [F]
- Ashley, Guillot, Lane et al. (2023). Container port performance assessment: a nonnegative matrix factorization approach. Maritime Economics & Logistics 25(4):639–666. https://doi.org/10.1057/s41278-022-00248-4 [M]
- Auer, Podest, Klotz, Böck, Klambauer et al. (2025). TiRex: zero-shot forecasting across long and short horizons with enhanced in-context learning. arXiv:2505.23719. https://arxiv.org/abs/2505.23719 [M]
- Bagchi, Bathgate, Mitchell, Asborno, Kress et al. (2025). Measuring capacities in multimodal maritime port systems with anchorage queues. arXiv:2509.22961. https://arxiv.org/abs/2509.22961 [A+S]
- Bai, Fernández-Villaverde, Li, Zanetti (2024). The causal effects of global supply chain disruptions on macroeconomic outcomes: evidence and theory. NBER Working Paper 32098. https://www.nber.org/papers/w32098 ; VoxEU summary: https://cepr.org/voxeu/columns/causal-effects-and-policy-implications-global-supply-chain-disruptions [S]
- Bandara, Hyndman, Bergmeir (2021). MSTL: a seasonal-trend decomposition algorithm for time series with multiple seasonal patterns. arXiv:2107.13462. https://arxiv.org/abs/2107.13462 [K]
- Barnwal, Cho, Hocking (2022). Survival regression with accelerated failure time model in XGBoost. Journal of Computational and Graphical Statistics 31(4):1292–1302. https://doi.org/10.1080/10618600.2022.2067548 ; tutorial: https://xgboost.readthedocs.io/en/latest/tutorials/aft_survival_analysis.html [A]
- Belcore, Polimeni (2026). Times of ships in container ports: automatic identification system data for analyzing traffic conditions at a maritime terminal. Frontiers in Future Transportation 6. https://doi.org/10.3389/ffutr.2025.1735788 [S]
- Bergmeir, Hyndman, Koo (2018). A note on the validity of cross-validation for evaluating autoregressive time series prediction. Computational Statistics & Data Analysis 120:70–83. https://doi.org/10.1016/j.csda.2017.11.003 [K]
- Birant, Kut (2007). ST-DBSCAN: an algorithm for clustering spatial–temporal data. Data & Knowledge Engineering 60(1):208–221. https://doi.org/10.1016/j.datak.2006.01.013 [K]
- Bloomberg (2024). Baltimore bridge collapse: diverted ship routes (graphic). https://www.bloomberg.com/graphics/2024-baltimore-bridge-collapse-ship-diverted-routes/ [S]
- Bracher, Ray, Gneiting, Reich (2021). Evaluating epidemic forecasts in an interval format. PLOS Computational Biology 17(2):e1008618. https://doi.org/10.1371/journal.pcbi.1008618 [K]
- Bureau of Transportation Statistics. Information about the Port of Baltimore. https://www.bts.gov/current-transportation-statistics/information-about-port-baltimore [S]
- Bureau of Transportation Statistics. Monthly average container vessel dwell times at the top 25 U.S. container ports, January 2019 to June 2023 (dataset nfsh-p62e). https://data.bts.gov/d/nfsh-p62e [F]
- Bureau of Transportation Statistics. Supply chain and freight indicators (dataset y5ut-ibwt), queried 14 Dec 2026. https://data.bts.gov/Research-and-Statistics/Supply-Chain-and-Freight-Indicators/y5ut-ibwt ; earlier indicator table iiy2-kmkn: https://data.bts.gov/d/iiy2-kmkn [F]
- Campello, Moulavi, Sander (2013). Density-based clustering based on hierarchical density estimates. PAKDD 2013, LNCS 7819:160–172. https://doi.org/10.1007/978-3-642-37456-2_14 [K]
- Candès, Lei, Ren (2023). Conformalized survival analysis. Journal of the Royal Statistical Society Series B 85(1):24–45. arXiv:2103.09763. https://arxiv.org/abs/2103.09763 [A]
- Cerdeiro, Komaromi, Liu, Saeed (2020). World seaborne trade in real time: a proof of concept for building AIS-based nowcasts from scratch. IMF Working Paper WP/20/57. https://www.imf.org/en/publications/wp/issues/2020/05/14/world-seaborne-trade-in-real-time-a-proof-of-concept-for-building-ais-based-nowcasts-from-49393 [F]
- Choi, Yoon (2025). Predicting ship waiting times using machine learning for enhanced port operations. IEEE Access 13:81377–81391. https://doi.org/10.1109/ACCESS.2025.3566429 [M]
- CISA. Lock Performance Monitoring System (LPMS). https://www.cisa.gov/mts-resilience-resources/lock-performance-monitoring-system-lpms ; data.gov "waterway locks": https://catalog.data.gov/dataset/waterway-locks [S]
- CISA. Waterborne Commerce Statistics Center (WCSC) public-domain data. https://www.cisa.gov/mts-resilience-resources/waterborne-commerce-statistics-center-wcsc-public-domain-data [S]
- Cramer, Ray, Lopez, Bracher et al. (2022). Evaluation of individual and ensemble probabilistic forecasts of COVID-19 mortality in the United States. PNAS 119(15):e2113561119. https://doi.org/10.1073/pnas.2113561119 [A]
- Croushore, Stark (2001). A real-time data set for macroeconomists. Journal of Econometrics 105(1):111–130. https://doi.org/10.1016/S0304-4076(01)00072-0 [K]
- CSO Ireland. Port visits using real-time shipping data: data source, methods and quality. https://www.cso.ie/en/releasesandpublications/fp/fp-pvrts/portvisitsusingreal-timeshippingdata/datasourcemethodsandquality/ [F]
- Czado, Gneiting, Held (2009). Predictive model assessment for count data. Biometrics 65(4):1254–1261. https://doi.org/10.1111/j.1541-0420.2009.01191.x [K]
- Das, Kong, Sen, Zhou (2024). A decoder-only foundation model for time-series forecasting (TimesFM). arXiv:2310.10688. https://arxiv.org/abs/2310.10688 [K]
- Davidson-Pilon (2019). lifelines: survival analysis in Python. Journal of Open Source Software 4(40):1317. https://doi.org/10.21105/joss.01317 [K]
- Diebold, Mariano (1995). Comparing predictive accuracy. Journal of Business & Economic Statistics 13(3):253–263. https://doi.org/10.1080/07350015.1995.10524599 [K]
- Dimitriou (2026). Historical knowledge graphs for global maritime estimated time of arrival. arXiv:2605.18408. https://arxiv.org/abs/2605.18408 [A]
- Dragović, Tzannatos, Park (2017). Simulation modelling in ports and container terminals: literature overview and analysis by research field, application area and tool. Flexible Services and Manufacturing Journal 29(1):4–34. https://doi.org/10.1007/s10696-016-9239-5 [M]
- Emmens, Amrit, Abdi, Ghosh (2021). The promises and perils of Automatic Identification System data. Expert Systems with Applications 178:114975. https://doi.org/10.1016/j.eswa.2021.114975 [A]
- Ester, Kriegel, Sander, Xu (1996). A density-based algorithm for discovering clusters in large spatial databases with noise. KDD-96, 226–231. https://cdn.aaai.org/KDD/1996/KDD96-037.pdf [K]
- Farhadi, Parr, Mitchell, Wolshon (2016). Use of nationwide Automatic Identification System data to quantify resiliency of marine transportation systems. Transportation Research Record 2549:9–18. https://doi.org/10.3141/2549-02 [S]
- Fine, Gray (1999). A proportional hazards model for the subdistribution of a competing risk. JASA 94(446):496–509. https://doi.org/10.1080/01621459.1999.10474144 [K]
- Franzkeit, Pache, Jahn (2020). Investigation of vessel waiting times using AIS data. In Dynamics in Logistics (LDIC 2020), Lecture Notes in Logistics, 70–78. https://doi.org/10.1007/978-3-030-44783-0_7 [A]
- FreightWaves (2021). It's official: 96 container ships are waiting to dock at SoCal ports. https://www.freightwaves.com/news/its-official-96-container-ships-are-waiting-to-dock-at-socal-ports [S]
- gCaptain (2021). New counting method suggests U.S. ship logjam longer than ever. https://gcaptain.com/new-counting-method-suggests-u-s-ship-logjam-longer-than-ever [S]
- gCaptain (2024). Ships queue at ports as U.S. dockworker strike enters third day. https://gcaptain.com/ships-queue-at-ports-as-u-s-dockworker-strike-enters-third-day [S]
- Gibbs, Candès (2021). Adaptive conformal inference under distribution shift. arXiv:2106.00170 (NeurIPS 2021). https://arxiv.org/abs/2106.00170 [A]
- Global Fishing Watch. Anchorages dataset: https://globalfishingwatch.org/datasets-and-code-anchorages/ [F]; Events API documentation: https://globalfishingwatch.org/our-apis/documentation/docs/v3/events [S]; Data caveats: https://api-doc.globalfishingwatch.org/our-apis/documentation/docs/v3/general-api-doc/data-caveats [S]
- Gneiting, Balabdaoui, Raftery (2007). Probabilistic forecasts, calibration and sharpness. Journal of the Royal Statistical Society Series B 69(2):243–268. https://doi.org/10.1111/j.1467-9868.2007.00587.x [K]
- Gneiting, Raftery (2007). Strictly proper scoring rules, prediction, and estimation. JASA 102(477):359–378. https://doi.org/10.1198/016214506000001437 [K]
- Graf, Schmoor, Sauerbrei, Schumacher (1999). Assessment and comparison of prognostic classification schemes for survival data. Statistics in Medicine 18(17–18):2529–2545. https://doi.org/10.1002/(SICI)1097-0258(19990915/30)18:17/18%3C2529::AID-SIM274%3E3.0.CO;2-5 [K]
- Gui, Hore, Ren, Barber (2022). Conformalized survival analysis with adaptive cutoffs. arXiv:2211.01227. https://arxiv.org/abs/2211.01227 [K]
- Hadjipieris, Dimitriou, Arandjelović (2025). Unsupervised port berth localization from Automatic Identification System data. Sensors 25(22):6845. https://doi.org/10.3390/s25226845 ; arXiv:2505.12046 [A]
- Haider, Hoehn, Davis, Greiner (2020). Effective ways to build and evaluate individual survival distributions. JMLR 21(85). https://www.jmlr.org/papers/v21/18-772.html [A]
- Harati-Mokhtari, Wall, Brooks, Wang (2007). Automatic Identification System (AIS): data reliability and human error implications. Journal of Navigation 60(3):373–389. https://doi.org/10.1017/S0373463307004298 [S]
- Harrell, Califf, Pryor, Lee, Rosati (1982). Evaluating the yield of medical tests. JAMA 247(18):2543–2546. https://doi.org/10.1001/jama.1982.03320430047030 [K]
- Harvey, Leybourne, Newbold (1997). Testing the equality of prediction mean squared errors. International Journal of Forecasting 13(2):281–291. https://doi.org/10.1016/S0169-2070(96)00719-4 [K]
- Hewamalage, Ackermann, Bergmeir (2023). Forecast evaluation for data scientists: common pitfalls and best practices. Data Mining and Knowledge Discovery 37(2):788–832. https://doi.org/10.1007/s10618-022-00894-5 [A]
- Hochenbaum, Vallis, Kejariwal (2017). Automatic anomaly detection in the cloud via statistical learning. arXiv:1704.07706. https://arxiv.org/abs/1704.07706 [K]
- Hyndman, Khandakar (2008). Automatic time series forecasting: the forecast package for R. Journal of Statistical Software 27(3). https://doi.org/10.18637/jss.v027.i03 [K]
- Hyndman, Koehler (2006). Another look at measures of forecast accuracy. International Journal of Forecasting 22(4):679–688. https://doi.org/10.1016/j.ijforecast.2006.03.001 [K]
- IMF PortWatch. Platform: https://portwatch.imf.org/ ; FAQ: https://portwatch.imf.org/pages/faqs [S]
- IMF/UN Global Platform (2025). PortWatch webinar slides. https://unstats.un.org/bigdata/events/2025/ai-data-science/webinar1/presentations/Mario%20and%20Alessandra%20-%20PortWatch%20-%20UNGP.pdf [F]
- Ishwaran, Kogalur, Blackstone, Lauer (2008). Random survival forests. Annals of Applied Statistics 2(3):841–860. https://doi.org/10.1214/08-AOAS169 [K]
- Jia, Adland, Prakash, Smith (2017). Energy efficiency with the application of Virtual Arrival policy. Transportation Research Part D 54:50–60. https://doi.org/10.1016/j.trd.2017.04.037 [A]
- Jiao, Lan, Liu, Zhou (2026). From ports to prices: the inflationary effects of global supply chain disruptions. IMF Working Paper WP/26/26. https://www.imf.org/-/media/files/publications/wp/2026/english/wpiea2026026-source-pdf.pdf [P]
- Kapoor, Narayanan (2023). Leakage and the reproducibility crisis in machine-learning-based science. Patterns 4(9):100804. https://doi.org/10.1016/j.patter.2023.100804 [K]
- Kaufman, Rosset, Perlich, Stitelman (2012). Leakage in data mining: formulation, detection, and avoidance. ACM Transactions on Knowledge Discovery from Data 6(4). https://doi.org/10.1145/2382577.2382579 [K]
- Kiel Institute for the World Economy. Kiel Trade Indicator. https://www.ifw-kiel.de/index.php?id=10 [S]
- Killick, Fearnhead, Eckley (2012). Optimal detection of changepoints with a linear computational cost. JASA 107(500):1590–1598. https://doi.org/10.1080/01621459.2012.737745 [K]
- Kim, Choi, Choi, Lee, Yoon (2022). Towards a rigorous evaluation of time-series anomaly detection. AAAI 36(7):7194–7201. https://doi.org/10.1609/aaai.v36i7.20680 [A]
- Kingman (1961). The single server queue in heavy traffic. Mathematical Proceedings of the Cambridge Philosophical Society 57(4):902–904. https://doi.org/10.1017/S0305004100036094 [K]
- Kolassa (2016). Evaluating predictive count data distributions in retail sales forecasting. International Journal of Forecasting 32(3):788–803. https://doi.org/10.1016/j.ijforecast.2015.12.004 [K]
- Kolley, Rückert, Kastner, Jahn, Fischer (2023). Robust berth scheduling using machine learning for vessel arrival time prediction. Flexible Services and Manufacturing Journal 35(1):29–69. https://doi.org/10.1007/s10696-022-09462-x [A]
- Komaromi, Cerdeiro, Liu (2022). Supply chains and port congestion around the world. IMF Working Paper WP/22/59. https://www.imf.org/en/Publications/WP/Issues/2022/03/25/Supply-Chains-and-Port-Congestion-Around-the-World-515673 [P]
- Kuai, Li, Zhang, Wang, Lord et al. (2025). U.S. port disruptions under tropical cyclones: resilience analysis by harnessing multiple-source dataset. arXiv:2509.22656. https://arxiv.org/abs/2509.22656 ; CyPortQA repository: https://github.com/ChenchenMobility/MLLM-Bench-CyPortQA [A]
- Kuai, Tang, Ma, Kong, Wang et al. (2026). Robust ranking of port impacts from impending tropical cyclones: a two-stage recommendation system. arXiv:2611.07296. https://arxiv.org/abs/2611.07296 [A]
- Kuehne+Nagel (2024). Port operational updates from around the world, 23 Oct 2024. https://mykn.kuehne-nagel.com/news/article/port-operational-updates-from-around-the-worl-23-Oct-2024 [S]
- Kvamme, Borgan, Scheel (2019). Time-to-event prediction with neural networks and Cox regression (pycox). JMLR 20(129). https://jmlr.org/papers/v20/18-424.html ; code: https://github.com/havakv/pycox [K]
- Li, Li, Mei, Wang, Hu, Wang (2023). Research on multi-port ship traffic prediction method based on spatiotemporal graph neural networks. Journal of Marine Science and Engineering 11(7):1379. https://doi.org/10.3390/jmse11071379 [A]
- Li, Yu, Shahabi, Liu (2018). Diffusion convolutional recurrent neural network: data-driven traffic forecasting. arXiv:1707.01926. https://arxiv.org/abs/1707.01926 [K]
- Li, Zhang, Wang (2023). Prediction of port recovery time after a severe storm. Final report, Maritime Transportation Research and Education Center (MarTREC). https://rosap.ntl.bts.gov/view/dot/73003 [F]
- Liboschik, Fokianos, Fried (2017). tscount: an R package for analysis of count time series following generalized linear models. Journal of Statistical Software 82(5). https://doi.org/10.18637/jss.v082.i05 ; CRAN: https://cran.r-project.org/package=tscount [K]
- Lim, Arık, Loeff, Pfister (2021). Temporal Fusion Transformers for interpretable multi-horizon time series forecasting. International Journal of Forecasting 37(4):1748–1764. https://doi.org/10.1016/j.ijforecast.2021.03.012 [K]
- Little (1961). A proof for the queuing formula: L = λW. Operations Research 9(3):383–387. https://doi.org/10.1287/opre.9.3.383 [K]
- Liu, He, Tang, Wang (2026). Beyond the next port: a multi-task transformer for forecasting future voyage segment durations. arXiv:2601.08013. https://arxiv.org/abs/2601.08013 [A+S]
- Liu, Paparrizos (2024). The elephant in the room: towards a reliable time-series anomaly detection benchmark (TSB-AD). NeurIPS 2024 Datasets and Benchmarks. https://proceedings.neurips.cc/paper_files/paper/2024/file/c3f3c690b7a99fba16d0efd35cb83b2c-Paper-Datasets_and_Benchmarks_Track.pdf ; code: https://github.com/TheDatumOrg/TSB-AD [A]
- Lloyd's List (2024a). US port strike ends after three days but backlog could take weeks to clear. https://www.lloydslist.com/LL1150860/US-port-strike-ends-after-three-days-but-backlog-could-take-weeks-to-clear [S]
- Lloyd's List (2024b). Ship queues fall after US ports reopen, limiting carrier rate upside. https://www.lloydslist.com/LL1150874/Ship-queues-fall-after-US-ports-reopen-limiting-carrier-rate-upside [S]
- Makridakis, Spiliotis, Assimakopoulos (2022). M5 accuracy competition: results, findings, and conclusions. International Journal of Forecasting 38(4):1346–1364. https://doi.org/10.1016/j.ijforecast.2021.11.013 [A]
- March, Metcalfe, Tintoré, Godley (2021). Tracking the global reduction of marine traffic during the COVID-19 pandemic. Nature Communications 12. https://doi.org/10.1038/s41467-021-22423-6 [K]
- MarineCadastre (BOEM/NOAA). Vessel traffic (AIS) data: https://marinecadastre.gov/ais ; NOAA InPort metadata: https://www.fisheries.noaa.gov/inport/item/73064 and https://www.fisheries.noaa.gov/inport/item/77594 [S]
- Millefiori, Braca, Zissis, Spiliopoulos, Marano, Willett (2021). COVID-19 impact on global maritime mobility. Scientific Reports 11. https://doi.org/10.1038/s41598-021-97461-7 [K]
- Millefiori, Zissis, Cazzanti, Arcieri (2016). Scalable and distributed sea port operational areas estimation from AIS data. IEEE ICDM Workshops 2016, 374–381. https://doi.org/10.1109/ICDMW.2016.0060 [S]
- Montero-Manso, Hyndman (2021). Principles and algorithms for forecasting groups of time series: locality and globality. International Journal of Forecasting 37(4):1632–1653. https://doi.org/10.1016/j.ijforecast.2021.03.004 [A]
- NBER Working Paper 35808 (2026). Shipping to America (authors include Bai, Fernández-Villaverde, Li, Marto and Zanetti; order not verified). https://www.nber.org/papers/w35808 ; summary: Federal Reserve Bank of St. Louis, On the Economy (Oct 2026), https://www.stlouisfed.org/on-the-economy/2026/oct/measuring-shipping-disruptions-satellite-data [S]
- NOAA National Hurricane Center. Tropical cyclone reports. https://www.nhc.noaa.gov/data/tcr/ [K]
- NOAA NESDIS (2025). 2025 Atlantic hurricane season marked by high-powered storms, no U.S. landfalling hurricanes. https://www.nesdis.noaa.gov/news/2025-atlantic-hurricane-season-marked-high-powered-storms-no-us-landfalling-hurricanes [S]
- Pearce, Jeong, Jia, Zhu (2022). Censored quantile regression neural networks for distribution-free survival analysis. arXiv:2205.13496 (NeurIPS 2022). https://arxiv.org/abs/2205.13496 [A]
- Pellemans, Slik, Bhulai (2025). Estimating vessel arrival times in global supply chains. Machine Learning with Applications 22:100751. https://doi.org/10.1016/j.mlwa.2025.100751 [F]
- Peng, Huang (2008). Survival analysis with quantile regression models. JASA 103(482):637–649. https://doi.org/10.1198/016214508000000355 [K]
- Peng, Bai, Yang, Yuen, Wu (2023). A deep learning approach for port congestion estimation and prediction. Maritime Policy & Management 50(7):835–860. https://doi.org/10.1080/03088839.2022.2057608 [A]
- Pölsterl (2020). scikit-survival: a library for time-to-event analysis built on top of scikit-learn. JMLR 21(212). https://jmlr.org/papers/v21/20-729.html ; docs: https://scikit-survival.readthedocs.io/ [K]
- Port of Los Angeles (2025). May 2025 cargo volumes (news release, 13 Jun 2025). https://portoflosangeles.org/references/2025-news-releases/news_061325_may_cargo [S]
- Portnoy (2003). Censored regression quantiles. JASA 98(464):1001–1012. https://doi.org/10.1198/016214503000000954 [K]
- Qiang, Niu, Peng, Li, Yang (2026). PortMiner: unsupervised data mining for functional areas extraction in port areas. Transportation Research Part E 209:104715. https://doi.org/10.1016/j.tre.2026.104715 [M]
- Rao, Wang, Gupta (2024). Predictive analysis for optimizing port operations. arXiv:2401.14498. https://arxiv.org/abs/2401.14498 [P]
- Riveiro, Pallotta, Vespe (2018). Maritime anomaly detection: a review. WIREs Data Mining and Knowledge Discovery 8(5):e1266. https://doi.org/10.1002/widm.1266 [K]
- Romano, Eckley, Fearnhead, Rigaill (2023). Fast online changepoint detection via functional pruning CUSUM statistics (FOCuS). JMLR; arXiv:2110.08205. https://arxiv.org/abs/2110.08205 [K]
- Romano, Patterson, Candès (2019). Conformalized quantile regression. arXiv:1905.03222 (NeurIPS 2019). https://arxiv.org/abs/1905.03222 [K]
- Salinas, Flunkert, Gasthaus, Januschowski (2020). DeepAR: probabilistic forecasting with autoregressive recurrent networks. International Journal of Forecasting 36(3):1181–1191. https://doi.org/10.1016/j.ijforecast.2019.07.001 [K]
- Shchur, Ansari, Turkmen, Stella, Erickson et al. (2025). fev-bench: a realistic benchmark for time series forecasting. arXiv:2509.26468. https://arxiv.org/abs/2509.26468 [S]
- Stankevičiūtė, Alaa, van der Schaar (2021). Conformal time-series forecasting. NeurIPS 34. https://proceedings.neurips.cc/paper/2021/hash/312f1ba2a72318edaaa995a67835fad5-Abstract.html [A]
- Tashman (2000). Out-of-sample tests of forecasting accuracy: an analysis and review. International Journal of Forecasting 16(4):437–450. https://doi.org/10.1016/S0169-2070(00)00065-0 [K]
- Taylor, Letham (2018). Forecasting at scale. The American Statistician 72(1):37–45. https://doi.org/10.1080/00031305.2017.1380080 [K]
- Touzinsky, Scully, Mitchell, Kress (2018). Using empirical data to quantify port resilience: Hurricane Matthew and the southeastern seaboard. Journal of Waterway, Port, Coastal, and Ocean Engineering 144(4). https://doi.org/10.1061/(ASCE)WW.1943-5460.0000446 [S]
- Truong, Oudre, Vayatis (2020). Selective review of offline change point detection methods. Signal Processing 167:107299. https://doi.org/10.1016/j.sigpro.2019.107299 ; ruptures: https://centre-borelli.github.io/ruptures-docs/ [K]
- Tutz, Schmid (2016). Modeling Discrete Time-to-Event Data. Springer Series in Statistics. https://doi.org/10.1007/978-3-319-28158-2 [K]
- UN Global Platform. AIS weekly port-calls dashboard. https://unstats.un.org/bigdata/task-teams/ttt-dashboards/ais-weekly-port-calls.cshtml [S]
- UNCTAD. Port call statistics methodology: https://unctad.org/node/35551 ; "Container ports: the fastest, the busiest, and the best connected": https://unctad.org/news/container-ports-fastest-busiest-and-best-connected ; Review of Maritime Transport chapter: https://www.un-ilibrary.org/content/books/9789210019156c006 ; UNCTADstat: https://unctadstat.unctad.org/ [S]
- Uno, Cai, Pencina, D'Agostino, Wei (2011). On the C-statistics for evaluating overall adequacy of risk prediction procedures with censored survival data. Statistics in Medicine 30(10):1105–1117. https://doi.org/10.1002/sim.4154 [K]
- US Coast Guard (archived c. 2012). Nationwide Automatic Identification System (NAIS) fact sheet. https://webarchive.library.unt.edu/web/20120916073501/http:/www.uscg.mil/hq/cg9/nais/pdf/nais.pdf [S]
- US Coast Guard. Homeport (port-condition and safety notices). https://homeport.uscg.mil/ [K]
- van den Burg, Williams (2020). An evaluation of change point detection algorithms. arXiv:2003.06222. https://arxiv.org/abs/2003.06222 [A]
- van Houwelingen (2007). Dynamic prediction by landmarking in event history analysis. Scandinavian Journal of Statistics 34(1):70–85. https://doi.org/10.1111/j.1467-9469.2006.00529.x [K]
- Verschuur, Koks, Hall (2020). Port disruptions due to natural disasters: insights into port and logistics resilience. Transportation Research Part D 85:102393. https://doi.org/10.1016/j.trd.2020.102393 ; open access: https://ora.ox.ac.uk/objects/uuid:5f339482-629f-4e2f-8580-a8c083e3bce6 [F]
- Wenzel, Chu, Schulte (2026). Inland-waterway ETA prediction (TRID record 2728122). https://trid.trb.org/View/2728122 [S]
- Wickramasuriya, Athanasopoulos, Hyndman (2019). Optimal forecast reconciliation for hierarchical and grouped time series through trace minimization. JASA 114(526):804–819. https://doi.org/10.1080/01621459.2018.1448825 [K]
- World Bank (2026). Container Port Performance Index: methodology note (10 Jun 2026). https://thedocs.worldbank.org/en/doc/aac122f6df85534428d66a7b9af4b7f6-0400012026/original/CPPI-Methodology-Note.pdf [F]; CPPI page: https://www.worldbank.org/en/topic/transport/publication/cppi ; annex dataset (not opened): https://openknowledge.worldbank.org/bitstreams/9cf20807-7dcd-4de7-9de2-fdb2d0589a73/download
- Wu, Keogh. Current time series anomaly detection benchmarks are flawed and are creating the illusion of progress. IEEE Transactions on Knowledge and Data Engineering (early access 2021). https://doi.org/10.1109/TKDE.2021.3112126 [A]
- Wu, Pan, Long, Jiang, Zhang (2019). Graph WaveNet for deep spatial-temporal graph modeling. arXiv:1906.00121. https://arxiv.org/abs/1906.00121 [K]
- Xue, Wang, Huo (2026). LLM-grounded explainable AI for supply chain risk early warning via temporal graph attention networks. arXiv:2603.04818. https://arxiv.org/abs/2603.04818 [A]
- Yan, Cheng, He, Yang (2022). Extracting ship stopping information from AIS data. Ocean Engineering 250:111004. https://doi.org/10.1016/j.oceaneng.2022.111004 [A]
- Yang, Wu, Wang (2021). Can we trust the AIS destination port information for bulk ships? Implications for shipping policy and practice. Transportation Research Part E 149:102308. https://doi.org/10.1016/j.tre.2021.102308 [P]
- Zaffran, Dieuleveut, Féron, Goude, Josse (2022). Adaptive conformal predictions for time series. ICML 2022, PMLR 162. https://proceedings.mlr.press/v162/zaffran22a.html [A]
- Zeng, Chen, Zhang, Xu (2023). Are transformers effective for time series forecasting? arXiv:2205.13504 (AAAI 2023). https://arxiv.org/abs/2205.13504 [K]
- Zhang, Bin, Wang, Peng, Wang, Halldearn et al. (2020). AIS data driven general vessel destination prediction: a random forest based approach. Transportation Research Part C 118:102729. https://doi.org/10.1016/j.trc.2020.102729 [A]
- Zhang, Su, Li, Su, Bae (2025). Doing shipping well with predictions: machine learning-based port congestion analysis. Maritime Policy & Management 53(2):263–284 (online 2025). https://doi.org/10.1080/03088839.2025.2483993 [A]
- Zhang, Xiang, Chen, Wang, Qiao et al. (2026). Beyond static leaderboards: capability-focused evaluation with structural diversity for time series foundation models (CaFE). arXiv:2610.26251. https://arxiv.org/abs/2610.26251 [A+S]

**Software and free data services mentioned:**
- Forecasting: [LightGBM](https://lightgbm.readthedocs.io/) · [statsforecast](https://github.com/Nixtla/statsforecast) · [tscount](https://cran.r-project.org/package=tscount)
- Calibration and changepoints: [MAPIE](https://github.com/scikit-learn-contrib/MAPIE) · [ruptures](https://centre-borelli.github.io/ruptures-docs/)
- Survival analysis: [lifelines](https://lifelines.readthedocs.io/) · [scikit-survival](https://scikit-survival.readthedocs.io/) · [pycox](https://github.com/havakv/pycox)
- Foundation models: [Chronos](https://github.com/amazon-science/chronos-forecasting) · [TiRex](https://github.com/NX-AI/tirex) · [TimesFM](https://github.com/google-research/timesfm)
- Weather and ocean data: [Open-Meteo](https://open-meteo.com/) · [NOAA NDBC](https://www.ndbc.noaa.gov/) · [NOAA CO-OPS](https://tidesandcurrents.noaa.gov/)
