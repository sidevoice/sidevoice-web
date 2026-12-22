import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState, type ReactNode } from "react";
import { Segmented } from "@sidevoice/ui/primitives";
import { MessageList } from "./MessageList";
import { SeededRoom, useSeededStores } from "../../journeys/catalogue-kit";
import { CallLayoutContext } from "../../state/call-layout";
import { RoomStoreContext } from "../../state/room-store";
import { REPLY_STEPS, caseFacts, factsAt, type CASES, type Moment } from "./whole-conversation/conversation";
import { Messages, Unrolled } from "./whole-conversation/Unrolled";
import "../call/call-view.css";
import "./whole-conversation/whole-conversation.css";

/* One conversation with everything that can happen to a message, whole or a case at a time, drawn by the transcript's real parts. */

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The room at a moment: the reply's words light as its voice reaches them, over and over; `live` goes on through your turn,
 *  its transcription and the agent working on it. */
function useMoment(first: Moment, live: boolean) {
  const { store, layout } = useSeededStores(factsAt(first), { transcriptOpen: true, sidebarCollapsed: true });
  useEffect(() => {
    if (reduced() || (first !== "saying" && !live)) return;
    let timer = 0;
    const go = (moment: Moment, step: number) => {
      store.patch(factsAt(moment, { said: REPLY_STEPS[step] }) as never);
      const [next, wait]: [() => void, number] = moment === "saying"
        ? step < REPLY_STEPS.length - 1 ? [() => go("saying", step + 1), 300] : [() => go(live ? "listening" : "saying", 0), 1400]
        : moment === "listening" ? [() => go("transcribing", 0), 3200]
          : moment === "transcribing" ? [() => go("working", 0), 2000] : [() => go("saying", 0), 3200];
      timer = window.setTimeout(next, wait);
    };
    timer = window.setTimeout(() => go(first, 5), 600);
    return () => window.clearTimeout(timer);
  }, [store, first, live]);
  return { store, layout };
}

function Room({ moment, live = false, children }: { moment: Moment; live?: boolean; children: ReactNode }) {
  const { store, layout } = useMoment(moment, live);
  return <RoomStoreContext.Provider value={store}><CallLayoutContext.Provider value={layout}>{children}</CallLayoutContext.Provider></RoomStoreContext.Provider>;
}

const NOW: { moment: Moment; name: string }[] = [
  { moment: "listening", name: "You are speaking" },
  { moment: "transcribing", name: "Your words being written" },
  { moment: "working", name: "The agent working" },
];

type Shown = "all" | "now" | keyof typeof CASES;
const SHOWN: { value: Shown; label: string }[] = [
  { value: "all", label: "All" }, { value: "long", label: "Long" }, { value: "cut", label: "Cut off" },
  { value: "unheard", label: "Not heard" }, { value: "unsent", label: "Not sent" }, { value: "now", label: "Live" },
];

function Page() {
  const [shown, setShown] = useState<Shown>("all");
  return <Room moment="saying"><div className="whole-one">
    <div className="whole-switch"><Segmented<Shown> label="What happens" value={shown} onChange={setShown} items={SHOWN} /></div>
    <div className="whole-specimen">
      {shown === "all" ? <Unrolled /> : shown === "now" ? NOW.map(({ moment, name }) => <div key={moment}><p className="catalogue-label">{name}</p>
        <SeededRoom facts={factsAt(moment, { tail: true })}><div className="transcript whole-panel"><Messages /></div></SeededRoom></div>)
        : <SeededRoom key={shown} facts={caseFacts(shown)}><div className="transcript whole-panel"><Messages /></div></SeededRoom>}
    </div>
  </div></Room>;
}

const meta = { title: "Product/Conversation/Whole conversation", component: MessageList, tags: ["!autodocs"], parameters: { layout: "fullscreen" } } satisfies Meta;
export default meta;

/** The switch goes from the whole of it to each case: long messages folded, a reply cut off, one not heard, one not sent, and what happens live. */
export const EveryCase: StoryObj = { render: () => <Page /> };
