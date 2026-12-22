import { useCallback, useRef } from "react";

/* The stage's frame, where the creature stands: laid out on a tile 440px tall and scaled to the tile's height (styles/call.css,
 * `.stage-scene`), the creature's feet on its ground line (creature/host.ts). Nothing is drawn behind it: it stands on the plain
 * page. While the room cannot reach its agent, the wanted poster stands in its place (WantedPoster, call/StageFigure). */

/** The height of the lab's stage, in its pixels. */
export const SCENE_HEIGHT = 440;
/** Where the frame's ground line stands when no framing says where the creature's feet are: y 357 of its 440 (styles/call.css
 *  .stage-agent; CharacterAvatar stands the creature's feet there). */
export const SCENE_GROUND = 357 / SCENE_HEIGHT;

/** The box of a canvas `ratio` wide for each unit tall, as large as fits a tile `width` × `height`: the tile's whole
 *  width with bands above and below where the tile is taller than the ratio, its whole height with bands at the sides
 *  where it is wider. */
export function fitCanvas(width: number, height: number, ratio: number): { width: number; height: number } {
  return width / height > ratio ? { width: height * ratio, height } : { width, height: width / ratio };
}

/** The shape a tile takes in a slot: the slot's own, kept between the narrowest and the widest the form factor allows
 *  (operator, 2026-11-05: use the room there is, from a phone's portrait to a wide window, but never a strip). */
export function stageShape(width: number, height: number, [narrowest, widest]: readonly [number, number]): number {
  return Math.min(widest, Math.max(narrowest, width / height));
}

/** A range of ratios as the stylesheet writes it, "narrowest, widest" ("9 / 16, 21 / 9"); one ratio is a fixed shape. */
function parseRange(value: string): [number, number] | null {
  const [low, high = low] = value.split(",").map((part) => parseRatio(part.trim()));
  return low > 0 && high > 0 ? [Math.min(low, high), Math.max(low, high)] : null;
}

/** A ratio as CSS writes it: "16 / 9", "3/2" or "1". */
function parseRatio(value: string): number {
  const [over, under = "1"] = value.split("/");
  return Number(over) / Number(under);
}

/** The scene scaled to the tile's inner box (inside its border), where the stage's framing and its voice text measure:
 *  `--k` its height over the lab's 440, `--kw` its width over 440. */
function inner(tile: HTMLElement) {
  tile.style.setProperty("--k", String(tile.clientHeight / SCENE_HEIGHT));
  tile.style.setProperty("--kw", String(tile.clientWidth / SCENE_HEIGHT));
}

/** A ref for the stage's tile: it keeps `--k`, the scene's height over the lab's, on the tile, as it resizes. Where the
 *  tile holds a canvas (`.stage-canvas`) and says its shape (`--stage-ratio`, the form factor's: call-view.css), the
 *  canvas is fitted to the tile at that shape and the scene scaled to the canvas; else the scene fills the tile. */
export function useSceneScale() {
  const observer = useRef<ResizeObserver | null>(null);
  return useCallback((node: HTMLElement | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!node) return;
    const apply = () => {
      const { clientWidth: width, clientHeight: height } = node;
      if (!(width > 0 && height > 0)) return;
      // A slot holding the tile: the tile itself takes its shape, as large as the slot allows (a slide in its window).
      const tile = node.querySelector<HTMLElement>(":scope > .stage-tile");
      if (tile) {
        const range = parseRange(getComputedStyle(tile).getPropertyValue("--stage-ratio"));
        const shape = range ? stageShape(width, height, range) : NaN;
        if (shape > 0) {
          const fitted = fitCanvas(width, height, shape);
          tile.style.width = fitted.width + "px";
          tile.style.height = fitted.height + "px";
          inner(tile);
          return;
        }
        // "fill" (the phone's portrait tile): the tile takes the whole slot.
        if (getComputedStyle(tile).getPropertyValue("--stage-ratio").trim() === "fill") {
          tile.style.width = tile.style.height = "";
          inner(tile);
          return;
        }
      }
      const canvas = node.querySelector<HTMLElement>(":scope > .stage-canvas");
      const ratio = canvas ? parseRatio(getComputedStyle(node).getPropertyValue("--stage-ratio")) : NaN;
      if (!canvas || !(ratio > 0)) { node.style.setProperty("--k", String(height / SCENE_HEIGHT)); return; }
      const box = fitCanvas(width, height, ratio);
      canvas.style.width = box.width + "px";
      canvas.style.height = box.height + "px";
      node.style.setProperty("--k", String(box.height / SCENE_HEIGHT));
    };
    apply();
    observer.current = new ResizeObserver(apply);
    observer.current.observe(node);
  }, []);
}
