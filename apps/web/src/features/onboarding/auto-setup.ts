import type { MessageKey } from "../../i18n/translator";

/* DESIGN MOCK (design/onboarding-auto-mock, never merged): the automatic first-run setup's seam, as the page would read
 * it. Nothing here installs anything: whoever provides the source (the playground's mock, playground/mock-auto-setup.ts)
 * decides what moves. While nothing is provided, the app draws the current setup (Wizard) and the current Settings. */

/** What the setup gets ready, in the order it does it: the three models the engine recommends for this device — the end of
 *  turn (small, first), transcription, the voice. (This computer's service and its agents are today's steps, before.) */
export type AutoItemId = "end-of-turn" | "stt" | "tts";
export type AutoItemState = "queued" | "active" | "paused" | "failed" | "done";

export interface AutoItem {
  id: AutoItemId;
  /** The recommended model's id. */
  model: string | null;
  state: AutoItemState;
  /** Bytes received of `total`. */
  received: number;
  total: number;
  /** Why it failed, from the catalogue. */
  error?: MessageKey;
}

export interface AutoSetupSnapshot { started: boolean; items: AutoItem[] }

export interface AutoSetupSource {
  subscribe(listener: () => void): () => void;
  getSnapshot(): AutoSetupSnapshot;
  /** Starts getting the models ready; a second call does nothing. */
  start(): void;
  retry(id: AutoItemId): void;
}

/** The open design questions, as the playground's panel sets them (one per question; removed once decided). */
export interface AutoSetupDesign {
  /** After the mode choice, the progress screen alone (the microphone asked in it), or a short sequence of Continue screens. */
  flow: "automatic" | "steps";
}

let provided: { source: AutoSetupSource; design: AutoSetupDesign } | null = null;

export function provideAutoSetup(value: { source: AutoSetupSource; design: AutoSetupDesign } | null) { provided = value; }

/** The mock's source and design, where one was provided. */
export function autoSetup() { return provided; }
