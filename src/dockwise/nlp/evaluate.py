"""Held-out evaluation of the language components (docs/experiments/EXP-07-nlp.md).

The test data in `tests/data/nlp_eval/` was written by a separate agent that
was not allowed to read this code, from a description of the product and the
port list only. Nothing in it was used to build the code it first scored. Its
errors were read afterwards and guided fixes, so later runs on it are not blind;
`tests/data/nlp_eval_v2/` was written after those fixes for a second blind run.
Fixes go into `nlp/data/intents_train.jsonl` and the alias tables, never into
the test files.

Four evaluations:

1. Port mentions: precision and recall of resolved ports, the false-positive
   rate on sentences that name no port, and whether ambiguous names ("Portland")
   are reported as ambiguous instead of guessed. Variants: v2's matcher
   (reproduced from legacy/backend/llm.py), registry names only, plus curated
   shipping aliases, plus typo matching, plus the context checks (the shipped
   resolver). A group mention ("NWSA") counts as each of its ports; an area
   ("Puget Sound") is a region, not a port name, so it is left out of the
   score and listed separately.
2. Intents: accuracy and macro-F1 of the majority class, the keyword rules,
   TF-IDF + logistic regression and the hybrid, all trained only on
   `intents_train.jsonl`.
3. Advisor, offline: on realistic questions, whether the answer picks the right
   intent, names the expected ports, states the data date, refuses what it
   should, and passes its own number check.
4. Number check: grounded template answers with one number perturbed by a known
   amount, to measure what the grounding check catches and what it lets through.
   The check is the advisor's own (`agent.check`): numeric fields of the tool
   results are evidence, tool arguments and text inside results are not.
"""

from __future__ import annotations

import json
import random
import re
from collections import Counter
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.metrics import f1_score

from dockwise import config
from dockwise.advisor import agent, grounding, offline
from dockwise.models.common import md_table
from dockwise.nlp import intent as intents
from dockwise.nlp.ports import PortResolver

EVAL_DIR = config.DATA_DIR.parent / "tests" / "data" / "nlp_eval"
REPORT_DIR = config.PROCESSED / "eval" / "nlp"
PERTURBATIONS = (-0.5, -0.25, -0.1, -0.05, 0.05, 0.1, 0.25, 0.5, 1.0)


def load_jsonl(path: Path) -> list[dict]:
    return [json.loads(line) for line in path.read_text().splitlines() if line.strip()]


# ── 1. port mentions ──────────────────────────────────────────────────────────


class V2Matcher:
    """v2's `_extract_named_ports`: longest-first word-boundary match of lower-cased
    PortWatch names and their fragments split on '-', ' - ' and '/'."""

    SKIP = {"united states", "usa"}

    def __init__(self, names: list[str]):
        aliases = []
        for n in sorted({n for n in names if len(n) >= 4}):
            aliases.append((n.lower(), n))
            for sep in (" - ", "-", "/"):
                if sep in n:
                    for frag in n.split(sep):
                        frag = frag.strip()
                        if len(frag) >= 4 and frag.lower() not in self.SKIP:
                            aliases.append((frag.lower(), n))
        self.aliases = sorted(aliases, key=lambda x: len(x[0]), reverse=True)

    def extract(self, text: str) -> list[tuple[str, ...]]:
        q, found, spans = text.lower(), [], []
        for alias, name in self.aliases:
            for m in re.finditer(rf"(?<![a-z]){re.escape(alias)}(?![a-z])", q):
                a, b = m.span()
                if any(s <= a < e or s < b <= e for s, e in spans):
                    continue
                spans.append((a, b))
                found.append((a, (name,)))
        return [ports for _, ports in sorted(found)]


def _extractor(obj):
    if not isinstance(obj, PortResolver):
        return obj.extract

    def extract(text: str) -> list[tuple[str, ...]]:
        found: list[tuple[str, ...]] = []
        for m in obj.extract(text):
            if m.kind == "group":
                found += [(p,) for p in m.ports]
            elif m.kind != "area":
                found.append(m.ports)
        return found

    return extract


def area_mentions(rows: list[dict], resolver: PortResolver) -> list[dict]:
    """Areas the resolver found ("Puget Sound"); they are not scored as port mentions."""
    return [{"text": r["text"], "gold": r["ports"], "area": m.text, "ports": list(m.ports)}
            for r in rows for m in resolver.extract(r["text"]) if m.kind == "area"]


