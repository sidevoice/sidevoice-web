import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { StageFrame, desktopDevice, voiceType, type FrameCards } from "../avatar/creature/stage-frame";
import { useMedia } from "../../state/call-layout";
import { TurnPill } from "../conversation/TurnPill";
import { CAPTIONS_SIZE_SCALE, useCaptionsOptions } from "../../state/captions";
import "./stage-voice.css";

/* What is said on the stage: the cards are the stage's (CallStage: AgentCards, PersonTurn's card look); this is their layer. It sizes
 * their type by the tile (and by the person's size, state/captions.ts: small, medium, large, a scale of the type the tile gives, lines
 * on whole pixels) and says what they wear (StageCaptions), for stage-voice.css.
 *
 * The room's stage wears the lower third (decided 2026-12-03; the layer says `data-look="lower-third"`): one dark box at the stage's
 * foot for both speakers, painted over the stage, over the creature where they meet. It never touches the creature's framing: the
 * stage is framed as if nothing were ever said (a desktop at rest; a phone's one framing with no card under it), so the creature
 * neither steps back for a turn nor waits for one, and nothing is measured or held for it.
 *
 * `plain` (the desktop card's picture of the stage) keeps today's white cards at the tile's own size, laid under the creature as the
 * design reference lays them (T21–T24, T28, T33, T36, T43), never over it: each card measured at its largest, the stage's framing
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

/** The desktop floating card's captions, the room's lower third docked under its creature (CallCard AvatarCard): the stage's own type at
 *  its floor (a card is a tile smaller than any stage: 18px the agent's, 16px the person's), scaled by the person's size as the
 *  stage's is; the custom properties the cards read. */
export function useDockedCaptionsType(): CSSProperties {
  const { size } = useCaptionsOptions();
  const type = captionsType(0, 0, CAPTIONS_SIZE_SCALE[size]);
  return { "--fsA": `${type.agent}px`, "--lhA": `${type.agentLine}px`, "--fsP": `${type.person}px`, "--lhP": `${type.personLine}px` } as CSSProperties;
}

/** Text that measures as three lines of a card at its widest: never shown (visibility hidden), so never read. */
const FILL = Array.from({ length: 90 }, () => "mmmm").join(" ");

/** The layer: `turn`, whose turn the agent's state says it is (null between turns: a desktop then keeps its framing while no
 *  card shows), `phone` for the phone's framing (one for all states). */
