# 07. Which live AIS service should feed DockWise?

*Research note, 22 December 2026. This is input to the plan of record ([PLAN.md](../PLAN.md)), not a decision. It updates [note 05](05-scope-expansion.md) §2.2, §2.4 and §2.5. Sources were read on 21-22 December 2026.*

## Executive summary

1. **The list of 15 services under review is mostly a list of places to send AIS data to.** Only seven give data back through an API that can list the ships around a port. Three of those are free with terms that allow public counts: AISHub and AIS-catcher, both only for people who run a receiver, and Open Waters, which is about to lose most of its US coverage.
2. **AISHub is the best source left,** free, with the widest US coverage measured here, and with terms that allow public counts. It needs a receiver of our own that hears at least 10 ships.
3. **Open Waters AIS, which the plan named as the replacement for aisstream.io, is no longer enough by itself.** On 17 December it announced that it loses both AISHub and aisstream.io on 1 January 2027.
4. **Measured on 22 December:** Open Waters heard 537 large cargo ships and tankers around the 76 monitored ports. Volunteer receivers and government feeds were seen as the source for 106 of them (20%), and reach at least half of NOAA's usual level at 11 of the 76 ports.
5. **A receiver costs about $53-63** plus power supply, memory card and cable, and one receiver can feed several networks at once.
6. **Whatever the source, publish counts, not positions.**

## What the project needs

A service has to clear five tests, in this order:

1. **It gives data back** through an API, by area. Many networks only show a map.
2. **It hears ships at US ports,** including the ships at anchor.
3. **It sends what the labels use:** position, speed, navigational status, ship type and length. Destination and ETA are a bonus.
4. **Its terms allow counts on a public site.**
5. **It fits a budget of $0-20 a month.**

## The ranking

"Receiver" means our own AIS antenna and radio, running all day near a port.

