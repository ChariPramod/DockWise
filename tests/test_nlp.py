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


def registry_resolver() -> PortResolver:
    """Enough of the registry for the context rules; the real one is a data file."""
    names = {
        "Charleston": "USCHS", "Aberdeen": None, "Salem": "USAAM", "Wilmington, DE": None, "Wilmington, NC": None,
        "Albany": None, "New York-New Jersey": "USNYC", "Houston (US-TX)": "USHOU", "Texas City": "USTXT",
        "Galveston": "USGLS", "Seattle": "USSEA", "Tacoma": "USTIW", "Everett (US-WA)": "USPAE",
        "Manchester": None, "Vancouver": "USVAN", "Norfolk": "USORF", "Port of Virginia": None,
        "Newport News": "USNNS", "Erie": "USERI", "Delaware": "USDCI", "Gary": "USGYY", "Kodiak": "USADQ",
        "Nikiski": None, "South Louisiana": None, "Port Everglades": "USPEF", "Pensacola": "USPNS",
        "Freeport (US-FL)": "USXAS", "Sydney": "USSDY", "Panama City": "USPFN", "Empire": "USEPE",
        "Gulfport": "USGPT", "Portland, OR": None, "Portland, ME": "USPWM", "Savannah": "USSAV",
        "Baltimore": "USBAL",
    }
    rows = []
    for name, locode in names.items():
        plain = name.split(" (")[0]
        rows.append({"name": name, "display_name": plain, "slug": plain.lower().replace(", ", "-").replace(" ", "-"),
                     "locode": locode})
    return PortResolver(rows)


def found(text: str) -> list[tuple[tuple[str, ...], str]]:
    return [(m.ports, m.kind) for m in registry_resolver().extract(text)]


def test_context_rules_drop_people_companies_and_places_abroad():
    for text in (
        "Gary from our ops team says the queue doubled",
        "Savannah asked me to pull this report",
        "Norfolk Southern rail delays",
        "Does the Empire Wind construction affect traffic?",
        "ice on Lake Erie closing shipping?",
        "Our supplier is a Delaware corporation",
        "Aberdeen, Scotland offshore supply boats",
        "Our UK office in Manchester needs a summary",
        "Is the port in Sydney, Australia congested?",
        "the anchorage at Vancouver BC",
        "Freeport, Bahamas transshipment delays?",
        "I meant Panama City in Panama, not Florida",
        "The Charleston, West Virginia barge terminal",
        "Is Salem in Oregon a port?",
        "flooding across south Louisiana this week",
        "Which Gulf port is least busy?",
    ):
        assert found(text) == [], text
    # the same names still work as ports
    assert found("Charleston, SC and Gary") == [(("Charleston",), "port"), (("Gary",), "port")]
    assert found("South Louisiana queue") == [(("South Louisiana",), "port")]
    assert found("ships coming to Savannah from the Panama Canal") == [(("Savannah",), "port")]


def test_qualifiers_settle_or_rule_out_a_name():
    assert found("Wilmington, NC") == [(("Wilmington, NC",), "port")]
    assert found("Wilmington on the Cape Fear River") == [(("Wilmington, NC",), "port")]
    assert found("wilmington berth status") == [(("Wilmington, DE", "Wilmington, NC"), "ambiguous")]
    assert found("Albany, New York and Savannah") == [(("Albany",), "port"), (("Savannah",), "port")]
    # a list, not a qualifier
    assert [p for p, _ in found("Houston, New York and Savannah")] == [
        ("Houston (US-TX)",), ("New York-New Jersey",), ("Savannah",)]
    assert [p for p, _ in found("Compare Houston, Texas City and Galveston")] == [
        ("Houston (US-TX)",), ("Texas City",), ("Galveston",)]
    assert [p for p, _ in found("Baltimore, Washington and Norfolk")] == [("Baltimore",), ("Norfolk",)]


def test_groups_areas_slashes_and_locode_spellings():
    assert found("NWSA container ships waiting") == [(("Seattle", "Tacoma"), "group")]
    assert found("How do the two Portlands compare?") == [(("Portland, ME", "Portland, OR"), "group")]
    assert found("Puget Sound queue overall") == [(("Everett (US-WA)", "Seattle", "Tacoma"), "area")]
    assert found("Ships at berth in Tacoma/Seattle?") == [(("Tacoma",), "port"), (("Seattle",), "port")]
    assert found("us-pef berth occupancy") == [(("Port Everglades",), "port")]
    assert found("US PEF and USCHS") == [(("Port Everglades",), "port"), (("Charleston",), "port")]
    assert found("tell us pef") == []  # lower case with a space is two words


def test_typos_and_lower_case_proper_names():
    assert found("Norflok congestion") == [(("Norfolk",), "port")]  # swapped letters: one edit
    assert found("Pensecola ships waiting") == [(("Pensacola",), "port")]
    assert found("backlog at nikiski or kodiak") == [(("Nikiski",), "port"), (("Kodiak",), "port")]
    assert found("please settle the invoice") == []  # one edit from "seattle"
    assert found("is gulf port busy") == []  # two words never fuzzy-match the one-word "gulfport"


def test_mention_scores_count_groups_as_ports_and_leave_areas_out():
    from dockwise.nlp.evaluate import _extractor, mention_scores

    rows = [{"text": "NWSA container ships waiting", "ports": ["Seattle", "Tacoma"]},
            {"text": "Puget Sound queue overall", "ports": []}]
    scores, errors = mention_scores(rows, _extractor(registry_resolver()))
    assert scores["recall"] == 1.0 and scores["false_positive_rate"] == 0.0 and errors == []


def test_guards_refuse_weather_and_schedules_even_with_a_port():
    r = registry_resolver()
    texts, labels = intent.load_examples()
    model = intent.HybridIntentModel(intent.IntentModel(resolver=r).fit(texts, labels), intent.KeywordIntentModel(r))
    assert model.predict_one("Is it windy in Houston?").intent == "out_of_scope"
    assert model.predict_one("When is the next ship due to arrive at Oakland from Busan?").intent == "out_of_scope"
    # the same words in a question about the queue are fine
    assert model.predict_one("How long will my ship wait when it arrives at Savannah?").intent == "wait_time"
    assert model.predict_one("Will windy weather delay ships at Galveston?").intent != "out_of_scope"
