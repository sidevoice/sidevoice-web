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
import { startMotion } from "../lib/motion";
import { startTextScale } from "../lib/text-scale";
import { startNativeMenuGuard } from "../lib/native-menu";
import { applyViewport, host } from "../host";
import { Playground, preparePlayground, readNotice } from "./Playground";
import { readPrefs, writePrefs } from "./DevPanel";
import { setUiLanguage } from "../i18n/translator";

/* The playground (playground.html, `npm run playground:build`): the real app, interactive, on a mock room — no room, no
 * core, no provider. Built as a static bundle of its own (vite.playground.config.ts) to be served by any static server.
 * `?host=browser|app` says whose page it is (the panel keeps the choice); `?setup=1` opens the first-run setup;
 * `?lang=es` the interface's language; `?notice=hint|line|alert` where connecting a provider says what it is sent, and
 * `?open=providers` opens Settings › Providers with nothing connected. */

const params = new URLSearchParams(location.search);
const prefs = readPrefs();
const asked = params.get("host");
const kind = asked === "browser" || asked === "app" ? asked : prefs.host;
// Light, the first time: after that, what Settings or the panel chose.
if (!prefs.started && readThemePreference() === "system") setThemePreference("light");
writePrefs({ ...prefs, host: kind, started: true });

startPageTheme();
startMotion();
startTextScale();
startInputModality();
// The browser's own menu stays out, as in the app; Alt with the secondary click still reaches Inspect.
startNativeMenuGuard(document, { inspect: true });

const { mock } = preparePlayground(kind, prefs.camera);
applyViewport(document, host().identity.build !== null);
const language = params.get("lang");
if (language) { setUiLanguage(language); mock.store.patch({ uiLanguage: language }); }
createRoot(document.getElementById("root")!).render(<Playground mock={mock} setup={params.has("setup")} notice={readNotice(params.get("notice"))} providers={params.get("open") === "providers"} />);
