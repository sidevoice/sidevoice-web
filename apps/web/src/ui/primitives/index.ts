/* `@sidevoice/ui/primitives`: every primitive, with its hooks and types. A primitive owns a look (its `ui-<name>` block in
 * styles/components.css) or a WAI-ARIA pattern; the module's internals (choice-row, cut, menu-motion, menu-parts, qr-eyes,
 * qr-eye-shapes, qr-symbol) stay inside. */
export * from "./Alert";
export * from "./Badge";
export * from "./Button";
export * from "./Card";
export * from "./Chip";
export * from "./ContextMenu";
export * from "./CopyButton";
export * from "./Dialog";
export * from "./DisclosureButton";
export * from "./DisclosurePanel";
export * from "./DropdownMenu";
export * from "./Field";
export * from "./IconButton";
export * from "./InfoTip";
export * from "./Input";
export * from "./Keys";
export * from "./Popover";
export * from "./ProgressBar";
export * from "./QrCode";
// The catalogue's QR editor alone (Primitives/QrCode › Editor, › Eye shapes): the app never draws it, and its build shakes it out.
export * from "./QrCodeLab";
export * from "./Segmented";
export * from "./Select";
export * from "./Slider";
export * from "./Snippet";
export * from "./StatusDot";
export * from "./Swap";
export * from "./Switch";
export * from "./Tabs";
export * from "./Tooltip";
export * from "./Truncate";
export * from "./status";
// Settings' nav indicator, until the Nav primitive absorbs it.
export { currentEntry, useIndicator } from "./indicator";
