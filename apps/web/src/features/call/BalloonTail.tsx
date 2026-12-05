/* The stage card's tail (stage-voice.css .vcap .balloon-tail[data-tail="card"]): a soft drop rising out of the reply card's top edge
 * toward the creature over it, in a 28 × 12 box standing on that edge. Its ink leaves the edge level, as the edge itself runs,
 * narrows to a round tip and comes back level, so the card's hairline flows up round it and down again; its fill, the card's
 * own, reaches a little under the edge's line and opens the edge where the tail leaves it. */
const CARD = {
  box: "0 0 28 12",
  ink: "M0 12C6 12 9.6 7.4 11.7 4Q14 0.2 16.3 4C18.4 7.4 22 12 28 12",
  fill: "M0 13.5L0 12C6 12 9.6 7.4 11.7 4Q14 0.2 16.3 4C18.4 7.4 22 12 28 12L28 13.5Z",
} as const;

export type TailShape = "card";

export function BalloonTail({ shape }: { shape: TailShape }) {
  return <svg className="balloon-tail" data-tail={shape} viewBox={CARD.box} aria-hidden="true">
    <path className="tail-fill" d={CARD.fill} />
    <path className="tail-ink" d={CARD.ink} />
  </svg>;
}
