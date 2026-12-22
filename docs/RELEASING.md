# Releasing data

For the maintainer. `dockwise demo` and `dockwise data-pack` download two
archives from a GitHub release and check them against the SHA-256 values in
`src/dockwise/downloads.py`. Make a new release after a new build of the labels
and models:

1. Publish the snapshot: `uv run dockwise serve publish --as-of <data date>`.
2. In `src/dockwise/downloads.py`, change the date in `RELEASE` and in both file names.
3. Build the archives:

   ```bash
   uv run python -c "
   from pathlib import Path
   from dockwise import downloads
   for file, sha in downloads.build(Path('release'), Path('DATA_LICENSES.md')).items():
       print(sha, file)"
   ```

   The same files always give the same bytes, so a second run must print the
   same values.
4. Put the two values in `ASSETS`, and try them in a clean clone:
   `uv run dockwise demo --source <the release folder>`.
5. Create the release with both files, then merge the change:

   ```bash
   gh release create data-<data date> release/*.tar.gz --title "Data to <data date>"
   ```

Never replace the files of an existing release: older checkouts pin their values.
Change `DATA_LICENSES.md` before step 3, because a copy goes into each archive.
