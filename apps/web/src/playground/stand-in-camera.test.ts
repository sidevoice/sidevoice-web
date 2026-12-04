import { afterEach, expect, test, vi } from "vitest";
import { act } from "react";
import type { CodeScan } from "../host";
import { host } from "../host";
import { installedMembers } from "../host/testing";
import { preparePlayground } from "./Playground";
import { standCamera } from "./stand-in-camera";

/* The playground's "Phone app's camera": the stand-in camera offered as the app's `codeScanner` (through the dev harness), and
 * taken back; it reads this playground's own code, which its mock pairs. */

let dispose: (() => void) | null = null;
afterEach(() => { dispose?.(); dispose = null; vi.useRealTimers(); });

test("a browser's page: on, an app that offers only the camera; off, a browser's page again", () => {
  ({ dispose } = preparePlayground("browser"));
  expect(host().codeScanner).toBeNull();
  standCamera(true);
  expect(Object.keys(installedMembers())).toEqual(["codeScanner"]);
  expect(host().codeScanner).not.toBeNull();
  standCamera(false);
  expect(host().codeScanner).toBeNull();
});

test("the desktop app's page keeps its members beside the camera; prepared with it on, it is there from the start", () => {
  ({ dispose } = preparePlayground("app", true));
  expect(installedMembers().codeScanner).toBeTruthy();
  expect(installedMembers().localHost).toBeTruthy();
  standCamera(false);
  expect(installedMembers().codeScanner).toBeUndefined();
  expect(installedMembers().localHost).toBeTruthy();
});

test("it reads the playground's own code, the Workstation's (which Connect pairs in the mock), a scene behind the page while it scans", async () => {
  ({ dispose } = preparePlayground("app", true));
  const scanner = host().codeScanner!;
  expect(await scanner.request()).toBe("granted");
  vi.useFakeTimers({ shouldAdvanceTime: true });
  let read!: Promise<CodeScan>;
  await act(async () => { read = scanner.scan(); });
  expect(document.querySelectorAll("[data-stand-in-camera]")).toHaveLength(1);
  await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
  const result = await read;
  expect(result.status).toBe("scanned");
  const text = result.status === "scanned" ? result.text : "";
  expect(JSON.parse(atob(text.slice(4).replace(/-/g, "+").replace(/_/g, "/"))).host).toBe("Workstation");
  // Taken away a moment after the scan ends (never inside a render).
  await act(async () => { await vi.runOnlyPendingTimersAsync(); });
  expect(document.querySelector("[data-stand-in-camera]")).toBeNull();
});

test("Cancel ends a scan at once, and a second scan ends the first, cancelled: one at a time, as the app's", async () => {
  ({ dispose } = preparePlayground("app", true));
  const scanner = host().codeScanner!;
  let first!: Promise<CodeScan>, second!: Promise<CodeScan>;
  await act(async () => { first = scanner.scan(); });
  await act(async () => { second = scanner.scan(); });
  expect(await first).toEqual({ status: "cancelled" });
  await act(async () => { await scanner.cancel(); });
  expect(await second).toEqual({ status: "cancelled" });
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 5)); });
  expect(document.querySelector("[data-stand-in-camera]")).toBeNull();
});
