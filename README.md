# Space Weather Anomaly Detection

[![tests](https://github.com/chrishoangle/space-weather-anomaly-detection/actions/workflows/tests.yml/badge.svg)](https://github.com/chrishoangle/space-weather-anomaly-detection/actions/workflows/tests.yml)
[![daily detection](https://github.com/chrishoangle/space-weather-anomaly-detection/actions/workflows/daily.yml/badge.svg)](https://github.com/chrishoangle/space-weather-anomaly-detection/actions/workflows/daily.yml)

Detect anomalous events in NOAA solar wind and geomagnetic time series data
using unsupervised and semi-supervised methods.

## Motivation

Space weather events (coronal mass ejections, solar flares, high-speed streams)
can damage satellites, disrupt GPS, and affect power grids. Reliable early
detection of anomalous solar wind behavior enables mitigation.

## Approach

1. Ingest historical solar wind and geomagnetic data from NOAA SWPC / NASA
   OMNIWeb.
2. Establish baseline behavior via statistical characterization.
3. Apply anomaly detection methods (3σ statistical process control and
   Isolation Forest, behind one shared detector interface) to identify
   deviations.
4. Validate detected anomalies against known geomagnetic storm events.
5. Deploy an interactive dashboard for real-time monitoring.

## Status

| Component | State |
| --- | --- |
| Data loaders (NOAA real-time, NASA OMNIWeb historical) | Done: `src/data_loader.py` |
| Exploratory notebooks | Done: `notebooks/01_exploratory.ipynb`, `notebooks/02_historical_analysis.ipynb` |
| Preprocessing / feature engineering | Done: `src/preprocessing.py` |
| Baseline anomaly detector (statistical process control) | Done: `src/models.py`, `notebooks/03_baseline_detection.ipynb` |
| Ground-truth storm catalog | Done: `data/storm_catalog.csv` |
| CI (ruff + pytest on 3.11/3.12/3.13) | Done: `.github/workflows/tests.yml` |
| Evaluation module (event-wise + point-wise) | Done: `src/evaluation.py`, 46 tests |
| Isolation Forest detector | Done: `src/models.py`, 17 tests |
| Detector comparison + results write-up | Done: [`RESULTS.md`](RESULTS.md) |
| Automated daily detection job | Done: `.github/workflows/daily.yml` |
| Streamlit dashboard | Done: `app.py` |
| Storm onset times for lead-time metrics | **Open**: `onset_utc` blank, so no lead-time results |
| Evaluation across all five storm windows | Done: [`RESULTS.md`](RESULTS.md) section 4 |
| Operating-point and held-out re-analysis | Done: [`RESULTS.md`](RESULTS.md) sections 4.6 to 4.8 |
| Interactive site on GitHub Pages | Done: `docs/`, `scripts/export_web_data.py` |

See [ROADMAP.md](ROADMAP.md) for the milestone plan and design decisions.

## Repository Layout

- `src/data_loader.py`: NOAA SWPC and NASA OMNIWeb loaders with local caching.
- `src/preprocessing.py`: Gap interpolation, rolling statistics, first
  difference / rate of change, dynamic pressure, and quiet-baseline z-scores.
- `src/models.py`: `StatisticalProcessControlDetector`, a sigma-threshold
  detector fitted on a quiet reference window.
- `src/evaluation.py`: Event-wise and point-wise validation metrics against
  the storm catalog, plus quiet-time false-alarm rate and detection lead time.
- `data/storm_catalog.csv`: Ground-truth geomagnetic storm events.
- `app.py`: Streamlit dashboard (live NOAA mode and historical storm mode).
- `scripts/compare_detectors.py`: Head-to-head detector comparison; writes
  `reports/`.
- `scripts/run_daily_detection.py`: Unattended detection run for CI.
- `notebooks/01_exploratory.ipynb`: Initial data exploration and visualization.
- `notebooks/02_historical_analysis.ipynb`: Deeper historical analysis of the
  March 2015 storm window.
- `notebooks/03_baseline_detection.ipynb`: Baseline anomaly detection
  walkthrough with quantitative evaluation.
- `scripts/fetch_historical_data.py`: CLI helper for pulling OMNIWeb ranges.
- `scripts/fetch_noaa_data.py`: CLI helper for pulling NOAA real-time products.
- `scripts/_build_baseline_notebook.py`: Regenerates
  `notebooks/03_baseline_detection.ipynb` from a plain-Python cell definition
  and executes it.
- `tests/test_preprocessing.py`: Unit tests for the preprocessing module.
- `tests/test_evaluation.py`: Specification tests for the evaluation module.
- `tests/test_models.py`: Detector tests: index alignment, NaN handling,
  reproducibility, interface parity.
- `tests/test_daily_detection.py`: Operational contract of the unattended job.
- `webapp/`: Next.js site with the storm replay (see "Web App" below).
- `film/`: Remotion project that draws the film on the home page.
- `legacy/`: The single-file site that `webapp/` replaces.

## Web App

`webapp/` is a static Next.js site with four pages: an overview, a replay that
plays a storm month hour by hour, a detail page for each alert, and an
explanation of the method. It has no server.
The Python scripts write detector scores to `docs/storms.json`, and the browser
applies the threshold and scores the result.

```bash
cd webapp
npm install
npm run dev          # http://localhost:3000
npm run test:e2e     # builds the site, then runs the Playwright tests
npm run screenshots  # needs the dev server running
```

Because scoring is re-implemented in TypeScript, `webapp/tests/parity.spec.ts`
compares it with `src/evaluation.py` across 210 combinations of storm, detector,
threshold and tolerance. After any change to the detectors or the evaluation,
regenerate the inputs:

```bash
python scripts/export_web_data.py
python webapp/scripts/export_parity_fixture.py
```

For the film on the home page, `film/` draws March 2015 from `docs/storms.json`
and scores it with the same TypeScript as the replay. The finished files are
committed in `webapp/public/film/`, so building the site does not require
Remotion. After any change to the storm data or the detectors, render it again:

```bash
cd film
npm install
npm run render       # three sizes, each checked against a 5 MB limit
```

Remotion is free for individuals and small companies. Larger companies need a
[licence](https://github.com/remotion-dev/remotion/blob/main/LICENSE.md).

`.github/workflows/deploy-webapp.yml` tests the site and publishes it to GitHub
Pages when a change to it or its data reaches `main`. It needs **Settings →
Pages → Source** set to **GitHub Actions**.

## Setup

```bash
python -m venv venv
source venv/bin/activate
pip install -r requirements-dev.txt   # runtime deps + pytest/jupyter
```

Runtime-only installs (e.g. for the dashboard) can use `requirements.txt`.

## Reproducing the Analyses

The OMNIWeb loader caches every response under `data/raw/omniweb/`, so once
the raw text has been fetched you can rerun everything offline.

**Exploratory notebook (`01_exploratory.ipynb`)**: realtime NOAA products.
Launch Jupyter and run all cells:

```bash
jupyter notebook notebooks/01_exploratory.ipynb
```

**Historical March 2015 analysis (`02_historical_analysis.ipynb`)**: hourly
OMNI2 data across the St. Patrick's Day storm window. Same instructions;
first run will fetch the data, subsequent runs use the cache.

**Baseline detection (`03_baseline_detection.ipynb`)**: regenerate and
execute end-to-end:

```bash
python scripts/_build_baseline_notebook.py
```

That script writes the notebook with cell outputs so it renders correctly on
GitHub without needing an active kernel.

## Running the Tests

```bash
python -m pytest tests/ -v
```

113 tests, all passing:

| Module | Tests | Focus |
| --- | --- | --- |
| `test_preprocessing.py` | 36 | Empty frames, single rows, all-NaN columns |
| `test_evaluation.py` | 46 | Metric definitions and undefined-value edge cases |
| `test_models.py` | 17 | Index alignment, NaN handling, seed reproducibility |
| `test_daily_detection.py` | 14 | Stale data reported as unknown, never "nominal" |

## Tech Stack

- Python (pandas, NumPy, scikit-learn)
- Matplotlib / Plotly for visualization
- Streamlit for the local dashboard, plus a static precomputed site under `docs/`
- Pytest for unit tests

## Data Sources

- [NOAA SWPC](https://services.swpc.noaa.gov/) real-time and historical products
- [NASA OMNIWeb](https://omniweb.gsfc.nasa.gov/) historical archive
- Known storm event catalog (see `CLAUDE.md`) for validation

## Headline Result

Across **all five catalogued storms** (3,696 hourly samples), every
configuration detected every storm. Event recall is 1.000 across the board, so
detection is not the discriminating problem. Restraint is.

**The configuration with the highest recall was the worst detector.** Isolation
Forest fitted on Kp < 3 rows posted recall 0.661, the best in the set, by
flagging 1,172 of 3,696 hours, roughly a third of every month. Its precision,
0.136, and its quiet-time false-alarm rate, 15.6%, are both the worst in the
set. An evaluation reporting recall without a false-alarm counterpart would
have ranked it first.

On precision and quiet-time false alarms the 3σ statistical baseline led
Isolation Forest in every window: precision 0.394 vs 0.254 and a quiet-time
false-alarm rate of 2.4% vs 6.1%.

**That comparison was not fair, and re-running it removed two thirds of the
advantage.** The two detectors derive thresholds from incommensurable
parameters, a sigma cut against a contamination fraction, so they were not
flagging comparable numbers of hours, and precision rises automatically at a
lower flag rate. With the baseline retuned per window to flag exactly as many
hours as Isolation Forest, the mean precision gap falls from **+0.141
(p = 0.013) to +0.048 (p = 0.306)**. The direction survives, the significance
does not. A leave-one-storm-out protocol, which also removes the in-sample
leakage, leaves the direction unchanged and still does not reach significance
at five windows.

Aggregate precision and false-alarm figures above are means across the five
storm windows, matching the unit of analysis in the paired tests. Pooling over
all hours instead gives slightly different values.

Full numbers, per-window breakdown, and five stated limitations are in
[RESULTS.md](RESULTS.md). An interactive version is at
[chrishoangle.github.io/space-weather-anomaly-detection](https://chrishoangle.github.io/space-weather-anomaly-detection/).

### A hypothesis that did not hold

October 2003 is the hardest window for every detector: the baseline degrades to
F1 0.343 while Isolation Forest collapses to 0.062. That month had elevated
geomagnetic activity in 54% of its hours, which suggests base-rate shift, since
an unsupervised model that defines "anomalous" as "rare in training data" should
fail when the base rate moves.

Tested across all five windows, the data does not support it. The correlation
between a window's disturbed fraction and the performance gap is Spearman
r = -0.10, p = 0.87. The mechanism stays plausible but five windows cannot
establish it, and it is not claimed here.

## Evaluation Approach

Point-wise classification metrics are misleading for time-series anomaly
detection, so this project reports two families side by side:

- **Event-wise**: each catalogued storm is one unit. Was it detected within a
  stated tolerance window? This answers "would an operator have been warned?"
- **Point-wise**: each timestamp scored independently. Included because
  event-wise recall alone would reward a detector that fires constantly.

Also reported: **quiet-time false-alarm rate**, detections during
independently confirmed Kp < 3 periods. Detection lead time is not yet
measurable, because `onset_utc` in the storm catalog is still blank.

Accuracy is deliberately never reported: with a ~5% positive class, a detector
that flags nothing scores 95%.

## Automation

`.github/workflows/daily.yml` runs `scripts/run_daily_detection.py` every day
at 06:15 UTC, scores the last 72 h of NOAA data, and commits
`reports/latest.md` and `reports/latest.json` back to the repository.

The design constraint worth noting: the job distinguishes "no storm" from "no
data". Stale or unavailable upstream data produces an explicit `unknown`
status, and only an internal bug exits non-zero. A monitor that silently
reports "all clear" because its fetch broke a week ago is worse than no
monitor.

## Dashboard

```bash
pip install -r requirements.txt
streamlit run app.py
```

Historical mode scores a catalogued storm window with the ground-truth window
shaded and the measured metrics shown beneath; the sigma threshold and hit
tolerance are adjustable so the precision/recall trade-off is visible directly.
Live mode pulls current NOAA data. All metrics come from `src.evaluation`, so
the dashboard and `RESULTS.md` cannot disagree.

The OMNI2 responses for all five storm windows are committed under
`data/raw/omniweb/` (~170 KB), so the dashboard and every result in
`RESULTS.md` reproduce with no network access.


### Validation and review

- `scripts/validate_heldout.py` runs leave-one-storm-out validation and a hit
  tolerance sweep, removing the in-sample leakage and the single fixed operating
  point that the main comparison carries. Results in `reports/heldout_validation.csv`
  and `reports/tolerance_sweep.csv`, discussed in RESULTS.md sections 4.7 and 4.8.
- `docs/METHODOLOGICAL_REVIEW.md` is an adversarial audit of this project's own
  claims, including the two that were found to overstate the evidence and the
  corrections applied.
- `docs/EMPLOYER_FACING_POSITIONING.md` records how the public page is positioned
  and why.

### Explainer page and browser dashboard

`docs/index.html` also carries a fully client-side version of the dashboard.
Detector outputs are precomputed by `scripts/export_web_data.py` into
`docs/storms.json` (126 KB gzipped), and the storm picker, sigma threshold and
hit tolerance are applied in the browser. Since neither slider requires
refitting, no server is involved, which is what allows an interactive tool to
run on GitHub Pages. All 180 storm and detector and threshold combinations were
verified to match `src/evaluation.py` exactly.

Regenerate the export after any change to the detectors:

```bash
python scripts/export_web_data.py
```

### Explainer page

`docs/index.html` is a self-contained page explaining what space weather is, why
it matters, and what this project found, written for a reader who has never
heard of the Kp index. `webapp/` replaces it as the published site.

No build step, no dependencies, light and dark modes.

### Deploying the dashboard

The app runs on [Streamlit Community Cloud](https://share.streamlit.io) with no
changes:

1. Sign in with GitHub and authorise access to this repository.
2. New app → this repo, branch `main`, main file `app.py`.
3. Deploy. `requirements.txt` and `.streamlit/config.toml` are picked up
   automatically.

Historical mode works immediately on a cold start because the OMNI2 cache is in
the repository. Live mode calls `services.swpc.noaa.gov` at request time and
degrades to an explicit error message if NOAA is unreachable.

## Roadmap

See [ROADMAP.md](ROADMAP.md). Highest-value open items: populate `onset_utc`
so lead-time metrics become available, and evaluate all five storm windows
rather than one.
