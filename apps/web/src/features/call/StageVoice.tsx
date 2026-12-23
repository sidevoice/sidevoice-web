import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { StageFrame, desktopDevice, voiceType, type FrameCards } from "../avatar/creature/stage-frame";
import { useMedia } from "../../state/call-layout";
import { Bubble } from "../conversation/Bubble";
import { TurnPill } from "../conversation/TurnPill";
import { CAPTIONS_SIZE_SCALE, useCaptionsOptions } from "../../state/captions";
import "./stage-voice.css";

/* Where what is said stands: the captions are the stage's (CallStage: AgentBubbles, PersonTurn), how each is drawn is StageCaptions'
 * and stage-voice.css's.
 *
 * On the room's stage they have a row of their own under the creature's tile (PageCaptions): nothing said reaches the tile, so the
 * creature is framed as if nothing were ever said and never moves for a turn (decided 2026-12-22), and the row keeps its height
 * whatever it holds. Its type follows the stage's size by the stylesheet alone (container units), scaled by the person's size
 * (state/captions.ts: small, medium, large).
 *
 * The desktop card's picture of the stage (StageVoice `plain`) keeps the bubbles at the tile's own size, laid under the creature
 * as the design reference lays them (T21–T24, T28, T33, T36, T43), never over it: each card measured at its largest, the stage's framing
 * (creature/stage-frame.ts) asked for room for them, which the creature host solves on what it draws, and the cards placed where
 * that framing says, a gap under its lowest drawn row. */

/** The stage's framing channel, one per tile: the voice text asks, the creature drawn under it answers. */
export function useStageFrame(): StageFrame {
  const [frame] = useState(() => new StageFrame());
  return frame;
}

/** The captions' type on a tile `w` × `h` (the tile's own, voiceType), scaled by the person's size (state/captions.ts), lines on whole
 *  pixels. */
export function captionsType(w: number, h: number, scale: number) {
  const tile = voiceType(w, h);
  return { ...tile, agent: tile.agent * scale, person: tile.person * scale, agentLine: Math.round(tile.agentLine * scale), personLine: Math.round(tile.personLine * scale) };
}

/** The desktop floating card's captions, docked under its creature (CallCard AvatarCard): the stage's type at its floor (a card is a
 *  tile smaller than any stage: 18px the agent's, 16px the person's), scaled by the person's size as the stage's is; the custom
 *  properties the cards read. */
export function useDockedCaptionsType(): CSSProperties {
  const { size } = useCaptionsOptions();
  const type = captionsType(0, 0, CAPTIONS_SIZE_SCALE[size]);
  return { "--fsA": `${type.agent}px`, "--lhA": `${type.agentLine}px`, "--fsP": `${type.person}px`, "--lhP": `${type.personLine}px` } as CSSProperties;
}

/** Text that measures as three lines of a card at its widest: never shown (visibility hidden), so never read. */
const FILL = Array.from({ length: 90 }, () => "mmmm").join(" ");

/** The room's captions' row, under the creature's tile: what is said, ink on the page, two lines tall at the person's size whether or
 *  not anything is (stage-voice.css .stage-captions). What else it is given (the agent's harness and model) shows while nothing is. */
export function PageCaptions({ children }: { children: ReactNode }) {
  const { size } = useCaptionsOptions();
  // Their face, both its files (a letter of each), fetched once the stage is painted: there for the first words, and nothing the page
  // waits on.
  useEffect(() => { void document.fonts?.load?.('500 1em "DM Sans"', "aż"); }, []);
  return <div className="stage-captions" data-look="page" data-turn-place style={{ "--captions-scale": CAPTIONS_SIZE_SCALE[size] } as CSSProperties}>{children}</div>;
}

/** The tile's layer: it asks the creature for its framing and, on the desktop card's picture (`plain`), lays the cards under it.
 *  `turn`: whose turn the agent's state says it is (null between turns: the framing is kept while no card shows). `handset`: a phone,
 *  however it is held: what the creature is drawn with keeps a phone's fill rate. */
