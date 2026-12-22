# 06. Implementation patterns: how AIS analytics systems are built, and what fits a $0–20 monitor

*Research note, 14 December 2026. This is input to the plan of record ([PLAN.md][plan]), not a decision. It complements [note 05][note05], which covers data sources and licensing. Sources were accessed on 14 December 2026.*

> **Update, 22 December 2026.** This note plans the collector around Open Waters, which loses AISHub and aisstream.io on 1 January 2027. [Note 07](07-live-ais-services.md) compares the sources again. The collector's design still holds; its source is open. The text below is left as written.

## Executive summary

1. **Batch is how AIS analytics is built.** GFW, IMF PortWatch, EMODnet and NOAA all publish from scheduled batch pipelines [[A1]][r-A1] [[A6]][r-A6] [[A19]][r-A19] [[A17]][r-A17]; Kafka-style streaming appears where the product *is* the live feed (MarineTraffic, Kpler) [[A14]][r-A14] [[A12]][r-A12]. The team's batch-first design matches practice.
2. **Keep the one always-on part dumb.** The collector should only append raw frames and a receive timestamp to local hourly files. Decoding, dedup, static joins and classification belong in batch jobs that can be re-run.
3. **Live AIS cannot be replayed.** aisstream closes on 31 Dec 2026, in 17 days, and drops messages for slow clients [[A32]][r-A32]. Open Waters thins excess events, closes slow clients and has no resume [[A28]][r-A28]. The current consumer archives nothing; it keeps vessels only in memory [[L]][l-store]. Archive from day one, log every session and gap, and reconcile against NOAA when it publishes.
4. **Expect a thinner, minute-grained US feed in January.** Note 05 measured aisstream as the source of the latest report for 14–42% of vessels in five US port areas, with AISHub snapshots about a minute old carrying most of the rest [[N05]][note05]. Silence thresholds, dedup keys and coverage flags must assume that.
5. **Licensing decides what the API may serve.** Open Waters counts passing AIS records on "as a feed, API response, or download" as redistribution; AISHub forbids passing on positions; volunteer data is ODbL share-alike [[A29]][r-A29]. Serve aggregates, keep `source` on every record, and collect from the native `/v1` stream, whose events carry `source` [[A28]][r-A28].
6. **Match NOAA's grain and let NOAA win.** Downsample live positions to NOAA's one per minute [[A17]][r-A17], tag each row `source` = `live` or `noaa`, and let NOAA-derived labels supersede live ones as a new vintage.
7. **Parquet on R2 plus DuckDB is enough for tens of GB a year.** Compact daily files into monthly ones [[G7]][r-G7]. DuckDB 1.3 and later have a real spatial join [[G3]][r-G3]. DuckDB 2.0 (Oct 2026) changed the database-file format [[G5]][r-G5], so pin versions and keep Parquet as the contract.
8. **Supabase Free is a projection, not a store:** 500 MB, paused after a week of inactivity, no backups [[G14]][r-G14]. Rebuild it from Parquet and export it nightly.
9. **MLOps can be files:** run manifests, a champion/challenger alias file, an automated rolling-origin gate against naive baselines [[M10]][r-M10], and SQL data checks. MLflow, DVC, lakeFS and DuckLake can wait.
10. **Serve precomputed rows** under `/v1` with ETags and Cache-Control, and keep LLM tools few, typed, read-only and stamped with `as_of` and `source` [[V13]][r-V13]. Monitoring fits free tiers, but GCP budgets alert without capping spend [[O5]][r-O5], so cap Cloud Run instances. Estimated cost is $0–5 a month; the raw archive is the main variable.

## How to read the evidence labels

