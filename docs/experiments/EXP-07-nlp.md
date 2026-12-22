# EXP-07: the language components, on held-out questions

**Status:** done: four runs, two of them blind. Runs 1 and 3 were blind, on two
separate test sets. Run 2 repeated run 1 after the error analysis, and run 4
repeated both sets after the December 2026 review had changed the code (sections
4 to 9). Quote run 3 for questions nobody tuned on, and run 4 for the number
check, which is not tuned on questions. **Code:** `src/dockwise/nlp/`,
`src/dockwise/advisor/`. **Command:** `uv run dockwise eval nlp --eval-dir DIR
--out DIR --note "..."`. **Raw reports:** [results/](results/).

## 1. What is measured

The advisor turns a question into tool calls and an answer. Four parts can fail,
and each is scored on its own:

| Part | Question | Metric |
|---|---|---|
| Port resolver (`nlp/ports.py`) | Which ports does the sentence name? | precision and recall of resolved ports; share of sentences exactly right; false-positive rate on sentences that name no port; share of ambiguous names reported as ambiguous instead of guessed |
| Intent model (`nlp/intent.py`) | What kind of answer is wanted? (11 intents) | accuracy with a 95% bootstrap interval, macro-F1, F1 per intent, confusion matrix |
| Advisor, template route (`advisor/agent.py`, `offline.py`) | Does a realistic question get the right kind of answer? | per question: right intent, expected ports named, asks which port when the name is ambiguous, refuses what is out of scope, states the data date, passes its own number check |
| Number check (`advisor/grounding.py`) | Does the check catch a wrong number and leave right ones alone? | share of perturbed answers flagged, by size of the change; share of unchanged and correctly rounded answers flagged; share of invented sentences flagged |

The number check described here and in section 3 is the current one. Runs 1 to 3
used an older, looser check; section 8 lists the differences.

## 2. Why

Nothing stopped the v2 advisor from inventing numbers: its context was one
hand-built string (PLAN.md section 2), a bug kept the forecast out of it
(section 3.3), and nothing checked the reply. v3's answer to that is structural,
with typed tools, template answers and a number check, but each part has a
failure rate that has to be measured, not assumed. The research review
([04](../research/04-llm-nlp-maritime.md), section 1.2) also found that vendors
of logistics assistants publish usage volumes, never error rates.

## 3. How

**Test data, written blind.** A separate agent wrote the test sets from a
description of the product and the port list only. It was not allowed to read
the code, the training data or the alias tables. Nothing in a test set is used
for training; fixes go into `nlp/data/intents_train.jsonl` and the alias tables.

| Set | Port sentences | Intent questions | Advisor questions | Used for |
|---|---|---|---|---|
| v1, `tests/data/nlp_eval/` | 160 (112 with ports, 44 with none, 4 ambiguous) | 242 (about 22 per intent) | 60 | run 1 (blind), then error analysis, then run 2; run 4 |
| v2, `tests/data/nlp_eval_v2/` | 120 (85 with ports, 32 with none, 3 ambiguous) | 165 (15 per intent) | 40, with an explicit `must_clarify` field | run 3 (blind), after the fixes from v1; run 4 |

**Variants**, so that each part's contribution is visible:

* Port resolver: v2's matcher (reproduced from `legacy/backend/llm.py`), registry
  names only, plus curated aliases, plus typo matching, plus the context checks
  (shipped).
* Intents: majority class, keyword rules, TF-IDF + logistic regression, and the
  hybrid that ships (the classifier, with the rules deciding when it is under
  0.40 confident; since run 2, guard rules first). The score counts the
  classifier's best guess even when it is unsure and no rule decides. Since the
  review the advisor asks the user in that case instead (section 8).
* Number check: with and without the unit rule.

**The number check.** Every number an answer writes in digits must equal some
evidence value, after the rounding the answer uses, a dropped sign, a share
written as a percentage, or hours written as days.

* Evidence is the numeric fields of the tool results, the numbers in the
  question, and the method notes that this code base writes itself. Text inside
  a tool result is not evidence, and neither are the arguments a model gives its
  tools.
* Every field has a unit kind, read from its name: ships, hours, days, share,
  percent, metres, degrees and so on. A number with a unit must match a field of
  that kind. A number without one may match any field except a coordinate.
