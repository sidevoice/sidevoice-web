import { afterEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { Slider, type SliderProps } from "./Slider";

/* The Slider: a native range input (its keys, touch, value text) under what is drawn; the value's words at its end, holding
 * the room of the widest; with `normal`, the fill from there and ↺ back to it once moved. */

afterEach(cleanup);

const db = (value: number) => (value > 0 ? `+${value} dB` : value < 0 ? `−${-value} dB` : "0 dB");

function Held(props: Omit<SliderProps, "value" | "onValueChange"> & { initial: number; onValueChange?: (value: number) => void }) {
  const { initial, onValueChange, ...rest } = props;
  const [value, setValue] = useState(initial);
  return <Slider {...rest} value={value} onValueChange={(next) => { setValue(next); onValueChange?.(next); }} />;
}

const root = () => document.querySelector(".ui-slider") as HTMLElement;
const vars = () => ({ p: Number(root().style.getPropertyValue("--p")), o: Number(root().style.getPropertyValue("--o")), d: Number(root().style.getPropertyValue("--d")) });
const restore = () => screen.queryByRole("button", { name: "Restore default: 0 dB" }) as HTMLButtonElement | null;

test("a range input named by its label, reading as its words; a change says the number", () => {
  const changed = vi.fn();
  render(<Held aria-label="Volume" min={-20} max={10} step={1} initial={-6} format={db} onValueChange={changed} />);
  const slider = screen.getByRole("slider", { name: "Volume" });
  expect(slider).toHaveAttribute("type", "range");
  expect([slider.getAttribute("min"), slider.getAttribute("max"), slider.getAttribute("step")]).toEqual(["-20", "10", "1"]);
  expect(slider).toHaveValue("-6");
  expect(slider).toHaveAttribute("aria-valuetext", "−6 dB");
  fireEvent.change(slider, { target: { value: "4" } });
  expect(changed).toHaveBeenCalledWith(4);
  expect(slider).toHaveAttribute("aria-valuetext", "+4 dB");
  expect(document.querySelector(".ui-slider-value-text")).toHaveTextContent("+4 dB");
});

test("without words, the number shows, and assistive technology hears the number itself", () => {
  render(<Slider aria-label="Level" min={0} max={4} value={3} onValueChange={() => {}} />);
  expect(screen.getByRole("slider")).not.toHaveAttribute("aria-valuetext");
  expect(document.querySelector(".ui-slider-value-text")).toHaveTextContent("3");
  cleanup();
  render(<Slider aria-label="Level" min={0} max={4} value={3} onValueChange={() => {}} hideValue />);
  expect(document.querySelector(".ui-slider-value")).toBeNull();
});

test("the value's room holds every reading it can have, unseen; past 100 steps the two ends; or the list it is given", () => {
  render(<Slider aria-label="Volume" min={-2} max={2} value={0} format={db} onValueChange={() => {}} />);
  const room = () => [...document.querySelectorAll(".ui-slider-value-size")].map((size) => size.getAttribute("data-size"));
  expect(room()).toEqual(["−2 dB", "−1 dB", "0 dB", "+1 dB", "+2 dB"]);
  expect(document.querySelector(".ui-slider-value")).toHaveAttribute("aria-hidden", "true");
  cleanup();
  render(<Slider aria-label="Speed" min={0.5} max={2} step={0.05} value={1} format={(value) => `${value.toFixed(2)}×`} onValueChange={() => {}} />);
  expect(room()).toHaveLength(31);
  expect(room().at(-1)).toBe("2.00×");
  cleanup();
  render(<Slider aria-label="Fine" min={0} max={1000} value={10} onValueChange={() => {}} />);
  expect(room()).toEqual(["0", "1000"]);
  cleanup();
  render(<Slider aria-label="Volume" min={-2} max={2} value={0} format={db} sizeTo={["every 10.5–15 s"]} onValueChange={() => {}} />);
  expect(room()).toEqual(["every 10.5–15 s"]);
});

test("the fill runs from the start, or from normal to the thumb, either way; none at normal", () => {
  render(<Slider aria-label="Level" min={0} max={10} value={4} onValueChange={() => {}} />);
  expect(vars()).toEqual({ p: 0.4, o: 0, d: 0.4 });
  expect(root()).not.toHaveAttribute("data-normal");
  expect(document.querySelector(".ui-slider-notch")).toBeNull();
  cleanup();
  const { rerender } = render(<Slider aria-label="Volume" min={-20} max={10} value={0} normal={0} onValueChange={() => {}} />);
  expect(vars().d).toBe(0);
  expect(vars().o).toBeCloseTo(2 / 3);
  expect(root()).toHaveAttribute("data-normal");
  expect(document.querySelector(".ui-slider-notch")).not.toBeNull();
  rerender(<Slider aria-label="Volume" min={-20} max={10} value={-20} normal={0} onValueChange={() => {}} />);
  expect(vars().d).toBeCloseTo(-2 / 3);
  // Out of its range (an old value), the thumb stays at the end.
  rerender(<Slider aria-label="Volume" min={-20} max={10} value={40} normal={0} onValueChange={() => {}} />);
  expect(vars().p).toBe(1);
});

test("↺ only with normal and its name; out of sight and disabled at normal; pressed, back to normal with the focus on the slider", () => {
  const { rerender } = render(<Held aria-label="Volume" min={-20} max={10} initial={-4} format={db} normal={0} />);
  expect(restore()).toBeNull();
  rerender(<Held aria-label="Volume" min={-20} max={10} initial={-4} format={db} normal={0} restoreLabel="Restore default: 0 dB" restoreId="volume-restore" />);
  const button = restore()!;
  expect(button.id).toBe("volume-restore");
  expect(button).toBeEnabled();
  expect(button.closest(".ui-slider-restore")).toHaveAttribute("data-shown");
  fireEvent.click(button);
  expect(screen.getByRole("slider")).toHaveValue("0");
  expect(screen.getByRole("slider")).toHaveFocus();
  expect(document.getElementById("volume-restore")).toBeDisabled();
  expect(document.querySelector(".ui-slider-restore")).not.toHaveAttribute("data-shown");
});

test("disabled: the input and ↺ too, ↺ still in sight away from normal (what is set shows)", () => {
  render(<Slider aria-label="Volume" min={-20} max={10} value={-6} format={db} normal={0} restoreLabel="Restore default: 0 dB" disabled onValueChange={() => {}} />);
  expect(screen.getByRole("slider")).toBeDisabled();
  expect(root()).toHaveAttribute("data-disabled");
  expect(document.querySelector(".ui-slider-restore button")).toBeDisabled();
  expect(document.querySelector(".ui-slider-restore")).toHaveAttribute("data-shown");
});

test("held by a pointer's main button it says so (no glide trailing the pointer), until the pointer lets go anywhere or focus leaves", () => {
  render(<Slider aria-label="Volume" min={0} max={10} value={3} onValueChange={() => {}} />);
  const slider = screen.getByRole("slider");
  // jsdom has no PointerEvent: a mouse event of the pointer's type carries the button.
  const press = (button: number) => fireEvent(slider, new MouseEvent("pointerdown", { bubbles: true, button }));
  press(0);
  expect(root()).toHaveAttribute("data-dragging");
  act(() => { window.dispatchEvent(new Event("pointerup")); });
  expect(root()).not.toHaveAttribute("data-dragging");
  press(0);
  act(() => { window.dispatchEvent(new Event("pointercancel")); });
  expect(root()).not.toHaveAttribute("data-dragging");
  press(0);
  fireEvent.blur(slider);
  expect(root()).not.toHaveAttribute("data-dragging");
  // Another button (a context menu, whose release may never reach the page) is no drag.
  press(2);
  expect(root()).not.toHaveAttribute("data-dragging");
});

test("a label's htmlFor names it by its id; what is drawn is hidden from assistive technology", () => {
  render(<><label htmlFor="speed">Speed</label><Slider id="speed" min={0.5} max={2} step={0.05} value={1} onValueChange={() => {}} /></>);
  expect(screen.getByRole("slider", { name: "Speed" })).toHaveAttribute("id", "speed");
  expect(document.querySelector(".ui-slider-visual")).toHaveAttribute("aria-hidden", "true");
});
