"""Write reference metrics from the Python evaluation for the webapp's parity test.

The dashboard re-implements thresholding and scoring in TypeScript so that the
sliders work with no server. This script fits the real detectors, scores them
with ``src.evaluation``, and records the answers that the TypeScript must match.

Run from the project root::

    python webapp/scripts/export_parity_fixture.py
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

from scripts.export_web_data import FEATURES, window_bounds  # noqa: E402
from src.data_loader import fetch_omniweb_historical  # noqa: E402
from src.evaluation import false_alarm_rate, load_storm_catalog, pointwise_metrics  # noqa: E402
from src.models import IsolationForestDetector, StatisticalProcessControlDetector  # noqa: E402

SIGMAS = (1.5, 2.0, 2.5, 3.0, 4.5, 6.0)
TOLERANCES = (6, 24, 48)
OUTPUT = ROOT / "webapp" / "tests" / "fixtures" / "parity.json"


def main() -> int:
    cases: list[dict[str, object]] = []
    for event in load_storm_catalog():
        lower, upper = window_bounds(event)
        frame = fetch_omniweb_historical(lower.to_pydatetime(), upper.to_pydatetime())
        features = [f for f in FEATURES if f in frame.columns]
        kp_quiet = pd.to_numeric(frame["Kp"], errors="coerce") < 3.0
        calendar = pd.Series(frame.index < frame.index[len(frame) // 2], index=frame.index)

        runs: list[tuple[str, float | None, pd.Series]] = []
        for key, mask in (("spc_kp", kp_quiet), ("spc_cal", calendar)):
            for sigma in SIGMAS:
                detector = StatisticalProcessControlDetector(
                    sigma_threshold=sigma, features=features
                )
                flags = detector.fit(frame, quiet_mask=mask).predict(frame)["anomaly"]
                runs.append((key, sigma, flags))
        for key, kwargs in (("if_all", {}), ("if_quiet", {"fit_on_quiet_only": True})):
            forest = IsolationForestDetector(n_estimators=300, features=features, **kwargs)
            runs.append((key, None, forest.fit_predict(frame, quiet_mask=kp_quiet)["anomaly"]))

        for key, sigma, flags in runs:
            quiet = false_alarm_rate(flags, frame)
            for tolerance in TOLERANCES:
                metrics = pointwise_metrics(flags, [event], pd.Timedelta(hours=tolerance))
                cases.append(
                    {
                        "storm": event.name,
                        "detector": key,
                        "sigma": sigma,
                        "tolerance": tolerance,
                        **{k: metrics[k] for k in ("tp", "fp", "fn", "tn")},
                        "quiet": quiet["n_quiet_samples"],
                        "quietFlagged": quiet["n_quiet_detections"],
                    }
                )

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(cases, indent=0) + "\n", encoding="utf-8")
    print(f"Wrote {len(cases)} reference cases to {OUTPUT.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
