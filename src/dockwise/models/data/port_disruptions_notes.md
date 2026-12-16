# Notes for port_disruptions.json: US seaport disruptions, 1 Jan 2024 to 30 Sep 2026

The table has 107 events. 51 are in 2024 (weather 43, closure 3, infrastructure 2, strike 2, cyber 1). 26 are in 2025 (weather 20, closure 5, demand 1). 30 are in 2026 (weather 29, strike 1).

All dates come from sources that do not use AIS. No IMF PortWatch, MarineTraffic, Kpler or Global Fishing Watch product was used for any date. PortWatch was not consulted. Some trade-press articles cite AIS or "vessel monitoring data" (for example LSEG or MarineTraffic). Those statements were ignored for dates; only port, pilot, USCG or company statements in those articles were used.

## 1. Conventions

**Dates**
- `start` is the UTC calendar day on which the restriction took effect. `end` is the UTC day containing the reopening time, inclusive. Where only a local date is known, the local date is used.
- Most evidence texts give the local times and the UTC conversion. US Central is UTC-6 (CST) and UTC-5 (CDT). DST ran 10 Mar-3 Nov 2024, 9 Mar-2 Nov 2025 and from 8 Mar 2026. Hawaii is UTC-10.
- An evening closure in the US often begins on the next UTC day. Some events therefore start or end on a UTC day that was restricted for only minutes; the evidence says so (for example the Dec 2025 Sabine fog closure started at 23:50 UTC on 20 Dec).

**Tropical cyclones**
- Port-condition dates are used: from ZULU, or YANKEE with inbound traffic closed, until the port reopened, even if it reopened with restrictions.
- Where the port condition never reached YANKEE but pilots stopped boarding, the pilot suspension counts as a de facto closure. Examples are Arthur, Bertha and Edouard in 2026, and Alberto in 2024.

**Splitting events**
- Events are split by COTP zone, waterway or pilot group whenever ports in one storm reopened on different days.
- Sabine-Neches events always list Port Arthur, Beaumont and Sabine Pass, which share the Sabine Pilots and one channel.
- Lake Charles pilot suspensions list Lake Charles and Calcasieu Pass LNG Terminal. The LNG terminal sits on the Calcasieu Ship Channel and is served by the same pilots; its berth appears in the Lake Charles agent's draft list.

**Severity**
- "full closure": no deep-draft movements (port ZULU, or pilots suspended continuously).
- "partial restriction": intermittent closures with openings between them, one-way or inbound-only traffic, night-only suspensions, terminal-only closures, or draft limits.

**Inclusion threshold for fog and wind closures** (these have no named storm)
- Included: a continuous closure of about 18 h or more, or a multi-day series totalling at least 24 h that contains at least one long suspension, or a run of five or more consecutive nights.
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
  - 2026: 21-23 Jan (included as part of the combined Sabine and Lake Charles event); 26-27 Feb; 28 Feb-1 Mar; 4-5 Mar; 15-16 Mar; 16-17 May. Various single nights in every year.
  - Two log entries have no logged resumption and were not used: 18 Jan 2024 (1730) and 28 Oct 2025 (2200).
- Houston: closures on 27 Feb 2026 (reopened 1450) and before 0935 on 3 Mar 2026, with incomplete times. A 12 Dec 2025 outbound reopening at 0915 was not examined further. None of these was added.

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

## 5. Ports or dates that could not be pinned down

**Tropical cyclones**
- Port Lavaca: reopening after Beryl (Jul 2024; not in the 8 Jul Corpus Christi COTP reopening list) and status during Arthur (Jun 2026).
- Wilmington, NC: reopening after Debby (Aug 2024); Helene closure on 27 Sep 2024 not added.
- Palm Beach: exact ZULU and reopening times for Milton (Oct 2024).
- Key West: start of the Helene closure (Sep 2024).
- Galveston: end of the Oct 2025 Pier 32 channel closure (estimated 30 Oct).
- Freeport (US-FL): reopening time after Francine (OPEN in the 12 Sep 2024 update; possibly late 11 Sep).
- LOOP (United States - Offshore Oil Terminal 1): start of the Francine suspension (11 Sep 2024 from snippets; possibly 10 Sep).
- Baton Rouge and South Louisiana: Enzo resumption (Jan 2025), inferred as 24 Jan because the NOBRA pilots were still unable to access their route on 23 Jan.
- Mobile: start and end of the Bertha pilot suspension (Jul 2026). The only source says "according to media" that pilots suspended operations until further notice around 21-22 Jul.
- Honolulu Harbor and Kalaeloa/Barbers Point: start of the Lowell restrictions (7 Sep 2026 estimated) and the date Honolulu reopened to deep-draft ships (between 10 and about 17 Sep 2026).
- Hilo: reopening after Nolo (Sep 2026; 27 Sep estimated).

**Fog and winter weather**
- Houston: start of the inbound closure on 12-13 Feb 2026, start of the closure on 19 Feb 2026 (morning and evening), and start of the second closure on 5-6 Mar 2026.
- Galveston/Texas City: end of the 19-21 Feb 2026 fog closure (still shown closed on 21 Feb, open on 23 Feb).
- Freeport: daily status on 22-23 and 25-26 Dec 2025 not checked; times for the March 2026 fog closure (Engine only).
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

**Least certain events**, all marked low confidence:
- Tropical Storm Bertha (Mobile pilots suspended): duration unknown.
- October 2025 nor'easter (New York-New Jersey pilotage suspended): cruise press only.
- Hurricane Lowell (Honolulu Harbor): the end could be off by up to about a week.
- Others: Hurricane Nolo (Hilo); Galveston Pier 32 (Oct 2025); LOOP during Francine; the Sabine dredge and vehicle closures (Sep 2024); Enzo at Baton Rouge/South Louisiana; and the Helene, Milton and Debby entries for Key West, Palm Beach and Wilmington NC.
