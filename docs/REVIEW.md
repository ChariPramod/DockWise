# The December 2026 review

After v3 was finished, reviewers who had not worked on it audited it: eight
separate Claude (Opus) sessions, each given one part of the code or the
documents and told to prove its findings against the real data. They are
independent of the author's working notes. They are not human reviewers, and
nobody outside the project has checked this work.

They reported 44 defects in the code, 28 wrong or misleading claims in the
documents, and errors in the table of port disruptions. All of the code defects
were fixed. The labels were then rebuilt for all 1,065 days, and the models and
experiments were rerun. Every current figure in the documents comes from that
rebuild. Figures from earlier builds are marked as such.

**What a reader should keep in mind.** The label rules changed after the first
held-out results had been seen, so the held-out dates are no longer a blind
test. The changes came from errors the reviewers could show directly (a ship
charged to a port 57 nm away when it lay 1.7 nm from another), not from the
scores. Some results got better and some got worse.

## What moved

| | Before | After | Write-up |
|---|---|---|---|
| Ships waiting on an average day, all ports | 309.0 | 270.5 | [EXP-01](experiments/EXP-01-label-validation.md) |
| Ships at berth on an average day, all ports | 558.8 | 423.9 | |
| Container ships waiting, against the official national count | +1.9 ships | +1.3 ships | |
| ... dates within 2 ships | 47% | 57% | |
| Forecast error below AR(1), later test windows | 0.8-1.2% from day 2 | 1.2-1.9% on days 2-11, 13 and 14; none on days 1 and 12 | [EXP-03](experiments/EXP-03-queue-forecast.md) |
| Forecast interval loss, later test windows | 13-15% better on most days | 9-14% better on days 1-5, 3-4% after | |
| Wait on arrival: gain over port history | 9.9-10.7% | 7.7-8.5% | [EXP-04](experiments/EXP-04-wait-time.md) |
| Remaining wait: gain over the life table | 5.0-5.2% | 2.9-3.3% | [EXP-08](experiments/EXP-08-remaining-wait.md) |
| ... of which from queue position | 1.7-1.8% | under 0.1% | |
| Disruptions caught: detectors, threshold | 27.0%, 43.5% (p = 0.002) | 31.2%, 44.0% (p = 0.029) | [EXP-05](experiments/EXP-05-anomalies.md) |
| Number check: invented sentence caught | 93.7% | 99.7% | [EXP-07](experiments/EXP-07-nlp.md) |

Each model still passes its gate, and the plain threshold is still what is
served for unusual days. Two conclusions were withdrawn: that a ship's place in
the queue helps to predict its remaining wait, and that the detectors clearly
lose to the threshold (at an equal number of alerts the two are level, p = 0.56).

## Findings and fixes

Severity is the reviewer's. All of these are fixed in the code, and most fixes
came with a test for the case that was wrong.

### Labels

| # | Severity | What was wrong | Fix |
|---|---|---|---|
| A1 | High | Ships at berth were shared out by the rule meant for waiting ships. On the build before the review, 6.9% of berth hours went to a busier neighbour, and Vancouver, Washington, had none | A berth belongs to the nearest port |
| A2 | High | Foreign waters were cut out only near Seattle. On the build before the review, 83% of the waiting hours at San Diego were off Mexico, and 99% of those at Erie were in Canada | Country outlines, and 98 foreign ports that compete for ships |
| A3 | Medium | Supply boats and dredges that report themselves as cargo ships were counted. With them, Fourchon had more berth arrivals than any other port | Craft known to be under 100 m are left out, and a ship waiting over 30 days is idle, not queueing |
| A4 | Low | Arrival and departure counts on the first and last day of a run of data were partial but stored as complete | Stored as missing |
| A5 | Low | Seven ports that the archive does not cover (five in Alaska, Hilo, and Sydney, Nova Scotia) showed no ships, or almost none | Marked as not covered: no figures, not zeros |
| A6 | Low | The test for hours with little data counted ships at sea | It counts ships near ports |
| A7 | Low | The coast totals compared with the official ones included a Canadian port, and the ports summed were not those documented | US ports only, and the documentation corrected |
| A8 | Low | The 1% cap on wrong container tags was applied to a rounded value | Applied to the exact value |

### Models

| # | Severity | What was wrong | Fix |
|---|---|---|---|
| B1 | High | Remaining wait: a ship was missing from its own queue count only in the interval in which its wait ended, which gave the answer away | It always counts itself |
| B2 | Medium-high | Confidence intervals treated neighbouring days as independent, and were up to 2.4 times too narrow | Blocks of 28 days are resampled |
| B3 | Medium | The choice of forecast method "made in advance" had seen some target days inside the period it was scored on | It uses only days before that period |
| B4 | Medium | Ships were given a chance of a berth however long they had waited, one after 19,518 hours | No chance beyond the 14 days that the training covers |
| B5 | Medium | "Within 24 hours" counted a berth at exactly 24 hours in the outcome but not in the prediction | The same event in both |
| B6 | Low-medium | The accuracy shown for a forecast was that of the model, even where a simple rule is served | The accuracy of what is served, on later windows |
| B7 | Low | Interval bounds could cross the median, or miss a zero by a rounding error | Clamped |
| B8 | Low | Ports to model were chosen on the whole period, tests included | Chosen on 2024 alone |
| B9 | Low | Weekly scores in the v2 comparison assumed a 7-day horizon whatever was asked for | The first 7 days are scored, and shorter forecasts are refused |
| B10 | Low | Alerts were counted per detector and per restart, which inflated their number | Counted in episodes |
| B11 | Low | The detectors were blind for 56 days at the start, not 28 | Missing days are skipped |
| B12 | Low | An alert that needs two days was dated and timed from the first | Timed from the day it can be raised |
| B13 | Low | Calls with no known port on arrival took it from the later berth | Left out (604 calls) |
| B14 | Low | The description of the forecast gate was that of an older one | Rewritten |

