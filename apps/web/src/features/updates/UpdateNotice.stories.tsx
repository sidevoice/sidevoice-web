import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState } from "react";
import type { UpdaterStatus } from "../../host";
import { BASE_FACTS } from "../../journeys/shots";
import { AppHost } from "../../journeys/catalogue-kit";
import { RoomPage } from "../../journeys/room-page";
import { MockRoom, type MockRoomSize } from "../MockRoom";
import { UpdateNoticeOptions, UpdateNoticeView, type Notice, type NoticeActionKind } from "./UpdateNotice";
import "./update-notice-board.css";

/* The update notice: how the room says this computer's update waits. An inline info Alert at the top of the room's content,
 * with the room's other notices (storage blocked, this computer unavailable, a service failure, crash reports), which pushes
 * the stage down as they do (V1's B, decided 2026-12-01). The update's icon, its words, one action (secondary with its icon;
 * Cancel download secondary, its words alone), × (hidden until a newer version). What failed hangs under it as a danger Alert. At a
 * phone's width too, as every notice in that stack.
 *
 * Open (V9): while it downloads, the download's progress bar in the alert's body, or not. The app has none (until the
 * operator picks); "V9 · downloading, with or without its bar" draws both, and the "In the room" stories' `progress`
 * control picks one for the real room.
 *
 * The board's captions are the catalogue's, not the product's: they are not in the message catalogues. */

const VERSION = "0.4.0";
type State = "available" | "downloading" | "ready" | "failed";
const STATUS: Record<State, UpdaterStatus> = {
  available: { state: "available", version: VERSION },
  downloading: { state: "downloading", version: VERSION, progress: 0.42 },
  ready: { state: "ready", version: VERSION },
  failed: { state: "available", version: VERSION, error: { code: "update-download-failed" } },
};
/** Each state as the room says it, with the action it offers there (manual mode: a check found the update). */
const STATES: { state: State; title: string; note: string; action: NoticeActionKind }[] = [
  { state: "available", title: "1 · Available", note: "Manual mode, once a check found it: Download.", action: "download" },
  { state: "downloading", title: "2 · Downloading", note: "Either mode: Cancel download (secondary, its words alone). Its progress is Settings › Updates' to show (in the room: V9, below).", action: "cancel" },
  { state: "ready", title: "3 · Ready to restart", note: "Downloaded: Restart to update. Restarting is only ever the person's press.", action: "restart" },
  { state: "failed", title: "4 · Its download failed", note: "Retry download; what failed hangs under it, read out at once.", action: "retry" },
];
const SIZES: { size: MockRoomSize; name: string }[] = [
  { size: "desktop", name: "Desktop · 760" },
  { size: "phone", name: "Phone · 390" },
];
const noop = () => {};
const notice = (state: State): Notice => ({ key: `app:${STATUS[state].state}:${VERSION}`, kind: "app", status: STATUS[state] });

/** The notice in one state, with the room's notices in a mock room of `size`; `progress`, V9's bar while it downloads. */
function Frame({ size, state, action, progress = false }: { size: MockRoomSize; state: State; action: NoticeActionKind; progress?: boolean }) {
  return <MockRoom size={size} className="un-frame" notices={<UpdateNoticeView notice={notice(state)} action={action}
    error={STATUS[state].error ?? null} progress={progress} onAct={noop} onHide={noop} />} />;
}

const meta = {
  title: "Product/Updates/UpdateNotice",
  tags: ["!autodocs"],
  // A desktop frame beside a phone's: the frame scrolls sideways rather than squeezing them.
  parameters: { catalogue: { width: 1240 } },
} satisfies Meta<StoryArgs>;
export default meta;
/** The update's state, and V9's bar while it downloads, for the stories that draw the real room. */
type StoryArgs = { state?: State; progress?: "without" | "with" };
type Story = StoryObj<StoryArgs>;

/** Each state at a desktop's width and at a phone's. Each frame is a mock room cropped to its top, the notice the product's
 *  own (UpdateNoticeView), pressing it does nothing. */
