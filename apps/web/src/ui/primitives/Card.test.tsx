import { afterEach, expect, test } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { Row } from "./Card";

afterEach(cleanup);

test("a row's lead comes before its words, and a row with no control has no control's box", () => {
  const { container } = render(<Row className="app-row" lead={<img alt="" className="app-icon" />} label="Sidevoice" description="Version 0.35.0" />);
  const row = container.firstElementChild!;
  expect(row).toHaveClass("ui-row", "app-row");
  expect([...row.children].map((child) => child.className)).toEqual(["app-icon", "ui-row-text"]);
  expect(row.querySelector(".ui-row-label")).toHaveTextContent("Sidevoice");
  expect(row.querySelector(".ui-row-description")).toHaveTextContent("Version 0.35.0");
});
