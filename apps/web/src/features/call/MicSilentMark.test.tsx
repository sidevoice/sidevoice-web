import { afterEach, expect, test, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { RoomProvider } from "../../app/RoomProvider";
import { createRoomStore, type RoomStore } from "../../state/room-store";
import { MicControl, MuteButton } from "./CallIndicators";
import { CardCallBar } from "./CallToolbar";

vi.mock("../../services/room-session-controller.js", () => ({}));

/* The silent microphone's mark on its button (decided: a dot on the rim and the icon dimmed, on the room's bar; the floating card's
 * ring): what is drawn is the CSS's (test/call-bar-css.test.cjs); the markup is the same in both bars. While silent the pill says so
 * (`data-silent`) and holds its own mark, the dot's empty span, unseen by a screen reader, which hears the sentence as the button's
 * description; the button works as ever. */

afterEach(() => { cleanup(); });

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

test("silent: the pill says so and holds its mark, an empty drawing hidden from a screen reader; the button is described by the sentence", () => {
  pill({ ...IN_CALL, ...voice("muted") });
  expect(control()).toHaveAttribute("data-silent");
  expect(mark()).toHaveAttribute("aria-hidden", "true");
  // The dot draws itself (call-view.css): no glyph, no words in it.
  expect(mark()!.textContent).toBe("");
  expect(mark()!.childElementCount).toBe(0);
  // The mark is no stop and takes no press: it is a drawing over the button.
  expect(mark()!.querySelector("[tabindex], button, a")).toBeNull();
  const mute = document.getElementById("mute")!;
  expect(mute).toHaveAttribute("aria-description", SILENT);
  // Dimmed, not disabled: the button works as ever.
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

test("the floating card draws the same pill (its CSS draws its ring rather than the room's dot and dimmed icon)", () => {
  pill({ ...IN_CALL, ...voice("muted") }, true);
  expect(control()).toHaveAttribute("data-silent");
  expect(control().closest(".card-call-bar")).not.toBeNull();
});
