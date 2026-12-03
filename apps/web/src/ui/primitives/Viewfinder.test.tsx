import { afterEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { Viewfinder, ViewfinderDialog } from "./Viewfinder";

/* The viewfinder over a camera drawn behind the page (Viewfinder.tsx): its window's squircle, its states, its own palette, and
 * the page see-through while the camera shows — on the whole screen (ViewfinderDialog, a modal) or through a card. */

afterEach(() => { cleanup(); document.documentElement.removeAttribute("data-see-through"); });

const frame = () => document.querySelector(".ui-viewfinder-frame path")!;
const scrim = () => document.querySelector(".ui-viewfinder-scrim path");

test("the window is a squircle, its scrim cut to it on the screen, its corners drawn on that edge (pathLength 100)", () => {
  render(<Viewfinder surround="screen" title="Scan" hint="Point the camera" />);
  const outline = frame().getAttribute("d")!;
  expect(frame()).toHaveAttribute("pathLength", "100");
  // The scrim is everything round the window and the window itself, filled even-odd: the same outline, after the outer box.
  expect(scrim()!.getAttribute("d")).toBe(`M-4000 -4000H4100V4100H-4000Z${outline}`);
  expect(scrim()).toHaveAttribute("fill-rule", "evenodd");
  // |x|⁵ + |y|⁵ = 1 on the square 0–100: starts at the middle of the right side, and its diagonal points sit at 50 ± 50·2^(-1/5).
  const points = [...outline.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)]);
  expect(points[0]).toEqual([100, 50]);
  const diagonal = 50 + 50 * 2 ** (-1 / 5);
  expect(points.some(([x, y]) => Math.abs(x - diagonal) < 0.6 && Math.abs(y - diagonal) < 0.6)).toBe(true);
  expect(points.every(([x, y]) => (Math.abs(x - 50) / 50) ** 5 + (Math.abs(y - 50) / 50) ** 5 < 1.01)).toBe(true);
});

test("its palette is its own in every theme: a camera is behind it, not the page", () => {
  render(<div data-theme="light"><Viewfinder state="idle" /></div>);
  expect(document.querySelector(".ui-viewfinder")).toHaveAttribute("data-theme", "dark");
});

test("found draws a check, error a warning, in the window; idle and scanning none; what came of it is said as it changes", () => {
  const { rerender } = render(<Viewfinder surround="screen" state="scanning" />);
  expect(document.querySelector(".ui-viewfinder-badge")).toBeNull();
  rerender(<Viewfinder surround="screen" state="found" status="Code for “nuc”" />);
  expect(document.querySelector('.ui-viewfinder-badge [data-icon-key="check"]')).not.toBeNull();
  expect(screen.getByRole("status")).toHaveTextContent("Code for “nuc”");
  rerender(<Viewfinder surround="screen" state="error" status="That's not a Sidevoice code." />);
  expect(document.querySelector('.ui-viewfinder-badge [data-icon-key="warning"]')).not.toBeNull();
  expect(document.querySelector(".ui-viewfinder")).toHaveAttribute("data-state", "error");
});

test("on the screen: a modal named by its title and described by its line; the page see-through while it is open, and back after", () => {
  const onCancel = vi.fn();
  const { unmount } = render(<ViewfinderDialog title="Scan the pairing code" hint="Point the camera at the QR code." onCancel={onCancel}
    actions={<button type="button" autoFocus onClick={onCancel}>Cancel</button>} />);
  const dialog = screen.getByRole("dialog", { name: "Scan the pairing code" });
  expect(dialog).toHaveAccessibleDescription("Point the camera at the QR code.");
  expect(dialog).toHaveAttribute("open");
  expect(dialog.parentElement).toBe(document.body);
  expect(document.documentElement).toHaveAttribute("data-see-through", "screen");
  unmount();
  expect(document.documentElement).not.toHaveAttribute("data-see-through");
});

test("on the screen: its cancel (Escape, the system's) ends the scan, and the key goes no further than the viewfinder", () => {
  const onCancel = vi.fn(), outside = vi.fn();
  render(<div onKeyDown={outside}><ViewfinderDialog label="Scan" onCancel={onCancel} actions={<button type="button">Cancel</button>} /></div>);
  const dialog = screen.getByRole("dialog", { name: "Scan" });
  fireEvent.keyDown(screen.getByRole("button", { name: "Cancel" }), { key: "Escape" });
  expect(outside).not.toHaveBeenCalled();
  const cancel = new Event("cancel", { cancelable: true });
  act(() => { dialog.dispatchEvent(cancel); });
  expect(onCancel).toHaveBeenCalledTimes(1);
  // The browser would close the dialog itself: what ends the scan takes it away.
  expect(cancel.defaultPrevented).toBe(true);
});

