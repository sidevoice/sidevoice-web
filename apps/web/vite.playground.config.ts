import { copyFileSync, cpSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin, PluginOption, UserConfig } from "vite";
import app from "./vite.config";

/* The playground (playground.html, src/playground): the real app on a mock room, built as a static bundle of its own for
 * any static server, at the root of its own origin. The app's config with three changes: the base is "/", the one input is
 * playground.html, and nothing writes the room's build-id.json (that is the room's page's, in dist/). The public files are
 * also copied under voice/, where the app's stylesheets and sounds name them (/voice/fonts/…), and the page is index.html
 * too, so the server's root serves it. `npm run playground:build`; PLAYGROUND_OUT_DIR sets where it goes. */

const outDir = process.env.PLAYGROUND_OUT_DIR || "playground-dist";
const publicDir = fileURLToPath(new URL("./public", import.meta.url));

const flat = (options: PluginOption[] | PluginOption | undefined): PluginOption[] =>
  Array.isArray(options) ? options.flatMap(flat) : options ? [options] : [];
const named = (option: PluginOption, name: string) => !!option && typeof option === "object" && "name" in option && option.name === name;

let out = "";
const playgroundFiles: Plugin = {
  name: "sidevoice-playground-files",
  apply: "build",
  configResolved(resolved) { out = path.resolve(resolved.root, resolved.build.outDir); },
  // After the bundle is written (not on a failed build, whose own error then shows).
  writeBundle() {
    cpSync(publicDir, path.join(out, "voice"), { recursive: true });
    copyFileSync(path.join(out, "playground.html"), path.join(out, "index.html"));
  },
};

const config: UserConfig = {
  ...app,
  base: "/",
  plugins: [...flat(app.plugins).filter((plugin) => !named(plugin, "sidevoice-build-id")), playgroundFiles],
  build: { outDir, emptyOutDir: true, rollupOptions: { input: { playground: "playground.html", pill: "pill.html" } } },
};

export default config;
