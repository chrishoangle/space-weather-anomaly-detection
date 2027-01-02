// Capture every page from a running site: node scripts/screenshots.mjs [baseURL]
import { chromium, devices } from "@playwright/test";

const base = process.argv[2] ?? "http://localhost:3000";
const pages = {
  home: "/",
  dashboard: "/dashboard/",
  "dashboard-forest": "/dashboard/?detector=if_all&mode=budget",
  anomaly: "/anomaly/?storm=halloween-storms&detector=spc_cal&at=2003-10-29T06",
  about: "/about/",
};
const browser = await chromium.launch();
await Promise.all(
  [
    ["desktop", { viewport: { width: 1440, height: 900 } }],
    ["mobile", devices["Pixel 7"]],
  ].flatMap(([size, options]) =>
    Object.entries(pages).map(async ([name, path]) => {
      const page = await browser.newPage({ ...options, deviceScaleFactor: 1 });
      await page.goto(base + path, { waitUntil: "networkidle" });
      // Scroll through once so counters and reveals reach their final state.
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 500) {
          scrollTo({ top: y, behavior: "instant" });
          await new Promise((r) => setTimeout(r, 120));
        }
        scrollTo({ top: 0, behavior: "instant" });
      });
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `screenshots/${name}-${size}.png`, fullPage: true });
      await page.close();
    }),
  ),
);
await browser.close();
