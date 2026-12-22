# Notes for port_disruptions.json: US seaport disruptions, 1 Jan 2024 to 30 Sep 2026

The table has 112 events. 53 are in 2024 (weather 45, closure 3, infrastructure 2, strike 2, cyber 1). 27 are in 2025 (weather 21, closure 5, demand 1). 32 are in 2026 (weather 31, strike 1). Section 7 lists the corrections made after the December 2026 audit.

All dates come from sources that do not use AIS. No IMF PortWatch, MarineTraffic, Kpler or Global Fishing Watch product was used for any date. PortWatch was not consulted. Some trade-press articles cite AIS or "vessel monitoring data" (for example LSEG or MarineTraffic). Those statements were ignored for dates; only port, pilot, USCG or company statements in those articles were used.

## 1. Conventions

**Dates**
- `start` is the UTC calendar day on which the restriction took effect. `end` is the UTC day containing the reopening time, inclusive. Where only a local date is known, the local date is used.
- Most evidence texts give the local times and the UTC conversion. US Central is UTC-6 (CST) and UTC-5 (CDT). DST ran 10 Mar-3 Nov 2024, 9 Mar-2 Nov 2025 and from 8 Mar 2026. Hawaii is UTC-10.
- An evening closure in the US often begins on the next UTC day, and a morning reopening can fall just after 00:00 UTC. The boundary-day rule below decides whether such a day counts.

**Boundary-day rule** (added after the December 2026 audit)
- The first and last UTC day of an event count only if the restriction covered at least 6 hours of that day. Otherwise the event starts a day later or ends a day earlier. The restriction is whatever the event describes: closure, pilot suspension, inbound closure under YANKEE, or terminal stoppage.
- Why 6 hours, a quarter of the day:
  - Below 6 h the port worked normally for at least 18 h of the day. Ships held by the closure could usually sail or berth later the same day, so the day's traffic need not look unusual. The audit's examples were slivers of 10 minutes to about 5 hours, left by evening closures that start late in the UTC day or by reopenings just after 00:00 UTC.
  - From about 6 h, the lost share of the day is large enough to show in daily arrivals and departures.
  - A higher bar such as 12 h would cut real days out of the night-only fog series. A US Central night (about 18:00-08:00 local) is about 00:00-14:00 UTC, so a 6-10 h night suspension falls almost wholly in one UTC day, and those nights are what such events consist of.
- How it is applied:
  - Hours come from the logged or reported times, converted to UTC. Exactly 6 h counts: the last days of the Feb 2025 Sabine and Lake Charles events and the first day of Lala at Honolulu each had exactly 6 h.
  - Where a source gives only a local date or no time, the day is kept. A bound is used when it settles the question: Kalaeloa reopened "before 5 p.m." HST on 8 Sep 2026, so 9 Sep UTC had under 3 h.
  - A restriction stated in local days ("no vessel operations Wednesday and Thursday") is converted to UTC hours and tested the same way.
  - Only the first and last days are tested. An interior day stays in the event even with under 6 h, because an event is one episode and the schema cannot hold gaps. Section 6 lists these days.
  - The rule sets dates only. Whether a fog or wind series is included at all still depends on its total hours (inclusion threshold, below).
  - If no day of an event reached 6 h, the day with the most restricted hours would be kept. This did not occur.
- Section 7 lists the events whose dates the rule changed.

**Tropical cyclones**
- Port-condition dates are used: from ZULU, or YANKEE with inbound traffic closed, until the port reopened, even if it reopened with restrictions.
- Where the port condition never reached YANKEE but pilots stopped boarding, the pilot suspension counts as a de facto closure. Examples are Arthur, Bertha and Edouard in 2026, and Alberto in 2024.

**Splitting events**
- Events are split by COTP zone, waterway or pilot group whenever ports in one storm reopened on different days.
- Since the December 2026 audit, each port in a bundled event needs its own sources for the event's start, end and severity. Where a port's own sources support fewer days, it is split out or removed; it no longer inherits the lead port's dates or severity.
- Sabine-Neches events always list Port Arthur, Beaumont and Sabine Pass, which share the Sabine Pilots and one channel.
- Lake Charles pilot suspensions list Lake Charles and Calcasieu Pass LNG Terminal. The LNG terminal sits on the Calcasieu Ship Channel and is served by the same pilots; its berth appears in the Lake Charles agent's draft list.

**Severity**
- "full closure": no deep-draft movements (port ZULU, or pilots suspended continuously).
- "partial restriction": intermittent closures with openings between them, one-way or inbound-only traffic, night-only suspensions, terminal-only closures, or draft limits.

**Inclusion threshold for fog and wind closures** (these have no named storm)
- Included: a continuous closure of about 18 h or more, or a multi-day series totalling at least 24 h that contains at least one long suspension, or a run of five or more consecutive nights.
- In practice a "long" suspension has meant about 12 h or more. Lake Charles series whose longest suspension was 9.3-10.5 h were rejected; the Dec 2024 Sabine series (16-18 Dec), whose longest closure was 11.6 h, was included.
- The threshold applies to each port's own series. A port with daily status snapshots but no times cannot be shown to meet it and is not added on the strength of another port's log.
- Several series fall just below this threshold. They are listed in section 4 as rejected, not silently dropped.

