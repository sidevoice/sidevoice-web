/* The icon set (decided 2026-12-01, V2: Tabler, at its own line): which of Tabler's drawings every meaning in Icons.tsx wears.
 * Icons.tsx names each meaning with a key; this table gives each key its drawing. The web's `npm run icons:sets` reads it, takes
 * only those drawings from Tabler's Iconify package (pinned below) and writes them to sets/tabler.ts, which Icons.tsx draws. Change a
 * drawing here, then run it again; the test fails a file that no longer matches this table. The same run writes the drawings of
 * an open choice the catalogue shows (CAPTIONS_OPTIONS: sets/captions-options.ts), which the product never imports.
 *
 * Plain TypeScript with nothing but erasable types: node runs the generator on it as it is. */

/** Every meaning an icon in Icons.tsx stands for, named after its component (`RestoreIcon` → `restore`). The marks the set has no
 *  drawing for (Sidevoice's own, other products' logos from their brand kits, Linux's) and the attention burst are drawn in
 *  Icons.tsx and are not here. */
export const ICON_KEYS = [
  // the room
  "restore", "conversations", "machines", "thisComputer", "otherMachine", "edit", "delete", "voiceDetection", "connector",
  "chevron", "closeUp", "moreAbove", "moreBelow", "sidebarCollapse", "sidebarExpand", "more", "moreVertical", "close", "copy",
  "refresh", "settings",
  // the call
  "microphone", "microphoneOff", "openApp", "externalLink", "link", "unlink", "eye", "eyeOff", "play", "stop", "back",
  "openPage", "search", "language", "speaker", "working", "cantReceive", "voiceBars", "offline", "call", "hangup", "skip",
  "downloads", "listenAgain", "pause", "playRecording", "pauseRecording", "keyboard", "captions", "captionsOff", "send",
  // a message's delivery
  "sent", "read", "pending", "uncertain",
  // what answers
  "models", "listens", "speaks",
  // the settings
  "general", "voices", "transcription", "endOfTurn", "arrowRight", "arrowLeft", "update", "callSettings", "floatingCard",
  "shortcuts", "permissions", "integrations", "replaceKey", "advanced", "crashReports", "filters", "folder", "developer",
  // what a button does
  "try", "start", "restart", "allow", "install", "save",
  // a state, said beside its words
  "check", "warning", "add", "info", "newSparkle",
  // the transcript's own
  "transcriptLines", "transcriptClose", "replay", "readTicks", "sentTick", "notPlayed", "unfold", "toLatestArrow", "turnMic",
  "turnCancel",
  // a platform's mark, where the set has one
  "apple", "windows",
] as const;
export type IconKey = (typeof ICON_KEYS)[number];

/** A drawing of the set by its Iconify name; `fill` fills a line drawing (the sparkle, the replay mark). */
export type Choice = string | { name: string; fill?: true };

/** The set: its Iconify JSON package and the exact version the drawings are taken from; who drew it and under what licence; the
 *  side of the square it is drawn in, and its line (in that square), which the svg sets for every drawing. */
export const TABLER = {
  label: "Tabler",
  package: "@iconify-json/tabler",
  version: "1.2.48",
  author: "Paweł Kuna",
  license: "MIT",
  source: "https://github.com/tabler/tabler-icons",
  grid: 24,
  line: 2,
} as const;

