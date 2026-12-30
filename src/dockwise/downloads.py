"""Ready-made data, so nobody needs the 260 GB build to run or improve DockWise.

Two archives are attached to a GitHub release:

    demo        one serving snapshot (about 2 MB): enough for the API, the advisor and the
                frontend. `dockwise demo` installs it and makes it the current snapshot.
    data pack   the label tables behind it (about 12 MB): port-day queues, waits and berth
                calls, the ship register, the BTS series, and the model cards to compare
                with. `dockwise data-pack` installs it; the models train on it.

Each archive is pinned by its SHA-256, so a changed or cut-off download is refused. A new
release is made with `build()` (see docs/RELEASING.md), which prints the values for ASSETS.

The archives hold no PortWatch call counts: the data pack fetches PortWatch's port list and
disruption records from the IMF itself. Sources and terms: DATA_LICENSES.md, in each archive.
"""

from __future__ import annotations

import gzip
import hashlib
import io
import json
import logging
import os
import shutil
import tarfile
import tempfile
from dataclasses import dataclass
from pathlib import Path

import httpx
import pandas as pd

from dockwise import config
from dockwise.models.compare import REFERENCE_DIR
from dockwise.serving import snapshot

logger = logging.getLogger(__name__)

RELEASE = "data-2026-09-30"
BASE_URL = f"https://github.com/ChariPramod/DockWise/releases/download/{RELEASE}"
LICENCES = "DATA_LICENSES.md"
DEMO_DIR = "demo"  # under serving/snapshots; not a data date, so it can't be taken for a built one
LABEL_FILES = ("port_day.parquet", "episodes.parquet", "vessels.parquet", "vessels_check.json",
               "validation_bts.parquet")
PORTWATCH_COLUMNS = ("calls_total", "calls_container", "calls_cargo", "calls_tanker")


@dataclass(frozen=True)
class Asset:
    file: str
    sha256: str


ASSETS = {
    "demo": Asset("dockwise-demo-2026-09-30.tar.gz", "f34d7553d072a1156e68f1c3b19e939ed74e41a326091f9f5d0f3e62a5e4ae17"),
    "data-pack": Asset("dockwise-data-pack-2026-09-30.tar.gz", "244279be6eb1f3ee8e65afb064a0d426bbbfad3b6df537ae1870de90c27dfb70"),
}


class DownloadError(RuntimeError):
    """The archive could not be fetched, or is not the one this version expects."""


class ExistingDataError(RuntimeError):
    """Installing would replace data that did not come from a download."""


def _open(asset: Asset, source: str | None) -> bytes:
    """The archive's bytes, from `source` (a folder or a base URL) or the release, checked."""
    base = source or os.environ.get("DOCKWISE_DOWNLOADS", BASE_URL)
    try:
        if base.startswith(("http://", "https://")):
            r = httpx.get(f"{base.rstrip('/')}/{asset.file}", follow_redirects=True, timeout=60,
                          headers={"User-Agent": config.USER_AGENT})
            r.raise_for_status()
            data = r.content
        else:
            data = (Path(base) / asset.file).read_bytes()
    except (httpx.HTTPError, OSError) as exc:
        raise DownloadError(f"could not get {asset.file} from {base}: {exc}") from exc
    found = hashlib.sha256(data).hexdigest()
    if found != asset.sha256:
        raise DownloadError(f"{asset.file} from {base} has SHA-256 {found}, not {asset.sha256}: not installed")
    return data


def _unpack(data: bytes, into: Path) -> None:
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as tar:
        tar.extractall(into, filter="data")