**Port names**
- Freeport (US-FL) is used for Freeport, Texas, and Brownsville (US-PA) for Brownsville, Texas.
- Hampton Roads closures list Port of Virginia, Norfolk and Newport News.
- Vancouver is taken to be Vancouver, Washington.
- United States - Offshore Oil Terminal 1 is taken to be LOOP, the Louisiana Offshore Oil Port.
- Ports outside the list appear only in evidence text (Point Comfort, Orange, Cameron, Port Isabel, Eddystone, Gloucester and others).

**Kind choices**
- The 30 Jul 2025 tsunami evacuation of Hawaii harbors is "closure".
- The 20-21 May 2024 SC Ports vendor software outage is "cyber". No malicious cause was reported; it is kept as cyber because it was an IT failure that stopped terminal operations.
- The stuck dredge and the vehicle in the Sabine-Neches channel (Sep 2024), the Brownsville capsizing, the Baltimore W-Sapphire explosion, the Galveston Pier 32 allision and the April 2025 Mississippi collision are "closure".
- The Key Bridge is "infrastructure".
- The Green Bay high-water closure (2026) and the Delaware River ice are "weather".
- The spring 2025 Los Angeles-Long Beach tariff import drop is "demand".

**Operational logs used**
- The Sabine-Neches spreadsheet has a "CG Condition" column that reads YANKEE for every all-traffic closure, including fog. That column is the log's own category field, not a USCG port condition, and it was not used as one.
- The logs contain staff names. These were not copied.

## 2. Sources

**Primary or near-primary sources used**
- USCG Marine Safety Information Bulletins and press releases, read through GovDelivery copies.
- NHC and CPHC advisories.
- Port authority statements: Port of Galveston, Maryland Port Administration, SC Ports, HDOT, Port of Brownsville and others.
- Union and employer statements: ILA, USMX, ILWU.
- Pilot-association operational logs, reproduced by the ship agent Moran Shipping:
  - Sabine Pilots: "2024 Channel Closures" (Moran Sabine/Neches update of 31 Dec 2024), the "2025 Channel Closures" text log (updates of Jan-May 2025), monthly closure spreadsheets for Nov-Dec 2025, and "Closures 2026.xlsx" (attached to the 3 Sep 2026 update).
  - Lake Charles Pilots: "Pilot delays of 2024/2025/2026" (Moran Lake Charles updates of 31 Dec 2024, 11 Jul 2025, 29 Dec 2025 and 2 Sep 2026).
- Moran daily "Current Status" lines for Houston, Galveston/Texas City, Freeport, Corpus Christi and New Orleans.
- Trade press, used for confirmation: Argus, FreightWaves, gCaptain, Maritime Executive, Kuehne+Nagel, Engine, Bloomberg (via gCaptain), Reuters (via gCaptain), Waterways Journal, Seaway Review, Spectrum News and local TV.

**Sources that could not be read directly**
- news.uscg.mil returns 403. GovDelivery mirrors were used instead; some GovDelivery pages showed truncated bodies, for example 3de1fbf and 41007c0.
- Blocked or failing: GAC hot-port news, Hart Energy, Seatrade Maritime, gaports.com, porttechnology.org, ajot.com, army.mil, portoflosangeles.org, marinelog.com, supplychainbrain, valleycentral, RBN Energy (Cloudflare), S&P Global (403) and MarineLink (502 at the time).
- During the December 2026 audit: gaports.com could be read again. Argus, staradvertiser.com, khon2.com, Travel Weekly, and the NHC/CPHC advisory archive returned 403. The Big Island Now pages on Nolo returned 404. HDOT harbor master notice PDFs (HMN-O-03-27, HMN-O-04-27, HMN-H-03-27) are encrypted and could not be read; anything taken from them comes from search results and is flagged as such.
- irpt.net, which mirrors Sector Mobile port-condition updates, was unreachable (HTTP/2 protocol error, then an empty reply).
- RSSA "Historical Channel Closures" pages (Houston, Mississippi River, Corpus Christi) load no data without a login.
- Moran pages do not exist for many weekend dates and for some 2026 Corpus Christi dates (404). In particular, no June 2026 Corpus Christi updates were found.
- Facts seen only in search snippets are flagged as such in the evidence text. No event rests on a snippet alone; every event has at least one opened source URL.

## 3. Searches that found nothing usable

**2025 and 2026 tropical cyclones**
- 2025 Atlantic season: no US-mainland port YANKEE or ZULU, and no hurricane-related port closure, was found. Erin (Aug 2025) produced conditions only for Puerto Rico and the US Virgin Islands. Chantal (Jul 2025) showed no port condition or closure. No 2025 US hurricane landfall was found.
- TS Arthur (17-18 Jun 2026): no USCG port-condition setting was found for Houston-Galveston.
  - Freeport was listed OPEN by Moran on 17 and 18 Jun.
  - No status was found for Port Lavaca or Matagorda Bay, or for Corpus Christi (no Moran Corpus Christi pages for those dates).
- TS Bertha (21-24 Jul 2026), Lower Mississippi: Port Condition WHISKEY above MM 80 and modified X-RAY below MM 80 to Southwest Pass. The pilots kept operating, and no river closure was found (Louisiana Maritime Association summary 21 Jul, Moran/New Orleans Board of Trade 22 Jul, Waterways Journal 22 Jul).
  - Port of New Orleans asked container vessels not to come alongside before 1200 on 23 Jul. This was a sub-day berthing restriction and was not added.
- TS Bertha, Houston-Galveston and Port Arthur COTPs: port conditions were not raised (Western Gulf Maritime Association and Gulf Intracoastal Canal Association call reports).
  - Houston was listed "OPEN to all traffic at 1530/23rd". There was a short closure on 23 Jul with an unknown start; it was not added.
  - From 0500 on 23 Jul, Bolivar Roads was closed to arriving vessels for bunkering, an anchorage restriction that was not added.
