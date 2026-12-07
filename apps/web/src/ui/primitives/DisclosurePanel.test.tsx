import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { useState } from "react";
import { DisclosureButton } from "./DisclosureButton";
import { DisclosurePanel, useDisclosure } from "./DisclosurePanel";

function Disclosure({ defaultOpen = false, label }: { defaultOpen?: boolean; label?: string }) {
  const { open, setOpen, buttonProps, panelProps } = useDisclosure({ defaultOpen });
  return <>
    <DisclosureButton {...buttonProps}>I’ll do it myself</DisclosureButton>
    <DisclosurePanel {...panelProps} label={label}>
      <p>The steps, by hand.</p>
      <button type="button" onClick={() => setOpen(false)}>Done</button>
    </DisclosurePanel>
    <span data-testid="state">{String(open)}</span>
  </>;
}
const trigger = () => screen.getByRole("button", { name: "I’ll do it myself" });
const panel = () => document.getElementById(trigger().getAttribute("aria-controls")!)!;

afterEach(() => { vi.useRealTimers(); });

test("the button names its panel; shut, the panel is there for it, hidden, with nothing of its content in the page", () => {
  render(<Disclosure />);
  expect(trigger()).toHaveAttribute("aria-expanded", "false");
  expect(panel()).toHaveClass("ui-disclosure-panel");
  expect(panel()).not.toBeVisible();
  expect(panel()).toHaveAttribute("data-state", "closed");
  expect(screen.queryByText("The steps, by hand.")).toBeNull();
  expect(panel()).not.toHaveAttribute("role");
});

test("pressed, it opens with its content in the sunken card and the focus stays on the button; pressed again, it shuts", () => {
  render(<Disclosure />);
  trigger().focus();
  fireEvent.click(trigger());
  expect(trigger()).toHaveAttribute("aria-expanded", "true");
  expect(panel()).toBeVisible();
  expect(panel()).toHaveAttribute("data-state", "open");
  expect(panel().querySelector(".ui-disclosure-panel-card .ui-disclosure-panel-content")).toHaveTextContent("The steps, by hand.");
  // Grown (at once here: jsdom runs no transition), what it holds may reach past its edge again.
  expect(panel()).toHaveAttribute("data-settled");
  expect(document.activeElement).toBe(trigger());
  // The chevron ends the button's content, turned by the button's own state (styles/components.css).
  expect(trigger().querySelector(".ui-button-content")!.lastElementChild).toHaveClass("ui-disclosure-chevron");
  fireEvent.click(trigger());
  expect(trigger()).toHaveAttribute("aria-expanded", "false");
  expect(panel()).not.toBeVisible();
  expect(screen.queryByText("The steps, by hand.")).toBeNull();
});

test("drawn open, it is open from the start", () => {
  render(<Disclosure defaultOpen />);
  expect(panel()).toBeVisible();
  expect(panel()).toHaveAttribute("data-state", "open");
  expect(screen.getByText("The steps, by hand.")).toBeInTheDocument();
});

test("shut from inside, the focus goes back to the button instead of being lost with what goes", () => {
  render(<Disclosure defaultOpen />);
  const done = screen.getByRole("button", { name: "Done" });
  done.focus();
  fireEvent.click(done);
  expect(screen.getByTestId("state")).toHaveTextContent("false");
  expect(document.activeElement).toBe(trigger());
  expect(screen.queryByRole("button", { name: "Done" })).toBeNull();
});

test("named, it is a region of the page; unnamed, it is not", () => {
  render(<Disclosure defaultOpen label="How to connect it by hand" />);
  expect(screen.getByRole("region", { name: "How to connect it by hand" })).toBe(panel());
});