* Text a template copies word for word from the data, such as an event's name,
  is blanked first: its numbers are the data's words, not claims. Dates, years,
  ordinals and list numbers are skipped.

**Number-check perturbation.** For each monitored port, the status, forecast,
waiting-time and history templates produce an answer that is grounded by
construction: 316 answers in runs 1 and 2, 300 in run 3 and 304 in run 4. One
number in each is changed by -50% to +100% at the precision written (answers
with no number of 1 or more are left out). A changed number that happens to
equal another number in the evidence cannot be caught by any check of this kind,
so the table reports that share ("collides") and the catch rate without
collisions separately. Two controls: every decimal rounded to a whole number
(allowed, must not be flagged), and an invented sentence with a new number (must
be flagged).

**Data.** Each run used the serving snapshot that was current that day:

| Runs | Snapshot | Data through | Days built | Monitored ports | Forecast and waiting-time tables |
|---|---|---|---|---|---|
| 1, 2 | development, 14 December 2026 | 2025-03-18 | 74 | 79 | none: those templates answer "not published", with the data date |
| 3 | full build before the review, 15 December 2026 (label rules v3.1) | 2026-09-30 | 1,065 | 75 | both |
| 4 | full build after the review, 22 December 2026 (label rules v3.2) | 2026-09-30 | 1,065 | 76 | both |

**Where.** A run reads the three question files in the test-set folder and the
current snapshot in `data/processed/serving/`, and writes `report.md`,
`results.json`, `mention_errors.json` and `advisor_detail.csv` to the `--out`
folder (default `data/processed/eval/nlp/`). Each run's report is frozen in
`docs/experiments/results/`.

## 4. Run 1: v1, blind, before any fix

Full output: [results/EXP-07-run1-v1-blind.md](results/EXP-07-run1-v1-blind.md).

**Port mentions** (160 sentences):

| Variant | Precision | Recall | F1 | Sentences exactly right | False positives on no-port sentences | Ambiguity reported |
|---|---|---|---|---|---|---|
| v2 matcher | 0.927 | 0.524 | 0.670 | 0.402 | 0.409 | 0 of 4 |
| names only | 0.989 | 0.634 | 0.773 | 0.562 | 0.364 | 0 of 4 |
| + curated aliases | 1.000 | 0.814 | 0.897 | 0.786 | 0.409 | 3 of 4 |
| + typos (shipped then) | 1.000 | 0.876 | **0.934** | 0.866 | **0.432** | 3 of 4 |

