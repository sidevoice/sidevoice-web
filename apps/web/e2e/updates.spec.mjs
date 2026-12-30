import { expect, test } from "@playwright/test";
import { installHarness } from "./harness.mjs";

/* The desktop app's update. The room says it in an inline info Alert at the top of its content, with its other notices (V1,
 * decided; a value still stored for the gone variants update-notice and update-notice-look changes nothing). Whatever it
 * says — ready, available, a download or an install that failed — in English or Spanish, with a long version, it stays
 * inside the page at a phone's width and a laptop's, its words whole (a long version breaks where it must), its action
 * whole beside them, its × at its end, and the stage under it. In Updates, the app's row and its
 * action fit a 320px screen in every interface language, whatever its state. The updater is the desktop app's
 * (sidevoice-desktop #56), faked in the page with its status pushed as the app would, in manual mode: one found shows
 * at once. */

const VERSION = "12.345.6789-beta.12+build.20261013.abcdef0";
const STATES = [
  { state: "ready", version: VERSION },
  { state: "available", version: VERSION },
  { state: "downloading", version: VERSION, progress: 0.42 },
  { state: "available", version: VERSION, error: { code: "update-download-failed" } },
  { state: "ready", version: VERSION, error: { code: "update-install-failed" } },
];
const label = (status) => `${status.state}${status.error ? " " + status.error.code : ""}`;

async function withUpdater(page, language, first = STATES[0], stored = null) {
  await page.addInitScript(({ language, first, stored }) => {
    localStorage.setItem("sidevoice.settings", JSON.stringify({ ui_language: language }));
    // A value still stored for the gone update-notice and update-notice-look variants, beside the harness's own picks: it
    // changes nothing.
    if (stored) {
      let picked = {};
      try { picked = JSON.parse(localStorage.getItem("sidevoice.variants") || "{}") ?? {}; } catch { /* None picked. */ }
      localStorage.setItem("sidevoice.variants", JSON.stringify({ ...picked, "update-notice": stored, "update-notice-look": stored }));
    }
    let now = first;
    const listeners = new Set();
    window.__pushUpdate = (next) => { now = next; for (const listener of listeners) listener(next); };
    window.__sidevoiceHost = { host: {
      build: { channel: "release", version: "0.9.0", commit: "abcdef0123456789", date: "2026-10-13T08:00:00Z" },
      updater: {
        settings: async () => ({ mode: "manual" }), setMode: async (mode) => ({ mode }),
        status: async () => now, subscribe: (listener) => { listeners.add(listener); return () => listeners.delete(listener); },
        check: async () => now, download: async () => now, cancel: async () => undefined, restart: async () => undefined,
      },
    } };
  }, { language, first, stored });
}

/** Whether Updates fits its screen: nothing in it past the viewport's edges or its card's padding, nothing scrolling
 *  sideways. A ground drawn into the padding on purpose (an update's line, lit by a landing: its negative margin) may
 *  reach that far, never past the card. */
const fits = (pane) => {
  const width = document.documentElement.clientWidth;
  const out = [...pane.querySelectorAll("*")].filter((element) => {
    const box = element.getBoundingClientRect();
    if (box.width === 0) return false;
    // A progress fill slides along inside its track, which clips it (ui-progress-track overflow: hidden): the track is measured.
    if (element.parentElement?.closest(".ui-progress-track")) return false;
    const card = element.closest(".updates-settings");
    const inner = card && card !== element ? card.getBoundingClientRect() : null;
    const pad = inner ? parseFloat(getComputedStyle(card).paddingRight) : 0;
    // What is inside a button reaches as far as its button does (an Alert's ×, drawn into the padding).
    const bleed = Math.min(pad, Math.max(0, -parseFloat(getComputedStyle(element.closest("button") || element).marginRight) || 0));
    return box.left < -0.5 || box.right > width + 0.5 || (inner && box.right > inner.right - pad + bleed + 0.5);
  }).map((element) => element.className || element.tagName);
  return { out, paneFits: pane.scrollWidth <= pane.clientWidth + 1, pageFits: document.documentElement.scrollWidth <= width + 1 };
};

for (const language of ["en", "es", "fr", "it", "de", "ja", "zh-Hans", "pl", "pt-BR", "ko", "hi"]) {
  test(`Updates fits 320px in ${language}: the app's row and its action, whatever its state`, async ({ page }) => {
    await installHarness(page, { inApp: true });
    await withUpdater(page, language, STATES[1]);
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto("/voice/");
    await page.locator("#settings-open").click();
    await page.locator("#settings-updates").click();
    // The page slid in: the list of sections gone, nothing moving.
    await expect(page.locator(".settings-nav")).toBeHidden();
    await expect(page.locator(".settings-content")).not.toHaveAttribute("data-motion", /./);
    const pane = page.locator("#pane-updates");
    const row = pane.locator("#updates-app");
    await expect(pane.locator(".app-update-settings")).toBeVisible();
    for (const status of STATES) {
      await page.evaluate((next) => window.__pushUpdate(next), status);
      await expect(row).toHaveAttribute("data-state", status.state);
      if (status.state === "downloading") await expect(row.getByRole("progressbar")).toBeVisible();
      // Its action (a failure's Alert in the row has its own ×, as every Alert).
      await expect(row.locator("button:not(.ui-alert-dismiss)")).toBeVisible();
      expect(await pane.evaluate(fits), label(status)).toEqual({ out: [], paneFits: true, pageFits: true });
    }
  });
}

