<!-- One topic per pull request. A draft is fine. -->

**What changed and why**

Closes #

**How I checked it**

<!-- Commands you ran and what came out. For the frontend, add a screenshot. -->

- [ ] `uv run ruff check src tests` and `uv run pytest -q` pass (Python)
- [ ] `npm run lint`, `npm test` and `npm run build` pass (frontend)
- [ ] There is a test for the new behaviour or the bug
- [ ] Documents that this changes are updated

**If it changes a model, a label rule or a published number**

<!-- Otherwise delete this part. -->

- Baseline it was compared with, and the result of `dockwise models compare`:
- Data used to choose settings, and data used for the final score:
- [ ] I did not tune on test data or on the question sets in `tests/data/`
