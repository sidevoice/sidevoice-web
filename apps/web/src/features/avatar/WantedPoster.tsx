import { useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { creatureFromSeed } from "./creature/catalogue";
import { creatureHostNow, loadCreatureHost, watchCreatureHost } from "./creature-loader";
import { MARGIN, PH, PW, posterArt, posterBounty, posterSeed, type PosterWords } from "./scene/poster.js";
import { fallbackPortrait } from "./scene/stage-paint";

/* The wanted poster alone, fitted in a box: the stage's own poster (scene/poster.js posterArt: its paper, its WANTED, the creature's
 * photo laughing — creature/host.ts posterPortrait —, its status and bounty, in the interface's words), still, for where the
 * creature stands on nothing (the floating card's offline look "wanted", lib/card-avatar.ts). Drawn at the box's device pixels, again
 * when the box, the creature or the words change; while the creature host loads, nothing; where it cannot draw, the photo is the
 * fallback's outline (as the stage's). Decoration: whoever shows it says the state in words. */
export function WantedPoster({ seed, words, language, className }: { seed: string; words: PosterWords; language: string; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const choice = useMemo(() => creatureFromSeed(seed), [seed]);
  const paperSeed = posterSeed(choice);
  const bounty = posterBounty(paperSeed, language);
  const { host, failed } = useSyncExternalStore(watchCreatureHost, creatureHostNow);
  useEffect(() => { if (!creatureHostNow().host) loadCreatureHost().catch(() => {}); }, []);
  // The words by what they say: a caller may make them afresh on each render.
  const said = JSON.stringify(words);
  useLayoutEffect(() => {
    const element = canvas.current;
    if (!element || !(host || failed)) return;
    const draw = () => {
      const box = element.getBoundingClientRect(), dpr = globalThis.devicePixelRatio || 1;
      const width = Math.round(box.width * dpr), height = Math.round(box.height * dpr);
      const g = width && height ? element.getContext("2d") : null;
      if (!g) return;
      const portrait = (host ? host.posterPortrait(seed) : null) ?? fallbackPortrait(choice.color);
      // As large as the box holds it, its drop shadow's margin included.
      const pk = Math.min(width / (PW + 2 * MARGIN), height / (PH + 2 * MARGIN));
      const art = posterArt(portrait, pk, paperSeed, JSON.parse(said) as PosterWords, bounty);
      element.width = width; element.height = height;
      g.clearRect(0, 0, width, height);
      g.drawImage(art, Math.round((width - art.width) / 2), Math.round((height - art.height) / 2));
    };
    draw();
    const sizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(draw);
    sizes?.observe(element);
    return () => sizes?.disconnect();
  }, [host, failed, seed, said, bounty, paperSeed, choice.color]);
  return <canvas ref={canvas} className={className} aria-hidden="true" />;
}
