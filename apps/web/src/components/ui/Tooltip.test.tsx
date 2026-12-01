import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Tooltip } from "./Tooltip";

/* A tooltip opens on hover and on focus the browser shows (`:focus-visible`: a key moved it there), never on focus a
 * script put there — a dialog or a notice closing used to land focus on the stage's model chips and open theirs. */

/** jsdom counts any focus as visible: whether the last focus was a key's is the test's to say. */
let keyboard = false;
const matches = Element.prototype.matches;
beforeEach(() => {
  keyboard = false;
  vi.spyOn(Element.prototype, "matches").mockImplementation(function (this: Element, selector: string) {
    return selector === ":focus-visible" ? keyboard && document.activeElement === this : matches.call(this, selector);
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

function chip() {
  render(<Tooltip content="whisper-base · on this device · ready"><span className="voice-chip" tabIndex={0}>whisper-base</span></Tooltip>);
  return document.querySelector<HTMLElement>(".voice-chip")!;
}
/** Past the tooltip's delay. */
const wait = () => act(() => new Promise((resolve) => setTimeout(resolve, 600)));

test("focus a script puts on it opens no tooltip", async () => {
  const element = chip();
  act(() => { element.focus(); });
  expect(element).toHaveFocus();
  await wait();
  expect(screen.queryByRole("tooltip")).toBeNull();
});

test("focus a key moves there opens it", async () => {
  const element = chip();
  keyboard = true;
  act(() => { element.focus(); });
  expect(await screen.findByRole("tooltip")).toHaveTextContent("whisper-base · on this device · ready");
});

test("focus given back after a tap opens none, though the browser would ring it (Safari rings what a script focuses after a tap)", async () => {
  const element = chip();
  keyboard = true;
  document.documentElement.setAttribute("data-input", "pointer");
  try {
    act(() => { element.focus(); });
    await wait();
    expect(screen.queryByRole("tooltip")).toBeNull();
  } finally { document.documentElement.removeAttribute("data-input"); }
});

test("hovering it opens it", async () => {
  const element = chip();
  fireEvent.pointerMove(element, { pointerType: "mouse" });
  await wait();
  expect(screen.getByRole("tooltip")).toHaveTextContent("whisper-base · on this device · ready");
});

test("turned off it opens nothing and keeps its trigger the same element; turned on it opens as any does", async () => {
  const tip = (enabled: boolean) => <Tooltip content={enabled ? "GPU · Apple M3 Max (40-core) · Metal" : undefined} enabled={enabled}>
    <span className="cut-chip" tabIndex={0}>GPU · Apple…</span></Tooltip>;
  const { rerender } = render(tip(false));
  const element = document.querySelector<HTMLElement>(".cut-chip")!;
  // Off, Radix is not asked: no "tooltip.open" goes out to close another tooltip or skip the next one's delay.
  const opened = vi.fn();
  document.addEventListener("tooltip.open", opened);
  fireEvent.pointerMove(element, { pointerType: "mouse" });
  keyboard = true;
  act(() => { element.focus(); });
  await wait();
  document.removeEventListener("tooltip.open", opened);
  expect(opened).not.toHaveBeenCalled();
  expect(screen.queryByRole("tooltip")).toBeNull();
  rerender(tip(true));
  expect(document.querySelector(".cut-chip")).toBe(element);
  act(() => { element.blur(); element.focus(); });
  expect(await screen.findByRole("tooltip")).toHaveTextContent("GPU · Apple M3 Max (40-core) · Metal");
  // Off while open, it closes; on again, it stays closed until something opens it.
  rerender(tip(false));
  expect(screen.queryByRole("tooltip")).toBeNull();
  act(() => { element.blur(); });
  rerender(tip(true));
  await wait();
  expect(screen.queryByRole("tooltip")).toBeNull();
});
