import type { Meta, StoryObj } from "@storybook/react-vite";
import { App } from "./App";
import { BASE_FACTS, CATALOGS } from "../journeys/shots";
import { AppHost, RoomPage, desktopApp, drawn } from "../journeys/catalogue-kit";
import { WORKING_SHOWN_AFTER_MS } from "../state/room-session-state.js";

/* The room: the whole page as the app draws it (App), its pieces laid out together. On a desktop the conversations' column
 * at the left (the brand, the list by machine, New conversation and Settings at its foot), the call's column in the middle
 * (the room's notices on top, the stage over its call bar) and the transcript docked at the right when it is open. On a
 * phone a header with the brand, the conversations as a row of avatars and Settings, the stage under it with the call bar,
 * the transcript a sheet from the bottom and the whole list dropping from the header. A compact desktop window (560–899px)
 * keeps the rail and opens the list and the transcript over the call. One layout whatever is set up: only the call's own
 * space says what is missing, one thing at a time (no machine, the voice not ready).
 *
 * Each story is the real page without its runtime on a room seeded the way the journeys' storyboard seeds it (a device set
 * up, paired with the NUC, in a call on "sidevoice-web" with two other conversations), at the size of the screen it is for
 * (the viewport). Pressing what asks the runtime does nothing; the transcript, the list and the sidebar's rail are the page's
 * own and do open and close. The rail is remembered in this browser, as in the app. */

const THREAD = "fp-nuc|t-web";
const BASE_HISTORY = BASE_FACTS.history as Record<string, unknown>[];
const PEOPLE = BASE_FACTS.people as Record<string, unknown>[];
const WORKSTATION = { fp: "fp-ws", host: "Workstation", urls: [], device_id: "d-ws", paired_at: 1_700_000_000, revoked: false };
const person = (node: string, host: string, thread_id: string, title: string, extra: Record<string, unknown> = {}) =>
  ({ thread_id, title, available: true, reach: { state: "listening" }, node, machine: { host, id: "connector-" + node }, harness: "claude-code", engine: { model: "claude-opus-5-5", effort: "high" }, ...extra });

/** A busy room: two machines (the Workstation away), the call's conversation, one working, one that can't receive, one with a
 *  reply not seen yet, and one on the machine that is away. */
const BUSY = {
  pairings: [...(BASE_FACTS.pairings as unknown[]), WORKSTATION],
  machineLinks: { ...(BASE_FACTS.machineLinks as Record<string, unknown>), [WORKSTATION.fp]: { reach: "offline", via: "node" } },
  people: [...PEOPLE, person("fp-nuc", "NUC", "t-review", "Review of PR #109"), person(WORKSTATION.fp, WORKSTATION.host, "t-old", "Old experiment")],
  harness: { "fp-nuc|t-release": true }, workingSince: { "fp-nuc|t-release": 0 }, now: WORKING_SHOWN_AFTER_MS,
  history: [...BASE_HISTORY, { segment: "r-1", thread: "fp-nuc|t-review", role: "assistant", text: "The review is done.", name: "Review of PR #109", time: Date.now() - 10_000, session: "s1", seq: 3 }],
  roomSeen: {},
};

/** The catalogues with this device's transcription model chosen but not downloaded: the voice is not ready. */
const VOICE_NOT_READY = { voiceCatalogue: { state: "ready", error: "", catalogs: CATALOGS.map((catalog) => ({ ...catalog,
  models: catalog.models.map((model) => model.id !== "whisper-base" ? model : { ...model, installed: false, builds: model.builds?.map((build) => ({ ...build, installed: false })) }) })) } };

const DESKTOP = { viewport: { value: "desktop", isRotated: false } };
/** A narrower screen draws at its own width, not at the desktop's (parameters.catalogue.width). */
const NARROW = { catalogue: { width: 0 } };
const PHONE = { viewport: { value: "mobile2", isRotated: false } };
const COMPACT = { viewport: { value: "tablet", isRotated: false } };

/** Presses what `selector` finds once the page is drawn (in each theme's column). */
const press = (selector: string) => async ({ canvasElement }: { canvasElement: HTMLElement }) => {
  await drawn(300);
  canvasElement.querySelectorAll<HTMLElement>(selector).forEach((element) => element.click());
};

const meta = {
  title: "Product/Room/RoomShell",
  component: App,
  tags: ["!autodocs"],
  parameters: { layout: "fullscreen", catalogue: { width: 1280 } },
  globals: DESKTOP,
} satisfies Meta<typeof App>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A desktop in a call: the conversations, the stage over its bar; the transcript closed. */
export const InCall: Story = { render: () => <RoomPage facts={BASE_FACTS} /> };

