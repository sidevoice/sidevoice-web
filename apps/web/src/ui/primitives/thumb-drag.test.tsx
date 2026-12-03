import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { Segmented } from "./Segmented";
import { Switch } from "./Switch";
import { HOLD_MS, nearestEnabled, thumbOver } from "./thumb-drag";

afterEach(() => { vi.useRealTimers(); });

/* Segmented's indicator and Switch's thumb can be dragged (operator, 2026-12-03): pressed it reacts, moved it follows the
 * pointer, let go it snaps to the nearest option and chooses it; a click and the keyboard choose as before. jsdom lays nothing
 * out and has no PointerEvent: the boxes are given by hand, and the pointer is a mouse event of that type with its id. */
if (!("PointerEvent" in window)) {
  Object.assign(window, { PointerEvent: class extends MouseEvent {
    pointerId: number; pointerType: string; isPrimary: boolean;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 1; this.pointerType = init.pointerType ?? "mouse"; this.isPrimary = init.isPrimary ?? true;
    }
  } });
}

/** A primary pointer at `clientX`, its button down (as while pressed and dragged). */
const pointer = (clientX: number) => ({ clientX, pointerId: 1, pointerType: "mouse", isPrimary: true, button: 0, buttons: 1 });
/** Gives `node` a laid-out box: its offset in its parent and its width, and the rect a pointer is read against. */
function lay(node: HTMLElement, left: number, width: number) {
  Object.defineProperty(node, "offsetLeft", { configurable: true, value: left });
  Object.defineProperty(node, "offsetWidth", { configurable: true, value: width });
  Object.defineProperty(node, "clientWidth", { configurable: true, value: width });
  node.getBoundingClientRect = () => ({ left, width, x: left, y: 0, top: 0, right: left + width, bottom: 20, height: 20, toJSON: () => ({}) });
}

describe("where a dragged thumb is drawn and where it lands", () => {
  const boxes = [[3, 80], [83, 100], [183, 60]] as const;
  test("it passes from one option's width to the next's, and never past the first or the last option's centre", () => {
    expect(thumbOver(43, boxes)).toMatchObject({ left: 3, width: 80, under: 0 });
    expect(thumbOver(133, boxes)).toMatchObject({ left: 83, width: 100, under: 1 });
    const between = thumbOver((43 + 133) / 2, boxes);
    expect(between.width).toBe(90);
    expect(thumbOver(-50, boxes).center).toBe(43);
    expect(thumbOver(999, boxes).center).toBe(213);
  });
  test("a right-to-left row (its first option at the right) is read along the row all the same", () => {
    const rtl = [[183, 60], [83, 100], [3, 80]] as const;
    expect(thumbOver(213, rtl)).toMatchObject({ left: 183, width: 60, under: 0 });
    expect(thumbOver(43, rtl)).toMatchObject({ left: 3, width: 80, under: 2 });
    expect(thumbOver(999, rtl).center).toBe(213);
    expect(thumbOver(-50, rtl).center).toBe(43);
  });
  test("let go, it lands on the nearest option that can be chosen", () => {
    expect(nearestEnabled(200, boxes, [true, true, true])).toBe(2);
    expect(nearestEnabled(200, boxes, [true, true, false])).toBe(1);
    expect(nearestEnabled(10, boxes, [false, false, false])).toBe(-1);
  });
});

const ITEMS = [{ value: "system", label: "System" }, { value: "light", label: "Light" }, { value: "dark", label: "Dark" }];
/** A Segmented whose parent takes what is chosen: at once, or (`later`) when `settle` is called, or never. */
function segmented(onChange = vi.fn(), items: { value: string; label: string; disabled?: boolean }[] = ITEMS, later = false) {
  let settle: (value: string) => void = () => undefined;
  function Live() {
    const [value, setValue] = useState("system");
    settle = (next) => act(() => setValue(next));
    return <Segmented label="Appearance" value={value} items={items} onChange={(next) => { onChange(next); if (!later) setValue(next); }} />;
  }
  render(<Live />);
  const row = screen.getByRole("radiogroup");
  lay(row, 0, 300);
  screen.getAllByRole("radio").forEach((radio, index) => lay(radio, 3 + index * 98, 98));
  return { row, onChange, settle: (value: string) => settle(value), radio: (name: string) => screen.getByRole("radio", { name }), indicator: row.querySelector<HTMLElement>(".ui-segmented-indicator")! };
}

