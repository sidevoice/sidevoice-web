import "../styles/tokens.css";
import "../styles/call.css";
import "../styles/bichos.css";
import "../styles/fonts.css";
import "@sidevoice/ui/styles.css";
import "../styles/app.css";
import { createRoot } from "react-dom/client";
import { TranscriptWindow } from "./TranscriptWindow";
import { callControlsHost, type CallCommand, type CallControlsHost } from "../call-controls/host";
import { createCardRoom } from "../call-controls/card-room";
import { RoomProvider } from "../app/RoomProvider";
import { SETTINGS_STORAGE_KEY, setUiLanguage, translator } from "../i18n/translator";
import { applyTheme, readThemePreference, THEME_KEY } from "../lib/theme";
import { startMotion } from "../lib/motion";
import { startInputModality } from "@sidevoice/ui";
import { startNativeMenuGuard } from "../lib/native-menu";
import { cardLanguage } from "../call-controls/i18n";

/* The transcript window's page (transcript.html): the desktop app loads it in the transcript's own overlay window and gives it the same
 * seam it gives the card (call-controls/host.ts): the call relayed to it (its facts, the room's messages among them) and its commands
 * carried back (the head's × is `toggle-transcript`). The room's page base (styles/app.css: the window's whole height, the messages
 * scrolling in it); the theme, the language and the motion as the card follows them (call-controls/main.tsx). Outside the app the seam
 * is absent and the page shows nothing. */
const host = callControlsHost();
if (host) {
  const room = createCardRoom((command: CallCommand) => host.run(command));
  const fed: CallControlsHost = { ...host, subscribe: (listener) => host.subscribe((state) => { room.apply(state); listener(state); }) };
  fed.subscribe(() => {});
  const root = createRoot(document.getElementById("root")!);
  let stopTheme = applyTheme(readThemePreference());
  startMotion();
  startInputModality();
  startNativeMenuGuard(document, { inspect: import.meta.env.DEV });
  const render = () => {
    const language = cardLanguage();
    setUiLanguage(language);
    root.render(<RoomProvider store={room.store} runtime={false}><TranscriptWindow onClose={() => host.run({ command: "toggle-transcript" })} t={translator(language)} /></RoomProvider>);
  };
  render();
  window.addEventListener("storage", (event) => {
    if (event.key === null || event.key === THEME_KEY) { stopTheme(); stopTheme = applyTheme(readThemePreference()); }
    if (event.key === null || event.key === SETTINGS_STORAGE_KEY) render();
  });
}
