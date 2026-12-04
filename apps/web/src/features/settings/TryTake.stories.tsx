import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";
import { Button } from "@sidevoice/ui/primitives";
import { TryTake, type TakePlay } from "./TryTake";
import { translator } from "../../i18n/translator";
import { drawn } from "../../journeys/catalogue-kit";
import { syntheticTake } from "../../journeys/take-fixtures";
import "./model-prepare.css";
import "./turn-try.css";

/* A try's take (T29), where Settings shows it once a try is over: in the try's first row, beside its button, where the live
 * level was. A voice note — one raised capsule (a hue hairline, the control's whisper of depth and its shadow, on the try's
 * subtle ground) holding Play, the bars and the clock. Play is the standard IconButton sm, a circle 4px in, so its round end
 * is concentric with the capsule's. Press it: Play crossfades into Pause (the two icons in one cell, the one leaving faded,
 * smaller and blurred), the capsule's edge takes the accent while it plays, and the playhead fades in; played to its end,
 * the take is back at rest. A new take settles in (a fade from a touch smaller). Under reduced motion only the fades stay;
 * with the page held still, no blur. The specimens are the real TryTake, inside the frames and classes its tries give it,
 * over a synthetic take (journeys/take-fixtures.ts). */

const TAKE = syntheticTake();

function Label({ children }: { children: ReactNode }) {
  return <p className="catalogue-label">{children}</p>;
}

/** The transcription try's first row, inside its model's block: Speak again, then its take (its ends only). */
function SttRow({ id, play }: { id: string; play?: TakePlay }) {
  const t = translator();
  return <div className="model-prepare">
    <div className="model-try stt-try">
      <div className="stt-try-head">
        <Button variant="tonal" size="sm">{t("try.speakAgain")}</Button>
        <TryTake take={TAKE} id={id} turns={false} inline play={play} t={t} />
      </div>
    </div>
  </div>;
}

/** The end of turn's try, in its card: Try again, then its take with the turn marked, and what the marks mean under it. */
function TurnRow({ id, play }: { id: string; play?: TakePlay }) {
  const t = translator();
  return <div className="turn-try turn-try-card stt-try">
    <div className="stt-try-head">
      <Button variant="tonal" size="sm" className="turn-try-button">{t("turnTry.again")}</Button>
      <TryTake take={TAKE} id={id} inline play={play} t={t} />
    </div>
  </div>;
}

const meta = {
  title: "Product/Settings/TryTake",
  tags: ["!autodocs"],
  decorators: [(Story) => <div style={{ maxWidth: 520 }}><Story /></div>],
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Both tries as Settings shows them once a take is in: transcription (in its model's block) and the end of turn (in its
 *  card, the turn's speech, pause and end marked; each mark names itself on hover). */
export const InItsTries: Story = {
  name: "In its tries",
  render: () => (
    <div className="catalogue-stack">
      <div><Label>Transcription · its ends only</Label><SttRow id="take-stt" /></div>
      <div><Label>End of turn · the turn marked, its key under it</Label><TurnRow id="take-turn" /></div>
    </div>
  ),
};

/** At rest (Play, the bars, the clock: no playhead), and moved in (to 1.5 s with the arrow keys: the playhead and the part
 *  played in the accent). Press Play on either to see it play: Pause crossfades in and the capsule's edge takes the accent. */
export const States: Story = {
  render: () => (
    <div className="catalogue-stack">
      <div><Label>At rest</Label><TurnRow id="take-rest" /></div>
      <div><Label>Moved in (1.5 s)</Label><TurnRow id="take-moved" /></div>
    </div>
  ),
  play: async () => {
    await drawn();
    const wave = document.getElementById("take-moved-wave");
    for (let i = 0; i < 3; i++) wave?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
  },
};

/** Decision for the human: Play's role in the capsule. A tonal (the default: the soft accent fill, the role of an action
 *  repeated inside a dense card), B primary (the solid accent, as a voice note's play; one primary per region, and Settings
 *  has none), C ghost (the icon alone in the accent, as it was before T29, now without restyling the button). */
export const PlayOptions: Story = {
  name: "Play options",
  render: () => (
    <div className="catalogue-stack">
      <div><Label>A · tonal (default)</Label><TurnRow id="take-play-tonal" play="tonal" /></div>
      <div><Label>B · primary</Label><TurnRow id="take-play-primary" play="primary" /></div>
      <div><Label>C · ghost</Label><TurnRow id="take-play-ghost" play="ghost" /></div>
      <div><Label>A · tonal, transcription</Label><SttRow id="take-play-stt" /></div>
    </div>
  ),
};

/** The full take (not inline: a block of its own), with its title and its marks in words under the capsule. No try draws it
 *  today; both draw the inline one. */
export const Full: Story = {
  render: () => (
    <div className="turn-try turn-try-card">
      <TryTake take={TAKE} id="take-full" t={translator()} />
    </div>
  ),
};