describe("Segmented", () => {
  test("dragging the indicator from the chosen segment to another chooses it on release, and the click it ends with chooses nothing more", () => {
    const { row, onChange, radio, indicator } = segmented();
    fireEvent.pointerDown(radio("System"), pointer(52));
    expect(row).toHaveAttribute("data-grabbed");
    fireEvent.pointerMove(row, pointer(60));
    expect(row).toHaveAttribute("data-dragging");
    expect(indicator.style.transition).toBe("none");
    fireEvent.pointerMove(row, pointer(248));
    // It follows the pointer, at the width of what it is over, and that segment wears the chosen words' ink.
    expect(indicator.style.translate).toBe("199px 0");
    expect(radio("Dark")).toHaveAttribute("data-under");
    fireEvent.pointerUp(row, pointer(248));
    fireEvent.click(radio("System"));
    expect(onChange.mock.calls).toEqual([["dark"]]);
    expect(radio("Dark")).toHaveAttribute("aria-checked", "true");
    // Let go: its inline place goes, so it lands on its spring; nothing is left marked.
    expect(indicator.getAttribute("style")).toBeFalsy();
    expect(row).not.toHaveAttribute("data-dragging");
    expect(row).not.toHaveAttribute("data-grabbed");
    expect(row.querySelector("[data-under]")).toBeNull();
  });

  test("a touch's implicit capture taken from the segment's words (their lostpointercapture bubbling up) does not cancel it", () => {
    const { row, onChange, radio } = segmented();
    const words = radio("System").querySelector(".ui-segment-label")!;
    fireEvent.pointerDown(words, { ...pointer(52), pointerType: "touch" });
    fireEvent.pointerMove(row, { ...pointer(60), pointerType: "touch" });
    fireEvent.lostPointerCapture(words, { ...pointer(60), pointerType: "touch" });
    expect(row).toHaveAttribute("data-dragging");
    fireEvent.pointerMove(row, { ...pointer(150), pointerType: "touch" });
    fireEvent.pointerUp(row, { ...pointer(150), pointerType: "touch" });
    expect(onChange.mock.calls).toEqual([["light"]]);
    // Its own capture lost mid-drag (the row taken out from under it), it snaps back.
    fireEvent.pointerDown(radio("Light"), pointer(150));
    fireEvent.pointerMove(row, pointer(250));
    fireEvent.lostPointerCapture(row, pointer(250));
    fireEvent.pointerUp(row, pointer(250));
    expect(onChange.mock.calls).toEqual([["light"]]);
  });

  test("let go nearer the segment it started on, nothing is chosen and it goes back", () => {
    const { row, onChange, radio, indicator } = segmented();
    fireEvent.pointerDown(radio("System"), pointer(52));
    fireEvent.pointerMove(row, pointer(80));
    fireEvent.pointerUp(row, pointer(80));
    expect(onChange).not.toHaveBeenCalled();
    expect(indicator.getAttribute("style")).toBeFalsy();
  });

  test("a drag the browser cancels (a scroll took the touch) chooses nothing", () => {
    const { row, onChange, radio } = segmented();
    fireEvent.pointerDown(radio("System"), pointer(52));
    fireEvent.pointerMove(row, pointer(248));
    fireEvent.pointerCancel(row, pointer(248));
    expect(onChange).not.toHaveBeenCalled();
    expect(radio("System")).toHaveAttribute("aria-checked", "true");
  });

  test("let go over a segment that can't be chosen, it lands on the nearest one that can", () => {
    const { row, onChange, radio } = segmented(vi.fn(), [...ITEMS.slice(0, 2), { value: "dark", label: "Dark", disabled: true }]);
    fireEvent.pointerDown(radio("System"), pointer(52));
    fireEvent.pointerMove(row, pointer(250));
    fireEvent.pointerUp(row, pointer(250));
    expect(onChange.mock.calls).toEqual([["light"]]);
  });

  test("only the chosen segment's indicator drags: a press on another is its click, as before", () => {
    const { row, onChange, radio } = segmented();
    fireEvent.pointerDown(radio("Light"), pointer(150));
    expect(row).not.toHaveAttribute("data-grabbed");
    fireEvent.pointerMove(row, pointer(250));
    expect(row).not.toHaveAttribute("data-dragging");
    fireEvent.pointerUp(row, pointer(250));
    fireEvent.click(radio("Light"));
    expect(onChange.mock.calls).toEqual([["light"]]);
  });

  test("it captures the pointer once it is a drag, not at the press; cancelled, it leaves nothing behind", () => {
    const { row, radio, indicator } = segmented();
    const captured = vi.fn();
    Object.assign(row, { setPointerCapture: captured });
    fireEvent.pointerDown(radio("System"), pointer(52));
    expect(captured).not.toHaveBeenCalled();
    fireEvent.pointerMove(row, pointer(80));
    expect(captured).toHaveBeenCalledWith(1);
    fireEvent.pointerCancel(row, pointer(80));
    expect(indicator.getAttribute("style")).toBeFalsy();
    for (const name of ["data-grabbed", "data-dragging"]) expect(row).not.toHaveAttribute(name);
    expect(row.querySelector("[data-under]")).toBeNull();
  });

  test("over a segment that can't be chosen, the one it would land on wears the ink, never the disabled one", () => {
    const { row, radio } = segmented(vi.fn(), [...ITEMS.slice(0, 2), { value: "dark", label: "Dark", disabled: true }]);
    fireEvent.pointerDown(radio("System"), pointer(52));
    fireEvent.pointerMove(row, pointer(248));
    expect(radio("Dark")).not.toHaveAttribute("data-under");
    expect(radio("Light")).toHaveAttribute("data-under");
  });

  test("a caller that takes the value later: the indicator is held where it was let go to until it does, and focus follows it", () => {
    vi.useFakeTimers();
    const { row, onChange, settle, radio, indicator } = segmented(vi.fn(), ITEMS, true);
    act(() => { radio("System").focus(); });
    fireEvent.pointerDown(radio("System"), pointer(52));
    fireEvent.pointerMove(row, pointer(248));
    fireEvent.pointerUp(row, pointer(248));
    expect(onChange.mock.calls).toEqual([["dark"]]);
    expect(radio("System")).toHaveAttribute("aria-checked", "true");
    // Held on Dark (its box, on the stylesheet's transition), not run back to System.
    expect(indicator.style.translate).toBe("199px 0");
    expect(indicator.style.transition).toBe("");
    settle("dark");
    expect(indicator.getAttribute("style")).toBeFalsy();
    expect(radio("Dark")).toHaveFocus();
  });

  test("a caller that never takes it: after a while the indicator goes back to what is chosen, and focus stays", () => {
    vi.useFakeTimers();
    const { row, radio, indicator } = segmented(vi.fn(), ITEMS, true);
    act(() => { radio("System").focus(); });
    fireEvent.pointerDown(radio("System"), pointer(52));
    fireEvent.pointerMove(row, pointer(248));
    fireEvent.pointerUp(row, pointer(248));
    expect(indicator.style.translate).toBe("199px 0");
    act(() => { vi.advanceTimersByTime(HOLD_MS); });
    expect(indicator.getAttribute("style")).toBeFalsy();
    expect(radio("System")).toHaveFocus();
  });

  test("a press let go where the row never hears it is forgotten: no ghost drag after, the next drag works, the next click counts", () => {
    vi.useFakeTimers();
    const { row, onChange, radio } = segmented();
    fireEvent.pointerDown(radio("System"), pointer(52));
    // Let go outside, before it was a drag (nothing captured): only the window hears it.
    fireEvent.pointerUp(window, pointer(52));
    expect(row).not.toHaveAttribute("data-grabbed");
    // The mouse comes back over it, buttons up: no drag.
    fireEvent.pointerMove(row, { ...pointer(248), buttons: 0 });
    expect(row).not.toHaveAttribute("data-dragging");
    fireEvent.click(radio("Light"));
    expect(onChange.mock.calls).toEqual([["light"]]);
    // A drag's swallowed click is one click: the next one counts.
    fireEvent.pointerDown(radio("Light"), pointer(150));
    fireEvent.pointerMove(row, pointer(250));
    fireEvent.pointerUp(row, pointer(250));
    fireEvent.click(radio("Dark"));
    act(() => { vi.advanceTimersByTime(1); });
    fireEvent.click(radio("System"));
    expect(onChange.mock.calls).toEqual([["light"], ["dark"], ["system"]]);
  });

  test("a press whose release nobody heard (let go outside the page): the mouse back over it with its buttons up starts nothing", () => {
    const { row, radio, indicator } = segmented();
    fireEvent.pointerDown(radio("System"), pointer(52));
    fireEvent.pointerMove(row, { ...pointer(248), buttons: 0 });
    expect(row).not.toHaveAttribute("data-dragging");
    expect(row).not.toHaveAttribute("data-grabbed");
    expect(indicator.getAttribute("style")).toBeFalsy();
  });

  test("a press whose release went unheard, and whose mouse comes back still down, is forgotten by the next press", () => {
    const { row, onChange, radio } = segmented();
    fireEvent.pointerDown(radio("System"), pointer(52));
    fireEvent.pointerDown(radio("System"), { ...pointer(52), pointerId: 2 });
    fireEvent.pointerMove(row, { ...pointer(248), pointerId: 2 });
    fireEvent.pointerUp(row, { ...pointer(248), pointerId: 2 });
    expect(onChange.mock.calls).toEqual([["dark"]]);
  });

  test("a press that never moves past the slop stays a click; the arrow keys still choose", () => {
    const { row, onChange, radio } = segmented();
    fireEvent.pointerDown(radio("System"), pointer(52));
    fireEvent.pointerMove(row, pointer(54));
    expect(row).not.toHaveAttribute("data-dragging");
    fireEvent.pointerUp(row, pointer(54));
    fireEvent.click(radio("Dark"));
    expect(onChange.mock.calls).toEqual([["dark"]]);
    act(() => { radio("Dark").focus(); });
    fireEvent.keyDown(radio("Dark"), { key: "ArrowLeft" });
    expect(onChange.mock.calls).toEqual([["dark"], ["light"]]);
    expect(radio("Light")).toHaveFocus();
  });
});