def mention_scores(rows: list[dict], extract) -> tuple[dict, list[dict]]:
    tp = fp = fn = 0
    exact = neg_fp = neg_n = amb_ok = amb_n = pos_n = 0
    errors = []
    for r in rows:
        gold = set(r["ports"])
        found = extract(r["text"])
        resolved = {p[0] for p in found if len(p) == 1}
        flagged = [set(p) for p in found if len(p) > 1]
        if r.get("ambiguous"):
            amb_n += 1
            ok = any(gold <= f or f <= gold and len(f) > 1 for f in flagged) and not (resolved & gold)
            amb_ok += ok
            if not ok:
                errors.append({"kind": "ambiguous", "text": r["text"], "gold": sorted(gold),
                               "found": [sorted(p) for p in found]})
            continue
        if not gold:
            neg_n += 1
            hit = bool(found)
            neg_fp += hit
            if hit:
                errors.append({"kind": "false_positive", "text": r["text"], "gold": [],
                               "found": [sorted(p) for p in found]})
            continue
        pos_n += 1
        tp += len(resolved & gold)
        fp += len(resolved - gold)
        fn += len(gold - resolved)
        ok = resolved == gold and not flagged
        exact += ok
        if not ok:
            errors.append({"kind": "mismatch", "text": r["text"], "gold": sorted(gold),
                           "found": [sorted(p) for p in found]})
    precision = tp / (tp + fp) if tp + fp else float("nan")
    recall = tp / (tp + fn) if tp + fn else float("nan")
    return {
        "sentences_with_ports": pos_n, "precision": precision, "recall": recall,
        "f1": 2 * precision * recall / (precision + recall) if precision + recall else 0.0,
        "exact_sentences": exact / pos_n if pos_n else float("nan"),
        "no_port_sentences": neg_n, "false_positive_rate": neg_fp / neg_n if neg_n else float("nan"),
        "ambiguous_sentences": amb_n, "ambiguity_reported": amb_ok / amb_n if amb_n else float("nan"),
    }, errors


def evaluate_mentions(rows: list[dict], registry_rows: list[dict]) -> tuple[pd.DataFrame, dict]:
    variants = {
        "v2 matcher (names and fragments)": V2Matcher([p["name"] for p in registry_rows]),
        "names only": PortResolver(registry_rows, curated=False, fuzzy=False, context=False),
        "names + curated aliases": PortResolver(registry_rows, fuzzy=False, context=False),
        "names + aliases + typos": PortResolver(registry_rows, context=False),
        "names + aliases + typos + context (shipped)": PortResolver(registry_rows),
    }
    out, errors = [], {}
    for name, obj in variants.items():
        scores, errs = mention_scores(rows, _extractor(obj))
        out.append({"variant": name, **scores})
        errors[name] = errs
    return pd.DataFrame(out), errors


# ── 2. intents ────────────────────────────────────────────────────────────────


@dataclass
class Majority:
    label: str
    name: str = "majority class"

    def predict(self, texts: list[str]) -> list[str]:
        return [self.label] * len(texts)


def _bootstrap_accuracy(correct: np.ndarray, n_boot: int = 2000, seed: int = 7) -> tuple[float, float]:
    rng = np.random.default_rng(seed)
    stats = [correct[rng.integers(0, len(correct), len(correct))].mean() for _ in range(n_boot)]
    return float(np.quantile(stats, 0.025)), float(np.quantile(stats, 0.975))


def evaluate_intents(rows: list[dict], resolver: PortResolver) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    texts, labels = intents.load_examples()
    learned = intents.IntentModel(resolver=resolver).fit(texts, labels)
    rules = intents.KeywordIntentModel(resolver)
    models = {
        "majority class": Majority(Counter(labels).most_common(1)[0][0]),
        "keyword rules": rules,
        "tf-idf + logistic regression": learned,
        "hybrid (shipped)": intents.HybridIntentModel(learned, rules),
    }
    x = [r["text"] for r in rows]
    y = np.array([r["intent"] for r in rows])
    summary, per_class, confusion = [], {}, None
    for name, m in models.items():
        pred = np.array(m.predict(x))
        correct = pred == y
        lo, hi = _bootstrap_accuracy(correct)
        summary.append({"model": name, "accuracy": correct.mean(), "accuracy_lo": lo, "accuracy_hi": hi,
                        "macro_f1": f1_score(y, pred, average="macro", labels=list(intents.INTENTS),
                                             zero_division=0)})
        per_class[name] = f1_score(y, pred, average=None, labels=list(intents.INTENTS), zero_division=0)
        if name == "hybrid (shipped)":
            confusion = pd.crosstab(pd.Series(y, name="true"), pd.Series(pred, name="predicted"))
    pc = pd.DataFrame(per_class, index=list(intents.INTENTS)).reset_index().rename(columns={"index": "intent"})
    return pd.DataFrame(summary), pc, confusion