/** Whether `element` sits inside the page's width and nothing in it scrolls sideways. */
const inPage = (element) => {
  const width = document.documentElement.clientWidth;
  const box = element.getBoundingClientRect();
  const out = [...element.querySelectorAll("*")].filter((child) => { const inner = child.getBoundingClientRect(); return inner.width > 0 && (inner.left < -0.5 || inner.right > width + 0.5 || inner.right > box.right + 0.5); })
    .map((child) => child.className || child.tagName);
  return { out, inside: box.left >= -0.5 && box.right <= width + 0.5, noSpill: element.scrollWidth <= element.clientWidth + 1, pageFits: document.documentElement.scrollWidth <= width + 1 };
};


/** Where the room's notice sits: with the room's notices, inside the page and above the stage, its words whole beside its
 *  action or above it in a narrow column (a long version broken where it must be, never spilling under the action), its action whole, its × at its end
 *  and inside it. */
const noticeFits = (notice) => {
  const width = document.documentElement.clientWidth;
  const box = notice.getBoundingClientRect();
  const hide = notice.querySelector(".ui-alert-dismiss");
  const action = notice.querySelector(".ui-alert-action > .ui-button");
  const title = notice.querySelector(".ui-alert-title");
  const words = document.createRange();
  words.selectNodeContents(title);
  const stage = document.querySelector(".call-stage").getBoundingClientRect();
  return {
    inside: box.left >= -0.5 && box.right <= width + 0.5,
    withNotices: !!notice.closest(".room-notices"),
    hideLast: notice.querySelector(".ui-alert-end")?.lastElementChild === hide,
    hideInside: hide.getBoundingClientRect().left >= box.left - 0.5 && hide.getBoundingClientRect().right <= box.right + 0.5,
    actionWhole: action.scrollWidth <= action.clientWidth + 1,
    // Beside its action, or above it where the column is narrow (the Alert puts its action under its words there, × still on the first line).
    wordsBeforeAction: words.getBoundingClientRect().right <= action.getBoundingClientRect().left + 0.5 || words.getBoundingClientRect().bottom <= action.getBoundingClientRect().top + 0.5,
    aboveStage: notice.closest(".update-notice-alerts").getBoundingClientRect().bottom <= stage.top + 0.5,
    pageFits: document.documentElement.scrollWidth <= width + 1,
  };
};

for (const language of ["en", "es"]) {
  for (const width of [390, 1024, 1280]) {
    for (const stored of [null, "title", "notification"]) {
      test(`the notice at ${width}px in ${language}${stored ? ` (stored "${stored}" for the gone variants)` : ""}: with the room's notices, its words whole beside its action, its × at its end, the stage under it, whatever it says`, async ({ page }) => {
        await installHarness(page, { inApp: true });
        await withUpdater(page, language, { state: "idle" }, stored);
        await page.setViewportSize({ width, height: 800 });
        await page.goto("/voice/");
        await expect(page.locator(".stage-tile")).toBeVisible();
        const shown = page.locator(".update-notice:not([data-leaving])");
        for (const status of STATES) {
          await page.evaluate((next) => window.__pushUpdate(next), status);
          // A download's progress is Updates' to show; the room offers its Cancel.
          await expect(shown).toBeVisible();
          await expect(shown.locator(".ui-alert-title")).toContainText(VERSION);
          expect(await shown.evaluate(noticeFits), label(status)).toEqual({ inside: true, withNotices: true, hideLast: true, hideInside: true, actionWhole: true,
            wordsBeforeAction: true, aboveStage: true, pageFits: true });
        }
      });
    }
  }
}

test("the notice's Download acts in place, its download said in Updates only; a machine out of date is never the room's — Updates lists it, and its page says what to run", async ({ page }) => {
  await installHarness(page, { inApp: true });
  // The paired machine says a version older than the minor the page pins (service.pin.json).
  await page.route("**/api/host/status", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ version: "0.19.2" }) }));
  await withUpdater(page, "en", STATES[1]);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/voice/");
  const shown = page.locator(".update-notice:not([data-leaving])");
  await expect(shown.locator(".ui-alert-title")).toHaveText(`Version ${VERSION} available`);
  await shown.getByRole("button", { name: "Download" }).click();
  await page.evaluate((version) => window.__pushUpdate({ state: "downloading", version, progress: 0.3 }), VERSION);
  // Downloading: the room offers Cancel, and says nothing of the machine out of date elsewhere.
  await expect(shown.getByRole("button", { name: "Cancel download" })).toBeVisible();
  await expect(shown).not.toContainText("npx sidevoice@");
  await page.locator(".sidebar-settings").click();
  await page.locator("#settings-updates").click();
  await expect(page.locator("#updates-app")).toHaveAttribute("data-state", "downloading");
  const machine = page.locator("#pane-updates [data-machine-row]").first();
  await expect(machine).toContainText("Version 0.19.2");
  await expect(machine).toContainText("Out of date");
  await machine.click();
  await expect(page.locator("#pane-machines .host-detail > .ui-alert:first-child")).toContainText("npx sidevoice@0.23 install");
  await expect(page.locator(".update-notice")).not.toContainText("npx sidevoice@");
});
