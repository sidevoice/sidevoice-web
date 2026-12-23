import type { CSSProperties } from "react";
import { avatarFor } from "../avatar/avatar-spec";
import type { AvatarState, MouthLevel } from "../avatar/avatar-state";
import { CharacterAvatar } from "../avatar/CharacterAvatar";
import type { StageFrame } from "../avatar/creature/stage-frame";
import { SCENE_GROUND } from "../avatar/StageScene";
import { WantedPoster, type PosterWords } from "../avatar/WantedPoster";
import "./call-view.css";

/* The agent on the stage, framed: the creature standing on the plain page (CharacterAvatar) in the light its state casts. Nothing
 * stands behind it: no scene, no card, no frame (decided 2026-12-22). The creature's drawing, its parts and its acts are the
 * creature's own (features/avatar/creature/); this is only how the stage presents it. Offline, the wanted poster stands in its
 * place (WantedPoster) and there is no light.
 *
 * The light (call-view.css .stage-light): a glow round the figure rising from where its feet stand and a pool of it under them, in
 * the state's own colour (the agent-state tokens: speaking's blue, listening's green, working's violet; at rest the creature's
 * own colour, quieter). It is anchored at the feet the stage's framing reports (`ground`), not at the figure's box, so it stays
 * under the creature wherever the framing stands it. One still light per state, crossfaded by opacity as the state changes; it
 * never loops (the stage holds still between turns: web#272). */

/** The lights the stage has, one per state that casts one: the agent-state tokens, and the creature's own colour at rest. */
const LIGHTS = ["rest", "speaking", "listening", "working"] as const;

/** The light each state casts; none while offline (the poster stands in for the creature). */
export function stageGlow(mood: AvatarState["mood"]): (typeof LIGHTS)[number] | undefined {
  if (mood === "speaking" || mood === "listening" || mood === "working") return mood;
  return mood === "offline" ? undefined : "rest";
}

export function StageFigure({ seed, state, label, ground, poster, frame, live = true, mouthLevel, hearLevel }: {
  /** The conversation the creature is: it picks the creature and its colour. */
  seed: string;
  /** What the creature shows (avatar-state.ts): its mood picks the light. */
  state: AvatarState;
  /** Said for the figure (the agent and its state). */
  label?: string;
  /** Where its feet stand, a share of the stage's height, once its framing settles (StageVoice onGround); the frame's
   *  ground line until then. */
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
  const offline = state.mood === "offline";
  const feet = offline ? undefined : ground;
  return (
    <div className="stage-canvas" data-glow={stageGlow(state.mood)}>
      <div className="stage-scene" style={{ "--feet": feet ?? SCENE_GROUND } as CSSProperties}>
        <span className="stage-light" aria-hidden="true">{LIGHTS.map((light) => <span key={light} data-light={light} />)}</span>
        {offline && poster && <span className="stage-wanted"><WantedPoster seed={seed} words={poster.words} language={poster.language} /></span>}
        <CharacterAvatar className="stage-agent" spec={spec} state={state} size="stage" scene live={live} frame={frame}
          mouth="playback" mouthLevel={mouthLevel} hearLevel={hearLevel} label={label} />
      </div>
    </div>
  );
}