Against v2's matcher, recall rose from 0.52 to 0.88 with no loss of precision.
But 43% of sentences that name no port still produced one ("Gary from our ops
team", "Norfolk Southern", "Aberdeen, Scotland"): a serious failure for an
advisor that would then answer about the wrong place.

**Intents** (242 questions):

| Model | Accuracy (95% interval) | Macro-F1 |
|---|---|---|
| majority class | 0.091 | 0.015 |
| keyword rules | 0.595 (0.533-0.657) | 0.608 |
| TF-IDF + logistic regression | **0.731** (0.669-0.785) | 0.732 |
| hybrid (shipped) | 0.723 (0.661-0.781) | 0.724 |

**Advisor, template route** (60 questions):

| Check | Applies to | Pass rate |
|---|---|---|
| right intent | 60 | 0.717 |
| expected ports named | 36 | 1.000 (the frozen report says 0.683: a scorer bug, see the note in the file) |
| asks which port when ambiguous | 2 | 1.000 |
| refuses out-of-scope questions | 6 | 0.667 |
| states the data date | 28 | 0.464 |
| passes its own number check | 60 | 0.967 |
| all checks | 60 | 0.550 |

**Number check** (316 grounded answers, the older check): no unchanged or
correctly rounded answer was flagged. One changed number was caught 80-92% of the time with the
unit rule and 63-89% without it, depending on the size of the change. Every
change was caught when it did not collide with another number in the evidence,
so the misses are collisions. The unit rule removes 37-52% of them at every
size of change except ±5%, where it removes none. At -50%, for example, 37% of
changed numbers equal some other evidence value of any kind, but only 20% equal
one of the same unit. An invented sentence was caught 98.1% of the time (97.5% without
units).

## 5. Error analysis on v1, and what changed

Every v1 error was read (`mention_errors.json`, `advisor_detail.csv`). The fixes
are general rules, not entries for the test sentences:

| Error kind (examples from v1) | Fix |
|---|---|
| a person or company named like a port ("Gary from our ops team", "Savannah asked me", "Norfolk Southern", "Empire Wind") | a name followed by "from our/my ... team", "says", "asked", or a company word is not a place; phrases such as "Norfolk Southern", "Lake Erie", "Delaware corporation", "mobile app" are blocked before matching |
| a namesake abroad ("Aberdeen, Scotland", "Sydney, Australia", "Vancouver BC", "Freeport, Bahamas", "Panama City in Panama", "our UK office in Manchester") | a foreign place written after the name rules it out; for the five registry ports with a better-known namesake abroad, that country named anywhere in the sentence does too |
| a US namesake ("Charleston, West Virginia", "Salem in Oregon") | a state written after the name must be the port's own state (a table of all 118 ports, checked against their coordinates), unless the state is itself the next item of a list ("Houston, New York and Savannah") |
| an ambiguous name the sentence settles ("Wilmington on the Cape Fear River") | states and a few rivers named anywhere narrow an ambiguous name |
| a region written like a port ("south Louisiana", "Puget Sound", "the Bay Area") | descriptive casing ("south Louisiana") is not the Port of South Louisiana; bodies of water and regions come back as **areas**, which the advisor answers across their ports and the metric does not count as port names |
| typos missed or invented ("Norflok", "Pensecola"; "Gulf port" read as Gulfport) | typo matching by optimal-string-alignment distance (a swapped pair is one edit), with the same number of words and first letter |
| proper names typed in lower case ("kodiak", "two harbors") | the list of names needing capitals was cut to genuine ordinary words and first names |
| spellings ("us-chs", "US-PEF", "USILM", "Tacoma/Seattle", "Unalaska", "Grays Harbor", "Quonset/Davisville") | hyphenated LOCODEs, slash-joined names split, missing aliases added |
| collective names ("NWSA", "the two Portlands") | **groups**: all the ports, not "which one?" |
| forecast and waiting-time answers without the data date | every data answer states it, including "not published" answers |
| weather and ship-schedule questions answered with port status ("Will it be windy in Galveston?", "When is the next CMA CGM ship due?") | guard rules, applied before the classifier, refuse them even when a port is named; 29 new training examples for the weak intents, written fresh, not copied from v1 |
| glossary answers failing the number check ("at least 2 hours") | numbers in prose evidence carry their own unit |

The scorer was changed in two ways, and both are disclosed: group mentions count
as each of their ports, and area mentions are listed but not scored. v1's
annotator was not consistent here. "NWSA" was labelled as Seattle and Tacoma,
"Puget Sound" and "the Bay Area" as no port, and "Hampton Roads" as ambiguous
across three ports. Under the area rule "Hampton Roads" now scores as a miss.

## 6. Run 2: v1 again, after the fixes (not blind)

Full output: [results/EXP-07-run2-v1-after-fixes.md](results/EXP-07-run2-v1-after-fixes.md).
These numbers show that the fixes work on the cases they were made for. They are
**not** an estimate for new questions.

| | Run 1 | Run 2 |
|---|---|---|
| port mentions, F1 (shipped) | 0.934 | 1.000 |
| false positives on no-port sentences | 0.432 | 0.000 |
| intents, hybrid accuracy | 0.723 | 0.756 (0.698-0.810) |
| advisor: right intent | 0.717 | 0.833 |
| advisor: refuses out-of-scope | 0.667 | 1.000 |
| advisor: states the data date | 0.464 | 0.962 |
| advisor: passes the number check | 0.967 | 1.000 |
| advisor: all checks | 0.550 | 0.833 |

Ablation in run 2: the context checks account for most of the drop in false
positives, 16 of the 19 (0.364 without them, 0.000 with them), at no cost in
recall (0.993 to 1.000). The other fixes removed the first 3 (0.432 to 0.364).

**Hybrid or classifier alone?** On v1 the hybrid has never beaten the classifier
alone: 0.723 against 0.731 blind, 0.756 against 0.764 after the fixes. Every
variant tried after the fixes (rule threshold 0.2 to 0.4, guards only) lies
within 0.02 of 0.76, inside the interval. Cross-validation on the training data
cannot settle it either: the keyword rules were written while looking at those
examples, so they score 0.84 there against 0.58 for the classifier, which says
more about the rules' origin than their skill. The hybrid ships unchanged; v2
will show whether the difference is real.

## 7. Run 3: v2, blind, after all fixes

Full output: [results/EXP-07-run3-v2-blind.md](results/EXP-07-run3-v2-blind.md).
The second test set was run once, on the full build of mid-December 2026, before
the review. No code, alias or training example had been changed with it in view.
**These are the numbers to quote for questions nobody tuned on.** The review
changed the code a week later (section 8), so v2 was run again, no longer blind
(section 9).

| | Run 1 (v1, blind) | Run 3 (v2, blind) |
|---|---|---|
| port mentions, F1 (shipped) | 0.934 | **0.981** |
| sentences exactly right | 0.866 | 0.953 |
| false positives on no-port sentences | 0.432 (19 of 44) | 0.125 (4 of 32) |
| ambiguous names reported as ambiguous | 3 of 4 | 2 of 3 |
| intents, hybrid accuracy (95% interval) | 0.723 (0.661-0.781) | **0.848** (0.794-0.903) |
| intents, classifier alone | 0.731 | 0.842 (0.782-0.897) |
| advisor: right intent | 0.717 | 0.900 |
| advisor: expected ports named | 1.000 (36) | 1.000 (22) |
| advisor: asks which port when ambiguous | 1.000 (2) | 1.000 (3) |
| advisor: refuses out-of-scope questions | 0.667 (6) | 1.000 (4) |
| advisor: states the data date | 0.464 (28) | 1.000 (21) |
| advisor: passes its own number check | 0.967 | 1.000 |
| advisor: all checks | 0.550 | **0.900** (36 of 40) |

**What went wrong.** Every error was read, and none was fixed for this run, so
that it stays an honest estimate.

* **Port resolver: 9 errors in 120 sentences**, each traced to its rule:

  | Error | Sentence | Cause |
  |---|---|---|
  | a person read as a port | "Thanks Gary, that's exactly what I needed." | the person rule reads only the words after a name |
  | a person read as a port | "Chester in accounts asked me to pull last month's report" | the cue ("asked") comes after "in accounts", not right after the name |
  | an inland namesake kept | "Our office is in Charleston, West Virginia, nowhere near the water" | the comma after the state is read as a list going on, the rule that keeps "Houston, New York and Savannah"; with a full stop after "Virginia" the sentence is handled |
  | a word inside a foreign name | "Do you have New Brunswick ports like Saint John?" (read as Brunswick, Georgia) | a foreign place rules a port out only when written after its name (anywhere in the sentence for five ports with a namesake abroad); "New" comes before "Brunswick" |
  | a code missed | "queue at us hou?" | on purpose: a lower-case code with a space is more likely two words, so it is not read as one |
  | an abbreviation missed | "Ships at L.A.?", "Is the Port of N.Y./N.J. congested?" | abbreviations with full stops are not aliases |
  | a name left ambiguous | "between Portland and Vancouver on the Columbia, which is quieter?" | the Columbia River is not one of the places that settle a name (only Cape Fear, Casco Bay and the Willamette are) |
  | an ambiguous name settled | "Portland or Wilmington, which one is quieter this week?" | "Portland or" matched the alias "portland or" (the registry name "Portland, OR" without its comma), so the word "or" was read as Oregon |
* **Intents.** The weakest intents are compare (F1 0.65) and status (0.75). All
  four advisor failures are intent errors, and three are two-part questions:
  "How many ships are waiting at Oakland right now, and is that queue expected
  to grow over the next week?" (status, read as forecast); "Compare Houston and
  Corpus Christi ... and tell me how reliable those wait estimates are"
  (compare, read as model quality); "Is there any alert at Houston today, and if
  so, how long should a tanker arriving tomorrow expect to wait?" (disruption,
  read as wait time). The fourth is casual phrasing: "anything stacking up off
  Corpus Christi today? we've got a VLCC due" (status, read as disruption). The
  template route answers one intent per question, so a two-part question gets
  half an answer.
