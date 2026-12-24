import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { StageFrame, desktopDevice, voiceType } from "../avatar/creature/stage-frame";
import { useMedia } from "../../state/call-layout";
import { CAPTIONS_SIZE_SCALE, useCaptionsOptions } from "../../state/captions";
import "./stage-voice.css";

/* Where what is said stands: the captions are the stage's (CallStage: AgentBubbles, PersonTurn), how each is drawn is StageCaptions'
 * and stage-voice.css's.
 *
 * On the stage they have a row of their own under the creature's tile (PageCaptions): nothing said reaches the tile, so the
 * creature is framed as if nothing were ever said and never moves for a turn (decided 2026-12-22), and the row keeps its height
 * whatever it holds. Its type follows the stage's size by the stylesheet alone (container units), scaled by the person's size
 * (state/captions.ts: small, medium, large).
 *
 * StageVoice is the tile's layer: it measures the tile and asks the creature drawn in it for its framing (creature/stage-frame.ts). */

/** The stage's framing channel, one per tile: the stage asks, the creature drawn in it answers. */
export function useStageFrame(): StageFrame {
  const [frame] = useState(() => new StageFrame());
  return frame;
}

/** The desktop floating card's captions, docked under its creature (CallCard AvatarCard): the stage's type at its floor (a card is a
 *  tile smaller than any stage: 18px the agent's, 16px the person's), scaled by the person's size as the stage's is; the custom
 *  properties the cards read. */
export function useDockedCaptionsType(): CSSProperties {
  const { size } = useCaptionsOptions();
  const type = voiceType(0, 0), scale = CAPTIONS_SIZE_SCALE[size];
  // (its lines on whole pixels)
  return { "--fsA": `${type.agent * scale}px`, "--lhA": `${Math.round(type.agentLine * scale)}px`, "--fsP": `${type.person * scale}px`, "--lhP": `${Math.round(type.personLine * scale)}px` } as CSSProperties;
}

/** The stage's captions' row, under the creature's tile: what is said, ink on the page, two lines tall at the person's size whether or
 *  not anything is (stage-voice.css .stage-captions). What else it is given (the agent's harness and model) shows while nothing is. */
export function PageCaptions({ children }: { children: ReactNode }) {
  const { size } = useCaptionsOptions();
  // Their face, both its files (a letter of each), fetched once the stage is painted: there for the first words, and nothing the page
  // waits on.
  useEffect(() => { void document.fonts?.load?.('500 1em "DM Sans"', "aż"); }, []);
  return <div className="stage-captions" data-look="page" data-turn-place style={{ "--captions-scale": CAPTIONS_SIZE_SCALE[size] } as CSSProperties}>{children}</div>;
}

/** The tile's layer: it asks the creature for its framing, as if nothing were ever said. `handset`: a phone, however it is held: what the
 *  creature is drawn with keeps a phone's fill rate. */
export function StageVoice({ frame, handset, onGround }: { frame: StageFrame; handset: boolean;
  /** Where the creature's feet stand once a framing change settles, a share of the tile's height (null: no creature drawn):
   *  the light its state casts is anchored there (StageFigure `ground`). */
  onGround?: (share: number | null) => void }) {
  const layer = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number; dx: number; dy: number; sh: number } | null>(null);

  // The tile's inner size, and where the creature's canvas sits in it (its scene may overhang the tile's border).
  useLayoutEffect(() => {
    const node = layer.current, tile = node?.parentElement;
    if (!node || !tile) return;
    let watched: Element | null = null;
    const read = () => {
      const w = tile.clientWidth, h = tile.clientHeight;
      if (!(w > 0 && h > 0)) return;
      const box = tile.getBoundingClientRect(), scene = tile.querySelector(".stage-agent canvas") ?? tile.querySelector(".stage-scene");
      // (the creature's canvas may be only the middle of the tile, and is laid out again when its crop changes: watched too)
      if (scene && scene !== watched && scene.matches(".stage-agent canvas")) { watched = scene; observer?.observe(scene); }
      const at = scene?.getBoundingClientRect();
      // (a phone's canvas shows only the creature's rows of the scene, from a share of its height: the framing's rows are the scene's,
      // so where the scene's top sits and its whole height are what is asked; creature/host.ts cropFor)
      const css = scene instanceof HTMLElement ? scene.style : null, rows = Number(css?.getPropertyValue("--crop-y")) || 1, from = Number(css?.getPropertyValue("--crop-top")) || 0;
      const sh = (at?.height || 0) / rows || h;
      const dx = at ? at.left - box.left - tile.clientLeft : 0, dy = at ? at.top - from * sh - box.top - tile.clientTop : 0;
      // Not scaled to the tile yet (its scale comes after this layer's first layout): read again once it is.
      if (at && Math.abs(sh - h) > 4) return;
      setSize((was) => was && was.w === w && was.h === h && Math.abs(was.dx - dx) < 0.01 && Math.abs(was.dy - dy) < 0.01 && Math.abs(was.sh - sh) < 0.01 ? was : { w, h, dx, dy, sh });
    };
    let observer: ResizeObserver | null = null;
    read();
    if (typeof ResizeObserver === "undefined") return;
    // The scene is scaled to the tile after this layer is laid out (useSceneScale keeps --k on the tile, which sizes the
    // scene): where the creature's canvas sits is read again whenever the tile or the scene changes size.
    observer = new ResizeObserver(read);
    observer.observe(tile);
    if (watched) observer.observe(watched);
    const scene = tile.querySelector(".stage-scene");
    if (scene) observer.observe(scene);
    const mounted = new MutationObserver(read);
    mounted.observe(tile, { attributes: true, attributeFilter: ["style"] });
    const later = requestAnimationFrame(read);
    return () => { observer?.disconnect(); mounted.disconnect(); cancelAnimationFrame(later); };
  }, []);

  // A desktop is a fine pointer, or the desktop app's own window (the tile's data-app): never a handset, in any orientation,
  // nor a touch screen too wide for the layout's phone rule. The framing says so (FrameAsk.desktop); the creature's pixels follow it.
  const fine = useMedia("(pointer: fine)");
  const anyCoarse = useMedia("(any-pointer: coarse)");
  useLayoutEffect(() => {
    const desktop = desktopDevice({ handset, finePointer: fine, anyCoarse, app: !!layer.current?.closest(".stage-tile[data-app]") });
    if (!size) return;
    // Framed as if nothing were ever said, whoever speaks, its whole tile the creature's (nothing is laid on it).
    frame.ask({ w: size.w, h: size.h, dx: size.dx, dy: size.dy, desktop, rest: true, cards: null, opener: null });
  }, [frame, size, handset, fine, anyCoarse]);

  const { solved, pending } = useSyncExternalStore(frame.subscribe, frame.snapshot);
  // Each framing change is said once, as it starts (FrameMotion): the light is told where the feet end. Nothing is written per frame.
  const ground = useRef(onGround);
  ground.current = onGround;
  useEffect(() => frame.watchMotion((m) => {
    // the light anchored where the feet will stand
    ground.current?.(m && size ? Math.round(((m.feet[m.feet.length - 1] - size.dy) / size.sh) * 1e4) / 1e4 : null);
  }), [frame, size]);

  return <div ref={layer} className="stage-voice" data-framed={solved && !pending ? "" : undefined} />;
}
