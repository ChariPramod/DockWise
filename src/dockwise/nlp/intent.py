"""What is the user asking for? Intent classification for the advisor.

Two models, so each can be judged against the other on the same held-out set
(docs/experiments/EXP-07-nlp.md):

* `KeywordIntentModel`: ordered regular-expression rules. Transparent, no
  training data, brittle to paraphrase.
* `IntentModel`: TF-IDF over word 1-2 grams and character 2-5 grams, then
  multinomial logistic regression. Trained on the hand-written examples in
  `data/intents_train.jsonl` (about 300 lines) in well under a second, so it is
  trained on first use instead of being stored as a pickle.

Port names and numbers are masked before either model sees the text
("is Savannah busy" -> "is PORTNAME busy"). Without masking, a model trained on
a few hundred lines learns that "Savannah" means "status" because that is where
Savannah happened to appear.

`HybridIntentModel` uses the learned model and falls back to the rules when the
learned model is unsure. On the two held-out sets it is level with the learned model or
slightly better or worse (EXP-07).
When the learned model is unsure and no rule decides either, the prediction says
so (`by_rule` false, confidence under `UNSURE_BELOW`), and the advisor asks what
the user wants instead of acting on the guess.
"""

from __future__ import annotations

import inspect
import json
import re
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import FeatureUnion, Pipeline

from dockwise.nlp.ports import PortResolver, default_resolver

INTENTS = (
    "status",
    "forecast",
    "wait_time",
    "compare",
    "history",
    "disruption",
    "explain",
    "model_quality",
    "coverage",
    "smalltalk",
    "out_of_scope",
)

TRAIN_FILE = Path(__file__).parent / "data" / "intents_train.jsonl"
NUMBER_RE = re.compile(r"\b\d+(?:[.,]\d+)?\b")
# Below this probability the learned model's best guess is not acted on: the hybrid asks the rules,
# and when no rule decides either the advisor asks the user. In repeated 5-fold cross-validation
# on the training examples, the guesses under it that no rule settled were right about 4 times in 10.
UNSURE_BELOW = 0.40


def load_examples(path: Path = TRAIN_FILE) -> tuple[list[str], list[str]]:
    texts, labels = [], []
    for line in path.read_text().splitlines():
        if line.strip():
            row = json.loads(line)
            texts.append(row["text"])
            labels.append(row["intent"])
    return texts, labels


def mask(text: str, resolver: PortResolver | None = None) -> str:
    """Replace port mentions with PORTNAME and numbers with NUM."""
    resolver = resolver or default_resolver()
    out, last = [], 0
    for mention in resolver.extract(text):
        out.append(text[last:mention.start])
        out.append(" PORTNAME ")
        last = mention.end
    out.append(text[last:])
    return NUMBER_RE.sub(" NUM ", "".join(out))


@dataclass(frozen=True)
class IntentPrediction:
    intent: str
    confidence: float
    method: str
    by_rule: bool = False  # decided by a rule (or the dialogue), not by the learned model's guess


# ── rules ─────────────────────────────────────────────────────────────────────

# Out-of-scope questions that name a port, so the learned model can take them for port
# questions ("Is it windy in Houston?"). Precise enough to win whatever the model says.
GUARDS = (
    r"freight rate|spot rate|track (my )?container|"
    # schedules of particular ships or lines: AIS-derived queues say nothing about them
    r"\bnext\b.*\b(ship|vessel|sailing)\b.*\b(due|arriv|scheduled)|sailing schedule|vessel schedule|"
    r"liner schedule|"
    # the weather itself, when the question is not about ships or queues
    r"^(?!.*\b(queue|wait|delay|ships?\b|vessels?\b|berth|anchor|congest|ports?\b))"
    r".*\b(weather|windy|wind|rain|raining|temperature|snow)\b"
)
GUARD_RE = re.compile(GUARDS, re.IGNORECASE)

RULES: tuple[tuple[str, str], ...] = (
    ("out_of_scope", GUARDS + r"|\brates?\b.*\b(container|teu|feu)|book(ing)? a|customs|"
                     r"\bduty\b|tariff|stocks?\b|poem|joke|weather in|charter|bunker|"
                     r"translate|cover letter|\bclaim\b|capital of|airport|truck gate|quantum|\brotation\b|\beta\b"),
    ("smalltalk", r"^\s*(hi|hello|hey|yo|thanks|thank you|thx|cheers|bye|good (morning|afternoon|evening)|"
                  r"help|ok(ay)?|nice|great|appreciate)\b|what can you do|who are you|how do i use|"
                  r"example questions|what is this tool|kind of questions"),
    ("model_quality", r"accura|reliab|\btrust|\berror|validat|correlat|baseline|\bmae\b|\brmse\b|confiden|"
                      r"precis|bias|undercount|overcount|backtest|how wrong|were the forecasts right|"
                      r"how (good|well)|off by|how much can the numbers"),
    ("explain", r"how do (you|they|we) (count|calculate|measure|decide|know|build|define|detect)|"
                r"what (is|are|does|'s)\b.*\b(mean|ais|bts|portwatch|polygon|share|status)|\bdefine\b|"
                r"methodolog|where does .*data|data come from|how (is|are) .* (calculated|computed|measured)|"
                r"how often .*updated|explain|what counts as|why (is|does) the (data|number)"),
    ("coverage", r"which ports (do|are|have)|list (all |the )?ports|ports? list|do you (have|cover|track|include|"
                 r"support|monitor)|is .* (included|in your list|covered)|regions? (are )?available|"
                 r"how many ports|can i see|ports (you have|with|on the)|are .* ports included|data for"),
    ("compare", r"\bcompare|\bvs\.?\b|versus|\brank|\btop \d|better than|instead of|stack up|"
                r"which (port|is|has|one|gulf|east|west|texas)|\bmost congested\b|\bor\b.*\?|between .* and|"
                r"\bbusiest\b|least congested|longest queues?|shortest queues?|most ships (at anchor|waiting) "
                r"(right )?now"),
    ("disruption", r"disrupt|strike|hurricane|storm|closure|closed|alert|anomal|unusual|abnormal|surge|spike|"
                   r"incident|\bfog\b|labou?r|red flag|weird|what caused|collapse|jump(ed)?\b|shot up|"
                   r"sudden(ly)?\b|what happened"),
    ("wait_time", r"wait|how long|delay|hours? .*anchor|days at anchor|chance .* anchor|get a berth|"
                  r"anchorage time|sit outside|queue for"),
    ("forecast", r"forecast|forcast|predict|projection|outlook|next (week|month|\d+|few|two)|tomorrow|"
                 r"\bwill\b|expect|upcoming|going forward|this weekend|in a week|likely"),
    ("history", r"\blast (week|month|year|quarter|\d+ days)|\bpast\b|histor|\bwas\b|\bwere\b|peak|since|"
                r"\bin 20\d\d\b|seasonal|lately|over the holidays|daily series|previous|in (january|february|"
                r"march|april|may|june|july|august|september|october|november|december)"),
)
COMPILED_RULES = tuple((intent, re.compile(pattern, re.IGNORECASE)) for intent, pattern in RULES)


