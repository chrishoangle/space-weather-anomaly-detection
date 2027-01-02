import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";

const status = (generated_at: string) => ({
  schema: 1, status: "ok", generated_at, data_age_hours: 0.1, n_samples: 2774, n_flagged: 40,
  storm_class: "quiet to unsettled", active_now: false,
});

async function mockStatus(page: Page, body: object) {
  await page.route("**/raw.githubusercontent.com/**", (route) =>
    route.fulfill({ json: body, headers: { "access-control-allow-origin": "*" } }),
  );
}

let problems: string[];
test.beforeEach(async ({ page }) => {
  problems = [];
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  await mockStatus(page, status(new Date().toISOString()));
});
test.afterEach(() => expect(problems).toEqual([]));

test("hero page loads", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("The best-scoring detector was the worst one");
  // The film has these four numbers drawn into it. If they ever change here,
  // render it again: cd film && npm run render
  await expect(page.getByText("It caught 44 of 49 solar storm hours")).toContainText("261 of 744");
  await expect(page.getByAltText(/flagged 77 hours, 30 of them in the storm.*flagged 261, 44 of them/)).toBeVisible();
  // The counters must land on the published figures, and the re-test must
  // reproduce RESULTS.md section 4.6.
  const numbers = page.getByRole("region", { name: "Headline numbers" });
  await numbers.scrollIntoViewIfNeeded();
  for (const value of ["0.661", "0.136", "15.6"])
    await expect(numbers.locator("[aria-hidden]").getByText(value, { exact: true }).first()).toBeVisible({ timeout: 2500 });
  await expect(page.getByText("With both forced to the same alert budget")).toContainText("0.141 to 0.048");
  await page.getByRole("link", { name: "Explore this storm" }).click();
  await expect(page).toHaveURL(/\/dashboard\/\?storm=st-patrick-s-day&detector=if_quiet/);
  await expect(page.getByTestId("metrics")).toContainText("261");
});

test("nothing covers the hero buttons", async ({ page }) => {
  await page.goto("/");
  for (const name of ["Explore this storm", "How it works"])
    await page.getByRole("link", { name }).click({ trial: true, timeout: 3000 });
});

test("the hero film plays, loops and can be paused", async ({ page, isMobile }) => {
  await page.goto("/");
  const film = page.getByTestId("hero-film");
  await expect(film).toHaveAttribute("src", isMobile ? /phone\.mp4$/ : /wide\.mp4$/);
  const time = () => film.evaluate((v: HTMLVideoElement) => v.currentTime);
  await expect.poll(time).toBeGreaterThan(0.2);
  await expect(film).toHaveJSProperty("loop", true);
  await expect(film).toHaveJSProperty("muted", true);
  await page.getByRole("button", { name: "Pause film" }).click();
  await expect(film).toHaveJSProperty("paused", true);
  await page.getByRole("button", { name: "Play film" }).click();
  await expect(film).toHaveJSProperty("paused", false);
});

test("with reduced motion the film waits to be asked", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const requests: string[] = [];
  page.on("request", (r) => requests.push(r.url()));
  await page.goto("/", { waitUntil: "networkidle" });
  const play = page.getByRole("button", { name: "Play film" });
  await expect(play).toBeVisible();
  expect(requests.filter((u) => u.endsWith(".mp4"))).toEqual([]);
  await play.click();
  await expect(page.getByRole("button", { name: "Pause film" })).toBeVisible();
});

