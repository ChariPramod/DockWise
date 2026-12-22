# NLP evaluation

Snapshot 2026-09-30. Test files: `tests/data/nlp_eval`.

Run 4: a repeat after the December 2026 review's fixes to the resolver, the advisor and the number check. NOT blind: runs 1 to 3 had been read before those fixes were made. Snapshot: full build with the revised labels, data through 2026-09-30. Template route only; no language model was called.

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
| states_date | 32 | 1 |
| grounded | 60 | 1 |
| passed | 60 | 0.833 |

## Number check (304 grounded answers)

Unchanged answers flagged: 0.0%. Decimals rounded to whole numbers (allowed) flagged: 0.0%. An invented sentence with a new number flagged: 99.7%.

One number changed by a relative amount:

| delta | cases | flagged | collide_share | flagged_if_no_collision |
|---|---|---|---|---|
| -0.5 | 294 | 0.816 | 0.184 | 1 |
| -0.25 | 279 | 0.81 | 0.19 | 1 |
| -0.1 | 265 | 0.853 | 0.147 | 1 |
| -0.05 | 218 | 0.849 | 0.151 | 1 |
| 0.05 | 218 | 0.784 | 0.216 | 1 |
| 0.1 | 265 | 0.845 | 0.155 | 1 |
| 0.25 | 279 | 0.846 | 0.154 | 1 |
| 0.5 | 294 | 0.878 | 0.122 | 1 |
| 1 | 294 | 0.888 | 0.112 | 1 |

## Number check without the unit rule

| delta | cases | flagged | collide_share | flagged_if_no_collision |
|---|---|---|---|---|
| -0.5 | 294 | 0.741 | 0.259 | 1 |
| -0.25 | 279 | 0.771 | 0.229 | 1 |
| -0.1 | 265 | 0.815 | 0.185 | 1 |
| -0.05 | 218 | 0.826 | 0.174 | 1 |
| 0.05 | 218 | 0.771 | 0.229 | 1 |
| 0.1 | 265 | 0.83 | 0.17 | 1 |
| 0.25 | 279 | 0.828 | 0.172 | 1 |
| 0.5 | 294 | 0.854 | 0.146 | 1 |
| 1 | 294 | 0.864 | 0.136 | 1 |

Unchanged answers flagged: 0.0%; invented sentence flagged: 94.4%.
