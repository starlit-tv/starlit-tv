import assert from "node:assert/strict";

export function calendarFixture() {
  const date = new Date();
  const day = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
  return {
    id: "synthetic-calendar-series", type: "series", name: "Synthetic calendar series",
    description: "Generated schedule fixture.",
    videos: [
      { id: "synthetic-calendar-series:1:1", season: 1, episode: 1, title: "Dated episode", released: day },
      { id: "synthetic-calendar-series:1:2", season: 1, episode: 2, title: "Unknown date" }
    ]
  };
}

export async function verifyEpisodeCalendar(page, capture) {
  const current = () => page.evaluate(() => window.__starlitSmoke.Router.getCurrent());
  const focusAction = (screen) => page.locator(`#${screen} .focused`).first().getAttribute("data-action");
  await page.evaluate(async () => {
    await window.__starlitSmoke.savedLibraryRepository.save({
      contentId: "synthetic-calendar-series", contentType: "series", title: "Synthetic calendar series"
    });
    await window.__starlitSmoke.Router.navigate("library");
  });
  await page.locator("#library [data-action='openEpisodeCalendar']").waitFor({ state: "visible" });
  const trace = [];
  const press = async (key) => {
    await page.keyboard.press(key);
    await page.waitForTimeout(120);
    trace.push([key, await focusAction("library")]);
  };
  await page.waitForTimeout(400);
  // Reach the library's top navigation row using remote keys.
  for (let i = 0; i < 10; i++) {
    if (await focusAction("library") === "selectLibraryViewMode" || await focusAction("library") === "openEpisodeCalendar") break;
    await press("ArrowUp");
  }
  for (let i = 0; i < 8 && await focusAction("library") !== "openEpisodeCalendar"; i++) {
    await press("ArrowRight");
  }
  assert.equal(await focusAction("library"), "openEpisodeCalendar", JSON.stringify(trace));
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__starlitSmoke.Router.getCurrent() === "episodeCalendar");
  await page.locator("#episodeCalendar .calendar-episode").waitFor();
  assert.equal(await page.locator("#episodeCalendar .calendar-episode").count(), 1);
  assert.match(await page.locator("#episodeCalendar .calendar-episode").innerText(), /Dated episode/);
  assert.equal(await page.locator("#episodeCalendar .calendar-day.selected .calendar-day-count").innerText(), "1");
  await capture("episode-calendar-month");

  for (let i = 0; i < 9 && await focusAction("episodeCalendar") !== "episode"; i++) {
    await page.keyboard.press("ArrowRight");
  }
  assert.equal(await focusAction("episodeCalendar"), "episode");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__starlitSmoke.Router.getCurrent() === "detail");
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => window.__starlitSmoke.Router.getCurrent() === "episodeCalendar");
  await page.locator("#episodeCalendar .calendar-episode").waitFor();
  await page.locator("#episodeCalendar [data-action='agenda']").click();
  assert.equal(await page.locator("#episodeCalendar .calendar-agenda-only").count(), 1);
  assert.equal(await page.locator("#episodeCalendar .calendar-episode").count(), 1);
  await capture("episode-calendar-agenda");
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => window.__starlitSmoke.Router.getCurrent() === "library");
  assert.equal(await current(), "library");
}
