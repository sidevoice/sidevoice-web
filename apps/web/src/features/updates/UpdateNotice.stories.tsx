import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState } from "react";
import type { UpdaterStatus } from "../../host";
import { BASE_FACTS } from "../../journeys/shots";
import { AppHost } from "../../journeys/catalogue-kit";
import { RoomPage } from "../../journeys/room-page";
import { MockRoom, type MockRoomSize } from "../MockRoom";
import { UpdateNoticeOptions, UpdateNoticeView, type Notice, type NoticeActionKind, type UpdateNoticeLook } from "./UpdateNotice";
import "./update-notice-board.css";

/* The update notice, an open A/B (V1, operator 2026-12-01): how the room says this computer's update waits.
 * - A · Notification (the app's default): a raised notification hanging under the conversation's title, over the tile's top
 *   edge, where the pill was. It floats: the stage never moves for it. Its words on one line, cut short before its action.
 * - B · inline Alert: a plain info Alert at the top of the room's content, with the room's other notices (storage blocked,
 *   this computer unavailable, a service failure, crash reports). It pushes the stage down, as they do.
 * Both: the update's icon, its words, one action (secondary with its icon; Cancel download a neutral ghost), × (hidden
 * until a newer version). What failed hangs under it as a danger Alert.
 *
 * The switch: the toolbar's "Update notice" (A or B) picks the look for every story that draws the real room (these "In the
 * room" ones, the Room and Call stories); "Side by side" draws both. In the app, the variant `update-notice-look`
 * (localStorage `sidevoice.variants`, the playground's VARIANTS panel) picks it, A by default, for an A/B later.
 *
 * A phone: today the app shows no update notice on a phone, nor in a desktop window under 560px (a phone's page picks up a
 * new version when next opened; the app's updater is a desktop's). Where each would hang there is drawn here: A across the
 * stage under the header (12px insets, its words on two lines at most), B in the notices' stack. Whether it shows there at all
 * is a Decision for the human.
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
  { state: "downloading", title: "2 · Downloading", note: "Either mode: Cancel download (a neutral ghost; its progress is Settings › Updates' to show).", action: "cancel" },
  { state: "ready", title: "3 · Ready to restart", note: "Downloaded: Restart to update. Restarting is only ever the person's press.", action: "restart" },
  { state: "failed", title: "4 · Its download failed", note: "Retry download; what failed hangs under it, read out at once.", action: "retry" },
];
const LOOKS: { look: UpdateNoticeLook; name: string }[] = [
  { look: "notification", name: "A · Notification" },
  { look: "alert", name: "B · inline Alert" },
];
const noop = () => {};
const notice = (state: State): Notice => ({ key: `app:${STATUS[state].state}:${VERSION}`, kind: "app", status: STATUS[state] });

/** One look in one state, in a mock room of `size`: A where it hangs on the stage (its anchor), B in the notices' stack. */
function Frame({ size, look, state, action }: { size: MockRoomSize; look: UpdateNoticeLook; state: State; action: NoticeActionKind }) {
  const narrow = size === "phone";
  const view = <UpdateNoticeView look={look} narrow={narrow} notice={notice(state)} action={action} error={STATUS[state].error ?? null} onAct={noop} onHide={noop} />;
  return <MockRoom size={size} className="un-frame" notices={look === "alert" ? view : undefined}
    stage={<div className="update-anchor" data-narrow={narrow || undefined}>{look === "notification" && view}</div>} />;
}

const meta = {
  title: "Product/Updates/UpdateNotice",
  tags: ["!autodocs"],
  // Two desktop frames side by side: the frame scrolls sideways rather than squeezing them.
  parameters: { catalogue: { width: 1580 } },
} satisfies Meta<StoryArgs>;
export default meta;
/** The update's state, for the stories that draw the real room. */
type StoryArgs = { state?: State };
type Story = StoryObj<StoryArgs>;

/** A and B side by side, in each state, at a desktop's width and at a phone's (where the app shows none today). Each frame
 *  is a mock room cropped to its top, the notice the product's own (UpdateNoticeView), pressing it does nothing. */
export const SideBySide: Story = {
  name: "A/B · side by side",
  render: () => (
    <div className="ap un">
      {STATES.map(({ state, title, note, action }) => (
        <section key={state} className="ap-case">
          <header><h3>{title}</h3><p>{note}</p></header>
          {(["desktop", "phone"] as const).map((size) => (
            <div key={size} className="ap-row un-row">
              <h4>{size === "desktop" ? "Desktop · 760" : "Phone · 390 (none in the app today: where it would hang)"}</h4>
              {LOOKS.map(({ look, name }) => (
                <div key={look} className="ap-col"><strong>{name}</strong><Frame size={size} look={look} state={state} action={action} /></div>
              ))}
            </div>
          ))}
        </section>
      ))}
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

/** The real room in the desktop app, its update in `state`, as the toolbar's "Update notice" says (A or B). */
function InTheRoom({ state }: { state: State }) {
  const fake = useStoryUpdater(state);
  return <AppHost members={fake.members}><RoomPage facts={BASE_FACTS} /></AppHost>;
}

const STATE_ARG = { control: "inline-radio", options: ["available", "downloading", "ready", "failed"] } as const;

/** In the desktop app's room, at a desktop's size: the update in the state the `state` control says, as the toolbar's
 *  "Update notice" switch says (A hanging under the title, B at the top of the content). Its × hides it until the story is
 *  opened again. */
export const InTheRoomDesktop: Story = {
  name: "In the room · desktop",
  args: { state: "ready" },
  argTypes: { state: STATE_ARG },
  globals: { viewport: { value: "desktop", isRotated: false } },
  parameters: { layout: "fullscreen", catalogue: { width: 1280 } },
  render: (args) => <InTheRoom state={args.state ?? "ready"} />,
};

/** The same at a phone's size, where the app shows none today: where each look would hang (A across the stage under the
 *  header, B in the notices' stack). */
export const InTheRoomPhone: Story = {
  name: "In the room · phone",
  args: { state: "ready" },
  argTypes: { state: STATE_ARG },
  globals: { viewport: { value: "mobile2", isRotated: false } },
  parameters: { layout: "fullscreen", catalogue: { width: 0 } },
  render: (args) => <UpdateNoticeOptions phone><InTheRoom state={args.state ?? "ready"} /></UpdateNoticeOptions>,
};
