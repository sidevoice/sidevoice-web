/* Every mark the room uses, named for what it means here and not for what it is drawn like: a screen is
 * "the machine", a plug is "the connector". They are drawn from one set, Tabler (decided 2026-12-01, V2), at its own line
 * (2 on 24, round caps and joins): sets/map.ts gives each meaning its drawing, and sets/tabler.ts holds only those drawings,
 * copied from Tabler's package by `npm run icons:sets`. That table and this file are the only places that decide which
 * drawing each thing in Sidevoice wears; swapping one is a line of the table.
 *
 * The exceptions are below, drawn here: the attention burst (an illustration in colours of its own), Sidevoice's own mark and tile,
 * the logos of other people's products (unaltered from their brand kits), and Linux's, for which the set has no mark. And one
 * off face the set has no drawing for, struck through here (struck: captions off, the CC badge with a slash).
 */
import { useId } from "react";
import DRAWINGS from "./sets/tabler";
import type { IconKey } from "./sets/map";
// Other products' own marks, from their brand kits (logos/README.md: where each comes from and its rules).
import claudeLogo from "./logos/claude.svg?raw";
import codexLogo from "./logos/codex.svg?raw";
import cursorLogo from "./logos/cursor.svg?raw";
import elevenLabsLogo from "./logos/elevenlabs.svg?raw";
import openAiLogo from "./logos/openai.svg?raw";
import mcpLogo from "./logos/mcp.svg?raw";
// Sidevoice's own tile (the app icon), the brand kit's file as it is.
import sidevoiceTile from "./logos/sidevoice-tile.svg?raw";

type IconProps = { className?: string; size?: number };

/** The meaning `key` in its Tabler drawing, in its own default `box` (a square's side, or a width and height: a box wider than
 *  tall keeps the square drawing at its height, centred, so a mark keeps its footprint wherever it sits), at the set's line,
 *  hidden from anything that reads the page aloud. `data-icon-key` names the meaning (what a test or a stylesheet finds it by). */
function icon(key: IconKey, box: number | readonly [number, number]) {
  const drawing = DRAWINGS.icons[key];
  function Icon({ className, size }: IconProps) {
    const [width, height] = typeof box === "number" ? [size ?? box, size ?? box] : size ? [size, (size * box[1]) / box[0]] : box;
    return <svg className={className} width={width} height={height} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={DRAWINGS.line}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" data-icon-key={key} dangerouslySetInnerHTML={{ __html: drawing }} />;
  }
  Icon.displayName = `Icon(${key})`;
  return Icon;
}

/** The slash an off face is struck with, corner to corner as Tabler's own off faces have it. */
const SLASH = "M3 3l18 18";
/** The meaning `key` turned off where the set has no off face for its drawing: the set's drawing, cut back round a slash (a
 *  mask of its own, 5 wide: the light either side of the line), and the slash over it at the set's line. As `icon`
 *  otherwise: its default `box`, the caller's size, hidden, `data-icon-key` the meaning. */
function struck(key: IconKey, box: number) {
  const drawing = DRAWINGS.icons[key];
  function Icon({ className, size }: IconProps) {
    const mask = "sv-struck-" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
    return <svg className={className} width={size ?? box} height={size ?? box} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={DRAWINGS.line}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" data-icon-key={key}>
      <mask id={mask}><rect width="24" height="24" fill="#fff" stroke="none" /><path d={SLASH} stroke="#000" strokeWidth={5} /></mask>
      <g mask={`url(#${mask})`} dangerouslySetInnerHTML={{ __html: drawing }} />
      <path d={SLASH} />
    </svg>;
  }
  Icon.displayName = `Icon(${key})`;
  return Icon;
}

// ----- the room
/** Puts a setting back to what it was before a person chose. */
export const RestoreIcon = icon("restore", 12);
export const ConversationsIcon = icon("conversations", 16);
export const MachinesIcon = icon("machines", 16);
/** This computer, wherever a machine is shown (the setup's choice, Settings › Machines, the recap): a laptop. */
export const ThisComputerIcon = icon("thisComputer", 18);
/** Another machine (one paired with this device): a server — never the same glyph as this computer's. */
export const OtherMachineIcon = icon("otherMachine", 18);
/** Renames what it sits beside. */
export const EditIcon = icon("edit", 14);
export const DeleteIcon = icon("delete", 16);
/** The voice detector (Silero VAD): it hears when someone speaks. */
export const VoiceDetectionIcon = icon("voiceDetection", 16);
export const ConnectorIcon = icon("connector", 12);
export const ChevronIcon = icon("chevron", 16);
/** Puts away what dropped from above: a phone's conversations panel. */
export const CloseUpIcon = icon("closeUp", 18);
/** More of a list above, or below, what it shows: a select's long list. */
export const MoreAboveIcon = icon("moreAbove", 14);
export const MoreBelowIcon = icon("moreBelow", 14);
/** The side panel, folding away and coming back. */
export const SidebarCollapseIcon = icon("sidebarCollapse", 18);
export const SidebarExpandIcon = icon("sidebarExpand", 18);
export const MoreIcon = icon("more", 18);
export const MoreVerticalIcon = icon("moreVertical", 18);
export const CloseIcon = icon("close", 18);
export const CopyIcon = icon("copy", 18);
/** Doing it again: Retry, Try again, Check again, Reconnect, Reload, a new code. */
export const RefreshIcon = icon("refresh", 18);
export const SettingsIcon = icon("settings", 22);