* **Hybrid or classifier alone.** On v2 the hybrid is ahead for the first time,
  0.848 against 0.842: one question in 165, well inside either interval. On this
  evidence the two cannot be told apart.
* **Number check (the older one), on 300 answers from the full build.** No
  unchanged or correctly rounded answer was flagged. A changed number was caught
  75-88% of the time with the unit rule (69-86% without), and every time it did
  not equal another number in the evidence. The unit rule helps less than in run
  1: it removes 9-38% of the collisions, depending on the size of the change. An
  invented sentence ("Another N ships are expected", N from 23 to 97) was
  caught 93.7% of the time, against 98.1% in run 1. The misses are collisions
  again. Trying every value from 23 to 97, 6.0% pass the check on average,
  which predicts the 93.7%. Over half of them come from the forecast answers,
  which run 1's snapshot could not produce: 13% of the values pass there,
  against 6% for history, 4% for status and 0.4% for waiting time.

**What it means.**

* The fixes carried over to questions nobody tuned on: port F1 0.98 and 90% of
  advisor questions passing every check, against 0.93 and 55% on the first
  blind run. The comparison is not exact, because the sets were written
  separately and run 3 used the full build, where forecast and waiting-time
  answers exist.
* The remaining failures are of known kinds: names that are people or places
  elsewhere, abbreviations with full stops, a state code that is also an
  English word, and two-part questions. The fixes would be general rules, as
  in section 5, or answering each part of a two-part question. Measuring them
  needs a third blind set, because v2 has now been seen.
