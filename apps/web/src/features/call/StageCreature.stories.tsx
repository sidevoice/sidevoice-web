import type { Meta, StoryObj } from "@storybook/react-vite";
import type { CSSProperties } from "react";
import { StageFigure } from "./StageFigure";
import { moodText } from "./conversation-state";
import { avatarFor, avatarTone, type AvatarMood } from "../avatar/avatar-spec";
import { stillAvatar, type MouthLevel } from "../avatar/avatar-state";
import { avatarColor } from "../avatar/bicho-draw";
import { useSceneScale, type PosterWords } from "../avatar/StageScene";
import { translator, uiLanguage } from "../../i18n/translator";
import "./call-view.css";

/* The agent on the call's stage: the conversation's creature on the scene it rolls, framed by the tile — its edge and the low
 * shadow it sits on, the speaking ring, and the light its state casts (a glow rising behind it from where its feet stand and a
 * pool of it on the ground: speaking's blue, listening's green, working's violet, the creature's own colour at rest; offline the
 * wanted poster hangs in its place and there is none). The creature itself — its drawing, its parts, what it acts out — is its own
 * (features/avatar/creature/); these are the states the stage already gives it, drawn by the stage's own StageFigure in a 16:9 tile,
 * without the name, the badge or the captions (Product/Call/CallStage has the whole stage; Product/Call/Lower third captions the captions).
 * The creature moves where the GPU moves it (the Motion switch holds it still), and is drawn where WebGL is available; elsewhere
 * its fallback stands in. */

const THREAD = "fp-nuc|t-web";
/** Other conversations, for other creatures on other scenes. */
const OTHERS = ["fp-nuc|t-release", "fp-nuc|t-docs", "fp-laptop|t-landing"];

/** A voice for its mouth, or the one it hears: a level that rises and falls as speech does. */
const voice: MouthLevel = (paint) => {
  const timer = window.setInterval(() => paint(0.2 + 0.65 * Math.abs(Math.sin(performance.now() / 130)) * (0.6 + 0.4 * Math.sin(performance.now() / 610))), 50);
  return () => { window.clearInterval(timer); paint(0); };
};

/** One stage tile, `width` wide at 16:9, with the creature of `seed` in `mood`. */
function Tile({ mood, seed = THREAD, width = 640 }: { mood: AvatarMood; seed?: string; width?: number }) {
  const t = translator();
  const sceneRef = useSceneScale();
  const tone = avatarColor(avatarFor(seed));
  const words: PosterWords = { title: t("stage.poster.title"), status: t("stage.poster.status"), fine: [t("stage.poster.fine1"), t("stage.poster.fine2"), t("stage.poster.fine3")] };
  const poster = { words, language: uiLanguage() };
  return (
    <div ref={sceneRef} className="stage-slot" style={{ width, height: Math.round(width * 9 / 16), flex: "none" }}>
      <div className="stage-tile" data-mood={mood} style={avatarTone(tone) as CSSProperties}>
        <StageFigure seed={seed} state={stillAvatar(mood)} poster={poster} label={t("stage.agentState", { title: "sidevoice-web", state: moodText(mood, t) })}
          mouthLevel={mood === "speaking" ? voice : undefined} hearLevel={mood === "listening" ? voice : undefined} />
      </div>
    </div>
  );
}

const Caption = ({ children }: { children: string }) => <span style={{ font: "var(--sv-font-sm) var(--sv-font-sans)", color: "var(--sv-text-muted)" }}>{children}</span>;

const meta = {
  title: "Product/Call/Stage creature",
  component: StageFigure,
  tags: ["!autodocs"],
  parameters: { layout: "padded", catalogue: { width: 660 } },
  args: { seed: THREAD, state: stillAvatar("idle") },
} satisfies Meta<typeof StageFigure>;
export default meta;
type Story = StoryObj<typeof meta>;

/** At rest, between turns: the creature in its quiet pose, a soft light of its own colour behind it. */
export const AtRest: Story = { render: () => <Tile mood="idle" /> };

/** Listening while you speak: it startles into listening and follows your voice; the light turns listening's green. */
export const Listening: Story = { render: () => <Tile mood="listening" /> };

/** Speaking: its mouth follows its voice; speaking's blue rings the tile and lights it from behind. */
export const Speaking: Story = { render: () => <Tile mood="speaking" /> };

/** Working on your turn: what it does while it works, the light working's violet. */
export const Working: Story = { render: () => <Tile mood="working" /> };

/** The room can't reach the agent: the wanted poster hangs in its place, in the interface's language, and no light. */
export const Unreachable: Story = { render: () => <Tile mood="offline" /> };

const STATES: AvatarMood[] = ["idle", "listening", "speaking", "working", "offline"];

/** Every state it has on the stage, side by side, at a smaller tile: the light is the one thing the framing changes by state. */
export const AllStates: Story = {
  parameters: { catalogue: { width: 760 } },
  render: () => <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 360px)", gap: 16 }}>
    {STATES.map((mood) => <div key={mood} style={{ display: "grid", gap: 6 }}>
      <Caption>{moodText(mood, translator())}</Caption>
      <Tile mood={mood} width={360} />
    </div>)}
  </div>,
};

/** Other conversations: each its own creature on the scene it rolls, the light in its own colour at rest. */
export const OtherCreatures: Story = {
  parameters: { catalogue: { width: 760 } },
  render: () => <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 360px)", gap: 16 }}>
    {OTHERS.map((seed) => <Tile key={seed} mood="idle" seed={seed} width={360} />)}
    <Tile mood="speaking" seed={OTHERS[0]} width={360} />
  </div>,
};