// ----- the call
export const MicrophoneIcon = icon("microphone", 24);
export const MicrophoneOffIcon = icon("microphoneOff", 24);
/** Back to the whole app, from the desktop app's call controls card. */
export const OpenAppIcon = icon("openApp", 16);
/** A link that opens somewhere else, in a new tab. */
export const ExternalLinkIcon = icon("externalLink", 14);
/** Connecting something — a provider's key (Connect, Add the key), an agent, a machine (Pair again) — and taking it back. */
export const LinkIcon = icon("link", 16);
export const UnlinkIcon = icon("unlink", 16);
/** Showing what a secret field holds, and hiding it again. */
export const EyeIcon = icon("eye", 16);
export const EyeOffIcon = icon("eyeOff", 16);
/** Playing something to hear, and stopping it (StopIcon also stops a try, and this computer's service). */
export const PlayIcon = icon("play", 16);
export const StopIcon = icon("stop", 14);
/** Back a step. */
export const BackIcon = icon("back", 16);
/** Into a page of its own, at a row's end (a phone's Settings): turned for a right-to-left page where it is drawn. */
export const OpenPageIcon = icon("openPage", 16);
/** Searching a list. */
export const SearchIcon = icon("search", 16);
/** A language: the language picker's box where no label names it (a filter). */
export const LanguageIcon = icon("language", 16);
export const SpeakerIcon = icon("speaker", 20);
/** An agent at work, wherever a state is shown as an icon: three dots (the operator's choice, 2026-11-05: not a cog, not an
 *  hourglass): the transcript's Working row, the floating card's state line (StateGlyph). The conversations' cards say it by
 *  their blinking dot. */
export const WorkingIcon = icon("working", 16);
/** Can't receive (reach holding: the agent is there and cannot take what is said): a tray struck through (decided 2026-11-05,
 *  replacing the pause). */
export const CantReceiveIcon = icon("cantReceive", 16);
/** Transcribing: a waveform, the voice going in. */
export const VoiceBarsIcon = icon("voiceBars", 14);
/** Offline: a circle struck through. */
export const OfflineIcon = icon("offline", 16);

/** What an agent is doing, or cannot do, as an icon (the decided state icons): the microphone while it
 *  listens, a waveform while it transcribes, a speaker while it speaks, three dots while it works, a struck microphone
 *  while the person is muted, a struck tray while it cannot receive, a struck circle while it is offline. Its colour is the
 *  state's, the only one it wears (styles/components.css `.state-glyph`: the `--sv-state-*` tokens): the words beside it are never tinted. */
export type StateGlyphKind = "listening" | "transcribing" | "speaking" | "working" | "muted" | "holding" | "offline";
export function StateGlyph({ kind, size, className }: { kind: StateGlyphKind; size?: number; className?: string }) {
  const classes = "state-glyph state-glyph-" + kind + (className ? " " + className : "");
  switch (kind) {
    case "listening": return <MicrophoneIcon className={classes} size={size ?? 16} />;
    case "transcribing": return <VoiceBarsIcon className={classes} size={size ?? 16} />;
    case "speaking": return <SpeakerIcon className={classes} size={size ?? 16} />;
    case "working": return <WorkingIcon className={classes} size={size ?? 16} />;
    case "muted": return <MicrophoneOffIcon className={classes} size={size ?? 16} />;
    case "holding": return <CantReceiveIcon className={classes} size={size ?? 16} />;
    case "offline": return <OfflineIcon className={classes} size={size ?? 16} />;
  }
}
export const CallIcon = icon("call", 22);
export const HangupIcon = icon("hangup", 22);
export const SkipIcon = icon("skip", 22);
export const DownloadsIcon = icon("downloads", 18);
export const ListenAgainIcon = icon("listenAgain", 14);
export const PauseIcon = icon("pause", 16);
/** A try's recording, played and paused (TryTake). */
export const PlayRecordingIcon = icon("playRecording", 16);
export const PauseRecordingIcon = icon("pauseRecording", 16);
export const KeyboardIcon = icon("keyboard", 20);
/** What is said, shown on the stage as it is said: on (the CC badge), or turned off (the badge struck through: the set has no off
 *  face for it). */
