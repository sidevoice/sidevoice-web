import { memo, useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type HTMLAttributes } from "react";
import { Tooltip } from "@sidevoice/ui/primitives";
import { translator } from "../../i18n/translator";
import { cn } from "@sidevoice/ui";
import "./voice-bars.css";

/* The voice drawn as bars: one component, four ways of drawing it (T20: there were five copies, each with its own sizes and
 * constants). Each variant keeps the render path its place needs; what they share (the column pitch, the brand mark's shape,
 * the fully rounded bar, reduced motion, the labels) is here, once.
 *   wave   the voice so far, scrolling right to left as it is spoken: the person's balloon, a settings try (was VoiceWaveform).
 *   mark   five bars in the brand mark's shape that follow the voice, blinking while it is transcribed: the person's pill
 *          (TurnPill), on the stage, in the transcript and on the floating card (was TurnPill's own bars).
 *   meter  five bars of the microphone's level now: the call bar's devices button, from `--mic-level` that the runtime writes on
 *          the page with no render (was MicWave), or the floating card's, from the last readings (was the card's own).
 *   take   a recording, drawn once, at the wave's pitch: a try's take (was TryTake's own SVG, re-declaring the wave's pitch).
 *
 * The wave: a row of bars that pulls the meter's analyser once per animation frame and sets their heights. React renders this
 * element once per phase, never per frame, and the runtime keeps owning the audio graph. Where there is no call (a voice try),
 * `level` is where the microphone's level comes from instead, 0 to 1, read the same way each frame. Its bars are DOM and move
 * only by transform (voice-bars.css `.voice-wave-bars`): one slot per column, each a fully rounded bar drawn by three composited
 * parts (two round ends and a middle) whose transforms are all that changes. The canvas this replaced was cleared and redrawn
 * every frame while there was sound, and WebKit rasterises a 2D canvas on the CPU, in its GPU process: about 38 % of a core with
 * the person speaking (desktop#149). */

const COLUMN_MS = 55; // one column of history per ~55 ms, so the scroll follows time and not the frame rate
/** In silence nothing is drawn, so the level is read on a timer this often (a column lasts `COLUMN_MS`) instead of on every frame:
 *  a frame asked for sixty times a second to draw nothing keeps the whole page rendering (desktop#149). */
const SILENT_POLL_MS = 50;
/** Below this level the microphone hears silence: the waveform waits instead of scrolling it in. */
const SILENCE = 0.04;
/** The wave's and a take's pitch: a column every 5 px, a bar 3 px wide, a silent column still a 2 px line, never a gap. */
export const VOICE_PITCH = { cell: 5, bar: 3, floor: 2 } as const;
const CELL: number = VOICE_PITCH.cell, BAR: number = VOICE_PITCH.bar, FLOOR: number = VOICE_PITCH.floor;

/** The person's balloon draws long rows of bars, as a voice note (2026-10-15); a settings try the fine ones its row is sized for.
 *  (The person's pill, wherever it shows, is the mark's five bars.) */
export function waveformBrush(node: HTMLElement): { pitch: number; width: number } {
  if (node.closest(".person-turns")) return { pitch: 6, width: 3 };
  return node.closest(".call-layout") ? { pitch: 8, width: 5 } : { pitch: CELL, width: BAR };
}

/** The three transforms that draw a bar `height` tall and `width` wide, `x` px from the right edge (negative: to its left),
 *  as the canvas drew it: a rounded rectangle whose corners never exceed half its height. Two round ends, of the bar's own
 *  width, and a middle, `middle` px long before it is scaled. Taller than wide, the ends sit apart on the vertical and the
 *  middle scales between them; shorter, the bar is a flat pill: the ends shrink to its height and slide apart sideways, and
 *  the middle (a rectangle of the width that is left) fills the gap. Written as inline transforms, not as custom properties
 *  that CSS works out: resolving those cost WebKit about five times the style time per column (desktop#149). */
export function barTransforms(height: number, width: number, middle: number, x: number): [top: string, bottom: string, middle: string] {
  const lift = Math.max(0, height - width) / 2;
  const slide = Math.max(0, width - height) / 2;
  const end = Math.min(1, height / width);
  const tall = height > width;
  const across = tall ? 1 : (width - height) / width;
  const along = (tall ? height - width : height) / middle;
  const n = (value: number) => Math.round(value * 1000) / 1000;
  return [
    `translate(${n(x - slide)}px,${n(-lift)}px) scale(${n(end)})`,
    `translate(${n(x + slide)}px,${n(lift)}px) scale(${n(end)})`,
    `translate(${n(x)}px,0) scale(${n(across)},${n(along)})`,
  ];
}

