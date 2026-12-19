import type { MessageKey } from "../../i18n/translator";

/* DESIGN MOCK (design/onboarding-auto-mock, never merged): the automatic first-run setup's seam, as the page would read
 * it. Nothing here installs anything: whoever provides the source (the playground's mock, playground/mock-auto-setup.ts)
 * decides what moves. While nothing is provided, the app draws the current setup (Wizard) and the current Settings. */

/** What the setup gets ready, in the order it does it: this computer's service (the desktop app only), then the three
 *  models the engine recommends for this device — the end of turn (small, first), transcription, the voice. */
export type AutoItemId = "service" | "end-of-turn" | "stt" | "tts";
export type AutoItemState = "queued" | "active" | "paused" | "failed" | "done";

export interface AutoItem {
  id: AutoItemId;
  /** The recommended model's id; none for the service. */
  model: string | null;
  state: AutoItemState;
  /** Bytes received of `total`; a total of 0 says nothing measurable (the service's steps). */
  received: number;
  total: number;
  /** The service's step as it stands (`localInstall.step.*`). */
  step?: MessageKey;
  /** Why it failed, from the catalogue. */
  error?: MessageKey;
}

export interface AutoSetupSnapshot { started: boolean; items: AutoItem[] }

export interface AutoSetupSource {
  subscribe(listener: () => void): () => void;
  getSnapshot(): AutoSetupSnapshot;
  /** Starts everything that needs nobody; a second call does nothing. */
  start(): void;
  retry(id: AutoItemId): void;
}

/** The open design questions, as the playground's panel sets them (one per question; removed once decided). */
export interface AutoSetupDesign {
  /** One screen that does it all, or a short sequence of Continue screens. */
  flow: "automatic" | "steps";
  /** Detected agents connected without asking, or listed with Connect. */
  agents: "automatic" | "ask";
}

let provided: { source: AutoSetupSource; design: AutoSetupDesign } | null = null;

export function provideAutoSetup(value: { source: AutoSetupSource; design: AutoSetupDesign } | null) { provided = value; }

/** The mock's source and design, where one was provided. */
export function autoSetup() { return provided; }
