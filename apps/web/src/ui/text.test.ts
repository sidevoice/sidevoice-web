import { afterEach, expect, test, vi } from "vitest";

/* The module's words come from one registration (configureUi): read as drawn, through whatever the page registered; before
 * anything registered, a key is drawn as itself and said once on the console. A fresh copy of the module per test: the
 * tests' setup registers the app's words in the shared one. */
const fresh = async () => { vi.resetModules(); return import("./text"); };
afterEach(() => { vi.restoreAllMocks(); vi.resetModules(); });

test("before anything registers, a key is drawn as itself, said once per key on the console", async () => {
  const { uiText } = await fresh();
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  expect(uiText("ui.close")).toBe("ui.close");
  expect(uiText("ui.close")).toBe("ui.close");
  expect(uiText("ui.cancel")).toBe("ui.cancel");
  expect(error).toHaveBeenCalledTimes(2);
  expect(String(error.mock.calls[0][0])).toContain("configureUi");
});

test("registered, a key is read through the page's words as it is drawn, with its params", async () => {
  const { configureUi, uiText, uiFormatLocale } = await fresh();
  let language = "en";
  configureUi({ text: (key, params) => `${language}:${key}:${JSON.stringify(params ?? {})}`, locale: () => language });
  expect(uiText("ui.closeNamed", { name: "Settings" })).toBe('en:ui.closeNamed:{"name":"Settings"}');
  language = "es";
  expect(uiText("ui.close")).toBe("es:ui.close:{}");
  expect(uiFormatLocale()).toBe("es");
});

test("the locale falls back to the page's language when the page gives none", async () => {
  const { configureUi, uiFormatLocale } = await fresh();
  document.documentElement.lang = "pl";
  expect(uiFormatLocale()).toBe("pl");
  configureUi({ text: (key) => key, locale: () => undefined });
  expect(uiFormatLocale()).toBe("pl");
});
