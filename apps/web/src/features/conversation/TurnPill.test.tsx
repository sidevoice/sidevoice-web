import { readFileSync } from "node:fs";
import path from "node:path";
import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { TurnPill } from "./TurnPill";

const wait = (ms: number) => act(() => new Promise((resolve) => setTimeout(resolve, ms)));

function reducedMotion(matches: boolean) {
  window.matchMedia = ((media: string) => ({ media, matches, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia;
}

afterEach(() => {
  delete window.sidevoiceAudio;
  reducedMotion(false);
});

/** The five lines as they are drawn now: each one's angle (90 stands, 180 lies) and its length (a share of the longest). */
const lines = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>(".turn-line")].map((line) => {
  const [, angle, length] = /rotate\(([-\d.]+)deg\) scaleX\(([\d.]+)\)/.exec((line.lastElementChild as HTMLElement).style.transform)!;
  return { angle: Number(angle), length: Number(length) };
});
const lengths = (container: HTMLElement) => lines(container).map((line) => line.length);
const longest = (container: HTMLElement) => Math.max(...lengths(container));

test("one drawing of five lines: they stand while the person speaks and lie as lines of text while it is written; an image, with no word", () => {
  const { container, rerender } = render(<TurnPill phase="listening" frozen />);
  expect(lines(container).map((line) => line.angle)).toEqual([90, 90, 90, 90, 90]);
  expect(screen.getByRole("img", { name: "Listening" })).toBe(container.querySelector(".turn-mark"));
  const width = container.querySelector<HTMLElement>(".turn-mark")!.style.getPropertyValue("--mark-w");
  rerender(<TurnPill key="written" phase="transcribing" frozen />);
  expect(lines(container).map((line) => line.angle)).toEqual([180, 180, 180, 180, 180]);
  expect(new Set(lengths(container)).size).toBeGreaterThan(2);
  expect(screen.getByRole("img", { name: "Transcribing what you said" })).toBe(container.querySelector(".turn-mark"));
  // The two take the same room: the pill never changes width.
  expect(container.querySelector<HTMLElement>(".turn-mark")!.style.getPropertyValue("--mark-w")).toBe(width);
  // No word, no live region of its own: the one announcer is the caller's.
  expect(container).not.toHaveTextContent(/\S/);
  expect(container.querySelector("[role=status]")).toBeNull();
});

test("the lines follow the level they are given: longer the louder it is, not all alike, and short again in silence, where it is only read now and then", async () => {
  let level = 0;
  const read = vi.fn(() => level);
  const { container } = render(<TurnPill phase="listening" level={read} />);
  await wait(60);
  const silent = longest(container);
  level = 0.45;
  await wait(400);
  const quiet = longest(container);
  expect(quiet).toBeGreaterThan(silent);
  level = 0.8;
  await wait(400);
  expect(longest(container)).toBeGreaterThan(quiet * 1.2);
  expect(new Set(lengths(container)).size).toBeGreaterThan(2);
  level = 0;
  await wait(900);
  expect(longest(container)).toBe(silent);
  // Settled: no frame is asked for to draw nothing (a page that asks for them keeps rendering).
  const frames = vi.spyOn(globalThis, "requestAnimationFrame");
  read.mockClear();
  await wait(300);
  expect(frames).not.toHaveBeenCalled();
  expect(read.mock.calls.length).toBeGreaterThan(0);
  expect(read.mock.calls.length).toBeLessThan(10);
  frames.mockRestore();
});

/* In a call no level is given: the pill follows the call's microphone wherever it shows. */
test("in a call (no level given) the lines follow the call's microphone, on the stage and in the transcript", async () => {
  let level = 0;
  window.sidevoiceAudio = { level: () => level, readWaveform: () => null } as unknown as typeof window.sidevoiceAudio;
  const places = [render(<TurnPill phase="listening" size="stage" bare />), render(<TurnPill phase="listening" />)];
  await wait(60);
  const silent = places.map(({ container }) => longest(container));
  level = 0.7;
  await waitFor(() => places.forEach(({ container }, i) => expect(longest(container)).toBeGreaterThan(silent[i] * 1.5)), { timeout: 4000 });
});

test("once they stop, the same lines turn and lie down, and then blink; the microphone is no longer read; speaking again, they stand up", async () => {
  const read = vi.fn(() => 0.7);
  const { container, rerender } = render(<TurnPill phase="listening" level={read} />);
  await wait(150);
  const drawn = [...container.querySelectorAll(".turn-line")];
  rerender(<TurnPill phase="transcribing" level={read} />);
  read.mockClear();
  await wait(300);
  // On their way: neither standing nor lying yet, and not blinking.
  for (const { angle } of lines(container)) { expect(angle).toBeGreaterThan(90); expect(angle).toBeLessThanOrEqual(180); }
  expect(container.querySelector(".turn-mark")).not.toHaveAttribute("data-lying");
  await wait(800);
  expect(lines(container).map((line) => line.angle)).toEqual([180, 180, 180, 180, 180]);
  expect(container.querySelector(".turn-mark")).toHaveAttribute("data-lying");
  expect([...container.querySelectorAll(".turn-line")]).toEqual(drawn);
  expect(read).not.toHaveBeenCalled();
  rerender(<TurnPill phase="listening" level={read} />);
  await wait(1000);
  expect(lines(container).map((line) => line.angle)).toEqual([90, 90, 90, 90, 90]);
  expect(container.querySelector(".turn-mark")).not.toHaveAttribute("data-lying");
});

test("the blink is the stylesheet's, by opacity alone, one line after another", () => {
  const css = readFileSync(path.join(import.meta.dirname, "voice-bars.css"), "utf8");
  const blink = css.match(/@keyframes turn-line-blink \{(.*)\}\n/)![1];
  expect([...blink.matchAll(/([a-z-]+)\s*:/g)].map((match) => match[1])).toEqual(["opacity"]);
  expect(css).toMatch(/\.turn-mark\[data-lying\] \.turn-line \{ animation: turn-line-blink [^;]*var\(--blink\) infinite alternate; \}/);
  const { container } = render(<TurnPill phase="transcribing" frozen />);
  const waits = [...container.querySelectorAll<HTMLElement>(".turn-line")].map((line) => Number.parseInt(line.style.getPropertyValue("--blink"), 10));
  expect(waits).toEqual([...waits].sort((a, b) => a - b));
  expect(new Set(waits).size).toBe(5);
});

test("reduced motion: the two drawings are still, one shown at a time, and nothing is read", async () => {
  reducedMotion(true);
  const read = vi.fn(() => 0.8);
  const { container, rerender } = render(<TurnPill phase="listening" level={read} />);
  const mark = container.querySelector<HTMLElement>(".turn-mark")!;
  expect(mark).toHaveAttribute("data-still");
  const shown = () => container.querySelector<HTMLElement>(".turn-mark [data-shown]")!;
  const before = lines(shown());
  expect(before.map((line) => line.angle)).toEqual([90, 90, 90, 90, 90]);
  await wait(150);
  expect(lines(shown())).toEqual(before);
  rerender(<TurnPill phase="transcribing" level={read} />);
  expect(lines(shown()).map((line) => line.angle)).toEqual([180, 180, 180, 180, 180]);
  expect(read).not.toHaveBeenCalled();
  expect(container.querySelector(".turn-mark")).not.toHaveAttribute("data-lying");
});

test("the × and the announcer are the caller's, in the pill; a copy that is only measured reads nothing and does not move", async () => {
  const level = vi.fn(() => 0.8);
  window.sidevoiceAudio = { level, readWaveform: () => null } as unknown as typeof window.sidevoiceAudio;
  const { container } = render(<TurnPill phase="listening" frozen size="stage" action={<button type="button" className="cancel">x</button>}><span data-turn-announcer /></TurnPill>);
  const before = lines(container);
  await wait(120);
  expect(level).not.toHaveBeenCalled();
  expect(lines(container)).toEqual(before);
  expect(container.querySelector(".turn-pill")).toHaveAttribute("data-size", "stage");
  expect(container.querySelector(".turn-pill")).toHaveAttribute("data-action");
  expect(container.querySelector("button.cancel")).not.toBeNull();
  expect(container.querySelector("[data-turn-announcer]")).not.toBeNull();
});

test("it is the person's bubble, the transcript's size unless told; bare, the drawing alone; room for an × only with one, kept while it cannot be pressed", () => {
  const { container, rerender } = render(<TurnPill phase="listening" frozen className="mine" />);
  const pill = () => container.querySelector(".turn-pill")!;
  expect(pill()).toHaveClass("chat-bubble", "mine");
  expect(pill()).toHaveAttribute("data-role", "user");
  expect(pill()).toHaveAttribute("data-size", "inline");
  expect(pill()).toHaveAttribute("translate", "no");
  expect(pill()).not.toHaveAttribute("data-action");
  expect(pill().children).toHaveLength(1);
  rerender(<TurnPill phase="listening" frozen action={false} />);
  expect(pill().lastElementChild).toHaveClass("turn-cancel-space");
  rerender(<TurnPill phase="listening" frozen bare />);
  expect(pill()).not.toHaveClass("chat-bubble");
  expect(pill().querySelectorAll(".turn-line")).toHaveLength(5);
});
