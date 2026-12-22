import { Text } from "@sidevoice/ui/primitives";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { creatureFromSeed } from "./creature/catalogue";
import { creatureHostNow, loadCreatureHost, watchCreatureHost } from "./creature-loader";
import { drawFallback } from "./creature/fallback";
import { MARGIN, PH, PW, posterArt, posterBounty, posterSeed, type Portrait, type PosterWords } from "./scene/poster.js";

export type { PosterWords };

const noWatch = () => () => {};
/** A portrait the scene's stage could not render while it can draw is asked for again this often, this many times. */
const PORTRAIT_RETRY_MS = 1000, PORTRAIT_TRIES = 5;

/** What stands in for the portrait where no creature can be drawn: the fallback's outline (creature/fallback.ts). */
const fallbacks = new Map<string, Portrait>();
function fallbackPortrait(color: string): Portrait | null {
  const ready = fallbacks.get(color);
  if (ready) return ready;
  const img = document.createElement("canvas"); img.width = img.height = 768;
  const g = img.getContext("2d");
  if (!g) return null;
  drawFallback(g, 768, color);
  // the outline's own box: x 18–82 and its crown to its feet (fallback.ts), of 100
  const portrait: Portrait = { img, box: [138, 128, 492, 552] };
  fallbacks.set(color, portrait);
  return portrait;
}

/* The wanted poster, fitted in a box (scene/poster.js posterArt: its paper, its WANTED, the creature's
 * photo laughing — creature/host.ts posterPortrait —, its status and bounty, in the interface's words), still, in the
 * creature's place while its agent is unreachable: on the stage (call/StageFigure) and on the floating card's avatar (decided 2026-12-04). Drawn at the box's device pixels, again
 * when the box, the creature or the words change; while the creature host loads, nothing; where it cannot draw, the photo is the
 * fallback's outline. Decoration: whoever shows it says the state in words; the canvas's fallback content is what the poster says. */
export function WantedPoster({ seed, words, language, className }: { seed: string; words: PosterWords; language: string; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const choice = useMemo(() => creatureFromSeed(seed), [seed]);
  const paperSeed = posterSeed(choice);
  const bounty = posterBounty(paperSeed, language);
  const { host, failed } = useSyncExternalStore(watchCreatureHost, creatureHostNow);
  useEffect(() => { if (!creatureHostNow().host) loadCreatureHost().catch(() => {}); }, []);
  // Where the scene's stage cannot draw the portrait for a moment, the photo is the fallback's outline and the portrait is asked for
  // again: when the host says creatures can be drawn again, or a few times a second apart.
  const drawable = useSyncExternalStore(host?.onCreaturesChange ?? noWatch, () => host?.creaturesDrawable("scene") ?? true);
  const [again, setAgain] = useState(0);
  // The words by what they say: a caller may make them afresh on each render.
  const said = JSON.stringify(words);
  useLayoutEffect(() => {
    const element = canvas.current;
    if (!element || !(host || failed)) return;
    let portraitShown = false;
    const draw = () => {
      const box = element.getBoundingClientRect(), dpr = globalThis.devicePixelRatio || 1;
      const width = Math.round(box.width * dpr), height = Math.round(box.height * dpr);
      const g = width && height ? element.getContext("2d") : null;
      if (!g) return;
      const own = host ? host.posterPortrait(seed) : null;
      portraitShown = !!own;
      const portrait = own ?? fallbackPortrait(choice.color);
      // As large as the box holds it, its drop shadow's margin included.
      const pk = Math.min(width / (PW + 2 * MARGIN), height / (PH + 2 * MARGIN));
      const art = posterArt(portrait, pk, paperSeed, JSON.parse(said) as PosterWords, bounty);
      element.width = width; element.height = height;
      g.clearRect(0, 0, width, height);
      g.drawImage(art, Math.round((width - art.width) / 2), Math.round((height - art.height) / 2));
    };
    draw();
    // Drawn again when its box changes size (the observer's first call is the box as just drawn) or the screen's pixel ratio does.
    let first = true;
    const sizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => { if (first) first = false; else draw(); });
    sizes?.observe(element);
    const ratio = globalThis.matchMedia?.(`(resolution: ${globalThis.devicePixelRatio || 1}dppx)`);
    ratio?.addEventListener?.("change", draw);
    const retry = !portraitShown && host && drawable && again < PORTRAIT_TRIES ? setTimeout(() => setAgain((n) => n + 1), PORTRAIT_RETRY_MS) : undefined;
    return () => { sizes?.disconnect(); ratio?.removeEventListener?.("change", draw); clearTimeout(retry); };
  }, [host, failed, seed, said, bounty, paperSeed, choice.color, drawable, again]);
  return <canvas ref={canvas} className={className} aria-hidden="true"><span className="wanted">
    <span>{words.title}</span> <span className="w-name">{words.status}</span> <span className="w-bounty">{bounty}</span>
    {words.fine.map((line) => <span key={line}> {line}</span>)} <Text as="span">SIDEVOICE</Text>
  </span></canvas>;
}
