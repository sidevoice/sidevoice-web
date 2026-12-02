import { afterEach, expect, test } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { CAPTIONS_OPTIONS_KEY, DEFAULT_CAPTIONS_OPTIONS, readCaptionsOptions, setCaptionsOptions, useCaptionsOptions } from "./captions";

/* Whose captions show and how large (state/captions.ts): kept on this device under their own key, today's (both, medium) by
 * default and with nothing kept, anything unknown read as the default, followed here and from another page. */

afterEach(() => { localStorage.clear(); });

test("today's with nothing kept; a change is kept, the defaults take the key away", () => {
  expect(readCaptionsOptions()).toEqual({ who: "both", size: "m" });
  setCaptionsOptions({ who: "agent" });
  expect(JSON.parse(localStorage.getItem(CAPTIONS_OPTIONS_KEY)!)).toEqual({ who: "agent", size: "m" });
  setCaptionsOptions({ size: "l" });
  expect(readCaptionsOptions()).toEqual({ who: "agent", size: "l" });
  setCaptionsOptions(DEFAULT_CAPTIONS_OPTIONS);
  expect(localStorage.getItem(CAPTIONS_OPTIONS_KEY)).toBeNull();
});

test("anything unknown is read as the default, field by field; the same object until the kept text changes", () => {
  localStorage.setItem(CAPTIONS_OPTIONS_KEY, JSON.stringify({ who: "everyone", size: "s" }));
  const first = readCaptionsOptions();
  expect(first).toEqual({ who: "both", size: "s" });
  expect(readCaptionsOptions()).toBe(first);
  localStorage.setItem(CAPTIONS_OPTIONS_KEY, "not json");
  expect(readCaptionsOptions()).toEqual(DEFAULT_CAPTIONS_OPTIONS);
});

test("followed as they change here and in another page of this device (the desktop card)", () => {
  const { result } = renderHook(() => useCaptionsOptions());
  expect(result.current.who).toBe("both");
  act(() => setCaptionsOptions({ who: "me" }));
  expect(result.current.who).toBe("me");
  act(() => {
    localStorage.setItem(CAPTIONS_OPTIONS_KEY, JSON.stringify({ who: "agent", size: "s" }));
    window.dispatchEvent(new StorageEvent("storage", { key: CAPTIONS_OPTIONS_KEY }));
  });
  expect(result.current).toEqual({ who: "agent", size: "s" });
});