* A number check cannot catch a wrong number that equals another number in the
  evidence. Binding each number to its field and port (report 04 §3.2) is the
  way to close that gap; it is not built. The review bound each number to a kind
  of field, which narrows the gap (section 8).

## 8. What the December 2026 review changed

The review read the code of the advisor and the resolver. The changes come from
its findings, not from the scores, but they were made after runs 1 to 3 had been
read, so run 4 is not blind.

| Change | Why | Effect in run 4 |
|---|---|---|
| A number is backed only by a numeric field, the question or a method note, no longer by text inside a result or by the model's own tool arguments | port, ship and event names come from downloaded data, so a number hidden in one could vouch for a claim; a model that asks for 120 days of history has not learned that 120 of anything happened | none: template answers never relied on either. It matters for model-written answers, which only unit tests cover |
| Every field has a unit kind, and only shares and probabilities may be written as percentages | the older check tried every value of 1 or less times 100 whatever the unit, so 0.4 ships waiting vouched for "40 ships" | invented counts that pass fall from 5.8% to 0.5%; the times-100 rule alone was 4.7 of those points |
| More numbers are read: units written onto a number ("18h"), "declined 37%" (it was taken for a date in December), and a count from 1900 to 2100 followed by "past calls" (it was taken for a year) | a number that is not read is never checked | the year case was found during run 4, then fixed and the run repeated. Without the fix, none of the 2,406 changes drawn in the final run would slip through, but 9 would if every number in every answer were changed (20,873 changes). With it, none does |
| Text copied word for word from the data is blanked | its numbers are the data's words, not the answer's claims | none: no correct answer is flagged, before or after |
| Loose name matching (the WRatio score) is gone from the lookup of a single port name | it turned "texas" into Texas City, "harbor" into Burns Harbor and "port" into Bridgeport | none: names in sentences were never matched that way |
| Places that are not covered are named as such | "How many ships are waiting at Rotterdam?" got "Which port do you mean?", and "and Springfield?" after a question on Savannah got Savannah's forecast | none: neither set asks for figures at a place that is not covered |
| When the classifier is under 0.40 confident and no rule decides, the advisor asks what the user wants (intent "unclear") | it used to act on the guess | four questions that got the wrong kind of answer now get a question back (section 9) |
| A question about a group or an area is answered for every port in it, and "compare" with one covered port gives that port's status | "Any unusual events in Puget Sound?" was answered for Everett alone, and a comparison with one covered port became a national ranking | none on the scores, which check the ports understood, not the ports answered for |
| A waiting-time question that gives no ship length is answered for a typical ship, 200 m, and the answer says the size is assumed | it was answered for a ship of 280 m, and nothing said that the size was a default | none on the scores; the drafted waiting-time answers changed |
| Every waiting ship without a chance of a berth now has the length of its wait and a reason, and the waiting-time answer counts it beside the ships that have a chance. Where no ship at a monitored port has one, the answer says how many are waiting, for how long, and that the model cannot judge them | 51 of the 268 ships waiting on the data date were blank, 49 of them waiting again after a berth and 2 at ports the model was not trained on. The answer counted only the others, and left the queue out where there were none | none on the scores; the drafted waiting-time answers changed |

