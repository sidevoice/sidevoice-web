import { afterEach, beforeEach, expect, test } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { App } from "../../app/App";
import { createRoomStore } from "../../state/room-store";
import { VARIANTS_KEY } from "../../lib/variants";
import { markSetUp } from "../../test/onboarding";
import { CONVERSATIONS_TOGGLE, CONVERSATIONS_TOGGLE_NAME } from "./conversations-toggle";

beforeEach(() => { localStorage.clear(); markSetUp(); });
afterEach(() => { cleanup(); localStorage.clear(); });

// sidevoice-web#642: the control that collapses the list must stay on screen, and work, once the list is its rail.
test.each(CONVERSATIONS_TOGGLE)("variant %s: the collapse/expand control is there, expanded and collapsed, and works", async (place) => {
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ [CONVERSATIONS_TOGGLE_NAME]: place }));
  render(<App store={createRoomStore()} />);
  const sidebar = document.getElementById("conversations")!;
  // One control, in the place the variant names, and no other.
  expect(document.querySelectorAll("[data-conversations-toggle]")).toHaveLength(1);
  expect(document.querySelector(`[data-conversations-toggle="${place}"]`)).not.toBeNull();
  expect(screen.getByRole("button", { name: "Collapse conversations" })).toHaveAttribute("aria-expanded", "true");
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Collapse conversations" })); });
  expect(sidebar).toHaveAttribute("data-collapsed");
  // Collapsed, it is still there, named for what it does now, reachable by keyboard (a button, not hidden).
  const expand = screen.getByRole("button", { name: "Expand conversations" });
  expect(expand).toHaveAttribute("aria-expanded", "false");
  expect(expand).toHaveAttribute("aria-controls", "conversations");
  expect(expand).not.toHaveAttribute("tabindex", "-1");
  expect(expand.closest("[hidden], [inert], [aria-hidden=true]")).toBeNull();
  await act(async () => { fireEvent.click(expand); });
  expect(sidebar).not.toHaveAttribute("data-collapsed");
});
