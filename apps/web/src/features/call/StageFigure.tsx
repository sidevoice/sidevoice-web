import type { CSSProperties } from "react";
import { avatarFor } from "../avatar/avatar-spec";
import type { AvatarState, MouthLevel } from "../avatar/avatar-state";
import { avatarColor } from "../avatar/bicho-draw";
import { CharacterAvatar } from "../avatar/CharacterAvatar";
import type { StageFrame } from "../avatar/creature/stage-frame";
import { StageBackdrop, type PosterWords } from "../avatar/StageScene";
import { SCENE_GROUND } from "../avatar/scene/stage-paint";
import "./call-view.css";

/* The agent on the stage, framed: the scene its creature rolls (StageBackdrop), the light its state casts round it, and the
 * creature standing on the scene's ground (CharacterAvatar). The creature's drawing, its parts and its acts are the creature's
 * own (features/avatar/creature/); this is only how the stage presents it. Offline, the wanted poster hangs in its place
 * (StageBackdrop) and there is no light.
 *
 * The light (call-view.css .stage-halo): a glow behind the figure rising from where its feet stand and a pool of it on the
 * ground under them, in the state's own colour (the agent-state tokens: speaking's blue, listening's green, working's violet;
 * at rest the creature's own colour, quieter). It is anchored at the feet the stage's framing reports (`ground`, the backdrop's
 * ground line), not at the figure's box, so it stays under the creature as the framing steps it back for a card. It fades
 * from one state's colour to the next; it never loops (the stage holds still between turns: web#272). */

/** The light each state casts: the agent-state tokens; none while offline (the poster stands in for the creature). */
export function stageGlow(mood: AvatarState["mood"]): "speaking" | "listening" | "working" | "rest" | undefined {
  if (mood === "speaking" || mood === "listening" || mood === "working") return mood;
  return mood === "offline" ? undefined : "rest";
}

export function StageFigure({ seed, state, label, ground, poster, frame, live = true, mouthLevel, hearLevel }: {
  /** The conversation the creature is: it picks the creature, its colour and its scene. */
  seed: string;
  /** What the creature shows (avatar-state.ts): its mood picks the light. */
  state: AvatarState;
  /** Said for the figure (the agent and its state). */
  label?: string;
  /** Where its feet stand, a share of the scene's height, once the stage's framing settles (StageVoice onGround); the
   *  scene's ground line until then. */
  ground?: number;
  /** Offline: the wanted poster's words, in the interface's language. */
  poster?: { words: PosterWords; language: string };
  /** The stage's framing channel (the voice text asks for room under the creature, StageVoice). */
  frame?: StageFrame;
  /** It moves where the GPU moves the page's drawings (the room's stage, the catalogue's); false holds it in its key pose. */
  live?: boolean;
  mouthLevel?: MouthLevel;
  hearLevel?: MouthLevel;
}) {
  const spec = avatarFor(seed);
  const tone = avatarColor(spec);
  const offline = state.mood === "offline";
  const feet = offline ? undefined : ground;
  return (
    <div className="stage-canvas" data-glow={stageGlow(state.mood)}>
      <div className="stage-scene" style={{ "--feet": feet ?? SCENE_GROUND } as CSSProperties}>
        <StageBackdrop seed={seed} tone={tone} live={live} feet={feet} poster={offline ? poster : undefined} />
        <span className="stage-halo" aria-hidden="true" />
        <CharacterAvatar className="stage-agent" spec={spec} state={state} size="stage" scene live={live} frame={frame}
          mouth="playback" mouthLevel={mouthLevel} hearLevel={hearLevel} label={label} />
      </div>
    </div>
  );
}