Every factual claim links to a source in the [references](#references). A citation with no label after it is **R**; weaker evidence is labelled after the link.

| Label | Meaning |
|---|---|
| **R** | I opened the primary page myself on 14 Dec 2026, through an automated fetcher, and the claim is the publisher's own statement |
| **Rp** | I opened the page, but only part of it was readable (a long page truncated, or a PDF's text without its figures). The claim comes from the part I read |
| **R2** | I opened the page, but it is a secondary report: a vendor describing itself, or one provider describing another. (As a label, R2 always follows a citation link; Cloudflare's object store of the same name appears only in prose) |
| **S** | Relayed from a search-engine excerpt. I did not open the page, often because the site refused automated access. Treat it as unverified |
| **P** | From the plan of record ([PLAN.md][plan]) or the repository code, read locally and not re-verified |
| **N05** | From [note 05][note05] (same date), not re-verified here |
| **E** | My own estimate or inference: arithmetic or engineering judgement, not a sourced fact |
| ⚠ | The source is dated before December 2023 (older than about three years) or is undated. Note 05 uses a two-year threshold; this note uses three, as briefed |

## Context: what is being designed

- **Batch package.** A Python package of batch jobs. NOAA's daily AIS files (about 250 MB compressed, 8–9 M rows a day) are filtered with DuckDB into Parquet, about 11 MB a day for cargo and tanker ships [[P]][plan] [[L]][l-noaa].
- **Classification.** Vessel-hours are classified as berth, waiting or moving against NOAA anchorage polygons and USACE dock points, using shapely and a scikit-learn BallTree. The resulting queue series tracks the BTS series closely (r = 0.95 at LA-LB, 0.985 at Savannah, 0.97 on held-out days) [[P]][plan].
- **Outputs and hosting.** Daily port metrics, models and forecasts are written to Parquet and served by FastAPI. The hosting plan is Supabase Free for serving tables, Cloud Run, Cloud Scheduler, R2, an e2-micro VM for the collector and Cloudflare Pages (PLAN §7–9) [[P]][plan].
- **Collector.** The websocket collector (about 50 msg/s) is meant to archive the live feed. Today's consumer keeps vessels only in an in-memory store and backs off from 5 s, doubling to 120 s, without jitter [[L]][l-consumer] [[L]][l-store].
- **Constraints.** The budget is $0–20 a month. aisstream closes on 31 Dec 2026, and Open Waters' free personal tier is the planned replacement [[A32]][r-A32] [[P]][plan].

## 1. How established systems ingest and process AIS (Q1)

**Answer.** The public analytics systems (GFW, PortWatch, EMODnet, NOAA, BTS) are scheduled batch pipelines over partitioned data. They clean and downsample early, then detect visits or stops with geofences or grid cells. Streaming stacks such as Kafka and Cassandra belong to organisations whose product is a live feed.

What transfers to a small budget is the discipline, not the infrastructure:
- immutable partitions;
- early downsampling;
- nulling bad fields;
- windowed identity;
- hysteresis in state rules;
- validation against an official series.

### 1.1 Survey

| System | Processing mode | Cleaning, dedup, downsampling | Storage and spatial method | Output |
|---|---|---|---|---|
| **Global Fishing Watch** (open-source pipelines) | Batch: Apache Beam on Dataflow, BigQuery in and out [[A1]][r-A1]. The anchorages pipeline runs daily in production on AIS and VMS, with stages for anchorage locations, named anchorages, port-state transitions, port visits and voyages [[A2]][r-A2]. The v4 release (Feb 2026) made no major change to AIS logic [[A4]][r-A4] | Out-of-range values set to null. Satellite messages dropped in hours where the satellite clock offset exceeds 30 s (with an hour of padding). Tracks split into segments so vessels sharing an MMSI separate. Identity is the most common value over 30 days. Dedup is not described [[A1]][r-A1] | Day-partitioned tables [[A1]][r-A1]. S2 level-14 cells (about 0.5 km) for anchorage discovery: 160k anchorages, 32k ports [[A3]][r-A3] ⚠ | REST API v3. Heatmap tiles as MVT, PNG or integer arrays at hour-to-year intervals, with data to about 96 h ago. 50k requests a day and 1.5 M a month. CC BY-NC [[A5]][r-A5] |
| **IMF PortWatch / UN Global Platform** | Daily scheduled pipeline built from library functions in GitHub, with logs for each step. It moved from weekly to daily and averages 42 min from extraction to publication. The slides claim the "same cost* to run PortWatch per month" as a mocha [[A6]][r-A6] Rp | About 60 M provider records a day, cut to about 271k by extraction (7 min), about 89k by processing (23 min) and about 4.3k for publication (12 min) [[A6]][r-A6] Rp. The underlying IMF method downsampled MarineTraffic data to hourly. It took slow (under 0.5 kn) moored points as candidates (anchored too, for large bulkers and tankers), built port polygons with weighted DBSCAN and classified visits with a random forest (91.3% accuracy) [[A9]][r-A9] Rp ⚠ | In CSO Ireland's use of the same UN data, every message carries an H3 index at all 16 resolutions, stored as Parquet [[A8]][r-A8] ⚠ | Daily published series [[A6]][r-A6] Rp. An earlier UNGP method counted unique ships within 1 km of each port per day [[A7]][r-A7] |
| **NOAA MarineCadastre** (the US baseline) | Batch releases with no planned maintenance cadence [[A17]][r-A17]; about 3–5 months behind [[N05]][note05] | Built from USCG NAIS daily NMEA logs, filtered to one message a minute, cut to the EEZ, with invalid MMSIs removed. The 2025 files switched to zstd, renamed fields, report sentinels as null and drop Alaska [[A17]][r-A17] | Daily CSV, plus experimental GeoParquet (2024 daily points, 2024–25 monthly tracks) tested with DuckDB and GeoPandas. The repo was archived on 17 Nov 2026 and moved [[A18]][r-A18] | Bulk files; the GeoParquet is CC0 [[A18]][r-A18] |
| **EMODnet vessel density** | Batch | Downsampled to 3 minutes. Keeps types 1, 2, 3, 5, 18, 19, 24 and 27, and removes duplicates, invalid MMSIs and points on land. A Kalman filter handles satellite noise [[A19]][r-A19] | PostGIS for the heavy steps, about 3 B records a year. Lines between consecutive positions are intersected with a 1 km grid [[A19]][r-A19] | Maps of ship-hours per km² [[A19]][r-A19] |
| **BTS container dwell times** | Batch: monthly averages, Jan 2019 to Jun 2023 [[A20]][r-A20] | From USCG AIS; dwell is time stationary at a terminal berth [[A20]][r-A20]. Geofences come from USACE Master Docks Plus, and speed 0 with anchor status starts the clock [[A21]][r-A21] S | — | Public-domain monthly averages for the top 25 container ports [[A20]][r-A20] |
| **Kpler** (now owner of MarineTraffic and Spire Maritime [[N05]][note05]) | Streaming product, delivered by REST, NMEA, Kafka or custom download. Over 1.2 B messages a day at sub-30 s frequency from 13,500 coastal receivers plus satellites [[A12]][r-A12] R2 | Terrestrial AIS downsampled within 5-minute windows per MMSI and message type; satellite data not downsampled. The combined feed is published out of timestamp order, and latency is defined as `created_at − timestamp`. Invalid MMSIs, 91/181 coordinates and positions on land are cleaned; names and dimensions are not [[A13]][r-A13] R2 | MarineTraffic moved from a monolith to Kafka-based streaming microservices [[A14]][r-A14] R2 ⚠ | Feeds, APIs, live maps |
| **Danish Maritime Authority** | Live store | — | AisStore on Apache Cassandra: inserts of at least 100,000 messages a minute, about 60,000 a minute in production, and short time-range queries under 1 s [[A10]][r-A10] ⚠ | Free historical CSV files [[A11]][r-A11] |
| **Digitraffic (Finland)** | Live feed | — | — | MQTT over WebSockets, with per-vessel `location` and `metadata` topics and a status topic, plus REST. CC BY 4.0, a `Digitraffic-User` header, and 5 MQTT connections a minute per IP [[A16]][r-A16] |
| **Streaming reference design** (Confluent demo) | Kafka | A Norwegian feed decoded with `gpsdecode` and pushed in by `kafkacat`. ksqlDB splits types 1/2/3 from type 5, keeps the latest static record per ship, and joins the two [[A15]][r-A15] Rp ⚠ | Elasticsearch and Kibana [[A15]][r-A15] Rp ⚠ | Dashboards |
| **Windward** | — | No public engineering detail; marketing pages only [[A27]][r-A27] S | — | — |

### 1.2 Libraries

| Library | What it offers | Fit here |
|---|---|---|
| **pyais** (MIT) | Decodes 27 message types, with multipart decoding via `decode(*parts)` and NMEA tag blocks. It has TCP and UDP stream readers and an `AISTracker` that tolerates out-of-order messages. It runs at about 300k messages a second on one CPython core [[A22]][r-A22] | Needed only if you archive raw NMEA (the `/v1` `nmea` field) and want to re-decode it |
| **AISdb** | SQLite and PostgreSQL backends; static, dynamic and aggregate tables; a Rust query module; noise filters on speed and distance [[A23]][r-A23] Rp | Schema ideas, not a dependency |
| **MovingPandas** | `ObservationGapSplitter`, `StopSplitter`, `OutlierCleaner`, `IqrCleaner`, and `TrajectoryStopDetector(max_diameter, min_duration)` [[A24]][r-A24] | Prototyping and checking stop and queue rules on samples |
| **scikit-mobility** | A general human-mobility library (JSS, 2022) [[A25]][r-A25] S ⚠ | Not AIS-specific; skip |

### 1.3 AIS details that shape the pipeline

These come from the gpsd AIVDM/AIVDO decoding guide [[A26]][r-A26] Rp ⚠ (version 1.58, June 2023):

- **Fragments.** Sentences can be multi-fragment. The static and voyage message (type 5) is 424 bits spread over two sentences, and wrong bit lengths are common in real traffic.
- **Timestamps.** A position report carries only the UTC *second* (0–59). The values 60–63 mean not available, manual input, dead reckoning and inoperative. The full time must come from the receiver, a tag block or the provider.
- **Sentinels.** Latitude 91, longitude 181, SOG 102.3 kn, COG 360° and heading 511 mean "not available".
- **Voyage data.** The type 5 ETA has no year, and the guide calls ETA and destination unreliable.
- **Reporting rates.** Class A ships report every 2–10 s under way and every 3 minutes at anchor or moored. Static data comes every 6 minutes.

What follows for queue measurement (E):
- A one-minute downsample yields about one row per 3 minutes for anchored ships, so the vessel-hour classifier must treat 3-minute spacing as normal.
- A ship's type is known only once its first static message arrives, up to about 6 minutes after its first position. So the collector must not filter by ship type; that filter belongs after the static join.
- ETA and destination can be features or hints, never labels.

### 1.4 What transfers, and what does not

Transfer these practices:

1. **Immutable, re-runnable batch partitions**, as GFW, PortWatch and NOAA use. Re-running a day must reproduce its outputs.
2. **Downsample early to one fixed grain per vessel.** NOAA uses 1 minute [[A17]][r-A17], EMODnet 3 minutes [[A19]][r-A19], Spire 5 minutes for terrestrial data [[A13]][r-A13] R2, and the IMF method hourly [[A9]][r-A9] Rp ⚠. Use NOAA's 1 minute so live and historical labels are comparable.
3. **Null, don't drop**, out-of-range fields, as GFW does [[A1]][r-A1]. Drop invalid MMSIs and points on land, as NOAA, EMODnet and Spire do [[A17]][r-A17] [[A19]][r-A19] [[A13]][r-A13] R2.
4. **Don't trust per-message identity.** GFW takes the most common value over 30 days [[A1]][r-A1]; an as-of join to the latest static record is the cheap version.
5. **Use hysteresis in state rules.** GFW enters a port at 3 km and leaves it at 4 km. It starts a stop below 0.2 kn, ends it above 0.5 kn, and treats 4 hours or more without AIS as a gap [[A3]][r-A3] ⚠. The same pattern stops berth, waiting and moving labels from flapping.
6. **Use discrete grids for discovery and density.** GFW uses S2 level-14 cells of about 0.5 km [[A3]][r-A3] ⚠, and CSO used H3 resolution 10 with a 3-ring neighbourhood [[A8]][r-A8] ⚠. Where authoritative polygons exist (NOAA anchorages, USACE docks), a direct point-in-polygon join is more precise.
7. **Validate against an official series.** The IMF method captured 94.3% of official US port calls [[A9]][r-A9] Rp ⚠, and CSO found a 1.9% overcount [[A8]][r-A8] ⚠. The BTS comparison in the plan is the same discipline [[P]][plan]; extend it to compare live data against NOAA.

Don't transfer Beam or Dataflow, BigQuery, Kafka, Cassandra or Elasticsearch, which are built for 10⁸–10⁹ messages a day. As a scale check (E), 50 msg/s is at most 4.32 M messages a day. That is:
- about 0.36% of Kpler's stated 1.2 B a day [[A12]][r-A12] R2;
- about 5% of DMA's production rate of 60,000 a minute [[A10]][r-A10] ⚠;
- about half of NOAA's national one-minute daily row count.

One process and DuckDB can handle that.

## 2. Geospatial storage and query patterns (Q2)

**Answer.** At tens of GB a year, the system of record should be Hive-partitioned Parquet on object storage, queried by DuckDB inside batch jobs. Postgres should hold only small serving tables. Partition by date only, compact closed months, store points as lon/lat columns, and pin the DuckDB version. Use H3 for density and coverage layers, not for classification.

### 2.1 Volumes

| Dataset | Basis | Per year |
|---|---|---|
| NOAA cargo and tanker positions | 11 MB a day [[P]][plan] | ~4 GB |
| Vessel-hours | 1.5 MB a day [[P]][plan] | ~0.55 GB |
| NOAA history kept from the backfill | one-off [[P]][plan] | ~30 GB in total |
| Live raw JSON, zstd | at most 4.32 M messages a day × ~700 B, compressed 8–12× (E) | ~90–140 GB at the 50 msg/s cap |
| Live typed Parquet, all ship types | ~15–30 B a row compressed (E) | ~25–45 GB at the cap |
| Live cargo and tanker rows at one a minute | five port areas, a subset of NOAA's national file (E) | well under ~4 GB |

Everything except the raw archive comes to a few tens of GB and fits single-node DuckDB. The raw archive is write-once insurance and is rarely read. The live figures are upper bounds; a thinner January feed would be smaller.

### 2.2 File formats

- **Store positions as plain Parquet** with DOUBLE `lon` and `lat` columns, sorted by time and MMSI (or by port, MMSI and time). Row-group min/max statistics on lon and lat already prune by bounding box, so a geometry column adds little for points (E).
- **GeoParquet 1.1** adds "bbox covering" columns so readers can prune row groups and pages. It supports WKB or GeoArrow encodings, and the default CRS is OGC:CRS84 [[G1]][r-G1].
- **Native Parquet GEOMETRY and GEOGRAPHY types** were adopted in 2025, with per-row-group bounding-box statistics. DuckDB, Arrow C++, Rust and others support them [[G2]][r-G2]. Consider them for polygon and track files once every reader you use supports them.
- **DuckDB 1.5** moved GEOMETRY into core, with per-row-group bounding-box statistics. The `geometry_always_xy` setting warns in 1.5, errors in 2.0 and defaults to true in 2.1 [[G4]][r-G4], so set it explicitly in every connection that uses geometry.

### 2.3 DuckDB as the engine

- **Spatial join.** Since 1.3.0, DuckDB plans a `SPATIAL_JOIN` that builds an R-tree on one side of the join. In a 58 M-row benchmark it took 28.7 s, against 107.6 s for a piecewise merge join and 1,799.6 s for a nested loop. The build side must fit in memory [[G3]][r-G3].
  - Anchorage polygons and dock buffers are tiny, which makes them the ideal build side. This can replace per-point shapely tests.
  - Keep the BallTree nearest-dock step until an equivalence test on validated days passes.
  - R-tree indexes speed up filters, not joins [[G10]][r-G10] S.
- **As-of joins.** `ASOF JOIN` attaches the latest record at or before each row's time [[G11]][r-G11] S. It is the natural way to join `vessel_static` to positions.
- **File and row-group sizes.** DuckDB recommends row groups of 100k–1 M rows, files of 100 MB–10 GB, at least as many row groups as threads, and zstd as lightweight compression [[G7]][r-G7]. Daily 11 MB files are ten times below that floor. Keep daily files for the open month, and compact each closed month into one file of about 330 MB.
- **Partitioning.** `COPY … (PARTITION_BY …)` writes Hive partitions, and filters on partition keys are pushed down [[G8]][r-G8]. Partition by date only, optionally with `source`. Region partitions would split 11 MB a day into five files of about 2 MB. Sort by port inside each file instead, and let row-group statistics do the pruning.
- **Remote reads.** DuckDB reads R2 through an `r2` secret [[G9]][r-G9] S. Fewer, larger files mean fewer HTTP requests per query, which is another reason to compact.
- **Version risk.**
  - DuckDB 2.0.0 (21 Oct 2026) is a long-term release supported until at least Oct 2027. Version 1.5 is supported to Mar 2027, and support for 1.4 ended on 17 Nov 2026 [[G5]][r-G5].
  - Versions before 2.0 cannot read 2.0 database files, and the PEG parser is now the default. The release notes advise testing on a shadow system first, and 2.0.1 is out [[G5]][r-G5].
  - The project's floor of `duckdb>=1.1` [[L]][l-pyproject] lets a lock upgrade jump a major version.
  - The h3 community extension currently lists support for DuckDB 1.5.5–2.0.1 [[G13]][r-G13], so extensions can lag core releases.
  - So pin `duckdb` to one minor series, upgrade on purpose, and never use `.duckdb` files as an interchange format.
- **DuckLake.** DuckLake 1.0 (Apr 2026) adds a catalog (SQLite, PostgreSQL or DuckDB) over Parquet. It provides snapshots, inlines small inserts by default (up to 10 rows) and includes maintenance functions; 1.1 has since shipped [[G6]][r-G6]. It would replace hand-made vintages with time travel, at the cost of a catalog dependency. Adopt it later.

### 2.4 PostGIS on Supabase Free

- **Limits.** The Free plan gives a 500 MB database, a shared CPU with 500 MB RAM, 5 GB egress (plus 5 GB cached), 1 GB file storage and two projects. Projects are "paused after 1 week of inactivity". There are no backups, no PITR, and one day of logs [[G14]][r-G14].
- **Pro is over budget.** It costs $25 a month, with 8 GB disk and daily backups kept for 7 days, and is never paused [[G14]][r-G14].
- **Connections.** Direct connections use IPv6 unless you buy the IPv4 add-on. The session pooler on port 5432 works over IPv4. The transaction pooler on port 6543 is meant for serverless clients and does not support prepared statements [[G15]][r-G15].
  - From Cloud Run, use the transaction pooler and turn off prepared statements in the driver.
  - From the VM, use the session pooler unless the VM has IPv6.
- **Partitions.** Supabase documents no TimescaleDB on Postgres 17, and offers `pg_partman` and `pg_cron` instead [[G16]][r-G16]. That suits the planned monthly partitions of `port_visits` and `anchorage_waits`.
- **PostGIS** installs into the `extensions` schema and uses GiST indexes [[G17]][r-G17].
- **What fits in 500 MB.** Daily port metrics (about 350k rows), forecasts, visits, waits and `vessel_latest` (about 5k rows) all fit [[P]][plan]. Positions and vessel-hours do not: they are already about 4.5 GB a year as Parquet. Alert at 400 MB.
- **Treat it as rebuildable.** With no backups, and a paused project serving nothing, Postgres should be a projection. A `publish` job rebuilds the tables from Parquet, and a nightly job exports them to R2. Hourly writes probably count as activity, but I did not verify how Supabase defines inactivity.

### 2.5 H3 and S2

H3 cell sizes [[G12]][r-G12]:

| Resolution | Average area | Average edge | Use here |
|---|---|---|---|
| 7 | 5.16 km² | 1.41 km | approach-area density and coverage maps |
| 8 | 0.737 km² | 0.531 km | anchorage-scale density, comparable to GFW's ~0.5 km S2 cells [[A3]][r-A3] ⚠ |
| 9 | 0.105 km² | 0.201 km | berth-area coverage |
| 10 | 0.015 km² | 0.076 km | stop detection (CSO, with a 3-ring neighbourhood [[A8]][r-A8] ⚠) |

Use H3, through the DuckDB h3 extension [[G13]][r-G13], for coverage and density layers and for public aggregates in place of positions. Compute cells in queries, rather than storing all 16 resolutions as CSO did [[A8]][r-A8] ⚠. Keep polygons for classification.

### 2.6 Recommendation

| Option | At tens of GB a year | Role |
|---|---|---|
| Hive-partitioned Parquet on R2, queried by DuckDB in jobs | storage cost only, no server, fast in batch | **system of record** |
| Supabase PostGIS (Free) | 500 MB cap, no backups | **serving projection** for aggregates and latest state |
| DuckLake catalog over the same Parquet | snapshots and time travel, one more dependency | later |
| Self-managed PostGIS or TimescaleDB on the VM | 1 GB RAM is too small alongside the collector (E) | avoid |

## 3. Websocket collection reliability (Q3)

**Answer.** Treat the live feed as lossy and impossible to replay. Keep the collector minimal: append raw frames plus `received_at`. Reconnect with jittered backoff, detect silence rather than disconnection, write files idempotently, and push decoding and dedup into batch. Watch message flow with a dead-man's switch, and reconcile against NOAA later.

### 3.1 What the feeds do when things go wrong

**aisstream** (current feed) [[A32]][r-A32] [[A33]][r-A33]:
- **Shutdown.** It closes on 31 Dec 2026 (UTC). Sign-ups and key creation are already disabled.
- **Handshake.** The subscription must be sent within 3 s of connecting.
- **Limits.** 3 subscribed connections per account, 3 open connections per IP, and at most one subscription update a second.
- **Slow clients.** Messages are dropped for slow consumers, and per-user bandwidth limits apply to uncompressed connections from Sep 2026.
- **Guarantees.** The docs advise "Reconnect with exponential backoff and jitter". There is no SLA and no replay.

**Open Waters** (replacement):
- **Endpoints.** There is a native stream (`wss://ais.openwaters.io/v1/stream`), an aisstream-compatible `/v0/stream`, an SSE variant, and `/v1/nmea`, which needs contributor access or above [[A28]][r-A28] Rp. Migrating from aisstream to `/v0` means changing the host name and using the token as `APIKey` [[A31]][r-A31].
- **Personal tier.** 2 streams, 50 msg/s, 400 sq° and 50 MMSIs; free, and it never expires [[A30]][r-A30].
  - Anonymous use allows 100 sq° or 10 MMSIs. The contributor tier allows 5 streams, 200 msg/s and any area [[A30]][r-A30].
  - The plan's five boxes total about 890 sq°, more than the 2 × 400 sq° allowance [[P]][plan].
- **Overload.** Events over a stream's rate "are thinned, and the stream stays up" [[A28]][r-A28] Rp.
  - A client that cannot keep up is closed with 1008 "client too slow". Bad tokens and too many connections also close with 1008.
  - Refusals under the connection cap return HTTP 429 with `Retry-After`. The anonymous welcome example shows `connects_per_min: 10`.
- **No resume.** "There is no resume on reconnect." `snapshot=1` returns last-known state up to 30 minutes old, and REST tracks reach back up to 366 days [[A28]][r-A28] Rp.
- **Time.** `time` is the source timestamp when that is within 30 s of Open Waters' receive time, and the receive time otherwise [[A28]][r-A28] Rp.
- **Provenance.** Native events carry `source`: one of `kystverket`, `barentswatch`, `digitraffic`, `aishub` or `aisstream`, or `station:…`, `udp:…` or `peer:…` for volunteer receivers [[A28]][r-A28] Rp.
  - They also carry `nmea`: "the sentences as received, or a re-encoded `!AIVDM` when the source was JSON" [[A28]][r-A28] Rp.
  - The page does not say whether personal tokens receive `nmea` on `/v1`, and I did not confirm whether `/v0` frames carry `source`. Test both.
- **`/v0` differences.** At most 50 MMSIs, 24 message-type names, and lowercase `latitude`, `longitude` and `time_utc` in MetaData [[A28]][r-A28] Rp.
- **Identification.** A User-Agent naming the app and a contact is required [[A28]][r-A28] Rp. Use a project URL or a shared mailbox.
- **US coverage.** The API page makes no statement about US coverage [[A28]][r-A28] Rp. Note 05 measured aisstream as the latest source for 14–42% of vessels in five US port areas, and describes AISHub data as snapshots about a minute behind [[N05]][note05].
- **Silent sockets.** Open Waters' migration page reports aisstream sockets that stayed open but delivered no data on 5–17 Aug and 19–22 Aug 2026, plus 1006 and 429 errors in September [[A31]][r-A31] R2. This is a competitor's claim that I could not verify.

**Licence** (Open Waters' licence FAQ, read in full) [[A29]][r-A29]:
- **Provenance.** "Keep the `source` field with each record when you cache or export it."
- **Redistribution.** "Passing AIS records to someone else as a feed, API response, or download is redistribution, whether you charge for it or share it for free."
- **AISHub.** Its terms allow credited displays and derived products "such as statistics and port calls", but prohibit passing on raw messages or positions.
- **Volunteer data** is ODbL. "Internal storage alone does not trigger ODbL share-alike." But publicly using a derivative database, "including publishing a map or report made from it", means offering that database under ODbL or a compatible licence. Other feeds keep their own terms.
- **aisstream.** "There are no published reuse terms for this source."
- **From note 05.** AISHub's new terms bind existing members from 1 Jan 2027, and Open Waters calls the treatment of previously stored observations "unresolved" [[N05]][note05].

The implication (E, not legal advice):
- Port-level queue counts and waits are the safe public product.
- A public live-vessel map, or a `vessel_latest` endpoint with coordinates, is redistribution and needs a check per source.
- Plan to release derived aggregate tables under ODbL, with attribution.

### 3.2 Collector architecture

```text
Open Waters /v1 ──► receive loop ──► spool/date=…/hour=…/<collector>-<session>-<seq>.jsonl   (append; flush ~1 s)
                        │
                        ├──► per-minute counters ──► heartbeat ping (counters in the body)
                        └──► session log: connect, subscribe, first/last message, close code and reason

convert-upload.timer (hourly, low priority):
    close finished files ─► zstd ─► typed Parquet (DuckDB, 1 thread) ─► If-None-Match upload ─► ledger ─► ping
```

Rules for the receive loop:
- **Do almost nothing per message.** Write one line such as `{"rx": <received_at_ns>, "msg": <frame>}`, bump the counters, and return. Parsing, enrichment and database writes stay out of the loop.
  - The websockets client buffers only 16 incoming messages by default (`max_queue`) [[C1]][r-C1] Rp.
  - A slow loop backs up into the provider, which then thins the stream or disconnects (E).
- **Rotate files** every hour and at every new session, so a file never spans a reconnect. The converter must tolerate a malformed last line.

A sketch of the loop (illustrative only; check names against the websockets version you pin):

```python
import asyncio
import time

from websockets.asyncio.client import connect
from websockets.exceptions import ConnectionClosed

SILENCE_S = 180  # reconnect when no message arrives for this long


async def collect(url, subscription, user_agent, spool, stats, watchdog):
    async for ws in connect(url, user_agent_header=user_agent):  # backs off on failed connects
        session = spool.new_session()                  # new file, new session-log row
        try:
            await ws.send(subscription)                # first thing on every connection
            while True:
                frame = await asyncio.wait_for(ws.recv(), timeout=SILENCE_S)
                spool.append(time.time_ns(), frame)    # no parsing in the loop
                stats.count(len(frame))
                watchdog.flowing()                     # allows WATCHDOG=1 to be sent
        except (ConnectionClosed, TimeoutError) as exc:
            await ws.close()
            session.close(exc)                         # close code and reason, or "silent_stall"
            await session.backoff_if_short()           # own jittered delay if it died quickly
```

### 3.3 Reconnect and backoff

- **Use the library's reconnect iterator.** `async for websocket in connect(...)` reconnects after transient errors and raises fatal ones. Its default delays grow exponentially with jitter, up to a 60 s cap [[C1]][r-C1] Rp.
- **Keepalive.** Pings go out every 20 s and expect a pong within 20 s, and `websocket.latency` gives the last round-trip time [[C2]][r-C2].
- **Subscribe first**, on every connection. aisstream allows 3 s [[A32]][r-A32].
- **Add your own delay for short sessions.** Don't rely on connection-level backoff for a session that opens and then closes at once, such as a 1008 right after the handshake. If a session lasted under about a minute, wait with jittered exponential backoff before reconnecting (E).
- **Classify closes** [[A28]][r-A28] Rp:
  - 1008 "client too slow": reconnect soon and raise a performance alarm.
  - 1008 for too many connections: another instance is running, so back off for a long time and alert.
  - 1008 for a bad token: stop and alert.
  - HTTP 429: wait for `Retry-After`.
- **Principles.** Use capped exponential backoff with jitter, limit retries, and avoid retry amplification across layers [[C3]][r-C3] ⚠. "Always use randomized exponential backoff", within a retry budget [[C4]][r-C4] Rp ⚠.
- **Run exactly one collector process per token**, with no blue/green overlap, so reconnects never trip connection limits.

### 3.4 Silence and gap detection

- **Socket state is not health.** A socket can stay open and deliver nothing; this was reported for aisstream in Aug 2026 [[A31]][r-A31] R2.
  - Track `last_message_at`. If nothing arrives for `SILENCE_S`, close, reconnect and log `silent_stall`.
  - Start at 180 s. Once AISHub snapshots about a minute apart carry most US traffic [[N05]][note05], never go below about 2 minutes (E).
- **Back it with systemd.** Use `Type=notify` and `WatchdogSec=` (for example 300 s), and send `WATCHDOG=1` through `sd_notify` only while messages are flowing. If the event loop hangs, or the feed stays silent through several reconnects, systemd kills the process (SIGABRT by default) and restarts it [[C5]][r-C5] Rp.
- **Unit settings** [[C5]][r-C5] Rp:
  - `Restart=on-failure` is the recommended choice for long-running services; `Restart=always` restarts regardless of how the process exited.
  - `RestartSec` defaults to 100 ms, so set it.
  - `RestartSteps=` and `RestartMaxDelaySec=` (systemd 254 and later) give exponential restart delays, and `RestartRandomizedDelaySec=` (262 and later) adds jitter. Check `systemctl --version` on the image.
  - `Type=notify` needs the process to send `READY=1`.

  ```ini
  [Service]
  Type=notify
  ExecStart=/path/to/venv/bin/python -m <collector module>
  WatchdogSec=300
  Restart=on-failure
  RestartSec=5
  # The next two need systemd 254 or later:
  RestartSteps=6
  RestartMaxDelaySec=300
  ```

- **Counters.** Per stream, per minute, record messages, bytes, the longest gap between messages, and the median provider lag. Distinct MMSIs can be counted in the converter.
- **Gap table** (converter). A port-hour gets `coverage_ok = false` when it has minutes with no messages, or fewer than a set share (start with 50%) of the median for the same hour of the week. Labels and API rows inherit the flag as `complete: false`.
- **Thinning.** Sustained rates near 50 msg/s mean thinning is likely.
  - Rebalance the boxes across the two streams, and subscribe only to Class A position and static types. Today's consumer also subscribes to `StandardClassBPositionReport` [[L]][l-consumer].
  - If AISHub snapshots arrive in bursts, a burst over the rate could be thinned even when the average is below it. The counters will show whether that happens (E).
- **Reconcile.** When NOAA publishes a day, compute live/NOAA coverage per port-hour, using distinct MMSIs and vessel-hours. This is both the gap audit and the validation of the live nowcast.

### 3.5 Idempotent archiving

- **Spool locally, then upload.** Deterministic object keys (`<collector>-<session>-<seq>`) make retries safe.
- **Upload with `If-None-Match: *`.** R2 evaluates conditional headers atomically and returns 412 PreconditionFailed if the object exists. For multipart uploads, the condition goes on `CompleteMultipartUpload` [[C10]][r-C10].
  - S3 has supported conditional writes since Aug 2024, at no extra charge [[C9]][r-C9]. GCS uses `ifGenerationMatch=0` [[C11]][r-C11].
  - A 412 still counts as an R2 Class A operation [[C12]][r-C12].
- **On a 412,** check the existing object's size and hash. Record each upload in a local ledger (SQLite). Delete local files only after the upload is confirmed and a retention window has passed.
- **Dedup in batch, not in the collector.** Duplicates can come from reconnects, `snapshot=1`, overlapping boxes and upstream merges.

### 3.6 Static and position messages, and dedup keys

- **Message types.** Position reports are types 1, 2 and 3 (Class A), 18 and 19 (Class B) and 27 (long range). Static data is type 5 (two sentences) and type 24 parts A and B [[A26]][r-A26] Rp ⚠.
  - JSON feeds decode for you.
  - The `/v1` `nmea` field lets you re-decode later with pyais, which reassembles multipart messages through `decode(*parts)` [[A22]][r-A22] [[A28]][r-A28] Rp.
- **Static table.** Keep static data as a slowly changing table: `vessel_static(mmsi, valid_from, imo, name, callsign, ship_type, dimensions, draught, destination, eta_raw, source)`. Resolve attributes by the most common value over a trailing window [[A1]][r-A1], and join them to positions with `ASOF JOIN` [[G11]][r-G11] S.
- **Collect every position message in the boxes,** and filter to cargo and tanker after the static join (§1.3).
- **Dedup keys.** Key on content (MMSI, message type, the AIS UTC-second field and the rounded position) as well as provider time (E).
  - A key on `time` alone can miss duplicates. Open Waters substitutes its receive time when the source timestamp is more than 30 s old [[A28]][r-A28] Rp.
  - So a repeated old snapshot could arrive with a different `time` each time (E).

### 3.7 Timestamps and clock skew

- **Store both times,** `provider_time` and `received_at`. Lag is `received_at − provider_time`, the same definition Spire uses for latency [[A13]][r-A13] R2.
- **Alert on lag.** Alert when the median lag exceeds 30 s, which is Open Waters' substitution threshold [[A28]][r-A28] Rp, or when lag is negative, which means the VM clock is ahead. GFW drops satellite data in hours whose clock offset exceeds 30 s [[A1]][r-A1].
- **Expect minute-level noise.** Once AISHub snapshots dominate, timing is good only to about a minute [[N05]][note05]. That is fine for hourly queues, but don't read meaning into sub-minute timing.
- **On GCE,** sync to the metadata server (`metadata.google.internal`), which smears leap seconds. Use chrony, and don't mix it with external NTP pools [[C6]][r-C6].
- **Keep everything in UTC,** and infer ETA years from the receive date.

### 3.8 Running on an e2-micro

- **The machine.** An e2-micro has 2 vCPUs at a 0.25 fractional share (12.5% each, sustained), bursts of up to 30 s, and 1 GB RAM [[C14]][r-C14].
- **Free tier.** It covers one e2-micro in us-west1, us-central1 or us-east1, 30 GB-months of standard persistent disk, and 1 GB a month of egress from North America [[O8]][r-O8].
- **CPU** is the scarce resource. The receive loop at 50 msg/s should fit, but measure it from day one (E).
  - An hour at the cap is about 180k messages, roughly 125 MB of JSON. Compressing and converting that should take seconds of CPU (E).
  - Run the converter at low priority, with DuckDB at `threads=1` and a `memory_limit` of a few hundred MB.
  - Classification, labels and forecasts run in Cloud Run Jobs.
- **Egress** will exceed the free 1 GB a month: an estimated 2–4 GB a month for typed Parquet alone, or 10–15 GB with raw JSON (E). I did not verify the overage rate. Measure the first week, then choose one of three options:
  - upload everything;
  - keep raw JSON on the VM disk for a rolling 30–60 days, and upload typed Parquet plus a sample;
  - land raw files in a same-region Cloud Storage bucket, whose free tier includes 5 GB-months of storage and 100 GB of egress [[O8]][r-O8]. I did not verify the in-region transfer price.
- **Disk.** 30 GB holds 30–60 days of compressed raw files at the estimated 250–380 MB a day (E). Cap journald, and alert at 70% disk use.

### 3.9 Monitoring the collector

- **healthchecks.io.** Each check has a ping URL with `/start`, `/fail`, `/<exit-status>` and `/log` variants, plus optional `rid` run IDs [[C7]][r-C7].
  - It stores up to 100 kB of POST body, and the docs ask for no more than 5 pings a minute per check [[C7]][r-C7].
  - The free Hobbyist plan has 20 checks and keeps 100 log entries per check [[C8]][r-C8].
- **Collector check.** Ping once a minute with the last minute's counters in the body, only if messages arrived. Use a 1-minute period and a 5-minute grace.
- **Converter check.** Ping `/start` and the exit status every hour. Ping `/fail` if the upload backlog exceeds 2 hours or disk use exceeds 70%.
- **Before 31 Dec,** run the aisstream consumer beside the new collector on the same boxes, and keep per-port hourly counts from both.

## 4. Small-scale MLOps (Q4)

**Answer.** Plain files are enough at this size:
- a manifest for each run;
- immutable data partitions with vintage stamps;
- a JSON alias file for the champion and challenger;
- an automated rolling-origin gate against naive baselines;
- SQL quality checks that fail the job.

MLflow (SQLite by default since 3.7), DVC, lakeFS and Evidently are worth adopting only when people or models multiply.

### 4.1 What to version

| Thing | Now | Later |
|---|---|---|
| Code and environment | git SHA and `uv.lock`. `uv sync --locked` fails if the lockfile is stale; `--frozen` skips the check [[M14]][r-M14]. Tag the container image with the SHA | — |
| Raw inputs | immutable partitions; external pulls stored as `vintage=<UTC stamp>`, as the plan already does [[P]][plan] | DuckLake snapshots [[G6]][r-G6] |
| Revisable series and labels | vintage semantics: each value records when it was known, like ALFRED/FRED's `realtime_start` and `realtime_end` [[M11]][r-M11]. NOAA labels supersede live ones as a new vintage | — |
| Models | `models/<name>/<version>/` with `manifest.json`; `registry.json` holds the `champion` and `challenger` aliases | MLflow aliases such as `models:/name@champion` [[M2]][r-M2] |
| Runs | one manifest per job run: inputs and vintages, code SHA, image digest, DuckDB version, row counts, check results | MLflow tracking |

A recent paper on reproducible maritime geospatial AI likewise relies on Parquet with embedded metadata and treats MLflow as optional [[M15]][r-M15] Rp.

### 4.2 MLflow or plain files

- **MLflow today.** Version 3.7.0 (Dec 2025) made SQLite the default backend. The file store is legacy and in maintenance mode, the model registry needs a database-backed store, and schema migrations run with `mlflow db upgrade` [[M1]][r-M1] [[M3]][r-M3].
  - Registry versions link to runs and are addressed by alias [[M2]][r-M2]. Stages are being deprecated in favour of aliases [[M4]][r-M4] S.
  - The latest release listed is 3.18.0 [[M3]][r-M3].
- **Why files suffice.** One scheduled job retrains a handful of models weekly. For that, a JSON alias file gives the same semantics with no server and no database to host. Adopt MLflow on SQLite when several people run experiments or the model count grows.
- **DVC and lakeFS.** DVC joined lakeFS in Nov 2025 and stays open source, with no breaking changes [[M5]][r-M5]. lakeFS is a single binary plus a KV store (PostgreSQL, DynamoDB or CosmosDB) plus object storage [[M6]][r-M6]. Both answer "which data trained this model?". At this scale, immutable partitions and manifests already answer it.

### 4.3 Retraining and release gates

- **Evaluate fairly.** Use a rolling forecasting origin (time-series cross-validation), and always compare against naive and seasonal-naive benchmarks [[M10]][r-M10] Rp ⚠. The plan found the v2 models no better than trivial baselines [[P]][plan], so the gate is the product.
- **The gate.** Promote a challenger only if it beats both seasonal-naive and the current champion on rolling-origin error over the last N origins. Check port by port: no port may get worse than a set tolerance (PLAN §5.6).
- **Weekly job.** Retrain, backtest, gate, then update `registry.json` with a conditional write and record the decision.
- **Daily job.** Score the champion (published) and the challenger (in shadow, stored for comparison).

### 4.4 Data quality and drift

- **Start with SQL assertions** inside the job. Write the results to `processed/quality/`, and exit non-zero on failure. Check:
  - rows and distinct MMSIs per partition against the trailing median;
  - shares of nulls and sentinel values;
  - shares of points on land or outside the boxes;
  - the live/NOAA coverage ratio;
  - waiting counts outside a trailing band;
  - forecast error against naive.
- **Pandera** validates DataFrame schemas. With Polars LazyFrames it checks only the schema unless set to `SCHEMA_AND_DATA`. `lazy=True` collects all errors, and `@check_types` decorates functions [[M7]][r-M7]. It is useful at module boundaries, such as the positions and labels schemas.
- **Evidently's drift preset** [[M8]][r-M8]:
  - for up to 1,000 rows it uses KS, chi-squared or z-tests at p ≤ 0.05;
  - for larger samples it uses Wasserstein or Jensen-Shannon distance at 0.1 or more;
  - it flags dataset drift when at least 50% of columns drift.

  With only a few daily series per port, monitoring residuals directly tells you more, so leave Evidently for later.
- **Great Expectations'** checkpoint machinery [[M9]][r-M9] S is heavier than this project needs.

### 4.5 Reproducibility and scheduling

- **Reproducibility** comes from the lockfile, a pinned DuckDB, a deterministic sort before every write, and the run manifest.
- **GitHub Actions** suits CI but not production schedules.
  - Scheduled workflows run on the default branch in UTC, can be delayed under high load, and have a 5-minute minimum interval. In public repositories they are disabled after 60 days without activity [[M12]][r-M12].
  - Jobs can run for up to 6 hours, and Actions is free on public repositories [[M13]][r-M13].
  - Production schedules belong in Cloud Scheduler (§6.3), as the plan intends [[P]][plan].

## 5. Serving (Q5)

**Answer.** Precompute everything the API serves, and make reads cheap to cache with ETags derived from a dataset version, Cache-Control, a versioned path and page tokens. Use GeoJSON for small layers and PMTiles for dense ones. LLM tools should be a few typed, read-only, bounded calls over the same service functions, returning provenance (`as_of`, `source`, `complete`).

### 5.1 Precompute, then serve

- **Others serve precomputed products.** GFW's API serves pre-aggregated tiles at fixed intervals [[A5]][r-A5], PortWatch publishes a daily dataset [[A6]][r-A6] Rp, and BTS publishes monthly averages [[A20]][r-A20].
- **This data also changes slowly:** hourly for live data, daily for NOAA. Compute every served table in the jobs, and keep the API to filtered reads by port and date range.
- **On-demand work** is limited to cheap reshaping, such as comparing two ports' precomputed rows, and to cached external lookups such as weather.

### 5.2 HTTP caching

- **ETags and 304s.** Use strong ETags with `If-None-Match` to answer `304 Not Modified`. A 304 must carry the header fields a 200 would have sent, including `ETag`, `Cache-Control` and `Vary` [[V10]][r-V10] Rp ⚠ (still the current standard).
- **Cheap ETags.** Every publish writes a `dataset_version`, which is the run ID. The ETag is a hash of `dataset_version`, the endpoint and the normalised query parameters, so the API can answer a revalidation without touching Postgres.
- **Cache-Control.** Use `public, max-age=300, stale-while-revalidate=3600` for hourly data, and longer lifetimes for daily and historical data.
  - `stale-while-revalidate` lets caches serve a stale copy while they revalidate [[V12]][r-V12] S ⚠.
  - RFC 9111 defines the caching rules [[V11]][r-V11] S ⚠.

### 5.3 API shape for time series and geo

- **Versioning.** Put the major version in the path (`/v1`), and publish a deprecation window. AIP-185 recommends 180 days [[V9]][r-V9]; GFW runs `/v3` with 3 months' notice [[A5]][r-A5].
- **Pagination.** Add opaque `page_token` and `next_page_token` to every list endpoint from the start. AIP-158 notes that adding pagination later is a breaking change; its example defaults to 50 items, with a maximum of 1,000 [[V8]][r-V8].
- **Time series.**
  - Use half-open UTC date ranges, for example `GET /v1/ports/{port_id}/daily?start=2026-11-01&end=2026-12-14`.
  - Every row carries `as_of`, `source` (`noaa` or `live`), `label_version` and `complete`.
  - A year of daily rows (about 365) needs no paging, but vessel-level lists do.
- **Geo.** Borrow the OGC API Features conventions: `/collections/{id}/items` with `bbox`, `datetime`, `limit` and `next` links, returning GeoJSON [[V5]][r-V5]. OGC API EDR's "sampling" pattern (time series at a point or area) [[V6]][r-V6] and OGC Moving Features for trajectories [[V7]][r-V7] S are references, not requirements.
- **GeoJSON** follows RFC 7946: WGS84 lon/lat order, an optional `bbox` member, and a note that 6 decimal places give about 10 cm precision [[V4]][r-V4] ⚠ (still the current standard). Five decimals, about 1 m, is plenty for vessels (E).

### 5.4 Maps: GeoJSON or vector tiles

- **GeoJSON** suits small layers: port boundaries, anchorages, berths and a few hundred aggregated features.
- **PMTiles** suits dense layers such as historical tracks and density grids.
  - A PMTiles archive is a single file read with HTTP range requests. It cannot be updated in place, so you rebuild it and swap it [[V1]][r-V1].
  - Static PMTiles on Cloudflare is the cheapest deployment. A Worker at about $5 that scales to zero adds Z/X/Y URLs [[V2]][r-V2].
  - tippecanoe writes `.pmtiles` directly (`-zg --drop-densest-as-needed`) [[V3]][r-V3].
- **Licensing still applies.** Under the terms in §3.1, public dense layers should be aggregates such as H3 density, not tracks.

### 5.5 LLM tool endpoints

- **Anthropic's engineering guidance** [[V13]][r-V13]:
  - prefer a few workflow-level tools to one tool per endpoint, and namespace them;
  - return human-readable fields rather than opaque IDs, and offer a `response_format` option (concise or detailed);
  - paginate, filter and truncate with sensible defaults;
  - make error messages actionable;
  - evaluate the tools against realistic tasks.
- **MCP's tools spec (2025-11-25)** [[V14]][r-V14]:
  - tools have an `inputSchema` and an optional `outputSchema`, and tool annotations are untrusted hints;
  - `structuredContent` should also be returned as serialised JSON text, and tool failures use `isError`;
  - servers must validate inputs, rate-limit and sanitise outputs, and a human should stay in the loop.
- **Groq tool use** takes `tools` with JSON Schema parameters and returns `tool_call_id`s. `llama-3.3-70b-versatile` supports parallel tool calls [[V15]][r-V15].

The recommended shape for the planned `get_port_queue`, `get_port_history`, `compare_ports` and `get_weather` tools [[P]][plan]:
- **Read-only, with bounded inputs:** a port enum, date ranges of at most 366 days, at most 5 ports, and defaults that return small payloads.
- **Self-describing results:** units in field names (`median_wait_hours`), plus `as_of`, `source`, `complete` and a short `caveats` string ("live estimate; NOAA reconciliation pending"), so the model can state uncertainty.
- **One implementation, two transports.** The tools call the same service functions as the REST handlers.
- **Guard rails:** validate inputs, rate-limit per client, cap tokens per conversation, and log every call with its arguments.
- **Later,** expose the same tools through an MCP server.

## 6. Observability and cost control (Q6)

**Answer.** Free tiers cover monitoring:
- healthchecks.io dead-man's switches for every scheduled unit;
- Sentry for exceptions;
- UptimeRobot for the API;
- Cloud Logging's 50 GiB allotment for structured logs.

Budgets only alert. The real guard rails are Cloud Run max-instances, explicit job timeouts, three fixed schedules, and size alarms on Supabase and R2.

### 6.1 Logs and errors

- **Structured logs.** Cloud Run parses JSON written to stdout or stderr into `jsonPayload`, and recognises `severity`, `message` and trace fields. Job executions are labelled [[O4]][r-O4]. Emit one JSON line per step with `run_id`, `job`, `port`, `rows_in`, `rows_out`, `duration_ms` and `status`.
- **Volume.** Cloud Logging's free allotment is 50 GiB per project per month [[O8]][r-O8]. Beyond it, ingestion costs about $0.50 per GiB, according to a search excerpt [[O10]][r-O10] S.
- **Never log per AIS message.** At 50 msg/s, even 200-byte lines come to about 26 GiB a month (E). Keep collector logs in journald with a size cap.
- **Sentry's free plan** gives 1 user, 5k errors a month, one uptime monitor, one cron monitor, 30 days of lookback and email alerts [[O11]][r-O11]. Use it for API and job exceptions.

### 6.2 Uptime and alerting

- **UptimeRobot's free plan** gives 50 monitors at 5-minute intervals and allows personal and commercial projects [[O12]][r-O12]. Point one at `/v1/health`, and make that endpoint run a trivial database query so a paused Supabase project shows up.
- **healthchecks.io** covers every scheduled unit (§3.9, §7.4).
- **Cloud Monitoring uptime checks** are an alternative, with 1 M executions free and alerting billed per condition, according to a search excerpt [[O10]][r-O10] S.

### 6.3 Cost guard rails

- **Cloud Run pricing** [[O1]][r-O1]:
  - request-based billing includes 180k vCPU-seconds, 360k GiB-seconds and 2 M requests free each month;
  - instance-based billing and jobs include 240k vCPU-seconds and 450k GiB-seconds free;
  - beyond that, request-based vCPU costs $0.000024 per vCPU-second and jobs cost $0.000018;
  - minimum instances are billed at an idle rate.
- **Max instances** default to 100. Google calls the setting a cost-safety limit and suggests starting small, such as 3 [[O2]][r-O2]. Set the API to `max-instances` 1–3 and `min-instances` 0.
- **Job timeouts.** A job task times out after 10 minutes by default, and the limit can be raised to 168 hours [[O3]][r-O3]. Set the timeout and retries for each job.
- **Budgets** notify but don't automatically cap spending, and the first notification can lag by hours [[O5]][r-O5] Rp.
- **Spend caps.** Google now documents budget spend caps for the Gemini API, Agent Platform, Cloud Run and Cloud Run functions [[O6]][r-O6].
  - Usage pauses when spend passes 100% of the cap. Persistent resources are not paused, and enforcement is not instant.
  - A cap would take the API offline at the limit, so evaluate it later.
- **Avoid the kill switch.** The programmatic "disable billing" pattern stops every service in the project [[O7]][r-O7] S, including the collector.
- **Cloud Scheduler** includes 3 free jobs per billing account, then charges $0.10 per job a month [[O9]][r-O9] S. Hence the three triggers.
- **Other free allowances** [[O8]][r-O8]: Cloud Storage 5 GB-months, Cloud Run 1 GB of egress a month, Secret Manager 6 secret versions, Artifact Registry 0.5 GB and Cloud Build 2,500 build-minutes. Keep the container image slim, and delete old versions to stay under 0.5 GB.
- **Cloudflare R2** [[C12]][r-C12]:
  - the free tier gives 10 GB-months, 1 M Class A and 10 M Class B operations a month, and no egress fees;
  - Standard storage rises from $0.015 to $0.0185 per GB-month, from 1 Jan 2027 for new subscriptions and from 15 Mar 2027 for existing ones;
  - Infrequent Access costs $0.01 per GB-month, with a 30-day minimum and $0.01 per GB to retrieve;
  - lifecycle rules can delete or transition objects after N days (up to 1,000 rules), and incomplete multipart uploads are aborted after 7 days by default [[C13]][r-C13] S.
- **Supabase Pro** costs $25 a month [[G14]][r-G14], which is over budget, so the 500 MB limit is a hard constraint.

### 6.4 Cost estimate

These are estimates (E), not quotes.

| Item | Assumption | $ a month |
|---|---|---|
| e2-micro and 30 GB standard disk | free-tier region, one instance [[O8]][r-O8] | 0 |
| VM egress for uploads | 2–15 GB a month against 1 GB free [[O8]][r-O8] | overage; rate not verified |
| Cloud Run Jobs | about 90–110k vCPU-seconds a month (hourly runs of about 90 s, daily about 12 min, weekly about 45 min) against 240k free [[O1]][r-O1] | 0 |
| Cloud Run API | low traffic, inside the request-based free tier [[O1]][r-O1] | 0 |
| Cloud Scheduler | 3 jobs [[O9]][r-O9] S | 0 |
| R2 | about 40–110 GB stored in year 1 (30 GB of NOAA plus live data), at $0.015–0.0185 per GB-month beyond 10 GB [[C12]][r-C12] | about 0.5–2 |
| Supabase Free | under 500 MB [[G14]][r-G14] | 0 |
| healthchecks.io, Sentry, UptimeRobot | free plans [[C8]][r-C8] [[O11]][r-O11] [[O12]][r-O12] | 0 |
| Groq, Cloudflare Pages, a domain | not researched here | — |
| **Total** | | **about 0–5** |

## 7. Reference architecture

### 7.1 Components

```mermaid
flowchart TB
  subgraph SRC["External sources"]
    direction LR
    OW["Open Waters AIS<br/>wss /v1 stream"]
    NOAA["NOAA MarineCadastre<br/>daily csv.zst"]
    EXT["PortWatch, BTS"]
    GEO["NOAA anchorages,<br/>USACE docks"]
  end

  subgraph VM["GCE e2-micro, always on"]
    direction LR
    COL["collector.service<br/>append raw frames"]
    SPOOL[("local spool")]
    CONV["convert-upload.timer<br/>hourly: zstd, typed Parquet,<br/>conditional upload"]
  end

  subgraph R2["Cloudflare R2: system of record"]
    direction LR
    RAW[("raw/")]
    INT[("interim/")]
    PROC[("processed/")]
    SERV[("serving/ and tiles/")]
  end

  SCHED["Cloud Scheduler<br/>3 triggers"]

  subgraph JOBS["Cloud Run Jobs, scale to zero"]
    direction LR
    HOURLY["hourly<br/>live build, last 6 h"]
    DAILY["daily<br/>NOAA, labels, metrics,<br/>scoring, publish"]
    WEEKLY["weekly<br/>retrain, gate, compaction"]
  end

  PG[("Supabase Postgres<br/>serving projection")]
  API["Cloud Run FastAPI<br/>/v1, ETags, LLM tools"]
  GROQ["Groq<br/>tool calling"]
  FE["Cloudflare Pages<br/>frontend"]
  MON["healthchecks.io, Sentry,<br/>UptimeRobot, budget alert"]

  OW --> COL --> SPOOL --> CONV
  CONV --> RAW
  CONV --> INT
  NOAA --> DAILY
  EXT --> DAILY
  GEO --> DAILY
  SCHED --> HOURLY
  SCHED --> DAILY
  SCHED --> WEEKLY
  INT --> HOURLY
  INT --> DAILY
  HOURLY --> PROC
  DAILY --> INT
  DAILY --> PROC
  PROC --> WEEKLY
  WEEKLY --> PROC
  HOURLY --> PG
  DAILY --> PG
  DAILY --> SERV
  PG --> API
  API <--> GROQ
  FE --> API
  FE --> SERV
  COL -. heartbeat .-> MON
  CONV -. ping .-> MON
  JOBS -. ping .-> MON
  API -. errors and uptime .-> MON
```

### 7.2 Data flow

1. **Collect** (continuous, on the VM). `collector.service` holds up to two Open Waters streams. It appends `{rx, msg}` lines to the spool, keeps the session log and per-minute counters, and pings healthchecks every minute.
2. **Convert and upload** (hourly at :05, on the VM). `convert-upload.timer`:
   - closes the previous hour and compresses its raw files with zstd;
   - converts them to typed Parquet with DuckDB on one thread;
   - writes the counter and session rows;
   - uploads with `If-None-Match: *`, updates the ledger and pings healthchecks.
3. **Hourly build** (at :20, a Cloud Run Job):
   - reads the last 6 hours of live typed Parquet;
   - dedups, downsamples to one row per MMSI-minute, and as-of joins static data;
   - classifies vessel-hours and computes port-hour queue metrics with coverage flags;
   - upserts Postgres and bumps `dataset_version`.
4. **Daily build** (06:15 UTC):
   - ingests any newly published NOAA days and the PortWatch vintage;
   - rebuilds NOAA-sourced labels, which supersede live ones for those days;
   - recomputes daily metrics, live/NOAA coverage and quality checks;
   - scores the champion and challenger;
   - publishes to Postgres (and optionally `serving/`), and exports Postgres to R2.
5. **Weekly build** (Mondays 07:00 UTC):
   - retrains challengers, runs rolling-origin backtests and the gate, and updates `registry.json`;
   - on its first run after a month closes, compacts that month, refreshes BTS and audits the lifecycle rules.
6. **Serve.** FastAPI on Cloud Run reads Postgres and answers revalidations from `dataset_version`. It runs the LLM tools through Groq against the same service functions, and the Cloudflare Pages frontend calls the API.

### 7.3 Storage layout

This extends PLAN §8 [[P]][plan]. Raw NOAA `.csv.zst` files are not kept, since they can be downloaded again; record their checksums in the run manifests instead.

```text
r2://<bucket>/
├── raw/
│   ├── live/v=1/date=YYYY-MM-DD/hour=HH/<collector>-<session>-<seq>.jsonl.zst   immutable; expires after 90 days
│   ├── live/sessions/date=YYYY-MM-DD/<collector>.parquet                       one row per connection
│   ├── live/counters/date=YYYY-MM-DD/<collector>.parquet                       per-minute messages, bytes, gaps, lag
│   ├── portwatch/vintage=<UTC stamp>.parquet                                   as in PLAN
│   ├── bts/vintage=<UTC stamp>.parquet
│   └── reference/geofences/v=<n>/{anchorages,docks,ports}.parquet
├── interim/
│   ├── ais_positions/source=noaa/date=YYYY-MM-DD.parquet                       open month; closed months become month=YYYY-MM.parquet
│   ├── ais_positions/source=live/date=YYYY-MM-DD/hour=HH.parquet                typed, deduped, one per MMSI-minute
│   ├── vessel_static/source=…/date=YYYY-MM-DD.parquet                           slowly changing rows
│   └── vessel_hours/source=…/date=YYYY-MM-DD.parquet                            as in PLAN
├── processed/
│   ├── labels/port_day/v=<label_version>/source=…/…                             NOAA supersedes live
│   ├── labels/port_hour/v=<label_version>/source=live/…
│   ├── coverage/date=YYYY-MM-DD.parquet                                        live against expected, live against NOAA
│   ├── quality/date=YYYY-MM-DD.parquet                                         check results
│   ├── backtests/<tag>/…                                                       as in PLAN
│   ├── forecasts/run=<stamp>/…                                                 as in PLAN
│   ├── models/<name>/<version>/{model, manifest.json, backtest.parquet}        as in PLAN
│   ├── models/registry.json                                                    champion and challenger aliases
│   └── runs/<job>/<run_id>.json                                                run manifests
├── serving/
│   ├── v1/…                                                                    optional static JSON snapshots
│   └── pg-export/date=YYYY-MM-DD/<table>.parquet                               nightly Postgres export
└── tiles/<layer>-<build_stamp>.pmtiles                                         later
```

### 7.4 Job schedule

| Unit | Runs on | When (UTC) | Work | Timeout | healthchecks.io |
|---|---|---|---|---|---|
| `collector.service` | VM, systemd | always on | stream to spool, counters, session log | `WatchdogSec=300` | ping each minute while messages flow; grace 5 min |
| `convert-upload.timer` | VM, systemd | hourly at :05 | close the hour, zstd, typed Parquet, conditional upload | 15 min | start and exit each hour; grace 30 min |
| `hourly` job | Cloud Run Job, Scheduler trigger 1 | hourly at :20 | live build over the last 6 hours | 15 min | start and exit; grace 30 min |
| `daily` job | Cloud Run Job, Scheduler trigger 2 | 06:15 | NOAA and PortWatch intake, labels, metrics, coverage, quality, scoring, publish, Postgres export | 60 min | start and exit; grace 2 h |
| `weekly` job | Cloud Run Job, Scheduler trigger 3 | Mondays 07:00 | retrain, backtests, gate; after a month closes, compaction, BTS refresh and audits | 4 h | start and exit; grace 6 h |
| R2 lifecycle rule | Cloudflare | managed | expire `raw/live/` after 90 days | — | monthly size check |

### 7.5 Monitoring

The thresholds are starting points (E); tune them from the first month of counters.

| What | Signal | Alert when | Where |
|---|---|---|---|
| Collector alive and receiving | 1-minute heartbeat with counters, sent only if messages flowed | no ping for 5 min | healthchecks.io |
| Feed completeness | messages per minute per stream, against the median for the same hour of the week | under 50% for 15 min, or zero for 3 min | converter, `/fail` |
| Thinning risk | messages per second per stream, against the 50 msg/s cap | 90% of the cap or more for an hour | daily quality report |
| Provider lag | median `received_at − provider_time` | over 30 s, or negative | converter |
| Reconnect churn | sessions per hour, from the session log | more than 10 an hour | converter, `/fail` |
| Upload backlog and disk | hours not yet uploaded; disk use | more than 2 h; over 70% | converter, `/fail` |
| Jobs ran | start and exit pings per run | a missed ping, or a non-zero exit | healthchecks.io |
| Data quality | SQL assertions | any failure | the job exits non-zero; Sentry |
| Live against NOAA | coverage ratio per port-day | under 0.8 | weekly report |
| API availability | `/v1/health`, which queries the database | 2 failures in a row | UptimeRobot |
| API exceptions | errors | a new issue | Sentry |
| Postgres size | `pg_database_size` | over 400 MB | daily job |
| Spend | GCP budget | 50%, 90% and 100% of $10 | billing email |
| R2 storage | bucket size | above the estimate in §6.4 | monthly check |

## 8. Practices

Each practice is tagged with when to adopt it:
- **Now**: before aisstream closes on 31 Dec 2026, or before the new collector goes into service.
- **When live**: before the public API or dashboard serves numbers from the live feed.
- **Later**: when scale, team size or product needs justify it.

### Collector and feed

| # | Practice | Basis | When |
|---|---|---|---|
| 1 | Write the new collector against Open Waters' native `/v1` stream, whose events carry `source`, `station` and `nmea`. Keep `/v0` (change the host, use the token as `APIKey`) as the fallback. Confirm with a test connection which fields a personal token receives | [[A28]][r-A28] [[A29]][r-A29] [[A31]][r-A31] | **Now** |
| 2 | Send a User-Agent naming the app and a contact: a project URL or a shared mailbox, never a personal address | [[A28]][r-A28] | **Now** |
| 3 | Run aisstream and Open Waters side by side on the same boxes until 31 Dec, keeping per-port hourly counts and distinct MMSIs from each | [[A32]][r-A32] [[N05]][note05] | **Now** |
| 4 | Fit the tier: at most 2 streams of 400 sq° each (the boxes now total about 890 sq°), with Class A position and static message types only | [[A30]][r-A30] [[P]][plan] [[L]][l-consumer] | **Now** |
| 5 | Keep the receive loop minimal: write `received_at` and the raw frame, count, and nothing else. Use hourly files, with a new file for each session | [[C1]][r-C1] | **Now** |
| 6 | Reconnect through the websockets iterator, and send the subscription first. Use capped, jittered backoff, including for sessions that die within a minute. Honour `Retry-After`, and treat bad-token and too-many-connections closes as alerts, not retries | [[C1]][r-C1] [[C3]][r-C3] [[A28]][r-A28] [[A32]][r-A32] | **Now** |
| 7 | Add a silence watchdog that reconnects after 180 s without a message. Feed systemd's `WatchdogSec` only while messages flow, and use `Restart=on-failure` with an explicit `RestartSec` | [[C5]][r-C5] [[A31]][r-A31] [[N05]][note05] | **Now** |
| 8 | Keep a session log and per-minute counters, and ping healthchecks every minute with the counters in the body | [[C7]][r-C7] [[C8]][r-C8] | **Now** |
| 9 | Store two timestamps (`provider_time` and `received_at`), and run chrony against the metadata server's NTP | [[A28]][r-A28] [[C6]][r-C6] | **Now** |
| 10 | Upload idempotently: deterministic keys, `If-None-Match: *` and a local ledger. Delete local files only after the upload is confirmed | [[C10]][r-C10] [[C12]][r-C12] | **Now** |
| 11 | Run one collector process per token, always | [[A28]][r-A28] [[A32]][r-A32] | **Now** |
| 12 | Measure the VM's real upload volume in the first week, then choose how raw files are kept (§3.8) | [[O8]][r-O8] | **Now** |

### Processing and labels

| # | Practice | Basis | When |
|---|---|---|---|
| 13 | Downsample live data to one position per MMSI per minute, with a `source` column. NOAA labels supersede live ones as a new vintage | [[A17]][r-A17] [[M11]][r-M11] | When live |
| 14 | Rebuild hourly over a 6-hour trailing window, and recompute the previous day once a day | E | When live |
| 15 | Dedup in batch on content (MMSI, type, AIS second, rounded position), null the sentinels, and drop implied-speed outliers | [[A1]][r-A1] [[A19]][r-A19] [[A28]][r-A28] [[A24]][r-A24] | When live |
| 16 | Keep `vessel_static` as a slowly changing table, join it with `ASOF JOIN`, and resolve identity by the most common value over 30 days | [[A1]][r-A1] [[G11]][r-G11] | When live |
| 17 | Set coverage flags per port-hour from the counters and the gap table, and carry `complete` through to the API | E | When live |
| 18 | Check live labels against NOAA labels for the same days before publishing live numbers, as the BTS check did for NOAA | [[P]][plan] [[A9]][r-A9] [[A8]][r-A8] | When live |
| 19 | Add hysteresis to the classifier (separate enter and exit thresholds, a minimum dwell, a gap rule), then re-validate against BTS | [[A3]][r-A3] | When live |
| 20 | Replace per-point shapely tests with DuckDB's `SPATIAL_JOIN` once an equivalence test on validated days passes | [[G3]][r-G3] | Later |

### Storage

| # | Practice | Basis | When |
|---|---|---|---|
| 21 | Pin DuckDB to one minor series, install with `uv sync --locked` everywhere, and record the version in each run manifest | [[G5]][r-G5] [[M14]][r-M14] [[L]][l-pyproject] | **Now** |
| 22 | Make Parquet the only interchange format, and never share `.duckdb` files between jobs | [[G5]][r-G5] | **Now** |
| 23 | Set `geometry_always_xy` explicitly wherever GEOMETRY is used | [[G4]][r-G4] | **Now** |
| 24 | Partition by date (and `source`) only, with no region partitions, and sort inside files | [[G7]][r-G7] [[G8]][r-G8] | **Now** |
| 25 | Treat Supabase as a projection: a `publish` job rebuilds it from Parquet, a nightly job exports it to R2, and an alert fires at 400 MB | [[G14]][r-G14] | **Now** |
| 26 | Connect from Cloud Run through the transaction pooler (port 6543, no prepared statements), and from the VM through the session pooler (port 5432, IPv4) | [[G15]][r-G15] | **Now** |
| 27 | Run the one-time NOAA backfill on a laptop, and upload only the filtered outputs | [[P]][plan], E | **Now** |
| 28 | Compact closed months into monthly files with row groups of 100k–1 M rows | [[G7]][r-G7] | When live |
| 29 | Create monthly partitions with `pg_partman` and `pg_cron` | [[G16]][r-G16] | When live |
| 30 | Add an R2 lifecycle rule that deletes `raw/live/` after 90 days, and keep one sampled day per week | [[C13]][r-C13] | When live |
| 31 | Use GeoParquet 1.1 or native Parquet geometry for polygon and track files | [[G1]][r-G1] [[G2]][r-G2] | Later |
| 32 | Replace hand-made vintages with DuckLake snapshots | [[G6]][r-G6] | Later |

### Models and data quality

| # | Practice | Basis | When |
|---|---|---|---|
| 33 | Write a run manifest for every job run | [[M15]][r-M15] | **Now** |
| 34 | Put vintage stamps on every revisable input and label | [[M11]][r-M11] | **Now** |
| 35 | Run production schedules from Cloud Scheduler, and keep GitHub Actions for CI | [[M12]][r-M12] [[O9]][r-O9] | **Now** |
| 36 | Keep `registry.json` with `champion` and `challenger` aliases, and score the challenger in shadow every day | [[M2]][r-M2] | When live |
| 37 | Run an automated weekly gate: rolling-origin backtests against naive, seasonal-naive and the champion, port by port | [[M10]][r-M10] [[P]][plan] | When live |
| 38 | Add SQL quality assertions that fail the job, and Pandera schemas at module boundaries | [[M7]][r-M7] | When live |
| 39 | Adopt MLflow on SQLite when several people experiment or models multiply | [[M1]][r-M1] [[M3]][r-M3] | Later |
| 40 | Adopt DVC or lakeFS only if manifests stop being enough | [[M5]][r-M5] [[M6]][r-M6] | Later |
| 41 | Add Evidently drift reports | [[M8]][r-M8] | Later |

### Serving

| # | Practice | Basis | When |
|---|---|---|---|
| 42 | Have the API read precomputed tables only | [[A5]][r-A5] [[A6]][r-A6] | **Now** |
| 43 | Put `/v1` in the path, and write down a deprecation window | [[V9]][r-V9] [[A5]][r-A5] | When live |
| 44 | Derive ETags from `dataset_version` and the parameters, send `Cache-Control` with `max-age` and `stale-while-revalidate`, and answer 304s without touching Postgres | [[V10]][r-V10] [[V12]][r-V12] | When live |
| 45 | Add page tokens to every list endpoint from the start | [[V8]][r-V8] | When live |
| 46 | Put `as_of`, `source`, `label_version` and `complete` on every row | [[M11]][r-M11] | When live |
| 47 | Make public products aggregates: no positions or tracks sourced from AISHub, volunteers or aisstream. Carry the attribution strings, and offer derived databases under ODbL where volunteer data feeds them. Decide this before launch | [[A29]][r-A29] [[N05]][note05] | When live |
| 48 | Use GeoJSON (lon/lat, at most 6 decimals) for small layers | [[V4]][r-V4] | When live |
| 49 | Offer four or five read-only, typed LLM tools that share the REST service functions. Put units, `as_of` and caveats in the results, and add input validation, rate limits, token caps and call logging | [[V13]][r-V13] [[V14]][r-V14] [[V15]][r-V15] | When live |
| 50 | Build PMTiles with tippecanoe for dense layers, and serve them statically | [[V1]][r-V1] [[V2]][r-V2] [[V3]][r-V3] | Later |
| 51 | Publish H3 density and coverage grids for public maps | [[G12]][r-G12] [[G13]][r-G13] | Later |
| 52 | Add an MCP server for the same tools, and use OGC API Features conventions for geo endpoints | [[V14]][r-V14] [[V5]][r-V5] | Later |

### Operations and cost

| # | Practice | Basis | When |
|---|---|---|---|
| 53 | Use three Cloud Scheduler triggers (hourly, daily, weekly) that start Cloud Run Jobs, each with an explicit timeout and retry setting | [[O3]][r-O3] [[O9]][r-O9] | **Now** |
| 54 | Set up healthchecks.io checks for the VM heartbeat, the converter and each job | [[C7]][r-C7] [[C8]][r-C8] | **Now** |
| 55 | Set a budget alert at $10 (50/90/100%), remembering that it does not cap spending | [[O5]][r-O5] | **Now** |
| 56 | Set the API to `max-instances` 1–3 and `min-instances` 0 | [[O1]][r-O1] [[O2]][r-O2] | **Now** |
| 57 | Write structured JSON logs, never log per AIS message, and cap journald on the VM | [[O4]][r-O4] [[O8]][r-O8] | **Now** |
| 58 | Add Sentry to the API and the jobs | [[O11]][r-O11] | When live |
| 59 | Point UptimeRobot at a `/v1/health` endpoint that queries the database | [[O12]][r-O12] | When live |
| 60 | Evaluate Cloud Run spend caps, and don't wire up the disable-billing kill switch | [[O6]][r-O6] [[O7]][r-O7] | Later |
| 61 | Consider an AIS receiver of your own at a key port, which earns the contributor tier and AISHub access (see note 05) | [[N05]][note05] | Later |

## 9. Open questions

1. **`/v1` fields.** Which fields does a personal token receive on `/v1` (`source`, `nmea`)? Do `/v0` frames carry `source`? Test with a connection today.
2. **Thinning.** Does Open Waters thin events per second or per minute? Do AISHub snapshots arrive in bursts that trip the thinning? The counters will tell.
3. **Egress price.** What does Compute Engine charge for egress beyond the free 1 GB, and is same-region transfer from GCE to Cloud Storage free? Not verified here.
4. **Supabase pause.** What counts as "activity" for Supabase's one-week pause? Not verified.
5. **systemd version.** Which systemd version does the VM image ship? `RestartSteps` needs 254 or later, and `RestartRandomizedDelaySec` needs 262 or later.
6. **AISHub continuity.** Will AISHub-sourced data stay in Open Waters after 1 Jan 2027? This is note 05's open question, and it should be put to Open Waters directly [[N05]][note05].

## References

All URLs were accessed on 14 December 2026. The labels are explained [above](#how-to-read-the-evidence-labels).

### AIS systems, feeds and libraries (A)

- **A1** Global Fishing Watch, pipe-segment (README). https://github.com/GlobalFishingWatch/pipe-segment — R
- **A2** Global Fishing Watch, anchorages_pipeline (README). https://github.com/GlobalFishingWatch/anchorages_pipeline — R
- **A3** Global Fishing Watch, anchorages, ports and voyages: dataset and method page. https://globalfishingwatch.org/datasets-and-code-anchorages/ — R ⚠ undated
- **A4** Global Fishing Watch, "Version 4 data pipeline release" (26 Feb 2026). https://globalfishingwatch.org/platform-update/version-4-data-pipeline-release/ — R
- **A5** Global Fishing Watch, API documentation (v3). https://globalfishingwatch.org/our-apis/documentation — R
- **A6** UN Global Platform and IMF, PortWatch webinar slides (2025). https://unstats.un.org/bigdata/events/2025/ai-data-science/webinar1/presentations/Mario%20and%20Alessandra%20-%20PortWatch%20-%20UNGP.pdf — Rp (text extracted; figures not seen)
- **A7** UN Global Platform, "Using AIS data on the UN Global Platform", conference slides (13 Jun 2024). https://unstats.un.org/bigdata/events/2024/conference/agenda/day4-sessions/greening-transport/presentations/Daniel%20Hopp%20-%2003%20-%202024_06_13_Using%20AIS%20data%20on%20the%20UN%20Global%20Platform.pdf — R (text extracted)
- **A8** Central Statistics Office (Ireland), "Port visits using real-time shipping data: data source, methods and quality" (3 Oct 2022). https://www.cso.ie/en/releasesandpublications/fp/fp-pvrts/portvisitsusingreal-timeshippingdata/datasourcemethodsandquality/ — R ⚠
- **A9** IMF Working Paper WP/20/57 (2020), an AIS-based port-call and trade nowcasting method. https://www.imf.org/-/media/Files/Publications/WP/2020/English/wpiea2020057-print-pdf.ashx — Rp ⚠. I read a text rendering served at https://www.imf.org/-/media/files/publications/wp/2020/english/wpiea2020057-print-pdf.pdf.md, which refuses plain automated requests.
- **A10** Danish Maritime Authority, AisStore (README). https://github.com/dma-ais/AisStore — R ⚠ undated, probably old
- **A11** Danish Maritime Authority, AIS data. https://www.dma.dk/safety-at-sea/navigational-information/ais-data — R
- **A12** Kpler, maritime data. https://www.kpler.com/solutions/fundamental-intelligence/maritime-data — R2 (vendor)
- **A13** Spire Maritime (Kpler), "AIS fundamentals" service documentation. https://servicedocs-sm.kpler.com/ais-fundamentals/ — R2 (vendor; the docs say they are being discontinued)
- **A14** Lenses.io, MarineTraffic customer story. https://lenses.io/customers/marine-traffic — R2 (vendor) ⚠ undated
- **A15** Confluent, "Streaming ETL and analytics for real-time location tracking" (Jun 2021). https://www.confluent.io/blog/streaming-etl-and-analytics-for-real-time-location-tracking/ — Rp ⚠
- **A16** Fintraffic Digitraffic, marine traffic. https://www.digitraffic.fi/en/marine-traffic/ — R
- **A17** NOAA InPort, Nationwide Automatic Identification System 2025 (updated 18 Sep 2026). https://www.fisheries.noaa.gov/inport/item/77594 — R
- **A18** MarineCadastre, ais-vessel-traffic (GitHub; archived 17 Nov 2026 and moved to the NOAA-OCM organisation). https://github.com/ocm-marinecadastre/ais-vessel-traffic — R
- **A19** EMODnet, behind the scenes of the Human Activities vessel density maps (8 Dec 2025). https://emodnet.ec.europa.eu/en/blog-8-december-2025-behind-scenes-emodnet-human-activities-vessel-density-maps — R
- **A20** BTS via data.gov, monthly average container vessel dwell times at the top 25 U.S. container ports. https://catalog.data.gov/dataset/monthly-average-container-vessel-dwell-times-at-the-top-25-u-s-container-ports-januar-2023 — R
- **A21** BTS, Port Performance Freight Statistics technical documentation. https://www.bts.gov/PPFS-Tech-Docs — S (HTTP 403 to automated requests)
- **A22** pyais (GitHub). https://github.com/M0r13n/pyais — R
- **A23** AISdb, SoftwareX 28:101952 (arXiv preprint, Jul 2024). https://arxiv.org/abs/2407.08082 — Rp
- **A24** MovingPandas documentation. https://movingpandas.readthedocs.io/en/main/ — R
- **A25** scikit-mobility, Journal of Statistical Software 103(4) (2022). https://www.jstatsoft.org/article/view/v103i04 — S ⚠
- **A26** gpsd, "AIVDM/AIVDO protocol decoding" (version 1.58, 24 Jun 2023). https://gpsd.gitlab.io/gpsd/AIVDM.html — Rp ⚠
- **A27** Windward, advanced intelligence. https://windward.ai/solutions/advanced-intelligence — S (marketing)
- **A28** Open Waters, AIS API documentation. https://openwaters.io/api/ais/ — Rp (a long page; part was read verbatim and part through the fetcher's summary)
- **A29** Open Waters, AIS licences and attribution FAQ. https://openwaters.io/ais/faq/license/ — R (read in full); R2 for its summaries of AISHub and other upstream terms
- **A30** Open Waters, AIS token tiers. https://openwaters.io/ais/token/ — R
- **A31** Open Waters, aisstream alternatives and migration. https://openwaters.io/ais/alternatives/aisstream/ — R for Open Waters' own instructions; R2 for its claims about aisstream
- **A32** aisstream.io, documentation. https://aisstream.io/documentation — R
- **A33** aisstream.io, home page. https://aisstream.io/ — R

### Storage and geospatial (G)

- **G1** GeoParquet 1.1.0 specification. https://geoparquet.org/releases/v1.1.0/ — R
- **G2** Apache Parquet blog, "Native geospatial types in Apache Parquet" (13 Feb 2026). https://parquet.apache.org/blog/2026/02/13/native-geospatial-types-in-apache-parquet/ — R
- **G3** DuckDB blog, spatial joins (8 Aug 2025). https://duckdb.org/2025/08/08/spatial-joins.html — R
- **G4** DuckDB blog, "Announcing DuckDB 1.5.0" (9 Mar 2026). https://duckdb.org/2026/03/09/announcing-duckdb-150.html — R
- **G5** DuckDB blog, "Announcing DuckDB 2.0.0" (21 Oct 2026). https://duckdb.org/2026/10/21/announcing-duckdb-200 — R
- **G6** DuckLake blog, "DuckLake 1.0" (13 Apr 2026). https://ducklake.select/2026/04/13/ducklake-10/ — R
- **G7** DuckDB docs, file formats performance guide. https://duckdb.org/docs/current/guides/performance/file_formats.html — R
- **G8** DuckDB docs, Hive partitioning. https://duckdb.org/docs/current/data/partitioning/hive_partitioning.html — R
- **G9** DuckDB docs, Cloudflare R2 import. https://duckdb.org/docs/current/guides/network_cloud_storage/cloudflare_r2_import — S
- **G10** DuckDB docs, R-tree indexes in the spatial extension. https://duckdb.org/docs/current/core_extensions/spatial/r-tree_indexes — S
- **G11** DuckDB docs, ASOF JOIN guide. https://duckdb.org/docs/current/guides/sql_features/asof_join — S
- **G12** H3, table of cell statistics across resolutions. https://h3geo.org/docs/core-library/restable/ — R
- **G13** DuckDB community extensions, h3. https://duckdb.org/community_extensions/extensions/h3 — R
- **G14** Supabase, pricing. https://supabase.com/pricing — R
- **G15** Supabase docs, connecting to Postgres. https://supabase.com/docs/guides/database/connecting-to-postgres — R
- **G16** Supabase docs, migrating to pg_partman. https://supabase.com/docs/guides/database/migrating-to-pg-partman — R
- **G17** Supabase docs, PostGIS. https://supabase.com/docs/guides/database/extensions/postgis — R

### Live collection and storage writes (C)

- **C1** websockets, asyncio client reference. https://websockets.readthedocs.io/en/stable/reference/asyncio/client.html — Rp
- **C2** websockets, keepalive and latency. https://websockets.readthedocs.io/en/stable/topics/keepalive.html — R
- **C3** Amazon Builders' Library, "Timeouts, retries, and backoff with jitter" (2019). https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/ — R ⚠
- **C4** Google, *Site Reliability Engineering*, chapter 22, "Addressing cascading failures" (2016). https://sre.google/sre-book/addressing-cascading-failures/ — Rp ⚠
- **C5** systemd.service manual page. https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html — Rp
- **C6** Google Compute Engine, configure NTP. https://cloud.google.com/compute/docs/instances/configure-ntp — R
- **C7** Healthchecks.io, pinging API. https://healthchecks.io/docs/http_api/ — R
- **C8** Healthchecks.io, pricing. https://healthchecks.io/pricing/ — R
- **C9** AWS, Amazon S3 conditional writes announcement (20 Aug 2024). https://aws.amazon.com/about-aws/whats-new/2024/08/amazon-s3-conditional-writes/ — R
- **C10** Cloudflare R2, S3 API compatibility. https://developers.cloudflare.com/r2/api/s3/api/ — R
- **C11** Google Cloud Storage, request preconditions. https://cloud.google.com/storage/docs/request-preconditions — R
- **C12** Cloudflare R2, pricing. https://developers.cloudflare.com/r2/pricing/ — R
- **C13** Cloudflare R2, object lifecycles. https://developers.cloudflare.com/r2/buckets/object-lifecycles — S
- **C14** Google Compute Engine, general-purpose machine families. https://cloud.google.com/compute/docs/general-purpose-machines — R

### MLOps (M)

- **M1** MLflow docs, backend stores. https://mlflow.org/docs/latest/self-hosting/architecture/backend-store/ — R
- **M2** MLflow docs, model registry. https://mlflow.org/docs/latest/ml/model-registry/ — R
- **M3** MLflow 3.7.0 release notes (5 Dec 2025). https://mlflow.org/releases/3.7.0/ — R
- **M4** MLflow GitHub issue #10336, deprecating model stages. https://github.com/mlflow/mlflow/issues/10336 — S
- **M5** DVC blog, "DVC joins lakeFS: your questions answered" (18 Nov 2025). https://dvc.org/blog/dvc-joins-lakefs-your-questions-answered/ — R
- **M6** lakeFS docs, architecture. https://docs.lakefs.io/concepts/architecture/ — R
- **M7** Pandera docs, Polars integration (version 0.36). https://pandera.readthedocs.io/en/latest/polars.html — R
- **M8** Evidently docs, data drift preset. https://docs.evidentlyai.com/metrics/preset_data_drift — R
- **M9** Great Expectations docs, checkpoint. https://docs.greatexpectations.io/docs/terms/checkpoint/ — S
- **M10** *Forecasting: Principles and Practice* (3rd edition), "Time series cross-validation". https://otexts.com/fpp3/tscv.html — Rp ⚠ (no edition date on the page)
- **M11** FRED API docs, real-time periods. https://fred.stlouisfed.org/docs/api/fred/realtime_period.html — R
- **M12** GitHub Docs, events that trigger workflows (`schedule`). https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows — R
- **M13** GitHub Docs, Actions usage limits, billing and administration. https://docs.github.com/en/actions/reference/usage-limits-billing-and-administration — R
- **M14** uv docs, project structure and the lockfile. https://docs.astral.sh/uv/concepts/projects/layout/ — R
- **M15** arXiv 2611.25884, reproducible maritime geospatial AI on BarentsWatch and MarineCadastre data (19 Nov 2026). https://arxiv.org/abs/2611.25884 — Rp

### Serving (V)

- **V1** Protomaps docs, PMTiles. https://docs.protomaps.com/pmtiles/ — R
- **V2** Protomaps docs, deploy. https://docs.protomaps.com/deploy/ — R
- **V3** tippecanoe (GitHub, maintained by Felt). https://github.com/felt/tippecanoe — R
- **V4** RFC 7946, The GeoJSON Format (Aug 2016). https://www.rfc-editor.org/rfc/rfc7946 — R ⚠ (still the current standard)
- **V5** OGC API – Features, overview. https://ogcapi.ogc.org/features/overview.html — R
- **V6** OGC API – Environmental Data Retrieval, overview. https://ogcapi.ogc.org/edr/overview.html — R
- **V7** OGC API – Moving Features, standard 22-003r3. https://docs.ogc.org/is/22-003r3/22-003r3.html — S
- **V8** Google AIP-158, pagination. https://google.aip.dev/158 — R
- **V9** Google AIP-185, API versioning (updated Oct 2024). https://google.aip.dev/185 — R
- **V10** RFC 9110, HTTP Semantics (Jun 2022). https://www.rfc-editor.org/rfc/rfc9110.html — Rp ⚠ (still the current standard)
- **V11** RFC 9111, HTTP Caching (Jun 2022). https://www.rfc-editor.org/rfc/rfc9111 — S ⚠ (still the current standard)
- **V12** RFC 5861, HTTP Cache-Control extensions for stale content (2010). https://www.rfc-editor.org/rfc/rfc5861 — S ⚠
- **V13** Anthropic Engineering, "Writing effective tools for agents" (11 Sep 2025). https://www.anthropic.com/engineering/writing-tools-for-agents — R
- **V14** Model Context Protocol specification 2025-11-25, server tools. https://modelcontextprotocol.io/specification/2025-11-25/server/tools — R
- **V15** GroqCloud docs, tool use overview. https://console.groq.com/docs/tool-use/overview — R

### Observability and cost (O)

- **O1** Google Cloud, Cloud Run pricing. https://cloud.google.com/run/pricing — R
- **O2** Cloud Run docs, maximum instances. https://cloud.google.com/run/docs/configuring/max-instances — R
- **O3** Cloud Run docs, task timeout for jobs. https://cloud.google.com/run/docs/configuring/task-timeout — R
- **O4** Cloud Run docs, logging. https://cloud.google.com/run/docs/logging — R
- **O5** Cloud Billing docs, budgets and budget alerts. https://cloud.google.com/billing/docs/how-to/budgets — Rp
- **O6** Cloud Billing docs, budget spend caps. https://docs.cloud.google.com/billing/docs/how-to/budgets-spend-caps — R
- **O7** Cloud Billing docs, disabling billing usage with notifications. https://docs.cloud.google.com/billing/docs/how-to/disable-billing-with-notifications — S
- **O8** Google Cloud, free cloud features (free tier). https://cloud.google.com/free/docs/free-cloud-features — R
- **O9** Google Cloud, Cloud Scheduler pricing. https://cloud.google.com/scheduler/pricing — S (only the page title rendered)
- **O10** Google Cloud Observability pricing. https://cloud.google.com/stackdriver/pricing — S (only the page title rendered)
- **O11** Sentry, pricing. https://sentry.io/pricing/ — R
- **O12** UptimeRobot, pricing. https://uptimerobot.com/pricing/ — R

### Internal sources

- **P** [docs/PLAN.md][plan], the plan of record (10 Dec 2026), especially §1, §4, §5.6 and §6–9. Read locally.
- **N05** [docs/research/05-scope-expansion.md][note05] (14 Dec 2026). I read its executive summary and its AISHub and Open Waters passages (§1a, §2.2, §2.5, §6) locally; its measurements are not re-run here.
- **L** Repository code, read locally: [pyproject.toml][l-pyproject], [src/dockwise/ingest/noaa_ais.py][l-noaa], [legacy/backend/AIS/ais_consumer.py][l-consumer] and [legacy/backend/AIS/ais_store.py][l-store].

[plan]: ../PLAN.md
[note05]: 05-scope-expansion.md
[l-pyproject]: ../../pyproject.toml
[l-noaa]: ../../src/dockwise/ingest/noaa_ais.py
[l-consumer]: ../../legacy/backend/AIS/ais_consumer.py
[l-store]: ../../legacy/backend/AIS/ais_store.py
[r-A1]: https://github.com/GlobalFishingWatch/pipe-segment
[r-A2]: https://github.com/GlobalFishingWatch/anchorages_pipeline
[r-A3]: https://globalfishingwatch.org/datasets-and-code-anchorages/
[r-A4]: https://globalfishingwatch.org/platform-update/version-4-data-pipeline-release/
[r-A5]: https://globalfishingwatch.org/our-apis/documentation
[r-A6]: https://unstats.un.org/bigdata/events/2025/ai-data-science/webinar1/presentations/Mario%20and%20Alessandra%20-%20PortWatch%20-%20UNGP.pdf
[r-A7]: https://unstats.un.org/bigdata/events/2024/conference/agenda/day4-sessions/greening-transport/presentations/Daniel%20Hopp%20-%2003%20-%202024_06_13_Using%20AIS%20data%20on%20the%20UN%20Global%20Platform.pdf
[r-A8]: https://www.cso.ie/en/releasesandpublications/fp/fp-pvrts/portvisitsusingreal-timeshippingdata/datasourcemethodsandquality/
[r-A9]: https://www.imf.org/-/media/Files/Publications/WP/2020/English/wpiea2020057-print-pdf.ashx
[r-A10]: https://github.com/dma-ais/AisStore
[r-A11]: https://www.dma.dk/safety-at-sea/navigational-information/ais-data
[r-A12]: https://www.kpler.com/solutions/fundamental-intelligence/maritime-data
[r-A13]: https://servicedocs-sm.kpler.com/ais-fundamentals/
[r-A14]: https://lenses.io/customers/marine-traffic
[r-A15]: https://www.confluent.io/blog/streaming-etl-and-analytics-for-real-time-location-tracking/
[r-A16]: https://www.digitraffic.fi/en/marine-traffic/
[r-A17]: https://www.fisheries.noaa.gov/inport/item/77594
[r-A18]: https://github.com/ocm-marinecadastre/ais-vessel-traffic
[r-A19]: https://emodnet.ec.europa.eu/en/blog-8-december-2025-behind-scenes-emodnet-human-activities-vessel-density-maps
[r-A20]: https://catalog.data.gov/dataset/monthly-average-container-vessel-dwell-times-at-the-top-25-u-s-container-ports-januar-2023
[r-A21]: https://www.bts.gov/PPFS-Tech-Docs
[r-A22]: https://github.com/M0r13n/pyais
[r-A23]: https://arxiv.org/abs/2407.08082
[r-A24]: https://movingpandas.readthedocs.io/en/main/
[r-A25]: https://www.jstatsoft.org/article/view/v103i04
[r-A26]: https://gpsd.gitlab.io/gpsd/AIVDM.html
[r-A27]: https://windward.ai/solutions/advanced-intelligence
[r-A28]: https://openwaters.io/api/ais/
[r-A29]: https://openwaters.io/ais/faq/license/
[r-A30]: https://openwaters.io/ais/token/
[r-A31]: https://openwaters.io/ais/alternatives/aisstream/
[r-A32]: https://aisstream.io/documentation
[r-A33]: https://aisstream.io/
[r-G1]: https://geoparquet.org/releases/v1.1.0/
[r-G2]: https://parquet.apache.org/blog/2026/02/13/native-geospatial-types-in-apache-parquet/
[r-G3]: https://duckdb.org/2025/08/08/spatial-joins.html
[r-G4]: https://duckdb.org/2026/03/09/announcing-duckdb-150.html
[r-G5]: https://duckdb.org/2026/10/21/announcing-duckdb-200
[r-G6]: https://ducklake.select/2026/04/13/ducklake-10/
[r-G7]: https://duckdb.org/docs/current/guides/performance/file_formats.html
[r-G8]: https://duckdb.org/docs/current/data/partitioning/hive_partitioning.html
[r-G9]: https://duckdb.org/docs/current/guides/network_cloud_storage/cloudflare_r2_import
[r-G10]: https://duckdb.org/docs/current/core_extensions/spatial/r-tree_indexes
[r-G11]: https://duckdb.org/docs/current/guides/sql_features/asof_join
[r-G12]: https://h3geo.org/docs/core-library/restable/
[r-G13]: https://duckdb.org/community_extensions/extensions/h3
[r-G14]: https://supabase.com/pricing
[r-G15]: https://supabase.com/docs/guides/database/connecting-to-postgres
[r-G16]: https://supabase.com/docs/guides/database/migrating-to-pg-partman
[r-G17]: https://supabase.com/docs/guides/database/extensions/postgis
[r-C1]: https://websockets.readthedocs.io/en/stable/reference/asyncio/client.html
[r-C2]: https://websockets.readthedocs.io/en/stable/topics/keepalive.html
[r-C3]: https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/
[r-C4]: https://sre.google/sre-book/addressing-cascading-failures/
[r-C5]: https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html
[r-C6]: https://cloud.google.com/compute/docs/instances/configure-ntp
[r-C7]: https://healthchecks.io/docs/http_api/
[r-C8]: https://healthchecks.io/pricing/
[r-C9]: https://aws.amazon.com/about-aws/whats-new/2024/08/amazon-s3-conditional-writes/
[r-C10]: https://developers.cloudflare.com/r2/api/s3/api/
[r-C11]: https://cloud.google.com/storage/docs/request-preconditions
[r-C12]: https://developers.cloudflare.com/r2/pricing/
[r-C13]: https://developers.cloudflare.com/r2/buckets/object-lifecycles
[r-C14]: https://cloud.google.com/compute/docs/general-purpose-machines
[r-M1]: https://mlflow.org/docs/latest/self-hosting/architecture/backend-store/
[r-M2]: https://mlflow.org/docs/latest/ml/model-registry/
[r-M3]: https://mlflow.org/releases/3.7.0/
[r-M4]: https://github.com/mlflow/mlflow/issues/10336
[r-M5]: https://dvc.org/blog/dvc-joins-lakefs-your-questions-answered/
[r-M6]: https://docs.lakefs.io/concepts/architecture/
[r-M7]: https://pandera.readthedocs.io/en/latest/polars.html
[r-M8]: https://docs.evidentlyai.com/metrics/preset_data_drift
[r-M9]: https://docs.greatexpectations.io/docs/terms/checkpoint/
[r-M10]: https://otexts.com/fpp3/tscv.html
[r-M11]: https://fred.stlouisfed.org/docs/api/fred/realtime_period.html
[r-M12]: https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows
[r-M13]: https://docs.github.com/en/actions/reference/usage-limits-billing-and-administration
[r-M14]: https://docs.astral.sh/uv/concepts/projects/layout/
[r-M15]: https://arxiv.org/abs/2611.25884
[r-V1]: https://docs.protomaps.com/pmtiles/
[r-V2]: https://docs.protomaps.com/deploy/
[r-V3]: https://github.com/felt/tippecanoe
[r-V4]: https://www.rfc-editor.org/rfc/rfc7946
[r-V5]: https://ogcapi.ogc.org/features/overview.html
[r-V6]: https://ogcapi.ogc.org/edr/overview.html
[r-V7]: https://docs.ogc.org/is/22-003r3/22-003r3.html
[r-V8]: https://google.aip.dev/158
[r-V9]: https://google.aip.dev/185
[r-V10]: https://www.rfc-editor.org/rfc/rfc9110.html
[r-V11]: https://www.rfc-editor.org/rfc/rfc9111
[r-V12]: https://www.rfc-editor.org/rfc/rfc5861
[r-V13]: https://www.anthropic.com/engineering/writing-tools-for-agents
[r-V14]: https://modelcontextprotocol.io/specification/2025-11-25/server/tools
[r-V15]: https://console.groq.com/docs/tool-use/overview
[r-O1]: https://cloud.google.com/run/pricing
[r-O2]: https://cloud.google.com/run/docs/configuring/max-instances
[r-O3]: https://cloud.google.com/run/docs/configuring/task-timeout
[r-O4]: https://cloud.google.com/run/docs/logging
[r-O5]: https://cloud.google.com/billing/docs/how-to/budgets
[r-O6]: https://docs.cloud.google.com/billing/docs/how-to/budgets-spend-caps
[r-O7]: https://docs.cloud.google.com/billing/docs/how-to/disable-billing-with-notifications
[r-O8]: https://cloud.google.com/free/docs/free-cloud-features
[r-O9]: https://cloud.google.com/scheduler/pricing
[r-O10]: https://cloud.google.com/stackdriver/pricing
[r-O11]: https://sentry.io/pricing/
[r-O12]: https://uptimerobot.com/pricing/
