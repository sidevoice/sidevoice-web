import { useSyncExternalStore } from "react";
/* Which theme the page wears: the person's choice (`light`, `dark`), else the system's, followed as it changes. The
 * tokens (ui/styles/tokens.css) read it from `data-theme` on the root. The choice is this device's (Settings → General),
 * applied at once. */
export type ThemePreference = "system" | "light" | "dark";

export const THEME_KEY = "sidevoice.appearance";

/** Whether the app offers the dark theme. Not for now (operator, 2026-12-22): every page is light, whatever the system's or
 *  an earlier choice, and Appearance is not shown. The theme itself stays (tokens, styles, catalogue); true brings the choice back. */
export const DARK_THEME_OFFERED: boolean = false;

const query = () => globalThis.matchMedia?.("(prefers-color-scheme: dark)");

export function resolveTheme(preference: ThemePreference): "light" | "dark" {
  if (preference !== "system") return preference;
  return query()?.matches ? "dark" : "light";
}

/** Puts the theme on `root` and keeps it in step with the system; returns what stops that. */
export function applyTheme(preference: ThemePreference, root: HTMLElement = document.documentElement) {
  const set = () => root.setAttribute("data-theme", resolveTheme(preference));
  set();
  if (preference !== "system") return () => {};
  const media = query();
  media?.addEventListener("change", set);
  return () => media?.removeEventListener("change", set);
}

/** The person's choice on this device; the system's when there is none or it cannot be read. Light while no other is offered. */
export function readThemePreference(): ThemePreference {
  if (!DARK_THEME_OFFERED) return "light";
  try {
    const saved = globalThis.localStorage?.getItem(THEME_KEY);
    return saved === "light" || saved === "dark" ? saved : "system";
  } catch { return "system"; }
}

let stopFollowing = () => {};
/** The page's own theme, from now on and on this device's next visits. */
export function setThemePreference(preference: ThemePreference) {
  stopFollowing();
  stopFollowing = applyTheme(preference);
  try {
    if (preference === "system") globalThis.localStorage?.removeItem(THEME_KEY);
    else globalThis.localStorage?.setItem(THEME_KEY, preference);
  } catch { /* Applied for this visit only. */ }
}

/** At start: the saved choice, or the system's. */
export function startPageTheme() {
  stopFollowing = applyTheme(readThemePreference());
}

/** The theme the page wears now (its data-theme), following every change: for what draws in a theme's own colours
 *  rather than through the tokens (the bichos' backdrops). */
export function usePageTheme(): "light" | "dark" {
  const read = () => (document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light");
  return useSyncExternalStore((notify) => {
    const observer = new MutationObserver(notify);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, read, () => "light");
}