class KeywordIntentModel:
    """First matching rule wins; a question with a port and no other cue is 'status'."""

    name = "rules"

    def __init__(self, resolver: PortResolver | None = None):
        self.resolver = resolver

    def predict_one(self, text: str) -> IntentPrediction:
        masked = mask(text, self.resolver)
        for intent, pattern in COMPILED_RULES:
            if pattern.search(masked):
                return IntentPrediction(intent, 1.0, self.name, by_rule=True)
        if "PORTNAME" in masked:
            return IntentPrediction("status", 0.5, self.name)
        return IntentPrediction("out_of_scope", 0.3, self.name)

    def predict(self, texts: list[str]) -> list[str]:
        return [self.predict_one(t).intent for t in texts]


# ── learned ───────────────────────────────────────────────────────────────────


def _strength(c: float) -> dict[str, float]:
    """The regularisation argument under the name the installed scikit-learn uses.

    scikit-learn 1.10 renamed `C` to `alpha` (= 1/C) and needs Python 3.12; on
    Python 3.11 the lockfile installs 1.9, which only knows `C`.
    """
    if "alpha" in inspect.signature(LogisticRegression).parameters:
        return {"alpha": 1.0 / c}
    return {"C": c}


class IntentModel:
    name = "tfidf_logreg"

    def __init__(self, c: float = 8.0, resolver: PortResolver | None = None):
        self.resolver = resolver
        self.pipeline = Pipeline(
            [
                (
                    "features",
                    FeatureUnion(
                        [
                            ("words", TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True, min_df=1)),
                            ("chars", TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 5),
                                                      sublinear_tf=True, min_df=1)),
                        ]
                    ),
                ),
                ("clf", LogisticRegression(**_strength(c), max_iter=5000, class_weight="balanced")),
            ]
        )

    def fit(self, texts: list[str], labels: list[str]) -> IntentModel:
        self.pipeline.fit([mask(t, self.resolver) for t in texts], labels)
        return self

    def predict_proba(self, texts: list[str]) -> tuple[np.ndarray, list[str]]:
        proba = self.pipeline.predict_proba([mask(t, self.resolver) for t in texts])
        return proba, list(self.pipeline.classes_)

    def predict_one(self, text: str) -> IntentPrediction:
        proba, classes = self.predict_proba([text])
        best = int(np.argmax(proba[0]))
        return IntentPrediction(classes[best], float(proba[0][best]), self.name)

    def predict(self, texts: list[str]) -> list[str]:
        proba, classes = self.predict_proba(texts)
        return [classes[i] for i in proba.argmax(axis=1)]


class HybridIntentModel:
    """The learned model, unless a guard rule fires, or it is unsure and a rule fires."""

    name = "hybrid"

    def __init__(self, learned: IntentModel, rules: KeywordIntentModel, threshold: float = UNSURE_BELOW):
        self.learned, self.rules, self.threshold = learned, rules, threshold

    def predict_one(self, text: str) -> IntentPrediction:
        guess = self.learned.predict_one(text)
        if GUARD_RE.search(mask(text, self.rules.resolver)):
            return IntentPrediction("out_of_scope", guess.confidence, self.name + ":guard", by_rule=True)
        if guess.confidence >= self.threshold:
            return IntentPrediction(guess.intent, guess.confidence, self.name)
        rule = self.rules.predict_one(text)
        if rule.by_rule:
            return IntentPrediction(rule.intent, guess.confidence, self.name + ":rules", by_rule=True)
        return IntentPrediction(guess.intent, guess.confidence, self.name)

    def predict(self, texts: list[str]) -> list[str]:
        return [self.predict_one(t).intent for t in texts]


@lru_cache(maxsize=1)
def default_model() -> HybridIntentModel:
    texts, labels = load_examples()
    return HybridIntentModel(IntentModel().fit(texts, labels), KeywordIntentModel())


def classify(text: str) -> IntentPrediction:
    return default_model().predict_one(text)
