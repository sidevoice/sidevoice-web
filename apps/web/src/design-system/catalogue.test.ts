import { expect, test } from "vitest";

/* The catalogue (Storybook, `npm run catalogue`) is only worth anything if it holds every shared component (web#530): a
 * component of the components module (src/ui) that no story imports fails here. That is every component a door exports
 * (`@sidevoice/ui` and `@sidevoice/ui/<tier>`, their index files read through every re-export, so a door export defined in a
 * .ts file or re-exported by name counts), and every one a tier's file exports beside them (a piece drawn inside another,
 * which says so below). A story imports it by name (`import { Badge } from "./Badge"` in the module, or from its door), or a
 * whole module (`import * as Icons from "@sidevoice/ui/icons"`, the foundations' icon set). The few left out say why. */

const moduleFiles = import.meta.glob<string>(["../ui/**/*.{ts,tsx}", "!../ui/**/*.{test,stories,test-util}.{ts,tsx}"], { query: "?raw", import: "default", eager: true });
const stories = import.meta.glob<string>("../**/*.stories.{ts,tsx}", { query: "?raw", import: "default", eager: true });
const tsconfig = import.meta.glob<string>("../../tsconfig.app.json", { query: "?raw", import: "default", eager: true });

/** The doors' files, as tsconfig.app.json's `paths` map them (test/ui-doors.test.cjs holds vite.config.ts and the lint to the
 *  same): the module's index (`@sidevoice/ui`) and each tier's (`@sidevoice/ui/primitives`, …); not the stylesheet. */