/** Each meaning's drawing. */
export const ICONS: Record<IconKey, Choice> = {
  restore: "rotate",
  conversations: "messages",
  machines: "device-desktop",
  thisComputer: "device-laptop",
  otherMachine: "server",
  edit: "pencil",
  delete: "trash",
  voiceDetection: "activity",
  connector: "plug",
  chevron: "chevron-down",
  closeUp: "chevron-up",
  moreAbove: "chevron-up",
  moreBelow: "chevron-down",
  sidebarCollapse: "layout-sidebar-left-collapse",
  sidebarExpand: "layout-sidebar-left-expand",
  more: "dots",
  moreVertical: "dots-vertical",
  close: "x",
  copy: "copy",
  refresh: "refresh",
  settings: "settings",
  microphone: "microphone",
  microphoneOff: "microphone-off",
  openApp: "external-link",
  externalLink: "external-link",
  link: "link",
  unlink: "unlink",
  eye: "eye",
  eyeOff: "eye-off",
  play: "player-play",
  stop: "player-stop",
  back: "chevron-left",
  openPage: "chevron-right",
  search: "search",
  language: "language",
  speaker: "volume",
  working: "dots",
  cantReceive: "inbox-off",
  voiceBars: "waveform",
  offline: "circle-off",
  call: "phone",
  hangup: "phone-end",
  skip: "player-skip-forward",
  downloads: "download",
  listenAgain: "player-play",
  pause: "player-pause",
  playRecording: "player-play",
  pauseRecording: "player-pause",
  keyboard: "keyboard",
  captions: "subtitles",
  captionsOff: "subtitles-off",
  send: "send",
  sent: "check",
  read: "checks",
  pending: "clock",
  uncertain: "alert-circle",
  models: "box",
  listens: "microphone",
  speaks: "waveform",
  general: "adjustments-horizontal",
  voices: "waveform",
  transcription: "microphone",
  endOfTurn: "stopwatch",
  arrowRight: "arrow-right",
  arrowLeft: "arrow-left",
  update: "refresh-dot",
  callSettings: "phone",
  floatingCard: "picture-in-picture",
  shortcuts: "keyboard",
  permissions: "shield-check",
  integrations: "key",
  replaceKey: "key",
  advanced: "tool",
  crashReports: "activity",
  filters: "filter",
  folder: "folder-open",
  developer: "terminal-2",
  try: "player-play",
  start: "player-play",
  restart: "rotate-clockwise",
  allow: "shield-check",
  install: "device-desktop-down",
  save: "check",
  check: "check",
  warning: "alert-circle",
  add: "plus",
  info: "info-circle",
  newSparkle: { name: "sparkle", fill: true },
  transcriptLines: "align-left",
  transcriptClose: "x",
  replay: { name: "player-play", fill: true },
  readTicks: "checks",
  sentTick: "check",
  notPlayed: "circle-off",
  unfold: "chevron-right",
  toLatestArrow: "arrow-down",
  turnMic: "microphone",
  turnCancel: "x",
  apple: "brand-apple",
  windows: "brand-windows",
};

/** The captions button's candidates (operator 2026-12-01: Tabler's subtitles is not great; the catalogue's Foundations/Icons ›
 *  Captions icon options shows them, each with its off drawing where Tabler has one). The product keeps `subtitles` until one is
 *  picked; then the pick goes into ICONS above and this list goes. */
export const CAPTIONS_OPTIONS = ["subtitles", "subtitles-off", "badge-cc", "message-2", "message-2-off", "text-caption"] as const;
export type CaptionsOption = (typeof CAPTIONS_OPTIONS)[number];

/** A file's drawings as the generator writes them: the set's line, and each name's drawing (the inside of a `grid`-square svg). */
export type Drawings<Name extends string> = { line: number; icons: Record<Name, string> };

/** The files made from this table (sets/<file>.ts): the product's set, keyed by meaning, and the catalogue's captions options, keyed
 *  by Tabler's name. `type` is the key's type, as the file names it. */
export const SET_FILES = [
  { file: "tabler", type: "IconKey" },
  { file: "captions-options", type: "CaptionsOption" },
] as const;
export type SetFile = (typeof SET_FILES)[number];

/** A file's part of this table: each key and the drawing it takes. */
export function choicesOf(file: SetFile): [string, Choice][] {
  return file.file === "tabler" ? ICON_KEYS.map((key) => [key, ICONS[key]]) : CAPTIONS_OPTIONS.map((name) => [name, name]);
}

/** This table's part in a file, as one string: its hash, written into the file, is what the test holds it to (a change to how a
 *  file is made from it is seen by `npm run icons:sets -- --check`, not by the test). */
export function tableOf(file: SetFile) {
  return JSON.stringify({ ...file, set: TABLER, choices: choicesOf(file) });
}
