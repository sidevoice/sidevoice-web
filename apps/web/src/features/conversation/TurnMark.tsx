import { useEffect, useLayoutEffect, useRef, type CSSProperties } from "react";
import { IconSwap } from "@sidevoice/ui/primitives";
import { TurnMicIcon } from "@sidevoice/ui/icons";
import { translator } from "../../i18n/translator";
import { BLINK, DRAWINGS, lineTransforms, moveTurn, SPAN, stillVoice, type TurnMotion } from "./turn-mark";
import { useTurnLook, type TurnLook } from "./turn-look";
import { usePrefersReducedMotion } from "./VoiceBars";
import "./voice-bars.css";

/* The person's voice in their pill (TurnPill), the same wherever the pill shows: lines that follow their voice, and that, once they
 * stop, turn and lie down as the lines of the text being written, blinking while it is. One drawing moves from one to the other
 * (turn-mark.ts); it takes the same room in both, so the pill never changes width. Where the message comes, the lines go into its
 * words (turn-handover.ts).
 *
 * They move by transforms written on them, never by a render, and blink by opacity in CSS. A device that asks for less motion sees
 * the two drawings still, one fading into the other. */

type TurnMarkProps = {
  phase: "listening" | "transcribing";
  /** The microphone's level now, 0 to 1 (a voice try, the catalogue); by default the call's own. */
  level?: () => number;
  /** Not moving at all: a copy that is only measured. */
  frozen?: boolean;
  /** The voice is no longer heard (its turn was taken back): the lines settle. */
  quiet?: boolean;
};

const callLevel = () => window.sidevoiceAudio?.level?.() ?? 0;

/** The drawing at rest in either phase; `moving`, what moves it writes over it. */
function Lines({ look, phase, still = false }: { look: TurnLook; phase: TurnMarkProps["phase"]; still?: boolean }) {
  const drawing = DRAWINGS[look];
  return <span className="turn-lines" aria-hidden="true">
    {drawing.lines.map((_, i) => {
      const tall = drawing.rest + (still ? drawing.reach * stillVoice(look, i) : 0);
      const [start, end, middle] = lineTransforms(drawing.pose(i, phase === "transcribing" ? 1 : 0, tall));
      return <span key={i} className="turn-line" style={{ "--blink": `${Math.round(drawing.phase(i) / BLINK * 1000)}ms` } as CSSProperties}>
        <span style={{ transform: start }} /><span style={{ transform: end }} /><span style={{ transform: middle }} />
      </span>;
    })}
  </span>;
}

export function TurnMark({ phase, level, frozen = false, quiet = false }: TurnMarkProps) {
  const t = translator();
  const look = useTurnLook();
  const reduced = usePrefersReducedMotion();
  const root = useRef<HTMLSpanElement>(null);
  const motion = useRef<TurnMotion | null>(null);
  const heard = useRef<() => number>(callLevel);
  heard.current = quiet ? () => 0 : level ?? callLevel;
  // The phase it was drawn in: from there on the lines are the motion's (React writes the same transforms again and changes nothing).
  const first = useRef(phase);

  useLayoutEffect(() => {
    const node = root.current;
    if (!node || reduced || frozen) return;
    const lines = [...node.querySelectorAll(".turn-line")].map((line) => [...line.children] as HTMLElement[]);
    motion.current = moveTurn(node, lines, look, phase, () => Math.max(0, Math.min(1, heard.current() || 0)), (lying) => node.toggleAttribute("data-lying", lying));
    return () => { motion.current?.stop(); motion.current = null; };
  }, [look, reduced, frozen]);
  useEffect(() => { motion.current?.set(phase); }, [phase]);

  const drawing = DRAWINGS[look];
  const style = { "--mark-w": drawing.width, "--line": drawing.thick, "--span": SPAN } as CSSProperties;
  return (
    <span ref={root} className="turn-mark" data-look={look} data-phase={phase} data-still={reduced || undefined} role="img" style={style}
      aria-label={t(phase === "listening" ? "wave.listening" : "wave.transcribing")}>
      {look === "b" && <TurnMicIcon className="turn-mark-mic" />}
      {reduced ? <IconSwap motion="fade" show={phase} faces={{ listening: <Lines look={look} phase="listening" still />, transcribing: <Lines look={look} phase="transcribing" still /> }} />
        : <Lines key={look} look={look} phase={first.current} />}
    </span>
  );
}
