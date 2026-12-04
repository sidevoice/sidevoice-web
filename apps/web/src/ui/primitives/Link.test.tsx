import { createRef } from "react";
import { expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import { Link } from "./Link";
import { ExternalLinkIcon } from "../icons/Icons";

/* Link: a real <a> with the Button link role's look; an external one opens apart and says so to assistive technology. */

test("a link to its address, opened in place: no target, no rel of its own", () => {
  const ref = createRef<HTMLAnchorElement>();
  render(<Link ref={ref} href="/voice/settings" className="help-link">Settings</Link>);
  const link = screen.getByRole("link", { name: "Settings" });
  expect(ref.current).toBe(link);
  expect(link).toHaveAttribute("href", "/voice/settings");
  expect(link).toHaveClass("ui-link", "help-link");
  expect(link).not.toHaveAttribute("target");
  expect(link).not.toHaveAttribute("rel");
});

test("external: a new tab, no opener and no referrer (with the caller's rel kept), and said so after its words", () => {
  render(<Link href="https://example.com/keys" external rel="external">Get a key<ExternalLinkIcon size={14} /></Link>);
  const link = screen.getByRole("link", { name: "Get a key (opens in a new tab)" });
  expect(link).toHaveAttribute("target", "_blank");
  expect(link.getAttribute("rel")!.split(" ").sort()).toEqual(["external", "noopener", "noreferrer"]);
  // Seen: the words and the arrow; the new tab is assistive technology's only.
  expect(link.querySelector(".sr-only")).toHaveTextContent("(opens in a new tab)");
  expect(link.querySelector("svg")).not.toBeNull();
});