export function StageVoice({ frame, turn, phone, onGround, plain = false, children }: { frame: StageFrame; turn: "listening" | "speaking" | null; phone: boolean;
  /** Today's look at the tile's own size whatever the page's captions options say (the desktop card's picture of the stage). */
  plain?: boolean;
  /** Where the creature's feet stand once a framing change settles, a share of the scene's height (null: no creature drawn):
   *  the stage's backdrop paints its ground line there (StageBackdrop `feet`). */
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

  // The person's caption size, a scale of the tile's type (medium: the tile's own), and the look the cards wear: the room's stage the
  // lower third, at the stage's foot, painted over the scene; the desktop card's picture of the stage, today's cards under the creature.
  const options = useCaptionsOptions();
  const scale = plain ? 1 : CAPTIONS_SIZE_SCALE[options.size];
  // The lower third never moves the creature (operator 2026-12-03): no room made for it, no stepping back for a turn, no framing of
  // its own; its box is painted over the stage, over the creature where they meet, while someone speaks.
  const lowerThird = !plain;
  const type = size ? captionsType(size.w, size.h, scale) : null;
  // A phone's rules are for its portrait tile; turned on its side (a short, wide tile), the desktop's: the phone's room for
  // the name over the creature and for its widest card would leave the creature no room (the reference has no landscape
  // phone: PR "Decisions").
  // (what the device is does not turn with it: a phone on its side still has a phone's fill rate: `handset`)
  const handset = phone;
  phone = phone && !!size && size.h >= size.w;
  // A desktop is a fine pointer, or the desktop app's own window (the tile's data-app): never a handset, in any orientation,
  // nor a touch screen too wide for the layout's phone rule. The framing says so (FrameAsk.desktop); the creature's pixels follow it.
  const fine = useMedia("(pointer: fine)");
  const anyCoarse = useMedia("(any-pointer: coarse)");
  // Today's cards (the desktop card's picture): each at its largest (the agent's: always three lines; the person's pill; what was sent,
  // three lines), measured on the tile with its type, again once the stage's face (DM Sans) has loaded (measured in a fallback face, the framing left
  // too little room and a card could sit on the creature: T33).
  const [fonts, setFonts] = useState(0);
  useEffect(() => {
    if (lowerThird) return;
    let gone = false;
    void document.fonts?.load?.('450 16px "DM Sans"').then(() => { if (!gone) setFonts((n) => n + 1); }, () => {});
    return () => { gone = true; };
  }, [lowerThird]);
  useLayoutEffect(() => {
    const node = layer.current, A = agent.current, P = pill.current, S = sent.current;
    if (!node || !A || !P || !S || !size) return;
    const box = node.getBoundingClientRect(), r = A.getBoundingClientRect();
    const next = { below: Math.max(A.offsetHeight, P.offsetHeight, S.offsetHeight), above: 0, xa: r.left - box.left, xb: r.right - box.left, sent: S.offsetHeight, agent: A.offsetHeight, pill: P.offsetHeight };
    setCards((was) => was && was.below === next.below && was.sent === next.sent && was.agent === next.agent && was.pill === next.pill && was.above === next.above && Math.abs(was.xa - next.xa) < 0.01 && Math.abs(was.xb - next.xb) < 0.01 ? was : next);
  }, [size, fonts, phone, scale]);

  // Whether a card is on the stage (today's cards): the framing steps back for it, whatever the agent is doing (a reply lingering after
  // its voice, what the person sent while the agent works).
  useLayoutEffect(() => {
    const node = layer.current;
    if (!node || lowerThird) return;
    const read = () => setUp(!!node.querySelector(":scope > .vcap:not(.meas)"));
    read();
    const observer = new MutationObserver(read);
    observer.observe(node, { childList: true });
    return () => observer.disconnect();
  }, [lowerThird]);

  const rest = !turn && !up;
  useLayoutEffect(() => {
    const desktop = desktopDevice({ handset, finePointer: fine, anyCoarse, app: !!layer.current?.closest(".stage-tile[data-app]") });
    if (!size) return;
    // The lower third: framed as if nothing were ever said, whoever speaks (a desktop at rest; a phone's one framing, no card under it).
    if (lowerThird) frame.ask({ w: size.w, h: size.h, dx: size.dx, dy: size.dy, phone, desktop, rest: true,
      cards: phone ? { below: 0, above: 0, xa: 0, xb: size.w } : null, opener: null });
    else frame.ask({ w: size.w, h: size.h, dx: size.dx, dy: size.dy, phone, desktop, rest, cards: cards && { below: cards.below, above: cards.above, xa: cards.xa, xb: cards.xb }, opener: turn });
  }, [frame, size, phone, handset, fine, anyCoarse, rest, cards, turn, lowerThird]);

  const { solved, pending } = useSyncExternalStore(frame.subscribe, frame.snapshot);
  // Under the creature, a gap below its lowest drawn row, and nowhere else: a card that cannot be there and inside the tile
  // too (the largest in a tile as short as a phone on its side) is held, unseen (data-hold below), never moved up onto the
  // creature to fit. (Clamped to the largest card, the shared place of the agent's card and the person's pill rose onto the
  // creature as soon as the three-line agent's card could not fit, though the pill itself would.)
  // Until the creature is drawn and framed (its host loading, or a browser that cannot draw it), at the cards' floor.
  const floor = size && cards ? size.h - (phone ? 58 : 10) - cards.below : null;
  const top = size && cards ? Math.max(0, solved ? solved.below : floor!) : null;
  const topAny = size && cards ? Math.max(0, Math.min(solved ? solved.belowAny : floor!, size.h - cards.sent - 2)) : null;
  // No card over the creature while it eases back for one (or before its framing is solved), nor out of the tile. Each
  // framing change is said once, as it starts, with how the creature's lowest row will move (FrameMotion): the cards'
  // layer plays it as one composited animation, kept a gap under the creature (no card ever moves up onto it), and a card
  // that cannot be both under it and inside the tile yet (a reply's three lines while the creature still stands close, at
  // rest) is held, unseen and its pop-in not started, until it can (data-hold, released on a timer). Nothing is written
  // per frame; the backdrop's ground line is told where the feet end (onGround).
  const place = useRef({ h: 0, heights: { agent: 0, pill: 0, sent: 0 }, lowerThird: false });
  const ground = useRef(onGround);
  ground.current = onGround;
  place.current = { h: size?.h ?? 0, heights: { agent: cards?.agent ?? 0, pill: cards?.pill ?? 0, sent: cards?.sent ?? 0 }, lowerThird };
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
      const { h, heights, lowerThird } = place.current, top = Math.max(0, m.floor[m.floor.length - 1]), sh = size?.sh || h, dy = size?.dy ?? 0;
      // the backdrop's ground line where the feet will stand (its canvas is painted once, there: the ground reaches the
      // tile's foot, as the reference's backdrops do with the feet it is given)
      ground.current?.(Math.round(((m.feet[m.feet.length - 1] - dy) / sh) * 1e4) / 1e4);
      // (the lower third's boxes stand at the stage's foot over the scene: nothing follows the creature, nothing waits for it)
      if (lowerThird) { node.removeAttribute("data-hold"); return; }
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
    <div ref={layer} className="stage-voice" data-phone={phone || undefined} data-look={lowerThird ? "lower-third" : undefined} data-framed={solved && !pending ? "" : undefined} style={style}>
      {!lowerThird && <>
        <div ref={agent} className="vcap card agent meas" aria-hidden="true"><span className="paged-text"><span className="paged-text-run">{FILL}</span></span></div>
        <TurnPill ref={pill} className="vcap card person pill meas" size="stage" phase="listening" frozen aria-hidden="true" action={<span className="turn-cancel-space" />} />
        <div ref={sent} className="vcap card person sent meas" aria-hidden="true"><span className="vcap-said"><span>{FILL}</span></span></div>
      </>}
      {children}
    </div>
  );
}