test("dashboard renders charts and the published metrics", async ({ page }) => {
  await page.goto("/dashboard/");
  const chart = page.getByTestId("storm-chart");
  await expect(chart.locator("svg.recharts-surface")).toHaveCount(6);
  await expect(chart.locator("path.recharts-line-curve").first()).toBeVisible();
  // reports/detector_comparison_per_window.csv, October 2003, SPC calendar.
  await expect(page.getByTestId("metrics")).toContainText("0.271");
  await expect(page.getByTestId("metrics")).toContainText("0.469");
  await expect(page.getByTestId("breakdown")).toContainText("38 of the 62 false alarms");
  await expect(page.getByRole("heading", { name: "Compare detectors" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Precision against recall" })).toBeVisible();
});

test("the chart zooms by button and by dragging", async ({ page, isMobile }) => {
  await page.goto("/dashboard/");
  const chart = page.getByTestId("storm-chart");
  await expect(chart).toContainText("11 Oct");
  await page.getByRole("button", { name: "Around the storm" }).click();
  await expect(chart).not.toContainText("11 Oct");
  await page.getByRole("button", { name: "Whole month" }).click();
  await expect(chart).toContainText("11 Oct");
  if (isMobile) return; // Touch drags scroll the page.
  const plot = chart.locator("svg.recharts-surface").first();
  await plot.scrollIntoViewIfNeeded();
  const box = (await plot.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.6, box.y + 60);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.8, box.y + 60, { steps: 8 });
  await page.mouse.up();
  await expect(chart).not.toContainText("11 Oct");
  await expect(page).toHaveURL(/\/dashboard\//); // A drag must not open an anomaly.
});

test("the outcome filter narrows the anomaly list", async ({ page }) => {
  await page.goto("/dashboard/");
  await page.getByRole("button", { name: "Quiet false alarm 1" }).click();
  await expect(page.getByTestId("anomaly-table").getByRole("link")).toHaveCount(1);
});

test("comparing on a shared budget switches every detector", async ({ page }) => {
  await page.goto("/dashboard/");
  await page.getByRole("button", { name: "Give all four the same alert budget" }).click();
  await expect(page.getByText("Each flags 90 hours")).toBeVisible();
  await page.getByRole("button", { name: /^Isolation Forest, all data/ }).click();
  await expect(page).toHaveURL(/detector=if_all&mode=budget&budget=90/);
  await expect(page.getByTestId("unscored")).toContainText("41 of the 49 storm hours");
  await expect(page.getByTestId("metrics")).toContainText("Default settings: 0.113");
  await page.getByRole("button", { name: "Reset settings" }).click();
  await expect(page.getByTestId("metrics")).toContainText("0.271");
});

test("clicking an anomaly opens its detail, and Back restores the view", async ({ page }) => {
  await page.goto("/dashboard/?storm=gannon-storm&sigma=2.5");
  const link = page.getByTestId("anomaly-table").getByRole("link").first();
  const start = (await link.innerText()).trim();
  await link.click();
  await expect(page).toHaveURL(/\/anomaly\/\?.*at=2024-05/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(start.split(",")[0]);
  await expect(page.getByRole("heading", { name: "What set it off" })).toBeVisible();
  await page.getByRole("link", { name: "Back to dashboard" }).click();
  await expect(page).toHaveURL(/storm=gannon-storm&sigma=2.5/);
  await expect(page.getByRole("slider", { name: "Threshold" })).toHaveValue("2.5");
});

test("clicking a flagged stretch of the chart opens it", async ({ page }) => {
  await page.goto("/dashboard/");
  const chart = page.getByTestId("storm-chart");
  await expect(chart).toContainText("Drag across it to zoom");
  const before = (await chart.boundingBox())!.height;
  const dot = chart.locator("circle").first();
  await dot.hover({ force: true });
  await expect(chart).toContainText("5 Oct, ");
  // The readout must not push the chart away from the pointer.
  expect((await chart.boundingBox())!.height).toBe(before);
  await dot.click({ force: true });
  await expect(page).toHaveURL(/\/anomaly\/\?at=2003-10/);
});

test("changing the detector and threshold rescores and updates the address", async ({ page }) => {
  await page.goto("/dashboard/");
  await page.getByRole("combobox", { name: "Detector" }).click();
  await page.getByRole("option", { name: "Isolation Forest, Kp<3 rows" }).click();
  await expect(page.getByTestId("metrics")).toContainText("207");
  await page.getByRole("button", { name: "Alert budget", exact: true }).click();
  await expect(page.getByTestId("metrics")).toContainText("120");
  await page.getByRole("slider", { name: "Hours to flag" }).press("ArrowRight");
  await expect(page.getByTestId("metrics")).toContainText("130");
  await expect(page).toHaveURL(/detector=if_quiet&mode=budget&budget=130/);
});

test("a bad anomaly link explains itself", async ({ page }) => {
  await page.goto("/anomaly/?at=1999-01-01T00");
  await expect(page.getByRole("heading", { name: "No anomaly starts at that hour" })).toBeVisible();
});

test("about page is accessible from the navigation", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "About" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("About this project");
  await expect(page.getByRole("heading", { name: "Limitations" })).toBeVisible();
  await expect(page.getByText("In 41 of the 49 storm hours")).toBeVisible();
});

test("the live monitor shows a fresh verdict", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("live-status")).toContainText("nothing anomalous");
});

test("the live monitor refuses to repeat a stale verdict", async ({ page }) => {
  await mockStatus(page, status("2026-10-19T13:10:08+00:00"));
  await page.goto("/");
  await expect(page.getByTestId("live-status")).toContainText("Live monitor: unknown");
  await expect(page.getByTestId("live-status")).not.toContainText("nothing anomalous");
});

for (const path of ["/", "/dashboard/", "/anomaly/?at=2003-10-29T06", "/about/"]) {
  test(`${path} has no accessibility violations or sideways scroll`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator("[aria-busy=true]")).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes[0].html.slice(0, 160)}`)).toEqual([]);
    // Sampled over time, because an animation can overflow for only part of its loop.
    // innerWidth is no use here: mobile browsers widen it to fit the overflow.
    const width = page.viewportSize()!.width;
    const widest = await page.evaluate(async () => {
      let max = 0;
      const end = performance.now() + 4500;
      while (performance.now() < end) {
        max = Math.max(max, document.documentElement.scrollWidth);
        await new Promise((r) => setTimeout(r, 50));
      }
      return max;
    });
    expect(widest).toBeLessThanOrEqual(width);
  });
}
