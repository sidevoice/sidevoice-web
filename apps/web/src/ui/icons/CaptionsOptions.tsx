import { useId } from "react";
import DRAWINGS from "./sets/captions-options";
import type { CaptionsOption } from "./sets/map";

/* The captions button's candidates, for the catalogue alone (Foundations/Icons › Captions icon options; sets/map.ts
 * CAPTIONS_OPTIONS): one of Tabler's drawings by its name, at the set's line, or `struck` with a slash cut through it, for a
 * candidate Tabler has no off face for. The product never draws these; once one is picked, its drawing joins the set's table
 * and this goes. */
export function CaptionsOptionIcon({ name, size = 22, struck = false }: { name: CaptionsOption; size?: number; struck?: boolean }) {
  const mask = "captions-" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const svg = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: DRAWINGS.line,
    strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  const html = { __html: DRAWINGS.icons[name] };
  if (!struck) return <svg {...svg} dangerouslySetInnerHTML={html} />;
  return <svg {...svg}>
    <mask id={mask}><rect width="24" height="24" fill="#fff" /><path d="M3 3l18 18" stroke="#000" strokeWidth={5} /></mask>
    <g mask={`url(#${mask})`} dangerouslySetInnerHTML={html} />
    <path d="M3 3l18 18" />
  </svg>;
}
