import { afterEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { TranscriptWindow } from "./TranscriptWindow";
import { RoomProvider } from "../app/RoomProvider";
import { createRoomStore } from "../state/room-store";
import { translator } from "../i18n/translator";
import { createCardRoom } from "../call-controls/card-room";
import { ListenAgain } from "../features/conversation/ListenAgain";
import type { ChatMessage } from "../state/room-types";

vi.mock("../services/room-session-controller.js", () => ({}));

/* The transcript's own window (decided 2026-12-04): its page boots on the card's seam with the room's page base, and draws the room's
 * transcript under its head, the × asking the app to put the window away. */

afterEach(cleanup);
/** The web app's root (vitest runs there). */
const web = (file: string) => readFileSync(path.join(process.cwd(), file), "utf8");

test("the window draws the room's messages under the transcript's head; its × asks for the window to go", () => {
  const store = createRoomStore();
  store.patch({ ws: {}, sessionId: "s1", roomBinding: { thread_id: "t-web", title: "sidevoice-web", binding_id: "b1" },
    history: [{ segment: "h-1", thread: "fp-1|t-web", role: "user", text: "Run the tests", name: "", time: 1, session: "s1", seq: 1 }] } as never);
  const close = vi.fn();
  render(<RoomProvider store={store} runtime={false}><TranscriptWindow onClose={close} t={translator("en")} /></RoomProvider>);
  const section = screen.getByRole("region", { name: "Transcript" });
  expect(section).toHaveClass("transcript", "transcript-window");
  expect(section.querySelector(".transcript-head + * #messages, #messages")).not.toBeNull();
  expect(screen.getByRole("log")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Close transcript" }));
  expect(close).toHaveBeenCalledOnce();
});

/* The microphone is the room's: the window has none, and draws the voice from the level the app relays with each state. */
test("the person's pill, in the window, moves with the microphone's level the app relays, and its × asks the app to take the turn back", async () => {
  const run = vi.fn(), room = createCardRoom(run);
  const facts = { ws: {}, sessionId: "s1", roomBinding: { thread_id: "t-web", title: "sidevoice-web", binding_id: "b1" }, history: [],
    userLive: true, userTurn: { id: "u", segment: "u", thread: "fp-1|t-web" }, pendingPhase: "listening",
    callNode: "fp-1", people: [{ thread_id: "t-web", title: "sidevoice-web", available: true, node: "fp-1" }] };
  const hear = (level: number) => act(() => room.apply({ call: { facts }, level } as never));
  hear(0);
  render(<RoomProvider store={room.store} runtime={false}><TranscriptWindow onClose={() => {}} t={translator("en")} /></RoomProvider>);
  const drawn = () => [...document.querySelectorAll<HTMLElement>(".turn-pill .turn-line > span:last-child")].map((line) => line.style.transform);
  const wait = (ms: number) => act(() => new Promise((resolve) => setTimeout(resolve, ms)));
  await wait(60);
  const silent = drawn();
  expect(silent).toHaveLength(5);
  hear(70);
  await wait(250);
  drawn().forEach((line, i) => expect(line).not.toBe(silent[i]));
  fireEvent.click(screen.getByRole("button", { name: "Cancel sending" }));
  expect(run).toHaveBeenCalledWith({ command: "cancel-input" });
});

test("a message's listen again, in the window, asks the app to have the room say that reply again", () => {
  const run = vi.fn();
  createCardRoom(run);
  render(<ListenAgain message={{ segment: "h-2", role: "assistant", replayable: true } as ChatMessage} />);
  fireEvent.click(screen.getByRole("button", { name: translator()("messages.listenAgain") }));
  expect(run).toHaveBeenCalledWith({ command: "replay-reply", segment: "h-2" });
});

test("its page is built: transcript.html loads the window's entry, which takes the room's page base and boots only on the card's seam", () => {
  const html = web("transcript.html");
  expect(html).toMatch(/<script type="module" src="\/src\/transcript-window\/main\.tsx"><\/script>/);
  const vite = web("vite.config.ts");
  expect(vite).toMatch(/transcript: "transcript\.html"/);
  const main = web("src/transcript-window/main.tsx");
  expect(main).toMatch(/^import "\.\.\/styles\/app\.css";$/m);
  expect(main).toMatch(/const host = callControlsHost\(\);\nif \(host\) \{/);
  expect(main).toMatch(/startMotion\(\);/);
  expect(main).toMatch(/event\.key === THEME_KEY/);
});
