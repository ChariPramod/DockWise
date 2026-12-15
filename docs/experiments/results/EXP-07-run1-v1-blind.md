> Frozen output of `dockwise eval nlp` before any fix, on a test set no one working on the code had seen. One correction: the advisor table's `ports` row (60 applicable, 0.683) is wrong because of a column clash in the scorer, fixed later. Recomputed from `advisor_detail.csv` the ports check applied to 36 questions and passed all 36. The `passed` row was computed separately and is right.

# NLP evaluation (held-out data)

Snapshot 2025-03-18. Test files: `tests/data/nlp_eval`.

## Port mentions (160 sentences)

| variant | sentences_with_ports | precision | recall | f1 | exact_sentences | no_port_sentences | false_positive_rate | ambiguous_sentences | ambiguity_reported |
|---|---|---|---|---|---|---|---|---|---|
| v2 matcher (names and fragments) | 112 | 0.927 | 0.524 | 0.67 | 0.402 | 44 | 0.409 | 4 | 0 |
| names only | 112 | 0.989 | 0.634 | 0.773 | 0.562 | 44 | 0.364 | 4 | 0 |
| names + curated aliases | 112 | 1 | 0.814 | 0.897 | 0.786 | 44 | 0.409 | 4 | 0.75 |
| names + aliases + fuzzy (shipped) | 112 | 1 | 0.876 | 0.934 | 0.866 | 44 | 0.432 | 4 | 0.75 |

## Intents (242 questions)

| model | accuracy | accuracy_lo | accuracy_hi | macro_f1 |
|---|---|---|---|---|
| majority class | 0.091 | 0.054 | 0.128 | 0.015 |
| keyword rules | 0.595 | 0.533 | 0.657 | 0.608 |
| tf-idf + logistic regression | 0.731 | 0.669 | 0.785 | 0.732 |
| hybrid (shipped) | 0.723 | 0.661 | 0.781 | 0.724 |

### F1 by intent

| intent | majority class | keyword rules | tf-idf + logistic regression | hybrid (shipped) |
|---|---|---|---|---|
| status | 0 | 0.383 | 0.745 | 0.723 |
| forecast | 0 | 0.558 | 0.691 | 0.741 |
| wait_time | 0 | 0.654 | 0.727 | 0.667 |
| compare | 0.167 | 0.644 | 0.766 | 0.655 |
| history | 0 | 0.424 | 0.769 | 0.595 |
| disruption | 0 | 0.718 | 0.698 | 0.75 |
| explain | 0 | 0.686 | 0.75 | 0.769 |
| model_quality | 0 | 0.778 | 0.714 | 0.737 |
| coverage | 0 | 0.667 | 0.683 | 0.762 |
| smalltalk | 0 | 0.8 | 0.857 | 0.884 |
| out_of_scope | 0 | 0.375 | 0.65 | 0.684 |

### Confusion, hybrid (rows: true intent)

| true | compare | coverage | disruption | explain | forecast | history | model_quality | out_of_scope | smalltalk | status | wait_time |
|---|---|---|---|---|---|---|---|---|---|---|---|
| compare | 18 | 1 | 0 | 0 | 1 | 0 | 0 | 0 | 1 | 1 | 0 |
| coverage | 3 | 16 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 2 | 0 |
| disruption | 0 | 0 | 15 | 0 | 0 | 2 | 1 | 0 | 0 | 2 | 2 |
| explain | 3 | 1 | 0 | 15 | 0 | 0 | 1 | 0 | 0 | 1 | 1 |
| forecast | 1 | 0 | 0 | 0 | 20 | 0 | 0 | 0 | 0 | 0 | 1 |
| history | 2 | 1 | 2 | 0 | 0 | 11 | 0 | 0 | 0 | 1 | 5 |
| model_quality | 1 | 0 | 0 | 2 | 3 | 1 | 14 | 0 | 0 | 0 | 1 |
| out_of_scope | 1 | 0 | 0 | 0 | 5 | 1 | 0 | 13 | 1 | 0 | 1 |
| smalltalk | 1 | 0 | 0 | 0 | 1 | 0 | 0 | 1 | 19 | 0 | 0 |
| status | 3 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 17 | 1 |
| wait_time | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 2 | 0 | 1 | 17 |

## Advisor, offline templates (60 questions)

| check | applies_to | pass_rate |
|---|---|---|
| intent | 60 | 0.717 |
| ports | 60 | 0.683 |
| asked_which_port | 2 | 1 |
| refused | 6 | 0.667 |
| states_date | 28 | 0.464 |
| grounded | 60 | 0.967 |
| passed | 60 | 0.55 |

## Number check without the unit rule

| delta | cases | flagged | collide_share | flagged_if_no_collision |
|---|---|---|---|---|
| -0.5 | 158 | 0.633 | 0.367 | 1 |
| -0.25 | 139 | 0.777 | 0.223 | 1 |
| -0.1 | 128 | 0.797 | 0.203 | 1 |
| -0.05 | 90 | 0.889 | 0.111 | 1 |
| 0.05 | 90 | 0.844 | 0.156 | 1 |
| 0.1 | 128 | 0.844 | 0.156 | 1 |
| 0.25 | 139 | 0.842 | 0.158 | 1 |
| 0.5 | 158 | 0.766 | 0.234 | 1 |
| 1 | 158 | 0.88 | 0.12 | 1 |

Unchanged answers flagged: 0.0%; invented sentence flagged: 97.5%.

## Number check (316 grounded answers)

Unchanged answers flagged: 0.0%. Decimals rounded to whole numbers (allowed) flagged: 0.0%. An invented sentence with a new number flagged: 98.1%.

One number changed by a relative amount:

| delta | cases | flagged | collide_share | flagged_if_no_collision |
|---|---|---|---|---|
| -0.5 | 158 | 0.804 | 0.196 | 1 |
| -0.25 | 139 | 0.892 | 0.108 | 1 |
| -0.1 | 128 | 0.883 | 0.117 | 1 |
| -0.05 | 90 | 0.889 | 0.111 | 1 |
| 0.05 | 90 | 0.844 | 0.156 | 1 |
| 0.1 | 128 | 0.906 | 0.094 | 1 |
| 0.25 | 139 | 0.906 | 0.094 | 1 |
| 0.5 | 158 | 0.873 | 0.127 | 1 |
| 1 | 158 | 0.924 | 0.076 | 1 |
