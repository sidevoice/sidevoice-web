/* The shade every figure's fills use. */

/** A soft 3D shade for one colour: lit top-left, deep at the rim. Shapes use it by bounding box, so each piece is lit on its own.
 * `lift` (% white in the mid stop) and `rim` (% black at the edge) are for dark colours that would sink into the ink outline. */
export function shade(id: string, color: string, lift = 0, rim = 30) {
  const mid = lift ? `color-mix(in oklab, ${color}, white ${lift}%)` : color;
  return `<radialGradient id="${id}" cx=".36" cy=".3" r=".8"><stop offset="0" style="stop-color:color-mix(in oklab, ${color}, white 38%)"/><stop offset=".5" style="stop-color:${mid}"/><stop offset="1" style="stop-color:color-mix(in oklab, ${color}, black ${rim}%)"/></radialGradient>`;
}
