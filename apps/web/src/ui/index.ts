/* The components module (`@sidevoice/ui`). The web draws through it; it names nothing above itself.
 *
 * Doors, the only specifiers anything outside src/ui imports:
 *  - `@sidevoice/ui/primitives`  every primitive, with its hooks and types
 *  - `@sidevoice/ui/composites`  every composite
 *  - `@sidevoice/ui/icons`       the icon set and the brand logos
 *  - `@sidevoice/ui`             setup and shared helpers (this file)
 *  - `@sidevoice/ui/styles.css`  the tokens, the page's base and every component's CSS, in that order
 *  - `@sidevoice/ui/lab`         the catalogue's tools (its QR editor), never the app's: only the catalogue, stories and tests
 *                                import it, so nothing of it is in the app's bundle
 *
 * Leaf rule: nothing in src/ui imports from outside it, except react, react-dom, @radix-ui/*, class-variance-authority,
 * clsx, cmdk and uqr (QrCode's encoder). Composites may use primitives; primitives never use composites; the lab may use any
 * tier, and none uses the lab.
 *
 * Page contract: the CSS reads `data-theme` and `data-motion` on any ancestor (the page sets them), and the input modality
 * (`data-input` on the root, `data-takes-keys`) that `startInputModality` keeps. The module sets one thing on the root itself:
 * `data-see-through` while a Viewfinder shows a camera drawn behind the page (the page transparent, its other layers hidden). */
export * from "./text";
export * from "./lib/bytes";
export * from "./lib/cn";
export * from "./lib/focus-return";
export * from "./lib/input-modality";
export * from "./lib/keyed-list";
export * from "./lib/safe-area";
export * from "./lib/scroll-fade";
export * from "./lib/text-field";
