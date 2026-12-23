import { useCallback, useEffect, useMemo, useRef, useState } from "react";

/* The pill page's conversation (pill.tsx): a turn after another, played on one clock for the three places that show it. The person
 * speaks, it is transcribed and sent, delivered, and answered; now and then the turn is taken back. With their own microphone the
 * person ends their turn themselves (`send`). Nothing leaves the page: what a turn says is one of these. */

const EXCHANGES = [
  { said: "¿Qué puedo cenar hoy?", reply: "Una tortilla de calabacín con ensalada. Es ligera y la tienes en veinte minutos." },
  { said: "¿Y si no tengo calabacín?", reply: "Cámbialo por espinacas o por patata. El resto se hace igual." },
  { said: "Apúntame en la lista de la compra huevos, espinacas, pan integral y un poco de queso fresco.", reply: "Apuntado: huevos, espinacas, pan integral y queso fresco." },
  { said: "¿Cuánto aguanta en la nevera?", reply: "Hasta dos días, bien tapada. Mejor sin la ensalada.", cancelled: true },
];
const BEFORE = [
  { said: "¿Cuánto tarda el arroz integral?", reply: "Unos cuarenta minutos a fuego suave, con el doble de agua que de arroz." },
  { said: "Avísame para apagarlo.", reply: "Hecho. Te aviso en cuarenta minutos." },
];
export const THREAD = "fp-casa|t-cocina";
export const AGENT = "Cocina";
/** How long a simulated turn speaks. */
export const LISTENING_MS = 3600;
const T0 = Date.now() - 600_000;

type Beat = "listening" | "transcribing" | "sent" | "speaking" | "after" | "cancelled";
interface Moment { round: number; beat: Beat }
const exchangeAt = (round: number) => EXCHANGES[round % EXCHANGES.length];

/** How long a beat lasts by itself; null: until something happens (the turn taken back, or sent by hand). */
function beatMs({ round, beat }: Moment, byHand: boolean): number | null {
  const { reply, cancelled } = exchangeAt(round);
  switch (beat) {
    case "listening": return byHand ? null : LISTENING_MS;
    case "transcribing": return cancelled && !byHand ? 4000 : 2700;
    case "sent": return 2300;
    case "speaking": return reply.length / 15 * 1000 + 400;
    case "after": return 2200;
    default: return 1600;
  }
}

const turn = (id: string, at: number, said: string, reply: string, delivery = "read") => [
  { segment: `u-${id}`, thread: THREAD, role: "user", text: said, name: "", time: T0 + at, session: "s1", seq: at / 1000 * 2, delivery },
  { segment: `a-${id}`, thread: THREAD, role: "assistant", text: reply, name: AGENT, time: T0 + at + 1000, session: "s1", seq: at / 1000 * 2 + 1, audio: "played" },
];

/** What the room knows at a moment. `lost`: the rounds whose turn was taken back. */
function factsAt({ round, beat }: Moment, delivered: string, lost: ReadonlySet<number>): Record<string, unknown> {
  const history = [...BEFORE.flatMap((one, i) => turn("before-" + i, (i + 1) * 2000, one.said, one.reply)),
    ...Array.from({ length: round }, (_, r) => r).filter((r) => !lost.has(r)).slice(-8).flatMap((r) => turn(String(r), (r + 5) * 2000, exchangeAt(r).said, exchangeAt(r).reply))];
  const { said, reply } = exchangeAt(round);
  const [mine, theirs] = turn(String(round), (round + 5) * 2000, said, reply, delivered);
  const quiet = { userLive: false, userTurn: null, pendingPhase: "", botLive: false, karaokeState: null, cancelledInput: false };
  const open = { id: mine.segment, segment: mine.segment, thread: THREAD };
  switch (beat) {
    case "listening": return { ...quiet, userLive: true, userTurn: open, pendingPhase: "listening", history };
    case "transcribing": return { ...quiet, userTurn: open, pendingPhase: "transcribing", history };
    case "sent": return { ...quiet, history: [...history, mine] };
    case "speaking": return { ...quiet, botLive: true, karaokeState: { segment: theirs.segment, from: 0, to: reply.length }, history: [...history, { ...mine, delivery: "read" }, { ...theirs, audio: "playing" }] };
    case "after": return { ...quiet, history: [...history, { ...mine, delivery: "read" }, theirs] };
    default: return { ...quiet, history };
  }
}

/** The conversation, played: `byHand` the person speaks for themselves and sends; `speed` slows it all. */
export function usePillLoop(byHand: boolean, speed: number) {
  const [moment, setMoment] = useState<Moment>({ round: 0, beat: "listening" });
  const [delivered, setDelivered] = useState("pending");
  const lost = useRef(new Set<number>());
  const { beat, round } = moment;
  const to = useCallback((next: Beat) => setMoment((now) => ({ ...now, beat: next })), []);
  const nextRound = useCallback(() => setMoment((now) => ({ round: now.round + 1, beat: "listening" })), []);

  useEffect(() => {
    const ms = beatMs(moment, byHand);
    if (ms === null) return;
    const timer = setTimeout(() => {
      if (beat === "listening") to("transcribing");
      else if (beat === "transcribing") to("sent");
      else if (beat === "sent") to("speaking");
      else if (beat === "speaking") to("after");
      else nextRound();
    }, ms / speed);
    return () => clearTimeout(timer);
  }, [moment, byHand, speed]);

  // The ticks: on its way, delivered, read.
  useEffect(() => {
    if (beat !== "sent") { setDelivered("pending"); return; }
    const timers = [setTimeout(() => setDelivered("delivered"), 900 / speed), setTimeout(() => setDelivered("read"), 1700 / speed)];
    return () => timers.forEach(clearTimeout);
  }, [beat, round, speed]);

  const facts = useMemo(() => factsAt(moment, delivered, lost.current), [moment, delivered]);
  return {
    beat, facts,
    /** Whether the loop is about to take this turn back by itself. */
    cancels: beat === "transcribing" && !byHand && !!exchangeAt(round).cancelled,
    send: () => { if (beat === "listening") to("transcribing"); },
    cancel: () => setMoment((now) => { if (now.beat !== "listening" && now.beat !== "transcribing") return now; lost.current.add(now.round); return { ...now, beat: "cancelled" }; }),
    restart: nextRound,
  };
}
