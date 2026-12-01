import { afterEach, beforeEach, expect, test } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { App } from "../../app/App";
import { createRoomStore } from "../../state/room-store";
import { markSetUp } from "../../test/onboarding";

beforeEach(() => { localStorage.clear(); markSetUp(); });
afterEach(() => { cleanup(); localStorage.clear(); });

// sidevoice-web#642: the control that collapses the list must stay on screen, and work, once the list is its rail.
test("the collapse/expand control is in the brand row, expanded and collapsed, and works", async () => {
  render(<App store={createRoomStore()} />);
  const sidebar = document.getElementById("conversations")!;
  expect(document.querySelectorAll("[data-conversations-toggle]")).toHaveLength(1);
  expect(document.querySelector(".sidebar-brand [data-conversations-toggle]")).not.toBeNull();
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

const person = (thread_id: string, title: string, extra: Record<string, unknown> = {}) =>
  ({ thread_id, title, available: true, reach: { state: "listening" }, node: "fp-1", machine: { host: "Laptop", id: "m1" }, harness: "claude", ...extra });

/** A room in a call on "Fix the slow login", with two more conversations. */
function seeded(extra: Record<string, unknown> = {}) {
  const store = createRoomStore();
  store.patch({
    machinesReady: true, pairings: [{ fp: "fp-1", host: "Laptop", urls: [], device_id: "d", paired_at: 1, revoked: false }],
    machineLinks: { "fp-1": { reach: "ok", via: "node" } }, callNode: "fp-1", ws: {}, sessionId: "s1",
    roomBinding: { thread_id: "t-login", title: "Fix the slow login", binding_id: "b1" },
    people: [person("t-login", "Fix the slow login"), person("t-backup", "Review the nightly backups"), person("t-pay", "Migrate the payments API")],
    ...extra,
  } as never);
  return store;
}

// T9: folding into the rail changes the column's width and nothing else the page holds: the same elements, the same
// sizes, the same words in the page (room.css fades them); nothing is swapped for another element as it folds.
test("folding into the rail swaps no element: the toggle, New conversation, Settings and every row stay the same nodes", async () => {
  render(<App store={seeded()} />);
  const sidebar = document.getElementById("conversations")!;
  const pick = () => ({
    toggle: document.querySelector("[data-conversations-toggle]"),
    add: sidebar.querySelector(".sidebar-new button"),
    settings: sidebar.querySelector(".sidebar-settings"),
    rows: [...sidebar.querySelectorAll(".participant-row .person")],
    copies: [...sidebar.querySelectorAll(".participant-copy")],
    labels: [...sidebar.querySelectorAll(".sidebar-label")].map((label) => label.textContent),
    count: sidebar.querySelector(".sidebar-heading .conversations-count")?.textContent,
  });
  const open = pick();
  expect(open.rows).toHaveLength(3);
  expect(open.labels).toEqual(["New conversation", "Settings"]);
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Collapse conversations" })); });
  expect(sidebar).toHaveAttribute("data-collapsed");
  const rail = pick();
  expect(rail.toggle).toBe(open.toggle);
  expect(rail.add).toBe(open.add);
  expect(rail.settings).toBe(open.settings);
  rail.rows.forEach((row, index) => expect(row).toBe(open.rows[index]));
  rail.copies.forEach((copy, index) => expect(copy).toBe(open.copies[index]));
  expect(rail.labels).toEqual(open.labels);
  expect(rail.count).toBe("3");
  // The control is the same size open and folded (md): it rides the column's edge, it never changes size.
  expect(open.toggle).toHaveClass("ui-icon-button--md");
  // Its two drawings are both there, one shown at a time (a crossfade, room.css), the chevron turning round.
  expect(rail.toggle?.querySelectorAll(".sidebar-toggle-glyphs > svg")).toHaveLength(2);
  // Named where their words have gone: New conversation and Settings keep their names.
  expect(rail.add).toHaveAccessibleName("New conversation");
  expect(rail.settings).toHaveAccessibleName("Settings");
});

test("the conversation on the stage is the current one (aria-current), not a pressed toggle", () => {
  render(<App store={seeded()} />);
  const rows = [...document.querySelectorAll<HTMLElement>("#participants .person")];
  expect(rows.map((row) => row.getAttribute("aria-current"))).toEqual(["true", null, null]);
  rows.forEach((row) => expect(row).not.toHaveAttribute("aria-pressed"));
});

test("while the call moves, the rows wait unfaded and the one it moves to wears a spinner on its avatar", () => {
  render(<App store={seeded({ switching: true })} />);
  const rows = [...document.querySelectorAll<HTMLButtonElement>("#participants .person")];
  rows.forEach((row) => expect(row).toBeDisabled());
  expect(rows[0].querySelector(".sidebar-lead .sidebar-switching")).not.toBeNull();
  expect(rows.slice(1).map((row) => row.querySelector(".sidebar-switching"))).toEqual([null, null]);
});