const DOORS = Object.entries((JSON.parse(Object.values(tsconfig)[0]) as { compilerOptions: { paths: Record<string, string[]> } }).compilerOptions.paths)
  .filter(([spec, [file]]) => spec.startsWith("@sidevoice/ui") && /\.tsx?$/.test(file)).map(([, [file]]) => file.replace(/^\.\/src\//, "../"));
/** The tiers' own files: a component each, or a piece of one. */
const TIER_FILES = Object.keys(moduleFiles).filter((path) => /^\.\.\/ui\/(primitives|composites|icons|lab)\/[^/]+\.tsx$/.test(path));

const NOT_IN_THE_CATALOGUE: Record<string, string> = {
  TooltipProvider: "a context: the catalogue's preview wraps every story in it",
  MenuItemBody: "the inside of every menu item (DropdownMenuItem, ContextMenuItem, the submenus' items): drawn by every Menus story",
  MenuRows: "the box a menu's rows scroll in (DropdownMenu, ContextMenu and their submenus): drawn by every Menus story",
  PopoverBody: "what a popover holds, drawn by Popover and PopoverSurface (and by a panel that builds its own Radix popover): every Primitives/Popover story",
  QrTile: "the tile a QR symbol is drawn on, inside QrCode and the editor's QrCodeLab: drawn by every Primitives/QrCode story",
  AlertFrame: "the Alert's look inside the module (alert-frame.tsx): drawn by every Primitives/Alert story, and by Field's error with Details (Primitives/Field)",
};

const moduleName = (path: string) => path.replace(/^.*\//, "").replace(/\.tsx?$/, "");
/** Components, not constants (COPY_FEEDBACK_MS) nor helpers (cn). */
const isComponentName = (name: string) => /^[A-Z]/.test(name) && /[a-z]/.test(name);

/** `spec` named from the file at `from`, as one path with no `.` or `..` in it (spelled as the globs spell their keys). */
function joinPath(from: string, spec: string) {
  const parts = from.split("/").slice(0, -1);
  for (const part of spec.split("/")) {
    if (part === "..") parts.pop();
    else if (part !== ".") parts.push(part);
  }
  return parts.join("/");
}
/** A key of the globs here (relative to this folder, src/design-system) as a path from src/. */
const fromSrc = (key: string) => joinPath("design-system/", key);

/** The module's file that `spec` names from `from`. */
function moduleFile(from: string, spec: string) {
  const base = joinPath(from, spec);
  const file = [`${base}.tsx`, `${base}.ts`, `${base}/index.ts`].find((path) => path in moduleFiles);
  if (!file) throw new Error(`${from} re-exports '${spec}', which is no file of the module`);
  return file;
}

/** What a file of the module exports by name, read through its re-exports (`export *`, `export { … } from`): each name, and the
 *  file that defines it. Not its types: a story draws no type. */
function exportsOf(file: string, seen = new Set<string>()): Map<string, string> {
  const out = new Map<string, string>();
  if (seen.has(file)) return out;
  seen.add(file);
  const source = moduleFiles[file];
  for (const [, name] of source.matchAll(/^export (?:async )?(?:const|let|function\*?|class|enum) (\w+)/gm)) out.set(name, file);
  for (const [, list, spec] of source.matchAll(/^export \{([^}]*)\}(?:\s*from\s*["']([^"']+)["'])?/gm)) {
    const from = spec ? moduleFile(file, spec) : file;
    for (const part of list.split(",").map((name) => name.trim()).filter((name) => name && !name.startsWith("type "))) out.set(part.split(/\s+as\s+/).pop()!, from);
  }
  for (const [, spec] of source.matchAll(/^export \* from ["']([^"']+)["']/gm)) for (const [name, at] of exportsOf(moduleFile(file, spec), seen)) out.set(name, at);
  // A namespace re-export (`export * as icons from`) is a whole module under one name: not read as components.
  if (/^export \* as /m.test(source)) throw new Error(`${file} re-exports a namespace: teach exportsOf to read it`);
  return out;
}

/** Every component of the module, and the file that defines it: each a door exports, and each a tier's file exports. */
function moduleComponents() {
  const all = new Map<string, string>();
  for (const file of [...DOORS, ...TIER_FILES]) for (const [name, at] of exportsOf(file)) if (isComponentName(name)) all.set(name, at);
  return all;
}

/** What the stories import from the components module (its doors, or a module story's own `./X`), by module: the names, or
 *  every name for a namespace import (`* as Icons` from the icons door is the Icons module). A story outside the module
 *  imports it through its doors only, so its `./X` is one of its own folder's. */
function imported() {
  const names = new Set<string>();
  const whole = new Set<string>();
  for (const [path, source] of Object.entries(stories)) {
    const inModule = fromSrc(path).startsWith("ui/");
    for (const match of source.matchAll(/import\s+(\*\s+as\s+\w+|\{[^}]*\})\s+from\s+"([^"]+)"/g)) {
      const [, what, from] = match;
      if (!/^@sidevoice\/ui(\/|$)/.test(from) && !(inModule && from.startsWith("./"))) continue;
      if (what.startsWith("*")) whole.add(from === "@sidevoice/ui/icons" ? "Icons" : from.replace(/^.*\//, ""));
      else for (const name of what.slice(1, -1).split(",")) names.add(name.replace(/^\s*type\s+/, "").split(/\s+as\s+/)[0].trim());
    }
  }
  return { names, whole };
}

test("the doors are read through: each door's exports, followed into the files it re-exports", () => {
  expect(DOORS).toEqual(expect.arrayContaining(["../ui/index.ts", "../ui/primitives/index.ts", "../ui/composites/index.ts", "../ui/icons/index.ts", "../ui/lab/index.ts"]));
  for (const door of DOORS) expect(moduleFiles, door).toHaveProperty([door]);
  expect(exportsOf("../ui/primitives/index.ts").get("Button")).toBe("../ui/primitives/Button.tsx");
  // A door export defined in a .ts file, and one re-exported by name under another.
  expect(exportsOf("../ui/index.ts").get("configureUi")).toBe("../ui/text.ts");
  expect(exportsOf("../ui/icons/index.ts").get("ICON_DRAWING_NAMES")).toBe("../ui/icons/sets/map.ts");
});

test("every component of the module has a story in the catalogue: each a door exports, and each a tier's file exports", () => {
  const { names, whole } = imported();
  const missing = [...moduleComponents()].filter(([name, file]) => !names.has(name) && !whole.has(moduleName(file)) && !(name in NOT_IN_THE_CATALOGUE))
    .map(([name, file]) => `${moduleName(file)}.${name}`);
  expect(missing, "components of src/ui (a door's export, or a tier file's) that no story renders: add a story, or list why not").toEqual([]);
});

test("what is left out of the catalogue still exists, and no story draws it now", () => {
  const all = moduleComponents();
  const { names } = imported();
  expect(Object.keys(NOT_IN_THE_CATALOGUE).filter((name) => !all.has(name)), "listed components that are gone").toEqual([]);
  expect(Object.keys(NOT_IN_THE_CATALOGUE).filter((name) => names.has(name)), "listed components a story imports now: take them off the list").toEqual([]);
});

/* Every piece the app draws has a story too (operator, 2026-12-01: "every piece must exist in the catalogue, to review them
 * all"): a module of features/, app/ or call-controls/ that exports a component is imported by a story (a component of it, by
 * name, or the whole module); or a story draws it through the piece that holds it (DRAWN_INSIDE: checked, the holder imports
 * it, directly or through its own pieces, and is in the catalogue itself, and the story that shows it exists); or it says why
 * not (NOT_DRAWN). A new feature module fails here until one of the three is true. The unit is the module: a new component in
 * a module a story already draws is not caught. */

const appSources = import.meta.glob<string>(["../features/**/*.{ts,tsx}", "../app/*.{ts,tsx}", "../call-controls/*.{ts,tsx}"], { query: "?raw", import: "default", eager: true });

/** A piece a story draws inside the piece that holds it: its module → the holder's module, and the story (its title and
 *  export) that shows the piece — drawn there, or opened there by a press where the piece is a dialog or a picker. */
const DRAWN_INSIDE: Record<string, { holder: string; story: string }> = {
  // The room's page (Product/Room/RoomShell) holds the room's frame and what the call's space waits on.
  "app/RoomProvider": { holder: "app/App", story: "Product/Room/RoomShell/InCall" },
  "features/pairing/NoMachineScreen": { holder: "app/App", story: "Product/Room/RoomShell/NoMachine" },
  "features/pairing/MachineChoices": { holder: "features/pairing/NoMachineScreen", story: "Product/Room/RoomShell/NoMachineInTheApp" },
  "features/call/VoiceSetupCard": { holder: "app/App", story: "Product/Room/RoomShell/VoiceNotReady" },
  "features/settings/StorageBlockedBanner": { holder: "app/App", story: "Product/Room/RoomShell/WithANotice" },
  "features/settings/LocalHostBanner": { holder: "app/App", story: "Product/Room/RoomShell/ThisComputerStopped" },
  "features/call/MicrophoneNotices": { holder: "app/App", story: "Product/Room/RoomShell/ListenOnly" },
  // The stage (Product/Call/CallStage); its creature framed (Product/Call/Stage creature) and its captions (Product/Call/Lower third captions).
  "features/avatar/StageScene": { holder: "features/call/StageFigure", story: "Product/Call/Stage creature/Unreachable" },
  // A room shortcut's keys (the module's Keys, from the shortcuts table): in the call's buttons' tooltips.
  "features/shortcuts/ShortcutKeys": { holder: "features/call/CallToolbar", story: "Product/Call/CallToolbar/InCall" },
  "features/call/VoiceModels": { holder: "features/call/CallStage", story: "Product/Call/CallStage/InCall" },
  // The first-run setup (Product/Onboarding): how the voice is got ready, and Recommended's wait for its models.
  "features/onboarding/ModeStep": { holder: "features/onboarding/Wizard", story: "Product/Onboarding/Mode" },
  "features/onboarding/ModelsProgress": { holder: "features/onboarding/Wizard", story: "Product/Onboarding/Progress" },
  // The floating card's avatar: its ring round the creature, and unreachable the stage's WANTED poster in its place.
  "call-controls/AvatarControls": { holder: "call-controls/CallCard", story: "Product/Call/Floating card · avatar/Live" },
  "features/avatar/WantedPoster": { holder: "call-controls/CallCard", story: "Product/Call/Floating card · avatar/Live" },
  // A conversation's creature, whole (the card's avatar, the stage's figure) or as a face (the rows).
  "features/avatar/CharacterAvatar": { holder: "call-controls/CallCard", story: "Product/Call/Floating card · avatar/Live" },
  "features/call/StageVoice": { holder: "features/call/CallStage", story: "Product/Call/CallStage/AgentSpeaking" },
  // The stage's captions (StageCaptions): the room's lower third, and the desktop card's title card and picture (their white cards, the
  // picture's with its tail), all drawn by the stage (CallStage).
  "features/call/StageCaptions": { holder: "features/call/CallStage", story: "Product/Call/Lower third captions/Desktop" },
  "features/call/LitText": { holder: "features/call/StageCaptions", story: "Product/Call/Lower third captions/Desktop" },
  "features/call/PagedText": { holder: "features/call/StageCaptions", story: "Product/Call/Lower third captions/Desktop" },
  "features/call/BalloonTail": { holder: "features/call/StageCaptions", story: "Product/Call/CallCard/AvatarFormat" },
  "features/call/TurnAnnouncer": { holder: "features/call/CallStage", story: "Product/Call/CallStage/Transcribing" },
  "features/call/TranscriptEntry": { holder: "features/call/CallStage", story: "Product/Call/CallStage/Phone" },
  // The call bar (Product/Call/CallToolbar).
  "features/call/CallIndicators": { holder: "features/call/CallToolbar", story: "Product/Call/CallToolbar/InCall" },
  "features/call/JoinStatus": { holder: "features/call/CallToolbar", story: "Product/Call/CallToolbar/Joining" },
  // The transcript (Product/Conversation/TranscriptPanel); its runs of bubbles (Product/Conversation/Bubbles).
  "features/conversation/MessageList": { holder: "features/conversation/TranscriptPanel", story: "Product/Conversation/TranscriptPanel/Open" },
  "features/conversation/Composer": { holder: "features/conversation/TranscriptPanel", story: "Product/Conversation/TranscriptPanel/Open" },
  "features/conversation/ListenAgain": { holder: "features/conversation/MessageGroup", story: "Product/Conversation/Bubbles/AgentAndPerson" },
  "features/conversation/LiveRows": { holder: "features/conversation/MessageGroup", story: "Product/Conversation/Bubbles/LiveRows" },
  "features/conversation/KaraokeText": { holder: "features/conversation/MessageGroup", story: "Product/Conversation/Bubbles/KaraokePlaying" },
  "features/conversation/FoldedText": { holder: "features/conversation/MessageGroup", story: "Product/Conversation/Bubbles/Long" },
  "features/conversation/UnheardMark": { holder: "features/conversation/MessageGroup", story: "Product/Conversation/Bubbles/Unheard" },
  "features/conversation/UnheardReply": { holder: "features/conversation/MessageGroup", story: "Product/Conversation/Bubbles/Unheard" },
  // The conversations' column (Product/Room/ConversationSidebar).
  "features/room/conversations-toggle": { holder: "features/room/ConversationSidebar", story: "Product/Room/ConversationSidebar/Expanded" },
  // Its list (the floating card's avatar draws the same beside it).
  "features/room/ConversationList": { holder: "features/room/ConversationSidebar", story: "Product/Room/ConversationSidebar/Expanded" },
  "features/room/SwitchingSpinner": { holder: "features/room/ConversationSidebar", story: "Product/Room/ConversationSidebar/Switching" },
  // Settings (Product/Settings/SettingsDialog), a story per section.
  "features/settings/settings-levels": { holder: "features/settings/SettingsDialog", story: "Product/Settings/SettingsDialog/PhonePage" },
  "features/settings/SettingsMenu": { holder: "features/settings/SettingsDialog", story: "Product/Settings/SettingsDialog/PhoneMenu" },
  "features/highlights/highlights": { holder: "features/settings/SettingsDialog", story: "Product/Settings/SettingsDialog/General" },
  "features/settings/DeviceNameField": { holder: "features/settings/SettingsDialog", story: "Product/Settings/SettingsDialog/General" },
  "features/settings/MachineRows": { holder: "features/settings/SettingsDialog", story: "Product/Settings/SettingsDialog/Machines" },
  "features/settings/VoiceSettings": { holder: "features/settings/SettingsDialog", story: "Product/Settings/SettingsDialog/Transcription" },
  "features/settings/ModelSetup": { holder: "features/settings/SettingsDialog", story: "Product/Settings/SettingsDialog/Transcription" },
  "features/settings/ModelLanguages": { holder: "features/settings/SettingsDialog", story: "Product/Settings/SettingsDialog/Transcription" },
  "features/settings/VoicePicker": { holder: "features/settings/SettingsDialog", story: "Product/Settings/SettingsDialog/Voice" },
  "features/settings/TurnTry": { holder: "features/settings/SettingsDialog", story: "Product/Settings/SettingsDialog/Call" },
  "features/settings/MediaDuckRow": { holder: "features/settings/SettingsDialog", story: "Product/Settings/SettingsDialog/InTheAppCall" },
  "features/settings/PermissionsSettings": { holder: "features/settings/SettingsDialog", story: "Product/Settings/SettingsDialog/Permissions" },
  "features/permissions/media-permissions": { holder: "features/settings/SettingsDialog", story: "Product/Settings/SettingsDialog/InTheAppPermissions" },
  "features/settings/FloatingCardSettings": { holder: "features/settings/SettingsDialog", story: "Product/Settings/SettingsDialog/InTheAppFloatingCard" },
  "features/settings/DesktopCallSettings": { holder: "features/settings/SettingsDialog", story: "Product/Settings/SettingsDialog/InTheAppFloatingCard" },
  "features/settings/UpdatesSettings": { holder: "features/settings/SettingsDialog", story: "Product/Settings/SettingsDialog/InTheAppUpdates" },
  "features/settings/service-version": { holder: "features/settings/SettingsDialog", story: "Product/Settings/SettingsDialog/InTheAppUpdates" },
  "features/updates/AppUpdateSettings": { holder: "features/settings/SettingsDialog", story: "Product/Settings/SettingsDialog/InTheAppUpdateAvailable" },
  "features/settings/DangerZone": { holder: "features/settings/SettingsDialog", story: "Product/Settings/SettingsDialog/InTheAppAdvanced" },
  // An agent's readiness, in its row (Product/Settings/HostAgentRow).
  "features/settings/AgentReadiness": { holder: "features/settings/HostAgentsPanel", story: "Product/Settings/HostAgentRow/NeedsAttention" },
  // A provider's Connect and Disconnect dialogs, opened from its row.
  "features/settings/ProviderConnect": { holder: "features/settings/ProviderKeys", story: "Product/Settings/ProviderKeys/InItsSection" },
  // Preparing this computer by hand: its steps (Product/Disclosures).
  "features/pairing/ConnectorSteps": { holder: "features/pairing/PrepareThisComputer", story: "Product/Disclosures/PrepareHere" },
  // The pairing's viewfinder, opened by Scan QR code in the code's label row (the phone app's stand-in camera).
  "features/pairing/ScanOverlay": { holder: "features/pairing/PairMachine", story: "Product/Pairing/Scan a code/Entry" },
  // The fix for a machine that answers under another name (a proxy that drops the Host): the pairing dialog's alert and the call bar's join line both end in it.
  "features/pairing/HostMismatchHelp": { holder: "features/call/JoinStatus", story: "Product/Call/CallToolbar/JoinFailed" },
  // The microphone's picture in the permissions' list.
  "features/avatar/MicrophoneHero": { holder: "features/permissions/PermissionsList", story: "Product/Permissions/PermissionsList/NotAsked" },
};

/** A module with components that no story draws, and why. */
const NOT_DRAWN: Record<string, string> = {
  "app/ErrorBoundary": "draws only when a panel fails: its Alert, Primitives/Alert",
  "features/pairing/LocalHostInstallEntry": "the app installing Sidevoice on this computer: drawn only while an install runs or after it fails, which takes the runtime; the journeys' storyboard shows it (w2, w2-failed)",
  "features/call/PresenceSound": "the sound while the agent works: App mounts it (Product/Room/RoomShell), and it draws nothing",
  "features/settings/DeveloperOptions": "Settings' Developer options: a nightly with developer mode on, English only and outside the catalogues",
  "features/settings/TurnTuningDev": "the turn's tuning in Developer options: a nightly with developer mode on, as DeveloperOptions",
};

const appModule = (path: string) => path.replace(/^(\.\.\/)+/, "").replace(/\.(tsx?|js)$/, "");

/** `spec` imported from the file at `from`, as a module of this tree (its path from src/, no extension). */
function resolveImport(from: string, spec: string) {
  return appModule(joinPath(from, spec));
}

/** An import or re-export of a module of this tree by a relative path; never a type-only one, which draws nothing. */
const RELATIVE_IMPORT = /(?:import|export)\s+(?!type\s)(\*\s+as\s+\w+|\*|\{[^}]*\}|\w+(?:\s*,\s*\{[^}]*\})?)\s+from\s+"(\.[^"]+)"/g;

