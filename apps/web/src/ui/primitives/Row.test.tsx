import { expect, test } from "vitest";
import { render } from "@testing-library/react";
import { Row } from "./Card";

/* Row: its words' column, its control, and what may follow them — `more` under its words, `panel` under the whole row. */

test("more follows the words in their column and panel comes last, under the whole row; without them the row is as it was", () => {
  const { container, rerender } = render(<Row label="Crash reports" description="Sent when something fails." more={<button type="button">See what is sent</button>}
    panel={<div className="the-panel">Report</div>}><span className="the-control">Auto</span></Row>);
  const row = container.querySelector(".ui-row")!;
  const words = row.querySelector(".ui-row-text")!;
  expect([...words.children].map((child) => child.textContent)).toEqual(["Crash reports", "Sent when something fails.", "See what is sent"]);
  expect([...row.children].map((child) => child.className)).toEqual(["ui-row-text", "ui-row-control", "the-panel"]);
  rerender(<Row label="Crash reports" description="Sent when something fails."><span className="the-control">Auto</span></Row>);
  expect([...container.querySelector(".ui-row")!.children].map((child) => child.className)).toEqual(["ui-row-text", "ui-row-control"]);
  expect(container.querySelector(".ui-row-text")!.children).toHaveLength(2);
});