- TS Bertha, Pascagoula, Gulfport, Pensacola and Panama City: nothing found beyond WHISKEY.
- TS Edouard (1-2 Sep 2026): Houston and Galveston were listed OPEN by Moran on 1 Sep. MSU Port Arthur set only X-RAY; the de facto closure came from the Sabine and Lake Charles pilots.
- Hawaii 2026, other storms: Hurricane Fausto (Jul 2026) brought WHISKEY only for Honolulu and Hilo. TS Pena tracked south of the islands with no port action found. For Nolo, WHISKEY was set on 23 Sep for Honolulu and Maui counties, with no escalation found for Oahu.
- Late-September 2026 nor'easter (26-27 Sep): no port-specific closure evidence.

**Other regions and kinds**
- Alaska: one general search (Anchorage, Dutch Harbor, Kodiak, 2025-2026) found no port closure. The Skagway ferry-terminal closure of Aug 2026 is not a listed port. An undated FreightWaves item on the Port of Alaska reopening after a magnitude 7.0 quake refers to the Nov 2018 earthquake. Alaska was not searched exhaustively.
- Great Lakes, other than the Green Bay 2026 closure:
  - Sunnanvik grounding, Cuyahoga River, Cleveland, 20 Jun 2025: blocked the river from 0043 to about 0600 local, under a day.
  - St. Marys River grounding near the Soo Locks, Jan 2025: not a listed port.
  - ROBERT S PIERSON, Detroit River, 26 Nov 2025: brief grounding.
  - Lake Erie wind closure reported for 26-27 Nov 2025: no listed-port closure was identified.
  - Duluth-Superior's lower 2025 ship count (about 550 vs 688) is a season-long commercial decline, not an event.
  - The Poe Lock anchor incident (29 Apr 2026, about 5 h) was not at a listed port.
- Columbia River and Pacific Northwest, 2025-2026: no channel closures found (only a Longview anchorage rule change and bridge-strike risk warnings).
- Cyber, 2025-2026: nothing found that stopped terminal operations.
  - The Port Houston internet outage (May 2025) lasted about 1 h 20 min.
  - The NC Ports cyber incident (Aug 2026) delayed gates; terminal and vessel operations continued.
  - The Port of Seattle cyberattack (Aug 2024) mainly hit the airport; no terminal stoppage was found.
- Strikes, 2025: no dockworker, pilot or tug strike at a listed port was found. The ILA-USMX deal of early 2025 averted a repeat of the 2024 strike.
  - The Los Angeles-Long Beach port watchmen strike threat came in Nov 2026, after the window. It was later resolved by ratification (K+N listing).
- Houston fog, 2024: Moran snapshots for 9-10 Dec and 27-31 Dec 2024 show Houston OPEN, although Sabine and Lake Charles were fog-bound then. No 2024 multi-day Houston fog closure was found; Houston was not checked day by day.
- Houston, 28 Jan 2025 fog: all traffic suspended at 0730 and outbound reopened at 0800 the same day, so a short event. A Galveston closure at 0915 that day was also short.

## 4. Events considered and rejected

**Too short, under about a day**
- Sandy Hook pilot suspension, NY-NJ, 11-12 Dec 2024 (18:49 to 07:45, about 13 h).
- Corpus Christi channel closed on 1 Jul 2026 for a vehicle in the water. The same-day reopening was expected but not confirmed.
- Corpus Christi closed on 16 Dec 2025 for a search-and-rescue safety zone at the Aransas Pass entrance (MSIB 109-25). Open on 15 and 17 Dec.
- ONE Henry Hudson container-ship fire at Yusen Terminal, Port of Los Angeles, from about 18:38 PST on 21 Nov 2025:
  - Four of the port's seven container terminals halted on the evening of 21 Nov.
  - Operations resumed on the morning of 22 Nov, once the ship had been moved offshore (Port of LA via Bloomberg/gCaptain).
  - Yusen Terminal's own operations resumed on about 26 Nov, which is a single-terminal effect.
  - Not added, because the port-wide halt lasted about 12-15 h.
