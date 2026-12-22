import { afterEach, expect, test } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { RoomProvider } from "../../app/RoomProvider";
import { createRoomStore } from "../../state/room-store";
import { TooltipProvider } from "@sidevoice/ui/primitives";
import type { ParticipantView } from "../../state/room-types";
import type { StageConversation } from "./stage-view";
import type { VoiceModelRow } from "./VoiceModels";
import { agentName, StageHeading } from "./CallDetails";

afterEach(() => cleanup());

/* The stage's title opens what the call runs on (CallDetails) in a popover; it wears a dot while a voice model needs something. */

const row = { threadId: "t-1", title: "Fix the slow login", machine: "Laptop", harness: "an-agent", agent: { name: "An Agent" }, model: "claude-opus-5-5", effort: "xhigh",
  available: true, reach: { state: "listening" }, unread: 0 } as unknown as ParticipantView;
const stage = { threadId: "t-1", row, title: "Fix the slow login", isTarget: true, inCall: true, canHear: true, speaking: false, working: false, unread: false, mood: "idle" } as StageConversation;
const slot = (task: "stt" | "tts", attention: boolean) => ({ slot: { id: task === "stt" ? "whisper-base" : "eleven_flash_v2_5", where: "on this device", state: attention ? "needs a key" : "ready",
  attention, task, status: attention ? "needsKey" : "ready", catalog: "local" }, label: task === "stt" ? "Speech to text" : "Text to speech", icon: null }) as VoiceModelRow;

function heading(attention = false) {
  const rows = [slot("stt", false), slot("tts", attention)];
  render(<RoomProvider store={createRoomStore()}><TooltipProvider><StageHeading stage={stage} voice={{ rows, attention }} /></TooltipProvider></RoomProvider>);
  return screen.getByRole("button", { name: /Fix the slow login/ });
}

test("the title is one button: the name over its machine, saying it opens the call's details; a dot only while a model needs something", () => {
  const button = heading();
  expect(button).toHaveAccessibleName(/Laptop.*Call details/);
  expect(button.querySelector(".stage-attention")).toBeNull();
  cleanup();
  const needs = heading(true);
  expect(needs.querySelector(".stage-attention")).not.toBeNull();
  expect(needs).toHaveAccessibleName(/Your voice needs attention/);
});

/** A row of the details as read: its small name, its value and where it stands. */
const rowOf = (row: Element) => [row.querySelector("dt"), row.querySelector(".ui-dl-value"), row.querySelector(".ui-dl-state")].map((part) => part?.textContent?.trim() ?? null);

test("the popover: one list of rows — the machine, the agent over its model and effort, and each voice model with what to do when it needs something", () => {
  fireEvent.click(heading(true));
  const details = screen.getByRole("dialog");
  expect(within(details).queryAllByRole("heading")).toHaveLength(0);
  // A machine this device does not know says no state.
  expect(rowOf(details.querySelector(".call-details-machine")!)).toEqual(["Machine", "Laptop", null]);
  expect(rowOf(details.querySelector(".call-details-agent")!)).toEqual(["Agent · An Agent", "claude-opus-5-5 · xhigh", "Connected"]);
  expect(details.querySelectorAll(".voice-model")).toHaveLength(2);
  expect(within(details).getByRole("button", { name: "Add the key" })).toBeInTheDocument();
});

test("an agent its connector names nothing more for is named by its harness id", () => {
  expect(agentName({ harness: "an-agent", agent: null })).toBe("an-agent");
  expect(agentName({ harness: "an-agent", agent: { logo: null } })).toBe("an-agent");
  expect(agentName({ harness: "an-agent", agent: { name: "An Agent" } })).toBe("An Agent");
  expect(agentName(null)).toBe("");
});
