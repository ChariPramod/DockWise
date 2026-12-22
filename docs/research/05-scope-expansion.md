# 05. Scope expansion: new geographies, adjacent data, product features

*Research note, 14 December 2026. This is input to the plan of record ([PLAN.md](../PLAN.md)), not a decision. Sources were accessed on 14 December 2026 unless marked otherwise.*

> **Update, 22 December 2026.** On 17 December Open Waters announced that it loses both AISHub and aisstream.io on 1 January 2027, and its paid plans now cost $14, $24 and $49 a month. Where this note treats Open Waters as the main US live feed (points 1, 4 and 9, §2.2, §2.4, §2.5 and §6), read [note 07](07-live-ais-services.md) instead. The text below is left as written.

## Executive summary

1. **Secure the US live feed first.** Once aisstream.io closes on 31 Dec 2026, Open Waters' US coverage rests mostly on AISHub; today aisstream still supplies the latest report for 14-42% of vessels in five US port areas (measured), and AISHub's new terms (binding on existing members from 1 Jan 2027) ban passing raw positions on, with Open Waters calling the handling of stored data after the change "unresolved".
2. **Of the national sources checked, only the Nordic ones give free per-ship AIS that may be used commercially:** Denmark's daily CSV archive (2006 on, about 3 days behind, with destination and ETA), Norway's open NLOD stream, and Finland's CC BY Digitraffic, which adds official port calls with ETA, ATA and ATD.
3. **Elsewhere the public options are weak or closed:** Australia's monthly AMSA files withhold vessel IDs under a licence, Canada has no open AIS, EMSA does not supply researchers, Singapore's data hub stopped registrations in July 2025, and Hong Kong publishes port-call lists rather than AIS.
4. **Satellite AIS prices are not public.** Kpler now owns MarineTraffic and Spire Maritime, and S&P Global agreed in 2025 to buy ORBCOMM's AIS business; the only published prices are terrestrial or per credit (Open Waters $49-199 a month, VesselFinder €175 per 5,000 records).
5. **Every research-access route is non-commercial** (Global Fishing Watch under CC BY-NC 4.0, the UN Global Platform, Spire data via ESA or Luxembourg), so nothing built on them can later carry ads or be sold.
6. **The best free adjacent data is US federal:** USCG port status, NWS, NHC, NDBC and CO-OPS, STB weekly rail dwell, Census port trade, and USACE and USDA barge data; EPA's 2022 port-emissions method and Climate TRACE (CC BY 4.0) give a free emissions baseline.
7. **Valuable but encumbered:** Panama Canal waits and booking slots (Tableau only; commercial reproduction needs ACP authorisation), PortWatch (IMF terms; its API throttled us with HTTP 429), and the LA and Vancouver port dashboards (login, or "all rights reserved").
8. **Recommended next three, at zero cost:** disruption alerts with subscriptions plus a read-only API of derived metrics; carbon-at-anchor estimates from measured waiting hours; and a Denmark-Finland pilot that validates the classifier and trains ETA and time-to-berth models against official port calls.
9. **Needs money or permission:** offshore and global coverage (satellite AIS, by quote), commercial live-AIS rights (Open Waters Region at $99 a month, or our own receiver for the contributor tier), Open-Meteo's commercial plan, and written ACP or IMF permission for commercial reuse.
10. **One rule keeps licensing simple:** publish derived aggregates (counts, hours, emissions, forecasts), never raw positions or tracks; carry each source's attribution; and keep non-commercial sources out of anything that could be monetised.

## How to read the evidence labels

Every claim links to its source. The label after the link says how I know it.

