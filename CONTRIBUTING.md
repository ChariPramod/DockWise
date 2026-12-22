# Contributing to DockWise

Thank you for helping. DockWise measures how many ships are waiting for a berth
at US ports, from public data. You don't need to know shipping, and you don't
need the full data to be useful: most work runs on a 2 MB or a 12 MB download.

## Set it up

You need [git](https://git-scm.com/), [uv](https://docs.astral.sh/uv/) (it
installs Python for you) and [Node 22.12 or newer](https://nodejs.org/).

```bash
git clone https://github.com/ChariPramod/DockWise.git
cd DockWise
uv sync                          # Python environment, about a minute
uv run dockwise demo             # a ready-made snapshot, about 2 MB
uv run dockwise serve api        # http://127.0.0.1:8000/docs
```

In a second terminal:

```bash
cd DockWise/frontend
npm ci
npm run dev                      # http://localhost:5173 (use localhost, not 127.0.0.1)
```

You should see a map of US ports with data for 30 September 2026. Ask the
advisor something too:

```bash
uv run dockwise advisor ask "How many ships are waiting at Savannah?"
```

No account, key or paid service is needed for any of this. CI runs the Python tests on Linux, Windows and macOS.

## Pick the data you need

| Tier | Get it with | Size | Enough for |
|---|---|---|---|
| none | nothing | 0 | the unit tests; most Python fixes |
| **demo** | `uv run dockwise demo` | 2 MB | the API, the advisor and the frontend |
| **data pack** | `uv run dockwise data-pack` | 12 MB | the models and most experiments |
| one month | the commands in the [README](README.md#build-it-from-the-sources) | about 8 GB downloaded | the pipeline from raw ship positions to labels |
| full build | [PLAN, Appendix A](docs/PLAN.md#appendix-a-reproduce-everything) | about 260 GB downloaded, 14 GB kept | changes to the label rules, scored over the whole period |

Each issue says which tier it needs. The data keeps the terms of its sources
([DATA_LICENSES.md](DATA_LICENSES.md)).

## The baseline to build on

The data pack holds the label tables behind the published results, and the
published model cards. Check that you get the same scores before you change
anything:

```bash
uv run dockwise data-pack
uv run dockwise models run anomaly labels     # a few seconds
uv run dockwise models compare                # "same as the reference"
uv run dockwise models run                    # everything; 6 minutes on an Apple M5, longer on older machines
```

Then change the code, run the model again, and `models compare` lists every
number that moved. Read the card's `gate` too: a model is served only when it
beats the best simple rule.

To see your models in the app, publish a snapshot of them:

```bash
uv run dockwise serve publish --as-of 2026-09-30
uv run dockwise serve api
```

This snapshot has no list of ships, because the data pack holds no ship
positions. `uv run dockwise demo --force` goes back to the demo.

## Make a change

1. **Find an issue.** [Good first issues](https://github.com/ChariPramod/DockWise/labels/good%20first%20issue)
   are small and have a clear end. Comment that you would like it, so two people
   don't do the same work. If you hear nothing in two days, go ahead. If you stop
   working on it, say so.
2. **For anything large, or without an issue, open one first.** It saves you
   from building something that can't be merged.
3. **Branch from `main`** and keep one topic per pull request.
4. **Run the checks** that match what you touched:

   ```bash
   uv run ruff check src tests                             # Python style
   uv run pytest -q                                        # Python tests, offline
   cd frontend && npm run lint && npm test && npm run build  # frontend
   ```

   Don't run `ruff format` or another formatter over whole files: it buries your
   change.
5. **Open the pull request.** Say what changed and how you checked it. A draft
   is fine if you want early comments. CI runs the same checks.

A test for each bug you fix and each rule you add is expected. Tests use made-up
data and no network.

## Rules for models and measurements

These keep the numbers honest, so they are not negotiable in review.

* **Beat the simple rule first.** Every model is compared with the simplest
  thing that could work. A more complex one is served only if it wins.
* **Test data is not tuning data.** Choose thresholds and settings on the
  development period that the write-up names. Report the test period once. If you
  looked at test results before choosing, say so.
* **Don't read the question sets in `tests/data/nlp_eval/` and
  `tests/data/nlp_eval_v2/`** if you work on the advisor or the port matcher.
  They measure how it does on questions nobody tuned it on. Skip sections 5, 7
  and 9 of [EXP-07](docs/experiments/EXP-07-nlp.md) and its reports in
  `docs/experiments/results/` too: they quote some of the questions.
* **Only use what was known at the time.** A forecast made on Monday can't use
  Tuesday's data.
* **Write down failures.** An experiment that didn't help is a result. The
  shape of a write-up is in [docs/experiments/README.md](docs/experiments/README.md).

## Data, keys and privacy

* Never commit keys, `.env` files or downloaded data.
* Check a new source's terms before you add it, and add a row to
  [DATA_LICENSES.md](DATA_LICENSES.md).
* Publish counts, not live positions of single ships. Several AIS networks forbid
  passing positions on.
* Tests and CI must not call paid services.

## AI tools

You may use them. You are responsible for what you submit: read it, run it, and
be ready to explain it. Don't open pull requests or issues you haven't checked
yourself.

## Who decides

[@ChariPramod](https://github.com/ChariPramod) maintains the project: triages issues, reviews and merges
pull requests, and makes the final call. Open decisions are listed in
[PLAN, section 12](docs/PLAN.md#12-open-decisions); your view on them is welcome in the
matching issue. People who contribute well over time will be asked to help
maintain it.

By contributing you agree that your work is published under the
[MIT licence](LICENSE), and to follow the [code of conduct](CODE_OF_CONDUCT.md).

## Find your way around

* [README](README.md): what it measures and how well.
* [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how it fits together, with a code map.
* [docs/experiments/](docs/experiments/README.md): what was tested and what came out.
* [frontend/README.md](frontend/README.md): the web app.
* `legacy/` is the project's earlier version, kept for comparison. Please don't change it.

Stuck on setup? Open a "Question or setup problem" issue with the command and its full output.