export const States: Story = {
  name: "States",
  render: () => (
    <div className="ap un">
      {STATES.map(({ state, title, note, action }) => (
        <section key={state} className="ap-case">
          <header><h3>{title}</h3><p>{note}</p></header>
          <div className="ap-row un-row">
            {SIZES.map(({ size, name }) => (
              <div key={size} className="ap-col"><strong>{name}</strong><Frame size={size} state={state} action={action} /></div>
            ))}
          </div>
        </section>
      ))}
    </div>
  ),
};

/** V9, open: while it downloads, the alert as it is (A, the app's until the operator picks) or with the download's progress
 *  bar in its body (B: its figure in sight, its words the title's), at each width. */
export const DownloadProgress: Story = {
  name: "V9 · downloading, with or without its bar",
  render: () => (
    <div className="ap un">
      <section className="ap-case">
        <header><h3>V9 · While it downloads</h3>
          <p>A: the words and Cancel download alone (the app today). B: the download's bar under the words, its percentage in sight; silent for a screen reader (the words said it downloads), its figure read on the bar. Settings › Updates shows the bar either way.</p></header>
        {SIZES.map(({ size, name }) => (
          <div key={size} className="ap-row un-row un-row--wrap">
            <h4>{name}</h4>
            <div className="ap-col"><strong>A · without (default)</strong><Frame size={size} state="downloading" action="cancel" /></div>
            <div className="ap-col"><strong>B · with its progress bar</strong><Frame size={size} state="downloading" action="cancel" progress /></div>
          </div>
        ))}
      </section>
    </div>
  ),
};

/** A desktop app's updater for a story (manual mode): what it says is the story's `state`, pushed as the arg changes; its
 *  Download starts a download and Cancel stops it, as the app's would; Restart does nothing. */
function useStoryUpdater(state: State) {
  const [fake] = useState(() => {
    let now = STATUS[state];
    const listeners = new Set<(status: UpdaterStatus) => void>();
    const push = (next: UpdaterStatus) => { now = next; listeners.forEach((listener) => listener(next)); };
    return { push, members: { updater: {
      status: async () => now, settings: async () => ({ mode: "manual" }), setMode: async (mode: string) => ({ mode }),
      subscribe: (listener: (status: UpdaterStatus) => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
      check: async () => now,
      download: async () => { push(STATUS.downloading); return now; },
      cancel: async () => { push(STATUS.available); },
      restart: async () => undefined,
    } } };
  });
  // What × hid in an earlier visit is this browser session's: each visit shows it again.
  useState(() => { try { sessionStorage.removeItem("sidevoice.update-notice-hidden"); } catch { /* Nothing kept. */ } });
  useEffect(() => { fake.push(STATUS[state]); }, [fake, state]);
  return fake;
}

/** The real room in the desktop app, its update in `state`; `progress`, V9's bar while it downloads. */
function InTheRoom({ state, progress }: { state: State; progress: boolean }) {
  const fake = useStoryUpdater(state);
  return <UpdateNoticeOptions progress={progress}><AppHost members={fake.members}><RoomPage facts={BASE_FACTS} /></AppHost></UpdateNoticeOptions>;
}

const ARG_TYPES = {
  state: { control: "inline-radio", options: ["available", "downloading", "ready", "failed"] },
  progress: { control: "inline-radio", options: ["without", "with"], description: "V9 (open): while it downloads, the download's progress bar in the alert's body" },
} as const;

/** In the desktop app's room, at a desktop's size: the update in the state the `state` control says, at the top of the
 *  content; `progress` (V9) adds its bar while it downloads. Its × hides it until the story is opened again. */
export const InTheRoomDesktop: Story = {
  name: "In the room · desktop",
  args: { state: "ready", progress: "without" },
  argTypes: ARG_TYPES,
  globals: { viewport: { value: "desktop", isRotated: false } },
  parameters: { layout: "fullscreen", catalogue: { width: 1280 } },
  render: (args) => <InTheRoom state={args.state ?? "ready"} progress={args.progress === "with"} />,
};

/** The same at a phone's size: with the room's notices, under the header. */
export const InTheRoomPhone: Story = {
  name: "In the room · phone",
  args: { state: "ready", progress: "without" },
  argTypes: ARG_TYPES,
  globals: { viewport: { value: "mobile2", isRotated: false } },
  parameters: { layout: "fullscreen", catalogue: { width: 0 } },
  render: (args) => <InTheRoom state={args.state ?? "ready"} progress={args.progress === "with"} />,
};
