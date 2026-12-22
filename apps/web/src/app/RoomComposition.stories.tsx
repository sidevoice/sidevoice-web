import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";
import { App } from "./App";
import { BASE_FACTS } from "../journeys/shots";
import { RoomPage } from "../journeys/room-page";
import type { SeededLayout } from "../journeys/catalogue-kit";
import { WORKING_SHOWN_AFTER_MS } from "../state/room-session-state.js";

/* The room's composition, decided (V3 → V3c, operator 2026-12-02: Float + depth; the tokens:
 * styles/app.css "The room's composition"). Three planes: the conversations' column sunk a hair behind a hairline on its inner
 * edge, the canvas round the stage, and the stage raised over it as the one card, its corner 36px and the gutter round it
 * 20px (the call bar's and the room's notices' too). The transcript is a side plane like the conversations', the room's whole height, a hairline on its inner edge: docked
 * beside the call on a desktop, over the call from the right in a compact window, a sheet from the bottom on a phone — one
 * surface in all three (its ground, its edge's colour, its inks; test/transcript-surface-css.test.cjs), only its place, size
 * and corner change. A phone has no column beside the stage: its header is sunk instead, its gutter 12px, its corner 24px.
 * Each frame is the real room, live (the transcript's button, its ×, the rail's toggle); the layout is the story's viewport's,
 * so each story is one screen. Product/Room/RoomShell has the room's other moments. The captions are the catalogue's. */

const THREAD = "fp-nuc|t-web";
const HISTORY = BASE_FACTS.history as Record<string, unknown>[];
/** The agent speaking on the stage while the transcript is read. */
const SPEAKING = { ...BASE_FACTS, botLive: true, karaokeState: { segment: "h-2", from: 0, to: 58 }, history: [HISTORY[0], { ...HISTORY[1], audio: "playing" }] };
/** The agent working, past the moment the room says so. */
const WORKING = { ...BASE_FACTS, harness: { [THREAD]: true }, workingSince: { [THREAD]: 0 }, now: WORKING_SHOWN_AFTER_MS };

function Frame({ caption, height, children }: { caption: string; height: number; children: ReactNode }) {
  return (
    <section aria-label={caption}>
      <p className="catalogue-label">{caption}</p>
      <div style={{ height, borderRadius: 4, outline: "1px solid var(--sv-border)", overflow: "hidden" }}>{children}</div>
    </section>
  );
}

const room = (caption: string, height: number, layout?: SeededLayout, facts: Record<string, unknown> = BASE_FACTS) =>
  () => <Frame caption={caption} height={height}><RoomPage facts={facts} layout={layout} height={height} /></Frame>;

const DESKTOP = { viewport: { value: "desktop", isRotated: false } };
const COMPACT = { viewport: { value: "tablet", isRotated: false } };
const PHONE = { viewport: { value: "mobile2", isRotated: false } };

const meta = {
  title: "Product/Room/Composition",
  component: App,
  tags: ["!autodocs"],
  parameters: { layout: "padded" },
  globals: DESKTOP,
} satisfies Meta<typeof App>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A desktop in a call: the sunk conversations, the stage the one raised card on the canvas, the call bar's tray under it. */
export const Desktop: Story = { render: room("Desktop · the transcript closed", 720) };

/** The transcript docked at the call's right, the agent speaking: a flat plane flush with the room's edges (press its × or
 *  the call bar's button to watch it fade and slide away, .28s). */
export const DesktopTranscript: Story = { name: "Desktop · transcript docked", render: room("Desktop · the transcript docked, the agent speaking", 720, { transcriptOpen: true }, SPEAKING) };

/** The rail and the transcript together: the call between two folded columns, as a desktop under 1200px has it. */
export const DesktopRailTranscript: Story = { name: "Desktop · rail and transcript", render: room("Desktop · the rail and the transcript", 720, { sidebarCollapsed: true, transcriptOpen: true }) };

/** A compact desktop window (560–899px): the transcript over the call from the right, over its scrim — the same window. */
export const CompactTranscript: Story = { name: "Compact window · transcript over the call", globals: COMPACT, render: room("Compact window · the transcript over the call", 760, { transcriptOpen: true }, SPEAKING) };

/** A phone in a call: the sunk header, the stage in a 12px gutter on its 24px corner, the call bar. */
export const Phone: Story = { globals: PHONE, render: room("Phone · the transcript closed", 760) };

/** A phone with the transcript's sheet up from the bottom, the agent working: the docked window's own surface. */
export const PhoneTranscript: Story = { name: "Phone · transcript sheet", globals: PHONE, render: room("Phone · the transcript's sheet, the agent working", 760, { transcriptOpen: true }, WORKING) };
