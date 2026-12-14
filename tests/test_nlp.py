from dockwise.advisor import grounding
from dockwise.nlp import intent
from dockwise.nlp.ports import PortResolver
from dockwise.serving import glossary


def small_resolver() -> PortResolver:
    rows = [
        {"name": "Mobile", "display_name": "Mobile", "slug": "mobile", "locode": "USMOB"},
        {"name": "Houston (US-TX)", "display_name": "Houston", "slug": "houston", "locode": "USHOU"},
        {"name": "Los Angeles-Long Beach", "display_name": "Los Angeles-Long Beach",
         "slug": "los-angeles-long-beach", "locode": "USLAX"},
        {"name": "Portland, OR", "display_name": "Portland, OR", "slug": "portland-or", "locode": None},
        {"name": "Portland, ME", "display_name": "Portland, ME", "slug": "portland-me", "locode": "USPWM"},
        {"name": "Anchorage", "display_name": "Anchorage", "slug": "anchorage", "locode": "USANC"},
        {"name": "Savannah", "display_name": "Savannah", "slug": "savannah", "locode": "USSAV"},
    ]
    return PortResolver(rows)


def ports_in(text: str) -> list[tuple[str, ...]]:
    return [m.ports for m in small_resolver().extract(text)]


def test_aliases_locodes_and_typos():
    assert ports_in("Is LA/LB busy?") == [("Los Angeles-Long Beach",)]
    assert ports_in("queue at long beach") == [("Los Angeles-Long Beach",)]
    assert ports_in("USHOU or US SAV") == [("Houston (US-TX)",), ("Savannah",)]
    assert ports_in("port of savanah") == [("Savannah",)]
    assert ports_in("Huston forecast") == [("Houston (US-TX)",)]
    assert ports_in("Savannah's queue") == [("Savannah",)]


def test_common_words_need_capitals():
    assert ports_in("is there a mobile app") == []
    assert ports_in("ships at anchorage off Savannah") == [("Savannah",)]
    assert ports_in("Compare Mobile and Houston") == [("Mobile",), ("Houston (US-TX)",)]


def test_ambiguous_names_return_all_candidates():
    res = small_resolver().resolve("portland")
    assert res.port is None and set(res.candidates) == {"Portland, OR", "Portland, ME"}
    assert small_resolver().resolve("portland-or").port == "Portland, OR"
    assert small_resolver().resolve("nowhere at all").port is None


def test_claims_skip_dates_years_and_list_markers():
    text = "1. On 2025-06-30 (Jun 30, 2025) Savannah had 12.4 ships waiting, 42% chance, in 2025."
    assert [c.text for c in grounding.claims(text)] == ["12.4", "42%"]


def test_verify_accepts_rounding_sign_percent_and_hours_as_days():
    tool = {"waiting": 12.37, "change_vs_prior_7d": -1.2, "probability_of_waiting": 0.42, "wait_hours_p50": 48.0}
    ok = grounding.verify("12.4 waiting, about 12, down 1.2, a 42% chance, typically 2 days.", [tool])
    assert ok.grounded and ok.checked == 5
    bad = grounding.verify("12.0 waiting and 17 at berth", [tool])
    assert bad.ungrounded == ["12.0", "17"]


def test_mask_replaces_ports_and_numbers():
    assert intent.mask("Is Savannah busy in 14 days?", small_resolver()).split() == \
        ["Is", "PORTNAME", "busy", "in", "NUM", "days?"]


def test_intent_models_learn_the_obvious_cases():
    r = small_resolver()
    texts, labels = intent.load_examples()
    learned = intent.IntentModel(resolver=r).fit(texts, labels)
    hybrid = intent.HybridIntentModel(learned, intent.KeywordIntentModel(r))
    cases = {
        "how many ships are waiting at Savannah": "status",
        "will the queue at Houston grow next week": "forecast",
        "compare Mobile and Houston": "compare",
        "what is the freight rate to Shanghai": "out_of_scope",
        "hello": "smalltalk",
    }
    for text, expected in cases.items():
        assert hybrid.predict_one(text).intent == expected, text


def test_glossary_finds_the_right_entry():
    assert glossary.search("what does at berth mean")[0]["key"] == "at_berth"
    assert glossary.search("where does the data come from")[0]["key"] == "sources"
    assert glossary.search("zzzz qqqq") == []


def test_units_must_match_the_kind_of_field():
    tool = {"waiting": 18.0, "wait_hours_p50": 30.0, "probability_of_waiting": 0.4, "horizon_days": 7}
    assert grounding.verify("a median wait of 30 hours, 18 ships waiting, 40% chance", [tool]).grounded
    assert grounding.verify("expected in 7 days", [tool]).grounded
    wrong = grounding.verify("a median wait of 18 hours", [tool])
    assert wrong.ungrounded == ["18"]  # 18 is a ship count, not hours
    assert grounding.verify("a median wait of 18 hours", [tool], units=False).grounded
    # the user's own numbers are fair to repeat, whatever the unit
    assert grounding.verify("over the next 10 days", [tool, "what about the next 10 days?"]).grounded


def test_v2_matcher_reproduces_fragment_matching():
    from dockwise.nlp.evaluate import V2Matcher, mention_scores

    m = V2Matcher(["Los Angeles-Long Beach", "Mobile", "Houston (US-TX)", "Portland, OR", "Portland, ME"])
    assert m.extract("queue at long beach") == [("Los Angeles-Long Beach",)]
    assert m.extract("is there a mobile app") == [("Mobile",)]  # v2 had no case or context rule
    rows = [{"text": "is there a mobile app", "ports": []},
            {"text": "Houston (US-TX) and Mobile", "ports": ["Houston (US-TX)", "Mobile"]},
            {"text": "portland", "ports": ["Portland, OR", "Portland, ME"], "ambiguous": True}]
    scores, errors = mention_scores(rows, m.extract)
    assert scores["false_positive_rate"] == 1.0 and scores["recall"] == 1.0
    assert scores["ambiguity_reported"] == 0.0 and len(errors) == 2
