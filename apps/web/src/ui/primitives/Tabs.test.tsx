import { expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { TabPanel, Tabs } from "./Tabs";

/* TabPanel: the panel a tab controls, with the ids Tabs gives it, so each names the other. */

test("the chosen tab controls its panel and the panel is named by the tab", () => {
  render(<>
    <Tabs label="Places" idPrefix="logs" value="device" onChange={() => {}} items={[{ value: "device", label: "This device" }, { value: "nuc", label: "NUC" }]} />
    <TabPanel idPrefix="logs" value="device" className="logs-panel">Lines</TabPanel>
  </>);
  const tab = screen.getByRole("tab", { name: "This device" });
  const panel = screen.getByRole("tabpanel", { name: "This device" });
  expect(tab).toHaveAttribute("aria-controls", panel.id);
  expect(panel.id).toBe("logs-panel-device");
  expect(panel).toHaveClass("logs-panel");
  expect(panel).toHaveTextContent("Lines");
});

test("a row narrower than its tabs scrolls to the chosen one, at first and when it changes", () => {
  const places: Record<string, [number, number]> = { Phone: [0, 120], NUC: [120, 80], Laptop: [200, 150] };
  const layout = (name: "offsetLeft" | "offsetWidth", at: 0 | 1) =>
    vi.spyOn(HTMLElement.prototype, name, "get").mockImplementation(function (this: HTMLElement) { return places[this.textContent ?? ""]?.[at] ?? 0; });
  const spies = [layout("offsetLeft", 0), layout("offsetWidth", 1), vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(200)];
  const tabs = (value: string) => <Tabs label="Places" idPrefix="logs" value={value} onChange={() => {}} items={Object.keys(places).map((label) => ({ value: label, label }))} />;
  const { rerender } = render(tabs("Laptop"));
  const strip = screen.getByRole("tablist");
  expect(strip.scrollLeft).toBe(150);
  rerender(tabs("Phone"));
  expect(strip.scrollLeft).toBe(0);
  spies.forEach((spy) => spy.mockRestore());
});
