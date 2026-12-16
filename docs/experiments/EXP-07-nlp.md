# EXP-07: the language components, on held-out questions

**Status:** done. Runs 1 and 3 were blind, on two separate test sets; run 2
repeated run 1 after the error analysis (sections 4-7). **Code:** `src/dockwise/nlp/`,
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
| Number check (`advisor/grounding.py`) | Does the check catch a wrong number and leave right ones alone? | share of perturbed answers flagged, by size of the change; share of unchanged and correctly rounded answers flagged |

## 2. Why

The v2 advisor invented numbers: its context string was free text, and nothing
checked the reply (PLAN.md section 3.3). v3's answer to that is structural, with
typed tools, template answers and a number check, but each part has a failure
rate that has to be measured, not assumed. The research review
([04](../research/04-llm-nlp-maritime.md), section 4) also found that vendors of
logistics assistants publish volumes and time saved, never error rates.

## 3. How

**Test data, written blind.** A separate agent wrote the test sets from a
description of the product and the port list only. It was not allowed to read
the code, the training data or the alias tables. Nothing in a test set is used
for training; fixes go into `nlp/data/intents_train.jsonl` and the alias tables.

| Set | Port sentences | Intent questions | Advisor questions | Used for |
|---|---|---|---|---|
| v1, `tests/data/nlp_eval/` | 160 (112 with ports, 44 with none, 4 ambiguous) | 242 (about 22 per intent) | 60 | run 1 (blind), then error analysis, then run 2 |
| v2, `tests/data/nlp_eval_v2/` | 120 | 165 | 40, with an explicit `must_clarify` field | run 3, once, after all fixes |

**Variants**, so that each part's contribution is visible:

* Port resolver: v2's matcher (reproduced from `legacy/backend/llm.py`), registry
  names only, plus curated aliases, plus typo matching, plus the context checks
  (shipped).
* Intents: majority class, keyword rules, TF-IDF + logistic regression, and the
  hybrid that ships (the classifier, with the rules deciding when it is under
  0.40 confident; since run 2, guard rules first).
* Number check: with and without the unit rule.

**Number-check perturbation.** For each monitored port, the status, forecast,
waiting-time and history templates produce an answer that is grounded by
construction (316 answers on the development snapshot, 300 on the final one). One number in each is changed by -50% to +100% at
the precision written. A changed number that happens to equal another number in
the evidence cannot be caught by any check of this kind, so the table reports
that share ("collides") and the catch rate without collisions separately. Two
controls: every decimal rounded to a whole number (allowed, must not be
flagged), and an invented sentence with a new number (must be flagged).

**Data.** Runs 1 and 2 used the development snapshot (data through
2025-03-18, 74 built days). It has no forecast or waiting-time tables, so those
templates answer "not published" (with the data date). Run 3 used the final
snapshot (the full build, data through 2026-09-30), which has every table.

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

**Number check** (316 grounded answers): no unchanged or correctly rounded
answer was flagged. One changed number was caught 80-92% of the time with the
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

Ablation in run 2: the context checks account for the whole drop in false
positives (0.364 with names, aliases and typos; 0.000 with the checks), at no
cost in recall (0.993 to 1.000).

**Hybrid or classifier alone?** On v1 the hybrid has never beaten the classifier
alone: 0.723 against 0.731 blind, 0.756 against 0.764 after the fixes. Every
variant tried after the fixes (rule threshold 0.2 to 0.4, guards only) lies
within 0.02 of 0.76, inside the interval. Cross-validation on the training data
cannot settle it either: the keyword rules were written while looking at those
examples, so they score 0.80 there against 0.57 for the classifier, which says
more about the rules' origin than their skill. The hybrid ships unchanged; v2
will show whether the difference is real.

## 7. Run 3: v2, blind, after all fixes

Full output: [results/EXP-07-run3-v2-blind.md](results/EXP-07-run3-v2-blind.md).
The second test set was run once, on the final snapshot. No code, alias or
training example was changed with it in view. Since then only the wording of
one template sentence has changed ("previous year" to "past year"), which no
check scores. **These are the numbers to quote for questions nobody tuned on.**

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

**What went wrong.** Every error was read, and none was fixed, so that this run
stays an honest estimate.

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
* **Number check, on 300 answers from the full snapshot.** No unchanged or
  correctly rounded answer was flagged. A changed number was caught 75-88% of
  the time with the unit rule (69-86% without), and every time it did not equal
  another number in the evidence. The unit rule helps less than in run 1: it
  removes 8-38% of the collisions, depending on the size of the change. An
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
  separately and run 3 used the final snapshot, where forecast and
  waiting-time answers exist.
* The remaining failures are of known kinds: names that are people or places
  elsewhere, abbreviations with full stops, a state code that is also an
  English word, and two-part questions. The fixes would be general rules, as
  in section 5, or answering each part of a two-part question. Measuring them
  needs a third blind set, because v2 has now been seen.
* A number check cannot catch a wrong number that equals another number in the
  evidence. Binding each number to its field and port (report 04 §3.2) is the
  way to close that gap; it is not built.

## 8. What this does not measure

* **The language-model route.** No model provider was called; the model loop is
  tested against recorded responses only. Measuring it needs an API key and a
  spending decision by the owner. The same test sets and checks apply, plus a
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
