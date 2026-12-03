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

import { TooltipProvider } from "@sidevoice/ui/primitives";
import { startInputModality } from "@sidevoice/ui";
import { startNativeMenuGuard } from "../src/lib/native-menu";
import { UI_LANGUAGES, languageName, setUiLanguage } from "../src/i18n/translator";
import { applyDockDevices, type DockDevices } from "../src/lib/dock-devices";
import { applyCaptionsChoice, applyCaptionsLook, type CaptionsChoice, type CaptionsLook } from "../src/lib/captions-look";
import { applyLevelDisplay, type LevelDisplay } from "../src/lib/level-display";
import { applyCardAvatar, applyCardMuted, type CardAvatar, type CardMuted } from "../src/lib/card-avatar";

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
  // A story that shows every option of the dock's devices trigger side by side (parameters.dockDevicesFrames) frames each in its own
  // scope: the page's root keeps today's there, so no frame wears the toolbar's option over its own (a Scope).
  const dockDevices = context.parameters.dockDevicesFrames ? "current" : context.globals.dockDevices as DockDevices;
  // The same for the captions' look and where they are chosen (parameters.captionsFrames: a story that draws every option in its own
  // scope keeps the page's root at today's).
  const captionsLook = context.parameters.captionsFrames ? "current" : context.globals.captionsLook as CaptionsLook;
  const captionsChoice = context.parameters.captionsFrames ? "toggle" : context.globals.captionsChoice as CaptionsChoice;
  // The same for where the microphone's level shows (parameters.levelDisplayFrames).
  const levelDisplay = context.parameters.levelDisplayFrames ? "current" : context.globals.levelDisplay as LevelDisplay;
  // The same for the floating card's avatar controls and its muted mark (parameters.cardAvatarFrames).
  const cardAvatar = context.parameters.cardAvatarFrames ? "current" : context.globals.cardAvatar as CardAvatar;
  const cardMuted = context.parameters.cardAvatarFrames ? "foot" : context.globals.cardMuted as CardMuted;
  // Before the story renders: every component reads its words as it draws.
  setUiLanguage(language);
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-theme", theme === "dark" ? "dark" : "light");
    root.setAttribute("data-motion", motion);
    // Roles: tags every button with its variant (catalogue.css), to review which role each action has.
    if (roles) root.setAttribute("data-sv-roles", ""); else root.removeAttribute("data-sv-roles");
    // The open decision on the dock's devices trigger: today's button (default, no attribute), or an option (data-sv-dock-devices,
    // which the room's call bar reads as it draws: lib/dock-devices.ts, the app's own switch too).
    applyDockDevices(root, dockDevices ?? "current");
    // The open decisions on captions: today's look and today's lone button (default, no attributes), or an option
    // (data-sv-captions, data-sv-captions-choice: lib/captions-look.ts, the app's own switches too).
    applyCaptionsLook(root, captionsLook ?? "current");
    applyCaptionsChoice(root, captionsChoice ?? "toggle");
    // The open decision on where the microphone's level shows: today's (the bar and the turn bubble both; no attribute), or an option
    // (data-sv-level-display, which the call bar and the turn bubble read as they draw: lib/level-display.ts).
    applyLevelDisplay(root, levelDisplay ?? "current");
    // The open decisions on the floating card's avatar format: today's compact card and the mark at the feet (default, no
    // attributes), or an option (data-sv-card-avatar, data-sv-card-muted: lib/card-avatar.ts, the card page's own switches too).
    applyCardAvatar(root, cardAvatar ?? "current");
    applyCardMuted(root, cardMuted ?? "foot");
  }, [theme, motion, roles, dockDevices, captionsLook, captionsChoice, levelDisplay, cardAvatar, cardMuted]);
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
    dockDevices: {
      description: "How the call bar (the dock) opens the microphone and speaker choice (open decision)",
      toolbar: { title: "Dock devices", icon: "chevronsmallup", dynamicTitle: true, items: [
        { value: "current", title: "Today · 44px button (level + chevron)" },
        { value: "caret", title: "A · small caret before the mic (split)" },
        { value: "badge", title: "B · caret badge on the mic" },
        { value: "caret-end", title: "C · small caret after the mic (split)" },
        { value: "menu", title: "D · in the ⋮ menu" },
      ] },
    },
    captionsLook: {
      description: "How captions look on the call's stage (open decision)",
      toolbar: { title: "Captions", icon: "comment", dynamicTitle: true, items: [
        { value: "current", title: "Today · white cards under the creature" },
        { value: "lower-third", title: "A · lower third (one dark box, names)" },
        { value: "split", title: "B · split (agent under it, you in the corner)" },
        { value: "karaoke", title: "C · karaoke (light band, words appear)" },
        { value: "minimal", title: "D · minimal (plain text over a shade)" },
        { value: "bubble", title: "E · comic balloons" },
      ] },
    },
    captionsChoice: {
      description: "Where a person chooses whose captions show and their size (open decision)",
      toolbar: { title: "Captions choice", icon: "filter", dynamicTitle: true, items: [
        { value: "toggle", title: "Today · the button alone (on/off)" },
        { value: "menu", title: "Menu · caret beside the captions button" },
        { value: "settings", title: "Settings › Call › Captions" },
      ] },
    },
    levelDisplay: {
      description: "Where the microphone's level shows while the person speaks (open decision)",
      toolbar: { title: "Level display", icon: "graphbar", dynamicTitle: true, items: [
        { value: "current", title: "Today · bar and turn bubble (twice)" },
        { value: "disc", title: "Disc in the mic only" },
        { value: "bars", title: "Five bars at the mic's start only" },
        { value: "turn", title: "Turn bubble only" },
      ] },
    },
    cardAvatar: {
      description: "The floating card's avatar format: where its controls come out (open decision)",
      toolbar: { title: "Card avatar", icon: "user", dynamicTitle: true, items: [
        { value: "current", title: "Today · compact card under the creature" },
        { value: "arc", title: "A · arc round the creature's lower half" },
        { value: "pill", title: "B · pill out from under its feet" },
        { value: "rails", title: "C · rails at its flanks" },
        { value: "orbit", title: "D · orbit (conversations on an arc over it)" },
      ] },
    },
    cardMuted: {
      description: "Where the floating card's avatar says you are muted, at rest (open decision)",
      toolbar: { title: "Card muted mark", icon: "mute", dynamicTitle: true, items: [
        { value: "foot", title: "Today · at its feet" },
        { value: "side-left", title: "On its side · left" },
        { value: "side-right", title: "On its side · right" },
        { value: "ring-left", title: "On a ring · lower left" },
        { value: "ring-right", title: "On a ring · lower right" },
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
  initialGlobals: { theme: "light", locale: "en", motion: "gpu", dockDevices: "current", captionsLook: "current", captionsChoice: "toggle", levelDisplay: "current", cardAvatar: "current", cardMuted: "foot", roles: "off" },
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