export const CaptionsIcon = icon("captions", 22);
export const CaptionsOffIcon = struck("captionsOff", 22);
/** Sends what was written: the composer's paper plane. */
export const SendIcon = icon("send", 18);

// ----- a message's delivery, drawn like the play mark beside it so both sit on the time's line at one size
export const SentIcon = icon("sent", 12);
export const ReadIcon = icon("read", 12);
export const PendingIcon = icon("pending", 12);
export const UncertainIcon = icon("uncertain", 12);

// ----- what answers, when a row names it
// One object each, in one stroke: what you say going in is the microphone, the voice coming out its waveform, a model a
// box you download — the same drawing wherever the meaning shows.
export const ModelsIcon = icon("models", 16);
export const ListensIcon = icon("listens", 12);
export const SpeaksIcon = icon("speaks", 12);

// ----- the settings, one mark per section
export const GeneralIcon = icon("general", 16);
export const VoicesIcon = icon("voices", 16);
export const TranscriptionIcon = icon("transcription", 16);
/** When the person's turn ends: the smart end of turn's model. */
export const EndOfTurnIcon = icon("endOfTurn", 16);
/** On into what comes next: Continue, Enter Sidevoice. It follows its words, where the eye goes on. */
export const ArrowRightIcon = icon("arrowRight", 18);
/** Leaving a page for where it was opened from (Settings back to the room). */
export const ArrowLeftIcon = icon("arrowLeft", 20);
/** Something of Sidevoice's own has a newer version: the app, the page, a machine's service. Not a model's download. */
export const UpdateIcon = icon("update", 18);
/** The call's own behaviour: your turn, the sound while the agent works, the screen. */
export const CallSettingsIcon = icon("callSettings", 16);
/** The desktop app's floating call card, over the other apps. */
export const FloatingCardIcon = icon("floatingCard", 16);
/** The keys for the microphone: the desktop app's global one, and those the room answers while it is in front. */
export const ShortcutsIcon = icon("shortcuts", 16);
/** What this device lets Sidevoice use (Settings › Permissions). */
export const PermissionsIcon = icon("permissions", 16);
export const IntegrationsIcon = icon("integrations", 16);
/** Replace a provider's key. */
export const ReplaceKeyIcon = icon("replaceKey", 18);
export const AdvancedIcon = icon("advanced", 16);
/** What Sidevoice does when something fails, and what it writes down while it works (Settings › Crash reports). */
export const CrashReportsIcon = icon("crashReports", 16);
/** What narrows a list: the logs' filters. */
export const FiltersIcon = icon("filters", 16);
/** Showing a folder in the system's file manager (the logs'). */
export const FolderIcon = icon("folder", 16);
/** Developer options (Settings, in a nightly with developer mode on). */
export const DeveloperIcon = icon("developer", 16);

// ----- what a button does: the action's own mark, worn in every role the button takes (Button's icon rule)
/** Trying something out to see it work: a voice, a transcription, the end of a turn, the thinking sound; its Stop is StopIcon. */
export const TryIcon = icon("try", 16);
/** Starting what runs on its own, this computer's service, as Stop (StopIcon) ends it. */
export const StartIcon = icon("start", 16);
/** Starting something over, now: the service (Restart), the app (Restart now, Restart to update). */
export const RestartIcon = icon("restart", 18);
/** Letting Sidevoice use something of this device's: the microphone, the screen's sound, other apps' media. */
export const AllowIcon = icon("allow", 18);
/** Putting Sidevoice on this computer: the app installs it (Use agents on this computer, Prepare this computer). */
export const InstallIcon = icon("install", 18);
/** Keeping what was typed: a name. */
export const SaveIcon = icon("save", 18);
/** Scanning a QR code with the camera: the pairing code a machine shows, on a phone (its typed way is KeyboardIcon). */
export const ScanCodeIcon = icon("scanCode", 18);

// ----- a state, said beside its words
export const CheckIcon = icon("check", 18);
export const WarningIcon = icon("warning", 18);
export const AddIcon = icon("add", 18);
export const InfoIcon = icon("info", 18);
/** Something new under it (VARIANTS `new-mark` A): a filled sparkle, as a star is never a state anywhere in the room.
 *  The outline in the ground behind it is the stylesheet's. */
