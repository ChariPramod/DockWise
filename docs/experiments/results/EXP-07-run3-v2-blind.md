# NLP evaluation

Snapshot 2026-09-30. Test files: `tests/data/nlp_eval_v2`.

Run 3: the first and only run on test set v2 (tests/data/nlp_eval_v2), written by a separate agent from the product description and the port list, without access to the code. No code, alias table or training example was changed with the set in view. Snapshot: full build, data through 2026-09-30. Template route only; no language model was called.

## Port mentions (120 sentences)

| variant | sentences_with_ports | precision | recall | f1 | exact_sentences | no_port_sentences | false_positive_rate | ambiguous_sentences | ambiguity_reported |
|---|---|---|---|---|---|---|---|---|---|
| v2 matcher (names and fragments) | 85 | 0.951 | 0.547 | 0.695 | 0.447 | 32 | 0.469 | 3 | 0 |
| names only | 85 | 0.987 | 0.717 | 0.831 | 0.647 | 32 | 0.375 | 3 | 0 |
| names + curated aliases | 85 | 1 | 0.887 | 0.94 | 0.859 | 32 | 0.344 | 3 | 0.667 |
| names + aliases + typos | 85 | 1 | 0.953 | 0.976 | 0.941 | 32 | 0.344 | 3 | 0.667 |
| names + aliases + typos + context (shipped) | 85 | 1 | 0.962 | 0.981 | 0.953 | 32 | 0.125 | 3 | 0.667 |

Areas found, not scored as port mentions:

- 'Give me Puget Sound ports overall': Puget Sound -> Everett (US-WA), Seattle, Tacoma (gold: none)
- 'Bay Area ports, are they backed up?': Bay Area -> Oakland, Richmond, CA, San Francisco (gold: none)
- 'How are the Delaware River ports doing compared to last month?': the Delaware River -> Chester, Marcus Hook, Philadelphia, Wilmington, DE (gold: none)

## Intents (165 questions)

| model | accuracy | accuracy_lo | accuracy_hi | macro_f1 |
|---|---|---|---|---|
| majority class | 0.091 | 0.048 | 0.139 | 0.015 |
| keyword rules | 0.667 | 0.594 | 0.739 | 0.677 |
| tf-idf + logistic regression | 0.842 | 0.782 | 0.897 | 0.843 |
| hybrid (shipped) | 0.848 | 0.794 | 0.903 | 0.853 |

### F1 by intent

| intent | majority class | keyword rules | tf-idf + logistic regression | hybrid (shipped) |
|---|---|---|---|---|
| status | 0.167 | 0.513 | 0.778 | 0.75 |
| forecast | 0 | 0.69 | 0.812 | 0.857 |
| wait_time | 0 | 0.789 | 0.875 | 0.938 |
| compare | 0 | 0.488 | 0.75 | 0.649 |
| history | 0 | 0.571 | 0.8 | 0.846 |
| disruption | 0 | 0.75 | 0.815 | 0.815 |
| explain | 0 | 0.696 | 0.889 | 0.846 |
| model_quality | 0 | 0.8 | 0.759 | 0.903 |
| coverage | 0 | 0.643 | 0.867 | 0.812 |
| smalltalk | 0 | 0.897 | 0.968 | 1 |
| out_of_scope | 0 | 0.606 | 0.966 | 0.966 |

### Confusion, hybrid (rows: true intent)

| true | compare | coverage | disruption | explain | forecast | history | model_quality | out_of_scope | smalltalk | status | wait_time |
|---|---|---|---|---|---|---|---|---|---|---|---|
| compare | 12 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 2 | 0 |
| coverage | 1 | 13 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| disruption | 0 | 1 | 11 | 0 | 0 | 0 | 0 | 0 | 0 | 3 | 0 |
| explain | 2 | 0 | 0 | 11 | 0 | 0 | 1 | 0 | 0 | 0 | 1 |
| forecast | 2 | 0 | 0 | 0 | 12 | 0 | 1 | 0 | 0 | 0 | 0 |
| history | 1 | 2 | 0 | 0 | 0 | 11 | 0 | 0 | 0 | 0 | 1 |
| model_quality | 0 | 1 | 0 | 0 | 0 | 0 | 14 | 0 | 0 | 0 | 0 |
| out_of_scope | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 14 | 0 | 0 | 0 |
| smalltalk | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 15 | 0 | 0 |
| status | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 12 | 0 |
| wait_time | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 15 |

## Advisor, offline templates (40 questions)

| check | applies_to | pass_rate |
|---|---|---|
| intent | 40 | 0.9 |
| ports | 22 | 1 |
| asked_which_port | 3 | 1 |
| refused | 4 | 1 |
| states_date | 21 | 1 |
| grounded | 40 | 1 |
| passed | 40 | 0.9 |

## Number check (300 grounded answers)

Unchanged answers flagged: 0.0%. Decimals rounded to whole numbers (allowed) flagged: 0.0%. An invented sentence with a new number flagged: 93.7%.

One number changed by a relative amount:

| delta | cases | flagged | collide_share | flagged_if_no_collision |
|---|---|---|---|---|
| -0.5 | 293 | 0.761 | 0.239 | 1 |
| -0.25 | 274 | 0.821 | 0.179 | 1 |
| -0.1 | 263 | 0.848 | 0.152 | 1 |
| -0.05 | 216 | 0.815 | 0.185 | 1 |
| 0.05 | 216 | 0.875 | 0.125 | 1 |
| 0.1 | 263 | 0.882 | 0.118 | 1 |
| 0.25 | 274 | 0.752 | 0.248 | 1 |
| 0.5 | 293 | 0.857 | 0.143 | 1 |
| 1 | 293 | 0.853 | 0.147 | 1 |

## Number check without the unit rule

| delta | cases | flagged | collide_share | flagged_if_no_collision |
|---|---|---|---|---|
| -0.5 | 293 | 0.693 | 0.307 | 1 |
| -0.25 | 274 | 0.77 | 0.23 | 1 |
| -0.1 | 263 | 0.806 | 0.194 | 1 |
| -0.05 | 216 | 0.704 | 0.296 | 1 |
| 0.05 | 216 | 0.843 | 0.157 | 1 |
| 0.1 | 263 | 0.856 | 0.144 | 1 |
| 0.25 | 274 | 0.719 | 0.281 | 1 |
| 0.5 | 293 | 0.785 | 0.215 | 1 |
| 1 | 293 | 0.84 | 0.16 | 1 |

Unchanged answers flagged: 0.0%; invented sentence flagged: 88.7%.
