import { afterEach, describe, expect, test, vi } from "vitest";
import { mergeEvents, type LogEvent, type LogPiece } from "./log-model";
import { LogCursorExpired, type LogBatch, type LogSource } from "./log-sources";
import { mergedLogSource } from "./merged-log-source";

const stamp = (s: number) => `2026-11-30T10:00:${String(s).padStart(2, "0")}.000Z  INFO `;
const line = (piece: LogPiece, id: string, text: string): LogEvent => ({ id, piece, text });
const fixed = (piece: LogPiece, texts: string[]): LogSource => ({
  tail: async () => ({ lines: texts.map((text, i) => line(piece, String(i), text)), cursor: `${piece}-c` }),
});
const broken = (error: unknown = new Error("503")): LogSource => ({ tail: () => Promise.reject(error) });
const signal = () => new AbortController().signal;
const marks = (lines: LogEvent[]) => lines.map((l) => l.text.trim().split(/\s+/).pop());
afterEach(() => vi.useRealTimers());

describe("mergedLogSource tail", () => {
  test("merges the pieces' lines by time, each tagged with its piece", async () => {
    const source = mergedLogSource([
      { piece: "core", source: fixed("core", [stamp(1) + "a", stamp(4) + "d"]) },
      { piece: "connector", source: fixed("connector", [stamp(2) + "b", stamp(3) + "c"]) },
    ]);
    const batch = await source.tail({ limit: 10 }, signal());
    expect(marks(batch.lines)).toEqual(["a", "b", "c", "d"]);
    expect(batch.lines.map((l) => l.piece)).toEqual(["core", "connector", "connector", "core"]);
    expect(new Set(batch.lines.map((l) => l.id)).size).toBe(4);
    expect(batch.failed).toEqual([]);
  });

  test("keeps the last N of the merged stream", async () => {
    const source = mergedLogSource([
      { piece: "core", source: fixed("core", [stamp(1) + "a", stamp(3) + "c"]) },
      { piece: "connector", source: fixed("connector", [stamp(2) + "b", stamp(4) + "d"]) },
    ]);
    expect(marks((await source.tail({ limit: 2 }, signal())).lines)).toEqual(["c", "d"]);
  });

  test("a line without a time keeps its place after the previous line of its piece", async () => {
    const source = mergedLogSource([
      { piece: "core", source: fixed("core", [stamp(1) + "a", "   at-frame", stamp(5) + "e"]) },
      { piece: "connector", source: fixed("connector", [stamp(2) + "b"]) },
    ]);
    expect(marks((await source.tail({ limit: 10 }, signal())).lines)).toEqual(["a", "at-frame", "b", "e"]);
  });

  test("a piece that cannot be read is reported and the others are shown", async () => {
    const source = mergedLogSource([
      { piece: "core", source: fixed("core", [stamp(1) + "a"]) },
      { piece: "connector", source: broken() },
    ]);
    const batch = await source.tail({ limit: 10 }, signal());
    expect(marks(batch.lines)).toEqual(["a"]);
    expect(batch.failed).toEqual(["connector"]);
  });

  test("rejects when no piece can be read", async () => {
    const source = mergedLogSource([{ piece: "core", source: broken() }, { piece: "connector", source: broken() }]);
    await expect(source.tail({ limit: 10 }, signal())).rejects.toThrow("503");
  });
});

/** A follow the test drives by hand. */
function driven(piece: LogPiece) {
  const hooks = { push: (_batch: LogBatch) => {}, fail: (_error: unknown) => {}, follows: 0 };
  const source: LogSource = {
    ...fixed(piece, []),
    follow(_options, onLines, onError) { hooks.follows++; hooks.push = onLines; hooks.fail = (e) => onError?.(e); return () => {}; },
  };
  return { source, hooks };
}

