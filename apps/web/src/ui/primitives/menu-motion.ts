/** Whether the page asks for reduced motion: the media query, or the page's own still mode (data-motion, lib/motion.ts). */
export function prefersReducedMotion() {
  if (typeof document !== "undefined" && document.documentElement.getAttribute("data-motion") === "still") return true;
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}
