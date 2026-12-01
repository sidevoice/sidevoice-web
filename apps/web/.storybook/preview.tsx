import type { Decorator, Preview } from "@storybook/react-vite";
import { useEffect, type ReactNode } from "react";

// As the app loads them (src/main.tsx): the avatars' palette and drawing, the bichos, then the design tokens (which win a
// tie), the shared components and the page.
import "../src/styles/tokens.css";
import "../src/styles/call.css";
import "../src/styles/bichos.css";
import "../src/styles/fonts.css";
import "@sidevoice/ui/styles.css";
import "../src/styles/app.css";
import "./catalogue.css";

import { TooltipProvider, applyFieldErrorLook, type FieldErrorLook } from "@sidevoice/ui/primitives";
import { startInputModality } from "@sidevoice/ui";
import { startNativeMenuGuard } from "../src/lib/native-menu";
import { UI_LANGUAGES, languageName, setUiLanguage } from "../src/i18n/translator";
import { applyPalette, type MustardText, type Palette } from "../src/lib/palette";
import { applyPersonBubble, type PersonBubble } from "../src/lib/person-bubble";
import { applyIconSet, type IconLine, type IconSet } from "@sidevoice/ui/icons";
import { applyShell, type Shell } from "../src/lib/shell";
import { applyCallbar, type Callbar } from "../src/lib/callbar";

// As the app starts them (src/main.tsx): focus rings for the keyboard only, and never the browser's own context menu where
// the app has none (`storybook dev` lets Alt with the secondary click through, to Inspect).
startInputModality();
startNativeMenuGuard(document, { inspect: import.meta.env.DEV });

type Theme = "light" | "dark" | "both";
type Motion = "gpu" | "still";
type Primary = "brand" | "ink" | "white" | "plum" | "mustard" | "petrol";
type TooltipColour = "soft" | "ink" | "surface" | "brand";

/* The toolbar's switches. Theme: the tokens read `data-theme` on any element, so "both" renders the story twice,
 * side by side. Language: the interface's (`setUiLanguage`), every catalogue the app ships. Motion: the page's own
 * decision (`data-motion`, lib/motion.ts) — "still" is what reduced motion and a machine without a GPU get. The media
 * query `prefers-reduced-motion` itself is the browser's: emulate it in the devtools (Rendering) to see those rules. */
