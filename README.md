# Space Weather Anomaly Detection

[![tests](https://github.com/chrishoangle/space-weather-anomaly-detection/actions/workflows/tests.yml/badge.svg)](https://github.com/chrishoangle/space-weather-anomaly-detection/actions/workflows/tests.yml)
[![daily detection](https://github.com/chrishoangle/space-weather-anomaly-detection/actions/workflows/daily.yml/badge.svg)](https://github.com/chrishoangle/space-weather-anomaly-detection/actions/workflows/daily.yml)

Solar storms can disturb satellites, GPS and power grids. This project tests
whether a detector can flag them in solar wind measurements without also
flagging quiet hours, and whether machine learning does that better than a
simple statistical rule.

**[Open the live site](https://chrishoangle.github.io/space-weather-anomaly-detection/)**
to replay five real storms hour by hour.

[![The replay, stopped at the peak of the March 2015 storm. By then the Isolation Forest had flagged 123 hours, 20 of them inside the storm window.](docs/replay.png)](https://chrishoangle.github.io/space-weather-anomaly-detection/)

## Results

Across five storm months (3,696 hours), all four detectors caught all five
storms, meaning at least one alert within 24 hours of the peak. Catching a storm
therefore does not separate them. False alarms do.

| Detector | Fitted on | Precision | Recall | Quiet hours flagged | Hours flagged |
| --- | --- | --- | --- | --- | --- |
| 3 sigma baseline | First half of the month | **0.394** | 0.392 | **2.4%** | 262 |
| 3 sigma baseline | Quiet hours (Kp below 3) | 0.282 | 0.616 | 4.3% | 561 |
| Isolation Forest | All hours | 0.254 | 0.494 | 6.1% | 471 |
| Isolation Forest | Quiet hours (Kp below 3) | 0.136 | **0.661** | 15.6% | 1,172 |

Precision and recall count hours within 24 hours of a storm's peak as storm
hours. The rates are means over the five months, and the hours flagged are
totals.

**The detector with the highest recall was the worst one.** Isolation Forest
fitted on quiet hours flagged between 24% and 39% of every month. Recall on its
own would have ranked it first.

**The baseline's lead shrank in a fair comparison.** At default settings, the
best baseline beat the best forest on precision by 0.141 (p = 0.013), but it also
flagged fewer hours, which raises precision by itself. With both flagging the
same number of hours, the lead fell to 0.048 (p = 0.306). In a second test, the
baseline learned only from quiet hours in the other four storms and again flagged
the same number of hours. Its lead was 0.073 (p = 0.162). Five storms are too few
to call either difference real.

**One explanation failed its test.** Isolation Forest did worst in October 2003,
the most disturbed month, which suggested that it struggles when storms are
common. Across all five months, the data did not support that (Spearman
r = -0.10, p = 0.87).

[RESULTS.md](RESULTS.md) has the full tables and limitations.
[docs/METHODOLOGICAL_REVIEW.md](docs/METHODOLOGICAL_REVIEW.md) is a critical
review of the project's own claims, with the corrections that followed.

## Data

| Source | Used for |
| --- | --- |
| [NASA OMNIWeb](https://omniweb.gsfc.nasa.gov/) (OMNI2, hourly) | Every result above: solar wind speed, density and temperature, magnetic field strength, and the Kp index of geomagnetic activity |
| [NOAA SWPC](https://services.swpc.noaa.gov/) | The daily monitor |
| [`data/storm_catalog.csv`](data/storm_catalog.csv) | The peak time of each storm, used for scoring |

The storms are Bastille Day (July 2000), Halloween (October 2003), St. Patrick's
Day (March 2015), September 2017 and Gannon (May 2024). Their raw NASA files are
in the repository, so the results can be reproduced offline.

## Method

- **3 sigma baseline.** An hour is flagged when any of the four solar wind
  measurements lies more than three standard deviations from its quiet average.
  The output names the measurement responsible.
- **Isolation Forest.** scikit-learn, 300 trees, a fixed seed and
  `contamination="auto"`. An hour is flagged when it is easy to separate from the
  rest of the data. The output is a single score.
- **Scoring.** One function in `src/evaluation.py` scores every detector. It
  reports whether each storm was caught, precision and recall by hour, and the
  share of quiet hours flagged.

## Design choices

- **Accuracy is not reported.** About 6.6% of the hours are storm hours, so a
  detector that never fires would be right 93% of the time.
- **Both detectors were fitted both ways.** Otherwise the choice of training
  data, not the model, could have decided the result.
- **The forest was not tuned to the known storm rate.** That would have given an
  unsupervised model part of the answer.
- **The daily monitor separates "no storm" from "no data".** Old or missing NOAA
  data gives the status `unknown`, never "all clear".

## Limitations

- Five storms cannot establish small differences between detectors.
- The catalog lists one storm per month. Real but unlisted activity counts as a
  false alarm, so precision is understated.
- For three storms, the highest Kp is 6 to 18 hours away from the catalogued
  peak. The scores depend on that peak time.
- Storm start times are not in the catalog yet, so the project cannot say how
  much warning a detector gives.
- The direction of the magnetic field (Bz) largely decides whether solar wind
  causes a storm. The results use only field strength.

## Run it

With Python 3.11 or newer:

```bash
python -m venv venv
source venv/bin/activate
pip install -r requirements-dev.txt

python -m pytest tests/                        # 113 tests
python scripts/compare_detectors.py --offline  # the results table
python scripts/validate_heldout.py --offline   # the fair comparison
streamlit run app.py                           # local dashboard
```

The website is a static Next.js app, tested with Node 24:

```bash
cd webapp
npm install
npm run dev       # http://localhost:3000
npm run test:e2e  # builds the site and runs the browser tests
```

## How the site works

Python writes the detector scores to `docs/storms.json`. The browser applies the
threshold and scores the result, so the site needs no server. A test compares
that browser code with `src/evaluation.py` in 210 cases.

After a change to the detectors or the scoring, regenerate the inputs:

```bash
python scripts/export_web_data.py
python webapp/scripts/export_parity_fixture.py
```

The film on the home page is drawn from the same scores with Remotion, which is
free for individuals and small companies
([licence](https://github.com/remotion-dev/remotion/blob/main/LICENSE.md)). The
finished files are in the repository. To draw them again, run `npm install` and
`npm run render` in `film/`.

A push to `main` that changes the site or its data tests it and publishes it to
GitHub Pages. In the repository settings, the Pages source must be **GitHub
Actions**.

## Daily monitor

Once a day, a GitHub Action scores the last 72 hours of NOAA data and saves the
result to [`reports/latest.md`](reports/latest.md). It runs the 3 sigma rule on
speed, density and temperature, with the first 60% of those hours as its
baseline. The results above do not measure this setup. For real alerts, use
[NOAA SWPC](https://www.swpc.noaa.gov/).

## Repository

| Path | Contents |
| --- | --- |
| `src/` | Data loading, preprocessing, both detectors, scoring |
| `scripts/` | Comparison, held-out test, daily monitor, data export |
| `tests/` | Python tests |
| `notebooks/` | Data exploration and the first baseline |
| `reports/` | Result tables, charts and the latest daily run |
| `webapp/`, `film/` | The website and its film |
| `app.py` | Streamlit dashboard |
| `legacy/` | The earlier single-page site |

Next steps are in [ROADMAP.md](ROADMAP.md). The first is to add storm start times,
which would make it possible to measure warning time.
