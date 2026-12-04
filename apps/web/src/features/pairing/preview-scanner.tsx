import type { CSSProperties } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QrCode } from "@sidevoice/ui/primitives";
import type { CodeScan, CodeScannerBridge } from "../../host";

/* A stand-in for the mobile app's camera (`host.codeScanner`), so the scan can be seen and tried where there is no camera: the
 * catalogue's stories (Product/Pairing/Scan a code) and the playground (its "Phone app's camera" row, which offers it as the
 * app's member through the dev harness, src/host/testing.ts). Never the app's: no page code reaches for it, so it is in no build
 * a person runs. As the app draws its camera behind the web view while a scan lasts, this draws a scene behind the page — a
 * laptop on a desk showing the very code it will read (StandInCamera) — outside the body, where the viewfinder's see-through
 * page leaves it in sight. A scan "reads" that code after a moment, or comes to what it is told to; Cancel ends it at once. */

/** What a scan comes to: a Sidevoice code (`code`), another QR's text (`other`), the camera taken away, none to scan with, a
 *  camera that fails (its scan rejects, which the contract says it never does), or nothing until Cancel (`never`: the
 *  viewfinder as it waits). */
export type StandInOutcome = "code" | "other" | "denied" | "unavailable" | "failed" | "never";

export interface StandInOptions {
  /** What the system says when the camera is asked for: `prompt` and `denied` keep the viewfinder from opening. */
  permission?: "granted" | "prompt" | "denied";
  outcome?: StandInOutcome;
  /** How long a scan takes to come to its outcome. */
  after?: number;
  /** The code a scan reads (the playground's own, which pairs with its mock); a sample one by default. */
  code?: () => string;
  /** The scene behind the page while a scan lasts (true by default): off in a test's DOM. */
  scene?: boolean;
}

const SCAN_TIME_MS = 2500;
const OTHER_QR = "https://example.com/menu";

/** A pairing code as `npx sidevoice pair-device` prints it, for a machine that is not there: ten minutes left. */
export function sampleScanCode(): string {
  const payload = { v: 1, fp: "A".repeat(43), host: "Workstation", urls: ["https://workstation.example:8768"], secret: "preview",
    exp: Math.floor(Date.now() / 1000) + 600 };
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  return "SV1." + btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const DESK: CSSProperties = { position: "absolute", inset: 0, display: "grid", placeItems: "center", overflow: "hidden", pointerEvents: "none",
  background: "radial-gradient(ellipse at 50% 38%, #6b6f78 0, #34363c 58%, #1d1e22 100%)" };
const LAPTOP: CSSProperties = { display: "grid", placeItems: "center", padding: "6%", borderRadius: 14, rotate: "-3deg",
  background: "linear-gradient(160deg, #2b2d33, #121317)", boxShadow: "0 0 0 2px #3c3f46, 0 30px 60px rgb(0 0 0 / 55%)" };

/** What the stand-in camera sees: a laptop on a desk, the QR of `value` on its screen (the product's QrCode), a little turned. */
export function StandInCamera({ value, size = 168 }: { value: string; size?: number }) {
  return <div style={DESK} aria-hidden><div style={LAPTOP}><QrCode value={value} size={size} showValue={false} /></div></div>;
}

/** The scene behind the page while a scan lasts: fixed to the screen under everything (z-index -1 of the root), a child of the
 *  root, not of the body the see-through page hides. */
function showScene(value: string): () => void {
  const layer = document.createElement("div");
  layer.setAttribute("data-stand-in-camera", "");
  Object.assign(layer.style, { position: "fixed", inset: "0", zIndex: "-1", pointerEvents: "none" });
  document.documentElement.appendChild(layer);
  const root: Root = createRoot(layer);
  root.render(<StandInCamera value={value} size={Math.round(Math.min(window.innerWidth, window.innerHeight) * 0.34)} />);
  // Taken away after the moment it is asked to: a scan is often cancelled from a component's cleanup, while React renders.
  return () => { setTimeout(() => { layer.remove(); root.unmount(); }, 0); };
}

export function previewScanner({ permission = "granted", outcome = "code", after = SCAN_TIME_MS, code = sampleScanCode, scene = true }: StandInOptions = {}): CodeScannerBridge {
  let end: ((result: CodeScan) => void) | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let hide: (() => void) | null = null;
  const finish = (result: CodeScan) => {
    clearTimeout(timer);
    hide?.(); hide = null;
    const done = end; end = null; done?.(result);
  };
  return {
    permission: async () => permission,
    request: async () => permission,
    scan: () => new Promise<CodeScan>((resolve, reject) => {
      // One scan at a time, as the app's: a new one ends the one before, cancelled.
      finish({ status: "cancelled" });
      end = resolve;
      const text = outcome === "other" ? OTHER_QR : code();
      if (scene && typeof document !== "undefined") hide = showScene(text);
      if (outcome === "never") return;
      if (outcome === "failed") { timer = setTimeout(() => { hide?.(); hide = null; end = null; reject(new Error("camera failed")); }, after); return; }
      timer = setTimeout(() => finish(outcome === "code" || outcome === "other" ? { status: "scanned", text } : { status: outcome }), after);
    }),
    cancel: async () => finish({ status: "cancelled" }),
    openSettings: async () => {},
  };
}
