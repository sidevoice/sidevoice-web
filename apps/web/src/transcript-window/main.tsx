import "../styles/tokens.css";
import "../styles/call.css";
import "../styles/bichos.css";
import "../styles/fonts.css";
import "@sidevoice/ui/styles.css";
import { createRoot } from "react-dom/client";
import { TranscriptWindow } from "./TranscriptWindow";
import { callControlsHost, type CallCommand, type CallControlsHost } from "../call-controls/host";
import { createCardRoom } from "../call-controls/card-room";
import { RoomProvider } from "../app/RoomProvider";
import { setUiLanguage, translator } from "../i18n/translator";
import { applyTheme, readThemePreference } from "../lib/theme";
import { startInputModality } from "@sidevoice/ui";
import { startNativeMenuGuard } from "../lib/native-menu";
import { cardLanguage } from "../call-controls/i18n";

/* The transcript window's page (transcript.html): the desktop app loads it in the transcript's own overlay window and gives it the same
 * seam it gives the card (call-controls/host.ts): the call relayed to it (its facts, the room's messages among them) and its commands
 * carried back (the head's × is `toggle-transcript`). Outside the app the seam is absent and the page shows nothing. */
const host = callControlsHost();
if (host) {
  const room = createCardRoom((command: CallCommand) => host.run(command));
  const guarded: CallControlsHost = { ...host, subscribe: (listener) => host.subscribe((state) => { room.apply(state); listener(state); }) };
  guarded.subscribe(() => {});
  applyTheme(readThemePreference());
  startInputModality();
  startNativeMenuGuard(document, { inspect: import.meta.env.DEV });
  const language = cardLanguage();
  setUiLanguage(language);
  createRoot(document.getElementById("root")!).render(
    <RoomProvider store={room.store} runtime={false}><TranscriptWindow onClose={() => host.run({ command: "toggle-transcript" })} t={translator(language)} /></RoomProvider>);
}