/** The modules of features/, app/ and call-controls/ that export a component, and the components each exports. */
function featureModules() {
  return new Map(Object.entries(appSources)
    .filter(([path]) => /\.tsx$/.test(path) && !/\.(test|stories|test-util)\.tsx$/.test(path))
    .map(([path, source]) => [appModule(path), [...source.matchAll(/^export (?:const|function|class) ([A-Z]\w*)/gm)].map((match) => match[1]).filter((name) => /[a-z]/.test(name))] as const)
    .filter(([, components]) => components.length > 0));
}

/** The modules some story imports a component of (by name, or the whole module). */
function inAStory(modules: Map<string, readonly string[]>) {
  const covered = new Set<string>();
  for (const [path, source] of Object.entries(stories)) {
    for (const [, what, spec] of source.matchAll(RELATIVE_IMPORT)) {
      const module = resolveImport(path, spec);
      const components = modules.get(module);
      if (!components) continue;
      const names = what.startsWith("*") ? null : what.replace(/^[^{]*\{|\}.*$/g, "").split(",").map((name) => name.replace(/^\s*type\s+/, "").split(/\s+as\s+/)[0].trim());
      if (!names || names.some((name) => components.includes(name))) covered.add(module);
    }
  }
  return covered;
}

/** Whether `holder` imports `piece`, directly or through the modules of this tree it imports. */
function holds(holder: string, piece: string) {
  const sources = new Map(Object.entries(appSources).map(([path, source]) => [appModule(path), { path, source }]));
  const seen = new Set<string>();
  const queue = [holder];
  while (queue.length) {
    const module = queue.shift()!;
    if (module === piece && module !== holder) return true;
    if (seen.has(module)) continue;
    seen.add(module);
    const entry = sources.get(module);
    if (!entry) continue;
    for (const [, , spec] of entry.source.matchAll(RELATIVE_IMPORT)) queue.push(resolveImport(entry.path, spec));
  }
  return false;
}

test("every piece the app draws has a story in the catalogue", () => {
  const modules = featureModules();
  const covered = inAStory(modules);
  const missing = [...modules.keys()].filter((module) => !covered.has(module) && !(module in DRAWN_INSIDE) && !(module in NOT_DRAWN));
  expect(missing, "feature components no story draws: add a story (catalogue-kit seeds a room), or list the piece that draws it (DRAWN_INSIDE), or why not (NOT_DRAWN)").toEqual([]);
});

/** Whether a story draws `module`: it imports it, or it is drawn inside a holder a story draws (and the holder holds it). */
function drawn(module: string, covered: Set<string>, seen = new Set<string>()): boolean {
  if (covered.has(module)) return true;
  const holder = DRAWN_INSIDE[module]?.holder;
  if (!holder || seen.has(module)) return false;
  seen.add(module);
  return holds(holder, module) && drawn(holder, covered, seen);
}

test("a piece drawn inside another is held by it, and the holder is in the catalogue", () => {
  const modules = featureModules();
  const covered = inAStory(modules);
  const wrong = Object.entries(DRAWN_INSIDE).filter(([piece, { holder }]) => !holds(holder, piece) || !drawn(holder, covered)).map(([piece, { holder }]) => `${piece} in ${holder}`);
  expect(wrong, "DRAWN_INSIDE entries whose holder no story imports, or that does not import the piece").toEqual([]);
});

/** A story file's title: its meta's (`const meta = { title: "…" }`, on one line or several). */
const storyTitle = (source: string) => source.match(/\bconst meta\b[^=]*=\s*\{[\s\S]*?\btitle:\s*"([^"]+)"/)?.[1];

/** Every story as "its title/its export". */
function storyIds() {
  return new Set(Object.values(stories).flatMap((source) => {
    const title = storyTitle(source);
    return title ? [...source.matchAll(/^export const (\w+)/gm)].map((match) => `${title}/${match[1]}`) : [];
  }));
}

/* The catalogue's sections say what a story shows, and so does where its file is (M1 S7): Primitives and Composites are the
 * module's two tiers, each from its own folder; Product is the app's pieces, from the app's folders (features, app,
 * call-controls, transcript-window); Overview and Foundations are the catalogue's own, from src/design-system. A story's
 * section is the first part of its title; one in a folder its section does not name fails, and so does one with a section
 * not listed, unless OUT_OF_ITS_FOLDER names its file for that section. */
const SECTIONS: Record<string, RegExp> = {
  Overview: /^design-system\//,
  Foundations: /^design-system\//,
  Primitives: /^ui\/primitives\//,
  Composites: /^ui\/composites\//,
  Product: /^(features|app|call-controls|transcript-window)\//,
};

/** A story kept out of its section's folder: one file each, named, in the one section it may use, and why (not a pattern:
 *  another file there with that section still fails). */
const OUT_OF_ITS_FOLDER: Record<string, { section: string; reason: string }> = {
  "design-system/QrCodeEditor.stories.tsx": { section: "Primitives", reason: "QrCode's editor: its decoder, qr/decode.js, keeps it out of src/ui" },
};

/** Whether a story file is where its title's section says: in the section's folder, or named for that section above. */
function inItsSection(file: string, title: string | undefined) {
  const section = title?.split("/")[0] ?? "";
  if (!Object.hasOwn(SECTIONS, section)) return false;
  return SECTIONS[section].test(file) || (Object.hasOwn(OUT_OF_ITS_FOLDER, file) && OUT_OF_ITS_FOLDER[file].section === section);
}

test("a story's section matches its folder: Primitives only in ui/primitives, Composites only in ui/composites, Product only in the app's folders", () => {
  const wrong = Object.entries(stories).flatMap(([key, source]) => {
    const file = fromSrc(key);
    const title = storyTitle(source);
    return inItsSection(file, title) ? [] : [`${file}: ${title ?? "(no title)"}`];
  });
  expect(wrong, "stories whose title's section is not their folder's (SECTIONS, OUT_OF_ITS_FOLDER): move the file, or retitle it").toEqual([]);
});

test("the sections' test sees what it looks for: a story of each folder, read from where it is", () => {
  const files = Object.keys(stories).map(fromSrc);
  for (const file of ["ui/primitives/Button.stories.tsx", "ui/composites/ConfirmDialog.stories.tsx", "features/settings/SettingsDialog.stories.tsx", "design-system/Overview.stories.tsx"]) expect(files).toContain(file);
  expect(storyTitle(stories["../ui/primitives/Swap.stories.tsx"])).toBe("Primitives/Swap");
  // The allowance is that file in that section: another src/design-system story titled Primitives/ fails, and so does the
  // editor under another section.
  expect(inItsSection("design-system/QrCodeEditor.stories.tsx", "Primitives/QrCode")).toBe(true);
  expect(inItsSection("design-system/QrCodeBoard.stories.tsx", "Primitives/QrCode")).toBe(false);
  expect(inItsSection("design-system/QrCodeEditor.stories.tsx", "Composites/QrCode")).toBe(false);
});

test("a story kept out of its folder still exists, still has that section, needs the allowance, and says why", () => {
  const byFile = new Map(Object.entries(stories).map(([key, source]) => [fromSrc(key), source]));
  const stale = Object.entries(OUT_OF_ITS_FOLDER).filter(([file, { section, reason }]) => {
    const source = byFile.get(file);
    return !source || !Object.hasOwn(SECTIONS, section) || storyTitle(source)?.split("/")[0] !== section || SECTIONS[section].test(file) || !reason.trim();
  }).map(([file]) => file);
  expect(stale, "OUT_OF_ITS_FOLDER entries whose story is gone, is titled under another section, is in that section's folder already, or gives no reason").toEqual([]);
});

test("a piece drawn inside another names a story that exists", () => {
  const ids = storyIds();
  expect(Object.entries(DRAWN_INSIDE).filter(([, { story }]) => !ids.has(story)).map(([piece, { story }]) => `${piece}: ${story}`), "DRAWN_INSIDE entries naming a story no file exports").toEqual([]);
});

test("what is listed as drawn inside or not drawn still exists, and a piece with a story of its own is listed as neither", () => {
  const modules = featureModules();
  const covered = inAStory(modules);
  expect([...Object.keys(DRAWN_INSIDE), ...Object.keys(NOT_DRAWN)].filter((module) => !modules.has(module)), "listed modules that export no component (gone, or renamed)").toEqual([]);
  expect(Object.keys(NOT_DRAWN).filter((module) => covered.has(module)), "NOT_DRAWN modules a story now imports: take them off the list").toEqual([]);
  expect(Object.keys(DRAWN_INSIDE).filter((module) => covered.has(module)), "DRAWN_INSIDE modules a story now imports: take them off the list").toEqual([]);
});

/* Pieces asked for in the catalogue on their own (operator, 2026-12-01, night shift T40: the person's live captions, the agent's
 * creature on the stage and the chat bubbles; T22: the first-run setup, every step), not only inside the screen that holds them:
 * each module is drawn by the story file of the title given (it imports a component of it by name). */
const OWN_STORY: Record<string, string> = {
  "features/call/StageFigure": "Product/Call/Stage creature",
  "features/conversation/MessageGroup": "Product/Conversation/Bubbles",
  "features/conversation/MessageBubble": "Product/Conversation/Bubbles",
  "features/onboarding/Wizard": "Product/Onboarding",
  "features/onboarding/PermissionsStep": "Product/Onboarding",
  "features/onboarding/ReadyStep": "Product/Onboarding",
};

test("the pieces asked for on their own have a story of their own that draws them", () => {
  const modules = featureModules();
  const wrong = Object.entries(OWN_STORY).filter(([module, title]) => {
    const file = Object.entries(stories).find(([, source]) => storyTitle(source) === title);
    if (!file) return true;
    const [path, source] = file;
    return ![...source.matchAll(RELATIVE_IMPORT)].some(([, what, spec]) => resolveImport(path, spec) === module
      && (what.startsWith("*") || what.replace(/^[^{]*\{|\}.*$/g, "").split(",").some((name) => modules.get(module)?.includes(name.replace(/^\s*type\s+/, "").split(/\s+as\s+/)[0].trim()))));
  }).map(([module, title]) => `${module} in ${title}`);
  expect(wrong, "pieces whose own story does not exist or does not draw them").toEqual([]);
});