export const NewSparkleIcon = icon("newSparkle", 12);

/* The transcript's own marks (features/conversation): its head's, a message's delivery ticks, a reply's replay and fold, the jump
 * to the latest, the person's open turn. */
/** The transcript, by its lines (its head, T59: the stage's transcript button's, the empty transcript's). */
export const TranscriptLinesIcon = icon("transcriptLines", 16);
/** Puts the transcript away (its head's ×). */
export const TranscriptCloseIcon = icon("transcriptClose", 15);
/** Plays a reply again, inside its message (T42): filled. */
export const ReplayIcon = icon("replay", 12);
/** A message the agent has read: the two ticks; one, delivered. Their box is wider than tall: the drawing keeps its height. */
export const ReadTicksIcon = icon("readTicks", [15, 10]);
export const SentTickIcon = icon("sentTick", [15, 10]);
/** A reply that never played (T49): a circle struck through. */
export const NotPlayedIcon = icon("notPlayed", 15);
/** Opens and closes what is folded: the arrow the not-played mark turns into. */
export const UnfoldIcon = icon("unfold", 15);
/** Back to the latest message (T38). */
export const ToLatestArrowIcon = icon("toLatestArrow", 16);
/** The person's open turn: the microphone, and the × that takes the turn back. */
export const TurnMicIcon = icon("turnMic", 13);
export const TurnCancelIcon = icon("turnCancel", 11);

/** The cartoon burst with its "!" that says a conversation needs the person (the state-colours demo's `BANG`): a yellow burst in a dark ink
 *  outline, a little tilted, on the corner of the creature's square. Its colours are its own, not the theme's: it reads on any card. */
export function AttentionBurstIcon({ className, size = 30 }: IconProps) {
  return <svg className={className} viewBox="0 0 30 30" width={size} height={size} aria-hidden="true">
    <path d="M15 1.5l3.4 5.2 6-1.7-1.2 6.1 5.3 3.4-5.3 3.4 1.2 6.1-6-1.7L15 27.5l-3.4-5.2-6 1.7 1.2-6.1-5.3-3.4 5.3-3.4-1.2-6.1 6 1.7z" fill="#ffcf4a" stroke="#2a1a40" strokeWidth="2" strokeLinejoin="round" />
    <path d="M13.4 8.6h3.2l-.7 8h-1.8z" fill="#2a1a40" stroke="#2a1a40" strokeWidth="1.2" strokeLinejoin="round" />
    <circle cx="15" cy="20.4" r="1.9" fill="#2a1a40" />
  </svg>;
}

/* A platform's mark: the set's where it has one (Apple's, Windows'), and Linux's drawn here as a line drawing with the set's
 * round caps and joins, for Tabler has none. */
export const AppleIcon = icon("apple", 12);

export function LinuxIcon({ className, size = 12 }: IconProps) {
  return <svg className={className} viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3c-2.5 0-4 2-4 4.5 0 1.5-.5 2.5-1.5 4S5 14.5 5 16.5c0 2.5 2 3.5 3.5 3.5S11 19 12 19s2 1 3.5 1S19 19 19 16.5c0-2-.5-3-1.5-5S16 9 16 7.5C16 5 14.5 3 12 3Z" /><path d="M10 8.5h.01M14 8.5h.01M11 11h2l-1 1.5-1-1.5Z" /></svg>;
}

export const WindowsIcon = icon("windows", 12);

/** Another product's mark as its brand kit draws it, unaltered: in the text's colour where the kit allows one colour,
 *  in its own where it does not (Claude's). Hidden from assistive tech: its name is always said beside it. */
/** `scale` evens out the marks whose kit drawing keeps its clear space inside it: drawn that much larger, the space
 *  spills out of the box, and the marks sit at one size beside each other. */
