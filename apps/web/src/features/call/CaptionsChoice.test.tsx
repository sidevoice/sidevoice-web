import { afterEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { CallToolbar, CardCallBar } from "./CallToolbar";
import { CaptionsSettings } from "./CaptionsChoice";
import { RoomProvider } from "../../app/RoomProvider";
import { createRoomStore } from "../../state/room-store";
import { CaptionsChoiceScope, type CaptionsChoice } from "../../lib/captions-look";
import { CAPTIONS_KEY, CAPTIONS_OPTIONS_KEY, readCaptions, readCaptionsOptions } from "../../state/captions";
import { translator } from "../../i18n/translator";

/* Where a person chooses whose captions show and their size (an open decision, lib/captions-look.ts): today's lone button; a caret
 * beside it in the dock opening a panel; or Settings › Call › Captions. The button turns captions on and off in one press in all. */

vi.mock("../../services/room-session-controller.js", () => ({}));

afterEach(() => { cleanup(); localStorage.clear(); });

function bar(choice: CaptionsChoice, card = false) {
  const store = createRoomStore();
  store.patch({ ws: {}, sessionId: "s", micEnabled: true, callNode: "n", roomBinding: { thread_id: "a", binding_id: "b" } } as never);
  render(<RoomProvider store={store}><CaptionsChoiceScope look={choice}>{card ? <CardCallBar /> : <CallToolbar />}</CaptionsChoiceScope></RoomProvider>);
}
const toggle = () => document.getElementById("captions-toggle")!;
const caret = () => document.getElementById("captions-options");

test("today, and with the choice in Settings, the dock's captions button stands alone and turns them on and off", () => {
  for (const choice of ["toggle", "settings"] as const) {
    bar(choice);
    expect(caret()).toBeNull();
    expect(document.querySelector(".captions-control")).toBeNull();
    fireEvent.click(toggle());
    expect(localStorage.getItem(CAPTIONS_KEY)).toBe("off");
    fireEvent.click(toggle());
    expect(localStorage.getItem(CAPTIONS_KEY)).toBeNull();
    cleanup();
  }
});

test("menu: a caret after the button, its own stop and name, opening a panel over the bar with whose words and the size", async () => {
  bar("menu");
  const group = document.querySelector(".captions-control")!;
  expect([...group.children].map((child) => child.matches("#captions-toggle") || child.contains(toggle()) ? "button" : child.id)).toEqual(["button", "captions-options"]);
  expect(caret()).toHaveAccessibleName("Captions options");
  // The button still turns captions off in one press.
  fireEvent.click(toggle());
  expect(readCaptions()).toBe(false);
  fireEvent.click(toggle());
  await act(async () => { fireEvent.click(caret()!); });
  expect(caret()).toHaveAttribute("aria-expanded", "true");
  const panel = await screen.findByRole("dialog", { name: "Captions options" });
  const who = within(panel).getByRole("radiogroup", { name: "Show" });
  expect(within(who).getAllByRole("radio").map((radio) => radio.textContent)).toEqual(["Both", "Agent", "You"]);
  expect(within(who).getByRole("radio", { name: "Both" })).toHaveAttribute("aria-checked", "true");
  fireEvent.click(within(who).getByRole("radio", { name: "Agent" }));
  expect(readCaptionsOptions().who).toBe("agent");
  const size = within(panel).getByRole("radiogroup", { name: "Size" });
  fireEvent.click(within(size).getByRole("radio", { name: "Large" }));
  expect(JSON.parse(localStorage.getItem(CAPTIONS_OPTIONS_KEY)!)).toEqual({ who: "agent", size: "l" });
});

test("the desktop card's bar keeps its lone captions button whatever the choice", () => {
  bar("menu", true);
  expect(toggle()).not.toBeNull();
  expect(caret()).toBeNull();
});

test("Settings › Call › Captions: on or off (the bar's choice), whose words and the size", () => {
  const t = translator();
  render(<CaptionsSettings t={t} />);
  const on = screen.getByRole("switch", { name: "Show captions" });
  expect(on).toBeChecked();
  fireEvent.click(on);
  expect(readCaptions()).toBe(false);
  fireEvent.click(within(screen.getByRole("radiogroup", { name: "Show" })).getByRole("radio", { name: "You" }));
  fireEvent.click(within(screen.getByRole("radiogroup", { name: "Size" })).getByRole("radio", { name: "Small" }));
  expect(readCaptionsOptions()).toEqual({ who: "me", size: "s" });
});
