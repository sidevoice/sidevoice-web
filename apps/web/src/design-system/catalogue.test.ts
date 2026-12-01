import { expect, test } from "vitest";

/* The catalogue (Storybook, `npm run catalogue`) is only worth anything if it holds every shared component (web#530): a
 * component of components/ui that no story imports fails here. A story imports it by name (`import { Badge } from
 * "./Badge"`), or a whole module (`import * as Icons from …/Icons`, the foundations' icon set). The few left out say why. */

const sources = import.meta.glob<string>("../components/ui/*.tsx", { query: "?raw", import: "default", eager: true });
const stories = import.meta.glob<string>("../**/*.stories.tsx", { query: "?raw", import: "default", eager: true });

const NOT_IN_THE_CATALOGUE: Record<string, string> = {
  TooltipProvider: "a context: the catalogue's preview wraps every story in it",
  OverlayPortalProvider: "a context for where overlays draw, used by Dialog itself",
  FailureDetails: "an Alert's and a Field's own part (a failure's Details): drawn by their stories, Alert's With Details and Field's With error and Details",
  MenuItemBody: "the inside of every menu item (DropdownMenuItem, ContextMenuItem, the submenus' items): drawn by every Menus story",
};

const moduleName = (path: string) => path.replace(/^.*\//, "").replace(/\.tsx$/, "");
const isComponent = (path: string) => !/\.(test|stories)\.tsx$/.test(path);

function exportedComponents(source: string) {
  return [...source.matchAll(/^export (?:const|function) ([A-Z]\w*)/gm)].map((match) => match[1])
    // Components, not constants (COPY_FEEDBACK_MS) or types.
    .filter((name) => /[a-z]/.test(name));
}

/** What the stories import from components/ui, by module: the names, or every name for a namespace import. */
function imported() {
  const names = new Set<string>();
  const whole = new Set<string>();
  for (const source of Object.values(stories)) {
    for (const match of source.matchAll(/import\s+(\*\s+as\s+\w+|\{[^}]*\})\s+from\s+"([^"]+)"/g)) {
      const [, what, from] = match;
      if (!/(^\.\/|components\/ui\/)/.test(from)) continue;
      if (what.startsWith("*")) whole.add(from.replace(/^.*\//, ""));
      else for (const name of what.slice(1, -1).split(",")) names.add(name.replace(/^\s*type\s+/, "").split(/\s+as\s+/)[0].trim());
    }
  }
  return { names, whole };
}

test("every shared component has a story in the catalogue", () => {
  const { names, whole } = imported();
  const missing = Object.entries(sources).filter(([path]) => isComponent(path)).flatMap(([path, source]) =>
    whole.has(moduleName(path)) ? [] : exportedComponents(source).filter((name) => !names.has(name) && !(name in NOT_IN_THE_CATALOGUE)).map((name) => `${moduleName(path)}.${name}`));
  expect(missing, "components/ui exports that no story renders: add a story, or list why not").toEqual([]);
});

test("what is left out of the catalogue still exists", () => {
  const all = new Set(Object.entries(sources).filter(([path]) => isComponent(path)).flatMap(([, source]) => exportedComponents(source)));
  expect(Object.keys(NOT_IN_THE_CATALOGUE).filter((name) => !all.has(name))).toEqual([]);
});

/* Every piece the app draws has a story too (operator, 2026-12-01: "every piece must exist in the catalogue, to review them
 * all"): a module of features/, app/ or call-controls/ that exports a component is imported by a story (a component of it, by
 * name, or the whole module); or a story draws it through the piece that holds it (DRAWN_INSIDE: checked, the holder imports
 * it, directly or through its own pieces, and is in the catalogue itself); or it says why not (NOT_DRAWN). A new feature
 * component fails here until one of the three is true. */

const appSources = import.meta.glob<string>(["../features/**/*.{ts,tsx}", "../app/*.{ts,tsx}", "../call-controls/*.{ts,tsx}"], { query: "?raw", import: "default", eager: true });

/** A piece a story draws inside the piece that holds it (its module → the holder's): the state it shows is the holder's
 *  story's. */
const DRAWN_INSIDE: Record<string, string> = {
  // The room's page (Product/Room/RoomShell) holds the room's frame and what the call's space waits on.
  "features/room/RoomHeader": "app/App",
  "features/pairing/NoMachineScreen": "app/App",
  "features/pairing/PairingDialog": "app/App",
  "features/call/VoiceSetupCard": "app/App",
  "features/settings/StorageBlockedBanner": "app/App",
  "features/settings/LocalHostBanner": "app/App",
  // The stage (Product/Call/CallStage).
  "features/avatar/CharacterAvatar": "features/call/CallStage",
  "features/avatar/StageScene": "features/call/CallStage",
  "features/call/BalloonTail": "features/call/CallStage",
  "features/call/CallDetails": "features/call/CallStage",
  "features/call/LitText": "features/call/CallStage",
  "features/call/PagedText": "features/call/CallStage",
  "features/call/StageVoice": "features/call/CallStage",
  "features/call/TranscriptEntry": "features/call/CallStage",
  "features/call/VoiceModels": "features/call/CallStage",
  "features/call/PersonTurn": "features/call/CallStage",
  "features/call/LiveVoiceBalloon": "features/call/CallStage",
  "features/call/TurnAnnouncer": "features/call/CallStage",
  "features/updates/UpdateNotice": "features/call/CallStage",
  // The call bar (Product/Call/CallToolbar).
  "features/call/CallIndicators": "features/call/CallToolbar",
  "features/call/JoinStatus": "features/call/CallToolbar",
  "features/call/AudioDevices": "features/call/CallToolbar",
  // The transcript (Product/Conversation/TranscriptPanel).
  "features/conversation/MessageList": "features/conversation/TranscriptPanel",
  "features/conversation/Composer": "features/conversation/TranscriptPanel",
  "features/conversation/LiveRows": "features/conversation/TranscriptPanel",
  "features/conversation/MessageBubble": "features/conversation/TranscriptPanel",
  "features/conversation/FoldedText": "features/conversation/TranscriptPanel",
  "features/conversation/KaraokeText": "features/conversation/TranscriptPanel",
  "features/conversation/UnheardMark": "features/conversation/TranscriptPanel",
  "features/conversation/UnheardReply": "features/conversation/TranscriptPanel",
  "features/conversation/ListenAgain": "features/conversation/TranscriptPanel",
  // The conversations' column (Product/Room/ConversationSidebar).
  "features/room/conversations-toggle": "features/room/ConversationSidebar",
  // Settings (Product/Settings/SettingsDialog), a story per section.
  "features/settings/settings-levels": "features/settings/SettingsDialog",
  "features/settings/DangerZone": "features/settings/SettingsDialog",
  "features/settings/SettingsMenu": "features/settings/SettingsDialog",
  "features/highlights/highlights": "features/settings/SettingsDialog",
  "features/settings/DeviceNameField": "features/settings/SettingsDialog",
  "features/settings/VoiceSettings": "features/settings/SettingsDialog",
  "features/settings/ModelSetup": "features/settings/SettingsDialog",
  "features/settings/ModelLanguages": "features/settings/SettingsDialog",
  "features/settings/VoicePicker": "features/settings/SettingsDialog",
  "features/settings/TurnTry": "features/settings/SettingsDialog",
  "features/settings/TryTake": "features/settings/SettingsDialog",
  "features/settings/MediaDuckRow": "features/settings/SettingsDialog",
  "features/settings/PermissionsSettings": "features/settings/SettingsDialog",
  "features/permissions/media-permissions": "features/settings/SettingsDialog",
  "features/settings/MachineRows": "features/settings/SettingsDialog",
  "features/settings/AgentReadiness": "features/settings/SettingsDialog",
  "features/settings/FloatingCardSettings": "features/settings/SettingsDialog",
  "features/settings/DesktopCallSettings": "features/settings/SettingsDialog",
  "features/settings/UpdatesSettings": "features/settings/SettingsDialog",
  "features/settings/service-version": "features/settings/SettingsDialog",
  "features/updates/AppUpdateSettings": "features/settings/SettingsDialog",
  // A provider's dialogs open from its row (Product/Settings/ProviderKeys).
  "features/settings/ProviderConnect": "features/settings/ProviderKeys",
  // The pairing's pieces (Product/Room/RoomShell's No machine; Product/Disclosures).
  "features/pairing/ConnectorSteps": "features/pairing/PrepareThisComputer",
  "features/pairing/LocalHostInstallEntry": "features/pairing/NoMachineScreen",
  "features/pairing/MachineChoices": "features/pairing/NoMachineScreen",
  // The microphone's picture in the permissions' list (Product/Permissions/PermissionsList).
  "features/avatar/MicrophoneHero": "features/permissions/PermissionsList",
  // The floating card's own pickers (Product/Call/CallCard).
  "call-controls/card-shell": "call-controls/CallCard",
};

/** A module with components that no story draws, and why. */
const NOT_DRAWN: Record<string, string> = {
  "app/RoomProvider": "a context: the room's stores, which every room story seeds itself (catalogue-kit SeededRoom, RoomPage)",
  "app/ErrorBoundary": "draws only when a panel fails: its Alert, Primitives/Alert",
  "features/onboarding/Wizard": "the first-run setup: brought into the catalogue with its steps by T22 (night shift 2026-12-01); the journeys' storyboard shows each step",
  "features/onboarding/PermissionsStep": "a step of the first-run setup: T22, as the Wizard",
  "features/onboarding/ReadyStep": "a step of the first-run setup: T22, as the Wizard",
  "features/call/PresenceSound": "plays the sound while the agent works and draws nothing",
  "features/settings/DeveloperOptions": "Settings' Developer options: a nightly with developer mode on, English only and outside the catalogues",
  "features/settings/TurnTuningDev": "the turn's tuning in Developer options: a nightly with developer mode on, as DeveloperOptions",
};

const appModule = (path: string) => path.replace(/^(\.\.\/)+/, "").replace(/\.(tsx?|js)$/, "");

/** `spec` imported from the file at `from`, as a module of this tree (its path from src/, no extension). */
function resolveImport(from: string, spec: string) {
  const parts = from.split("/").slice(0, -1);
  for (const part of spec.split("/")) {
    if (part === "..") parts.pop();
    else if (part !== ".") parts.push(part);
  }
  return appModule(parts.join("/"));
}

const RELATIVE_IMPORT = /(?:import|export)\s+(?:type\s+)?(\*\s+as\s+\w+|\{[^}]*\}|\w+(?:\s*,\s*\{[^}]*\})?)\s+from\s+"(\.[^"]+)"/g;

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
  const holder = DRAWN_INSIDE[module];
  if (!holder || seen.has(module)) return false;
  seen.add(module);
  return holds(holder, module) && drawn(holder, covered, seen);
}

test("a piece drawn inside another is held by it, and the holder is in the catalogue", () => {
  const modules = featureModules();
  const covered = inAStory(modules);
  const wrong = Object.entries(DRAWN_INSIDE).filter(([piece, holder]) => !holds(holder, piece) || !drawn(holder, covered)).map(([piece, holder]) => `${piece} in ${holder}`);
  expect(wrong, "DRAWN_INSIDE entries whose holder no story imports, or that does not import the piece").toEqual([]);
});

test("what is listed as drawn inside or not drawn still exists, and a piece with a story of its own is not listed as not drawn", () => {
  const modules = featureModules();
  const covered = inAStory(modules);
  expect([...Object.keys(DRAWN_INSIDE), ...Object.keys(NOT_DRAWN)].filter((module) => !modules.has(module)), "listed modules that export no component (gone, or renamed)").toEqual([]);
  expect(Object.keys(NOT_DRAWN).filter((module) => covered.has(module)), "NOT_DRAWN modules a story now imports: take them off the list").toEqual([]);
});
