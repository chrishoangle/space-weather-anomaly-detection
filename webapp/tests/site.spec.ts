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
  await page.getByRole("link", { name: "Replay the storm" }).click();
  await expect(page.getByRole("combobox", { name: "Storm" })).toContainText("St. Patrick's Day 2015");
  await expect(page.getByTestId("metrics")).toContainText("261");
});

test("nothing covers the hero buttons", async ({ page }) => {
  await page.goto("/");
  for (const name of ["Replay the storm", "Read the method"])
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

// October 2003 with the 3 sigma baseline, whose published scores the tests below quote.
const OCTOBER = "/dashboard/?storm=halloween-storms&detector=spc_cal";
const hourSlider = (page: Page) => page.getByRole("slider", { name: "Hour of the month" });

test("the dashboard shows the replay and the published metrics", async ({ page }) => {
  await page.goto(OCTOBER);
  await expect(page.getByTestId("traces").locator("svg")).toHaveCount(12); // six readings, each faint and bright
  // reports/detector_comparison_per_window.csv, October 2003, SPC calendar.
  await expect(page.getByTestId("metrics")).toContainText("0.271");
  await expect(page.getByTestId("metrics")).toContainText("0.469");
  await expect(page.getByTestId("breakdown")).toContainText("38 of the 62 false alarms");
  await expect(page.getByRole("heading", { name: "Compare detectors" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Precision against recall" })).toBeVisible();
  await expect(page.locator("svg.recharts-surface")).toHaveCount(1);
});

test("the replay opens at the storm and counts only what has passed", async ({ page }) => {
  await page.goto("/dashboard/");
  await expect(page.getByTestId("clock")).toContainText("17 Mar, 22:00");
  const soFar = page.getByTestId("so-far");
  await expect(soFar).toContainText("123");
  // The alert under way is 19 hours old at this point, and 37 once it is over.
  await expect(page.getByTestId("anomaly-table").getByRole("row").nth(1)).toContainText("17 Mar, 04:00");
  await expect(page.getByTestId("anomaly-table").getByRole("row").nth(1)).toContainText("19");
  await hourSlider(page).press("End");
  await expect(page.getByTestId("clock")).toContainText("31 Mar, 23:00");
  await expect(soFar).toContainText("261");
  await expect(soFar).toContainText("44");
  await hourSlider(page).press("Home");
  await expect(page.getByTestId("clock")).toContainText("1 Mar, 00:00");
  await hourSlider(page).press("ArrowRight");
  await expect(page.getByTestId("clock")).toContainText("1 Mar, 01:00");
});

test("the replay plays, pauses and stops at the end of the month", async ({ page }) => {
  await page.goto("/dashboard/?hour=0");
  const hour = async () => Number(await hourSlider(page).getAttribute("aria-valuenow"));
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect.poll(hour).toBeGreaterThan(20);
  await page.getByRole("button", { name: "Pause" }).click();
  const stopped = await hour();
  await page.waitForTimeout(300);
  expect(await hour()).toBe(stopped);
  await expect(page).toHaveURL(new RegExp(`hour=${stopped}$`));
  await hourSlider(page).press("End");
  await page.getByRole("button", { name: "Back a day" }).click();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(page.getByRole("button", { name: "Play again" })).toBeVisible();
  expect(await hour()).toBe(743);
});

test("with reduced motion the replay steps a day at a time", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/dashboard/?hour=0");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(hourSlider(page)).toHaveAttribute("aria-valuenow", "24");
  await expect(hourSlider(page)).toHaveAttribute("aria-valuenow", "48");
});

test("dragging across the charts moves through time", async ({ page, isMobile }) => {
  test.skip(isMobile, "Touch drags scroll the page.");
  await page.goto("/dashboard/?hour=0");
  const box = (await page.getByTestId("traces").boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.25, box.y + 60);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5, box.y + 60, { steps: 6 });
  await page.mouse.up();
  await expect(page.getByTestId("clock")).toContainText("16 Mar, 12:00");
});

test("type and severity filters narrow the alerts", async ({ page }) => {
  await page.goto(`${OCTOBER}&hour=743`);
  const shown = page.getByTestId("anomaly-table").getByRole("link");
  await page.getByRole("combobox", { name: "Type" }).click();
  await page.getByRole("option", { name: "Quiet false alarm" }).click();
  await expect(shown).toHaveCount(1);
  await page.getByRole("combobox", { name: "Severity" }).click();
  await page.getByRole("option", { name: "Kp 7 or higher" }).click();
  await expect(page.getByText("No alerts match. Change the filters.")).toBeVisible();
});

test("comparing on a shared budget switches every detector", async ({ page }) => {
  await page.goto(OCTOBER);
  await page.getByRole("button", { name: "Give all four the same alert budget" }).click();
  await expect(page.getByText("Each flags 90 hours")).toBeVisible();
  await page.getByRole("button", { name: /^Isolation Forest, all hours/ }).click();
  await expect(page).toHaveURL(/detector=if_all&mode=budget&budget=90/);
  await expect(page.getByTestId("unscored")).toContainText("41 of the 49 storm hours");
  await expect(page.getByTestId("metrics")).toContainText("Default settings: 0.113");
  await page.getByRole("button", { name: "Reset settings" }).click();
  await expect(page.getByTestId("metrics")).toContainText("0.113"); // same detector, its own cutoff
  await expect(page).toHaveURL(/detector=if_all$/);
});

test("clicking an anomaly opens its detail, and Back restores the view", async ({ page }) => {
  await page.goto("/dashboard/?storm=gannon-storm&detector=spc_cal&sigma=2.5&hour=700");
  const link = page.getByTestId("anomaly-table").getByRole("link").first();
  const start = (await link.innerText()).trim();
  await link.click();
  await expect(page).toHaveURL(/\/anomaly\/\?.*at=2024-05/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("of alerts, set off by");
  await expect(page.getByText(`From ${start} to`)).toBeVisible();
  await expect(page.getByRole("heading", { name: "What set it off" })).toBeVisible();
  await page.getByRole("link", { name: "Back to the replay" }).click();
  await expect(page).toHaveURL(/storm=gannon-storm&detector=spc_cal&sigma=2.5&hour=700/);
  await expect(page.getByRole("slider", { name: "Threshold" })).toHaveValue("2.5");
});

test("changing the detector and threshold rescores and updates the address", async ({ page }) => {
  await page.goto(OCTOBER);
  await page.getByRole("combobox", { name: "Detector" }).click();
  await page.getByRole("option", { name: "Isolation Forest, quiet hours" }).click();
  await expect(page.getByTestId("metrics")).toContainText("207");
  await page.getByRole("button", { name: "Alert budget", exact: true }).click();
  await expect(page.getByTestId("metrics")).toContainText("120");
  await page.getByRole("slider", { name: "Hours to flag" }).press("ArrowRight");
  await expect(page.getByTestId("metrics")).toContainText("130");
  await expect(page).toHaveURL(/storm=halloween-storms&mode=budget&budget=130/);
});

test("an alert opens on a slow connection, even straight after a change", async ({ page }) => {
  await page.route(/\/anomaly\//, async (route) => {
    await new Promise((r) => setTimeout(r, 600));
    await route.continue();
  });
  await page.goto("/dashboard/?hour=500");
  const link = page.getByTestId("anomaly-table").getByRole("link").first();
  await expect(link).toBeVisible();
  await page.evaluate(() => {
    const button = [...document.querySelectorAll("button")].find((b) => b.textContent === "Forward a day")!;
    button.click();
    // Click as soon as the list has caught up, which is before the address has.
    const open = () => {
      const first = document.querySelector<HTMLAnchorElement>("[data-testid=anomaly-table] a")!;
      if (first.href.includes("hour=524")) first.click();
      else requestAnimationFrame(open);
    };
    open();
  });
  await expect(page).toHaveURL(/\/anomaly\//);
  await page.getByRole("link", { name: "Back to the replay" }).click();
  await expect(page).toHaveURL(/hour=524/);
});

test("opening an alert works while the replay is playing", async ({ page }) => {
  await page.goto("/dashboard/?hour=100");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByTestId("anomaly-table").getByRole("link").last().click();
  await expect(page).toHaveURL(/\/anomaly\//);
});

test("the March 2015 storm alert reports the published readings", async ({ page }) => {
  await page.goto("/anomaly/?detector=spc_cal&at=2015-03-17T05");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("25 hours of alerts, set off by the magnetic field");
  await expect(page.getByText("Alert 8 of 14 this month")).toBeVisible();
  await expect(page.getByText("+12.1σ")).toBeVisible();
  await page.getByRole("link", { name: "Next alert" }).click();
  await expect(page.getByText("Alert 9 of 14 this month")).toBeVisible();
});

test("a bad anomaly link explains itself", async ({ page }) => {
  await page.goto("/anomaly/?at=1999-01-01T00");
  await expect(page.getByRole("heading", { name: "No alert starts at that hour" })).toBeVisible();
});

test("the method page is accessible from the navigation", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Method" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Can a detector flag solar storms without crying wolf?");
  await expect(page.getByRole("heading", { name: "Limitations" })).toBeVisible();
  await expect(page.getByText("In 41 of the 49 storm hours")).toBeVisible();
  await expect(page.getByText("About 6.6% of those hours")).toBeVisible();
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

for (const path of ["/", "/dashboard/", "/anomaly/?storm=halloween-storms&detector=spc_cal&at=2003-10-29T06", "/about/"]) {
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
