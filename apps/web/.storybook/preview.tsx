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
import { applyShell, type Shell } from "../src/lib/shell";
import { applyCallbar, callbarFor, type Callbar } from "../src/lib/callbar";
import { applyMicSilentMark, type MicSilentMark } from "../src/lib/mic-silent-mark";
import { applyDockDevices, type DockDevices } from "../src/lib/dock-devices";
import { applyUnpairedLook, type UnpairedLook } from "../src/lib/unpaired-look";

// As the app starts them (src/main.tsx): focus rings for the keyboard only, and never the browser's own context menu where
// the app has none (`storybook dev` lets Alt with the secondary click through, to Inspect).
startInputModality();
startNativeMenuGuard(document, { inspect: import.meta.env.DEV });

type Theme = "light" | "dark" | "both";
type Motion = "gpu" | "still";

/* The toolbar's switches. Theme: the tokens read `data-theme` on any element, so "both" renders the story twice,
 * side by side. Language: the interface's (`setUiLanguage`), every catalogue the app ships. Motion: the page's own
 * decision (`data-motion`, lib/motion.ts) — "still" is what reduced motion and a machine without a GPU get. The media
 * query `prefers-reduced-motion` itself is the browser's: emulate it in the devtools (Rendering) to see those rules. */
const withRoom: Decorator = (Story, context) => {
  const theme = context.globals.theme as Theme;
  const language = context.globals.locale as string;
  const motion = context.globals.motion as Motion;
  const roles = context.globals.roles === "on";
  const fieldError = context.globals.fieldError as FieldErrorLook;
  const shell = context.globals.shell as Shell;
  // A story that shows every option of the call bar side by side (parameters.callbarFrames) frames each in its own scope: the
  // page's root keeps today's there, so no frame wears the toolbar's option over its own. Elsewhere, the toolbar's call bar left
  // on today's, the one the composition brings with it (float-depth-stage: the stage; lib/shell.ts SHELL_CALLBAR) — unless the
  // story frames its own compositions (parameters.shellFrames), where the toolbar's would put it in every frame.
  const callbar = context.parameters.callbarFrames ? "current"
    : callbarFor((context.globals.callbar as Callbar | undefined) ?? "current", context.parameters.shellFrames ? "current" : shell ?? "current");
  // The same for the silent microphone's mark (parameters.micMarkFrames): the root keeps today's ring, each frame its own.
  const micMark = context.parameters.micMarkFrames ? "ring" : context.globals.micMark as MicSilentMark;
  // The same for the dock's devices trigger (parameters.dockDevicesFrames): the root keeps today's, each frame its own (a Scope).
  const dockDevices = context.parameters.dockDevicesFrames ? "current" : context.globals.dockDevices as DockDevices;
  const unpaired = context.globals.unpaired as UnpairedLook;
  // Before the story renders: every component reads its words as it draws.
  setUiLanguage(language);
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-theme", theme === "dark" ? "dark" : "light");
    root.setAttribute("data-motion", motion);
    // Roles: tags every button with its variant (catalogue.css), to review which role each action has.
    if (roles) root.setAttribute("data-sv-roles", ""); else root.removeAttribute("data-sv-roles");
    // The open field-error decision (V8): A the sentence as text under the control (default, no attribute), B a compact danger
    // inline Alert there, C A without Details and B with them (data-sv-field-error, which every Field's error reads; the app's own
    // switch is lib/field-error-look.ts).
    applyFieldErrorLook(root, fieldError ?? "text");
    // The open room-composition decision (V3): today's (default, no attribute), or an option's scope (data-sv-shell, whose tokens the
    // room's stylesheets read: styles/app.css "The room's composition"; the app's own switch is lib/shell.ts). Every room story wears it.
    applyShell(root, shell ?? "current");
    // The open call-bar decision (V7): today's (default, no attribute), or an option's scope (data-sv-callbar, which the call bar's
    // rules read: features/call/call-view.css "the call bar's options"; the app's own switch is lib/callbar.ts). Every bar wears it.
    applyCallbar(root, callbar);
    // The open decision on the silent microphone's mark on its button: today's ring (default, no attribute), or an option's scope
    // (data-sv-mic-mark, which call-view.css "the silent microphone's mark" reads; the app's own switch is lib/mic-silent-mark.ts).
    applyMicSilentMark(root, micMark ?? "ring");
    // The open decision on the dock's devices trigger: today's button (default, no attribute), or an option (data-sv-dock-devices,
    // which the call bar reads as it draws, the dock alone: lib/dock-devices.ts, the app's own switch too).
    applyDockDevices(root, dockDevices ?? "current");
    // The open unpaired decision (V11): today's join line (default, no attribute), A a notice, B the stage itself
    // (data-sv-unpaired, read the same way; the app's own switch is lib/unpaired-look.ts). A story's frames hold their own.
    applyUnpairedLook(root, unpaired ?? "current");
  }, [theme, motion, roles, fieldError, shell, callbar, micMark, dockDevices, unpaired]);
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
    fieldError: {
      description: "Field errors (open decision, V8)",
      toolbar: { title: "Field errors", icon: "alert", dynamicTitle: true, items: [
        { value: "text", title: "A · text under the control (today)" },
        { value: "alert", title: "B · compact inline Alert" },
        { value: "hybrid", title: "C · text, or the inline Alert where there are Details" },
      ] },
    },
    shell: {
      description: "How the room's columns meet (open decision, V3)",
      toolbar: { title: "Shell", icon: "sidebaralt", dynamicTitle: true, items: [
        { value: "current", title: "Today (cut-and-paste panels)" },
        { value: "canvas", title: "Canvas · inset cards" },
        { value: "panes", title: "Panes · edge to edge" },
        { value: "float", title: "Float · the stage raised" },
        { value: "float-tinted", title: "Float + tinted canvas" },
        { value: "float-glow", title: "Float + stage glow (state halo)" },
        { value: "float-depth", title: "Float + depth (sunken sides, larger corner)" },
        { value: "float-depth-classic-transcript", title: "Float + depth, transcript as today" },
        { value: "float-depth-tinted", title: "Float + depth + tinted canvas" },
        { value: "float-depth-glow", title: "Float + depth + soft stage glow" },
        { value: "float-depth-stage", title: "Float + depth + stage call bar (Call bar on Today)" },
      ] },
    },
    callbar: {
      description: "How the call bar is drawn (open decision, V7)",
      toolbar: { title: "Call bar", icon: "component", dynamicTitle: true, items: [
        { value: "current", title: "Today (tray of sunken buttons)" },
        { value: "dock", title: "Dock · one raised dock, grouped" },
        { value: "pill", title: "Pill · minimal floating pill" },
        { value: "stage", title: "Stage · the stage card's foot" },
        { value: "dock-square", title: "Squarer · dock, 8px corners, straight ends" },
        { value: "tiles", title: "Squarer · labelled tiles (icon over word)" },
        { value: "segmented", title: "Squarer · one segmented bar" },
        { value: "outline", title: "Squarer · outlined squares, no tray (lightest)" },
        { value: "block", title: "Squarer · solid ink bar, wide Leave (boldest)" },
      ] },
    },
    micMark: {
      description: "How the microphone's button is marked while it gives no sound (open decision)",
      toolbar: { title: "Mic silent mark", icon: "speaker", dynamicTitle: true, items: [
        { value: "ring", title: "Today · thick warning ring" },
        { value: "none", title: "A · no mark (the notice says it)" },
        { value: "dot", title: "B · small amber corner dot" },
        { value: "tint", title: "C · amber icon, no ring" },
        { value: "dim", title: "D · dimmed mic + warning glyph" },
        { value: "edge", title: "E · thin 1.5px amber edge" },
      ] },
    },
    dockDevices: {
      description: "How the dock opens the microphone and speaker choice (open decision; Call bar on Dock)",
      toolbar: { title: "Dock devices", icon: "chevronsmallup", dynamicTitle: true, items: [
        { value: "current", title: "Today · 44px button (level + chevron)" },
        { value: "caret", title: "A · small caret before the mic (split)" },
        { value: "badge", title: "B · caret badge on the mic" },
        { value: "caret-end", title: "C · small caret after the mic (split)" },
        { value: "menu", title: "D · in the ⋮ menu" },
      ] },
    },
    unpaired: {
      description: "How a device paired with nothing is said (open decision, V11)",
      toolbar: { title: "Unpaired", icon: "link", dynamicTitle: true, items: [
        { value: "current", title: "Today (the join line)" },
        { value: "alert", title: "A · notice with Pair a machine" },
        { value: "stage", title: "B · the stage itself" },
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
  initialGlobals: { theme: "light", locale: "en", motion: "gpu", fieldError: "text", shell: "current", callbar: "current", micMark: "ring", dockDevices: "current", unpaired: "current", roles: "off" },
  parameters: {
    layout: "padded",
    controls: { expanded: true, sort: "requiredFirst" },
    // The theme decorator paints the background; Storybook's own would sit behind it.
    backgrounds: { disable: true },
    a11y: { test: "todo" },
    options: {
      storySort: { order: ["Overview", "Foundations", ["Colour", "Type", "Spacing", "Radii", "Icons", "Motion"], "Primitives", "Composites", "Product"] },
    },
  },
  tags: ["autodocs"],
};

export default preview;