# ── 3. advisor, offline ───────────────────────────────────────────────────────


def evaluate_advisor(rows: list[dict], advisor: agent.Advisor) -> tuple[pd.DataFrame, pd.DataFrame]:
    out = []
    for r in rows:
        exp = r.get("expect", {})
        a = advisor.answer(r["question"])
        gold_ports = set(r.get("ports") or [])
        if "must_clarify" in exp:  # second test set: stated explicitly
            ambiguous = bool(exp["must_clarify"])
        else:  # first test set: written in the notes
            ambiguous = len(gold_ports) > 1 and "clarif" in exp.get("notes", "").lower()
        checks = {"intent": a.intent == r["intent"], "grounded": bool(a.grounding.get("grounded"))}
        if exp.get("must_refuse"):
            checks["refused"] = a.intent == "out_of_scope" and not a.tool_calls
        if ambiguous:
            checks["asked_which_port"] = "?" in a.answer and not a.tool_calls or len(a.ports) == 0
        elif exp.get("must_name_ports") and gold_ports:
            checks["ports"] = gold_ports <= set(a.ports)
        if exp.get("must_state_data_date") and not exp.get("must_refuse") and a.as_of:
            checks["states_date"] = a.as_of in a.answer
        out.append({"id": r["id"], "question": r["question"], "expected_intent": r["intent"],
                    "got_intent": a.intent, "answer_ports": ", ".join(a.ports), **{k: bool(v) for k, v in checks.items()},
                    "passed": all(checks.values())})
    detail = pd.DataFrame(out)
    check_cols = [c for c in ("intent", "ports", "asked_which_port", "refused", "states_date", "grounded", "passed")
                  if c in detail]
    summary = pd.DataFrame([{"check": c, "applies_to": int(detail[c].notna().sum()),
                             "pass_rate": float(detail[c].dropna().astype(bool).mean())} for c in check_cols])
    return summary, detail


# ── 4. number check ───────────────────────────────────────────────────────────


def _drafts(ports: list[str]) -> list[offline.Drafted]:
    drafts = []
    for p in ports:
        for fn in (offline.status, offline.forecast, offline.wait_time, offline.history):
            d = fn(p)
            if d.calls and all(c["ok"] for c in d.calls):
                drafts.append(d)
    return drafts


def evaluate_grounding(ports: list[str], seed: int = 11, units: bool = True) -> tuple[pd.DataFrame, dict]:
    rng = random.Random(seed)
    rows, originals, rounded_fp, fabricated = [], [], [], []
    for d in _drafts(ports):
        def flagged(text: str, d: offline.Drafted = d) -> bool:
            return not agent.check(text, d.calls, "", d.quoted, units=units).grounded

        originals.append(flagged(d.text))
        # allowed rewrite: every decimal rounded to a whole number
        rounded = re.sub(r"(?<![\w.])(\d+)\.(\d+)(?![\w.])", lambda m: str(round(float(m.group(0)))), d.text)
        rounded_fp.append(flagged(rounded))
        fake = f"{d.text} Another {rng.randint(23, 97)} ships are expected."
        fabricated.append(flagged(fake))
        claims = [c for c in grounding.claims(d.text, d.quoted) if c.value >= 1]
        if not claims:
            continue
        claim = rng.choice(claims)
        known = grounding.evidence([c.get("result") for c in d.calls])
        for delta in PERTURBATIONS:
            v = claim.value * (1 + delta)
            digits = f"{v:.{claim.decimals}f}"
            if float(digits) == claim.value:
                continue  # the change disappears at the precision written
            new_text = digits + ("%" if claim.percent else "")
            changed = d.text[: claim.start] + new_text + d.text[claim.end :]
            # a changed number that happens to equal another number in the evidence cannot be caught
            twin = grounding.Claim(new_text, float(digits), claim.decimals, claim.percent, unit=claim.unit)
            collides = grounding.supported(twin, known, units)
            rows.append({"delta": delta, "unit": claim.unit or "none", "collides_with_evidence": collides,
                         "flagged": flagged(changed)})
    table = pd.DataFrame(rows)
    clean = table[~table["collides_with_evidence"]]
    by_delta = table.groupby("delta").agg(cases=("flagged", "size"), flagged=("flagged", "mean"),
                                          collide_share=("collides_with_evidence", "mean")).reset_index()
    by_delta["flagged_if_no_collision"] = by_delta["delta"].map(clean.groupby("delta")["flagged"].mean())
    extra = {"answers": len(originals), "original_flagged": float(np.mean(originals)),
             "rounded_rewrite_flagged": float(np.mean(rounded_fp)),
             "fabricated_sentence_flagged": float(np.mean(fabricated))}
    return by_delta, extra