### API and advisor

| # | Severity | What was wrong | Fix |
|---|---|---|---|
| C1 | High | The number check let wrong numbers through: hours as days, 0.4 ships as "40 ships", a longitude as a ship count, and "400h" was not checked at all | A number with a unit must match a field of that unit; one without can match any field except a coordinate |
| C2 | High | Publishing "as of" a past day included forecasts, alerts and official counts from later | Everything is cut at that day, or left out with a reason. Only the model cards are copied whole, with the last day each model was trained on |
| C3 | Medium | "Is Busan busy?" after a question on Savannah got Savannah's answer | Places that are not covered are named as such |
| C4 | Medium | Generic words matched ports: "harbor" gave Burns Harbor, "texas" Texas City | Loose matching removed |
| C5 | Medium | Questions about an area were answered for its first port only | Answered for every port |
| C6 | Medium | Clearing out old snapshots could delete the one just published | The current one is never deleted |
| C7 | Low-medium | Ports that are not monitored got a status and a wait estimate | They get none, with a reason |
| C8 | Low-medium | Text inside data could pass as evidence for a number | Only numeric fields count |
| C9 | Low | Extreme dates caused a server error | Refused with a message |
| C10 | Low | "Days with a ship waiting" counted days averaging at least one | Counts days with a ship waiting at some hour |
| C11 | Low | An error message showed a file path | Logged only |

### Web pages

| # | Severity | What was wrong | Fix |
|---|---|---|---|
| D1 | High | The Alerts date filter dropped periods already running on the chosen day, and then said that the port had been quiet | Kept, with their end dates |
| D2 | Medium | Removing a port on the Compare page could leave its name on another port's figures | Names come from the data shown |
| D3 | Medium | Flagged periods were shown as single days, with the peak's figure under the first date | Start, end and peak dates are shown |
| D4 | Medium | The wait estimate was said to be for the data date; it is for the day after | Dated correctly everywhere |
| D5 | Low | Changing the port filter showed the old port's alerts under the new title | Cleared at once |
| D6 | Low-medium | An answer that arrived after leaving the Advisor page was lost | Kept in its chat |
| D7 | Low | A port with no estimates claimed to have some | Same rule as C7 |
| D8 | Low | The accuracy panel led with the model that was not served | Same fix as B6 |
| D9 | Low | A caption said "sampled days only" for periods with every day | Shown only when true |
| D10 | Low | A missing ship list looked like a port with no ships | It says that the list is missing |
| D11 | Low | Some types did not match the API | Corrected and covered by the live contract test |

### The disruption table

Several entries joined ports that had closed on different days and gave them all
the first port's dates and severity. Each port now stands on its own sources: 107
events became 112, and 46 of the original 107 changed. A first or last day counts
only if at least 6 hours of it were affected. Every change is listed in section
7 of the [notes](../src/dockwise/models/data/port_disruptions_notes.md).

### Found while rebuilding

Reading real answers after the rebuild, and checking the documents again, turned
up more:

* "2031 past calls" was read as a year, so the number check skipped it.
* 51 of the 268 ships waiting on the data date had no waiting time, no chance and
  no reason. Most were waiting again after a berth, which the model does not
  cover. Every ship now has its waiting time and a reason.
* Three monitored ports that the models do not cover were said to have too few
  ship calls. The AIS data holds 161, 412 and 622 calls at them since January
  2024.
* A question with no ship length got the estimate for a 280 m ship. It now gets
  one for a typical ship, 200 m, and says so.
* The comparison with v2 had scored the version in v2's own backtest and called it
  "deployed". v2's API returned a better forecast, which ties with the best simple
  rule. Its page showed a score built from a worse one, with an error 11% above that
  rule's. All the versions are now scored, and none beats the rule
  ([EXP-02](experiments/EXP-02-v2-vs-baselines.md#a-correction)).
* A ship that had moved to another port's anchorage in the last hours was shown
  with its older wait.
* The message of commit `4aff99c` describes fix B1 the wrong way round. The code
  and this page are right.

## Still open

* **No blind test is left for the counts.** New official counts, published after
  this build, would be one.
* **The case for the threshold over the detectors is weak.** It rests on 36 pairs
  that only one of the two caught.
* **Ships anchored near a dock.** A ship lying still within 500 m of a dock counts
  as at berth even when it reports being at anchor, unless it is inside a charted
  anchorage. On the 131 comparison dates that is about 9 of the 427 ships at
  berth on an average day, most of them on the lower Mississippi
  ([EXP-06](experiments/EXP-06-label-sensitivity.md#caveats)).
* **The number check is weakest on forecasts**, where a changed number often
  equals another real one in the same answer ([EXP-07](experiments/EXP-07-nlp.md)).
* **No language model has been tested.** All results are for the template answers.