test("a card: a region only while the camera shows through it, the page see-through then, the colour round it read first; Escape ends it", () => {
  const onCancel = vi.fn();
  const { rerender } = render(<div style={{ background: "rgb(1, 2, 3)" }}>
    <Viewfinder surround="card" state="idle" label="Scan the pairing code" hint="Point the camera" onCancel={onCancel} actions={<button type="button">Scan</button>} />
  </div>);
  expect(screen.queryByRole("region")).toBeNull();
  expect(document.documentElement).not.toHaveAttribute("data-see-through");
  fireEvent.keyDown(document.body, { key: "Escape" });
  expect(onCancel).not.toHaveBeenCalled();
  rerender(<div style={{ background: "rgb(1, 2, 3)" }}>
    <Viewfinder surround="card" state="scanning" label="Scan the pairing code" hint="Point the camera" onCancel={onCancel} actions={<button type="button">Cancel</button>} />
  </div>);
  const card = screen.getByRole("region", { name: "Scan the pairing code" });
  expect(card).toHaveAttribute("data-see-through");
  expect(card.style.getPropertyValue("--ui-viewfinder-ground")).toBe("rgb(1, 2, 3)");
  expect(document.documentElement).toHaveAttribute("data-see-through", "card");
  fireEvent.keyDown(document.body, { key: "Escape" });
  expect(onCancel).toHaveBeenCalledTimes(1);
  rerender(<div><Viewfinder surround="card" state="found" label="Scan the pairing code" /></div>);
  expect(document.documentElement).not.toHaveAttribute("data-see-through");
  expect(screen.queryByRole("region")).toBeNull();
});

test("a picture of it (the catalogue's) does nothing to the page: a card scanning is painted round, but never see-through, and takes no Escape", () => {
  const onCancel = vi.fn();
  render(<div style={{ background: "rgb(1, 2, 3)" }}><Viewfinder surround="card" state="scanning" picture label="Scan" onCancel={onCancel} /></div>);
  const card = document.querySelector(".ui-viewfinder")!;
  expect(card).toHaveAttribute("data-ground");
  expect(card).not.toHaveAttribute("data-see-through");
  expect(screen.queryByRole("region")).toBeNull();
  expect(document.documentElement).not.toHaveAttribute("data-see-through");
  fireEvent.keyDown(document.body, { key: "Escape" });
  expect(onCancel).not.toHaveBeenCalled();
});

/* The stylesheet's half: what the states change, and that nothing loops or scales where motion is held still or reduced. */
const css = readFileSync("src/ui/styles/components.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const rule = (selector: string) => {
  const at = css.indexOf(selector + " {");
  expect(at, selector).toBeGreaterThan(-1);
  return css.slice(at, css.indexOf("}", at));
};

test("the corners: a dash centred on each of the four (12 of each quarter's 25, from 6.5 in); found joins them, in mustard", () => {
  expect(rule(".ui-viewfinder-frame > svg")).toMatch(/stroke-dasharray: 12 13; stroke-dashoffset: 18\.5/);
  expect(rule('.ui-viewfinder[data-state="found"] .ui-viewfinder-frame > svg')).toMatch(/stroke-dasharray: none/);
  expect(rule('.ui-viewfinder[data-state="found"]')).toMatch(/--ui-viewfinder-ink: var\(--sv-voice\)/);
  expect(rule('.ui-viewfinder[data-state="error"]')).toMatch(/--ui-viewfinder-ink: var\(--sv-danger\)/);
});

test("only the frame's HTML layer moves, never inside the SVG, and not at all held still or reduced", () => {
  expect(rule('.ui-viewfinder[data-state="scanning"] .ui-viewfinder-frame')).toMatch(/animation: ui-viewfinder-breathe 2\.4s var\(--sv-ease-in-out\) infinite/);
  expect(css).toMatch(/@keyframes ui-viewfinder-breathe \{ 0%, 100% \{ scale: 1; \} 50% \{ scale: \.96; \} \}/);
  expect(css).not.toMatch(/ui-viewfinder[\w-]* (svg|path)[^{]*\{[^}]*animation/);
  expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{ \.ui-viewfinder-frame \{ animation: none !important; transition: none; \}/);
  expect(rule(':root[data-motion="still"] .ui-viewfinder-frame')).toMatch(/animation: none !important; transition: none/);
});

test("see-through: the page and its body transparent; the screen's hides every other layer, a card's keeps its own", () => {
  expect(rule(":root[data-see-through], :root[data-see-through] body")).toMatch(/background: transparent !important/);
  expect(rule(':root[data-see-through="screen"] body > :not(.ui-viewfinder-dialog), :root[data-see-through="screen"] dialog:not(.ui-viewfinder-dialog)')).toMatch(/visibility: hidden/);
  expect(rule(':root[data-see-through="card"] :has(.ui-viewfinder[data-see-through])')).toMatch(/background: transparent !important; overflow: visible !important/);
  // Outside a dialog too, the card itself stays whole: only what neither holds it nor is in it (nor in its dialog) is hidden.
  expect(rule(':root[data-see-through="card"] body *:not(:has(.ui-viewfinder[data-see-through]), .ui-viewfinder[data-see-through] *, dialog:has(.ui-viewfinder[data-see-through]) *)')).toMatch(/visibility: hidden/);
  expect(rule(".ui-viewfinder[data-ground] > .ui-viewfinder-ground")).toMatch(/z-index: -1;.*box-shadow: 0 0 0 1px rgb\(255 255 255 \/ 10%\), 0 0 0 200vmax var\(--ui-viewfinder-ground/);
});
