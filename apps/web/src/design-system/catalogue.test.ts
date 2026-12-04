import { expect, test } from "vitest";

/* The catalogue (Storybook, `npm run catalogue`) is only worth anything if it holds every shared component (web#530): a
 * component of the components module (src/ui) that no story imports fails here. A story imports it by name (`import { Badge }
 * from "./Badge"`, or from its door), or a whole module (`import * as Icons from "@sidevoice/ui/icons"`, the foundations' icon
 * set). The few left out say why. */

const sources = import.meta.glob<string>("../ui/{primitives,composites,icons,lab}/*.tsx", { query: "?raw", import: "default", eager: true });
const stories = import.meta.glob<string>("../**/*.stories.tsx", { query: "?raw", import: "default", eager: true });

const NOT_IN_THE_CATALOGUE: Record<string, string> = {
  TooltipProvider: "a context: the catalogue's preview wraps every story in it",
  OverlayPortalProvider: "a context for where overlays draw, used by Dialog itself",
  MenuItemBody: "the inside of every menu item (DropdownMenuItem, ContextMenuItem, the submenus' items): drawn by every Menus story",
  QrTile: "the tile a QR symbol is drawn on, inside QrCode and the editor's QrCodeLab: drawn by every Primitives/QrCode story",
  AlertFrame: "the Alert's look inside the module (alert-frame.tsx): drawn by every Primitives/Alert story, and by Field's error with Details (Primitives/Field)",
};

const moduleName = (path: string) => path.replace(/^.*\//, "").replace(/\.tsx$/, "");
const isComponent = (path: string) => !/\.(test|stories)\.tsx$/.test(path);

function exportedComponents(source: string) {
  return [...source.matchAll(/^export (?:const|function) ([A-Z]\w*)/gm)].map((match) => match[1])
    // Components, not constants (COPY_FEEDBACK_MS) or types.
    .filter((name) => /[a-z]/.test(name));
}

/** What the stories import from the components module (its doors, or a module story's own `./X`), by module: the names, or
 *  every name for a namespace import (`* as Icons` from the icons door is the Icons module). */
function imported() {
  const names = new Set<string>();
  const whole = new Set<string>();
  for (const source of Object.values(stories)) {
    for (const match of source.matchAll(/import\s+(\*\s+as\s+\w+|\{[^}]*\})\s+from\s+"([^"]+)"/g)) {
      const [, what, from] = match;
      if (!/^(\.\/|@sidevoice\/ui(\/|$))/.test(from)) continue;
      if (what.startsWith("*")) whole.add(from === "@sidevoice/ui/icons" ? "Icons" : from.replace(/^.*\//, ""));
      else for (const name of what.slice(1, -1).split(",")) names.add(name.replace(/^\s*type\s+/, "").split(/\s+as\s+/)[0].trim());
    }
  }
  return { names, whole };
}

test("every shared component has a story in the catalogue", () => {
  const { names, whole } = imported();
  const missing = Object.entries(sources).filter(([path]) => isComponent(path)).flatMap(([path, source]) =>
    whole.has(moduleName(path)) ? [] : exportedComponents(source).filter((name) => !names.has(name) && !(name in NOT_IN_THE_CATALOGUE)).map((name) => `${moduleName(path)}.${name}`));
  expect(missing, "component exports (src/ui) that no story renders: add a story, or list why not").toEqual([]);
});

test("what is left out of the catalogue still exists", () => {
  const all = new Set(Object.entries(sources).filter(([path]) => isComponent(path)).flatMap(([, source]) => exportedComponents(source)));
  expect(Object.keys(NOT_IN_THE_CATALOGUE).filter((name) => !all.has(name))).toEqual([]);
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
  "features/call/LiveVoiceBalloon": "the person's balloon look (PersonTurn look \"balloon\"): no surface draws it since the stage's captions became the lower third (2026-12-03); its removal is a follow-up of the stage's",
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

/** Every story as "its title/its export". */
function storyIds() {
  return new Set(Object.values(stories).flatMap((source) => {
    const title = source.match(/^\s+title: "([^"]+)"/m)?.[1];
    return title ? [...source.matchAll(/^export const (\w+)/gm)].map((match) => `${title}/${match[1]}`) : [];
  }));
}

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
    const file = Object.entries(stories).find(([, source]) => source.match(/^\s+title: "([^"]+)"/m)?.[1] === title);
    if (!file) return true;
    const [path, source] = file;
    return ![...source.matchAll(RELATIVE_IMPORT)].some(([, what, spec]) => resolveImport(path, spec) === module
      && (what.startsWith("*") || what.replace(/^[^{]*\{|\}.*$/g, "").split(",").some((name) => modules.get(module)?.includes(name.replace(/^\s*type\s+/, "").split(/\s+as\s+/)[0].trim()))));
  }).map(([module, title]) => `${module} in ${title}`);
  expect(wrong, "pieces whose own story does not exist or does not draw them").toEqual([]);
});
