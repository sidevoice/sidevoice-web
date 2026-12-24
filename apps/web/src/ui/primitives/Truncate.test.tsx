import { afterEach, expect, test, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { TooltipProvider } from "./Tooltip";
import { Truncate } from "./Truncate";

/* jsdom lays nothing out: a line is "cut" here when the test says its text is wider than its box. */
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

function widths(text: number, box: number) {
  vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(text);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(box);
}

test("a line that fits has no tooltip and no Tab stop of its own", () => {
  widths(80, 120);
  render(<Truncate><span className="line">NUC</span></Truncate>);
  const line = document.querySelector<HTMLElement>(".line")!;
  expect(line).not.toHaveAttribute("tabindex");
  expect(line).not.toHaveAttribute("data-cut");
  act(() => { line.focus(); });
  expect(screen.queryByRole("tooltip")).toBeNull();
});

test("a line cut short where tooltips are off takes no Tab stop: there is nothing to open", () => {
  widths(300, 120);
  render(<TooltipProvider off><Truncate><span className="line">Ruben's MacBook Pro (Living room, 2024)</span></Truncate></TooltipProvider>);
  const line = document.querySelector<HTMLElement>(".line")!;
  expect(line).toHaveAttribute("data-cut");
  expect(line).not.toHaveAttribute("tabindex");
});

test("a line cut short says its whole text in a tooltip, and takes a Tab stop for it", () => {
  widths(300, 120);
  render(<Truncate><span className="line">Ruben's MacBook Pro (Living room, 2024)</span></Truncate>);
  const line = document.querySelector<HTMLElement>(".line")!;
  expect(line).toHaveAttribute("tabindex", "0");
  expect(line).toHaveAttribute("data-cut");
  expect(line).not.toHaveAttribute("title");
  act(() => { line.focus(); });
  expect(screen.getByRole("tooltip")).toHaveTextContent("Ruben's MacBook Pro (Living room, 2024)");
});

test("what it says can be more than the line's own words", () => {
  widths(300, 120);
  render(<Truncate text="whisper-large-v3-turbo · on this device"><dd className="line">whisper-large-v3-turbo</dd></Truncate>);
  act(() => { document.querySelector<HTMLElement>(".line")!.focus(); });
  expect(screen.getByRole("tooltip")).toHaveTextContent("whisper-large-v3-turbo · on this device");
});

test("inside a control, the control keeps the focus: no Tab stop of its own", () => {
  widths(300, 120);
  render(<button type="button"><Truncate><span className="line">A conversation with a very long name</span></Truncate></button>);
  expect(document.querySelector(".line")).not.toHaveAttribute("tabindex");
  expect(document.querySelector(".line")).toHaveAttribute("data-cut");
});

test("its words changed while cut, its tooltip says the new ones", () => {
  widths(300, 120);
  const { rerender } = render(<Truncate><span className="line">The first long conversation title</span></Truncate>);
  rerender(<Truncate><span className="line">A second, different long title</span></Truncate>);
  act(() => { document.querySelector<HTMLElement>(".line")!.focus(); });
  expect(screen.getByRole("tooltip")).toHaveTextContent("A second, different long title");
});
