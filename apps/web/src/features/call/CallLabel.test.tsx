import { expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { act } from "react";
import { CallToolbar, CardCallBar } from "./CallToolbar";
import { RoomProvider } from "../../app/RoomProvider";
import { createRoomStore } from "../../state/room-store";
import { UI_LANGUAGES, translator, type MessageKey } from "../../i18n/translator";

vi.mock("../../services/room-session-controller.js", () => ({}));

/* The call buttons' short words (CallIndicators CallLabel, toolbar.label.*): every bar draws them, and the call bar options that
 * show them (lib/callbar.ts: the squarer tiles, the block's call) show what the page holds; the rest hide them (call-view.css,
 * guarded by test/callbar-css.test.cjs). What is seen is part of what is said: each word is found in its button's name. */

/** The shown word of a button's label (its TextSwap's shown face). */
const word = (button: Element) => button.querySelector(".call-label > .ui-swap-face[data-shown]")?.textContent;

test("every call button carries its short word, the one its state says; the button's name is still its own", () => {
  const store = createRoomStore();
  render(<RoomProvider store={store}><CallToolbar /></RoomProvider>);
  const mute = () => document.getElementById("mute")!;
  expect(word(mute())).toBe("Mute");
  expect(word(document.getElementById("captions-toggle")!)).toBe("Captions");
  expect(word(document.getElementById("skip-reply")!)).toBe("Skip");
  expect(word(screen.getByRole("button", { name: "Join the call" }))).toBe("Join");
  expect(word(document.querySelector("#call-menu > summary")!)).toBe("More");

  act(() => { store.patch({ ws: {}, micEnabled: false, callNode: "n", roomBinding: { thread_id: "a", binding_id: "b" } } as never); });
  expect(word(mute())).toBe("Unmute");
  expect(mute()).toHaveAttribute("aria-label", "Unmute microphone");
  expect(word(screen.getByRole("button", { name: "Leave the call" }))).toBe("Leave");
  // A word that changes crossfades in one place: both faces are there, the other one unheard.
  expect(mute().querySelector('.call-label > .ui-swap-face[data-face="mute"]')).toHaveAttribute("aria-hidden", "true");
  expect(mute().querySelector(".call-label")).not.toHaveClass("call-label-unsaid");

  // In a call with nobody chosen, the microphone's name is "Choose a conversation to talk to": its word keeps its place, unshown.
  act(() => { store.patch({ roomBinding: null } as never); });
  expect(mute()).toHaveAttribute("aria-label", "Choose a conversation to talk to");
  expect(mute().querySelector(".call-label")).toHaveClass("call-label-unsaid");
});

test("the floating card's bar has the same buttons, so the same words (hidden there: no option reaches its page)", () => {
  render(<RoomProvider store={createRoomStore()}><CardCallBar /></RoomProvider>);
  expect(document.querySelectorAll(".card-call-bar .call-label")).toHaveLength(4);
});

/** Each short word, and the names of its button it must be found in. */
const NAMED_BY: Record<string, MessageKey[]> = {
  "toolbar.label.mute": ["session.mic.mute"],
  "toolbar.label.unmute": ["session.mic.unmute"],
  "toolbar.label.captions": ["toolbar.captionsShow", "toolbar.captionsHide"],
  "toolbar.label.skip": ["toolbar.skip"],
  "toolbar.label.join": ["session.call.join"],
  "toolbar.label.leave": ["session.call.leave"],
  "toolbar.label.more": ["header.menu"],
};

test("in every language, a button's word is found in its name (label in name), and no two buttons say the same", () => {
  expect(UI_LANGUAGES.length).toBeGreaterThan(5);
  for (const language of UI_LANGUAGES) {
    const t = translator(language);
    const words = Object.keys(NAMED_BY).map((key) => t(key as MessageKey));
    expect(new Set(words).size, language).toBe(words.length);
    for (const [key, names] of Object.entries(NAMED_BY)) {
      const said = t(key as MessageKey).toLocaleLowerCase(language);
      expect(said.length, `${language} ${key}`).toBeGreaterThan(0);
      for (const name of names) expect(t(name).toLocaleLowerCase(language), `${language} ${key} in ${name}`).toContain(said);
    }
  }
});
