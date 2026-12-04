import { useEffect, useMemo, useState } from "react";

/* A conversation played on a loop for the catalogue's live captions (the room's lower third, Product/Call/Lower third captions; the
 * desktop card's, Product/Call/Floating card · avatar options): the person speaks (their pill), their turn is transcribed and sent,
 * the agent answers (its words lit as said), and so on. One clock for every frame on a page (useCaptionsLoop); each frame patches
 * its own room with the facts of the moment (captionsFactsAt), for its own conversation. */

const EXCHANGES = [
  { said: "Can you run the tests on the settings pane?",
    reply: "Done. Two tests fail in the settings pane, both about the Save button that no longer exists. Shall I update them?" },
  { said: "Yes, update them, then push the branch and open the pull request.",
    reply: "Both tests are updated and the whole suite passes. The branch is pushed and the pull request is open for review." },
];

export type Beat = "listening" | "transcribing" | "sent" | "speaking" | "after";
const BEATS: Beat[] = ["listening", "transcribing", "sent", "speaking", "after"];
/** How long each beat lasts: the agent's words at the stage's speaking pace (speech-chunks.ts PACE, 15 a second). */
const beatMs = (beat: Beat, round: number) => beat === "listening" ? 2200 : beat === "transcribing" ? 1000 : beat === "sent" ? 2200
  : beat === "after" ? 2600 : Math.ceil(EXCHANGES[round % EXCHANGES.length].reply.length / 15 * 1000) + 300;

export interface Moment { round: number; beat: Beat; playing: boolean; at?: number }

/** What is happening at a beat, for the catalogue's own label (not product copy). */
export const BEAT_LABEL: Record<Beat, string> = { listening: "You speaking", transcribing: "Your turn transcribed", sent: "What you sent", speaking: "The agent speaking",
  after: "The agent done" };

const T0 = Date.now() - 20_000;

/** The room's facts at a moment of the conversation on `thread` (its key: node and thread): the turn before it kept (so what was
 *  sent last is not taken for new) after `base` (the history before the loop), the person's turn open, transcribed or sent, the
 *  agent (`agent`, its name) answering — sounding from `at`, or the start — or done. */
export function captionsFactsAt(thread: string, { round, beat, playing, at }: Moment, base: Record<string, unknown>[] = [], agent = "sidevoice-web"): Record<string, unknown> {
  const turn = (r: number) => {
    const exchange = EXCHANGES[r % EXCHANGES.length];
    return {
      user: { segment: `u-${r}`, thread, role: "user", text: exchange.said, name: "", time: T0 + r * 2000, session: "s1", seq: 10 + r * 2, delivery: "read" },
      agent: { segment: `a-${r}`, thread, role: "assistant", text: exchange.reply, name: agent, time: T0 + r * 2000 + 1000, session: "s1", seq: 11 + r * 2 },
    };
  };
  const before = round > 0 ? [turn(round - 1).user, { ...turn(round - 1).agent, audio: "played" }] : [];
  const history = [...base, ...before];
  const { user, agent: reply } = turn(round);
  const open = { id: user.segment, segment: user.segment, thread };
  switch (beat) {
    case "listening": return { userLive: true, userTurn: open, pendingPhase: "listening", botLive: false, karaokeState: null, history };
    case "transcribing": return { userLive: false, userTurn: open, pendingPhase: "transcribing", botLive: false, karaokeState: null, history };
    case "sent": return { userLive: false, userTurn: null, pendingPhase: "", botLive: false, karaokeState: null, history: [...history, user] };
    case "speaking": return { userLive: false, userTurn: null, pendingPhase: "", botLive: playing,
      karaokeState: { segment: reply.segment, from: at ?? 0, to: at ?? reply.text.length }, history: [...history, user, { ...reply, audio: "playing" }] };
    default: return { userLive: false, userTurn: null, pendingPhase: "", botLive: false, karaokeState: null, history: [...history, user, { ...reply, audio: "played" }] };
  }
}

/** The conversation's clock, one for every frame on the page: the beat it is at, moving on while it plays. */
export function useCaptionsLoop(playing: boolean): Moment {
  const [at, setAt] = useState({ round: 0, beat: 0 });
  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => setAt(({ round, beat }) => beat + 1 < BEATS.length ? { round, beat: beat + 1 } : { round: round + 1, beat: 0 }),
      beatMs(BEATS[at.beat], at.round));
    return () => window.clearTimeout(timer);
  }, [playing, at]);
  return useMemo(() => ({ round: at.round, beat: BEATS[at.beat], playing }), [at, playing]);
}
