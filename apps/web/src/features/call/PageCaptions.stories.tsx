import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useLayoutEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Button, Section } from "@sidevoice/ui/primitives";
import { CallStage } from "./CallStage";
import { CallToolbar } from "./CallToolbar";
import { CaptionsSettings } from "./CaptionsSettings";
import { BASE_FACTS } from "../../journeys/shots";
import { Screen, useSeededStores } from "../../journeys/catalogue-kit";
import { RoomStoreContext } from "../../state/room-store";
import { CallLayoutContext } from "../../state/call-layout";
import { DEFAULT_CAPTIONS_OPTIONS, setCaptions, setCaptionsOptions } from "../../state/captions";
import { translator } from "../../i18n/translator";
import { BEAT_LABEL, captionsFactsAt, useCaptionsLoop, type Moment } from "../../journeys/captions-loop";
import "./call-view.css";

/* The call's captions as decided (operator 2026-12-22), on the real stage (CallStage) over its call bar, on a room seeded as the
 * journeys' storyboard seeds it, playing a conversation on a loop (Pause holds it):
 *   - on the page (2026-12-22): large ink in a row of its own under the creature, no box, two lines a page, no names; in the
 *     display face (Foundations/Type: the family, and the call's words), the agent's at 500 and yours at 700, one size that follows the
 *     stage; the agent's words in the text's ink as they are said, the ones to come in the quiet one; what you sent in your violet; your
 *     pill's lines in the same place with no box round them, lying down as lines of text while your turn is transcribed. The row
 *     keeps its height: the creature never moves or shrinks for what is said.
 *   - chosen in Settings › Call › Captions: on or off, whose words show (both, the agent, you) and their size; the call bar's
 *     captions button only turns them on and off.
 * The desktop app's floating card's avatar keeps the lower third under its creature (Product/Call/Floating card · avatar), its title card
 * three lines under it, both in the transcript's bubbles; its picture is the stage, small. */

const THREAD = "fp-nuc|t-web";
const BASE_HISTORY = BASE_FACTS.history as Record<string, unknown>[];
const factsAt = (moment: Moment) => captionsFactsAt(THREAD, moment, BASE_HISTORY);
const useConversation = useCaptionsLoop;

/** The stage over its bar on a room of its own, following `moment` (the room's facts patched as it moves on). */
function LiveColumn({ moment, height, phone = false }: { moment: Moment; height: CSSProperties["height"]; phone?: boolean }) {
  const stores = useSeededStores({ ...BASE_FACTS, ...factsAt({ round: 0, beat: "after", playing: false }) });
  useLayoutEffect(() => { stores.store.patch(factsAt(moment) as never); }, [stores.store, moment]);
  const column = <div className="call-column" style={{ height: phone ? "100%" : height }}><CallStage /><CallToolbar /></div>;
  return (
    <RoomStoreContext.Provider value={stores.store}>
      <CallLayoutContext.Provider value={stores.layout}>
        {phone ? <Screen height={height}>{column}</Screen>
          : <div style={{ maxWidth: 820, border: "1px solid var(--sv-border)", borderRadius: 12, overflow: "hidden" }}>{column}</div>}
      </CallLayoutContext.Provider>
    </RoomStoreContext.Provider>
  );
}

function Caption({ title, note }: { title: string; note?: string }) {
  return <><h3 className="catalogue-label" style={{ fontSize: 13 }}>{title}</h3>{note && <p className="catalogue-label">{note}</p>}</>;
}

/** Play and pause, and what is happening now. */
function Controls({ playing, onToggle, moment }: { playing: boolean; onToggle: () => void; moment: Moment }) {
  const now = BEAT_LABEL[moment.beat];
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
      <Button size="sm" variant="secondary" onClick={onToggle}>{playing ? "Pause" : "Play"}</Button>
      <span className="catalogue-label" style={{ margin: 0 }} aria-live="polite">{now}</span>
    </div>
  );
}


const DESKTOP = { viewport: { value: "desktop", isRotated: false } };
const PHONE = { viewport: { value: "mobile2", isRotated: false } };

/** The stage live, desktop or phone. */
function Live({ phone = false }: { phone?: boolean }) {
  const [playing, setPlaying] = useState(true);
  const moment = useConversation(playing);
  return (
    <div style={phone ? { padding: 12 } : undefined}>
      <Controls playing={playing} onToggle={() => setPlaying((was) => !was)} moment={moment} />
      <LiveColumn moment={moment} height={phone ? 760 : 560} phone={phone} />
    </div>
  );
}

/** What a person picks here is put back to today's (both, medium, on) once the story closes. */
function ChoicesReset({ children }: { children: ReactNode }) {
  useEffect(() => () => { setCaptionsOptions(DEFAULT_CAPTIONS_OPTIONS); setCaptions(true); }, []);
  return <>{children}</>;
}

/** Settings' Captions group beside the stage it changes, live. */
function InSettings() {
  const t = translator();
  const [playing, setPlaying] = useState(true);
  const moment = useConversation(playing);
  return (
    <ChoicesReset>
      <Controls playing={playing} onToggle={() => setPlaying((was) => !was)} moment={moment} />
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.4fr) minmax(0, 1fr)", gap: 16, alignItems: "start" }}>
        <LiveColumn moment={moment} height={460} />
        <Section id="call" title={t("settings.section.call")}><CaptionsSettings t={t} /></Section>
      </div>
    </ChoicesReset>
  );
}

const meta = {
  title: "Product/Call/Captions",
  component: CallStage,
  tags: ["!autodocs"],
  parameters: { layout: "padded", catalogue: { width: 900 } },
  globals: DESKTOP,
} satisfies Meta<typeof CallStage>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A desktop's stage, live: you speak (your pill), your turn is transcribed and sent (your violet words), the agent answers (its
 *  words lit as said, two lines a page), and so on. Pause holds it. */
export const Desktop: Story = { name: "Desktop · live", render: () => <Live /> };

/** A phone's stage, live: the same row, as wide as the screen's gutter leaves. */
export const Phone: Story = { name: "Phone · live", globals: PHONE, parameters: { layout: "fullscreen", catalogue: { width: 0 } }, render: () => <Live phone /> };

/** Settings › Call › Captions beside the stage: turn them off, show only the agent or only you, or change the size, and the stage
 *  follows at once. */
export const Settings: Story = { name: "Settings › Call › Captions", parameters: { catalogue: { width: 1200 } }, render: () => <InSettings /> };
