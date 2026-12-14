import json
from types import SimpleNamespace

import httpx
import pytest

from dockwise.advisor import agent, providers
from dockwise.nlp import intent


@pytest.fixture
def advisor_factory(snapshot_env, resolver):
    texts, labels = intent.load_examples()
    model = intent.HybridIntentModel(intent.IntentModel(resolver=resolver).fit(texts, labels),
                                     intent.KeywordIntentModel(resolver))

    def make(provider=None):
        return agent.Advisor(provider, resolver=resolver, intent_model=model)

    return make


def test_offline_answers_are_grounded(advisor_factory):
    adv = advisor_factory()
    out = adv.answer("How many ships are waiting at Savannah?")
    assert out.intent == "status" and out.ports == ["Savannah"] and out.provider == "offline"
    assert "12.4" in out.answer and "2025-06-30" in out.answer
    assert out.grounding["grounded"] and out.grounding["numbers_checked"] >= 4
    fc = adv.answer("Will the queue at Savannah grow next week?")
    assert fc.intent == "forecast" and fc.grounding["grounded"] and "80% interval" in fc.answer


def test_wait_answer_reports_ships_already_waiting_and_stays_grounded(advisor_factory):
    out = advisor_factory().answer("How long would a cargo ship wait at Savannah?")
    assert out.intent == "wait_time"
    assert "waiting there in the last observed hour, for 30 hours so far" in out.answer
    assert "about 40%" in out.answer
    assert out.grounding["grounded"]


def test_follow_up_questions_reuse_the_last_port(advisor_factory):
    adv = advisor_factory()
    adv.answer("Is Savannah congested?", session_id="s")
    follow = adv.answer("what will it look like next week?", session_id="s")
    assert follow.ports == ["Savannah"] and follow.intent == "forecast"


def test_bare_port_follow_up_repeats_the_question_and_rankings_drop_old_ports(advisor_factory):
    adv = advisor_factory()
    adv.answer("forecast for Savannah", session_id="s")
    again = adv.answer("and Charleston?", session_id="s")
    assert again.intent == "forecast" and again.ports == ["Charleston"]
    ranked = adv.answer("which east coast ports are busiest", session_id="s")
    assert ranked.intent == "compare" and ranked.ports == []
    assert ranked.answer.index("Savannah") < ranked.answer.index("Charleston")


def test_ambiguous_port_asks_for_clarification(advisor_factory):
    out = advisor_factory().answer("How busy is Portland?")
    assert "Portland, ME" in out.answer and "Portland, OR" in out.answer and not out.tool_calls


class FakeAnthropic:
    """Scripted stand-in for anthropic.Anthropic(): returns the queued responses in order."""

    def __init__(self, responses):
        self.responses, self.requests = list(responses), []
        self.beta = SimpleNamespace(messages=SimpleNamespace(create=self._create))

    def _create(self, **kwargs):
        self.requests.append(kwargs)
        return self.responses.pop(0)


def _tool_use(name, args, id_="tu1"):
    block = SimpleNamespace(type="tool_use", id=id_, name=name, input=args)
    return SimpleNamespace(content=[block], stop_reason="tool_use", model="claude-opus-5-5",
                           usage=SimpleNamespace(input_tokens=100, output_tokens=20))


def _text(text):
    return SimpleNamespace(content=[SimpleNamespace(type="text", text=text)], stop_reason="end_turn",
                           model="claude-opus-5-5", usage=SimpleNamespace(input_tokens=200, output_tokens=40))


def test_model_answer_is_used_when_grounded(advisor_factory):
    fake = FakeAnthropic([
        _tool_use("get_port_status", {"port": "Savannah"}),
        _text("On 2025-06-30 Savannah had 12.4 ships waiting and 9 at berth, elevated for the port."),
    ])
    out = advisor_factory(providers.AnthropicProvider(client=fake)).answer("how is savannah doing")
    assert out.provider.startswith("anthropic") and not out.fallback_used and out.grounding["grounded"]
    first = fake.requests[0]
    assert first["model"] == "claude-opus-5-5" and first["fallbacks"] == "default"
    assert first["messages"][1]["role"] == "system" and "Savannah" in first["messages"][1]["content"]
    tool_result = fake.requests[1]["messages"][-1]["content"][0]
    assert tool_result["type"] == "tool_result" and json.loads(tool_result["content"])["port"] == "Savannah"


def test_unsupported_numbers_trigger_retry_then_fallback(advisor_factory):
    invented = "Savannah has 31 ships waiting and a 6-day wait."
    fake = FakeAnthropic([_tool_use("get_port_status", {"port": "Savannah"}), _text(invented),
                          _tool_use("get_port_status", {"port": "Savannah"}), _text(invented)])
    out = advisor_factory(providers.AnthropicProvider(client=fake)).answer("how is savannah doing")
    assert out.fallback_used and "31" in out.fallback_reason
    assert out.provider.startswith("offline") and "12.4" in out.answer and out.grounding["grounded"]


def test_refusal_and_errors_fall_back(advisor_factory):
    refusal = SimpleNamespace(content=[], stop_reason="refusal", model="claude-opus-5-5", usage=None)
    out = advisor_factory(providers.AnthropicProvider(client=FakeAnthropic([refusal]))).answer("savannah status")
    assert out.fallback_used and out.fallback_reason == "refusal"

    class Broken:
        name, model = "broken", "x"

        def run(self, *args):
            raise RuntimeError("network down")

    out = advisor_factory(Broken()).answer("savannah status")
    assert out.fallback_used and "RuntimeError" in out.fallback_reason and "12.4" in out.answer


def test_openai_compatible_tool_loop(advisor_factory):
    calls = []

    def handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content)
        calls.append(body)
        if len(calls) == 1:
            return httpx.Response(200, json={"choices": [{"finish_reason": "tool_calls", "message": {
                "content": None, "tool_calls": [{"id": "c1", "type": "function", "function": {
                    "name": "get_forecast", "arguments": json.dumps({"port": "savannah"})}}]}}]})
        return httpx.Response(200, json={"choices": [{"finish_reason": "stop", "message": {
            "content": "From 2025-06-30, Savannah is forecast at 13.4 ships waiting in 7 days (80% interval "
                       "8.7 to 19.1)."}}], "usage": {"prompt_tokens": 50, "completion_tokens": 30}})

    provider = providers.OpenAICompatibleProvider("http://test/v1", "llama", transport=httpx.MockTransport(handler),
                                                  label="groq")
    out = advisor_factory(provider).answer("forecast for savannah next week")
    assert out.provider == "groq:llama" and out.grounding["grounded"], out
    assert calls[1]["messages"][-1]["role"] == "tool"
