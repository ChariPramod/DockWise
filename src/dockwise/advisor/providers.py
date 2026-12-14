"""Language-model providers for the advisor, each running its own tool-use loop.

* `AnthropicProvider`: Claude through the official `anthropic` SDK (optional
  extra `llm`). Model from DOCKWISE_LLM_MODEL (default claude-opus-5-5), effort
  from DOCKWISE_LLM_EFFORT (default medium). Server-side refusal fallback is on.
  Credentials: `ant auth login`, or ANTHROPIC_API_KEY.
* `OpenAICompatibleProvider`: any /chat/completions endpoint with function
  calling, which covers Groq-hosted open models (the v2 advisor's Llama 3.3 70B)
  and a local Ollama server. Plain httpx; no SDK.

Providers are stateless across questions. Dialogue context (which port the
user was talking about) is carried by the advisor's own dialogue state and
passed in as a note, so no provider ever replays or edits an earlier
conversation, and every answer is grounded in tool calls made for it.
"""

from __future__ import annotations

import json
import logging
import os
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

import httpx

from dockwise.advisor import tools

logger = logging.getLogger(__name__)

Executor = Callable[[str, dict], tuple[dict, bool]]
MAX_STEPS = 6


@dataclass
class ProviderRun:
    text: str | None
    calls: list[dict] = field(default_factory=list)  # {"name", "args", "ok", "result"}
    stop: str = "end_turn"  # end_turn | refusal | max_tokens | max_steps | error
    model: str | None = None
    usage: dict = field(default_factory=dict)


class Provider:
    name = "base"

    def run(self, system: str, question: str, note: str | None, execute: Executor) -> ProviderRun:
        raise NotImplementedError


class AnthropicProvider(Provider):
    name = "anthropic"

    def __init__(self, model: str | None = None, effort: str | None = None, max_tokens: int = 8000,
                 client: Any = None):
        if client is None:
            import anthropic  # optional dependency: uv sync --extra llm

            client = anthropic.Anthropic()
        self.client = client
        self.model = model or os.environ.get("DOCKWISE_LLM_MODEL", "claude-opus-5-5")
        self.effort = effort or os.environ.get("DOCKWISE_LLM_EFFORT", "medium")
        self.max_tokens = max_tokens
        self.tool_defs = [
            {"name": s["name"], "description": s["description"], "input_schema": s["input_schema"]}
            for s in tools.SPECS
        ]

    def run(self, system: str, question: str, note: str | None, execute: Executor) -> ProviderRun:
        messages: list[dict] = [{"role": "user", "content": question}]
        if note:
            # Operator context after the user's turn: resolved ports and dialogue state.
            messages.append({"role": "system", "content": note})
        calls: list[dict] = []
        usage = {"input_tokens": 0, "output_tokens": 0}
        for _ in range(MAX_STEPS):
            response = self.client.beta.messages.create(
                model=self.model,
                max_tokens=self.max_tokens,
                system=system,
                messages=messages,
                tools=self.tool_defs,
                output_config={"effort": self.effort},
                cache_control={"type": "ephemeral"},
                betas=["server-side-fallback-2026-07-01"],
                fallbacks="default",
            )
            u = getattr(response, "usage", None)
            if u is not None:
                usage["input_tokens"] += getattr(u, "input_tokens", 0) or 0
                usage["output_tokens"] += getattr(u, "output_tokens", 0) or 0
            stop = response.stop_reason
            if stop == "refusal":
                return ProviderRun(None, calls, "refusal", response.model, usage)
            if stop == "max_tokens":
                return ProviderRun(None, calls, "max_tokens", response.model, usage)
            tool_uses = [b for b in response.content if b.type == "tool_use"]
            if stop != "tool_use" or not tool_uses:
                text = "".join(b.text for b in response.content if b.type == "text").strip()
                return ProviderRun(text, calls, "end_turn", response.model, usage)
            messages.append({"role": "assistant", "content": response.content})
            results = []
            for block in tool_uses:
                args = block.input if isinstance(block.input, dict) else {}
                result, ok = execute(block.name, args)
                calls.append({"name": block.name, "args": args, "ok": ok, "result": result})
                results.append({"type": "tool_result", "tool_use_id": block.id,
                                "content": tools.to_json(result), "is_error": not ok})
            messages.append({"role": "user", "content": results})
        return ProviderRun(None, calls, "max_steps", self.model, usage)


