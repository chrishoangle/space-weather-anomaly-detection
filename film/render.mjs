// Render the home page film and its still image into webapp/public/film.
//   npm run render             all three shapes
//   npm run render -- phone    one of them
import { mkdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "../webapp/public/film");
const SCALE = { wide: 2, medium: 2, phone: 3 };
const ids = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(SCALE);

mkdirSync(out, { recursive: true });
const serveUrl = await bundle({ entryPoint: join(here, "src/index.ts") });
for (const id of ids) {
  const composition = await selectComposition({ serveUrl, id });
  const shared = { composition, serveUrl, scale: SCALE[id] };
  await renderStill({ ...shared, frame: 0, imageFormat: "webp", output: join(out, `${id}.webp`) });
  const outputLocation = join(out, `${id}.mp4`);
  await renderMedia({
    ...shared, outputLocation, codec: "h264", crf: 23, muted: true, imageFormat: "png",
    pixelFormat: "yuv420p", colorSpace: "bt709", x264Preset: "slow",
  });
  const mb = statSync(outputLocation).size / 1e6;
  console.log(`${id}: ${mb.toFixed(2)} MB`);
  if (mb >= 5) throw new Error(`${id}.mp4 is over the 5 MB limit`);
}
