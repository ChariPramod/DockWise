import json

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from dockwise.serving import service
from dockwise.serving.snapshot import status_of


def test_status_levels_need_a_real_queue():
    assert status_of(0.4, p75=0.1, p90=0.3) == "normal"  # above the percentiles but under one ship
    assert status_of(1.5, p75=1.0, p90=3.0) == "elevated"
    assert status_of(3.5, p75=1.0, p90=3.0) == "high"
    assert status_of(9.0, p75=10.0, p90=15.0) == "normal"


def test_port_status_precomputes_comparisons(snapshot_env):
    out = service.port_status("savannah")
    assert out["port"] == "Savannah" and out["waiting"] == 12.4 and out["status"] == "elevated"
    assert out["vs_normal_pct"] == 46.0  # (12.4 - 8.5) / 8.5
    assert out["freshness"]["data_through"] == "2025-06-30" and out["freshness"]["live"] is False
    assert out["recent_anomalies"][0]["kind"] == "queue_surge"


def test_lookup_by_alias_and_ambiguity(snapshot_env):
    assert service.port_status("USSAV")["port"] == "Savannah"
    with pytest.raises(service.PortNotFound) as err:
        service.port_status("portland")
    assert set(err.value.candidates) == {"Portland, OR", "Portland, ME"}


def test_forecast_summary_and_wait_lookup(snapshot_env):
    fc = service.forecast("savannah")
    assert fc["available"] and len(fc["horizons"]) == 14
    assert fc["summary"]["horizon_days"] == 7 and fc["summary"]["direction"] == "rising"
    assert fc["model"] == "gbm_quantile_v1" and fc["horizons"][0]["model"] == "gbm_quantile_v1"
    assert service.forecast("charleston")["available"] is False
    wait = service.wait_estimate("savannah", length_m=330)
    assert wait["length_m"] == 350.0 and wait["probability_of_waiting"] == 0.62
    assert service.wait_estimate("charleston")["available"] is False


def test_forecast_label_names_the_method_of_each_run_of_horizons():
    f = pd.DataFrame({"horizon": range(1, 15),
                      "model": ["baseline:persistence"] + ["baseline:ar1"] * 12 + ["gbm_quantile_v1"]})
    assert service._model_spans(f) == ("baseline:persistence (day 1); baseline:ar1 (days 2-13); "
                                       "gbm_quantile_v1 (day 14)")
    assert service._model_spans(f.assign(model="baseline:ar1")) == "baseline:ar1"


def test_compare_and_rank(snapshot_env):
    out = service.compare(["savannah", "charleston", "atlantis"])
    assert [p["port"] for p in out["ports"]] == ["Savannah", "Charleston"]
    assert out["least_waiting"] == "Charleston" and out["not_found"][0]["query"] == "atlantis"
    ranked = service.rank(region="East Coast")["ports"]
    assert [p["port"] for p in ranked] == ["Savannah", "Charleston"]  # Portland, ME is not monitored


def test_api_endpoints(snapshot_env):
    from dockwise.api.app import create_app

    client = TestClient(create_app())
    assert client.get("/api/v3/health").json()["status"] == "ok"
    assert client.get("/api/v3/ports").json()["count"] == 3
    assert client.get("/api/v3/ports/savannah/queue?days=7").json()["stats"]["days"] == 7
    missing = client.get("/api/v3/ports/portland")
    assert missing.status_code == 404 and len(missing.json()["candidates"]) == 2
    assert client.get("/api/v3/compare?ports=savannah").status_code == 422
    chat = client.post("/api/v3/advisor/chat", json={"message": "hello", "session_id": "s1"})
    assert chat.status_code == 200 and chat.json()["intent"] == "smalltalk"


def test_api_without_snapshot(tmp_path, monkeypatch):
    from dockwise.api.app import create_app
    from dockwise.serving import snapshot

    monkeypatch.setattr(snapshot, "CURRENT_FILE", tmp_path / "missing.json")
    client = TestClient(create_app())
    assert client.get("/api/v3/health").json() == {"status": "no_snapshot"}
    assert client.get("/api/v3/ports").status_code == 503


def test_cards_are_strict_json_so_the_models_endpoint_cannot_fail(tmp_path, monkeypatch):
    from dockwise.models import common
    from dockwise.serving import snapshot

    monkeypatch.setattr(common, "MODELS_DIR", tmp_path)
    monkeypatch.setattr(snapshot, "MODELS_DIR", tmp_path)

    def strict(text):
        return json.loads(text, parse_constant=lambda c: pytest.fail(f"card contains {c}"))

    path = common.write_card("fresh", {"a": float("nan"), "b": [np.float64("inf"), 1.5],
                                       "c": {"d": np.float32("nan"), "e": 2}})
    card = strict(path.read_text())
    assert card["a"] is None and card["b"] == [None, 1.5] and card["c"] == {"d": None, "e": 2}

    (tmp_path / "old").mkdir()
    (tmp_path / "old" / "card.json").write_text('{"version": "v0", "skill": NaN, "half_life": Infinity}')
    cards = snapshot._model_cards()
    assert cards["old"] == {"version": "v0", "skill": None, "half_life": None}
    strict(json.dumps(cards, allow_nan=False))