| Label | Meaning |
|---|---|
| **R** | I opened the primary page myself on 14 Dec 2026 and the claim is the publisher's own statement |
| **R2** | I opened the page myself, but it is a secondary report: a vendor describing another service, or a news story |
| **S** | Relayed from a search-engine summary; I did **not** open the page, often because the site was unreachable from my environment (Kystverket, AMSA, Singapore's data hub, Corps Locks). Treat it as unverified |
| **M** | Measured with a live query on 14 Dec 2026, around 22:00 UTC. Method in [Appendix A](#appendix-a-measurements-made-for-this-note) |
| **P** | From the plan of record ([PLAN.md](../PLAN.md)), not re-verified here |
| ⚠ | The source is dated before December 2024, so it is older than about two years |

---

## 1. Data-source tables

### 1a. AIS sources

| Source | Region | Coverage | Latency | History | Access | Licence | Commercial use |
|---|---|---|---|---|---|---|---|
| NOAA MarineCadastre (current baseline) | US waters except Alaska | Terrestrial | Quarterly, 3-5 months behind | 2015 onward | Bulk download | Public domain | Yes (P) |
| **Danish AIS archive** (DMA; the land-based system is now run by the Danish Emergency Management Agency [[A13]](https://www.dma.dk/safety-at-sea/navigational-information/ais-data) R) | Danish waters | Terrestrial, Class A and B, 26 fields including **destination and ETA** [[A15]](http://aisdata.ais.dk.s3.eu-central-1.amazonaws.com/%21_README_information_CSV_files.txt) R | Daily file posted about 3 days later: the 11 Dec file appeared 14 Dec 00:16 UTC [[A14]](http://aisdata.ais.dk/) M | Mar 2006 onward; monthly files to 2023, daily since 2024 [[A14]](http://aisdata.ais.dk/) M | Open HTTP/S3, about 0.6 GB zipped per day (M) | Commercial and non-commercial use, attribution "Contains data from the Danish Maritime Authority…" [[A16]](https://dma.dk/safety-at-sea/navigational-information/download-data/conditions-for-the-use-of-data) S | Yes, with attribution (S) |
| **Norway, Kystverket open AIS** | Norwegian economic zone, Svalbard and Jan Mayen zones | Terrestrial plus Equinor offshore stations. Excludes fishing vessels under 15 m and leisure craft under 45 m [[A18]](https://developer.barentswatch.no/docs/AIS/live-ais-api) R | Real time: raw TCP stream 153.44.253.27:5631 with no registration [[A17]](https://www.kystverket.no/en/navigation-and-monitoring/ais/access-to-ais-data/) S; BarentsWatch API with registration [[A18]](https://developer.barentswatch.no/docs/AIS/live-ais-api) R | API holds 14 days at most [[A18]](https://developer.barentswatch.no/docs/AIS/live-ais-api) R. Longer history via Kystdatahuset and Geonorge's historical AIS download [[A19]](https://geonorge.no/geonetworktest/srv/api/records/6a58c9e5-302c-454b-b229-2a317b1ac902) S | NMEA over TCP; REST with OAuth | NLOD 2.0 [[A17]](https://www.kystverket.no/en/navigation-and-monitoring/ais/access-to-ais-data/) S, [[A4]](https://openwaters.io/ais/faq/license/) R2 | Yes, with attribution (R2) |
| **Finland, Fintraffic Digitraffic** | Finnish waters, Baltic | Terrestrial AIS plus **Portnet port calls with ETA, ETD, ATA and ATD** [[A20]](https://www.digitraffic.fi/en/marine-traffic/) R, [[A22]](https://meri.digitraffic.fi/swagger/openapi.json) R | Real time over MQTT on WebSocket `wss://meri.digitraffic.fi:443/mqtt` [[A20]](https://www.digitraffic.fi/en/marine-traffic/) R | AIS REST defaults to the last 24 h; port-call visits searchable by date [[A22]](https://meri.digitraffic.fi/swagger/openapi.json) R | MQTT, REST, OpenAPI | CC BY 4.0 [[A21]](https://www.digitraffic.fi/en/terms-of-service/) R | Yes, credit "Source: Fintraffic / digitraffic.fi, license CC 4.0 BY" (R) |
| Australia, AMSA Craft Tracking System | Australian search-and-rescue region | Terrestrial and satellite AIS. **Vessel identifiers withheld** for contractual reasons [[A23]](https://www.operations.amsa.gov.au/Spatial/DataServices/DigitalData) S | Monthly files (S) | Listings run into 2026 (S) | Download (unreachable from here) | "Subject to a licence agreement" (S) | Not public |
| Canada, Coast Guard AIS | Canadian waters | n/a | n/a | n/a | No open feed found. Shared under agreements, for example to Ocean Networks Canada for non-commercial use [[A25]](https://open.canada.ca/data/en/dataset/8a80c6f7-86a7-49e8-97c2-5229068e64cd) S | The CCG open licence covers publications only [[A24]](https://www.canada.ca/en/canadian-coast-guard/corporate/publications/open-information-licence.html) S | No |
| Canada, Port of Vancouver line-up (not AIS) | Vancouver and South Coast BC | Container vessels at berth and at anchor, days at anchor, ETA to berth, anchorage utilisation [[A26]](https://www.portvancouver.com/metrics-dashboard) R | Daily (weekdays) | Rolling reports | PDF and dashboard | © all rights reserved [[A27]](https://www.portvancouver.com/privacy-and-disclaimer) R | Internal validation only, unless permission is given |
| Hong Kong Marine Department (not AIS) | Hong Kong | Ocean-going arrivals and departures in the last 36 h, vessels due to arrive, vessels in port [[A28]](https://data.gov.hk/en-data/dataset/hk-md-mardep-vessel-arrivals-and-departures) R | Every 20 min (R) | 36 h windows, so we would have to build the history | XML via data.gov.hk | Free for commercial and non-commercial use, with attribution [[A29]](https://data.gov.hk/en/terms-and-conditions) R | Yes |
| Singapore MPA | Singapore | Monthly vessel arrivals ≥75 GT [[A32]](https://data.gov.sg/dataset/vessel-arrivals-75-gt-monthly) S. The data hub's positions and arrivals API moved to OCEANS-X, and registration closed 24 Jul 2025 [[A30]](https://sg-mdh.mpa.gov.sg/) S | Monthly; API unknown | n/a | data.gov.sg; OCEANS-X by registration | Singapore Open Data Licence permits commercial use with attribution [[A31]](https://data.gov.sg/open-data-licence) R | data.gov.sg yes; API not public |
| EU, EMSA SafeSeaNet and satellite AIS | EU | Terrestrial and satellite | n/a | n/a | For authorities only [[A34]](https://www.emsa.europa.eu/we-do/safety/maritime-security/293-data/2078-requesting-access-to-safeseanet.html) S. Satellite AIS for researchers is "not possible" [[A33]](https://www.emsa.europa.eu/publications/data-request-procedure/download/5120/2076/23.html) S ⚠ | n/a | No |
| EU, EMODnet vessel density | EU seas | Monthly hours per km² on a 1 km grid, from CLS and ORBCOMM AIS [[A35]](https://emodnet.ec.europa.eu/geonetwork/srv/api/records/0f2f3ff1-30ef-49e1-96e7-8ca78d58a07c) S | Yearly update | Downloads for 2017-2023 (S) | Download, WMS | Method document is CC BY 4.0; data licence to confirm (S) | Probably; verify |
| UK MMO anonymised AIS track lines | UK waters | Annual track lines (S ⚠) | Annual | Around 2011-2015 | Download, WMS | OGL, credit to MMO [[A36]](https://www.data.gov.uk/dataset/963c1a7b-5b72-4cce-93f5-3f1e223fd575/anonymised-ais-derived-track-lines-2015) S ⚠ | Yes |
| Taiwan port entry and exit records | Taiwan international ports | Port calls with MMSI, not positions [[A37]](https://data.gov.tw/en/datasets/99641) S | Monthly | Dataset published 2019 (S) | API or file | Open Government Data License 1.0 (S) | Yes (S) |
| **AISHub** | Global volunteer receivers | About 70,000 vessels in 24 h as seen through Open Waters [[A7]](https://ais.openwaters.io/v1/stations) M | Snapshots about 1 minute behind [[A1]](https://openwaters.io/ais/vs/aisstream/) R2 | Latest positions only | JSON, XML or CSV, **1 request a minute**, key only for members with a qualifying station [[A11]](https://www.aishub.net/join-us) R | AISHub Terms, updated 8 Oct 2026 [[A10]](https://www.aishub.net/terms) R | Yes for displays and derived work, credited. **No passing on of positions or tracks** (R) |
| **Open Waters AIS** | Global aggregator of Kystverket, BarentsWatch, Digitraffic, volunteers, AISHub, and aisstream until 31 Dec [[A1]](https://openwaters.io/ais/vs/aisstream/) R | Varies by source; per-station health is published [[A6]](https://openwaters.io/api/ais/) R | Live over WebSocket or SSE; REST snapshots | Tracks of up to 366 days per request, actual depth varies; public archive downloads "planned" [[A2]](https://openwaters.io/ais/) R | `wss://ais.openwaters.io/v1/stream`, plus an aisstream-compatible `/v0` | Per source. Volunteer receptions CC0, volunteer aggregate ODbL [[A5]](https://openwaters.io/license/) R | Personal use free and non-commercial. Contributors may use it commercially within their limits. Paid plans $49-499+/month [[A3]](https://openwaters.io/ais/pricing/) R |
| aisstream.io | Global terrestrial | n/a | Live | None | WebSocket | No published reuse terms (R2) | Shuts 31 Dec 2026; no new keys [[A1]](https://openwaters.io/ais/vs/aisstream/) R2. Its homepage showed no notice when I fetched it [[A9]](https://aisstream.io/) R |
| Global Fishing Watch API | Global, satellite and terrestrial AIS from commercial and government sources [[A39]](https://globalfishingwatch.org/our-apis/documentation/docs/v3/general-api-doc/data-caveats) R | Events including port visits with confidence levels; vessel presence (R) | Plan says about 72 h; **not confirmed** on the pages I read | n/a | REST with token. Registration requires an organisation that "supports the sustainable use of ocean resources" [[A38]](https://globalfishingwatch.org/our-apis/documentation/docs/license-rate-limits) R | CC BY-NC 4.0 (R) | **No.** Commercial licence terms are not public [[A40]](https://globalfishingwatch.org/faqs/can-i-use-global-fishing-watch-apis-for-commercial-purposes/) S |
| UN Global Platform | Global | Satellite AIS for official statistics, history from 2018 [[A42]](https://www.adb.org/sites/default/files/publication/870221/adb-brief-244-economic-applicability-ais-data.pdf) S | n/a | 2018 onward | For national statistics offices and international organisations [[A41]](https://unstats.un.org/bigdata/task-teams/ais/index.cshtml) S | Project-based | No |
| Spire Maritime (owned by Kpler) | Global | Satellite and terrestrial | Real time and historical | n/a | API and feeds | Proprietary | Price not public. Free research access only through public-agency programmes such as ESA Third Party Missions and Luxembourg (Luxembourg-based bodies, non-commercial) [[A45]](https://spire.com/?p=1507) S |
| Kpler and MarineTraffic | Global | Terrestrial network plus satellite | n/a | n/a | API and data services, by quote | Proprietary | Price not public. The MarineTraffic API page now redirects to Kpler data services [[A47]](https://www.marinetraffic.com/en/ais-api-services) R |
| ORBCOMM AIS (S&P Global agreed to buy it, 24 Apr 2025) | Global | Satellite | n/a | n/a | n/a | Proprietary | Price not public [[A46]](https://investor.spglobal.com/news-releases/news-details/2025/SP-Global-agrees-to-acquire-ORBCOMMs-Automatic-Identification-System-business-strengthening-its-supply-chain-and-maritime-offerings/default.aspx) R |
| VesselFinder API | Global | Network sources not stated | n/a | n/a | REST credits; area feed by subscription | Proprietary | **Public credit prices:** €175 for 5,000 to €1,470 for 50,000; 1 credit per AIS record [[A48]](https://www.vesselfinder.com/vessel-positions-api) R. Area subscription priced by quote [[A49]](https://www.vesselfinder.com/vessel-positions-custom-area-api) S |
| Datalastic | Global | n/a | n/a | Historical vessel and area queries [[A50]](https://datalastic.com/pricing/) R | REST credits | Proprietary | Tiers public: Starter 20,000, Growth 80,000, Developer Pro unlimited credits (R). Prices did not render in my fetch; a third-party listing says from about €99/month [[A51]](https://datarade.ai/data-providers/datalastic) S |
| MyShipTracking | Global | n/a | n/a | Historical tracks (S) | REST credits; monthly balance resets [[A52]](https://api.myshiptracking.com/docs/faq) R | Proprietary | Plan prices not verified |
| USCG NAIS real-time feed | US | Terrestrial | Real time | n/a | Only for government entities and USCG port partners, with named security officers [[A53]](https://www.navcen.uscg.gov/contact/ais-data-feed-request) R | n/a | Not available to the public |

### 1b. Adjacent data sources

| Source | Region | Coverage | Latency | History | Access | Licence | Commercial use |
|---|---|---|---|---|---|---|---|
| Panama Canal (ACP) dashboards | Panama Canal | Vessels waiting to transit; historical average waiting time for non-booked transits; projected booking-slot availability, regular and auction [[D1]](https://pancanal.com/en/maritime-services/vessel-eta-and-transit-booking/) R | Queue updated daily [[D5]](https://pancanal.com/en/panama-canal-faces-high-demand-of-vessels/) S ⚠ | Waiting-time history shown in the dashboard | Embedded Tableau only. CSV export of the views returned 404 (M). Transit statistics are Power BI [[D3]](https://pancanal.com/en/statistics/) R | ACP terms: copying or redistribution "for commercial or lucrative purposes is prohibited" without prior express authorisation [[D2]](https://pancanal.com/en/terms-of-use/) R | Only with ACP authorisation |
| IMF PortWatch chokepoints | Global chokepoints, including those the team already ingests (P) | Daily transit calls and trade-volume estimates by 5 vessel types [[D6]](https://www.arcgis.com/sharing/rest/content/items/3da2b9ca97684916b75c4013f95d18ab?f=json) R | Weekly, about 6 days behind (P) | Multi-year (P) | ArcGIS REST, **throttled**: HTTP 429 "maximum allowed request units (6000) per Minute" (M) | Item links to IMF terms [[D10]](https://www.imf.org/external/terms.htm) R | Commercial reuse needs IMF written permission [[D11]](https://www.imf.org/en/about/copyright-and-terms) S |
| PortWatch disruptions and spillover simulator | Global | Disasters from a daily GDACS scan, intersected with ports [[D8]](https://www.arcgis.com/sharing/rest/content/items/d9b37bf4b2104c85aebdcc0c1d8a2ab7?f=json) R; spillover layers from the OxMarTrans model, base year 2022 [[D9]](https://www.arcgis.com/sharing/rest/content/items/86842d9b6e8948f29200710a8df206f5?f=json) R | Daily scan | Since 2023 | ArcGIS REST | IMF terms, plus GDACS terms (R) | As above |
| Port of Los Angeles Port Optimizer and Control Tower | San Pedro Bay | Truck and rail dwell, truck turn times [[D13]](https://portoflosangeles.org/references/2022-News-Releases/news_022822_Port_Optimizer) S ⚠ | Not checked | n/a | Web; some features need registration [[D14]](https://portoflosangeles.org/Business/Operations) S; login and bot protection (P) | Not checked | Unclear |
| PMSA container dwell | LA and Long Beach, 12 terminals | Monthly average truck and rail dwell [[D15]](https://freightwaves.com/news/truck-dwell-holds-rail-up-at-la-long-beach) S | Monthly | Several years | Press releases | Not checked | Unclear |
| Harbor Trucking Association turn times | LA and Long Beach | "Truck Mobility Report" [[D16]](https://www.pierpass.org/tag/pierpass/page/10/) S ⚠ | Unknown | n/a | No current source found | n/a | Unknown |
| Port of Vancouver supply-chain dashboard | Vancouver | Truck turn times (weekly), rail dwell, vessel line-up and anchorage use (daily), berth windows (quarterly), on-time performance (monthly) [[A26]](https://www.portvancouver.com/metrics-dashboard) R | Daily to quarterly | n/a | Web, PDF | © all rights reserved [[A27]](https://www.portvancouver.com/privacy-and-disclaimer) R | Ask permission |
| STB EP 724 rail service data | US Class I railroads | Weekly terminal dwell, train speed, trains held, cars not moved 48 h or more, grain cars, carloads [[D17]](https://www.stb.gov/reports-data/rail-service-data/) R | Weekly | Several years (start not checked) | XLSX and PDF, plus the Open Data Portal [[D18]](https://opendata.stb.gov/pages/homepage/) R. **The consolidated all-railroad spreadsheet ends after 31 Dec 2026** (R) | US federal record; no restriction stated (R) | Yes |
| Census monthly trade by port | US ports, by HS code | Value and weight, vessel and containerised [[D19]](https://api.census.gov/data/timeseries/intltrade/imports/porths) S | Monthly, about 2 months behind (P) | API 2013 onward, USA Trade Online 2003 onward [[D20]](https://census.gov/foreign-trade/reference/guides/Guide_to_International_Trade_Datasets.pdf) S | REST API | API terms require the notice "This product uses the Census Bureau Data API but is not endorsed or certified by the Census Bureau" [[D21]](https://www.census.gov/data/developers/about/terms-of-service.html) R | Yes |
| USACE Waterborne Commerce | US ports and waterways | Annual principal-port tonnage (CY2023) [[D22]](https://catalog.data.gov/dataset/principal-ports) S | Annual | Decades | data.gov | CC0 (S) | Yes |
| USACE Lock Performance Monitoring System (LPMS) / Corps Locks | US inland locks | Lock queue for the past 24 h, traffic for the past 30 days, as XML web services [[D24]](https://data.defense.gov/Featured-API/) S | Near real time | Public views are a subset; the rest needs FOIA [[D23]](https://www.cisa.gov/mts-resilience-resources/lock-performance-monitoring-system-lpms) S | Web and XML (site unreachable from here) | US federal | Yes (public part) |
| USDA Grain Transportation Report and AgTransport | US barge, rail, truck, ocean grain | Weekly barge volumes and rates, lock traffic [[D25]](https://www.ams.usda.gov/services/transportation-analysis/gtr) R | Weekly | Years | PDF, plus the AgTransport open-data platform [[D26]](https://agtransport.usda.gov/) R | USDA; the platform vendor "may have different terms" (R) | Yes (check platform terms) |
| EPA Port Emissions Inventory Guidance | US | Method for ocean-going vessels, including AIS-based activity [[D27]](https://www.epa.gov/state-and-local-transportation/port-emissions-inventory-guidance) R | n/a | April 2022 edition; EPA's Oct 2026 note says it still applies (R) | PDF and data tables | US federal | Yes |
| IMO Fourth GHG Study 2020 | Global | Bottom-up AIS emissions method, section 2.2 [[D28]](https://www.imo.org/en/ourwork/environment/pages/fourth-imo-greenhouse-gas-study-2020.aspx) S ⚠ | n/a | 2012-2018 | PDF | IMO | Method only |
| STEAM (Finnish Meteorological Institute) | Europe, Baltic | AIS-driven emissions model [[D30]](https://acp.copernicus.org/articles/9/9209/2009/acp-9-9209-2009.pdf) S ⚠, [[D31]](https://acp.copernicus.org/articles/12/2641/2012/acp-12-2641-2012.pdf) S ⚠ | n/a | n/a | Papers | Journal open access | Method only |
| Climate TRACE | Global | Ship emissions estimates, monthly [[D34]](https://media.climatetrace.org/Climate_TRACE_Big_Query_Data_8713215f81.pdf) S | Monthly releases (S) | Multi-year | Web download, Google BigQuery | **CC BY 4.0**, apart from listed external datasets [[D33]](https://climatetrace.org/terms) R | Yes |
| CARB port congestion analyses | California ports | Excess NOx and other emissions from anchored ships and freight [[D35]](https://ww2.arb.ca.gov/our-work/programs/msei/off-road-port-congestion-impacts) R ⚠ | Ad hoc, Jun 2021 to Feb 2023 | 2021-2023 | PDF | State agency | Precedent only |
| NWS API | US | Forecasts, alerts (past 7 days), coastal marine grid forecasts [[D38]](https://www.weather.gov/documentation/services-web-api) R | Real time | 7 days for alerts | REST; User-Agent header required | "Open data, free to use for any purpose" (R) | Yes |
| NHC GIS | Atlantic and East Pacific | Forecast cone, track, wind-speed probabilities, as shapefile or KMZ [[D39]](https://www.nhc.noaa.gov/gis/) R | Each advisory | HURDAT and best-track archive | Download | US federal | Yes |
| NDBC buoys | US coasts | Meteorological and wave observations [[D40]](https://www.ndbc.noaa.gov/faq/rt_data_access.shtml) R | Mostly hourly, out by 25 min past the hour (R) | `realtime2` holds the last 45 days; older data archived | Flat files over HTTPS | US federal | Yes |
| NOAA CO-OPS | US ports | Water levels, currents, meteorology [[D41]](https://api.tidesandcurrents.noaa.gov/api/prod/) R | Minutes | Decades, with range limits per call | REST | US federal | Yes |
| Open-Meteo Marine | Global | Hourly waves at 5 km, forecasts up to 16 days, ERA5-Ocean from 1940 [[D44]](https://open-meteo.com/en/docs/marine-weather-api) R | Hourly | 1940 onward | REST | Data CC BY 4.0. Free API non-commercial only: under 10,000 calls a day, 5,000 an hour, 600 a minute [[D42]](https://open-meteo.com/en/terms) R | Paid plan needed [[D43]](https://open-meteo.com/en/pricing) R |
| USCG NAVCEN Port Status | US Coast Guard Captain of the Port (COTP) zones | Port status per COTP zone with MSIB references, e.g. "WITH RESTRICTIONS - SEE MSIB 34-24" [[D47]](https://www.navcen.uscg.gov/port-status?zone=HOUSTON-GALVESTON) R | As issued | Current only, so we would archive it ourselves | HTML, scrapable [[D46]](https://www.navcen.uscg.gov/port-status) R | US federal | Yes |
| BLS major work stoppages | US | Strikes and lockouts of 1,000 or more workers [[D49]](https://www.bls.gov/wsp/) S | Monthly | 1993 onward | Spreadsheets | US federal | Yes |
| Port labour contract calendar | US coasts | ILA-USMX contract runs to 30 Sep 2030 [[D50]](https://ilaunion.org/rank-and-file-members-of-international-longshoremens-association-at-atlantic-and-gulf-coast-ports-overwhelmingly-ratify-provisions-of-new-six-year-master-contract/) S; ILWU-PMA to 1 Jul 2028 [[D51]](https://www.supplychaindive.com/news/ilwu-vote-ratify-6-year-contract-pma-west-coast-ports-strike-fears/692544/) S ⚠ | Static | n/a | Manual | n/a | Yes (facts) |

---

## 2. AIS outside the US (question 1)

### 2.1 National open archives and feeds

**Denmark is the best free historical archive in the world for this purpose.**

- **What it has.** Every day back to March 2006 sits in a public S3 bucket, with no key and no form [[A14]](http://aisdata.ais.dk/) M.
- **Fields.** The CSV has 26 columns, including *Destination* and *ETA* [[A15]](http://aisdata.ais.dk.s3.eu-central-1.amazonaws.com/%21_README_information_CSV_files.txt) R. That is exactly what NOAA's archive lacks (P, section 6), so it is the one free place to train and backtest destination- and ETA-based inbound features before our own live archive is old enough.
- **Licence.** The terms allow commercial use with the attribution line "Contains data from the Danish Maritime Authority that is used in accordance with the conditions for the use of Danish public data" [[A16]](https://dma.dk/safety-at-sea/navigational-information/download-data/conditions-for-the-use-of-data) S. That page returned 404 when I fetched it, so confirm the current wording.
- **Who runs it.** The DMA page says the land-based AIS system is now under the Danish Emergency Management Agency [[A13]](https://www.dma.dk/safety-at-sea/navigational-information/ais-data) R.
- **Cost.** Each daily file is about 0.6 GB zipped (M). A pilot should stream-filter a few port boxes and keep only derived tables.

**Norway publishes an open real-time stream and a registered API.**

- **The stream.** Raw NMEA over TCP at 153.44.253.27:5631, free, with no registration, under NLOD [[A17]](https://www.kystverket.no/en/navigation-and-monitoring/ais/access-to-ais-data/) S.
- **The API.** BarentsWatch serves the same open data through an API that needs registration. It covers the Norwegian economic zone and Svalbard and Jan Mayen, excludes fishing vessels under 15 m and leisure craft under 45 m, and holds at most 14 days [[A18]](https://developer.barentswatch.no/docs/AIS/live-ais-api) R.
- **Licence.** NLOD permits display, storage and redistribution, including commercial reuse, with the source and licence notice kept [[A4]](https://openwaters.io/ais/faq/license/) R2.
- **History.** Full and older history goes through Kystdatahuset and Geonorge's historical AIS download [[A19]](https://geonorge.no/geonetworktest/srv/api/records/6a58c9e5-302c-454b-b229-2a317b1ac902) S. "All AIS data" needs a registration form and is mainly for authorities and ports [[A17]](https://www.kystverket.no/en/navigation-and-monitoring/ais/access-to-ais-data/) S.

**Finland adds what no US source offers openly: official port calls.**

- **The API.** Digitraffic gives AIS positions over MQTT on WebSocket and REST, and a port-call API (Portnet) with ETA, ETD, ATA and ATD per visit and statuses such as `expected-to-arrive`, `arrived` and `departed` [[A20]](https://www.digitraffic.fi/en/marine-traffic/) R, [[A22]](https://meri.digitraffic.fi/swagger/openapi.json) R.
- **Licence.** All of it is CC BY 4.0, explicitly including commercial use [[A21]](https://www.digitraffic.fi/en/terms-of-service/) R.
- **Why it matters.** It is a labelled test bed for ETA and time-to-berth models. Check the exact ATA definition (berth or port limit) before using it as a label.
- **Deprecation.** The v1 port-call endpoints "will be removed after 2027-07-01", so build on v2 [[A22]](https://meri.digitraffic.fi/swagger/openapi.json) R.

**The rest are weaker for a queue monitor:**

- **Australia (AMSA).** Monthly AIS-derived files with no vessel identifiers, under a licence agreement [[A23]](https://www.operations.amsa.gov.au/Spatial/DataServices/DigitalData) S. Useful for density maps, not for following individual ships through a queue.
- **Canada.** I found no open AIS. Coast Guard data reaches others under non-commercial agreements [[A25]](https://open.canada.ca/data/en/dataset/8a80c6f7-86a7-49e8-97c2-5229068e64cd) S, and the Coast Guard's open licence covers publications only [[A24]](https://www.canada.ca/en/canadian-coast-guard/corporate/publications/open-information-licence.html) S. The Port of Vancouver does publish a daily container-vessel line-up (at berth, at anchor, days at anchor, ETA to berth) and an anchorage-utilisation report [[A26]](https://www.portvancouver.com/metrics-dashboard) R, which would be ground truth for a Vancouver queue. The site is "all rights reserved" [[A27]](https://www.portvancouver.com/privacy-and-disclaimer) R, so use it for internal validation unless the port agrees otherwise.
- **Hong Kong.** Port-call declarations, not AIS: vessels arrived, due to arrive, in port and departed, refreshed every 20 minutes [[A28]](https://data.gov.hk/en-data/dataset/hk-md-mardep-vessel-arrivals-and-departures) R. The terms allow commercial use with attribution [[A29]](https://data.gov.hk/en/terms-and-conditions) R. Good as an Asian cross-check of port-call counts.
- **Singapore.** Only monthly arrival statistics are openly licensed [[A31]](https://data.gov.sg/open-data-licence) R, [[A32]](https://data.gov.sg/dataset/vessel-arrivals-75-gt-monthly) S. The Maritime Data Hub API with positions and arrivals moved to OCEANS-X, and hub registration closed on 24 July 2025 [[A30]](https://sg-mdh.mpa.gov.sg/) S. OCEANS-X terms are not public.
- **EU, EMSA.** SafeSeaNet serves member-state authorities [[A34]](https://www.emsa.europa.eu/we-do/safety/maritime-security/293-data/2078-requesting-access-to-safeseanet.html) S. EMSA's procedure says supplying satellite AIS to researchers or companies "is not possible" [[A33]](https://www.emsa.europa.eu/publications/data-request-procedure/download/5120/2076/23.html) S ⚠. EMODnet publishes monthly density grids built from CLS and ORBCOMM AIS [[A35]](https://emodnet.ec.europa.eu/geonetwork/srv/api/records/0f2f3ff1-30ef-49e1-96e7-8ca78d58a07c) S: context only, no per-ship data.
- **UK and Taiwan.** Annual anonymised track lines [[A36]](https://www.data.gov.uk/dataset/963c1a7b-5b72-4cce-93f5-3f1e223fd575/anonymised-ais-derived-track-lines-2015) S ⚠ and monthly port entry and exit records [[A37]](https://data.gov.tw/en/datasets/99641) S. Neither supports a daily queue.

### 2.2 Community networks

**AISHub** is a contribute-to-access network.

- **Joining.** Every member must feed at least one raw NMEA stream from a receiver they operate [[A11]](https://www.aishub.net/join-us) R.
- **API access.** An API key is given only to stations averaging at least 10 vessels in coverage and 90% uptime over 7 days, with no more than 60 s downsampling and 10 s delay. The API allows **one request a minute** [[A10]](https://www.aishub.net/terms) R, [[A12]](https://www.aishub.net/api) R.
- **Terms updated 8 Oct 2026.** They encourage commercial products built on the data and require the credit "Data: AISHub contributors" with a link, wherever the public sees the data. You may "show ships on a website or app" and sell derived work such as "statistics, port calls or trade flows". But "passing on the raw data to others, for free or for money, is not allowed. Raw data means AIS messages and vessel positions, live or historical, including tracks." The terms bind existing members from 1 January 2027 [[A10]](https://www.aishub.net/terms) R.

**Open Waters AIS** is the candidate replacement. It is also a contributor network.

- **Personal use.** Free and non-commercial: "for hobby projects, students, and non-commercial research", at 400 square degrees and 50 messages a second per stream [[A3]](https://openwaters.io/ais/pricing/) R, and 2 streams per token [[A1]](https://openwaters.io/ais/vs/aisstream/) R.
- **Contributors.** Qualifying receiver contributors get higher limits and free commercial use within them. Open Waters will also supply a receiver kit (Raspberry Pi, SDR, antenna) "at cost"; no price is published [[A2]](https://openwaters.io/ais/) R.
- **Licensing.** Licensing passes through per source: each event carries its source, the aggregate is not relicensed, and a paid plan "does not erase upstream conditions" [[A1]](https://openwaters.io/ais/vs/aisstream/) R, [[A4]](https://openwaters.io/ais/faq/license/) R.
- **The 2027 risk.** Open Waters' own licence FAQ restates the AISHub rule and adds: "The treatment of previously stored observations after the change is unresolved" [[A4]](https://openwaters.io/ais/faq/license/) R. Whether Open Waters can keep passing AISHub-sourced positions to its users after 1 January 2027 depends on an agreement I cannot see. **Ask Open Waters directly.**

Other vessel-tracking sites also run receiver-sharing programmes. I did not verify their terms for this note.

### 2.3 Research-access providers

- **Global Fishing Watch.** The API is "for noncommercial use only in accordance with the CC BY-NC 4.0 license".
  - Applicants must represent an organisation that "supports the sustainable use of ocean resources".
  - Tokens may not be exposed in a public web interface.
  - Attribution is "Powered by Global Fishing Watch" [[A38]](https://globalfishingwatch.org/our-apis/documentation/docs/license-rate-limits) R.
  - Port visits are built from entry, stop or gap, and exit events, with confidence levels 2 to 4 [[A39]](https://globalfishingwatch.org/our-apis/documentation/docs/v3/general-api-doc/data-caveats) R.
  - Commercial licence and pricing terms "are not available to the general public" [[A40]](https://globalfishingwatch.org/faqs/can-i-use-global-fishing-watch-apis-for-commercial-purposes/) S.
  - *Implication:* keep Global Fishing Watch as an internal cross-check of berth detection, as the plan proposes (P). Never serve its records through our API.
- **UN Global Platform.** Global AIS is available free to national statistics offices and international organisations for official statistics [[A42]](https://www.adb.org/sites/default/files/publication/870221/adb-brief-244-economic-applicability-ais-data.pdf) S, [[A41]](https://unstats.un.org/bigdata/task-teams/ais/index.cshtml) S. A small team can only reach it through a partnership with such a body.
- **Spire research programmes.** Spire data is free only through "pre-established funding vehicles with public agencies", such as ESA Third Party Missions after proposal review, or a Luxembourg data lake for Luxembourg-based institutions [[A45]](https://spire.com/?p=1507) S. Since the Kpler acquisition these routes may have changed.

### 2.4 Commercial satellite and API providers

- **Consolidation.**
  - Kpler (which already owned MarineTraffic) announced its acquisition of Spire Maritime on 13 Nov 2024, expecting to close in Q1 2025 [[A43]](https://www.kpler.com/blog/kpler-acquires-spire-maritime-to-enhance-maritime-data-and-analytics-capabilities) R ⚠. Trade press later reported the deal finalised, with the businesses run separately during a UK competition review [[A44]](https://www.rivieramm.com/news-content-hub/kpler-acquires-spire-maritime-82984) S.
  - S&P Global agreed on 24 Apr 2025 to buy ORBCOMM's AIS data business. Terms were undisclosed and closing was expected in 2025 [[A46]](https://investor.spglobal.com/news-releases/news-details/2025/SP-Global-agrees-to-acquire-ORBCOMMs-Automatic-Identification-System-business-strengthening-its-supply-chain-and-maritime-offerings/default.aspx) R. I did not confirm completion.
  - The MarineTraffic API page now redirects to Kpler's data-services page, and no price is shown [[A47]](https://www.marinetraffic.com/en/ais-api-services) R.
  - **None of Kpler/MarineTraffic, Spire, ORBCOMM or S&P publishes satellite AIS prices: not public.**
- **Published prices (terrestrial, or per record):**
  - **Open Waters** [[A3]](https://openwaters.io/ais/pricing/) R. All paid plans include commercial use and history queries of up to 366 days per request; Fleet, Region and World come with a 30-day trial.

    | Plan | Price | What it covers |
    |---|---|---|
    | Fleet | $49/month or $490/year | Specific vessels by MMSI or IMO |
    | Region | $99/month or $990/year | 2,500 square degrees and 2,000 vessel IDs. **This is the only published per-area price I found** |
    | World | $199/month or $1,990/year | All vessels, no vessel or area limits |
    | Custom | From $499/month | With an SLA |

  - **VesselFinder.** €175 for 5,000 credits, €330 for 10,000, €625 for 20,000 and €1,470 for 50,000, excluding VAT, at 1 credit per AIS record [[A48]](https://www.vesselfinder.com/vessel-positions-api) R. An area feed is a quoted subscription [[A49]](https://www.vesselfinder.com/vessel-positions-custom-area-api) S. At that rate, a 10-port monitor polling every 10 minutes would burn credits fast, so a stream is better value.
  - **Datalastic.** Starter 20,000, Growth 80,000 and Developer Pro unlimited credits. Area and history queries cost about 5 credits each [[A50]](https://datalastic.com/pricing/) R. Prices did not render; a third-party listing says from about €99/month [[A51]](https://datarade.ai/data-providers/datalastic) S.
  - **MyShipTracking.** Monthly credit plans whose balance resets each month [[A52]](https://api.myshiptracking.com/docs/faq) R. Price not verified.
- **Startup or academic pricing.** No published startup or academic price list exists for any satellite provider. The only discount routes are the agency programmes in section 2.3.

### 2.5 What this means for the monitor

1. **The live feed after 31 December is a coverage and licensing question, not just an endpoint swap.** Measured on 14 Dec, aisstream delivered the latest report for these shares of vessels in five US port areas [[A8]](https://ais.openwaters.io/v1/vessels) M:

   | Port area | Share of latest reports via aisstream |
   |---|---|
   | LA-Long Beach | 32% |
   | Savannah | 39% |
   | Houston-Galveston | 20% |
   | NY-NJ | 14% |
   | Seattle-Tacoma | 42% |

   Globally, aisstream was the only source for 1,183 vessels in the past 24 h, against 19,407 for AISHub [[A7]](https://ais.openwaters.io/v1/stations) M. So most ships will stay visible, but often through AISHub snapshots about a minute old. Of the five, only Seattle-Tacoma (191 vessels) and, marginally, NY-NJ (17) had volunteer stations as the latest source (M).

   Two actions follow:
   - Get Open Waters' written answer on AISHub continuity after 1 Jan 2027.
   - Price one receiver at a key port. If it meets the uptime and coverage thresholds, it earns AISHub API access and the Open Waters contributor tier, including commercial use within limits, and it improves coverage where we need it [[A10]](https://www.aishub.net/terms) R, [[A2]](https://openwaters.io/ais/) R.
2. **Terrestrial AIS cannot see a queue held far offshore.** In 2021-22 the San Pedro Bay queue was moved "hundreds of miles over the horizon" [[D37]](https://portoflosangeles.org/references/news_100622_aei) S ⚠, and the plan's LA-LB validation already holds only "while that queue was visible from shore" (P). Crisis-grade coverage needs satellite AIS, and so funding.
3. **Geographic expansion should start where the data is both free and labelled.** That means Denmark for history with ETA, and Finland for official port calls. It should not start where the queues are biggest.

---

## 3. Adjacent public data (question 2)

### 3.1 Chokepoints

- **Panama Canal.**
  - **What's published.** The canal authority (ACP) publishes three dashboards on one page: *vessels waiting to transit*, *historical average waiting time for non-booked transits*, and *projected booking-slot availability* for regular and auction slots [[D1]](https://pancanal.com/en/maritime-services/vessel-eta-and-transit-booking/) R. There is also an auction system with a user guide and FAQ [[D4]](https://pancanal.com/en/maritime-services/auction-system/) R.
  - **Access.** They are embedded Tableau views. Appending `.csv` to the view URLs returned 404 "missing-view" (M), so ingestion would mean a headless browser. Transit statistics are embedded Power BI [[D3]](https://pancanal.com/en/statistics/) R.
  - **Licence.** ACP's terms prohibit copying, distribution or publication "for commercial or lucrative purposes" without prior express authorisation [[D2]](https://pancanal.com/en/terms-of-use/) R.
  - *Use:* a non-commercial context panel at most, or ask ACP.
- **Suez and Red Sea.** PortWatch's `Daily_Chokepoints_Data` gives daily transit calls and estimated trade volumes for five vessel types. A transit spanning several days is counted once, with a 48 h re-count threshold [[D6]](https://www.arcgis.com/sharing/rest/content/items/3da2b9ca97684916b75c4013f95d18ab?f=json) R. The team already ingests it (P).
  - **Licence.** The item's licence field points to the IMF terms [[D10]](https://www.imf.org/external/terms.htm) R. These allow noncommercial reuse, but commercial reuse needs written permission, and redistributors must pass the terms on [[D11]](https://www.imf.org/en/about/copyright-and-terms) S.
  - **Throttling.** The feature services are throttled at the organisation level. I hit HTTP 429 three times in about 20 minutes (M). Ingestion needs retries, caching and off-peak scheduling.
  - **New table.** A new `Container_Metrics` table appeared on 15 Sep 2026, with one column per port and a `metric` field but no description [[D7]](https://www.arcgis.com/sharing/rest/content/items/a1913c6defb04e65ae2b9dd587c72bcd?f=json) R. I could not read its contents because of the throttling. **Check it**: if it is a port-time or waiting metric, it is both a benchmark and a competitor.

### 3.2 Container dwell and truck turn times

- **Port of LA.**
  - **What's published.** Port Optimizer and Control Tower show truck and on-dock rail dwell and truck turn times across all 12 San Pedro Bay terminals [[D13]](https://portoflosangeles.org/references/2022-News-Releases/news_022822_Port_Optimizer) S ⚠.
  - **Access.** Some features need registration [[D14]](https://portoflosangeles.org/Business/Operations) S, and the team found login and bot protection (P).
- **PMSA.** Publishes monthly average container dwell for the 12 LA-LB terminals, by truck and by rail [[D15]](https://freightwaves.com/news/truck-dwell-holds-rail-up-at-la-long-beach) S. I saw no licence. Citing the monthly figure with attribution is low risk; bulk republication needs a check.
- **Harbor Trucking Association.** I found only an old reference to its "Truck Mobility Report" [[D16]](https://www.pierpass.org/tag/pierpass/page/10/) S ⚠ and no current public series.
- **Port of Vancouver.** The richest public landside dashboard I found: weekly truck turn times from GPS, daily rail, a daily vessel line-up, quarterly berth windows and monthly on-time performance [[A26]](https://www.portvancouver.com/metrics-dashboard) R. It is all rights reserved [[A27]](https://www.portvancouver.com/privacy-and-disclaimer) R.

### 3.3 Rail dwell

The STB requires Class I railroads to file weekly EP 724 data: terminal dwell, train speed, trains held, cars not moved for 48 h or more, and more. Files come as XLSX and PDF and are now also on the STB Open Data Portal [[D17]](https://www.stb.gov/reports-data/rail-service-data/) R, [[D18]](https://opendata.stb.gov/pages/homepage/) R.

- **Format change.** "After December 31, 2026, the consolidated 'All Class I Railroads' performance data spreadsheet will be discontinued." Any ingestion should target the portal (R).
- **Gaps happen.** For example, CSX cannot recover its data for 27-29 Oct 2026 (R).
- **Value.** Dwell at the inland rail terminals serving LA-LB, Savannah and Houston is a lagging signal of port congestion, useful for the advisor's explanations.

### 3.4 US Census monthly trade by port

The International Trade API has import and export endpoints by port and HS code, with vessel and containerised value and weight [[D19]](https://api.census.gov/data/timeseries/intltrade/imports/porths) S. It covers 2013 onward, and USA Trade Online goes back to 2003 [[D20]](https://census.gov/foreign-trade/reference/guides/Guide_to_International_Trade_Datasets.pdf) S.

- **Terms.** Apps must show "This product uses the Census Bureau Data API but is not endorsed or certified by the Census Bureau" [[D21]](https://www.census.gov/data/developers/about/terms-of-service.html) R.
- **Lag.** About two months (P), so it is useful for monthly reports ("tonnage per waiting hour"), not for operations.

### 3.5 Inland waterways and barge queues

- **USACE Waterborne Commerce.** Annual port tonnage, for example the CY2023 principal-ports file under CC0 [[D22]](https://catalog.data.gov/dataset/principal-ports) S.
- **LPMS / Corps Locks.** The real queue signal. Public outputs include lock-queue reports, and a DoD listing describes XML web services for the lock queue (past 24 h) and traffic (past 30 days) [[D24]](https://data.defense.gov/Featured-API/) S. But the underlying system is "only accessible on USACE ACE-IT machines", and non-public data needs FOIA [[D23]](https://www.cisa.gov/mts-resilience-resources/lock-performance-monitoring-system-lpms) S. The public site was unreachable from my environment. *Verify by hand before planning on it.*
- **USDA Grain Transportation Report.** Weekly barge, rail, truck and ocean grain data, with datasets on the AgTransport open-data platform [[D25]](https://www.ams.usda.gov/services/transportation-analysis/gtr) R, [[D26]](https://agtransport.usda.gov/) R. It is the reliable weekly fallback for barge delays.

### 3.6 Emissions from waiting at anchor

- **Method to adopt: EPA's April 2022 Port Emissions Inventory Guidance** (EPA-420-B-22-011). An October 2026 EPA note says it "generally continues to apply" [[D27]](https://www.epa.gov/state-and-local-transportation/port-emissions-inventory-guidance) R. It is the US reference and is built for AIS activity data. According to a search summary of the PDF (S), the steps are: estimate hours by operating mode, then propulsion load from speed and draught, then auxiliary engine and boiler load by mode, with emissions computed per AIS message.
  - For anchorage, the auxiliary and boiler terms dominate, and those are what our *waiting hours* feed. Take the load and emission-factor tables from the PDF; I did not extract them here.
- **Global consistency:** the Fourth IMO GHG Study 2020 uses the same bottom-up AIS approach, in section 2.2 [[D28]](https://www.imo.org/en/ourwork/environment/pages/fourth-imo-greenhouse-gas-study-2020.aspx) S ⚠, [[D29]](https://ghgsmart.imo.org/wp-content/uploads/2023/05/Fourth-IMO-GHG-Study-2020-Full-report-and-annexes_compressed.pdf) S ⚠. STEAM is the long-standing European equivalent [[D30]](https://acp.copernicus.org/articles/9/9209/2009/acp-9-9209-2009.pdf) S ⚠, [[D31]](https://acp.copernicus.org/articles/12/2641/2012/acp-12-2641-2012.pdf) S ⚠. A World Bank notebook implements the IMO method on AIS openly [[D32]](https://worldbank.github.io/pacific-observatory/ais/ais_emissions.html) S.
- **Open data to compare against:** Climate TRACE ship emissions are CC BY 4.0, apart from listed external datasets [[D33]](https://climatetrace.org/terms) R. They are delivered monthly, including on BigQuery [[D34]](https://media.climatetrace.org/Climate_TRACE_Big_Query_Data_8713215f81.pdf) S.
- **Precedent for "carbon at anchor":** in 2021-23 CARB published a series of analyses of containerships anchored at San Pedro Bay and Oakland [[D35]](https://ww2.arb.ca.gov/our-work/programs/msei/off-road-port-congestion-impacts) R ⚠. One reported about 20 tons a day of excess NOx from anchored containerships in October 2021, against a usual 0.09 tons a day [[D36]](https://ww2.arb.ca.gov/sites/default/files/2021-11/SPBP_Congestion_Anchorage_Emissions_Final.pdf) S ⚠. Nobody I found publishes this continuously and openly for all US ports.

### 3.7 Weather and ocean forecasts

All the NOAA sources are free and federal:

- **NWS API.** "Open data, free to use for any purpose." It requires a User-Agent header (R). Coastal marine grid forecasts come only from the `forecastGridData` property, and `/alerts` holds the past seven days [[D38]](https://www.weather.gov/documentation/services-web-api) R.
- **NHC GIS.** Forecast cone, track and wind-probability files [[D39]](https://www.nhc.noaa.gov/gis/) R.
- **NDBC buoys.** Mostly hourly, with `realtime2` holding the last 45 days [[D40]](https://www.ndbc.noaa.gov/faq/rt_data_access.shtml) R.
- **CO-OPS.** Water levels, currents and meteorology at the ports themselves [[D41]](https://api.tidesandcurrents.noaa.gov/api/prod/) R.

Open-Meteo Marine gives hourly waves at 5 km up to 16 days ahead, and ERA5-Ocean back to 1940 [[D44]](https://open-meteo.com/en/docs/marine-weather-api) R. The data is CC BY 4.0, but the *free API is non-commercial only*: under 10,000 calls a day, 5,000 an hour and 600 a minute [[D42]](https://open-meteo.com/en/terms) R. Paid tiers are Standard at 1M calls a month, Professional at 5M and Enterprise at over 50M; historical and ensemble data need Professional or higher [[D43]](https://open-meteo.com/en/pricing) R. Standard was $29/month in Open-Meteo's own launch post [[D45]](https://openmeteo.substack.com/p/api-subscriptions-for-commercial) S, and the current price did not render for me.

*Implication:* use NOAA for anything public or commercial-adjacent, and Open-Meteo only while the project is non-commercial.

### 3.8 Port status and labour events

- **USCG NAVCEN Port Status.** Lists every Coast Guard Captain of the Port (COTP) zone, with per-port status and MSIB references [[D46]](https://www.navcen.uscg.gov/port-status) R, [[D47]](https://www.navcen.uscg.gov/port-status?zone=HOUSTON-GALVESTON) R. It is the canonical "is the port open" signal for alerts.
  - **Hurricane port conditions** run WHISKEY, X-RAY, YANKEE and ZULU, and are defined in regulation. For example, ZULU means gale-force winds are expected within 12 h, and ocean-going vessels over 500 GT must have left [[D48]](https://www.ecfr.gov/current/title-33/chapter-I/subchapter-P/part-165/subpart-F/subject-group-ECFR38128e427dcb3d6/section-165.804) S.
- **Labour.**
  - BLS publishes a monthly listing of major work stoppages of 1,000 or more workers [[D49]](https://www.bls.gov/wsp/) S. It is useful for back-labelling disruptions, not for warning.
  - The contract calendar is the real early-warning signal. The ILA-USMX master contract runs to 30 Sep 2030 [[D50]](https://ilaunion.org/rank-and-file-members-of-international-longshoremens-association-at-atlantic-and-gulf-coast-ports-overwhelmingly-ratify-provisions-of-new-six-year-master-contract/) S, and the ILWU-PMA contract to 1 Jul 2028 [[D51]](https://www.supplychaindive.com/news/ilwu-vote-ratify-6-year-contract-pma-west-coast-ports-strike-fears/692544/) S ⚠. **The next big US labour-risk window is the West Coast in mid-2028.**

---

## 4. Product expansion ideas and how others do them (question 3)

### 4.1 Arrival and ETA forecasting

- **How others do it.**
  - Kpler's Container Intelligence markets vessel monitoring "at berth, anchorage, or queue" and vessel-level, terminal-specific congestion insight [[P1]](https://www.kpler.com/product/maritime/container-intelligence) R. These are vendor claims, with no public accuracy figures.
  - ESA's ARRIVAL-X project blends live and historical AIS with ERA5 weather in three stages (statistical look-up, gradient boosting, neural network) for last-mile ETAs from 48 h down to 6 h. A four-week trial at Algeciras met its targets in the 0-6 h window, and an open API for port-community systems is planned [[P2]](https://navisp.esa.int/news/article/navisp-el2-191-arrival-x-ai-driven-vessel-arrival-prediction-for-ports) R.
- **Our path.**
  - US ETA and destination exist only in the live stream, so the archive has to start on day one (P).
  - Meanwhile, train and backtest on Denmark (which has ETA fields) and validate against Finland's ATA [[A15]](http://aisdata.ais.dk.s3.eu-central-1.amazonaws.com/%21_README_information_CSV_files.txt) R, [[A22]](https://meri.digitraffic.fi/swagger/openapi.json) R.
  - Treat the AIS-reported ETA as the baseline to beat. It belongs in the plan's release gate alongside "tomorrow equals today" (P, section 5.6).
- **Product form.** Not per-ship ETAs, which would mean redistributing positions. Instead, "expected arrivals into the queue, next 24/48/72 h" as a count with an interval. That keeps us inside AISHub's derived-product allowance [[A10]](https://www.aishub.net/terms) R.

### 4.2 Berth-window and time-to-berth prediction

- **How others do it.**
  - PortXchange's Synchronizer shares port-call timelines among carriers, agents and terminals to support just-in-time arrival. Vendor and port materials claim a 20% waiting-time saving in a Rotterdam pilot [[P3]](https://www.portofrotterdam.com/sites/default/files/2021-06/portxchange-factsheet.pdf) S ⚠ and about 40% less idle time at Algeciras [[P4]](https://www.ajot.com/news/the-portxchange-pilot-at-algeciras-port-results-in-shorter-idle-times) S.
  - The IMO's 2020 Just-in-Time Arrival guide estimates ships spend up to 9% of their time waiting at anchorage [[P5]](https://imo.org/en/MediaCentre/Pages/WhatsNew-1502.aspx) S ⚠.
  - Vancouver publishes berth windows and measures on-time arrival as within +8 h of the window start [[A26]](https://www.portvancouver.com/metrics-dashboard) R. That is a ready-made public definition to copy.
- **Our path.** The NOAA history already contains wait-then-berth sequences (P, Phase 1), so a "median hours from anchor to berth, by port and vessel class" survival model is buildable now, for free. Vancouver's line-up can serve as an external check, internal use only.

### 4.3 Alert subscriptions

- **How others do it.**
  - PortWatch scans GDACS daily and intersects disaster polygons with ports and chokepoints to flag ports at risk [[D8]](https://www.arcgis.com/sharing/rest/content/items/d9b37bf4b2104c85aebdcc0c1d8a2ab7?f=json) R.
  - Commercial platforms (Kpler, PortXchange) push status and delay alerts [[P1]](https://www.kpler.com/product/maritime/container-intelligence) R, [[P4]](https://www.ajot.com/news/the-portxchange-pilot-at-algeciras-port-results-in-shorter-idle-times) S.
- **Our path.** Combine four triggers:
  - the queue rises above the port's own 80th percentile (P, section 5.5);
  - a USCG port status change [[D46]](https://www.navcen.uscg.gov/port-status) R;
  - an NWS marine warning [[D38]](https://www.weather.gov/documentation/services-web-api) R;
  - an NHC cone over a port [[D39]](https://www.nhc.noaa.gov/gis/) R.

  Deliver by RSS or Atom first (zero cost), then email or webhook within free tiers. Every source is federal and free.

### 4.4 Public API

- **How others do it.**
  - PortWatch exposes its tables as public ArcGIS REST services, which are throttled (M).
  - Digitraffic publishes an OpenAPI spec and CC BY data [[A22]](https://meri.digitraffic.fi/swagger/openapi.json) R.
  - Open Waters publishes limits and source health per token [[A6]](https://openwaters.io/api/ais/) R.
- **Our path.** A read-only, cached API of derived tables: queue counts, at-berth counts, hours waited, alerts, later emissions. The licensing rules:
  - Never serve positions or tracks derived from AISHub or Open Waters [[A10]](https://www.aishub.net/terms) R.
  - Never serve Global Fishing Watch or PortWatch records [[A38]](https://globalfishingwatch.org/our-apis/documentation/docs/license-rate-limits) R, [[D11]](https://www.imf.org/en/about/copyright-and-terms) S.
  - Carry attribution in response metadata, as Open Waters does with its `attribution` block (M).

### 4.5 Scenario simulation (strike or hurricane what-ifs)

- **How others do it.**
  - PortWatch's spillover simulator models how a port disruption propagates through trade, using the OxMarTrans allocation model with a 2022 base year [[D9]](https://www.arcgis.com/sharing/rest/content/items/86842d9b6e8948f29200710a8df206f5?f=json) R.
  - For queue recovery, analysts in 2024 used rules of thumb. Sea-Intelligence estimated about 6 days to clear each strike day given 13% spare capacity [[P7]](https://sea-intelligence.com/images/press_docs/ss677/20240813_-_Sea-Intelligence_Sunday_Spotlight_677_Press_Release.pdf) S ⚠, and ports cited 5-7 days [[P8]](https://uschamber.com/economy/looming-port-strike-what-it-means-for-you) S ⚠.
- **Our path.** The plan's queue-balance model (queue tomorrow = queue today + arrivals − berth throughput; P, section 5.5) is already a simulator. Let users set throughput to zero for N days, or cut arrivals for a hurricane closure, and plot build-up and recovery with intervals. Then check it against the October 2024 ILA strike and past hurricane closures in our own history. Label it illustrative.

### 4.6 Carbon-at-anchor reporting

- **How others do it.** CARB's ad hoc 2021-23 analyses [[D35]](https://ww2.arb.ca.gov/our-work/programs/msei/off-road-port-congestion-impacts) R ⚠; global inventories on IMO, STEAM or Climate TRACE methods (section 3.6).
- **Our path.** Multiply measured waiting hours by EPA anchorage loads and factors, by vessel type and size class taken from AIS static data [[D27]](https://www.epa.gov/state-and-local-transportation/port-emissions-inventory-guidance) R. Publish monthly per port, with ranges.
  - No engine data is needed for a first version: use EPA class defaults, and state that clearly.
  - It is the cheapest product with genuine public value: the inputs are already measured.

### 4.7 Inland ports

LPMS lock queues and the USDA weekly barge report (section 3.5) would extend the "who is waiting" idea to barges at locks. Others publish this only as weekly PDFs [[D25]](https://www.ams.usda.gov/services/transportation-analysis/gtr) R. The decision hinges on whether the public LPMS web services still answer [[D24]](https://data.defense.gov/Featured-API/) S.

### 4.8 Global coverage

- **How others do it.**
  - PortWatch: daily port calls and chokepoint transits worldwide (P).
  - UNCTAD: median time in port by country, from MarineTraffic AIS [[P9]](https://unctad.org/news/container-ports-fastest-busiest-and-best-connected) S ⚠.
  - World Bank and S&P: the annual Container Port Performance Index [[P10]](https://www.worldbank.org/en/topic/transport/publication/cppi) S. The 2020-2024 edition was CC BY-NC 3.0 IGO [[P11]](https://openknowledge.worldbank.org/entities/publication/fa57ba78-0402-4eb4-b168-51708cf526f7) S.
  - Each rests on global AIS obtained through commercial or institutional agreements, which a small team cannot get for free.
- **Our path without money:** Nordic ports (free, labelled), then perhaps Vancouver. With money: the $199/month Open Waters World plan for terrestrial global coverage [[A3]](https://openwaters.io/ais/pricing/) R, and a satellite quote for offshore anchorages.

---

## 5. Prioritised roadmap (question 4)

Effort scale: **S** is about a week for one person, **M** 2-4 weeks, **L** more than a month.

| # | Idea | Target user | Value | Data availability and cost | Effort | Dependencies | Legal or licensing risk | When |
|---|---|---|---|---|---|---|---|---|
| 1 | **Disruption alerts with subscriptions**: queue above the port's 80th percentile, USCG port-status change, NWS marine warning, NHC cone | Shippers, forwarders, truckers, port users, reporters | High: a reason to come back daily | Free, federal [[D46]](https://www.navcen.uscg.gov/port-status), [[D38]](https://www.weather.gov/documentation/services-web-api), [[D39]](https://www.nhc.noaa.gov/gis/); RSS free | S | Queue tiers (P, section 5.5); map ports to NWS zones and COTP zones; archive status changes | Low: add "not for navigation" | **Now** |
| 2 | **Read-only public API and CSV/RSS of derived metrics** | Researchers, media, other tools, the LLM advisor | Medium-high | Own tables; $0 within hosting | S | v3 API (P, Phase 3) | Low if aggregates only. Positions and tracks are banned by AISHub [[A10]](https://www.aishub.net/terms); no Global Fishing Watch or PortWatch records | **Now** |
| 3 | **Carbon-at-anchor estimates** (CO2, NOx, PM per port per month) | Port authorities, air-quality groups, ESG analysts, media | Medium-high: no continuous open US series found | Free: EPA method [[D27]](https://www.epa.gov/state-and-local-transportation/port-emissions-inventory-guidance), our waiting hours, AIS static data | M | Waiting-hours label (P, Phase 1); vessel-class mapping | Low legal. Reputational if over-precise: publish ranges and the method | **Now** |
| 4 | **Nordic pilot**: classifier on Denmark (archive with ETA) and Finland (AIS plus Portnet calls) | The team (validation), EU users | High: official ground truth and ETA labels NOAA lacks | Free [[A14]](http://aisdata.ais.dk/), [[A20]](https://www.digitraffic.fi/en/marine-traffic/); about 0.6 GB/day download (M) | M | Polygons for 3-5 Nordic ports; threshold generalisation | Low: attribution only [[A16]](https://dma.dk/safety-at-sea/navigational-information/download-data/conditions-for-the-use-of-data), [[A21]](https://www.digitraffic.fi/en/terms-of-service/) | **Now** |
| 5 | Expected arrivals into the queue, next 24-72 h | Terminals, truckers, shippers | High | Live-feed archive from day one (P); Danish history for training | L | 3-6 months of archived live data; destination parsing | Medium: personal tier is non-commercial [[A3]](https://openwaters.io/ais/pricing/); publish counts, not ships | Next (Q2 2027) |
| 6 | Time-to-berth and berth-window prediction | Carriers, terminals, shippers | High | NOAA wait-then-berth history (free); Vancouver for checking | L | #5; berth attribution (P, Phase 1) | Low-medium: Vancouver data is © [[A27]](https://www.portvancouver.com/privacy-and-disclaimer) | Next |
| 7 | Scenario simulator (strike days, port closure) | Planners, policy, media | Medium | Free: own model and history | M | Queue-balance model (P, section 5.5) | Low legal, high misreading risk: show ranges | Next |
| 8 | Chokepoint context (Panama waits and slots; Suez and Bab el-Mandeb transits) | Shippers, analysts | Medium | PortWatch free but throttled (M); ACP via headless scraping | S (PortWatch), M (ACP) | An ablation shows value (P, section 5.5) | Medium: ACP bans commercial reproduction [[D2]](https://pancanal.com/en/terms-of-use/); IMF needs permission for commercial use [[D11]](https://www.imf.org/en/about/copyright-and-terms) | Later |
| 9 | Landside context (STB rail dwell, Census port trade, PMSA dwell) | Shippers, analysts, advisor explanations | Medium | STB and Census free [[D17]](https://www.stb.gov/reports-data/rail-service-data/), [[D19]](https://api.census.gov/data/timeseries/intltrade/imports/porths); PMSA and LA gated | S-M | STB format change after 31 Dec 2026 | Low (Census notice [[D21]](https://www.census.gov/data/developers/about/terms-of-service.html)); unclear for PMSA and LA | Later |
| 10 | Inland lock queues and barge delays | Barge operators, grain shippers | Medium-high | LPMS public services uncertain [[D23]](https://www.cisa.gov/mts-resilience-resources/lock-performance-monitoring-system-lpms); USDA weekly [[D25]](https://www.ams.usda.gov/services/transportation-analysis/gtr) | M | Confirm LPMS access by hand | Low legal; high data-availability risk | Later (spike first) |
| 11 | Canada west coast (Vancouver, Prince Rupert) | Transpacific shippers | Medium | Terrestrial AIS via Open Waters; Vancouver line-up for validation | M | #4 | Medium: AIS source terms; Vancouver © | Later |
| 12 | Offshore queue visibility for US ports | All US users in a crisis | High in a crisis [[D37]](https://portoflosangeles.org/references/news_100622_aei) | Satellite AIS, price not public [[A46]](https://investor.spglobal.com/news-releases/news-details/2025/SP-Global-agrees-to-acquire-ORBCOMMs-Automatic-Identification-System-business-strengthening-its-supply-chain-and-maritime-offerings/default.aspx), [[A47]](https://www.marinetraffic.com/en/ais-api-services) | M | Funding; vendor quote | Medium-high: contracts usually limit redistribution (terms not public) | Funded |
| 13 | Global coverage, top 50-100 ports | Global shippers | High | Open Waters World $199/month (terrestrial gaps) [[A3]](https://openwaters.io/ais/pricing/); satellite quote | L | Funding; storage beyond $20/month | High: per-source and non-commercial terms | Funded |
| 14 | LLM advisor over the new tables (alerts, emissions, scenarios) | All users | Medium | Own tables | S-M | #1-#3 | Low if grounded in tool calls (P, section 5.7) | With #1-#3 |

### Recommended next three, for a team with no budget

1. **Disruption alerts with subscriptions, plus the read-only derived-metrics API (#1 and #2).**
   - *Why:* this is what turns a monitor into something people use. It builds directly on the planned disruption alerts and queue tiers. Every input is free federal data, and the licensing is clean because we publish only our own aggregates.
   - *First step:* scrape and archive the USCG port-status page hourly. It shows current status only, so the history has to be ours.
2. **Carbon-at-anchor estimates (#3).**
   - *Why:* the waiting hours we already measure are the main input. The EPA method is the US reference, and no continuous open US-wide series exists; CARB did it only ad hoc, in 2021-23.
   - *First step:* a monthly per-port table with low, central and high estimates, and a method page.
3. **The Nordic pilot (#4).**
   - *Why:* it is the only free way to test the classifier against official port calls, and to get destination and ETA history before our own live archive matures. That de-risks the ETA and time-to-berth products (#5 and #6), which are the most valuable later features.
   - *First step:* one Danish port and one Finnish port, three months, derived tables only.

Keep doing the plan's existing step one in parallel: archive the live feed from 1 January (P, section 6).

### What would need funding (or written permission)

| Item | Why | Published cost |
|---|---|---|
| Commercial live-AIS rights | Needed if the site charges money, carries ads, or outgrows personal limits | Open Waters Region $99/month (2,500 sq deg) or World $199/month [[A3]](https://openwaters.io/ais/pricing/) R. Or a receiver for the contributor tier: the kit is "at cost", no price published [[A2]](https://openwaters.io/ais/) R |
| One or more AIS receivers at key ports | Resilience after 31 Dec; unlocks the AISHub API [[A10]](https://www.aishub.net/terms) R and the Open Waters contributor tier | Hardware price not published by Open Waters; get quotes |
| Satellite AIS (offshore queues, global) | Terrestrial AIS cannot see far-offshore queues | Not public (Kpler/Spire, S&P/ORBCOMM) |
| Open-Meteo commercial plan | Only if it is used in a commercial product | Standard 1M calls/month; $29/month in Open-Meteo's own launch post (S), current price to confirm [[D43]](https://open-meteo.com/en/pricing) R |
| ACP and IMF permission | Panama waits and slots, and PortWatch, in any commercial setting | Not public (by request) [[D2]](https://pancanal.com/en/terms-of-use/), [[D11]](https://www.imf.org/en/about/copyright-and-terms) |
| Global Fishing Watch commercial licence | Only if its port visits must feed a commercial product | Not public [[A40]](https://globalfishingwatch.org/faqs/can-i-use-global-fishing-watch-apis-for-commercial-purposes/) S |
| Hosting beyond $20/month | Global coverage or multi-region history | Depends on scope; not estimated here |

---

## 6. Open questions to resolve

1. **Open Waters after 1 Jan 2027.** Will AISHub-sourced positions stay in the stream and the REST API, for personal-tier users? Their licence FAQ calls the treatment of stored observations after the change "unresolved" [[A4]](https://openwaters.io/ais/faq/license/) R.
2. **Danish conditions of use.** The conditions page now returns 404; confirm the current attribution text and commercial-use clause [[A16]](https://dma.dk/safety-at-sea/navigational-information/download-data/conditions-for-the-use-of-data) S.
3. **LPMS public web services.** Do they still answer, and under what terms? Unreachable from here [[D24]](https://data.defense.gov/Featured-API/) S.
4. **PortWatch `Container_Metrics`.** Which metrics does it hold? It was throttled during this research [[D7]](https://www.arcgis.com/sharing/rest/content/items/a1913c6defb04e65ae2b9dd587c72bcd?f=json) R.
5. **Global Fishing Watch port-visit latency.** The plan says 72 h; not confirmed on the pages I read.
6. **Current Datalastic, MyShipTracking and Open-Meteo prices.** The prices are rendered by JavaScript or the pages blocked automated fetches.

---

## Appendix A. Measurements made for this note

All on 14 Dec 2026, around 21:45-22:20 UTC, without an account or token.

1. **Open Waters source mix.** `GET https://ais.openwaters.io/v1/stations` returned 163 stations [[A7]](https://ais.openwaters.io/v1/stations).
   - Per source over the last 24 h, with "exclusive" meaning vessels no other station heard, as defined in [[A6]](https://openwaters.io/api/ais/):

     | Source | Distinct vessels | Exclusive | Messages delivered first |
     |---|---|---|---|
     | AISHub | 70,035 | 19,407 | 7.29 M |
     | aisstream | 50,912 | 1,183 | 6.22 M |
     | BarentsWatch | 6,284 | 1,668 | 3.75 M |
     | Digitraffic | 774 | 346 | 2.69 M |

   - 27 volunteer stations had a footprint centred in the US. This is a rough check using the centre of each station's bounding box.
2. **Latest-report source by US port area.** `GET /v1/vessels?bbox=…&max_age=6h` [[A8]](https://ais.openwaters.io/v1/vessels). "Source" is the source of each vessel's most recent report after deduplication. A vessel heard by several sources is credited to whichever delivered first, so this measures dependence for *freshness*, not exclusive coverage.

   | Area | Bounding box (lat, lon) | Vessels | via AISHub | via aisstream | via volunteers |
   |---|---|---|---|---|---|
   | LA-Long Beach | 33.30,-118.60 to 33.90,-117.90 | 396 | 270 | 126 (32%) | 0 |
   | Savannah | 31.70,-81.20 to 32.20,-80.60 | 84 | 51 | 33 (39%) | 0 |
   | Houston-Galveston | 29.10,-95.30 to 29.80,-94.40 | 544 | 433 | 111 (20%) | 0 |
   | NY-NJ | 40.30,-74.30 to 40.75,-73.70 | 284 | 227 | 40 (14%) | 17 |
   | Seattle-Tacoma | 47.20,-122.60 to 47.75,-122.25 | 783 | 262 | 330 (42%) | 191 |

3. **Danish archive.** Listed the public S3 bucket behind `aisdata.ais.dk` [[A14]](http://aisdata.ais.dk/).
   - It holds 1,235 objects: monthly files from 2006-03 to 2023, daily files from 2024, and root-level daily files from 2025-02-27 to 2026-12-11.
   - `aisdk-2026-12-11.zip` was uploaded 2026-12-14 00:16 UTC, about 2 days after the day ended.
   - Files for 9-11 Dec were 590-613 MB each.
4. **PortWatch throttling.** Queries to `services9.arcgis.com/.../Container_Metrics/FeatureServer/0/query` returned HTTP 429 three times: "API calls quota exceeded … maximum allowed request units (6000) per Minute" [[D12]](https://services9.arcgis.com/weJ1QsnbMYJlCHdG/arcgis/rest/services/Container_Metrics/FeatureServer). The quota appears to be shared by all users of the PortWatch organisation.
5. **Panama Canal dashboards.** `…/views/DashboardWaitingtoTransit/DashboardWaitingtoTransit-EN.csv` and `…/views/AverageWaitingTime/AverageWaitingTime.csv` both returned 404 "missing-view". There is no CSV export, so ingestion would need a browser.

---

## References

All accessed 14 Dec 2026. The labels are those defined above.

### AIS sources (A)

- **A1** Open Waters, "Open Waters AIS vs aisstream.io". https://openwaters.io/ais/vs/aisstream/ — R for Open Waters' own claims, R2 for claims about aisstream
- **A2** Open Waters AIS overview and FAQ. https://openwaters.io/ais/ — R
- **A3** Open Waters AIS pricing. https://openwaters.io/ais/pricing/ — R
- **A4** Open Waters AIS licences and attribution. https://openwaters.io/ais/faq/license/ — R; R2 for its summaries of AISHub and Kystverket terms
- **A5** Open Waters licence page. https://openwaters.io/license/ — R
- **A6** Open Waters AIS API reference. https://openwaters.io/api/ais/ — R
- **A7** Open Waters `/v1/stations`. https://ais.openwaters.io/v1/stations — M
- **A8** Open Waters `/v1/vessels`. https://ais.openwaters.io/v1/vessels — M
- **A9** aisstream.io homepage. https://aisstream.io/ — R
- **A10** AISHub Terms of Use, updated 8 Oct 2026. https://www.aishub.net/terms — R
- **A11** AISHub, Join us. https://www.aishub.net/join-us — R
- **A12** AISHub API. https://www.aishub.net/api — R
- **A13** Danish Maritime Authority, AIS data. https://www.dma.dk/safety-at-sea/navigational-information/ais-data — R
- **A14** Danish AIS archive index (S3 listing). http://aisdata.ais.dk/ and http://aisdata.ais.dk.s3.eu-central-1.amazonaws.com/ — M
- **A15** Danish AIS CSV README. http://aisdata.ais.dk.s3.eu-central-1.amazonaws.com/%21_README_information_CSV_files.txt — R
- **A16** DMA, Conditions for the use of data. https://dma.dk/safety-at-sea/navigational-information/download-data/conditions-for-the-use-of-data — S (404 when fetched)
- **A17** Kystverket, Access to AIS data. https://www.kystverket.no/en/navigation-and-monitoring/ais/access-to-ais-data/ — S (site unreachable from here)
- **A18** BarentsWatch, Live AIS API. https://developer.barentswatch.no/docs/AIS/live-ais-api — R
- **A19** Geonorge, Historic AIS (HAIS) record. https://geonorge.no/geonetworktest/srv/api/records/6a58c9e5-302c-454b-b229-2a317b1ac902 — S
- **A20** Digitraffic, Marine traffic. https://www.digitraffic.fi/en/marine-traffic/ — R
- **A21** Digitraffic, Terms of service. https://www.digitraffic.fi/en/terms-of-service/ — R
- **A22** Digitraffic marine OpenAPI. https://meri.digitraffic.fi/swagger/openapi.json — R
- **A23** AMSA, Digital Data. https://www.operations.amsa.gov.au/Spatial/DataServices/DigitalData — S (unreachable)
- **A24** Canadian Coast Guard, Open Information Licence. https://www.canada.ca/en/canadian-coast-guard/corporate/publications/open-information-licence.html — S
- **A25** Open Canada, Commercial whale watching dataset (notes CCG AIS licensing). https://open.canada.ca/data/en/dataset/8a80c6f7-86a7-49e8-97c2-5229068e64cd — S
- **A26** Port of Vancouver, Metrics dashboard. https://www.portvancouver.com/metrics-dashboard — R
- **A27** Port of Vancouver, Privacy and disclaimer. https://www.portvancouver.com/privacy-and-disclaimer — R
- **A28** DATA.GOV.HK, Vessel arrivals and departures. https://data.gov.hk/en-data/dataset/hk-md-mardep-vessel-arrivals-and-departures — R
- **A29** DATA.GOV.HK, Terms and conditions. https://data.gov.hk/en/terms-and-conditions — R
- **A30** Singapore Maritime Data Hub. https://sg-mdh.mpa.gov.sg/ — S (unreachable)
- **A31** data.gov.sg, Singapore Open Data Licence. https://data.gov.sg/open-data-licence — R
- **A32** data.gov.sg, Vessel arrivals ≥75 GT, monthly. https://data.gov.sg/dataset/vessel-arrivals-75-gt-monthly — S
- **A33** EMSA, Data request procedure. https://www.emsa.europa.eu/publications/data-request-procedure/download/5120/2076/23.html — S ⚠ (2018/2022 documents)
- **A34** EMSA, Requesting access to SafeSeaNet. https://www.emsa.europa.eu/we-do/safety/maritime-security/293-data/2078-requesting-access-to-safeseanet.html — S
- **A35** EMODnet, Vessel density product record. https://emodnet.ec.europa.eu/geonetwork/srv/api/records/0f2f3ff1-30ef-49e1-96e7-8ca78d58a07c — S
- **A36** data.gov.uk, MMO anonymised AIS-derived track lines 2015. https://www.data.gov.uk/dataset/963c1a7b-5b72-4cce-93f5-3f1e223fd575/anonymised-ais-derived-track-lines-2015 — S ⚠
- **A37** data.gov.tw, International commercial port ship entry and exit data. https://data.gov.tw/en/datasets/99641 — S
- **A38** Global Fishing Watch, License and Rate Limits. https://globalfishingwatch.org/our-apis/documentation/docs/license-rate-limits — R
- **A39** Global Fishing Watch, Data caveats. https://globalfishingwatch.org/our-apis/documentation/docs/v3/general-api-doc/data-caveats — R
- **A40** Global Fishing Watch FAQ, commercial use. https://globalfishingwatch.org/faqs/can-i-use-global-fishing-watch-apis-for-commercial-purposes/ — S
- **A41** UN Committee of Experts on Big Data, AIS Task Team. https://unstats.un.org/bigdata/task-teams/ais/index.cshtml — S
- **A42** ADB Brief 244, Economic applicability of AIS data. https://www.adb.org/sites/default/files/publication/870221/adb-brief-244-economic-applicability-ais-data.pdf — S
- **A43** Kpler, "Kpler acquires Spire Maritime" (13 Nov 2024). https://www.kpler.com/blog/kpler-acquires-spire-maritime-to-enhance-maritime-data-and-analytics-capabilities — R ⚠ (just over 2 years old)
- **A44** Riviera, "Kpler acquires Spire Maritime". https://www.rivieramm.com/news-content-hub/kpler-acquires-spire-maritime-82984 — S
- **A45** Spire, Free data access for scientific research. https://spire.com/?p=1507 — S
- **A46** S&P Global, agreement to acquire ORBCOMM's AIS business (24 Apr 2025). https://investor.spglobal.com/news-releases/news-details/2025/SP-Global-agrees-to-acquire-ORBCOMMs-Automatic-Identification-System-business-strengthening-its-supply-chain-and-maritime-offerings/default.aspx — R (read through a page-reading tool)
- **A47** MarineTraffic AIS API services (now redirects to Kpler data services). https://www.marinetraffic.com/en/ais-api-services — R (redirect observed)
- **A48** VesselFinder, Vessel Positions API. https://www.vesselfinder.com/vessel-positions-api — R
- **A49** VesselFinder, Vessels in Custom Area API. https://www.vesselfinder.com/vessel-positions-custom-area-api — S
- **A50** Datalastic, Pricing. https://datalastic.com/pricing/ — R (tiers only; prices not rendered)
- **A51** Datarade, Datalastic profile. https://datarade.ai/data-providers/datalastic — S
- **A52** MyShipTracking, API FAQ. https://api.myshiptracking.com/docs/faq — R
- **A53** USCG NAVCEN, AIS Data Feed Request. https://www.navcen.uscg.gov/contact/ais-data-feed-request — R

### Adjacent data (D)

- **D1** ACP, Vessel ETA and Transit Booking. https://pancanal.com/en/maritime-services/vessel-eta-and-transit-booking/ — R
- **D2** ACP, Terms of use. https://pancanal.com/en/terms-of-use/ — R
- **D3** ACP, Statistics. https://pancanal.com/en/statistics/ — R
- **D4** ACP, Auction system. https://pancanal.com/en/maritime-services/auction-system/ — R
- **D5** ACP, "Panama Canal faces high demand of vessels". https://pancanal.com/en/panama-canal-faces-high-demand-of-vessels/ — S ⚠
- **D6** PortWatch, Daily_Chokepoints_Data item metadata. https://www.arcgis.com/sharing/rest/content/items/3da2b9ca97684916b75c4013f95d18ab?f=json — R
- **D7** PortWatch, Container_Metrics item metadata. https://www.arcgis.com/sharing/rest/content/items/a1913c6defb04e65ae2b9dd587c72bcd?f=json — R
- **D8** PortWatch, Disruptions item metadata. https://www.arcgis.com/sharing/rest/content/items/d9b37bf4b2104c85aebdcc0c1d8a2ab7?f=json — R
- **D9** PortWatch, Spillover simulator (country level) item metadata. https://www.arcgis.com/sharing/rest/content/items/86842d9b6e8948f29200710a8df206f5?f=json — R
- **D10** IMF terms, linked from the PortWatch items. https://www.imf.org/external/terms.htm — R for the link, S for its content
- **D11** IMF, Copyright and usage. https://www.imf.org/en/about/copyright-and-terms — S
- **D12** PortWatch Container_Metrics feature service. https://services9.arcgis.com/weJ1QsnbMYJlCHdG/arcgis/rest/services/Container_Metrics/FeatureServer — M (HTTP 429)
- **D13** Port of Los Angeles, Port Optimizer components (Feb 2022). https://portoflosangeles.org/references/2022-News-Releases/news_022822_Port_Optimizer — S ⚠
- **D14** Port of Los Angeles, Operations. https://portoflosangeles.org/Business/Operations — S
- **D15** FreightWaves, "Truck dwell holds, rail up at LA-Long Beach" (PMSA data). https://freightwaves.com/news/truck-dwell-holds-rail-up-at-la-long-beach — S
- **D16** PierPass blog (HTA Truck Mobility Report). https://www.pierpass.org/tag/pierpass/page/10/ — S ⚠
- **D17** STB, Rail service data. https://www.stb.gov/reports-data/rail-service-data/ — R
- **D18** STB Open Data Portal. https://opendata.stb.gov/pages/homepage/ — R (link only, not explored)
- **D19** Census API, imports by port and HS code. https://api.census.gov/data/timeseries/intltrade/imports/porths — S
- **D20** Census, Guide to International Trade Datasets. https://census.gov/foreign-trade/reference/guides/Guide_to_International_Trade_Datasets.pdf — S
- **D21** Census, API terms of service. https://www.census.gov/data/developers/about/terms-of-service.html — R
- **D22** data.gov, USACE Principal Ports. https://catalog.data.gov/dataset/principal-ports — S
- **D23** CISA, Lock Performance Monitoring System resource. https://www.cisa.gov/mts-resilience-resources/lock-performance-monitoring-system-lpms — S
- **D24** data.defense.gov, Featured APIs (LPMS web services). https://data.defense.gov/Featured-API/ — S
- **D25** USDA AMS, Grain Transportation Report. https://www.ams.usda.gov/services/transportation-analysis/gtr — R
- **D26** USDA AgTransport. https://agtransport.usda.gov/ — R
- **D27** EPA, Port Emissions Inventory Guidance. https://www.epa.gov/state-and-local-transportation/port-emissions-inventory-guidance — R (the guidance is dated Apr 2022; EPA's Oct 2026 note says it still applies)
- **D28** IMO, Fourth GHG Study 2020. https://www.imo.org/en/ourwork/environment/pages/fourth-imo-greenhouse-gas-study-2020.aspx — S ⚠
- **D29** Fourth IMO GHG Study 2020, full report. https://ghgsmart.imo.org/wp-content/uploads/2023/05/Fourth-IMO-GHG-Study-2020-Full-report-and-annexes_compressed.pdf — S ⚠
- **D30** STEAM, Atmos. Chem. Phys. 9, 9209 (2009). https://acp.copernicus.org/articles/9/9209/2009/acp-9-9209-2009.pdf — S ⚠
- **D31** STEAM2, Atmos. Chem. Phys. 12, 2641 (2012). https://acp.copernicus.org/articles/12/2641/2012/acp-12-2641-2012.pdf — S ⚠
- **D32** World Bank Pacific Observatory, GHG emissions from maritime traffic. https://worldbank.github.io/pacific-observatory/ais/ais_emissions.html — S
- **D33** Climate TRACE, Terms. https://climatetrace.org/terms — R
- **D34** Climate TRACE, BigQuery data guide. https://media.climatetrace.org/Climate_TRACE_Big_Query_Data_8713215f81.pdf — S
- **D35** CARB, Port Congestion Impacts (postings Jun 2021 to Feb 2023). https://ww2.arb.ca.gov/our-work/programs/msei/off-road-port-congestion-impacts — R ⚠
- **D36** CARB, Containerships anchored at San Pedro Bay ports (Nov 2021). https://ww2.arb.ca.gov/sites/default/files/2021-11/SPBP_Congestion_Anchorage_Emissions_Final.pdf — S ⚠
- **D37** Port of Los Angeles, 2021 inventory release (Oct 2022). https://portoflosangeles.org/references/news_100622_aei — S ⚠
- **D38** NWS, API web service documentation. https://www.weather.gov/documentation/services-web-api — R
- **D39** NHC, GIS data. https://www.nhc.noaa.gov/gis/ — R
- **D40** NDBC, Real-time data access. https://www.ndbc.noaa.gov/faq/rt_data_access.shtml — R
- **D41** NOAA CO-OPS data API. https://api.tidesandcurrents.noaa.gov/api/prod/ — R
- **D42** Open-Meteo, Terms. https://open-meteo.com/en/terms — R
- **D43** Open-Meteo, Pricing. https://open-meteo.com/en/pricing — R (plan tiers; prices not rendered)
- **D44** Open-Meteo, Marine Weather API. https://open-meteo.com/en/docs/marine-weather-api — R
- **D45** Open-Meteo, "API Subscriptions for Commercial Use". https://openmeteo.substack.com/p/api-subscriptions-for-commercial — S
- **D46** USCG NAVCEN, Port Status. https://www.navcen.uscg.gov/port-status — R
- **D47** USCG NAVCEN, Port Status, Houston-Galveston zone. https://www.navcen.uscg.gov/port-status?zone=HOUSTON-GALVESTON — R
- **D48** eCFR, 33 CFR 165.804 (port conditions). https://www.ecfr.gov/current/title-33/chapter-I/subchapter-P/part-165/subpart-F/subject-group-ECFR38128e427dcb3d6/section-165.804 — S
- **D49** BLS, Work Stoppages. https://www.bls.gov/wsp/ — S
- **D50** ILA, ratification of the six-year master contract (Feb 2025). https://ilaunion.org/rank-and-file-members-of-international-longshoremens-association-at-atlantic-and-gulf-coast-ports-overwhelmingly-ratify-provisions-of-new-six-year-master-contract/ — S
- **D51** Supply Chain Dive, ILWU ratifies six-year contract (Aug 2023). https://www.supplychaindive.com/news/ilwu-vote-ratify-6-year-contract-pma-west-coast-ports-strike-fears/692544/ — S ⚠

### Product precedents (P)

- **P1** Kpler, Container Intelligence. https://www.kpler.com/product/maritime/container-intelligence — R (vendor claims)
- **P2** ESA NAVISP, ARRIVAL-X. https://navisp.esa.int/news/article/navisp-el2-191-arrival-x-ai-driven-vessel-arrival-prediction-for-ports — R
- **P3** Port of Rotterdam, PortXchange factsheet (Jun 2021). https://www.portofrotterdam.com/sites/default/files/2021-06/portxchange-factsheet.pdf — S ⚠
- **P4** AJOT, PortXchange pilot at Algeciras. https://www.ajot.com/news/the-portxchange-pilot-at-algeciras-port-results-in-shorter-idle-times — S
- **P5** IMO, Just In Time Arrival Guide (2020). https://imo.org/en/MediaCentre/Pages/WhatsNew-1502.aspx — S ⚠
- **P7** Sea-Intelligence, Sunday Spotlight 677 (Aug 2024). https://sea-intelligence.com/images/press_docs/ss677/20240813_-_Sea-Intelligence_Sunday_Spotlight_677_Press_Release.pdf — S ⚠
- **P8** U.S. Chamber of Commerce, "Looming port strike" (2024). https://uschamber.com/economy/looming-port-strike-what-it-means-for-you — S ⚠
- **P9** UNCTAD, "Container ports: the fastest, the busiest, and the best connected". https://unctad.org/news/container-ports-fastest-busiest-and-best-connected — S ⚠
- **P10** World Bank, Container Port Performance Index. https://www.worldbank.org/en/topic/transport/publication/cppi — S
- **P11** World Bank Open Knowledge Repository, CPPI 2020-2024. https://openknowledge.worldbank.org/entities/publication/fa57ba78-0402-4eb4-b168-51708cf526f7 — S

### Plan of record

- **P** [PLAN.md](../PLAN.md): sections 1, 5.4-5.7, 6, 11, 12. Read locally; not re-verified.
