/* The components module (`@sidevoice/ui`). The web draws through it; it names nothing above itself.
 *
 * Doors, the only specifiers anything outside src/ui imports:
 *  - `@sidevoice/ui/primitives`  every primitive, with its hooks and types
 *  - `@sidevoice/ui/composites`  every composite
 *  - `@sidevoice/ui/icons`       the icon set and the brand logos
 *  - `@sidevoice/ui`             setup and shared helpers (this file)
 *  - `@sidevoice/ui/styles.css`  the tokens, the page's base and every component's CSS, in that order
 *
 * Leaf rule: nothing in src/ui imports from outside it, except react, react-dom, @radix-ui/*, class-variance-authority,
 * clsx, lucide-react, cmdk and uqr (QrCode's encoder). Composites may use primitives; primitives never use composites.
 *
 * Page contract: the CSS reads `data-theme`, `data-motion`, `data-sv-primary`, `data-sv-tooltip`, `data-sv-palette` and
 * `data-sv-mustard-text` on any ancestor (the page sets them), and the input modality (`data-input` on the root,
 * `data-takes-keys`) that `startInputModality` keeps. The icons read `data-sv-icons` and `data-sv-icon-line` on the root
 * (the open icon-set decision; `applyIconSet` from the icons door sets them), and a Field's error `data-sv-field-error`
 * (the open field-error decision; `applyFieldErrorLook` from the primitives door sets it), and every popover
 * `data-sv-popover` on any ancestor (the open popover-branding decision; `applyPopoverLook` from the primitives door sets it
 * on the root). */
export * from "./text";
export * from "./lib/bytes";
export * from "./lib/cn";
export * from "./lib/focus-return";
export * from "./lib/input-modality";
export * from "./lib/safe-area";
export * from "./lib/text-field";