| # | Service | What it gives back | What it needs | Public counts allowed? | Main trade-off |
|---|---|---|---|---|---|
| 1 | [AISHub](https://www.aishub.net/api) | API, by area: status, type, size, draught, destination, ETA. One request a minute, latest positions only | Receiver averaging 10 or more ships and 90% uptime over 7 days, at most 60 s downsampling and 10 s delay | Yes, with credit and a link; commercial use too. Raw positions may not be passed on | The best free coverage, but no way in without a well-placed receiver. Its terms changed in October and can change again |
| 2 | [AIS-catcher community](https://aiscatcher.org/community-api) | API, by area: status, type, length, destination. 30 requests an hour, 100 rows each | Any station that has fed for two weeks; requests are reviewed weekly | Yes, with credit | Easier to join than AISHub, but a hobby project, with about one pass over our ports an hour |
| 3 | [Open Waters AIS](https://openwaters.io/ais/pricing/) | WebSocket and REST, all fields, up to 366 days of history per request | Nothing for the anonymous tier; a free account for more; $14-49 a month for commercial use | Yes on a free, ad-free site; each source keeps its own terms | Works today without a receiver, but thin in the US from 1 January 2027 |
| 4 | [Airframes](https://docs.airframes.io/docs/platform/marine) | API: voyages in an area. Free key: 500 requests a day | Free account | Credit is asked for; the terms are "still being finalized" | Free to test, but it is mainly an aircraft network, one of its AIS sources is aisstream.io, and its US coverage is unknown |
| 5 | [VesselFinder](https://www.vesselfinder.com/vessel-positions-custom-area-api) | API, by area | A quoted subscription, or credits: €175 for 5,000 ship records to €1,470 for 50,000 | [Terms §8](https://www.vesselfinder.com/terms) say derived data is for internal use, then set a condition for public use of it. Get written permission | Good fit technically; far over budget at hourly updates |
| 6 | [MyShipTracking](https://api.myshiptracking.com/api-pricing) | API, by area | €90 to €350 a month; one free 10-day trial key | [No](https://api.myshiptracking.com/docs/terms). "Public or third-party usage of the Data is expressly prohibited", derived work included | Clear prices, and useful for a private check, but it can't feed a public site |
| 7 | [MarineTraffic (Kpler)](https://servicedocs.marinetraffic.com/) | API, by area | A sales contract | By contract | Probably the best coverage of all, at enterprise prices |
| 8 | [ShipXplorer](https://www.shipxplorer.com/addcoverage) | A free Business web account ($399.50 a year) for feeders; no API found | Receiver | Not applicable | A map to look at, no data for the project |
| 9 | [VesselTracker](https://www.vesseltracker.com/en/static/antenna-partner.html) | A free web account; no API found | Being accepted as an antenna partner | Not applicable | It gives selected hosts a **free receiver**, which is the reason to write to them |
| 10 | [ShippingExplorer](https://www.shippingexplorer.net/en/pricing) | A web plan from €42 a month; an API by quote | Payment | By contract | Nothing described for people who feed it |
| 11 | [APRS.fi](https://aprs.fi/page/api) | A free API by ship name, 20 at a time | Free account | Free public apps only; no archiving | It can't answer "which ships are near this port?" |
| 12 | BoatBeacon (Pocket Mariner) | No public API; licensing by email | Receiver | By contract | A phone app for boaters |
| 13 | [ADSB-Network (RadarVirtuel)](https://www.radarvirtuel.com/contribute) | A station page | Receiver | Not applicable | Aircraft first, European focus, no AIS API documented |
| 14 | HPRadar | Unknown: the site refused automated reading and its feed host did not answer | Unknown | Unknown | Not verified |
| 15 | ShipFinder (shipfinder.co) | Unknown: the site refused automated reading | Unknown | Unknown | Not verified |

aisstream.io, which v2 used, is not on the list: it issues no new keys, and Open Waters reports that it closes on 31 December 2026.

The order is a judgement. Services 1 to 3 are placed by measured US coverage and terms, 4 to 7 by price and terms, and 8 to 13 give no usable data. Coverage of services 4 to 7 was not measured, because each needs an account.

## What changed on 17 December

Open Waters [announced](https://openwaters.io/updates/ais-coverage-is-changing/) that on 1 January 2027 it loses two of its sources:

- **AISHub** "has changed its terms and will no longer allow redistribution of its AIS positions". Open Waters says it offered attribution, a paid licence, a revenue share and new receivers, and that AISHub declined all of them.
- **aisstream.io** "is shutting down".

Its volunteer receivers and government feeds continue, but the government feeds are Norwegian and Finnish. This answers the first open question of note 05. AISHub's own [terms](https://www.aishub.net/terms), dated 8 October 2026, still allow a member to show ships on a site and to publish or sell statistics.

## US coverage, measured

**Method.** Five passes, two minutes apart, on 22 December 2026 between 14:37 and 14:47 US Central time, over Open Waters' anonymous API: cargo ships and tankers of 100 m or more, heard in the last 2 hours within 0.35 degrees of each of the 76 ports. The yardstick is NOAA's average hour in the same boxes, 17-30 September 2026. The counts are in [live-coverage-2026-12-22.csv](data/live-coverage-2026-12-22.csv), and [live_coverage.py](scripts/live_coverage.py) repeats the measurement. Ship data: Open Waters AIS and its sources, including [AISHub contributors](https://www.aishub.net/).

| Heard through | Ships | Ports with at least half of NOAA's level | Ports with no ship |
|---|---|---|---|
| all sources (until 31 December) | 537 | 50 of 76 | 14 |
| AISHub | 397 | 41 | 22 |
| volunteers and government feeds (left from 1 January) | 106 | 11 | 54 |

NOAA's average hour has 738 such ships.

| Port area | NOAA | All sources | AISHub | Volunteers |
|---|---|---|---|---|
| Galveston | 94 | 38 | 34 | 0 |
| New Orleans | 73 | 25 | 0 | 25 |
| Houston | 71 | 62 | 60 | 0 |
| Los Angeles-Long Beach | 42 | 59 | 49 | 0 |
| South Louisiana | 33 | 0 | 0 | 0 |
| Oakland | 29 | 35 | 27 | 7 |
| New York-New Jersey | 26 | 22 | 19 | 0 |
| Port Everglades | 16 | 27 | 3 | 27 |
| Seattle | 14 | 11 | 8 | 5 |
| Mobile | 13 | 0 | 0 | 0 |

- **Fields are complete enough.** Of the ships heard, 100% sent a navigational status, 99% a destination, 97% an ETA and 99% a draught.
- **Gaps exist today, whatever the source.** 14 ports had no ship at all, among them South Louisiana, Mobile, Baton Rouge, Freeport, Pascagoula and Brownsville. Another 12 were under half of NOAA's level, among them Galveston, Texas City, New Orleans, Plaquemines and Port Aransas.
- **Stations.** AISHub lists 280 live US stations, with one inside 25 nautical miles of 60 of the 76 ports. AIS-catcher lists about 201 US stations. Open Waters has about 38 volunteer stations in and around North America.

**Limits.**

- Each ship carries only the source of its latest report, so the rows for AISHub and the volunteers are lower bounds.
- NOAA's figure is an average hour in September; the sample is ten minutes in December, and it counts any ship heard in the last 2 hours.
- Coverage through AISHub's own API was not measured, because that needs a member's key.

## The routes

| Route | Cost | Gives | Trade-off |
|---|---|---|---|
| **A. Run a receiver** near a busy port; feed AISHub, AIS-catcher and Open Waters from it | about $53-63 once, plus power supply, card, cable and ideally a marine antenna | AISHub's and AIS-catcher's APIs, and Open Waters' contributor tier with commercial use | Needs a site with a view of the water, power and internet all day, and some weeks before the access is granted. Ports without a station stay blind |
| **B. Open Waters' free token alone** | $0 | Live counts at the ports volunteers cover well: Miami, Port Everglades, the Columbia River (Portland, Vancouver, Kalama, Longview), Cherry Point, Anacortes, Boston, Honolulu and Wilmington, NC. Partly also New Orleans, San Francisco Bay and Seattle | About 11 live ports, and none of the busiest: no Houston, Los Angeles or New York |
| **C. Pay** VesselFinder or Kpler | from hundreds of euros a month | Wide coverage without hardware | Over budget; needs written permission for public counts |
| **D. No live feed** | $0 | What v3 has now: measured queues from NOAA's archive, 3 to 5 months behind | Complete and checked against official counts, but not today's queue |

**Recommendation.** Route A if someone near a busy port (a contributor, a marina, a university) can host a receiver that hears 10 or more ships, with D and a clear date label until it works. Without a site, D plus B's live counts, shown only at the ports it covers and labelled as such.

Receiver prices: Raspberry Pi Zero 2 W $15, and an RTL-SDR V4L radio at $37.95, or $47.95 with a small antenna. A ready-made receiver board (dAISy HAT) is $79.

## Open questions

1. **Is there a site?** Nothing in route A can start without one.
2. **How many ports does Open Waters still cover in January?** Rerun the script after 1 January.
3. **Does AISHub's API cover the same US ports as its data did through Open Waters?** Only a member's key can tell.
4. **HPRadar and ShipFinder** need a look in a normal browser.
