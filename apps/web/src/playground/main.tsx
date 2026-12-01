// As the app loads them (src/main.tsx): the avatars' palette and drawing, the bichos, the design tokens and the shared
// components, the page; then the playground's own panel.
import "../styles/tokens.css";
import "../styles/call.css";
import "../styles/bichos.css";
import "../styles/fonts.css";
import "@sidevoice/ui/styles.css";
import "../styles/app.css";
import "./playground.css";
import { createRoot } from "react-dom/client";
// The components' words (@sidevoice/ui), registered before anything draws (i18n/translator.ts).
import "../i18n/translator";
import { startInputModality } from "@sidevoice/ui";
import { readThemePreference, setThemePreference, startPageTheme } from "../lib/theme";
import { startPalette } from "../lib/palette";
import { startIconSet } from "../lib/icon-set";
import { startFieldErrorLook } from "../lib/field-error-look";
import { startShell } from "../lib/shell";
import { startCallbar } from "../lib/callbar";
import { startMicSilentLook } from "../lib/mic-silent-look";
import { startUnpairedLook } from "../lib/unpaired-look";
import { startPersonBubble } from "../lib/person-bubble";
import { startPopoverLook } from "../lib/popover-look";
import { startMotion } from "../lib/motion";
import { startTextScale } from "../lib/text-scale";
import { startNativeMenuGuard } from "../lib/native-menu";
import { applyViewport, host } from "../host";
import { Playground, preparePlayground } from "./Playground";
import { applyPrefs, readPrefs, writePrefs } from "./DevPanel";

/* The playground (playground.html, `npm run playground:build`): the real app, interactive, on a mock room — no room, no
 * core, no provider. Built as a static bundle of its own (vite.playground.config.ts) to be served by any static server.
 * `?host=browser|app` says whose page it is (the panel keeps the choice); `?setup=1` opens the first-run setup. */

const params = new URLSearchParams(location.search);
const prefs = readPrefs();
const asked = params.get("host");
const kind = asked === "browser" || asked === "app" ? asked : prefs.host;
// Light, the first time: after that, what Settings or the panel chose.
if (!prefs.started && readThemePreference() === "system") setThemePreference("light");
writePrefs({ ...prefs, host: kind, started: true });

startPageTheme();
startPalette();
startIconSet();
startFieldErrorLook();
startShell();
startCallbar();
startMicSilentLook();
startUnpairedLook();
startPersonBubble();
startPopoverLook();
startMotion();
startTextScale();
startInputModality();
// The browser's own menu stays out, as in the app; Alt with the secondary click still reaches Inspect.
startNativeMenuGuard(document, { inspect: true });
applyPrefs(document.documentElement, prefs);

const { mock } = preparePlayground(kind);
applyViewport(document, host().identity.build !== null);
createRoot(document.getElementById("root")!).render(<Playground mock={mock} setup={params.has("setup")} />);
