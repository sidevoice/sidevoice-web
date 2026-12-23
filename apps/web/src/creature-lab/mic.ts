import { mountMicHero, type MicHero } from "../features/avatar/creature/host";
import { micGreyed, type MicState } from "../features/avatar/creature/mic-hero-spec";

/* The creature lab's microphone hero (main.ts keeps the creature): the microphone permission hero on its own
 * (features/avatar/creature/mic-hero.ts). Hash key:
 *
 *   mic=prompt|requesting|granted|denied|missing   the microphone hero instead of the creature (112 px, moving unless
 *                             still=1); __lab.mic(state) changes its state (the transitions). */

const css = document.createElement("style");
css.textContent = `
  .mic { position: relative; width: 112px; height: 112px; background: #fff; }
  .mic canvas { width: 112px; height: 112px; display: block; }
  .mic[data-greyed] canvas { filter: saturate(.55); }`;
document.head.appendChild(css);

let mic: MicHero | null = null;

/** What the last render made, let go. */
export function disposeMic() {
  mic?.dispose(); mic = null;
}

const stillOf = (h: Record<string, string>) => h.still === "1" || matchMedia("(prefers-reduced-motion: reduce)").matches;

/** mic=<state>: the microphone hero alone, as the creator's microphone section drew it at 112 px. Whether it is shown. */
export function micLab(root: HTMLElement, h: Record<string, string>): boolean {
  if (!h.mic) return false;
  const box = document.createElement("div");
  box.className = "mic";
  const canvas = document.createElement("canvas");
  box.appendChild(canvas);
  root.appendChild(box);
  const grey = (state: MicState) => { if (micGreyed(state)) box.dataset.greyed = ""; else delete box.dataset.greyed; };
  grey(h.mic as MicState);
  mic = mountMicHero({ canvas, state: h.mic as MicState, moving: !stillOf(h) });
  (window as unknown as { __lab: unknown }).__lab = { canvas, mic: (state: MicState) => { grey(state); mic?.setState(state); }, ready: true };
  return true;
}
