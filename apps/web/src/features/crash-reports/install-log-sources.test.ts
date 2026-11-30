import { afterEach, describe, expect, test, vi } from "vitest";
import { installApp, removeApp } from "../../host/testing";
import type { MachineView } from "../../state/room-types";
import { webLogSources } from "./install-log-sources";

const machine = (over: Partial<MachineView>): MachineView => ({ id: "m1", host: "Mini", revoked: false, reach: "direct", state: "connected", ...over });
afterEach(() => { removeApp(); delete (window as { sidevoiceActions?: unknown }).sidevoiceActions; });

describe("webLogSources", () => {
  test("this device has a source only where the app serves its log", () => {
    const sources = webLogSources(() => []);
    expect(sources.open({ kind: "device" })).toBeNull();
    installApp({ appLog: { read: async () => ({}) } });
    expect(sources.open({ kind: "device" })).not.toBeNull();
  });

  test("a machine's source reads over its pairing's fingerprint, not its row id", async () => {
    const hostFetch = vi.fn(async () => new Response(JSON.stringify({ lines: [], cursor: "c0", more: false })));
    (window as unknown as { sidevoiceActions: unknown }).sidevoiceActions = { hostFetch };
    const sources = webLogSources(() => [machine({ pairingId: "fp-1" })]);
    await sources.open({ kind: "machine", id: "m1" })!.tail({ limit: 10 }, new AbortController().signal);
    expect(hostFetch).toHaveBeenCalledWith("fp-1", "/api/logs?limit=10", expect.objectContaining({ cache: "no-store" }));
    expect(hostFetch).toHaveBeenCalledWith("fp-1", "/api/logs?source=connector&limit=10", expect.objectContaining({ cache: "no-store" }));
  });

  test("a machine's stream merges its core and its connector, each line tagged", async () => {
    const page = (text: string) => new Response(JSON.stringify({ lines: [{ id: "1", text }], cursor: "c1", more: false }));
    const hostFetch = vi.fn(async (_fp: string, path: string) => page(path.includes("source=connector") ? "2026-11-30T10:00:02Z  INFO conn" : "2026-11-30T10:00:01Z  INFO core"));
    (window as unknown as { sidevoiceActions: unknown }).sidevoiceActions = { hostFetch };
    const sources = webLogSources(() => [machine({ pairingId: "fp-1" })]);
    const batch = await sources.open({ kind: "machine", id: "m1" })!.tail({ limit: 10 }, new AbortController().signal);
    expect(batch.lines.map((l) => l.piece)).toEqual(["core", "connector"]);
  });

  test("this device reads its core and connector too, over the local pairing, beside the app's log", async () => {
    const hostFetch = vi.fn(async () => new Response(JSON.stringify({ lines: [{ id: "1", text: "2026-11-30T10:00:01Z  INFO x" }], cursor: "c1", more: false })));
    (window as unknown as { sidevoiceActions: unknown }).sidevoiceActions = { hostFetch };
    installApp({ appLog: { read: async () => ({ lines: [{ id: "1", text: "2026-11-30T10:00:00Z  INFO app" }], cursor: "a1", more: false }) } });
    const sources = webLogSources(() => [machine({ id: "here", local: true, pairingId: "fp-local" })]);
    const batch = await sources.open({ kind: "device" })!.tail({ limit: 10 }, new AbortController().signal);
    expect(batch.lines.map((l) => l.piece)).toEqual(["app", "core", "connector"]);
    expect(hostFetch).toHaveBeenCalledWith("fp-local", expect.any(String), expect.anything());
  });

  test("this device without a local core shows the app's log alone; a browser with neither has none", async () => {
    installApp({ appLog: { read: async () => ({ lines: [{ id: "1", text: "x" }], cursor: "a1", more: false }) } });
    const batch = await webLogSources(() => [machine({ id: "here", local: true })]).open({ kind: "device" })!.tail({ limit: 10 }, new AbortController().signal);
    expect(batch.lines.map((l) => l.piece)).toEqual(["app"]);
    removeApp();
    expect(webLogSources(() => [machine({ id: "here", local: true })]).open({ kind: "device" })).toBeNull();
  });

  test("a machine without a pairing, or an unknown one, has none", () => {
    const sources = webLogSources(() => [machine({})]);
    expect(sources.open({ kind: "machine", id: "m1" })).toBeNull();
    expect(sources.open({ kind: "machine", id: "nope" })).toBeNull();
  });
});
