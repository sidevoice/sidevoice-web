/* A speech balloon's tail on the stage (call-view.css .balloon-tail): an ink line along its two sides, drawn in a 72 × 40
 * box hung from the balloon's bottom edge, and under it a fill of the balloon's own colour that closes it against the
 * balloon a pixel inside its ink, so the edge opens where the tail leaves it. Each starts square to the edge and curves
 * to its tip: the agent's ones down to the agent under the balloon, the person's out of the tile's corner toward
 * whoever is speaking, off the picture as a comic draws a speaker out of frame. */
const TAILS = {
  /** The agent's: a stubby nub with a round end, as the bichos' own feet and arms. */
  agent: "M16 1C16 12 22 24 30 31Q36 36 38 30C40 22 38 12 38 1",
  /** The person's: from near the balloon's right end, out toward the tile's corner. */
  person: "M24 1C24 14 40 28 64 36C52 26 46 14 46 1",
} as const;

/* The stage card's (stage-voice.css .vcap .balloon-tail[data-tail="card"]): a soft drop rising out of the reply card's top edge
 * toward the creature over it, in a 28 × 12 box standing on that edge. Its ink leaves the edge level, as the edge itself runs,
 * narrows to a round tip and comes back level, so the card's hairline flows up round it and down again; its fill, the card's
 * own, reaches a little under the edge's line and opens the edge where the tail leaves it. */
const CARD = {
  box: "0 0 28 12",
  ink: "M0 12C6 12 9.6 7.4 11.7 4Q14 0.2 16.3 4C18.4 7.4 22 12 28 12",
  fill: "M0 13.5L0 12C6 12 9.6 7.4 11.7 4Q14 0.2 16.3 4C18.4 7.4 22 12 28 12L28 13.5Z",
} as const;

export type TailShape = keyof typeof TAILS | "card";

/** The tail's box and paths: the card's as drawn; a balloon's ink, and its fill closed along the edge from the ink's two ends. */
function tailOf(shape: TailShape): { box: string; ink: string; fill: string } {
  if (shape === "card") return CARD;
  const ink = TAILS[shape];
  const start = /^M([\d.]+) /.exec(ink)![1], end = /([\d.]+) 1$/.exec(ink)![1];
  return { box: "0 0 72 40", ink, fill: `M${start} 0L${ink.slice(1)}L${end} 0Z` };
}

export function BalloonTail({ shape }: { shape: TailShape }) {
  const { box, ink, fill } = tailOf(shape);
  return <svg className="balloon-tail" data-tail={shape} viewBox={box} aria-hidden="true">
    <path className="tail-fill" d={fill} />
    <path className="tail-ink" d={ink} />
  </svg>;
}