function logo(source: string, scale = 1) {
  const inset = ((scale - 1) / 2) * -100;
  const svg = source.replace("<svg ", `<svg width="${scale * 100}%" height="${scale * 100}%" style="margin:${inset}%" `);
  return function Logo({ className, size = 12 }: IconProps) {
    return <span className={className ? "ui-logo " + className : "ui-logo"} style={{ display: "inline-block", flex: "none", width: size, height: size, lineHeight: 0 }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />;
  };
}

export const ClaudeIcon = logo(claudeLogo);
/** Codex has no mark of its own for integrations: it wears OpenAI's. */
export const CodexIcon = logo(codexLogo, 1.6);
export const CursorIcon = logo(cursorLogo);
export const OpenAILogo = logo(openAiLogo, 1.6);
export const ElevenLabsLogo = logo(elevenLabsLogo, 2);
/** Any coding agent we do not recognise: it reaches Sidevoice over the Model Context Protocol, whose mark it wears. */
export const McpLogo = logo(mcpLogo);

/** A provider's mark by its catalogue id; none for a provider without one here. */
export function ProviderLogo({ provider, size = 20 }: { provider: string; size?: number }) {
  if (provider === "openai") return <OpenAILogo size={size} />;
  if (provider === "elevenlabs") return <ElevenLabsLogo size={size} />;
  return null;
}

/** The brand mark (from the Sidevoice brand kit): four bars in the text colour, and the fourth, the
 *  other voice, always in mustard. */
export function SidevoiceMark({ className, size = 22 }: IconProps) {
  return <svg className={className} viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true"><rect x="1.5" y="9" width="3" height="6" rx="1.5" /><rect x="6" y="6" width="3" height="12" rx="1.5" /><rect x="10.5" y="1.5" width="3" height="21" rx="1.5" /><rect x="15" y="6" width="3" height="12" rx="1.5" style={{ fill: "var(--sv-voice)" }} /><rect x="19.5" y="9" width="3" height="6" rx="1.5" /></svg>;
}

/** The brand tile, the app icon (the brand kit's logo/tile/sidevoice-tile.svg, the file unaltered): the mark in lila on a
 *  berenjena square with an app icon's corners (a quarter of its side), its fourth bar mustard. Its colours are its own,
 *  in every theme. Sized by `size`, or by a stylesheet (a width and height in CSS win over the attributes). `corner` is
 *  the QR's mark's: the square's corners as a share of its side (0 square … 0.5 round) — the product's QR draws it at 0.15
 *  (QrCode's QR_FINAL), the catalogue's QR editor tries others; everywhere else, the brand's. */
const SIDEVOICE_TILE = sidevoiceTile.replace(/^<svg[^>]*>|<\/svg>\s*$/g, "");
export function SidevoiceTile({ className, size = 24, corner }: IconProps & { corner?: number }) {
  const drawing = corner == null ? SIDEVOICE_TILE : SIDEVOICE_TILE.replace(/^(<rect width="24" height="24" rx=")6(")/, `$1${Math.round(Math.min(Math.max(corner, 0), 0.5) * 24000) / 1000}$2`);
  return <svg className={className} viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" dangerouslySetInnerHTML={{ __html: drawing }} />;
}

/** The tile's five bars as the file draws them (in its 24 units, left to right, each with its own fill: lila, the fourth
 *  mustard), read from the file itself so a new tile brings its own: what the catalogue's QR editor draws a finder pattern's
 *  middle with (QrCodeLab's `logo` pupil). Read by a call marked pure: the app never reads them, and its build keeps none of
 *  it. */
function tileBars() {
  return [...sidevoiceTile.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)" rx="([\d.]+)" fill="(#[0-9a-f]{6})"\/>/g)]
    .map(([, x, y, width, height, rx, fill]) => ({ x: Number(x), y: Number(y), width: Number(width), height: Number(height), rx: Number(rx), fill }));
}
export const SIDEVOICE_TILE_BARS = /* @__PURE__ */ tileBars();

/** The logo for what a machine said it runs, from the first word of its platform line; a machine we
 *  cannot place gets the plain machine. */
export function PlatformIcon({ platform, size = 12 }: { platform: string; size?: number }) {
  const name = platform.toLowerCase();
  if (name.startsWith("macos") || name.startsWith("darwin") || name.startsWith("ios")) return <AppleIcon size={size} />;
  if (name.startsWith("windows") || name.startsWith("win32")) return <WindowsIcon size={size} />;
  if (name.startsWith("linux")) return <LinuxIcon size={size} />;
  return <MachinesIcon size={size} />;
}

/** A harness as its own mark, never its name in words: the ones we recognise by theirs, any other by MCP's. The
 *  harness says who it is as it likes ("claude", "claude-code"); what follows the product's name does not matter. */
export function HarnessIcon({ harness, size = 12 }: { harness: string; size?: number }) {
  const id = harness.toLowerCase();
  if (id === "claude" || id.startsWith("claude-")) return <ClaudeIcon size={size} />;
  if (id === "codex" || id.startsWith("codex-")) return <CodexIcon size={size} />;
  if (id === "cursor" || id.startsWith("cursor-")) return <CursorIcon size={size} />;
  return <McpLogo size={size} />;
}
