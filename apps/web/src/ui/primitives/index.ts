/* `@sidevoice/ui/primitives`: every primitive, with its hooks and types. A primitive owns a look (its `ui-<name>` block in
 * styles/components.css) or a WAI-ARIA pattern; the module's internals (alert-frame, choice-row, cut, menu-motion, menu-parts,
 * live, qr-eyes, qr-symbol, radio-item, thumb-drag) stay inside. */
export * from "./Alert";
export * from "./Badge";
export * from "./Button";
export * from "./Card";
export * from "./Chip";
export * from "./ContextMenu";
export * from "./CopyButton";
export * from "./DescriptionList";
export * from "./Dialog";
export * from "./DisclosureButton";
export * from "./DisclosureLink";
export * from "./DisclosurePanel";
export * from "./DropdownMenu";
export * from "./Field";
export * from "./Heading";
export * from "./IconButton";
export * from "./InfoTip";
export * from "./Input";
export * from "./Keys";
export * from "./Link";
export * from "./Nav";
export * from "./Popover";
export * from "./Pressable";
export * from "./ProgressBar";
export * from "./QrCode";
export * from "./RadioGroup";
export * from "./Scrim";
export * from "./ScrollArea";
export * from "./Segmented";
export * from "./Select";
export * from "./Slider";
export * from "./Snippet";
export * from "./Spinner";
export * from "./StatusDot";
export * from "./Swap";
export * from "./Switch";
export * from "./Tabs";
export * from "./Text";
export * from "./Tooltip";
export * from "./Truncate";
export * from "./Viewfinder";
export * from "./VisuallyHidden";
export * from "./status";
// Settings' hand-made nav, until it is drawn with Nav (sweep W2): then these go, and indicator.ts is Nav's, Tabs' and Segmented's alone.
export { currentEntry, useIndicator } from "./indicator";
