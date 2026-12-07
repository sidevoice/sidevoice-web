import { expect, test } from "vitest";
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
