import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, test, vi } from "vitest";
import { Segmented } from "./Segmented";
import { Switch } from "./Switch";
import { nearestEnabled, thumbOver } from "./thumb-drag";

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

const pointer = (clientX: number) => ({ clientX, pointerId: 1, pointerType: "mouse", isPrimary: true, button: 0 });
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
  test("let go, it lands on the nearest option that can be chosen", () => {
    expect(nearestEnabled(200, boxes, [true, true, true])).toBe(2);
    expect(nearestEnabled(200, boxes, [true, true, false])).toBe(1);
    expect(nearestEnabled(10, boxes, [false, false, false])).toBe(-1);
  });
});

const ITEMS = [{ value: "system", label: "System" }, { value: "light", label: "Light" }, { value: "dark", label: "Dark" }];
function segmented(onChange = vi.fn(), items: { value: string; label: string; disabled?: boolean }[] = ITEMS) {
  function Live() {
    const [value, setValue] = useState("system");
    return <Segmented label="Appearance" value={value} items={items} onChange={(next) => { onChange(next); setValue(next); }} />;
  }
  render(<Live />);
  const row = screen.getByRole("radiogroup");
  lay(row, 0, 300);
  screen.getAllByRole("radio").forEach((radio, index) => lay(radio, 3 + index * 98, 98));
  return { row, onChange, radio: (name: string) => screen.getByRole("radio", { name }), indicator: row.querySelector<HTMLElement>(".ui-segmented-indicator")! };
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

function switched(initial = false, onChange = vi.fn()) {
  function Live() {
    const [on, setOn] = useState(initial);
    return <Switch aria-label="Thinking sound" checked={on} onChange={(next) => { onChange(next); setOn(next); }} />;
  }
  render(<Live />);
  const track = screen.getByRole("switch");
  lay(track, 0, 40);
  const thumb = track.querySelector<HTMLElement>(".ui-switch-thumb")!;
  lay(thumb, 2, 20);
  return { track, thumb, onChange };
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
    render(<Switch aria-label="Off" checked={false} disabled onChange={vi.fn()} />);
    const track = screen.getByRole("switch");
    lay(track, 0, 40);
    fireEvent.pointerDown(track, pointer(12));
    fireEvent.pointerMove(track, pointer(40));
    expect(track).not.toHaveAttribute("data-dragging");
  });
});
