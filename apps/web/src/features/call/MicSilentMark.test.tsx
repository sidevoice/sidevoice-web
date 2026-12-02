import { afterEach, expect, test, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { RoomProvider } from "../../app/RoomProvider";
import { createRoomStore, type RoomStore } from "../../state/room-store";
import { MicControl, MuteButton } from "./CallIndicators";
import { CardCallBar } from "./CallToolbar";
import { MIC_SILENT_MARKS, applyMicSilentMark, startMicSilentMark } from "../../lib/mic-silent-mark";
import { VARIANTS_KEY } from "../../lib/variants";

vi.mock("../../services/room-session-controller.js", () => ({}));

/* The silent microphone's mark on its button (an open decision, lib/mic-silent-mark.ts): what each option draws is the CSS's
 * (test/mic-mark-css.test.cjs); the markup is the same under all of them. While silent the pill says so (`data-silent`) and holds
 * its own mark — the warning glyph in a span the dot and the dimmed option draw — unseen by a screen reader, which hears the
 * sentence as the button's description. The page's root carries the option; today's ring is no attribute. */

afterEach(() => {
  cleanup();
  localStorage.removeItem(VARIANTS_KEY);
  applyMicSilentMark(document.documentElement, "ring");
});

const SILENT = "Your microphone isn't sending sound — another app may be using it";
const voice = (microphone: "muted" | "live") => ({ voiceState: { listening: "listening", recognising: 0, playback: "idle", microphone } });
/** In the call with a conversation chosen (with none, the microphone is off and says why). */
const IN_CALL = { ws: {}, sessionId: "s", micEnabled: true, callNode: "fp-nuc", people: [{ thread_id: "t-web", title: "sidevoice-web", available: true, reach: { state: "listening" } }],
  roomBinding: { thread_id: "t-web", title: "sidevoice-web", binding_id: "b1" } };

function pill(facts: Record<string, unknown>, card = false): RoomStore {
  const store = createRoomStore();
  act(() => store.patch(facts as never));
  render(<RoomProvider store={store} runtime={false}>
    {card ? <CardCallBar /> : <div id="call-controls"><MicControl><MuteButton /></MicControl></div>}
  </RoomProvider>);
  return store;
}

const control = () => document.getElementById("mic-control")!;
const mark = () => control().querySelector<HTMLElement>(".mic-silent-mark");

test("silent: the pill says so and holds its mark, hidden from a screen reader; the button is described by the sentence", () => {
  pill({ ...IN_CALL, ...voice("muted") });
  expect(control()).toHaveAttribute("data-silent");
  expect(mark()).toHaveAttribute("aria-hidden", "true");
  expect(mark()!.textContent).toBe("");
  expect(mark()!.querySelector("svg")).not.toBeNull();
  // The mark is no stop and takes no press: it is a drawing over the button.
  expect(mark()!.querySelector("[tabindex], button, a")).toBeNull();
  const mute = document.getElementById("mute")!;
  expect(mute).toHaveAttribute("aria-description", SILENT);
  expect(mute).not.toBeDisabled();
});

test("not silent: giving sound, or muted by the person, no mark at all; it goes as the microphone gives sound again", () => {
  const store = pill({ ...IN_CALL, ...voice("live") });
  expect(control()).not.toHaveAttribute("data-silent");
  expect(mark()).toBeNull();
  act(() => store.patch(voice("muted") as never));
  expect(mark()).not.toBeNull();
  act(() => store.patch({ micEnabled: false } as never));
  expect(control()).not.toHaveAttribute("data-silent");
  expect(mark()).toBeNull();
  expect(document.getElementById("mute")).not.toHaveAttribute("aria-description");
});

test("the floating card draws the same pill (its CSS keeps today's ring whatever the option)", () => {
  pill({ ...IN_CALL, ...voice("muted") }, true);
  expect(control()).toHaveAttribute("data-silent");
  expect(control().closest(".card-call-bar")).not.toBeNull();
});

test("the page's root carries the option: today's ring is no attribute; the stored one is followed, an unknown one is the ring", () => {
  expect(MIC_SILENT_MARKS[0]).toBe("ring");
  const root = document.documentElement;
  applyMicSilentMark(root, "dot");
  expect(root.getAttribute("data-sv-mic-mark")).toBe("dot");
  applyMicSilentMark(root, "ring");
  expect(root.hasAttribute("data-sv-mic-mark")).toBe(false);
  const changed = () => window.dispatchEvent(new StorageEvent("storage", { key: VARIANTS_KEY }));
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ "mic-silent-mark": "dim" }));
  const stop = startMicSilentMark();
  expect(root.getAttribute("data-sv-mic-mark")).toBe("dim");
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ "mic-silent-mark": "halo" }));
  changed();
  expect(root.hasAttribute("data-sv-mic-mark")).toBe(false);
  stop();
  localStorage.setItem(VARIANTS_KEY, JSON.stringify({ "mic-silent-mark": "edge" }));
  changed();
  expect(root.hasAttribute("data-sv-mic-mark")).toBe(false);
});