const withRoom: Decorator = (Story, context) => {
  const theme = context.globals.theme as Theme;
  const language = context.globals.locale as string;
  const motion = context.globals.motion as Motion;
  const primary = context.globals.primary as Primary;
  const roles = context.globals.roles === "on";
  const tooltip = context.globals.tooltip as TooltipColour;
  const palette = context.globals.palette as Palette;
  const mustardText = context.globals.mustardText as MustardText;
  const icons = context.globals.icons as IconSet;
  const iconLine = context.globals.iconLine as IconLine;
  const fieldError = context.globals.fieldError as FieldErrorLook;
  const shell = context.globals.shell as Shell;
  // A story that shows every option of the call bar side by side (parameters.callbarFrames) frames each in its own scope: the
  // page's root keeps today's there, so no frame wears the toolbar's option over its own.
  const callbar = context.parameters.callbarFrames ? "current" : context.globals.callbar as Callbar;
  const personBubble = context.globals.personBubble as PersonBubble;
  // Before the story renders: every component reads its words as it draws.
  setUiLanguage(language);
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-theme", theme === "dark" ? "dark" : "light");
    root.setAttribute("data-motion", motion);
    // The open primary decision (web#644): A berenjena everywhere (default, no scope); B to F the ui/styles/tokens.css data-sv-primary scopes.
    // A palette option (below) brings its own primary, so the Primary switch steps aside while one is on.
    const paletteOn = !!palette && palette !== "berenjena";
    if (primary && primary !== "brand" && !paletteOn) root.setAttribute("data-sv-primary", primary); else root.removeAttribute("data-sv-primary");
    // Roles: tags every button with its variant (catalogue.css), to review which role each action has.
    if (roles) root.setAttribute("data-sv-roles", ""); else root.removeAttribute("data-sv-roles");
    // The open tooltip colour decision (V6): A the soft lavender of today (default, no scope); B to D the ui/styles/tokens.css
    // data-sv-tooltip scopes. Every tooltip is drawn in the page's portal, under the root, so the root's scope reaches it.
    if (tooltip && tooltip !== "soft") root.setAttribute("data-sv-tooltip", tooltip); else root.removeAttribute("data-sv-tooltip");
    // The open palette decision (V4): berenjena (default, no scope); mustard and petrol, each with only its primary or with the
    // whole palette derived from it, and mustard's ink (ui/styles/tokens.css data-sv-palette, data-sv-mustard-text; the app's own switch
    // is lib/palette.ts). A palette option brings its own primary: the Primary switch steps aside (above).
    applyPalette(root, palette ?? "berenjena", mustardText ?? "noche");
    // The open icon-set decision (V2): today's set (default, no attribute), or a candidate at its own line or the room's
    // (data-sv-icons, data-sv-icon-line: every icon reads them, @sidevoice/ui/icons; the app's own switch is lib/icon-set.ts).
    applyIconSet(root, icons ?? "current", iconLine ?? "set");
    // The open field-error decision (V8): A the sentence as text under the control (default, no attribute), B a compact danger
    // inline Alert there (data-sv-field-error, which every Field's error reads; the app's own switch is lib/field-error-look.ts).
    applyFieldErrorLook(root, fieldError ?? "text");
    // The open room-composition decision (V3): today's (default, no attribute), or an option's scope (data-sv-shell, whose tokens the
    // room's stylesheets read: styles/app.css "The room's composition"; the app's own switch is lib/shell.ts). Every room story wears it.
    applyShell(root, shell ?? "current");
    // The open call-bar decision (V7): today's (default, no attribute), or an option's scope (data-sv-callbar, which the call bar's
    // rules read: features/call/call-view.css "the call bar's options"; the app's own switch is lib/callbar.ts). Every bar wears it.
    applyCallbar(root, callbar ?? "current");
    // The open person-bubble decision (T40): white as the agent's (default, no attribute), the accent's soft fill, or the palette's
    // person fill (data-sv-person-bubble, which the transcript's and the stage's person bubbles read; the app's own switch is
    // lib/person-bubble.ts).
    applyPersonBubble(root, personBubble ?? "white");
  }, [theme, motion, primary, roles, tooltip, palette, mustardText, icons, iconLine, fieldError, shell, callbar, personBubble]);
  const column = (which: "light" | "dark", node: ReactNode) => (
    <div className="catalogue-column" data-theme={which} key={which}>{node}</div>
  );
  // A component with a natural width of its own (parameters.catalogue.width) keeps it in a narrow frame: the frame scrolls, the
  // component is never squeezed.
  const width = (context.parameters.catalogue as { width?: number } | undefined)?.width;
  const room = (node: ReactNode) => (width ? <div style={{ minWidth: width }}>{node}</div> : node);
  const story = room(<Story key={language} />);
  return (
    <TooltipProvider>
      {theme === "both"
        ? <div className="catalogue-columns">{column("light", story)}{column("dark", room(<Story key={language + "-dark"} />))}</div>
        : column(theme, story)}
    </TooltipProvider>
  );
};

