// The avatars' palette (styles/tokens.css) and drawing (styles/call.css), then the design tokens, which win, and the shared
// components (both @sidevoice/ui/styles.css, after the brand's typeface), and the page — before anything that imports a feature, so each feature's own CSS comes after them and
// wins a tie against a shared component's.
import "./styles/tokens.css";
import "./styles/call.css";
// The bichos (the conversations' agents) and their stage: before the design tokens, which win a tie.
import "./styles/bichos.css";
import "./styles/fonts.css";
import "@sidevoice/ui/styles.css";
import "./styles/app.css";
import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import { Alert, Button } from "@sidevoice/ui/primitives";
import { RefreshIcon } from "@sidevoice/ui/icons";
import { translator } from "./i18n/translator";

import { startPageTheme } from "./lib/theme";
import { startFieldErrorLook } from "./lib/field-error-look";
import { startShell } from "./lib/shell";
import { startCallbar } from "./lib/callbar";
import { startMicSilentMark } from "./lib/mic-silent-mark";
import { startDockDevices } from "./lib/dock-devices";
import { startUnpairedLook } from "./lib/unpaired-look";
import { startMotion } from "./lib/motion";
import { startTextScale } from "./lib/text-scale";
import { startInputModality } from "@sidevoice/ui";
import { startNativeMenuGuard } from "./lib/native-menu";
import { forgetVariant } from "./lib/variants";
import { applyViewport, host } from "./host";

// Uncaught errors are reported to the room before anything else is loaded: the controller owns the
// socket, so until it exists the reports wait here.
window.sidevoiceClientErrors = [];
function report(kind: string, message: string, stack?: string) {
  const entry = { kind, message, stack: stack ?? "", component: "" };
  if (window.sidevoiceReportError) window.sidevoiceReportError(entry);
  else window.sidevoiceClientErrors?.push(entry);
}
window.addEventListener("error", (event) => report("uncaught", event.message, event.error?.stack));
window.addEventListener("unhandledrejection", (event) => {
  const reason = event.reason as { message?: string; stack?: string } | undefined;
  report("unhandled-rejection", String(reason?.message ?? event.reason), reason?.stack);
});

// What the page may zoom: the native phone app not at all, iOS Safari not by focusing a field (host/viewport.ts).
applyViewport(document, host().identity.build !== null);

// The theme this device chose in Settings, else the system's (lib/theme.ts).
startPageTheme();
// How a field says its error: as text under it, unless the variants store picks the open option B (lib/field-error-look.ts).
startFieldErrorLook();
// How the room's columns meet: today's, unless the variants store picks one of the open compositions (lib/shell.ts).
startShell();
// How the call bar is drawn: today's, unless the variants store picks one of the open options (lib/callbar.ts).
startCallbar();
// How the microphone's button is marked while it gives no sound: today's ring, unless the variants store picks one of the open
// options (lib/mic-silent-mark.ts).
startMicSilentMark();
// How the dock opens the microphone and speaker choice: today's button, unless the variants store picks one of the open options
// (lib/dock-devices.ts; the dock alone draws them).
startDockDevices();
// How a device paired with nothing is said: today's join line, unless the variants store picks A or B (lib/unpaired-look.ts).
startUnpairedLook();
// Whether its drawings move: only where the GPU moves them (lib/motion.ts).
startMotion();
// The phone's text size, which the type tokens follow (lib/text-scale.ts).
startTextScale();
// Focus rings for the keyboard only (lib/input-modality.ts), and never the browser's own context menu (lib/native-menu.ts):
// a development build lets Alt with the secondary click through, to Inspect.
startInputModality();
startNativeMenuGuard(document, { inspect: import.meta.env.DEV });

const root = createRoot(document.getElementById("root")!);

// Decided variants: their stored choice is inert, and goes.
forgetVariant("unrunnable-models");
forgetVariant("conversationsToggle");
forgetVariant("sidebarBrand");
forgetVariant("update-notice");
forgetVariant("update-notice-look");
forgetVariant("palette");
forgetVariant("mustardText");
forgetVariant("icons");
forgetVariant("icon-line");
forgetVariant("person-bubble");
forgetVariant("popover-look");
forgetVariant("mic-silent-look");

declare const __BUILD_ID__: string;
const buildId = typeof __BUILD_ID__ === "string" ? __BUILD_ID__ : "dev";
(window as unknown as { sidevoiceBuildId?: string }).sidevoiceBuildId = buildId;

try {
  root.render(<App />);
} catch (error) {
  // What it threw is no sentence for people: behind Details.
  const message = error instanceof Error ? error.message : String(error);
  const t = translator();
  // Retry is the page's only way back: put away by its ×, the alert leaves it, never an empty page.
  const retry = <Button variant="secondary" size="sm" onClick={() => location.reload()}><RefreshIcon />{t("app.retry")}</Button>;
  root.render(
    <main className="startup-error">
      <Alert tone="danger" live title={t("app.startFailed")} details={message} action={retry} remains={retry} />
    </main>,
  );
}
