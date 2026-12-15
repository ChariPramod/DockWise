# NLP evaluation

Snapshot 2025-03-18. Test files: `tests/data/nlp_eval`.

Run 2: the first test set (v1) again, after its run-1 errors were read and fixed. v1 is no longer blind, so these numbers show the fixes work on the cases they targeted; they are not an estimate for new questions. The second set (v2) gives that.

## Port mentions (160 sentences)

| variant | sentences_with_ports | precision | recall | f1 | exact_sentences | no_port_sentences | false_positive_rate | ambiguous_sentences | ambiguity_reported |
|---|---|---|---|---|---|---|---|---|---|
| v2 matcher (names and fragments) | 112 | 0.927 | 0.524 | 0.67 | 0.402 | 44 | 0.409 | 4 | 0 |
| names only | 112 | 0.99 | 0.676 | 0.803 | 0.607 | 44 | 0.341 | 4 | 0 |
| names + curated aliases | 112 | 1 | 0.917 | 0.957 | 0.893 | 44 | 0.341 | 4 | 0.75 |
| names + aliases + typos | 112 | 1 | 0.993 | 0.997 | 0.991 | 44 | 0.364 | 4 | 0.75 |
| names + aliases + typos + context (shipped) | 112 | 1 | 1 | 1 | 1 | 44 | 0 | 4 | 0.75 |

Areas found, not scored as port mentions:

- "What's the wait at Hampton Roads?": Hampton Roads -> Newport News, Norfolk, Port of Virginia (gold: ['Port of Virginia', 'Norfolk', 'Newport News'])
- 'Puget Sound queue overall': Puget Sound -> Everett (US-WA), Seattle, Tacoma (gold: none)
- 'How is the Bay Area holding up?': the Bay Area -> Oakland, Richmond, CA, San Francisco (gold: none)

## Intents (242 questions)

| model | accuracy | accuracy_lo | accuracy_hi | macro_f1 |
|---|---|---|---|---|
| majority class | 0.091 | 0.058 | 0.124 | 0.015 |
| keyword rules | 0.612 | 0.55 | 0.674 | 0.622 |
| tf-idf + logistic regression | 0.764 | 0.711 | 0.818 | 0.765 |
| hybrid (shipped) | 0.756 | 0.698 | 0.81 | 0.757 |

### F1 by intent

| intent | majority class | keyword rules | tf-idf + logistic regression | hybrid (shipped) |
|---|---|---|---|---|
| status | 0.167 | 0.408 | 0.76 | 0.739 |
| forecast | 0 | 0.585 | 0.75 | 0.783 |
| wait_time | 0 | 0.667 | 0.791 | 0.72 |
| compare | 0 | 0.644 | 0.809 | 0.691 |
| history | 0 | 0.424 | 0.8 | 0.579 |
| disruption | 0 | 0.75 | 0.773 | 0.78 |
| explain | 0 | 0.686 | 0.75 | 0.8 |
| model_quality | 0 | 0.778 | 0.762 | 0.769 |
| coverage | 0 | 0.667 | 0.667 | 0.762 |
| smalltalk | 0 | 0.8 | 0.878 | 0.93 |
| out_of_scope | 0 | 0.438 | 0.681 | 0.773 |

### Confusion, hybrid (rows: true intent)

| true | compare | coverage | disruption | explain | forecast | history | model_quality | out_of_scope | smalltalk | status | wait_time |
|---|---|---|---|---|---|---|---|---|---|---|---|
| compare | 19 | 1 | 0 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 0 |
| coverage | 3 | 16 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 2 | 0 |
| disruption | 0 | 0 | 16 | 0 | 0 | 2 | 1 | 1 | 0 | 2 | 0 |
| explain | 3 | 1 | 0 | 16 | 0 | 0 | 0 | 0 | 0 | 1 | 1 |
| forecast | 1 | 0 | 0 | 0 | 18 | 0 | 0 | 2 | 0 | 0 | 1 |
| history | 1 | 1 | 2 | 0 | 0 | 11 | 1 | 0 | 0 | 1 | 5 |
| model_quality | 1 | 0 | 0 | 2 | 2 | 1 | 15 | 0 | 0 | 0 | 1 |
| out_of_scope | 1 | 0 | 0 | 0 | 1 | 1 | 0 | 17 | 1 | 0 | 1 |
| smalltalk | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 20 | 0 | 0 |
| status | 3 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 17 | 1 |
| wait_time | 0 | 0 | 0 | 0 | 2 | 0 | 0 | 1 | 0 | 1 | 18 |

## Advisor, offline templates (60 questions)

| check | applies_to | pass_rate |
|---|---|---|
| intent | 60 | 0.833 |
| ports | 36 | 1 |
| asked_which_port | 2 | 1 |
| refused | 6 | 1 |
| states_date | 26 | 0.962 |
| grounded | 60 | 1 |
| passed | 60 | 0.833 |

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