describe("mergedLogSource follow", () => {
  test("merges new pages as they arrive, tagged and with the merged cursor", async () => {
    const core = driven("core"), connector = driven("connector");
    const source = mergedLogSource([{ piece: "core", source: core.source }, { piece: "connector", source: connector.source }]);
    const { cursor } = await source.tail({ limit: 10 }, signal());
    const got: LogBatch[] = [];
    const stop = source.follow!({ sinceCursor: cursor }, (batch) => got.push(batch));
    core.hooks.push({ lines: [line("core", "9", stamp(7) + "x")], cursor: "core-c2" });
    connector.hooks.push({ lines: [line("connector", "9", stamp(6) + "y")], cursor: "conn-c2" });
    expect(got.map((b) => [b.lines[0].piece, b.lines[0].id])).toEqual([["core", "core:9"], ["connector", "connector:9"]]);
    expect(JSON.parse(got[1].cursor)).toEqual({ core: "core-c2", connector: "conn-c2" });
    // The viewer puts them in time order.
    expect(marks(mergeEvents(got[0].lines, got[1].lines))).toEqual(["y", "x"]);
    stop();
  });

  test("a piece whose cursor expired is reported while the other goes on", async () => {
    const core = driven("core"), connector = driven("connector");
    const source = mergedLogSource([{ piece: "core", source: core.source }, { piece: "connector", source: connector.source }]);
    const { cursor } = await source.tail({ limit: 10 }, signal());
    const got: LogBatch[] = [];
    source.follow!({ sinceCursor: cursor }, (batch) => got.push(batch));
    connector.hooks.fail(new LogCursorExpired());
    core.hooks.push({ lines: [line("core", "1", stamp(1) + "ok")], cursor: "core-c2" });
    expect(got[0]).toMatchObject({ lines: [], failed: ["connector"] });
    expect(got[1].lines).toHaveLength(1);
    expect(got[1].failed).toEqual(["connector"]);
  });

  test("a broken follow is taken up again from its own cursor, and given up on after three tries", async () => {
    vi.useFakeTimers();
    const core = driven("core"), connector = driven("connector");
    const source = mergedLogSource([{ piece: "core", source: core.source }, { piece: "connector", source: connector.source }]);
    const { cursor } = await source.tail({ limit: 10 }, signal());
    const got: LogBatch[] = [];
    source.follow!({ sinceCursor: cursor }, (batch) => got.push(batch));
    for (const wait of [1000, 3000, 9000]) { connector.hooks.fail(new Error("drop")); vi.advanceTimersByTime(wait); }
    expect(connector.hooks.follows).toBe(4);
    expect(core.hooks.follows).toBe(1);
    connector.hooks.fail(new Error("drop"));
    expect(got.at(-1)?.failed).toEqual(["connector"]);
  });

  test("a piece that failed at the tail is not followed", async () => {
    const core = driven("core");
    const source = mergedLogSource([{ piece: "core", source: core.source }, { piece: "connector", source: broken() }]);
    const { cursor } = await source.tail({ limit: 10 }, signal());
    const got: LogBatch[] = [];
    source.follow!({ sinceCursor: cursor }, (batch) => got.push(batch));
    core.hooks.push({ lines: [line("core", "1", stamp(1) + "ok")], cursor: "c2" });
    expect(got[0].failed).toEqual(["connector"]);
  });
});

describe("mergeEvents", () => {
  const ev = (piece: LogPiece, id: string, at: number): LogEvent => ({ id, piece, text: id, at });
  test("appends what is later and slots in what is earlier, stably", () => {
    const before = [ev("core", "a", 1), ev("core", "c", 3)];
    expect(mergeEvents(before, [ev("connector", "d", 4)]).map((e) => e.id)).toEqual(["a", "c", "d"]);
    expect(mergeEvents(before, [ev("connector", "b", 2), ev("connector", "c2", 3)]).map((e) => e.id)).toEqual(["a", "b", "c", "c2"]);
  });
  test("events without a time are appended in order", () => {
    expect(mergeEvents([{ id: "1", piece: "app", text: "1" }], [{ id: "2", piece: "app", text: "2" }]).map((e) => e.id)).toEqual(["1", "2"]);
  });
});