export function StageVoice({ frame, turn, handset, onGround, plain = false, children }: { frame: StageFrame; turn: "listening" | "speaking" | null; handset: boolean;
  /** The desktop card's picture of the stage: its cards, at the tile's own size whatever the page's captions options say. */
  plain?: boolean;
  /** Where the creature's feet stand once a framing change settles, a share of the tile's height (null: no creature drawn):
   *  the light its state casts is anchored there (StageFigure `ground`). */
  onGround?: (share: number | null) => void; children?: ReactNode }) {
  const layer = useRef<HTMLDivElement>(null);
  const agent = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLDivElement>(null);
  const sent = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number; dx: number; dy: number; sh: number } | null>(null);
  const [cards, setCards] = useState<(FrameCards & { sent: number; agent: number; pill: number }) | null>(null);
  const [up, setUp] = useState(false);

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

  // The room's captions stand apart from the tile: nothing here is measured, held or placed for them.
  const apart = !plain;
  const type = size && plain ? voiceType(size.w, size.h) : null;
  // A desktop is a fine pointer, or the desktop app's own window (the tile's data-app): never a handset, in any orientation,
  // nor a touch screen too wide for the layout's phone rule. The framing says so (FrameAsk.desktop); the creature's pixels follow it.
  const fine = useMedia("(pointer: fine)");
  const anyCoarse = useMedia("(any-pointer: coarse)");
  // Today's cards (the desktop card's picture): each at its largest (the agent's: always three lines; the person's pill; what was sent,
  // three lines), measured on the tile with its type, again once the stage's face (Inter, where the system has none of its own) has loaded (measured in a fallback face, the framing left
  // too little room and a card could sit on the creature: T33).
  const [fonts, setFonts] = useState(0);
  useEffect(() => {
    if (apart) return;
    // Whatever face the page fetches for its text, and none it does not need: a Mac draws its own and never loads Inter.
    const loaded = () => setFonts((n) => n + 1);
    document.fonts?.addEventListener?.("loadingdone", loaded);
    return () => document.fonts?.removeEventListener?.("loadingdone", loaded);
  }, [apart]);
  useLayoutEffect(() => {
    const node = layer.current, A = agent.current, P = pill.current, S = sent.current;
    if (!node || !A || !P || !S || !size) return;
    const box = node.getBoundingClientRect(), r = A.getBoundingClientRect();
    const next = { below: Math.max(A.offsetHeight, P.offsetHeight, S.offsetHeight), above: 0, xa: r.left - box.left, xb: r.right - box.left, sent: S.offsetHeight, agent: A.offsetHeight, pill: P.offsetHeight };
    setCards((was) => was && was.below === next.below && was.sent === next.sent && was.agent === next.agent && was.pill === next.pill && was.above === next.above && Math.abs(was.xa - next.xa) < 0.01 && Math.abs(was.xb - next.xb) < 0.01 ? was : next);
  }, [size, fonts]);

  // Whether a card is on the stage (today's cards): the framing steps back for it, whatever the agent is doing (a reply lingering after
  // its voice, what the person sent while the agent works).
  useLayoutEffect(() => {
    const node = layer.current;
    if (!node || apart) return;
    const read = () => setUp(!!node.querySelector(":scope > .vcap:not(.meas)"));
    read();
    const observer = new MutationObserver(read);
    observer.observe(node, { childList: true });
    return () => observer.disconnect();
  }, [apart]);

  const rest = !turn && !up;
  useLayoutEffect(() => {
    const desktop = desktopDevice({ handset, finePointer: fine, anyCoarse, app: !!layer.current?.closest(".stage-tile[data-app]") });
    if (!size) return;
    // The room's stage: framed as if nothing were ever said, whoever speaks, its whole tile the creature's (nothing is laid on it, so a
    // phone's needs no more room over or under it than a desktop's).
    if (apart) frame.ask({ w: size.w, h: size.h, dx: size.dx, dy: size.dy, desktop, rest: true, cards: null, opener: null });
    else frame.ask({ w: size.w, h: size.h, dx: size.dx, dy: size.dy, desktop, rest, cards: cards && { below: cards.below, above: cards.above, xa: cards.xa, xb: cards.xb }, opener: turn });
  }, [frame, size, handset, fine, anyCoarse, rest, cards, turn, apart]);

  const { solved, pending } = useSyncExternalStore(frame.subscribe, frame.snapshot);
  // Under the creature, a gap below its lowest drawn row, and nowhere else: a card that cannot be there and inside the tile
  // too (the largest in a tile as short as a phone on its side) is held, unseen (data-hold below), never moved up onto the
  // creature to fit. (Clamped to the largest card, the shared place of the agent's card and the person's pill rose onto the
  // creature as soon as the three-line agent's card could not fit, though the pill itself would.)
  // Until the creature is drawn and framed (its host loading, or a browser that cannot draw it), at the cards' floor.
  const floor = size && cards ? size.h - 10 - cards.below : null;
  const top = size && cards ? Math.max(0, solved ? solved.below : floor!) : null;
  const topAny = size && cards ? Math.max(0, Math.min(solved ? solved.belowAny : floor!, size.h - cards.sent - 2)) : null;
  // No card over the creature while it eases back for one (or before its framing is solved), nor out of the tile. Each
  // framing change is said once, as it starts, with how the creature's lowest row will move (FrameMotion): the cards'
  // layer plays it as one composited animation, kept a gap under the creature (no card ever moves up onto it), and a card
  // that cannot be both under it and inside the tile yet (a reply's three lines while the creature still stands close, at
  // rest) is held, unseen and its pop-in not started, until it can (data-hold, released on a timer). Nothing is written
  // per frame; the light is told where the feet end (onGround).
  const place = useRef({ h: 0, heights: { agent: 0, pill: 0, sent: 0 }, apart: false });
  const ground = useRef(onGround);
  ground.current = onGround;
  place.current = { h: size?.h ?? 0, heights: { agent: cards?.agent ?? 0, pill: cards?.pill ?? 0, sent: cards?.sent ?? 0 }, apart };
  useEffect(() => {
    const node = layer.current;
    if (!node) return;
    const playing: Animation[] = [];
    const timers: number[] = [];
    const stop = () => { for (const each of playing.splice(0)) each.cancel(); for (const t of timers.splice(0)) window.clearTimeout(t); };
    const off = frame.watchMotion((m) => {
      stop();
      if (!m) { node.removeAttribute("data-hold"); ground.current?.(null); return; }
      // The cards rest where the change settles (its last floor, which the answer then gives as the layer's top: the render that
      // writes it comes after this, so the render's own value is the last change's, never the one this plays).
      const { h, heights, apart } = place.current, top = Math.max(0, m.floor[m.floor.length - 1]), sh = size?.sh || h, dy = size?.dy ?? 0;
      // the light anchored where the feet will stand
      ground.current?.(Math.round(((m.feet[m.feet.length - 1] - dy) / sh) * 1e4) / 1e4);
      // (the room's captions stand apart: nothing follows the creature, nothing waits for it)
      if (apart) { node.removeAttribute("data-hold"); return; }
      // the cards a gap under the creature as it eases: how far below their place, step by step
      const below = m.floor.map((f) => Math.max(0, f - top));
      if (below.some((d) => d > 0.25)) {
        const keyframes = below.map((d) => ({ transform: `translateY(${d.toFixed(2)}px)` }));
        if (keyframes.length === 1) keyframes.push(keyframes[0]);
        const layerMoves = node.animate(keyframes, { duration: Math.max(1, (below.length - 1) * m.step), easing: "linear", fill: "none" });
        layerMoves.startTime = m.t0;
        playing.push(layerMoves);
      }
      // a card held until it fits under the creature and inside the tile
      const fitsAt = (height: number) => below.findIndex((d) => top + d + height <= h - 2 + 0.5);
      const kinds = (["agent", "pill", "sent"] as const).map((kind) => [kind, fitsAt(heights[kind])] as const);
      const held = () => kinds.filter(([, n]) => n < 0 || m.t0 + n * m.step > performance.now()).map(([kind]) => kind).join(" ");
      const apply = () => { const hold = held(); if (hold) node.setAttribute("data-hold", hold); else node.removeAttribute("data-hold"); };
      apply();
      for (const [, n] of kinds) if (n > 0) timers.push(window.setTimeout(apply, Math.max(0, m.t0 + n * m.step - performance.now()) + 1));
    });
    return () => { off(); stop(); };
  }, [frame, size]);

  const style = (type ? {
    "--vu": `${type.u}px`, "--fsA": `${type.agent}px`, "--lhA": `${type.agentLine}px`, "--fsP": `${type.person}px`, "--lhP": `${type.personLine}px`,
    "--voice-top": top == null ? undefined : `${top}px`, "--voice-top-sent": topAny == null ? undefined : `${topAny}px`,
  } : {}) as CSSProperties;
  return (
    <div ref={layer} className="stage-voice" data-turn-place data-framed={solved && !pending ? "" : undefined} style={style}>
      {!apart && <>
        <Bubble ref={agent} speaker="agent" className="vcap agent meas" aria-hidden="true"><span className="paged-text"><span className="paged-text-run">{FILL}</span></span></Bubble>
        <TurnPill ref={pill} className="vcap person pill meas" size="stage" phase="listening" frozen aria-hidden="true" action={<span className="turn-cancel-space" />} />
        <Bubble ref={sent} speaker="person" className="vcap person sent meas" aria-hidden="true"><span className="vcap-said">{FILL}</span></Bubble>
      </>}
      {children}
    </div>
  );
}
