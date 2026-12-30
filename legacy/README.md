# Legacy

`site/index.html` is the hand-written, single-file site that `webapp/` replaces.
It is unchanged apart from reading its data from `docs/`. To view it, serve the
repository root and open `/legacy/site/`:

```bash
python -m http.server
```

The original is still in `docs/index.html`, because GitHub Pages publishes from
that folder. Remove it only once Pages deploys `webapp/` instead.