const preview: Preview = {
  decorators: [withRoom],
  globalTypes: {
    theme: {
      description: "Theme",
      toolbar: { title: "Theme", icon: "contrast", dynamicTitle: true, items: [
        { value: "light", title: "Light", icon: "sun" },
        { value: "dark", title: "Dark", icon: "moon" },
        { value: "both", title: "Light + dark", icon: "sidebyside" },
      ] },
    },
    locale: {
      description: "Interface language",
      toolbar: { title: "Language", icon: "globe", dynamicTitle: true, items: UI_LANGUAGES.map((value) => ({ value, title: `${languageName(value)} (${value})` })) },
    },
    motion: {
      description: "Motion (data-motion)",
      toolbar: { title: "Motion", icon: "play", dynamicTitle: true, items: [
        { value: "gpu", title: "Moving (GPU)" },
        { value: "still", title: "Still (reduced motion)" },
      ] },
    },
    primary: {
      description: "Primary button colour (open decision, web#644)",
      toolbar: { title: "Primary", icon: "paintbrush", dynamicTitle: true, items: [
        { value: "brand", title: "A · berenjena (recommended)" },
        { value: "ink", title: "B · ink in the product" },
        { value: "white", title: "C · white (light)" },
        { value: "plum", title: "D · plum (light)" },
        { value: "mustard", title: "E · mustard (light)" },
        { value: "petrol", title: "F · petrol (light)" },
      ] },
    },
    tooltip: {
      description: "Tooltip colour (open decision, V6)",
      toolbar: { title: "Tooltip", icon: "comment", dynamicTitle: true, items: [
        { value: "soft", title: "A · soft lavender (today)" },
        { value: "ink", title: "B · ink" },
        { value: "surface", title: "C · raised white" },
        { value: "brand", title: "D · berenjena" },
      ] },
    },
    palette: {
      description: "Brand palette (open decision, V4): primary only, or the whole palette derived from it",
      toolbar: { title: "Palette", icon: "paintbrushalt", dynamicTitle: true, items: [
        { value: "berenjena", title: "Berenjena (today)" },
        { value: "mustard", title: "Mustard · primary only" },
        { value: "mustard-full", title: "Mustard · full palette" },
        { value: "petrol", title: "Petrol · primary only" },
        { value: "petrol-full", title: "Petrol · full palette" },
      ] },
    },
    mustardText: {
      description: "The ink on mustard's fill (open decision, V4)",
      toolbar: { title: "Mustard text", icon: "type", dynamicTitle: true, items: [
        { value: "noche", title: "Noche (today)" },
        { value: "umber", title: "Umber" },
        { value: "ink", title: "Ink" },
      ] },
    },
    icons: {
      description: "Icon set (open decision, V2)",
      toolbar: { title: "Icons", icon: "star", dynamicTitle: true, items: [
        { value: "current", title: "A · today (lucide + hand-drawn)" },
        { value: "phosphor", title: "B · Phosphor" },
        { value: "hugeicons", title: "C · Hugeicons" },
        { value: "tabler", title: "D · Tabler" },
      ] },
    },
    iconLine: {
      description: "A candidate icon set's line (open decision, V2): its own, or the room's 2.2",
      toolbar: { title: "Icon line", icon: "edit", dynamicTitle: true, items: [
        { value: "set", title: "The set's own line" },
        { value: "room", title: "The room's line (2.2)" },
      ] },
    },
    fieldError: {
      description: "Field errors (open decision, V8)",
      toolbar: { title: "Field errors", icon: "alert", dynamicTitle: true, items: [
        { value: "text", title: "A · text under the control (today)" },
        { value: "alert", title: "B · compact inline Alert" },
      ] },
    },
    shell: {
      description: "How the room's columns meet (open decision, V3)",
      toolbar: { title: "Shell", icon: "sidebaralt", dynamicTitle: true, items: [
        { value: "current", title: "Today (cut-and-paste panels)" },
        { value: "canvas", title: "Canvas · inset cards" },
        { value: "panes", title: "Panes · edge to edge" },
        { value: "float", title: "Float · the stage raised" },
      ] },
    },
    callbar: {
      description: "How the call bar is drawn (open decision, V7)",
      toolbar: { title: "Call bar", icon: "component", dynamicTitle: true, items: [
        { value: "current", title: "Today (tray of sunken buttons)" },
        { value: "dock", title: "Dock · one raised dock, grouped" },
        { value: "pill", title: "Pill · minimal floating pill" },
        { value: "stage", title: "Stage · the stage card's foot" },
      ] },
    },
    personBubble: {
      description: "The person's bubble (open decision, T40)",
      toolbar: { title: "Person bubble", icon: "comment", dynamicTitle: true, items: [
        { value: "white", title: "A · white, as the agent's (today)" },
        { value: "soft", title: "B · the accent's soft fill" },
        { value: "fill", title: "C · the palette's person fill" },
      ] },
    },
    roles: {
      description: "Tag every button with its role (variant)",
      toolbar: { title: "Roles", icon: "tag", dynamicTitle: true, items: [
        { value: "off", title: "Roles hidden" },
        { value: "on", title: "Roles shown" },
      ] },
    },
  },
  initialGlobals: { theme: "light", locale: "en", motion: "gpu", primary: "brand", tooltip: "soft", palette: "berenjena", mustardText: "noche", icons: "current", iconLine: "set", fieldError: "text", shell: "current", callbar: "current", personBubble: "white", roles: "off" },
  parameters: {
    layout: "padded",
    controls: { expanded: true, sort: "requiredFirst" },
    // The theme decorator paints the background; Storybook's own would sit behind it.
    backgrounds: { disable: true },
    a11y: { test: "todo" },
    options: {
      storySort: { order: ["Overview", "Foundations", ["Colour", "Palette options", "Type", "Spacing", "Radii", "Icons", "Icon sets", "Motion"], "Primitives", "Composites", "Product"] },
    },
  },
  tags: ["autodocs"],
};

export default preview;
