import { afterEach, expect, test } from "vitest";
import { startPageTheme, THEME_KEY } from "./theme";

afterEach(() => { localStorage.clear(); document.documentElement.removeAttribute("data-theme"); });

/* Light only, for now: the dark theme is not offered. */
test("the page is light even where dark had been chosen", () => {
  localStorage.setItem(THEME_KEY, "dark");
  startPageTheme();
  expect(document.documentElement).toHaveAttribute("data-theme", "light");
});