- Cuyahoga River Sunnanvik grounding, Cleveland, 20 Jun 2025 (about 5 h).
- Columbia River bar "Red" status on 7 Jan 2026: about one day, duration unclear, and bar closures only stop some traffic.
- Sabine-Neches closures below the threshold:
  - 2026: 9 Feb (one-way only); 15 Feb (25 min); 15-16 Mar gale (12.5 h); 1-2 May fronts (13 h); several 5-12 h fog closures in January.
  - 2025: 14-15 Feb (18.5 h, kept out as an isolated single closure); 13-15 Mar (17 h plus about 8.5 h; the log's second resumption is mistyped as "Mar 5th"); 5-6 Apr (12.5 h).
  - 2024: 12 Jan; 2 Feb (sunken vehicle, 7 h); 10-11 Feb (the log has a mistyped resumption time); 8 Mar (16 h); 14-15 Mar (about 22 h over two closures); 21-22 Mar (18 h, wind); 9-10 Apr (14 h); 18 May; 17 Oct (dredge pipeline, 6 h); 25 Oct; Nov fog mornings.
- Lake Charles pilot suspensions below the threshold:
  - 2024: 23-27 Jan nightly fog (about 29.5 h, longest 9.3 h); 9-11 Feb; 27-29 Apr; 17-20 Jun nightly (about 24.5 h during Alberto, longest 9.5 h; mentioned in the Alberto evidence only); 3-5 Nov; 9-10 Nov (Rafael, 4.5 h); 17-21 Nov; 15-18 Dec.
  - 2025: 5-6 Jan; 9-11 Jan; 25-27 Feb (about 22 h); 13-15 Mar; 30 Apr-1 May; 6-7 May; 12-15 Dec.
  - 2026: 5-9 Jan (four nights, about 35 h, longest 10.5 h) and 21-23 Jan (two nights, about 21 h). Both were part of combined Sabine and Lake Charles events until the December 2026 audit removed Lake Charles from them. Also 26-27 Feb; 28 Feb-1 Mar; 4-5 Mar; 15-16 Mar; 16-17 May. Various single nights in every year.
  - Two log entries have no logged resumption and were not used: 18 Jan 2024 (1730) and 28 Oct 2025 (2200).
- Houston: closures on 27 Feb 2026 (reopened 1450) and before 0935 on 3 Mar 2026, with incomplete times. A 12 Dec 2025 outbound reopening at 0915 was not examined further. None of these was added.
- Freeport, Dec 2025 fog: Moran's Freeport updates show it CLOSED on 21, 23 and 24 Dec and OPEN on 20, 22, 25, 26 and 27 Dec, with no times. The closures cannot be shown to meet the threshold, so Freeport was removed from the Galveston/Texas City event in the December 2026 audit.
- Galveston/Texas City and Freeport, 4-5 Mar 2026 fog: one closure each, from 1800 CST (Galveston/Texas City) and 1900 CST (Freeport) on 4 Mar, both listed OPEN in the 5 Mar update, which was posted after 1100 that day. That is at most about 17 h, below the threshold, so both were removed from the Houston event in the December 2026 audit.

**No closure, or no effect on vessel or cargo operations**
- Mississippi River collision of PAC DUBHE and AFRICAN BUZZARD at MM 124.5, 23 Mar 2026: the river stayed open with a speed restriction.
- Pelican Island Causeway allision, Galveston, 15 May 2024: it closed the Gulf Intracoastal Waterway (barge traffic), not a deep-draft channel.
- Hudson River ice (Jan-Feb 2026): ports stayed open with icebreaking.
- Chesapeake Bay ice (Feb 2026): icebreaking only; no restrictions found.
- Hurricane Rafael (Nov 2024): Key West reached only X-RAY and Tampa WHISKEY, and Freeport stayed open.
- TS Hone (Aug 2024): Hilo at WHISKEY only.
- Winter Storm Enzo (Jan 2025): Norfolk and Wilmington NC had truck-gate closures only.
- Winter Storm Fern (Jan 2026):
  - Norfolk had truck-gate closures only; vessel operations continued.
  - Savannah, Charleston and Jacksonville ran limited but continued operations.
  - K+N said Boston and Norfolk were "closed 26 Jan" without detail, so they were not added.
  - Lower Delaware Bay was at a modified WHISKEY on 26 Jan.
  - A separate storm around 31 Jan-1 Feb restricted Savannah and Charleston (K+N, vague).
- February 2026 blizzard: some Boston and Philadelphia terminals closed, but no dates were given. Crowley's Eddystone and Gloucester terminals closed on 23 Feb but are not listed ports.
- Port of Green Bay diversions to Menominee (Apr-May 2026): a cargo shift, not a Menominee disruption.
- Duluth-Superior 2025 traffic decline: not a discrete event.

**Outside the window**
- Hurricane Isaias, landfall 9 Oct 2026; ZULU at Mobile and Pensacola.
- November 2026 New Orleans tanker-cruise ship collision.
- November 2026 Los Angeles-Long Beach port watchmen strike threat.
- ONE Henry Hudson cargo-recovery operations ran into Jan 2026. These were not a disruption and the fire itself was rejected as short. (An earlier working note wrongly called this event "outside the window"; the fire on 21 Nov 2025 is inside it.)

**Not listed ports**
- Canadian lockouts at Montreal and Vancouver BC (Nov 2024).
- Skagway ferry terminal (Aug 2026).
- Soo Locks and St. Marys River incidents.
- Port Isabel's Long Island Swing Bridge (Jun 2024).

**Insufficient sourcing (no opened URL)**
- Hurricane Francine at Brownsville (10-11 Sep 2024).
- Hurricane Helene at Wilmington NC: the river closed at 0300 on 27 Sep 2024, reopening unknown.

**Corrections made during the work**
- An earlier note said Houston saw no inbound suspension for Francine (Sep 2024). That was wrong: Moran and Argus show inbound boardings suspended from 1400 on 9 Sep and all traffic closed from 1 pm ET on 10 Sep. The event "Hurricane Francine (Houston Ship Channel)" was added.
- The combined Francine Port Arthur/Lake Charles event was split, because Lake Charles pilots resumed only at 1000 on 12 Sep.
- Winter Storm Enzo at Lake Charles was corrected to 20 Jan 1800 CST through 23 Jan 1000 CST (UTC 21-23 Jan), using the pilot log.
- The Feb 2025 Sabine and Lake Charles fog events were re-dated from the logs to start on 3 Feb.
- The March 2026 Houston fog event was re-dated from 4-5 Mar to 5-6 Mar UTC: Houston closed at 1912 CST on 4 Mar, which is 01:12 UTC on 5 Mar.
- The Apr 2025 Mississippi collision: Professional Mariner's 1 May reopening date conflicts with the USCG MSIB. gCaptain's "Monday afternoon 28 Apr" was used.
- Corrections made after the December 2026 audit are listed in section 7.

## 5. Ports or dates that could not be pinned down

**Tropical cyclones**
- Port Lavaca: reopening after Beryl (Jul 2024; not in the 8 Jul Corpus Christi COTP reopening list) and status during Arthur (Jun 2026).
- Wilmington, NC: reopening after Debby (Aug 2024); Helene closure on 27 Sep 2024 not added.
- Palm Beach: exact ZULU and reopening times for Milton (Oct 2024). Tropical Shipping expected vessels back late on 10 Oct, but Inchcape still listed the port closed on 11 Oct, which is used as the end.
- Key West: no times for the Helene (Sep 2024) or Milton (Oct 2024) closures, so local dates are used. The Helene start is now documented (FreightWaves, 26 Sep).
- Fernandina: reopening after Milton (Oct 2024). Inchcape still listed it closed on 11 Oct, so it may have reopened after the event's 11 Oct end.
- Brunswick: the Milton terminal stoppage (9-10 Oct 2024) may have displaced few calls; GPA said no vessels were planned to arrive before Friday 11 Oct.
- Galveston: end of the Oct 2025 Pier 32 channel closure (estimated 30 Oct).
- Freeport (US-FL): reopening time after Francine. It is OPEN in the 12 Sep 2024 update with no time, so the Freeport event ends 11 Sep, the last day it is shown closed.
- Port Fourchon: the time vessel traffic stopped for Francine on 10 Sep 2024. A mandatory evacuation was announced that evening; if traffic stopped only then, 10 Sep would fail the boundary rule.
- Sector Mobile ports: the YANKEE time (1700 CDT 10 Sep 2024) that moved the Francine start to 11 Sep comes from a search snippet.
- LOOP (United States - Offshore Oil Terminal 1): start of the Francine suspension (11 Sep 2024 from an opened Reuters report and snippets; another Reuters report says Tuesday 10 Sep).
- Baton Rouge and South Louisiana: Enzo resumption (Jan 2025), inferred as 24 Jan because the NOBRA pilots were still unable to access their route on 23 Jan. If they resumed before 00:00 CST on 24 Jan, the boundary rule would make the end 23 Jan.
- Mobile: start of the Bertha pilot suspension (Jul 2026). The only opened source says "according to media" that pilots suspended operations until further notice around 21-22 Jul. The resumption (08:30 CDT 23 Jul) comes from a search snippet of a GAC report.
- Honolulu Harbor and Kalaeloa/Barbers Point: start of the Lowell restrictions. No source gives their status on 6-7 Sep 2026, so both events start on 8 Sep, the first documented day. Honolulu's reopening is now documented (9:30 a.m. HST 9 Sep, HDOT). Kalaeloa reopened at an unknown time before 5 p.m. HST on 8 Sep.
- Hilo: reopening after Nolo (Sep 2026; 27 Sep estimated).

**Fog and winter weather**
- Houston: start of the inbound closure on 12-13 Feb 2026 (13 Feb is used), start of the closure on 19 Feb 2026 (morning and evening), and start of the second closure on 5-6 Mar 2026. If that second closure lasted under about 8 h, Houston's own March 2026 series would total under 24 h.
- Galveston/Texas City: end of the 19-21 Feb 2026 fog closure (still shown closed on 21 Feb, open on 23 Feb).
- Freeport: the Dec 2025 days have now been checked one by one (section 4). Moran's Freeport snapshots give no closure times for Dec 2025 or Mar 2026.
- Baltimore: reopening after Fern (Jan 2026; 27 Jan estimated).
- Fairless Hills: end of the Delaware River ice restrictions above the Tacony-Palmyra Bridge (16 Feb 2026, from the USCG incident review).

**Other**
- Brownsville (US-PA): date the 12-ft draft limit was lifted after the July 2025 capsizing (end set to the 17 Jul salvage date).
- New York-New Jersey: the Oct 2025 nor'easter pilotage suspension (12-14 Oct) comes from cruise-industry reporting only; no USCG or Sandy Hook Pilots notice was found.
- Stockton and Oakland: duration of the Jul 2026 ILWU sympathy walkout.
- Green Bay: reopening reported as Thursday 14 May (Spectrum News) and as 15 May (Seaway Review); 15 May is used.
- Lake Charles: resumption after the suspension starting 2130 CST on 30 Dec 2024 is not in the 2024 log, so 31 Dec is used as the end.

## 6. Coverage caveats for scoring

**Uneven coverage of short weather closures.** Complete pilot logs were found only for the Sabine-Neches Waterway (2024, Jan-May 2025, Nov-Dec 2025 and 2026 to 2 Sep) and Lake Charles (2024-2026). Those ports therefore have many fog and wind closures in the table. Houston, Galveston, Texas City, Freeport and Corpus Christi were checked only on selected dates, using Moran snapshots around known storm and fog episodes. The Lower Mississippi, Mobile, Tampa, the East Coast and the West Coast have no such logs, so their short fog or wind closures are probably under-represented.

A detector scored at those other ports may find real but unlabeled closures, especially Houston-Galveston fog in Jan-Mar of each year. Consider restricting fog and wind scoring to Sabine-Neches and Lake Charles, or treating unlabeled detections at the other Gulf ports as uncertain rather than false.

**Gaps in the Sabine log.** The Apr-Nov 2025 Sabine monthly closure spreadsheets were not downloaded. Sabine closures from about 6 May to 20 Nov 2025 are therefore not covered, although the Lake Charles 2025 log shows no suspensions between 7 May and 28 Oct 2025.

**Moran snapshots.** Moran "Current Status" lines are snapshots taken when each daily update was posted. A closure and reopening between two updates can be missed, and a stale status line can persist for a day.

**Interior days under 6 hours.** The boundary rule tests only the first and last day of an event. Four events keep an interior day with under 6 h of restriction:
- Lake Charles, 27 Oct 2024 (5.7 h).
- Sabine-Neches, 27 Dec 2024 (4.7 h).
- Lake Charles, 13 Feb 2026 (5.7 h).
- Sabine-Neches, 8 Jan 2026 (open all day).

A daily detector may reasonably score these days as normal.

**Ports removed from bundled events.** The December 2026 audit removed ports that had real fog closures falling below the threshold, or lacking times: Freeport (Dec 2025 and 4-5 Mar 2026), Galveston/Texas City (4-5 Mar 2026) and Lake Charles (5-9 and 21-23 Jan 2026). Detections at those ports on those days should be treated as uncertain rather than false.

**Least certain events**, all marked low confidence (12 events):
- Tropical Storm Bertha (Mobile pilots suspended): start unknown; the resumption time comes from a snippet.
- October 2025 nor'easter (New York-New Jersey pilotage suspended): cruise press only.
- Hurricane Lowell (Kalaeloa Barbers Point): one day; the start is undocumented.
- Others:
  - Hurricane Nolo (Hilo): end estimated.
  - Galveston Pier 32 (Oct 2025): reopening time unknown.
  - LOOP during Francine: the start may be 10 Sep.
  - Enzo at Baton Rouge/South Louisiana: end inferred.
  - Debby at Wilmington NC.
  - Helene at Key West.
  - Milton at Palm Beach, Key West and Brunswick.
- Hurricane Lowell (Honolulu Harbor) and the Sabine dredge and vehicle closures (Sep 2024) were raised to medium in the December 2026 audit (section 7).

## 7. Corrections after the December 2026 audit

**Background**
- The December 2026 audit sampled 20 events: 14 were supported, 6 partly supported, and none had time-zone or port-name errors.
- It found three problems:
  - Bundled ports had inherited the lead port's dates or severity.
  - Some severities and end dates were wrong.
  - Some events started or ended on days that were restricted for only minutes.
- Each fix below was made after re-opening the cited sources or finding better ones.

**How to read this section**
- Event names are current; where a name changed, the former name is given.
- Dates are UTC.
- Sources are named briefly. The URLs are in each event's `sources`.
- Net effect: 107 events became 112 through five splits, and 46 of the original 107 changed in some field.

**a. Bundled ports split or removed**
- Hurricane Francine (Galveston, Texas City and Freeport), 9-12 Sep 2024, was split:
  - "Hurricane Francine (Galveston and Texas City)": 10-12 Sep, full closure. Galveston opened at 0430 CDT 12 Sep. Source: Moran Houston updates 9-12 Sep.
  - "Hurricane Francine (Freeport)": 10-11 Sep, full closure. Freeport's own updates show it closed on 10-11 Sep and OPEN on 12 Sep with no time, so nothing supports 12 Sep. Source: Moran Freeport updates 9-12 Sep.
  - Both now start 10 Sep, not 9 Sep: inbound traffic closed at 19:00 UTC 9 Sep (boundary rule).
- December 2025 dense fog closure (Galveston and Texas City), formerly "(Galveston, Texas City and Freeport)":
  - Freeport removed. It was CLOSED on 21, 23 and 24 Dec and OPEN on 20, 22, 25, 26 and 27 Dec, with no times, so its closures cannot be shown to meet the threshold.
  - Start 20 -> 21 Dec: Galveston closed at 23:30 UTC 20 Dec, 30 min of that day (boundary rule). Full closure kept.
  - Sources: Moran Freeport and Houston updates 20-27 Dec.
- March 2026 dense fog closures (Houston Ship Channel), formerly "March 2026 dense fog closure (Houston-Galveston-Freeport)":
  - Galveston, Texas City and Freeport removed; Houston's dates (5-6 Mar) are unchanged.
  - All three were OPEN in the 5 and 6 Mar updates. Each had one closure of at most about 17 h, below the threshold, and there was no evidence for them on 6 Mar.
  - Source: Moran Houston and Freeport updates 4-6 Mar.
- January 2026 dense fog closures (Sabine-Neches Waterway, 6-10 Jan), formerly "(Sabine-Neches Waterway and Lake Charles, 6-10 Jan)":
  - Lake Charles removed; the Sabine dates are unchanged.
  - Lake Charles's last suspension ended at 11:00 UTC 9 Jan, so its end was a day late. Its own series (four nights, about 35 h, longest 10.5 h) is below the threshold, like the rejected 2024 Lake Charles series.
  - The evidence now records that the channel was open on 8 Jan.
  - Sources: Lake Charles pilot log (Moran Lake Charles 2 Sep 2026); Moran Sabine updates of 8 and 9 Jan.
- January 2026 dense fog closures (Sabine-Neches Waterway, 22-23 Jan), formerly "(Sabine-Neches Waterway and Lake Charles, 22-23 Jan)": Lake Charles removed. Its series (about 21 h over two nights) was already listed in section 4 as below the threshold. Source: the same log.
- February 2025 dense fog closures (Houston-Galveston), 3-11 Feb, was split because Galveston/Texas City was open on 3 Feb:
  - "February 2025 dense fog closures (Houston Ship Channel)": 3-11 Feb, partial restriction, medium.
  - "February 2025 dense fog closures (Galveston and Texas City)": 4-11 Feb, partial restriction, medium.
  - Sources: Moran Houston updates 3-12 Feb; MNI 4 and 11 Feb; Argus.
- February 2026 dense fog closures (Houston-Galveston, 12-14 Feb) was split:
  - "February 2026 dense fog closures (Galveston and Texas City, 12-14 Feb)": 12-14 Feb.
  - "February 2026 dense fog closures (Houston Ship Channel, 13-14 Feb)": 13-14 Feb. Houston was open in the 12 Feb update, and its closure start is not given.
  - Source: Moran Houston updates 11-17 Feb.
- Tropical Storm Bertha (Lake Charles and Sabine-Neches Waterway), 23-24 Jul 2026, was split:
  - "Tropical Storm Bertha (Lake Charles pilots suspended)": 23 Jul only. Pilots resumed at 05:45 UTC 24 Jul, which is 5.75 h of 24 Jul (boundary rule).
  - "Tropical Storm Bertha (Sabine-Neches Waterway)": 23-24 Jul. The channel reopened at 08:00 UTC 24 Jul.
  - Sources: Lake Charles and Sabine pilot logs; Moran Sabine 24 Jul.
- Hurricane Milton (Brunswick and Key West), 10-11 Oct 2024, partial restriction, was split:
  - "Hurricane Milton (Key West)": 9-10 Oct, full closure, low. The port was closed by 9 Oct and reopened on 10 Oct. Sources: CBS Miami 9 Oct; Florida Ports Council list via DredgeWire; FreightWaves 10 Oct; USCG release via WorkBoat; Inchcape.
  - "Hurricane Milton (Brunswick)": 9-10 Oct, partial restriction (terminal only), low. GPA reported no vessel operations at Colonel's Island on Wednesday 9 and Thursday 10 Oct (local days, which convert to 9-10 Oct UTC). Source: GPA Milton updates.
- Checked port by port; dates and severity unchanged, evidence improved:
  - Hurricane Beryl (Houston-Galveston COTP zone): each port's 0800 7 Jul inbound closure and 9 Jul status added. Sources: Moran Houston and Freeport updates 7-9 Jul 2024 (added).
  - Winter Storm Enzo (Houston-Galveston and Freeport): each port's own closing time on 20 Jan CST (Houston 1805, Galveston/Texas City 2300, Freeport 1730) replaces a single "just before midnight" pilot time. Sources: Moran Houston and Freeport updates 21-22 Jan 2025 (added).

**b. Severity, start and end corrections**
- December 2025 dense fog closure (Sabine-Neches Waterway): full closure -> partial restriction, and start 20 -> 21 Dec.
  - The waterway was open 1230-2330 CST 23 Dec (20 ships sailed) and 1130-1650 CST 24 Dec.
  - The closure began at 23:50 UTC 20 Dec, only 10 min of that day (boundary rule).
  - Sources: Moran Sabine updates 23-26 Dec 2025; Sabine closure log.
- Hurricane Lowell (Honolulu Harbor): 7-10 Sep -> 8-9 Sep 2026; partial restriction -> full closure; confidence low -> medium.
  - HDOT 9 Sep: the Captain of the Port reopened the harbor at 9:30 a.m. HST 9 Sep.
  - HDOT 8 Sep: the harbor was still closed, and only a partial opening for vessels over 200 GT was being studied, so there were no deep-draft movements.
  - No source covers 6-7 Sep. The old 10 Sep end rested on a forecast of buoy restoration. The USCG release of 17 Sep gives no date; it says only that removing a buoy let the harbor reopen to deep-draft ships.
  - Sources: HDOT 8 and 9 Sep; HI-EMA/Governor 8 Sep; Maui Now; Big Island Now (Young Brothers); Hawaii News Now; Kauai Now.
- Hurricane Lowell (Kalaeloa Barbers Point): 7-9 Sep -> 8 Sep only; still partial restriction, low.
  - No source covers 7 Sep.
  - HDOT: reopened before 5 p.m. HST 8 Sep, so 9 Sep UTC had under 3 h (boundary rule).
  - Sources: HDOT 8 Sep; HI-EMA 8 Sep.
- Galveston Channel closed after vessel strikes Pier 32: full closure -> partial restriction; dates unchanged.
  - Only the reach from Gulf Copper to the Pelican Island Bridge was closed. Moran listed Galveston/Texas City open, and cruise embarkation moved to Pier 10.
  - Sources: ABC13; gCaptain; Cruise Hive (two reports); NOAA IncidentNews; Moran 29 Oct 2025.
- ILA East and Gulf Coast strike: end 3 -> 4 Oct 2024.
  - Ports restarted on Friday 4 Oct (Port Houston 1 p.m. CT, GPA 6 a.m. ET, NC Ports 8 a.m. ET), so at least 10 h of 4 Oct UTC passed without work.
  - The New York-New Jersey entry (1-4 Oct) is unchanged.
  - Sources: Retail Dive; AJC; Industrial Info; Maritime Executive.
- Tropical Storm Lala (Hawaii commercial ports): end 17 -> 16 Aug 2026. Ports reopened at 4 p.m. HST 16 Aug, which is 02:00 UTC 17 Aug, so 17 Aug had 2 h (boundary rule). Source: HDOT Lala updates.

**c. Low-confidence events**
- Dredge stuck in Sabine-Neches channel: confidence low -> medium, and start 6 -> 7 Sep 2024 (6 Sep had 4 h; boundary rule). A same-day Moran notice ("dredge stuck in channel between Texas Island and Mesquite Point") confirms the log. Source: Moran Sabine/Neches 6 Sep 2024.
- Vehicle in the water closes Sabine-Neches channel: confidence low -> medium. Source: Port Arthur News, 17 Sep 2024, which confirms the incident.
- Evidence and sources only; dates unchanged:
  - Tropical Storm Debby (Wilmington NC): YANKEE was set between about 12:00 and 21:00 UTC 7 Aug. Source: Moran notices of 7 Aug.
  - Hurricane Francine (LOOP): LOOP was closed on 11 Sep (Reuters via gCaptain); another Reuters report says Tuesday. Sources: gCaptain; OE Digital.
  - Hurricane Helene (Key West): the port was closed Thursday 26 Sep. Source: FreightWaves 26 Sep.
  - Hurricane Milton (Palm Beach): the port's own sources were added, and the end may be 10 Oct. Sources: Fresh Fruit Portal; DredgeWire; Tropical Shipping; WorkBoat.
  - Hurricane Milton (Jacksonville and Fernandina): Fernandina's own sources were added, and JAXPORT reopened on Friday morning 11 Oct. Sources: DredgeWire; WorkBoat; Moran 10 Oct.
  - Winter Storm Enzo (Baton Rouge and South Louisiana): the river had halted by 06:40 CST 21 Jan; NOBRA's resumption is still unknown. Source: Moran New Orleans updates 21 and 24 Jan.
  - October 2025 nor'easter (New York-New Jersey): the Sandy Hook Pilots expected the port to open at 11 a.m. 14 Oct. Sources: AOL; Cruise Hive.
  - Tropical Storm Bertha (Mobile): pilots resumed at 08:30 CDT 23 Jul (GAC, snippet only); WHISKEY was set on 21 Jul. Source: GAC via Hellenic Shipping News.
  - Hurricane Nolo (Hilo): the Young Brothers notice was re-read and an HDOT notice (search results only) added; the CPHC advisories now return 403. Source: HDOT Nolo notices page.

**d. Dates changed by the boundary-day rule alone** (hours restricted on the dropped day in brackets)
- Starts moved later:
  - January 2024 freeze (Sabine-Neches): 15 -> 16 Jan (2 h).
  - March 2024 dense fog closures (Sabine-Neches): 2 -> 3 Mar (0.5 h).
  - March 2024 dense fog nightly pilot suspensions (Lake Charles): 2 -> 3 Mar (1.5 h).
  - Hurricane Beryl (Lake Charles pilots suspended): 7 -> 8 Jul (2.25 h).
  - Hurricane Francine (Houston Ship Channel): 9 -> 10 Sep (5 h).
  - Hurricane Francine (Sector Mobile ports): 10 -> 11 Sep (2 h; the time comes from a snippet).
  - December 2024 dense fog pilot suspensions (Lake Charles, 9-11 Dec), formerly "(Lake Charles, 8-11 Dec)": 8 -> 9 Dec (4.5 h).
  - Winter Storm Enzo (Savannah and Charleston terminal closures): 21 -> 22 Jan 2025 (3 h).
  - Late February 2025 dense fog closures (Sabine-Neches): 24 -> 25 Feb (5.25 h).
  - Late March 2025 dense fog closures (Sabine-Neches): 28 -> 29 Mar (1.5 h).
  - W-Sapphire explosion closes Baltimore main shipping channel: 18 -> 19 Aug 2025 (1.5 h).
  - December 2025 dense fog closures (Houston Ship Channel): 20 -> 21 Dec (12 min).
  - February 2026 dense fog nightly pilot suspensions (Lake Charles, 11-15 Feb), formerly "(Lake Charles, 9-15 Feb)": 9 -> 11 Feb (4.9 h and 5.25 h).
  - February 2026 dense fog pilot suspensions (Lake Charles, 20-21 Feb), formerly "(Lake Charles, 19-21 Feb)": 19 -> 20 Feb (1.7 h).
- Ends moved earlier:
  - January 2024 storm (Lake Charles): 10 -> 9 Jan (10 min).
  - December 2025 dense fog nightly pilot suspensions (Lake Charles): 28 -> 27 Dec (4.5 h).
  - Winter Storm Fern (Lake Charles pilot suspensions): 27 -> 26 Jan 2026 (5.75 h).
- Both ends moved:
  - April 2025 high winds and rough seas (Lake Charles pilot suspensions): 2-7 Apr -> 3-6 Apr (2.75 h and 5.9 h).
- The rule also shaped several changes listed above: the dredge, both Francine splits, the Dec 2025 Galveston/Texas City and Sabine-Neches events, Bertha at Lake Charles, Lala, the ILA strike, Kalaeloa and Brunswick.
- Every other event whose evidence gives times already met the rule on both edge days. Events with only local dates were left as they were.

**e. Checked; no change**
- Hurricane Milton (Tampa Bay): the 12 Oct end is confirmed.
  - The USCG's 10 Oct reopening "with some restrictions" still barred vessels needing federal pilotage, including U.S. vessels over 1,600 GT.
  - The channels officially reopened on 12 Oct.
  - Sources: WorkBoat; Port Tampa Bay.
- February 2026 dense fog closures (Houston-Galveston, 19-21 Feb) and Tropical Storm Arthur (Houston Ship Channel and Galveston-Texas City): each port's own times confirm the dates.
- US tariff shock (Los Angeles-Long Beach import drop): left unchanged. No observed start or end dates were found.
