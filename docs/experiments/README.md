# Experiments

Each experiment answers one question about DockWise with a measurement, and is
written up in broadly the same shape so that it can be checked and rerun:

| Section | What it holds |
|---|---|
| **What** | the question, in one or two sentences |
| **Why** | what decision depends on the answer |
| **How** | data, protocol, baselines, metrics: enough to rerun it |
| **Where** | the code, the command, and the files it reads and writes |
| **Results** | numbers, with intervals where the sample allows |
| **What it means** | the decision taken, and what changed in the code |
| **What the December 2026 review changed** | headline numbers before and after, where the experiment was rerun for it |
| **Caveats** | what the numbers do not show, including any tuning on the test data |

EXP-03, EXP-04 and EXP-08 have a "Where" section. The others give the code and
the command in their opening lines, and EXP-01, EXP-05 and EXP-06 the files too.
EXP-07 is laid out run by run, under its own headings.

The high-level design is in [../ARCHITECTURE.md](../ARCHITECTURE.md) and the
reasoning behind it in [../PLAN.md](../PLAN.md). The research reports that
suggested several of these experiments are in [../research/](../research/), and
[../RESEARCH.md](../RESEARCH.md) records what was taken from them. The figures
are from the build after the December 2026 review ([../REVIEW.md](../REVIEW.md)),
unless a write-up says they are from an earlier one.

## Index

| ID | Question | Status |
|---|---|---|
| [EXP-01](EXP-01-label-validation.md) | Do the AIS-derived queue counts measure what the official counts measure? | done on the full build (131 held-out BTS dates) |
| [EXP-02](EXP-02-v2-vs-baselines.md) | Did v2's forecasting models beat a simple rule? | done |
| [EXP-03](EXP-03-queue-forecast.md) | Can the queue be forecast better than simple rules 1 to 14 days ahead, and how fast does a queue return to normal? | done on the full build (five refits, gate scored on later windows); the model's median is served at ports with short queues from day 2, a simple rule's elsewhere |
| [EXP-04](EXP-04-wait-time.md) | How long will a ship arriving tomorrow wait, and is the estimate better than port history? | done on the full build |
| [EXP-05](EXP-05-anomalies.md) | Do the anomaly flags catch known disruptions without crying wolf? | done on the full build (56 events from 2025-26 dated from non-AIS sources); the detectors did not beat a 95th-percentile threshold, which is served |
| [EXP-06](EXP-06-label-sensitivity.md) | How much do the label thresholds move the counts? | done on the full build |
| [EXP-07](EXP-07-nlp.md) | Do the port resolver, intent model and number check work on questions nobody tuned them on? | done: four runs, two of them blind (runs 1 and 3, on separate test sets); run 2 repeated the first set after fixes, and run 4 both sets after the review |
| [EXP-08](EXP-08-remaining-wait.md) | For a ship already waiting, how much longer until it gets a berth? | done on the full build, after fixing which port a wait is charged to and a leak in the queue-position features |

## Rules every experiment follows

* **Test data is not tuning data.** Thresholds are chosen on a stated
  development period or set, and the test period or set is reported
  separately. Where a choice was made after looking at test results, the write-up
  says so.
* **Baselines first.** Every model is compared with the simplest thing that
  could work (persistence, history, a fixed rule). A model ships only if it
  beats the best baseline with a 95% interval above zero; otherwise the
  baseline is served and labelled as such.
* **Intervals from the right unit.** Resampling is never over correlated rows.
  The queue and wait models resample circular blocks of 28 consecutive days
  (forecast origins, arrival days or the days waits began), because
  neighbouring days share the same queues. EXP-02 resamples whole weekly
  origins, and EXP-07 whole questions. EXP-05 gives exact intervals on
  event-port pairs, which are somewhat too narrow where one storm hits several
  ports (its Caveats).
* **Reproducible.** Each write-up gives the command. Outputs under `data/` are
  not committed (they are large and rebuilt from public sources); reports worth
  keeping are copied to [results/](results/) with local paths removed.