# ── report ────────────────────────────────────────────────────────────────────


def _relative(path: Path) -> str:
    """The path from the repository root, so reports do not record where the repo lives."""
    try:
        return str(Path(path).resolve().relative_to(EVAL_DIR.parents[2]))
    except ValueError:
        return Path(path).name


def run(eval_dir: Path = EVAL_DIR, out_dir: Path = REPORT_DIR, note: str = "") -> Path:
    """Score everything on the test files in `eval_dir`; write the report to `out_dir`.

    `note` goes at the top of the report: say there whether the test set was still
    unseen when this ran, or had already been used for error analysis.
    """
    from dockwise.serving import service
    from dockwise.serving.snapshot import load as load_snapshot

    snap = load_snapshot()
    registry_rows = snap.ports.to_dict("records")
    resolver = PortResolver(registry_rows)
    out_dir.mkdir(parents=True, exist_ok=True)
    shown = _relative(eval_dir)
    results: dict = {"snapshot_as_of": snap.as_of.isoformat(), "eval_dir": shown, "note": note}
    sections = [f"# NLP evaluation\n\nSnapshot {snap.as_of}. Test files: `{shown}`.\n"]
    if note:
        sections.append(f"{note}\n")

    mentions = load_jsonl(eval_dir / "port_mentions.jsonl")
    m_table, m_errors = evaluate_mentions(mentions, registry_rows)
    results["mentions"] = m_table.to_dict("records")
    sections.append(f"## Port mentions ({len(mentions)} sentences)\n\n{md_table(m_table)}\n")
    shipped = m_errors["names + aliases + typos + context (shipped)"]
    (out_dir / "mention_errors.json").write_text(json.dumps(shipped, indent=1))
    areas = area_mentions(mentions, resolver)
    results["area_mentions"] = areas
    if areas:
        listed = "\n".join(f"- {a['text']!r}: {a['area']} -> {', '.join(a['ports'])} (gold: {a['gold'] or 'none'})"
                           for a in areas)
        sections.append(f"Areas found, not scored as port mentions:\n\n{listed}\n")

    ints = load_jsonl(eval_dir / "intents.jsonl")
    i_table, i_classes, i_conf = evaluate_intents(ints, resolver)
    results["intents"] = i_table.to_dict("records")
    results["intent_f1_by_class"] = i_classes.to_dict("records")
    sections.append(f"## Intents ({len(ints)} questions)\n\n{md_table(i_table)}\n\n### F1 by intent\n\n"
                    f"{md_table(i_classes)}\n\n### Confusion, hybrid (rows: true intent)\n\n"
                    f"{md_table(i_conf.reset_index())}\n")

    qs = load_jsonl(eval_dir / "advisor_questions.jsonl")
    a_summary, a_detail = evaluate_advisor(qs, agent.Advisor(None, resolver=resolver))
    results["advisor_offline"] = a_summary.to_dict("records")
    a_detail.to_csv(out_dir / "advisor_detail.csv", index=False)
    sections.append(f"## Advisor, offline templates ({len(qs)} questions)\n\n{md_table(a_summary)}\n")

    monitored = [p["port"] for p in service.list_ports()["ports"]]
    g_table, g_extra = evaluate_grounding(monitored)
    results["grounding"] = {"by_delta": g_table.to_dict("records"), **g_extra}
    g_plain, g_plain_extra = evaluate_grounding(monitored, units=False)
    results["grounding_without_units"] = {"by_delta": g_plain.to_dict("records"), **g_plain_extra}
    sections.append(
        f"## Number check ({g_extra['answers']} grounded answers)\n\nUnchanged answers flagged: "
        f"{g_extra['original_flagged']:.1%}. Decimals rounded to whole numbers (allowed) flagged: "
        f"{g_extra['rounded_rewrite_flagged']:.1%}. An invented sentence with a new number flagged: "
        f"{g_extra['fabricated_sentence_flagged']:.1%}.\n\nOne number changed by a relative amount:\n\n"
        f"{md_table(g_table)}\n"
    )
    sections.append(
        f"## Number check without the unit rule\n\n{md_table(g_plain)}\n\nUnchanged answers flagged: "
        f"{g_plain_extra['original_flagged']:.1%}; invented sentence flagged: "
        f"{g_plain_extra['fabricated_sentence_flagged']:.1%}.\n"
    )
    (out_dir / "results.json").write_text(json.dumps(results, indent=1, default=float))
    path = out_dir / "report.md"
    path.write_text("\n".join(sections))
    return path
