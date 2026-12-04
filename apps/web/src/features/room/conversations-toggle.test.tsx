import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { SPINNER_AFTER_MS } from "@sidevoice/ui/primitives";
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
    badge: sidebar.querySelector(".sidebar-heading .conversations-badge"),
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
  // The rail's count badge (T41) is there open too, unseen (room.css): it fades in, it is not mounted mid-fold.
  expect(open.badge).not.toBeNull();
  expect(rail.badge).toBe(open.badge);
  // The control is the same size open and folded (md): it rides the column's edge, it never changes size.
  expect(open.toggle).toHaveClass("ui-icon-button--md");
  // Its two drawings are both there, one shown at a time (IconSwap's fade), the chevron turning round.
  expect(rail.toggle?.querySelectorAll(".ui-swap--fade > .ui-swap-face svg")).toHaveLength(2);
  expect(rail.toggle?.querySelector(".ui-swap")).toHaveAttribute("data-show", "expand");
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

test("while the call moves, the rows wait unfaded and the one it moves to wears a spinner on its avatar", async () => {
  vi.useFakeTimers();
  try {
    const store = seeded({ switching: true });
    render(<App store={store} />);
    const rows = [...document.querySelectorAll<HTMLButtonElement>("#participants .person")];
    rows.forEach((row) => expect(row).toBeDisabled());
    // Not drawn for the first 150ms (SPINNER_AFTER_MS), so a quick switch flashes nothing: not there at all, rather than there
    // unseen and turning (e2e/motion-guard.spec.mjs, "invisible").
    expect(document.querySelector(".sidebar-switching")).toBeNull();
    await act(async () => { vi.advanceTimersByTime(SPINNER_AFTER_MS - 10); });
    expect(document.querySelector(".sidebar-switching")).toBeNull();
    await act(async () => { vi.advanceTimersByTime(10); });
    expect(rows[0].querySelector(".sidebar-lead .sidebar-switching")).not.toBeNull();
    expect(rows.slice(1).map((row) => row.querySelector(".sidebar-switching"))).toEqual([null, null]);
    // Gone as the move ends.
    await act(async () => { store.patch({ switching: false }); });
    expect(document.querySelector(".sidebar-switching")).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});

// T41: in the rail the count is a count Badge on the heading icon's corner, as a notification count; the heading's words
// and count stay its name. Shown and hidden by room.css (jsdom draws nothing): here, what is in the page.
test("the rail's count is a ringed accent count badge on the heading's icon, hidden from assistive tech; the heading keeps its name", async () => {
  render(<App store={seeded()} />);
  const sidebar = document.getElementById("conversations")!;
  const heading = () => screen.getByRole("heading", { level: 2, name: "Conversations 3" });
  const badge = sidebar.querySelector<HTMLElement>(".sidebar-heading .conversations-badge")!;
  expect(heading()).toContainElement(badge);
  expect(badge).toHaveClass("ui-badge");
  expect(badge).toHaveAttribute("aria-hidden", "true");
  expect(badge).toHaveAttribute("data-appearance", "solid");
  // Solid in the accent (decided 2026-12-03, "B"), as the gear's count is.
  expect(badge).toHaveAttribute("data-tone", "accent");
  expect(badge).toHaveAttribute("data-size", "xs");
  expect(badge).toHaveAttribute("data-ring");
  expect(badge).toHaveTextContent(/^3$/);
  // After the icon and the words: the heading still opens with its icon, and its count still follows its title.
  expect(heading().firstElementChild?.tagName.toLowerCase()).toBe("svg");
  expect(sidebar.querySelector(".sidebar-title")?.nextElementSibling).toHaveClass("conversations-count");
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Collapse conversations" })); });
  expect(sidebar).toHaveAttribute("data-collapsed");
  expect(heading()).toContainElement(badge);
});

test("past 99 the rail's badge says 99+ while the heading says the whole count; none at 0", () => {
  const many = Array.from({ length: 100 }, (_, index) => person(`t-${index}`, `Conversation ${index}`));
  render(<App store={seeded({ people: many, roomBinding: { thread_id: "t-0", title: "Conversation 0", binding_id: "b1" } })} />);
  expect(screen.getByRole("heading", { level: 2, name: "Conversations 100" })).toBeInTheDocument();
  const badge = document.querySelector(".sidebar-heading .conversations-badge")!;
  expect(badge).toHaveTextContent(/^99\+$/);
  expect(badge).toHaveAttribute("data-count", "many");
  cleanup();
  render(<App store={seeded({ people: [], roomBinding: null })} />);
  expect(document.querySelector(".sidebar-heading .conversations-count")).toHaveTextContent(/^0$/);
  expect(document.querySelector(".sidebar-heading .conversations-badge")).toBeNull();
});