export type WaveformPhase = "listening" | "transcribing";

const LABELS = {
  listening: { aria: "wave.listening", title: "wave.listeningTitle" },
  transcribing: { aria: "wave.transcribing", title: "wave.transcribingTitle" },
} as const;

/** The same 60 dB window the call meter uses (`measureMic`), so bubble and meter agree on how loud this is. */
export function waveColumn(samples: Float32Array): number {
  if (!samples.length) return 0;
  let squares = 0;
  for (const sample of samples) squares += sample * sample;
  const rms = Math.sqrt(squares / samples.length);
  const db = 20 * Math.log10(Math.max(rms, 1e-6));
  return Math.max(0, Math.min(1, (db + 60) / 60));
}

function motionQuery(): MediaQueryList | null {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)") ?? null;
}

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => !!motionQuery()?.matches);
  useEffect(() => {
    const query = motionQuery();
    if (!query?.addEventListener) return;
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return reduced;
}

/** Whether the page holds its drawings still (`data-motion="still"` on the root: lib/motion.ts, or the catalogue's toolbar), read live,
 *  only where `watch`: the CSS of the bar's level reads the same attribute. */
function usePageHeldStill(watch: boolean): boolean {
  const subscribe = useCallback((changed: () => void) => {
    if (!watch || typeof MutationObserver === "undefined") return () => {};
    const observer = new MutationObserver(changed);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-motion"] });
    return () => observer.disconnect();
  }, [watch]);
  return useSyncExternalStore(subscribe, () => watch && document.documentElement.getAttribute("data-motion") === "still", () => false);
}

type WaveProps = {
  phase: WaveformPhase;
  /** The microphone's level now, 0 to 1 (a voice try); by default the call's own. */
  level?: () => number;
  /** Whether the bars are a live region of their own (the default). A caller that announces the turn itself (TurnAnnouncer)
   *  passes false: the bars keep their label (an image's) and are no longer live. */
  announce?: boolean;
};

function Wave({ phase, level, announce = true }: WaveProps) {
  const reduced = usePrefersReducedMotion();
  const bars = useRef<HTMLSpanElement>(null);
  const columns = useRef<number[]>([]);
  // Sets the bars to the columns as they stand: made by the bars' effect, called by the tick.
  const paint = useRef<() => void>(() => {});
  // Read at each frame: a new function on a render changes nothing drawn.
  const ownLevel = useRef(level);
  ownLevel.current = level;

  // One slot per column that fits, the newest at the right. A bar is written only when its height changed: a new column
  // shifts the history by one, which touches the bars whose column differs; between columns only the newest moves.
  useEffect(() => {
    const node = bars.current;
    if (!node) return;
    const brush = waveformBrush(node);
    // A slot's parts: its two ends and its middle.
    const slots: HTMLElement[][] = [];
    const drawn: number[] = [];
    let span = FLOOR;
    let middle = 1;
    node.style.setProperty("--w", String(brush.width));

    const size = () => {
      // Its layout size, not its box on screen: a balloon popping in (scaled) must not make the bars smaller for good.
      const box = node.getBoundingClientRect();
      const width = Math.max(1, Math.round(node.clientWidth || box.width || 0));
      const height = Math.max(1, Math.round(node.clientHeight || box.height || 0));
      const capacity = Math.max(1, Math.floor(width / brush.pitch));
      span = Math.max(FLOOR, height - 2);
      // The middle's own length at its tallest (a bar's span less its two round ends): it scales from there.
      const longest = Math.max(1, span - brush.width);
      if (longest !== middle) { middle = longest; node.style.setProperty("--mid", String(middle)); drawn.fill(NaN); }
      while (slots.length > capacity) { slots.pop()!.forEach((part) => part.remove()); drawn.pop(); }
      while (slots.length < capacity) {
        // The ends are <i>, the middle a <u>.
        const parts = [document.createElement("i"), document.createElement("i"), document.createElement("u")];
        node.append(...parts);
        slots.push(parts);
        drawn.push(NaN);
      }
    };

    paint.current = () => {
      const values = columns.current;
      while (values.length > slots.length) values.shift();
      for (let slot = 0; slot < slots.length; slot += 1) {
        const value = values[values.length - 1 - slot] ?? 0;
        // Hundredths of a pixel, finer than any screen shows, so a column that did not change is not written.
        const bar = Math.round(Math.max(FLOOR, value * span) * 100) / 100;
        if (bar === drawn[slot]) continue;
        drawn[slot] = bar;
        // The slot's place is a fixed distance from the right edge, where the bars are anchored (voice-bars.css).
        const moves = barTransforms(bar, brush.width, middle, -slot * brush.pitch);
        slots[slot].forEach((part, index) => part.style.setProperty("transform", moves[index]));
      }
    };

    const observer = new ResizeObserver(() => { size(); paint.current(); });
    observer.observe(node);
    size();
    paint.current();
    return () => { observer.disconnect(); paint.current = () => {}; node.replaceChildren(); };
  }, [reduced]);

  useEffect(() => {
    const node = bars.current;
    // Transcribing keeps the last frame: nothing is read, nothing is scheduled, the pulse is CSS.
    if (!node || reduced || phase !== "listening") return;
    let frame = 0;
    let timer = 0;
    let lastColumn = 0;

    const tick = () => {
      frame = 0;
      timer = 0;
      // The level now, as the meter measures it (0 to 1): the call's, or the try's own. Only a host without it falls back to
      // the analyser's history, which, averaged, barely moves.
      const own = ownLevel.current ?? window.sidevoiceAudio?.level?.bind(window.sidevoiceAudio);
      const samples = own ? null : window.sidevoiceAudio?.readWaveform() ?? null;
      const value = own ? Math.max(0, Math.min(1, own() || 0)) : samples ? waveColumn(samples) : 0;
      const values = columns.current;
      const now = performance.now();
      // Silence adds no column: what was said holds its shape through the pauses and the wait for the end of turn, so
      // the turn closes on the voice's own shape, frozen there while it is transcribed (operator, 2026-10-15).
      if (value < SILENCE && values.length) { lastColumn = now; timer = window.setTimeout(tick, SILENT_POLL_MS); return; }
      if (!values.length || now - lastColumn >= COLUMN_MS) { values.push(value); lastColumn = now; }
      // Between columns the newest one keeps the loudest instant it covers, so a peak is never skipped.
      else values[values.length - 1] = Math.max(values[values.length - 1], value);
      paint.current();
      frame = requestAnimationFrame(tick);
    };
    // Only while it can be seen: a waveform mounted out of sight (a Settings or setup page not shown, a hidden tab) reads
    // and schedules nothing. A loop of frames that never stops keeps the page rendering every frame (desktop#149).
    let shown = typeof IntersectionObserver === "undefined";
    const start = () => { if (!frame && !timer && shown && !document.hidden) { lastColumn = performance.now(); frame = requestAnimationFrame(tick); } };
    const stop = () => { if (frame) { cancelAnimationFrame(frame); frame = 0; } if (timer) { clearTimeout(timer); timer = 0; } };
    const visibility = () => { if (document.hidden) stop(); else start(); };
    document.addEventListener("visibilitychange", visibility);
    const sight = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver((entries) => {
      shown = entries[entries.length - 1].isIntersecting;
      if (shown) start(); else stop();
    });
    sight?.observe(node);
    start();
    return () => { stop(); sight?.disconnect(); document.removeEventListener("visibilitychange", visibility); };
  }, [phase, reduced]);

  const t = translator();
  const label = { aria: t(LABELS[phase].aria), title: t(LABELS[phase].title) };
  const role = announce ? "status" : "img";
  // Its state in words in a tooltip (Listening…), the one the app draws.
  if (reduced) return <Tooltip content={label.title}><span className="voice-bars" data-phase={phase} role={role} aria-label={label.aria}><i /><i /><i /><i /><i /></span></Tooltip>;
  return <Tooltip content={label.title}><span className="voice-wave" data-phase={phase} role={role} aria-label={label.aria}><span ref={bars} className="voice-wave-bars" aria-hidden="true" /></span></Tooltip>;
}

/* ----- mark: five bars always, in the brand mark's shape at rest (6 : 12 : 21 : 12 : 6 on a 24 grid, SidevoiceMark). While the
 * person speaks they follow the microphone, each bar its own reading, scrolling right to left as the wave does; while it is
 * transcribed they blink, a gentle wave across the five (no word: a screen reader is told by the one TurnAnnouncer, and the bars
 * are an image). A device that asks for less motion sees them still, at the shape, dimmer (`brighten`: brightening with the voice
 * instead, the five together, where they are the one place the level shows: lib/level-display.ts "turn"). They move only by
 * transform and opacity. */

/** The bars' heights as a share of the tallest: the brand mark's. */
export const VOICE_MARK_SHAPE = [6, 12, 21, 12, 6].map((height) => height / 21);
/** How much of its shape a bar keeps where there is no reading to show (before the voice, and through silence): near the mark's. */
const REST = 0.45;
/** The least a bar shows for a reading: the same for every bar, so the pill never collapses and quiet speech is not the mark. */
const READING_FLOOR = 0.15;
/** One column of history per tick, as the wave (~55 ms): the bars scroll with time, newest at the right. */
const TICK_MS = 55;

/** The five bars' vertical scales for the readings so far (`columns`, oldest first), as the wave draws them: each bar is its own
 *  reading, the newest at the right, the others the ones before it, so a voice scrolls through the five. A bar with no reading
 *  yet rests at `REST` of its place in the mark's shape; a reading is the bar's height, 0 to 1. */
export function markBarScales(columns: readonly number[]): number[] {
  const shown = columns.slice(-VOICE_MARK_SHAPE.length);
  const first = VOICE_MARK_SHAPE.length - shown.length;
  return VOICE_MARK_SHAPE.map((shape, bar) => {
    const reading = shown[bar - first];
    // No reading yet (or not a number): the bar rests near its place in the mark's shape. A reading drives its bar from one small
    // floor, the same for all, never from the bar's shape: quiet speech must not draw the mark again.
    if (reading === undefined || !Number.isFinite(reading)) return Math.round(shape * REST * 100) / 100;
    return Math.round(Math.max(READING_FLOOR, Math.min(1, reading)) * 100) / 100;
  });
}

type MarkProps = {
  phase: WaveformPhase;
  /** The microphone's level now, 0 to 1 (a voice try, say); by default the call's own. */
  level?: () => number;
  /** Whether they read the microphone (only while listening, in sight, with motion allowed); false for a copy that is only measured,
   *  or where the level shows elsewhere (they hold the mark's shape). */
  live?: boolean;
  /** Where motion is reduced or the page holds still, still at the shape but brightening with the voice (`--turn-level`, 0 to 1)
   *  rather than dim and unmoving (reduced) or growing (held still): where these bars are the one place the level shows. */
  brighten?: boolean;
};

function Mark({ phase, level, live = true, brighten = false }: MarkProps) {
  const root = useRef<HTMLSpanElement>(null);
  const ownLevel = useRef(level);
  ownLevel.current = level;
  // Where they alone show the level, a page that holds still holds them still too (they brighten, as the bar's level would).
  const reduced = usePrefersReducedMotion() || usePageHeldStill(brighten);
  const t = translator();

  useEffect(() => {
    const node = root.current;
    // Reduced, they read the microphone only to brighten (the five together, one property on the row: no bar moves).
    const lit = reduced && brighten;
    if (!node || !live || (reduced && !lit) || phase !== "listening") return;
    const bars = [...node.children] as HTMLElement[];
    const columns: number[] = [];
    const drawn: number[] = [];
    let litLevel = NaN;
    let timer = 0;
    const paint = () => markBarScales(columns).forEach((scale, bar) => {
      if (scale === drawn[bar]) return;
      drawn[bar] = scale;
      bars[bar].style.setProperty("transform", `scaleY(${scale})`);
    });
    const tick = () => {
      timer = 0;
      const own = ownLevel.current ?? window.sidevoiceAudio?.level?.bind(window.sidevoiceAudio);
      const samples = own ? null : window.sidevoiceAudio?.readWaveform() ?? null;
      const read = own ? Math.max(0, Math.min(1, own() || 0)) : samples ? waveColumn(samples) : 0;
      if (lit) {
        // Hundredths: a reading that did not change writes nothing.
        const now = Math.round(read * 100) / 100;
        if (now !== litLevel) { litLevel = now; node.style.setProperty("--turn-level", String(now)); }
      }
      // Silence adds no column: what was said holds its shape through the pauses (as the wave's does).
      else if (read >= SILENCE) { columns.push(read); if (columns.length > VOICE_MARK_SHAPE.length) columns.shift(); paint(); }
      timer = window.setTimeout(tick, TICK_MS);
    };
    // Only while it can be seen: bars mounted out of sight (a hidden tab) read and schedule nothing (desktop#149).
    let shown = typeof IntersectionObserver === "undefined";
    const start = () => { if (!timer && shown && !document.hidden) tick(); };
    const stop = () => { if (timer) { clearTimeout(timer); timer = 0; } };
    const visibility = () => { if (document.hidden) stop(); else start(); };
    document.addEventListener("visibilitychange", visibility);
    const sight = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver((entries) => {
      shown = entries[entries.length - 1].isIntersecting;
      if (shown) start(); else stop();
    });
    sight?.observe(node);
    start();
    return () => {
      stop(); sight?.disconnect(); document.removeEventListener("visibilitychange", visibility);
      // What the loop wrote must not outlive it: the blink (CSS) and the still shape start from the mark's own.
      bars.forEach((bar) => bar.style.removeProperty("transform"));
      node.style.removeProperty("--turn-level");
    };
  }, [phase, live, reduced, brighten]);

  return (
    <span ref={root} className="turn-bars" data-phase={phase} data-still={reduced || undefined} data-brighten={(reduced && brighten && live) || undefined} role="img" aria-label={t(LABELS[phase].aria)}>
      {VOICE_MARK_SHAPE.map((shape, bar) => <i key={bar} style={{ "--s": shape, "--k": bar } as CSSProperties} />)}
    </span>
  );
}

/* ----- meter: five fully rounded bars (a middle that scales and two round ends that slide with it: every moving part is a
 * transform), `size` px at the tallest. Without `levels` each bar's height comes from `--mic-level` (0 to 1), which the runtime
 * writes on an ancestor on every reading, so no render happens per reading; the five then keep a shape (voice-bars.css). With
 * `levels`, each bar is one of the last readings. Hidden from assistive tech unless the caller names it (`role`, `aria-label`).
 * Its colour is the caller's (`color`). */

type MeterProps = Omit<HTMLAttributes<HTMLSpanElement>, "children"> & {
  /** The tallest a bar draws, in px: 22 on the call bar (the default), 16 on the floating card. */
  size?: number;
  /** The last readings, 0 to 1, one per bar (oldest first); unset, the bars read `--mic-level`. Empty or omitted readings rest at
   *  the floor. */
  levels?: readonly number[];
};

/** A bar never draws under 3 px: a silent microphone is still five dots. */
const METER_FLOOR = 3;
const METER_BARS = 5;

function Meter({ size = 22, levels, className, style, ...rest }: MeterProps) {
  const named = rest.role || rest["aria-label"] ? {} : { "aria-hidden": true as const };
  return (
    <span {...named} {...rest} className={cn("voice-meter", className)} style={{ ...style, "--vm-max": size } as CSSProperties}>
      {Array.from({ length: METER_BARS }, (_, bar) => (
        <i key={bar} style={levels ? { "--h": Math.max(METER_FLOOR, Math.round((levels[bar] ?? 0) * size)) } as CSSProperties : undefined}><b /></i>
      ))}
    </span>
  );
}

/* ----- take: a recording's loudness, one column per value (0 to 1), drawn once as SVG at the wave's pitch, `height` px tall in its
 * own units; it fills its box (the caller sizes and places the box) in the current colour. */

type TakeProps = { columns: readonly number[]; height?: number; className?: string };

const Take = memo(function Take({ columns, height = 40, className }: TakeProps) {
  return <svg className={cn("voice-take", className)} viewBox={`0 0 ${columns.length * CELL} ${height}`} preserveAspectRatio="none" aria-hidden focusable="false">
    {columns.map((value, column) => {
      const tall = Math.max(FLOOR, value * (height - 2));
      return <rect key={column} x={column * CELL + (CELL - BAR) / 2} y={(height - tall) / 2} width={BAR} height={tall} rx={BAR / 2} />;
    })}
  </svg>;
});

export type VoiceBarsProps =
  | ({ variant: "wave" } & WaveProps)
  | ({ variant: "mark" } & MarkProps)
  | ({ variant: "meter" } & MeterProps)
  | ({ variant: "take" } & TakeProps);

/** The voice as bars: `wave` (what was said, scrolling), `mark` (the person's turn, five bars in the brand mark's shape), `meter`
 *  (the microphone's level now, five bars) or `take` (a recording, drawn once). */
export function VoiceBars(props: VoiceBarsProps) {
  switch (props.variant) {
    case "wave": { const { variant: _, ...rest } = props; return <Wave {...rest} />; }
    case "mark": { const { variant: _, ...rest } = props; return <Mark {...rest} />; }
    case "meter": { const { variant: _, ...rest } = props; return <Meter {...rest} />; }
    case "take": { const { variant: _, ...rest } = props; return <Take {...rest} />; }
  }
}
