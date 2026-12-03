import { afterEach, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { CallToolbar, CardCallBar } from "./CallToolbar";
import { CaptionsSettings } from "./CaptionsSettings";
import { RoomProvider } from "../../app/RoomProvider";
import { createRoomStore } from "../../state/room-store";
import { CAPTIONS_KEY, CAPTIONS_OPTIONS_KEY, readCaptions, readCaptionsOptions } from "../../state/captions";
import { translator } from "../../i18n/translator";

/* Where a person chooses their captions (decided 2026-12-03): Settings › Call › Captions holds on or off, whose words and the size;
 * the dock's captions button only turns them on and off, alone, as the desktop card's does. */

vi.mock("../../services/room-session-controller.js", () => ({}));

afterEach(() => { cleanup(); localStorage.clear(); });

function bar(card = false) {
  const store = createRoomStore();
  store.patch({ ws: {}, sessionId: "s", micEnabled: true, callNode: "n", roomBinding: { thread_id: "a", binding_id: "b" } } as never);
  render(<RoomProvider store={store}>{card ? <CardCallBar /> : <CallToolbar />}</RoomProvider>);
}
const toggle = () => document.getElementById("captions-toggle")!;

test("the dock's captions button stands alone, nothing beside it, and turns them on and off in one press; the desktop card's too", () => {
  for (const card of [false, true]) {
    bar(card);
    expect(document.getElementById("captions-options")).toBeNull();
    expect(document.querySelector(".captions-control, .captions-caret")).toBeNull();
    fireEvent.click(toggle());
    expect(localStorage.getItem(CAPTIONS_KEY)).toBe("off");
    fireEvent.click(toggle());
    expect(localStorage.getItem(CAPTIONS_KEY)).toBeNull();
    cleanup();
  }
});

test("Settings › Call › Captions: on or off (the bar's choice), whose words and the size", () => {
  const t = translator();
  render(<CaptionsSettings t={t} />);
  const on = screen.getByRole("switch", { name: "Show captions" });
  expect(on).toBeChecked();
  fireEvent.click(on);
  expect(readCaptions()).toBe(false);
  const who = screen.getByRole("radiogroup", { name: "Show" });
  expect(within(who).getAllByRole("radio").map((radio) => radio.textContent)).toEqual(["Both", "Agent", "You"]);
  expect(within(who).getByRole("radio", { name: "Both" })).toHaveAttribute("aria-checked", "true");
  fireEvent.click(within(who).getByRole("radio", { name: "You" }));
  fireEvent.click(within(screen.getByRole("radiogroup", { name: "Size" })).getByRole("radio", { name: "Small" }));
  expect(readCaptionsOptions()).toEqual({ who: "me", size: "s" });
  expect(JSON.parse(localStorage.getItem(CAPTIONS_OPTIONS_KEY)!)).toEqual({ who: "me", size: "s" });
});
