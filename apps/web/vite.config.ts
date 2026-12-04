import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

/* The components module (src/ui) is reached only through its doors (src/ui/index.ts): exact names, anchored, so a deep
 * `@sidevoice/ui/primitives/Button` does not resolve. tsconfig.app.json `paths` says the same to the typecheck. Storybook and
 * vitest read this file, so the catalogue and the tests resolve them as the app does. */
const door = (file: string) => fileURLToPath(new URL(`./src/ui/${file}`, import.meta.url));
const UI_DOORS = [
  { find: /^@sidevoice\/ui$/, replacement: door("index.ts") },
  { find: /^@sidevoice\/ui\/primitives$/, replacement: door("primitives/index.ts") },
  { find: /^@sidevoice\/ui\/composites$/, replacement: door("composites/index.ts") },
  { find: /^@sidevoice\/ui\/icons$/, replacement: door("icons/index.ts") },
  { find: /^@sidevoice\/ui\/lab$/, replacement: door("lab/index.ts") },
  { find: /^@sidevoice\/ui\/styles\.css$/, replacement: door("styles/index.css") },
];

const buildId = process.env.SIDEVOICE_BUILD_ID || Date.now().toString(36);

export default defineConfig({
  base: "/voice/",
  // Scripts loaded outside the hashed bundle (browser audio, worklets, workers) carry this in their URL:
  // a fixed tag let Safari keep serving a day-old audio engine from its cache (2026-09-19).
  define: { __BUILD_ID__: JSON.stringify(buildId) },
  resolve: { alias: UI_DOORS },
  plugins: [react(), {
    name: "sidevoice-build-id",
    // Only a real build writes it: a test run through this same config used to overwrite it with an id no
    // bundle carries, and every page then read as stale against the room (2026-09-26).
    apply: "build",
    // The room reads this to tell a page which build it is serving, so a stale tab can say so.
    closeBundle() { mkdirSync("dist", { recursive: true }); writeFileSync("dist/build-id.json", JSON.stringify({ build_id: buildId }) + "\n"); },
  }],
  // Three pages: the room, the desktop app's call controls card (src/call-controls/) and its transcript window (src/transcript-window/), which reuse the room's pieces.
  build: { outDir: "dist", emptyOutDir: true, rollupOptions: { input: { main: "index.html", "call-controls": "call-controls.html", transcript: "transcript.html" } } },
  server: {
    // Reachable from a phone through the tunnel, not just from localhost: `npm run dev -w @sidevoice/web`
    // then expose this port. The websocket that pushes the updates has to be told it arrives over TLS on
    // 443, or the page loads and then never hears about a change — which looks exactly like no hot reload.
    host: true,
    allowedHosts: true,
    // The page may be served by the room (VOICE_WEB_DEV_SERVER) while this server only feeds it modules,
    // so the hot-reload socket is told exactly where to find itself rather than inferring it from the page.
    hmr: process.env.SIDEVOICE_HMR_HOST
      ? { host: process.env.SIDEVOICE_HMR_HOST, clientPort: 443, protocol: "wss" }
      : { clientPort: 443, protocol: "wss" },
    proxy: {
      "/api": { target: "http://127.0.0.1:8767", ws: true },
      // A room relays each machine's conversations and call under its own prefix.
      "/nodes": { target: "http://127.0.0.1:8767", ws: true }
    }
  },
  test: {
    environment: "jsdom",
    setupFiles: "./src/test/setup.ts",
    include: ["src/**/*.test.{ts,tsx}"]
  }
});
