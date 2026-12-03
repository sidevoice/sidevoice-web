import { afterEach, expect, test } from "vitest";
import { act } from "react";
import type { CodeScan } from "../host";
import { host } from "../host";
import { installedMembers } from "../host/testing";
import { preparePlayground } from "./Playground";
import { standCamera } from "./stand-in-camera";
import { sampleCode } from "./mock-room";

/* The playground's "Phone app's camera": the stand-in camera offered as the app's `codeScanner` (through the dev harness), and
 * taken back; it reads this playground's own code, which its mock pairs. */

let dispose: (() => void) | null = null;
afterEach(() => { dispose?.(); dispose = null; });

test("a browser's page: on, an app that offers only the camera; off, a browser's page again", () => {
  ({ dispose } = preparePlayground("browser"));
  expect(host().codeScanner).toBeNull();
  standCamera(true);
  expect(Object.keys(installedMembers())).toEqual(["codeScanner"]);
  expect(host().codeScanner).not.toBeNull();
  standCamera(false);
  expect(host().codeScanner).toBeNull();
});

test("the desktop app's page keeps its members beside the camera; prepared with it on, it is there from the start", async () => {
  ({ dispose } = preparePlayground("app", true));
  const members = installedMembers();
  expect(members.codeScanner).toBeTruthy();
  expect(members.localHost).toBeTruthy();
  const scanner = host().codeScanner!;
  expect(await scanner.request()).toBe("granted");
  // It reads the playground's code: the Workstation's, which Connect pairs in the mock.
  // The scene behind the page (a React root of its own) is drawn and taken away inside act.
  let read!: Promise<CodeScan>;
  await act(async () => { read = scanner.scan(); });
  expect(document.querySelector("[data-stand-in-camera]")).not.toBeNull();
  await act(async () => { await scanner.cancel(); });
  expect(document.querySelector("[data-stand-in-camera]")).toBeNull();
  expect(await read).toEqual({ status: "cancelled" });
  expect(sampleCode()).toMatch(/^SV1\./);
  standCamera(false);
  expect(installedMembers().codeScanner).toBeUndefined();
  expect(installedMembers().localHost).toBeTruthy();
});
