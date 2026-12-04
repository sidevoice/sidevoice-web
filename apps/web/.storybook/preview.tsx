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
import { applyCardAvatar, applyCardMuted, applyCardOffline, type CardAvatar, type CardMuted, type CardOffline } from "../src/lib/card-avatar";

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
  // A story that shows the floating card's avatar options side by side (parameters.cardAvatarFrames) frames each in its own scope:
  // the page's root keeps today's there, so no frame wears the toolbar's option over its own (a Scope).
  const cardAvatar = context.parameters.cardAvatarFrames ? "current" : context.globals.cardAvatar as CardAvatar;
  const cardMuted = context.parameters.cardAvatarFrames ? "foot" : context.globals.cardMuted as CardMuted;
  const cardOffline = context.parameters.cardAvatarFrames ? "today" : context.globals.cardOffline as CardOffline;
  // Before the story renders: every component reads its words as it draws.
  setUiLanguage(language);
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-theme", theme === "dark" ? "dark" : "light");
    root.setAttribute("data-motion", motion);
    // Roles: tags every button with its variant (catalogue.css), to review which role each action has.
    if (roles) root.setAttribute("data-sv-roles", ""); else root.removeAttribute("data-sv-roles");
    // The open decisions on the floating card's avatar format: today's compact card and the mark at the feet (default, no
    // attributes), or an option (data-sv-card-avatar, data-sv-card-muted: lib/card-avatar.ts, the card page's own switches too).
    applyCardAvatar(root, cardAvatar ?? "current");
    applyCardMuted(root, cardMuted ?? "foot");
    applyCardOffline(root, cardOffline ?? "today");
  }, [theme, motion, roles, cardAvatar, cardMuted, cardOffline]);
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
    cardAvatar: {
      description: "The floating card's avatar format: where its controls come out (open decision)",
      toolbar: { title: "Card avatar", icon: "user", dynamicTitle: true, items: [
        { value: "current", title: "Today · compact card under the creature" },
        { value: "arc", title: "A · arc round the creature's lower half" },
        { value: "pill", title: "B · pill out from under its feet" },
        { value: "rails", title: "C · rails at its flanks" },
        { value: "orbit", title: "D · orbit (conversations on an arc over it)" },
        { value: "orbit-arc", title: "D2 · one open arc (conversations … ×)" },
        { value: "orbit-split", title: "D3 · two arcs (conversations over, controls under)" },
        { value: "orbit-bloom", title: "D4 · compact orbit, ⋯ blooms the rest" },
        { value: "orbit-strip", title: "D5 · conversations strip over, controls arc under" },
        { value: "orbit-split-faces", title: "D3a · connected faces over, no ⋯" },
        { value: "orbit-split-card", title: "D3b · list, settings and × over, no ⋯" },
        { value: "orbit-split-mix", title: "D3c · list, two faces and × over, no ⋯" },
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
        { value: "ring-8", title: "On the ring · 8 o'clock" },
        { value: "ring-9", title: "On the ring · 9 o'clock" },
        { value: "ring-10", title: "On the ring · 10 o'clock" },
        { value: "ring-8-in", title: "8 o'clock · inside the ring" },
        { value: "ring-8-out", title: "8 o'clock · outside the ring" },
        { value: "ring-8-small", title: "8 o'clock · smaller" },
        { value: "tuck", title: "Tucked into its silhouette" },
        { value: "pop", title: "8 o'clock · springs in as you mute" },
      ] },
    },
    cardOffline: {
      description: "How the floating card's avatar looks while its call can't reach the agent (open decision)",
      toolbar: { title: "Card offline look", icon: "alert", dynamicTitle: true, items: [
        { value: "today", title: "Today · grey face, nothing said" },
        { value: "sign", title: "Sign · its state line under it" },
        { value: "dim", title: "Dimmed · a status pill over its feet" },
        { value: "wanted", title: "WANTED · the stage's poster in its place" },
        { value: "asleep", title: "Asleep · napping, the sign under it" },
        { value: "chip", title: "Chip · dimmed, a status chip" },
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
  initialGlobals: { theme: "light", locale: "en", motion: "gpu", cardAvatar: "current", cardMuted: "foot", cardOffline: "today", roles: "off" },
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