class OpenAICompatibleProvider(Provider):
    """Groq, Ollama or any server speaking the /chat/completions function-calling dialect."""

    name = "openai_compatible"

    def __init__(self, base_url: str, model: str, api_key: str | None = None, timeout: float = 60.0,
                 transport: httpx.BaseTransport | None = None, label: str | None = None):
        headers = {"Authorization": f"Bearer {api_key}"} if api_key else {}
        self.http = httpx.Client(base_url=base_url.rstrip("/"), headers=headers, timeout=timeout,
                                 transport=transport)
        self.model = model
        self.name = label or self.name
        self.tool_defs = [
            {"type": "function", "function": {"name": s["name"], "description": s["description"],
                                              "parameters": s["input_schema"]}}
            for s in tools.SPECS
        ]

    def run(self, system: str, question: str, note: str | None, execute: Executor) -> ProviderRun:
        messages: list[dict] = [{"role": "system", "content": system}, {"role": "user", "content": question}]
        if note:
            messages.append({"role": "system", "content": note})
        calls: list[dict] = []
        usage = {"input_tokens": 0, "output_tokens": 0}
        for _ in range(MAX_STEPS):
            response = self.http.post("/chat/completions", json={
                "model": self.model, "messages": messages, "tools": self.tool_defs,
                "tool_choice": "auto", "temperature": 0,
            })
            if response.status_code >= 400:
                logger.warning("%s returned HTTP %s: %s", self.name, response.status_code, response.text[:300])
                return ProviderRun(None, calls, "error", self.model, usage)
            body = response.json()
            u = body.get("usage") or {}
            usage["input_tokens"] += u.get("prompt_tokens", 0) or 0
            usage["output_tokens"] += u.get("completion_tokens", 0) or 0
            choice = body["choices"][0]
            message = choice["message"]
            tool_calls = message.get("tool_calls") or []
            if not tool_calls:
                if choice.get("finish_reason") == "length":
                    return ProviderRun(None, calls, "max_tokens", self.model, usage)
                return ProviderRun((message.get("content") or "").strip(), calls, "end_turn", self.model, usage)
            messages.append({"role": "assistant", "content": message.get("content") or "", "tool_calls": tool_calls})
            for call in tool_calls:
                fn = call.get("function", {})
                try:
                    args = json.loads(fn.get("arguments") or "{}")
                except json.JSONDecodeError:
                    args = None
                if not isinstance(args, dict):
                    result, ok = {"error": "arguments were not a JSON object"}, False
                else:
                    result, ok = execute(fn.get("name", ""), args)
                calls.append({"name": fn.get("name"), "args": args, "ok": ok, "result": result})
                messages.append({"role": "tool", "tool_call_id": call.get("id"), "content": tools.to_json(result)})
        return ProviderRun(None, calls, "max_steps", self.model, usage)


def from_env() -> Provider | None:
    """The provider named by DOCKWISE_LLM_PROVIDER, or None for template answers.

    Opt-in on purpose: no request is sent to a paid API unless it is configured.
    """
    choice = os.environ.get("DOCKWISE_LLM_PROVIDER", "offline").strip().lower()
    if choice in {"", "offline", "none", "templates"}:
        return None
    if choice in {"anthropic", "claude"}:
        return AnthropicProvider()
    if choice == "groq":
        # Groq retired llama-3.3-70b-versatile for free and developer accounts on 16 Aug 2026 and
        # points to gpt-oss instead (docs/research/04-llm-nlp-maritime.md, section 5). Not yet run live.
        return OpenAICompatibleProvider(
            "https://api.groq.com/openai/v1", os.environ.get("DOCKWISE_LLM_MODEL", "openai/gpt-oss-120b"),
            api_key=os.environ.get("GROQ_API_KEY"), label="groq")
    if choice == "ollama":
        return OpenAICompatibleProvider(
            os.environ.get("OLLAMA_BASE_URL", "http://localhost:11434/v1"),
            os.environ.get("DOCKWISE_LLM_MODEL", "llama3.1"), label="ollama")
    raise ValueError(f"unknown DOCKWISE_LLM_PROVIDER {choice!r}: use offline, anthropic, groq or ollama")
