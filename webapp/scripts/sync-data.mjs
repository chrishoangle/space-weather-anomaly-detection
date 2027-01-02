// Copy the Python pipeline's outputs into the webapp.
//
// Nothing here computes a metric. docs/storms.json and reports/*.csv are
// written by the Python scripts and stay the single source of truth, so the
// generated copies are gitignored and rebuilt before every dev or build run.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const webapp = join(dirname(fileURLToPath(import.meta.url)), "..");
const root = join(webapp, "..");

function parseCsv(path) {
  const [head, ...lines] = readFileSync(path, "utf8").trim().split(/\r?\n/);
  const split = (line) =>
    [...line.matchAll(/("([^"]*)"|[^,]*)(,|$)/g)]
      .slice(0, head.split(",").length)
      .map((m) => m[2] ?? m[1]);
  const keys = split(head);
  return lines.map((line) =>
    Object.fromEntries(
      split(line).map((v, i) => [keys[i], v !== "" && !isNaN(v) ? Number(v) : v]),
    ),
  );
}

mkdirSync(join(webapp, "public"), { recursive: true });
mkdirSync(join(webapp, "src/data"), { recursive: true });
copyFileSync(join(root, "docs/storms.json"), join(webapp, "public/storms.json"));
copyFileSync(join(root, "docs/status.json"), join(webapp, "public/status.json"));
copyFileSync(join(root, "docs/preview.png"), join(webapp, "public/preview.png"));

const results = {
  configurations: parseCsv(join(root, "reports/detector_comparison.csv")),
  heldout: JSON.parse(readFileSync(join(root, "reports/heldout_summary.json"), "utf8")).heldout_summary,
  tolerance: parseCsv(join(root, "reports/tolerance_sweep.csv")),
};
writeFileSync(join(webapp, "src/data/results.json"), JSON.stringify(results, null, 2));
console.log(
  `synced: ${results.configurations.length} configurations, ` +
    `${results.heldout.length} held-out rows, ${results.tolerance.length} tolerance rows`,
);
