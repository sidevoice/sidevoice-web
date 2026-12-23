import { afterEach, expect, test } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { Button } from "./Button";
import { Popover } from "./Popover";

afterEach(cleanup);

test("its title is the first line in it, before what it holds; without one, only what it holds", () => {
  const { rerender } = render(<Popover open label="Languages" title="All 99 languages" trigger={<Button variant="secondary">More</Button>}><p>English, Spanish</p></Popover>);
  const panel = screen.getByRole("dialog", { name: "Languages" });
  const body = () => panel.querySelector(".ui-popover-body")!;
  expect(body().firstElementChild).toHaveClass("ui-popover-title");
  expect(body().firstElementChild).toHaveTextContent("All 99 languages");
  rerender(<Popover open label="Languages" trigger={<Button variant="secondary">More</Button>}><p>English, Spanish</p></Popover>);
  expect(screen.getByRole("dialog", { name: "Languages" }).querySelector(".ui-popover-title")).toBeNull();
});