test("while it shuts, its content stays, inert, until the track has shut; reopened meanwhile, it turns back", () => {
  vi.useFakeTimers();
  // A page whose stylesheet runs the close over 180ms (jsdom applies none).
  const computed = window.getComputedStyle;
  const spy = vi.spyOn(window, "getComputedStyle").mockImplementation((element: Element) => {
    const style = computed(element);
    return element.classList?.contains("ui-disclosure-panel")
      ? Object.assign(Object.create(style), { transitionDuration: "0.18s", transitionDelay: "0s" }) : style;
  });
  function Controlled() {
    const [open, setOpen] = useState(true);
    return <><button type="button" onClick={() => setOpen(!open)}>Toggle</button><DisclosurePanel id="p" open={open}><p>Inside</p></DisclosurePanel></>;
  }
  render(<Controlled />);
  const toggle = screen.getByRole("button", { name: "Toggle" });
  const node = document.getElementById("p")!;
  fireEvent.click(toggle);
  expect(node).toHaveAttribute("data-state", "closed");
  expect(node).not.toHaveAttribute("data-settled");
  expect(node).toHaveAttribute("inert");
  expect(node).toBeVisible();
  expect(screen.getByText("Inside")).toBeInTheDocument();
  // Reopened mid-close: open again, no longer inert.
  fireEvent.click(toggle);
  expect(node).toHaveAttribute("data-state", "open");
  expect(node).not.toHaveAttribute("inert");
  // Closed, then its transition ends: gone, and hidden.
  fireEvent.click(toggle);
  const end = new Event("transitionend", { bubbles: true }) as Event & { propertyName?: string };
  end.propertyName = "grid-template-rows";
  act(() => { node.dispatchEvent(end); });
  expect(node).not.toBeVisible();
  expect(screen.queryByText("Inside")).toBeNull();
  // Should no transitionend come, its time passing shuts it all the same.
  fireEvent.click(toggle);
  fireEvent.click(toggle);
  expect(screen.getByText("Inside")).toBeInTheDocument();
  act(() => { vi.advanceTimersByTime(300); });
  expect(node).not.toBeVisible();
  expect(screen.queryByText("Inside")).toBeNull();
  spy.mockRestore();
});

test("kept mounted, a form's field stays in the page while shut, hidden with its panel, and keeps its value", () => {
  function Form() {
    const [open, setOpen] = useState(false);
    return <><button type="button" onClick={() => setOpen(!open)}>Address</button>
      <DisclosurePanel id="address" open={open} keepMounted><input aria-label="Machine address" defaultValue="nuc.local" /></DisclosurePanel></>;
  }
  render(<Form />);
  const field = document.querySelector<HTMLInputElement>("#address input")!;
  expect(field.value).toBe("nuc.local");
  expect(screen.queryByRole("textbox", { name: "Machine address" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Address" }));
  expect(screen.getByRole("textbox", { name: "Machine address" })).toBe(field);
  fireEvent.click(screen.getByRole("button", { name: "Address" }));
  expect(document.querySelector<HTMLInputElement>("#address input")).toBe(field);
  expect(document.getElementById("address")).not.toBeVisible();
});

test("while it shuts, it shows what it held open: what the close itself changes neither swaps nor empties it", () => {
  vi.useFakeTimers();
  const computed = window.getComputedStyle;
  const spy = vi.spyOn(window, "getComputedStyle").mockImplementation((element: Element) => {
    const style = computed(element);
    return element.classList?.contains("ui-disclosure-panel")
      ? Object.assign(Object.create(style), { transitionDuration: "0.18s", transitionDelay: "0s" }) : style;
  });
  function Steps() {
    // Done: it shuts, and what it would say changes with it.
    const [done, setDone] = useState(false);
    return <><button type="button" onClick={() => setDone(true)}>Done</button>
      <DisclosurePanel id="steps" open={!done}><p>{done ? "Remove it" : "Add it"}</p></DisclosurePanel></>;
  }
  render(<Steps />);
  fireEvent.click(screen.getByRole("button", { name: "Done" }));
  expect(document.getElementById("steps")).toHaveAttribute("inert");
  expect(screen.getByText("Add it")).toBeInTheDocument();
  expect(screen.queryByText("Remove it")).toBeNull();
  act(() => { vi.advanceTimersByTime(300); });
  expect(screen.queryByText("Add it")).toBeNull();
  spy.mockRestore();
});