/** A desktop with the transcript open, docked at the call's right; the call narrows to make room. */
export const TranscriptOpen: Story = { render: () => <RoomPage facts={BASE_FACTS} />, play: press("#transcript-toggle") };

/** A busy room: two machines, one away; a conversation working, one that can't receive, one with a reply not seen yet. */
export const BusyRoom: Story = { render: () => <RoomPage facts={{ ...BASE_FACTS, ...BUSY }} /> };

/** The agent speaking on the stage while you read the transcript. */
export const SpeakingWithTranscript: Story = {
  render: () => <RoomPage facts={{ ...BASE_FACTS, botLive: true, karaokeState: { segment: "h-2", from: 0, to: 58 }, history: [BASE_HISTORY[0], { ...BASE_HISTORY[1], audio: "playing" }] }} />,
  play: press("#transcript-toggle"),
};

/** In the room with no conversation yet: the stage asks to choose one, the list says there is none. */
export const NoConversation: Story = { render: () => <RoomPage facts={{ ...BASE_FACTS, roomBinding: null, people: [] }} /> };

/** No machine yet: the call's space says how to connect one; the conversations' column keeps only the brand and Settings. */
export const NoMachine: Story = { render: () => <RoomPage facts={{ ...BASE_FACTS, pairings: [], callNode: null, machineLinks: {}, people: [], roomBinding: null }} /> };

/** The voice not ready (a model chosen but not downloaded): the call's space says what is missing and prepares it. */
export const VoiceNotReady: Story = { render: () => <RoomPage facts={{ ...BASE_FACTS, ...VOICE_NOT_READY }} /> };

/** A room's notice: this browser keeps nothing (storage blocked), an inline Alert at the top of the call's column. */
export const WithANotice: Story = { render: () => <RoomPage facts={{ ...BASE_FACTS, storageBlocked: true }} /> };

const THIS = { fp: "fp-local", host: "MacBook", urls: ["http://127.0.0.1:45781"], device_id: "d-local", paired_at: 1_700_000_000, revoked: false, local: true };
/** In the desktop app, this computer's service stopped and nothing else answering: the room's notice says so, with Start. */
const THIS_STOPPED = { inApp: true, localHostAvailable: true, pairings: [THIS, ...(BASE_FACTS.pairings as unknown[])],
  machineLinks: { [THIS.fp]: { reach: "offline", via: "node" }, "fp-nuc": { reach: "offline", via: "node" } },
  localHostStatus: { state: "stopped-by-person", reachable: false, installed: true, service: "launchd" } };

/** In the desktop app with this computer's service stopped and no other machine answering: its notice, with Start. Under it,
 *  until it is put away (remembered in this browser, as in the app), the crash reports' first-run notice. */
export const ThisComputerStopped: Story = { render: () => <AppHost members={desktopApp()}><RoomPage facts={{ ...BASE_FACTS, ...THIS_STOPPED }} /></AppHost> };

/** Pairing a machine: the dialog the runtime opens over the room, the code to paste. */
export const Pairing: Story = { render: () => <RoomPage facts={{ ...BASE_FACTS, pairings: [], callNode: null, machineLinks: {}, people: [], roomBinding: null, pairingOpen: true }} /> };

/** A compact desktop window (560–899px): the list is its rail, the transcript opens over the call from the right. */
export const CompactTranscriptOpen: Story = { globals: COMPACT, parameters: NARROW, render: () => <RoomPage facts={BASE_FACTS} />, play: press("#transcript-toggle") };

/** A phone in a call: the header with the conversations' avatars, the stage, the call bar. */
export const PhoneInCall: Story = { globals: PHONE, parameters: NARROW, render: () => <RoomPage facts={{ ...BASE_FACTS, ...BUSY }} /> };

/** A phone with the whole list dropped from the header, over the dimmed call. */
export const PhoneConversations: Story = { globals: PHONE, parameters: NARROW, render: () => <RoomPage facts={{ ...BASE_FACTS, ...BUSY }} />, play: press(".room-header .conversations-toggle") };

/** A phone with the transcript's sheet up from the bottom, over the dimmed call. */
export const PhoneTranscript: Story = {
  globals: PHONE,
  parameters: NARROW,
  render: () => <RoomPage facts={{ ...BASE_FACTS, harness: { [THREAD]: true }, workingSince: { [THREAD]: 0 }, now: WORKING_SHOWN_AFTER_MS }} />,
  play: press("#transcript-toggle"),
};
