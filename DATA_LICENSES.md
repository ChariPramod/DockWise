# Data sources and their terms

The MIT licence in [LICENSE](LICENSE) covers the code and documents of this
project. It does not cover the data, which keeps the terms of its source.

| Data | Source | Terms |
|---|---|---|
| Ship positions, names and sizes; everything counted from them (queues, waits, berth calls) | NOAA Office for Coastal Management and US Coast Guard, [MarineCadastre AIS](https://hub.marinecadastre.gov/pages/vesseltraffic) | US government work, free to reuse. Please credit the source |
| Anchorage areas | NOAA charts | US government work |
| Docks | US Army Corps of Engineers | US government work |
| Container ships awaiting a berth or anchored | US DOT Bureau of Transportation Statistics, [Freight Indicators](https://data.bts.gov/d/y5ut-ibwt) | US government work |
| Port names, ids and coordinates; names of some disruption events; daily port calls (only if you download them yourself) | [IMF PortWatch](https://portwatch.imf.org/) | [IMF terms](https://www.imf.org/en/about/copyright-and-terms): reuse with credit for non-commercial purposes. Commercial reuse needs the IMF's permission, and these terms pass on to whoever receives the data |
| Country outlines | [Natural Earth](https://www.naturalearthdata.com/) | public domain |
| Disruption events in `src/dockwise/models/data/port_disruptions.json` | compiled for this project from public notices and news, most often the port updates of the ship agent [Moran Shipping](https://www.moranshipping.com/). It holds dates, times and a summary in our own words; each entry links to its source | MIT, like the code. The source pages keep their own terms. Moran's `robots.txt` asks AI crawlers to stay away, so read those pages by hand |
| Ship counts in `docs/research/data/` | counted from [Open Waters AIS](https://openwaters.io/ais/) and its sources, including [AISHub contributors](https://www.aishub.net/) | counts only; credit both |
| National map in `frontend/public/maps/us.json` and `us-land.json`, and the land far from a port in the port maps | [Natural Earth](https://www.naturalearthdata.com/) 1:10m, version 5.1.2 | public domain |
| Land around each port in `frontend/public/maps/ports/` | US Census Bureau, [TIGER/Line](https://www.census.gov/geographies/mapping-files/time-series/geo/tiger-line-file.html) 2025 (one county from 2024): counties and their water areas, simplified | not copyrighted. The Bureau asks to be named as the source, and the map does so. TIGER/Line is its trademark |
| Canadian and Mexican shores near a port, in the same files | NOAA Office of Coast Survey, [ENC Direct to GIS](https://nauticalcharts.noaa.gov/learn/encdirect/), simplified | [CC0](https://nauticalcharts.noaa.gov/data/data-licensing.html). Not for navigation |

The downloads made by `dockwise demo` and `dockwise data-pack` hold data from
the first four rows, and PortWatch's port names, ids and coordinates. So the
downloads as a whole are for non-commercial use unless you replace the
PortWatch fields.

## Fonts

The frontend serves two fonts itself, copied from the `@fontsource` packages when it is
built. Both are under the [SIL Open Font License 1.1](https://openfontlicense.org/), not
the MIT licence. Its text goes out with the app, in `frontend/public/fonts-OFL.txt`.

| Font | Copyright |
|---|---|
| Public Sans | 2015 The Public Sans Project Authors, [uswds/public-sans](https://github.com/uswds/public-sans) |
| IBM Plex Mono | 2017 IBM Corp. |

None of this is legal advice. If you find a source described wrongly, please
open an issue.
