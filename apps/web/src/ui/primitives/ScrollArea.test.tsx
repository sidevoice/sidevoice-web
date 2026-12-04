import { createRef } from "react";
import { expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import { ScrollArea } from "./ScrollArea";

/* ScrollArea: a named region a keyboard reaches, so its arrows scroll it. */

test("a region named by its label, in the tab order, holding what scrolls", () => {
  const ref = createRef<HTMLDivElement>();
  render(<ScrollArea ref={ref} label="Logs of the voice service" className="logview" onScroll={() => {}}><p>line 1</p></ScrollArea>);
  const region = screen.getByRole("region", { name: "Logs of the voice service" });
  expect(ref.current).toBe(region);
  expect(region).toHaveAttribute("tabindex", "0");
  expect(region).toHaveClass("ui-scroll-area", "logview");
  expect(region).toHaveTextContent("line 1");
});

test("or named by what names it", () => {
  render(<><h3 id="turns-title">Turns</h3><ScrollArea aria-labelledby="turns-title"><table><tbody><tr><td>1</td></tr></tbody></table></ScrollArea></>);
  expect(screen.getByRole("region", { name: "Turns" })).toHaveAttribute("tabindex", "0");
});
