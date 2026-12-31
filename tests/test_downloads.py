"""The demo and data-pack archives: built, pinned, installed, and kept off a contributor's own data."""

import hashlib
import json
import tarfile
from dataclasses import replace

import pandas as pd
import pytest

from dockwise import downloads
from dockwise.ingest import bts
from dockwise.labels import port_day
from dockwise.serving import snapshot


@pytest.fixture
def lake(tmp_path, monkeypatch):
    """A small data folder with a snapshot, label tables and a model card, and archives made from it."""
    serving = tmp_path / "serving"
    monkeypatch.setattr(snapshot, "SERVING_DIR", serving)
    monkeypatch.setattr(snapshot, "SNAPSHOTS_DIR", serving / "snapshots")
    monkeypatch.setattr(snapshot, "CURRENT_FILE", serving / "current.json")
    monkeypatch.setattr(snapshot, "MODELS_DIR", tmp_path / "models")
    monkeypatch.setattr(port_day, "PORT_DAY_FILE", tmp_path / "labels" / "port_day.parquet")
    monkeypatch.setattr(bts, "FILE", tmp_path / "bts" / "freight_indicators.parquet")
    monkeypatch.setattr(downloads, "REFERENCE_DIR", tmp_path / "reference")

    own = serving / "snapshots" / "2026-01-31_20260201T000000"
    own.mkdir(parents=True)
    pd.DataFrame({"name": ["Houston"], "calls_total": [9], "calls_tanker": [4]}).to_parquet(own / "ports.parquet")
    (own / "manifest.json").write_text(json.dumps({"as_of": "2026-01-31"}))
    snapshot.CURRENT_FILE.write_text(json.dumps({"path": str(own.relative_to(serving))}))
    (tmp_path / "labels").mkdir()
    for name in downloads.LABEL_FILES:
        (tmp_path / "labels" / name).write_text(name)
    bts.FILE.parent.mkdir()
    bts.FILE.write_text("bts")
    (tmp_path / "models" / "wait_time").mkdir(parents=True)
    (tmp_path / "models" / "wait_time" / "card.json").write_text("{}")
    licences = tmp_path / "terms.md"
    licences.write_text("terms")

    out = tmp_path / "release"
    made = downloads.build(out, licences)
    monkeypatch.setattr(downloads, "ASSETS",
                        {k: replace(a, sha256=made[a.file]) for k, a in downloads.ASSETS.items()})
    return tmp_path


def test_archives_depend_only_on_their_files(lake):
    again = downloads.build(lake / "again", lake / "terms.md")
    assert again == {a.file: a.sha256 for a in downloads.ASSETS.values()}


def test_the_demo_leaves_out_portwatch_call_counts_and_carries_the_data_terms(lake):
    snapshot.CURRENT_FILE.unlink()
    path = downloads.install_demo(str(lake / "release"))
    assert snapshot.current_path() == path
    assert snapshot.CURRENT_FILE.read_text() == json.dumps({"path": "snapshots/demo"})
    assert pd.read_parquet(path / "ports.parquet").columns.tolist() == ["name"]
    assert (path / downloads.LICENCES).read_text() == "terms"


def test_the_demo_does_not_replace_your_own_snapshot_unless_forced(lake):
    own = snapshot.current_path()
    with pytest.raises(downloads.ExistingDataError, match=own.name):
        downloads.install_demo(str(lake / "release"))
    assert snapshot.current_path() == own
    downloads.install_demo(str(lake / "release"), force=True)
    assert snapshot.current_path().name == downloads.DEMO_DIR
    assert own.exists()
    downloads.install_demo(str(lake / "release"))  # a second install of the demo needs no force


def test_the_data_pack_does_not_overwrite_labels_unless_forced(lake):
    built = port_day.PORT_DAY_FILE
    built.write_text("my own build")
    with pytest.raises(downloads.ExistingDataError, match="port_day.parquet"):
        downloads.install_data_pack(str(lake / "release"))
    assert built.read_text() == "my own build"
    written = downloads.install_data_pack(str(lake / "release"), force=True)
    assert built.read_text() == "port_day.parquet"
    assert downloads.REFERENCE_DIR / "wait_time" / "card.json" in written


def test_a_changed_archive_is_refused_before_anything_is_written(lake):
    snapshot.CURRENT_FILE.unlink()
    archive = lake / "release" / downloads.ASSETS["demo"].file
    archive.write_bytes(archive.read_bytes() + b"x")
    with pytest.raises(downloads.DownloadError, match="SHA-256"):
        downloads.install_demo(str(lake / "release"))
    assert not (snapshot.SNAPSHOTS_DIR / downloads.DEMO_DIR).exists()
    assert not snapshot.CURRENT_FILE.exists()


def test_an_archive_cannot_write_outside_its_folder(lake, monkeypatch):
    evil = lake / "evil.tar.gz"
    with tarfile.open(evil, "w:gz") as tar:
        tar.add(lake / "terms.md", arcname="../escaped.md")
    sha = hashlib.sha256(evil.read_bytes()).hexdigest()
    monkeypatch.setitem(downloads.ASSETS, "demo", downloads.Asset(evil.name, sha))
    with pytest.raises(tarfile.OutsideDestinationError):
        downloads.install_demo(str(lake), force=True)
    assert not (snapshot.SNAPSHOTS_DIR / "escaped.md").exists()


def test_a_missing_archive_says_where_it_looked(lake):
    with pytest.raises(downloads.DownloadError, match="nowhere"):
        downloads.install_demo(str(lake / "nowhere"), force=True)