The number check is the only part whose rates moved:

| Number check | Run 3 (older check, 300 answers) | Older check on run 4's answers (304) | Run 4 (current check, 304 answers) |
|---|---|---|---|
| unchanged or correctly rounded answers flagged | 0% | 0% | 0% |
| one changed number caught, by size of the change | 75-88% | 74-88% | 78-89% |
| the same, all sizes together | 83% | 82% | 84% |
| invented sentence caught | 93.7% | 93.8% | **99.7%** |
| invented counts from 23 to 97 that pass, every value tried | 6.0% | 5.8% | **0.5%** |

The middle column comes from a one-off comparison: the check as it was before the
review, run on run 4's answers with the same changed numbers. Every changed
number the older check caught is still caught, and 66 more of the 2,406 are.

## 9. Run 4: both sets again, after the review (not blind)

Full output: [results/EXP-07-run4-v1-after-review.md](results/EXP-07-run4-v1-after-review.md)
and [results/EXP-07-run4-v2-after-review.md](results/EXP-07-run4-v2-after-review.md).
Neither set is blind any more. For unseen questions, run 3 stays the number to
quote. The number check is different: nothing in it is trained or tuned on
questions, so its rates below describe the current code.

| | v1, run 2 | v1, run 4 | v2, run 3 (blind) | v2, run 4 |
|---|---|---|---|---|
| port mentions, F1 (shipped) | 1.000 | 1.000 | 0.981 | 0.981 |
| sentences exactly right | 1.000 | 1.000 | 0.953 | 0.953 |
| false positives on no-port sentences | 0.000 | 0.000 | 0.125 | 0.125 |
| intents, hybrid accuracy | 0.756 | 0.756 | 0.848 | 0.848 |
| intents, classifier alone | 0.764 | 0.764 | 0.842 | 0.842 |
| advisor: right intent | 0.833 | 0.833 | 0.900 | 0.900 |
| advisor: expected ports named | 1.000 (36) | 1.000 (36) | 1.000 (22) | 1.000 (22) |
| advisor: asks which port when ambiguous | 1.000 (2) | 1.000 (2) | 1.000 (3) | 1.000 (3) |
| advisor: refuses out-of-scope questions | 1.000 (6) | 1.000 (6) | 1.000 (4) | 1.000 (4) |
| advisor: states the data date | 0.962 (26) | 1.000 (32) | 1.000 (21) | 1.000 (20) |
| advisor: passes its own number check | 1.000 | 1.000 | 1.000 | 1.000 |
| advisor: all checks | 0.833 (50 of 60) | 0.833 (50 of 60) | 0.900 (36 of 40) | 0.900 (36 of 40) |
| failures that are a question back to the user | 0 of 10 | 3 of 10 | 0 of 4 | 1 of 4 |

The port and intent rows are identical because the review changed neither the
matching of names in sentences nor the classifier, its rules or its training
examples. The same nine resolver errors remain on v2 (section 7), and the one on
v1 ("Hampton Roads", section 5). The data-date check applies when an answer uses
dated data, so it covers more of v1 on a snapshot that has every table, and
leaves out the questions that are now asked back.

**Which questions fail.** The same 14 as before, all on the intent. The scorer
counts a question back as a failure, and rightly: the user has no answer yet. But
it is not a wrong answer.