def install_demo(source: str | None = None, *, force: bool = False) -> Path:
    """Install the demo snapshot and make it current. Refuses to replace a snapshot of your own
    as the current one unless `force`; that snapshot stays on disk either way."""
    target = snapshot.SNAPSHOTS_DIR / DEMO_DIR
    try:
        current = snapshot.current_path()
    except FileNotFoundError:
        current = None
    if current is not None and current.name != DEMO_DIR and not force:
        raise ExistingDataError(f"{current.name} is the current snapshot. Use --force to serve the demo instead "
                                "(your snapshot is kept, and `dockwise serve publish` makes a new current one)")
    data = _open(ASSETS["demo"], source)
    snapshot.SNAPSHOTS_DIR.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=snapshot.SNAPSHOTS_DIR, suffix=".part") as tmp:
        _unpack(data, Path(tmp))
        if target.exists():
            shutil.rmtree(target)
        shutil.move(Path(tmp) / DEMO_DIR, target)
    snapshot.CURRENT_FILE.write_text(json.dumps({"path": snapshot._pointer_path(target.relative_to(snapshot.SERVING_DIR))}))
    return target


def install_data_pack(source: str | None = None, *, force: bool = False) -> list[Path]:
    """Install the label tables, the BTS series and the reference model cards. Refuses to
    overwrite label tables that are already there unless `force`."""
    from dockwise.ingest import bts
    from dockwise.labels import port_day

    labels = port_day.PORT_DAY_FILE.parent
    present = [n for n in LABEL_FILES if (labels / n).exists()]
    if present and not force:
        raise ExistingDataError(f"{labels} already has {', '.join(present)}. Use --force to overwrite them, or set "
                                "DOCKWISE_DATA_DIR to another folder")
    data = _open(ASSETS["data-pack"], source)
    written = []
    with tempfile.TemporaryDirectory() as tmp:
        _unpack(data, Path(tmp))
        for sub, target in (("labels", labels), ("bts", bts.FILE.parent), ("reference", REFERENCE_DIR)):
            for path in sorted(p for p in (Path(tmp) / sub).rglob("*") if p.is_file()):
                out = target / path.relative_to(Path(tmp) / sub)
                out.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(path, out)
                written.append(out)
    return written


def _archive(root: Path, out: Path) -> str:
    """A .tar.gz of `root` whose bytes depend only on the files, and its SHA-256."""
    buffer = io.BytesIO()
    with tarfile.open(fileobj=buffer, mode="w", format=tarfile.PAX_FORMAT) as tar:
        for path in sorted(p for p in root.rglob("*") if p.is_file()):
            info = tarfile.TarInfo(str(path.relative_to(root)))
            info.size, info.mode = path.stat().st_size, 0o644
            with path.open("rb") as handle:
                tar.addfile(info, handle)
    out.write_bytes(gzip.compress(buffer.getvalue(), mtime=0))
    return hashlib.sha256(out.read_bytes()).hexdigest()


def build(out_dir: Path, licences: Path) -> dict[str, str]:
    """Make both archives from the current snapshot and the label tables. Returns file -> SHA-256."""
    from dockwise.ingest import bts
    from dockwise.labels import port_day

    out_dir.mkdir(parents=True, exist_ok=True)
    current = snapshot.current_path()
    made = {}
    with tempfile.TemporaryDirectory() as tmp:
        demo, pack = Path(tmp) / "demo", Path(tmp) / "pack"
        shutil.copytree(current, demo / DEMO_DIR)
        ports = pd.read_parquet(demo / DEMO_DIR / "ports.parquet")
        ports.drop(columns=[c for c in PORTWATCH_COLUMNS if c in ports.columns]).to_parquet(
            demo / DEMO_DIR / "ports.parquet", index=False)
        shutil.copyfile(licences, demo / DEMO_DIR / LICENCES)
        for name in LABEL_FILES:
            (pack / "labels").mkdir(parents=True, exist_ok=True)
            shutil.copyfile(port_day.PORT_DAY_FILE.parent / name, pack / "labels" / name)
        (pack / "bts").mkdir()
        shutil.copyfile(bts.FILE, pack / "bts" / bts.FILE.name)
        for card in sorted(snapshot.MODELS_DIR.glob("*/card.json")):
            (pack / "reference" / card.parent.name).mkdir(parents=True)
            shutil.copyfile(card, pack / "reference" / card.parent.name / "card.json")
        shutil.copyfile(licences, pack / "reference" / LICENCES)
        for key, root in (("demo", demo), ("data-pack", pack)):
            made[ASSETS[key].file] = _archive(root, out_dir / ASSETS[key].file)
    return made