function switched(initial = false, onChange = vi.fn(), later = false) {
  let settle: (on: boolean) => void = () => undefined;
  function Live() {
    const [on, setOn] = useState(initial);
    settle = (next) => act(() => setOn(next));
    return <Switch aria-label="Thinking sound" checked={on} onChange={(next) => { onChange(next); if (!later) setOn(next); }} />;
  }
  render(<Live />);
  const track = screen.getByRole("switch");
  lay(track, 0, 40);
  const thumb = track.querySelector<HTMLElement>(".ui-switch-thumb")!;
  lay(thumb, 2, 20);
  return { track, thumb, onChange, settle: (on: boolean) => settle(on) };
}

describe("Switch", () => {
  test("dragging the thumb past the middle turns it on, once (the click it ends with does nothing more); back, off", () => {
    const { track, thumb, onChange } = switched();
    fireEvent.pointerDown(track, pointer(12));
    fireEvent.pointerMove(track, pointer(18));
    expect(track).toHaveAttribute("data-dragging");
    expect(track).toHaveAttribute("data-drag-side", "off");
    fireEvent.pointerMove(track, pointer(40));
    // Clamped to its travel (16px: 40 less the thumb's 20 and 2px either side), and it says it would land on.
    expect(thumb.style.translate).toBe("16px 0");
    expect(track).toHaveAttribute("data-drag-side", "on");
    fireEvent.pointerUp(track, pointer(40));
    fireEvent.click(track);
    expect(onChange.mock.calls).toEqual([[true]]);
    expect(track).toHaveAttribute("aria-checked", "true");
    expect(thumb.getAttribute("style")).toBeFalsy();
    expect(track).not.toHaveAttribute("data-dragging");
    expect(track).not.toHaveAttribute("data-drag-side");
    // And back: from on, to the left.
    fireEvent.pointerDown(track, pointer(30));
    fireEvent.pointerMove(track, pointer(5));
    fireEvent.pointerUp(track, pointer(5));
    fireEvent.click(track);
    expect(onChange.mock.calls).toEqual([[true], [false]]);
  });

  test("the thumb's implicit touch capture, taken by the switch, does not cancel the drag", () => {
    const { track, thumb, onChange } = switched();
    fireEvent.pointerDown(thumb, { ...pointer(12), pointerType: "touch" });
    fireEvent.pointerMove(track, { ...pointer(20), pointerType: "touch" });
    fireEvent.lostPointerCapture(thumb, { ...pointer(20), pointerType: "touch" });
    fireEvent.pointerMove(track, { ...pointer(40), pointerType: "touch" });
    fireEvent.pointerUp(track, { ...pointer(40), pointerType: "touch" });
    expect(onChange.mock.calls).toEqual([[true]]);
  });

  test("let go before the middle, it goes back and nothing changes", () => {
    const { track, onChange } = switched();
    fireEvent.pointerDown(track, pointer(12));
    fireEvent.pointerMove(track, pointer(18));
    fireEvent.pointerUp(track, pointer(18));
    fireEvent.click(track);
    expect(onChange).not.toHaveBeenCalled();
    expect(track).toHaveAttribute("aria-checked", "false");
  });

  test("a click toggles it as before, and a cancelled drag changes nothing", () => {
    const { track, onChange } = switched(true);
    fireEvent.pointerDown(track, pointer(30));
    fireEvent.pointerUp(track, pointer(30));
    fireEvent.click(track);
    expect(onChange.mock.calls).toEqual([[false]]);
    fireEvent.pointerDown(track, pointer(12));
    fireEvent.pointerMove(track, pointer(40));
    fireEvent.pointerCancel(track, pointer(40));
    expect(onChange.mock.calls).toEqual([[false]]);
    expect(track).toHaveAttribute("aria-checked", "false");
  });

  test("a disabled switch neither drags nor toggles", () => {
    const onChange = vi.fn();
    render(<Switch aria-label="Off" checked={false} disabled onChange={onChange} />);
    const track = screen.getByRole("switch");
    lay(track, 0, 40);
    fireEvent.pointerDown(track, pointer(12));
    fireEvent.pointerMove(track, pointer(40));
    expect(track).not.toHaveAttribute("data-dragging");
    fireEvent.pointerUp(track, pointer(40));
    fireEvent.click(track);
    expect(onChange).not.toHaveBeenCalled();
  });

  test("a caller that takes the value later: the thumb is held on the side it was let go on, the track that side's, until it does", () => {
    vi.useFakeTimers();
    const { track, thumb, onChange, settle } = switched(false, vi.fn(), true);
    fireEvent.pointerDown(track, pointer(12));
    fireEvent.pointerMove(track, pointer(40));
    fireEvent.pointerUp(track, pointer(40));
    expect(onChange.mock.calls).toEqual([[true]]);
    expect(track).toHaveAttribute("aria-checked", "false");
    expect(thumb.style.translate).toBe("16px 0");
    expect(track).toHaveAttribute("data-drag-side", "on");
    settle(true);
    expect(thumb.getAttribute("style")).toBeFalsy();
    expect(track).not.toHaveAttribute("data-drag-side");
    // Never taken: after a while it goes back.
    fireEvent.pointerDown(track, pointer(30));
    fireEvent.pointerMove(track, pointer(2));
    fireEvent.pointerUp(track, pointer(2));
    expect(thumb.style.translate).toBe("0px 0");
    act(() => { vi.advanceTimersByTime(HOLD_MS); });
    expect(thumb.getAttribute("style")).toBeFalsy();
    expect(track).toHaveAttribute("aria-checked", "true");
  });

  test("a press let go where the switch never hears it is forgotten: hovering back moves nothing, a click still toggles", () => {
    const { track, thumb, onChange } = switched();
    fireEvent.pointerDown(track, pointer(12));
    fireEvent.pointerUp(window, pointer(12));
    // Heard by the window: even a move that claims a button is down drags nothing.
    fireEvent.pointerMove(track, pointer(40));
    expect(track).not.toHaveAttribute("data-dragging");
    // Heard by nobody: back over it with its buttons up, nothing either.
    fireEvent.pointerDown(track, pointer(12));
    fireEvent.pointerMove(track, { ...pointer(40), buttons: 0 });
    expect(track).not.toHaveAttribute("data-dragging");
    expect(thumb.getAttribute("style")).toBeFalsy();
    fireEvent.click(track);
    expect(onChange.mock.calls).toEqual([[true]]);
  });
});