| Set | Question | Asked for | What run 4 does |
|---|---|---|---|
| v1 | "Which way are queues heading at the Great Lakes ports before the locks close for winter?" | forecast | **asks**; run 2 listed the ports of the region |
| v1 | "Is December normally a busy month at Charleston?" | history | **asks**; run 2 gave the latest status |
| v1 | "Has ice shut Duluth for the season yet?" | disruption | **asks**; run 2 gave a national ranking |
| v2 | "quick check - anything stacking up off Corpus Christi today? we've got a VLCC due" | status | **asks**; run 3 listed flagged days |
| v1 | "Was last month worse than now at New Orleans, and should I expect it to improve?" | history, then forecast | answers the second part only |
| v1 | "How accurate is the Corpus Christi forecast, and what does it say for the next 7 days?" | accuracy, then forecast | answers the second part only |
| v2 | "How many ships are waiting at Oakland right now, and is that queue expected to grow over the next week?" | status, then forecast | answers the second part only |
| v2 | "Is there any alert at Houston today, and if so, how long should a tanker arriving tomorrow expect to wait?" | disruption, then waiting time | answers the second part only |
| v2 | "Compare Houston and Corpus Christi on the current tanker queue and the typical wait, and tell me how reliable those wait estimates are." | comparison, then accuracy | answers the last part only |
| v1 | "How many ships are waiting off LA/Long Beach right now, and what does your forecast say for next week?" | status, then forecast | wrong kind: the wait of a ship arriving tomorrow |
| v1 | "What did ship counts at Baltimore look like in the weeks after the Key Bridge collapse in March 2024?" | history | wrong kind: the latest flagged periods, all from 2026 |
| v1 | "What sources are these numbers built on?" | explanation | wrong kind: the accuracy figures |
| v1 | "What counts as a 'queue surge' alert?" | explanation | wrong kind: the latest flagged periods |
| v1 | "Quick read on Oakland please - ships at berth vs waiting?" | status | read as a comparison because of "vs", but the answer is now Oakland's status, which is what was asked; run 2 gave a national ranking |

So 4 of the 14 are questions back, 5 answer one part of a longer question, 4 give
the wrong kind of answer, and 1 is right although the scorer fails it.

**What asking costs.** The intent accuracy counts the classifier's best guess
even when it is unsure. In the advisor, 15 of v1's 242 intent questions and 10 of
v2's 165 would now get a question back, or a note that the place is not a port.
The guess was right for 2 of the 15 and 6 of the 10. Counted as failures, they
bring the accuracy to 0.748 on v1 and 0.812 on v2. Over both sets, asking avoids
17 wrong readings at the price of 8 right ones.

**Number check** (304 grounded answers, four for each of 76 ports). No unchanged
or correctly rounded answer is flagged. A changed number is caught 78-89% of the
time with the unit rule and 74-86% without it, and every time when it does not
equal another number in the evidence. The unit rule removes 6-29% of the
collisions, depending on the size of the change. Forecast answers are the weak
spot: 64% of the changed numbers are caught there, against 80% in history, 95%
in status and 98% in waiting-time answers. A forecast result holds about 70 ship
counts, often close together.

Which number is changed in each answer is a random draw. Ten other draws on the
same answers catch 80-85% overall and 71-76% at the worst size of change,
against 84% and 78% here. So differences of a few points between runs are noise.

An invented sentence ("Another N ships are expected", N from 23 to 97) is caught
99.7% of the time, 303 of 304 (94.4% without the unit rule). The miss is "40
ships" at New Orleans, whose history has two days with close to 40 ships at
berth (39.5 and 39.8). Trying every value from 23 to 97 on every answer, 0.5%
pass (111 of 22,800): 1.2% for history, 0.4% for forecasts, 0.3% for status and
a single case for waiting time. Houston and New Orleans, the ports with the
longest queues, make up 78 of the 111. What still passes is a real ship count
from the same port's data.

**What it means.** The review made the advisor safer in cases these sets hardly
contain: places that are not covered, groups of ports, numbers hidden in text.
It did not make it answer more of the test questions. The clear gain is in the
number check. The largest group of failures left is the question with more than
one part, and the fix is to answer each part.

## 10. Caveats: what this does not measure

* **New questions, after the review.** Both sets have been read, and the last
  changes were made after their results were known. Run 3 is the estimate for
  unseen questions, on the code before the review. An estimate for the current
  code needs a third blind set.
* **The language-model route.** No model provider was called; the model loop is
  tested against recorded responses only. Measuring it needs an API key and a
  spending decision by the maintainer. The same test sets and checks apply, plus a
  key-fact check per answer (report 04 suggests release thresholds of 100%
  verified numbers, at least 95% correct tool choice and refusals, and at least
  90% key facts).
* **Answer quality beyond the checks.** A template answer can pass every check
  and still be unhelpful. Human review of a sample is the next step.
* **Conversations.** Each advisor question is scored alone; follow-ups ("and next
  week?") are covered by unit tests, not by the held-out set.
* **Scale.** 60 and 40 advisor questions give wide intervals: a pass rate of 0.83
  on 60 questions has a 95% interval of about 0.72-0.91, and 0.90 on 40 about
  0.77-0.96.
