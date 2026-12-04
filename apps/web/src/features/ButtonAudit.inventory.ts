import type { ButtonProps, ButtonVariant, IconButtonSize } from "@sidevoice/ui/primitives";
import type * as Icons from "@sidevoice/ui/icons";
import type { MessageKey } from "../i18n/translator";

/* Every <Button> and <IconButton> the product renders (2026-11-30), outside stories, tests and the standalone
 * design-system page: what the "Product/Button audit" story draws, and what
 * the handover's button inventory lists. Catalogue-only: nothing in the app imports it. A call site whose variant or
 * label depends on state has one entry per variant it takes; its other labels are `alt`. `at` is the opening tag's
 * line, relative to src/. */

/** What the button sits on where it really shows, so the comparison is honest. */
export type AuditSurface = "page" | "card" | "dialog" | "popover" | "call" | "alert-danger" | "alert-warning" | "alert-accent";
export type AuditIcon = Extract<keyof typeof Icons, `${string}Icon`>;

export interface AuditButton {
  at: string;
  /** What it says, or its accessible name (and tooltip) when it is only an icon: a catalogue key, or `text`. */
  label?: MessageKey;
  params?: Record<string, string | number>;
  /** The other words the same button takes in other states. */
  alt?: MessageKey[];
  /** Words with no catalogue key (the developer panel's). */
  text?: string;
  variant: ButtonVariant;
  tone?: "accent" | "neutral" | "danger";
  size?: NonNullable<ButtonProps["size"]>;
  icon?: AuditIcon;
  iconEnd?: AuditIcon;
  /** A Button that draws only its icon(s): the label is its aria-label. */
  iconOnly?: boolean;
  /** An IconButton: the label is its accessible name and tooltip. */
  iconButton?: { size: IconButtonSize; shape?: "circle"; elevated?: boolean };
  /** Restyled in place by the call bar (call-view.css): "connect" is painted green to call, red to hang up. */
  callButton?: boolean | "connect";
  block?: boolean;
  state?: "loading" | "waiting";
  /** Other call sites that draw the same button (same variant, size and words). */
  also?: string[];
  /** When its variant depends on state: the condition for this entry. */
  when?: string;
  note?: string;
}

export interface AuditRow { where: string; surface: AuditSurface; buttons: AuditButton[] }
export interface AuditScreen { screen: string; rows: AuditRow[] }

export const BUTTON_AUDIT: AuditScreen[] = [
  { screen: "Room: header and conversations", rows: [
    { where: "Room header · all conversations, settings", surface: "page", buttons: [
      { at: "features/room/RoomHeader.tsx:53", label: "header.allConversations", params: { n: 3 }, variant: "ghost", tone: "neutral", size: "sm", icon: "ConversationsIcon", iconEnd: "ChevronIcon", iconOnly: true, note: "Shows the count between the icons" },
      { at: "features/room/RoomHeader.tsx:160", label: "header.settings", alt: ["settings.attention", "highlights.gear", "settings.updateAvailable"], variant: "ghost", tone: "neutral", size: "icon", icon: "SettingsIcon", iconOnly: true },
    ] },
    { where: "Conversations sidebar · logo row and head", surface: "page", buttons: [
      { at: "features/room/conversations-toggle.tsx:48", label: "sidebar.collapse", alt: ["sidebar.expand"], variant: "ghost", tone: "neutral", icon: "SidebarCollapseIcon", iconButton: { size: "md" }, note: "In the logo row (web#645); md open and in the rail (T9), riding the column's edge to the logo's slot, its glyph crossfading to SidebarExpandIcon" },
      { at: "features/room/ConversationSidebar.tsx:123", label: "sidebar.close", variant: "ghost", tone: "neutral", icon: "CloseUpIcon", iconButton: { size: "sm" } },
      { at: "features/room/ConversationSidebar.tsx:162", label: "sidebar.options", params: { title: "sidevoice-web" }, variant: "ghost", tone: "neutral", icon: "MoreIcon", iconButton: { size: "sm" } },
    ] },
    { where: "Conversations sidebar · new conversation, settings", surface: "page", buttons: [
      { at: "features/room/NewConversation.tsx:24", label: "sidebar.new", variant: "secondary", block: true, icon: "AddIcon", note: "The same button in the rail (T9): narrowed to its +, its frame and words gone, its name its tooltip" },
      { at: "features/room/ConversationSidebar.tsx:196", label: "header.settings", variant: "ghost", tone: "neutral", block: true, icon: "SettingsIcon", note: "The same button in the rail (T9): narrowed to its gear, its name its tooltip" },
    ] },
    { where: "New conversation panel · closing it", surface: "popover", buttons: [
      { at: "features/room/NewConversation.tsx:42", label: "devices.gotIt", variant: "primary", size: "sm", note: "Under what to tell the agent, centred (T27)" },
      { at: "features/room/NewConversation.tsx:43", label: "ui.close", variant: "ghost", tone: "neutral", icon: "CloseIcon", iconButton: { size: "sm" }, note: "At the panel's top corner (T27)" },
    ] },
    { where: "Settings · a “New” mark", surface: "card", buttons: [
      { at: "features/highlights/highlights.tsx:202", label: "highlights.dismiss", variant: "ghost", tone: "neutral", icon: "CloseIcon", iconButton: { size: "xs" } },
    ] },
  ] },
  { screen: "Call: stage and call bar", rows: [
    { where: "Stage · nobody chosen", surface: "page", buttons: [
      { at: "features/call/CallStage.tsx:216", label: "stage.chooseConversation", variant: "primary" },
    ] },
    { where: "Stage · paired with no machine", surface: "page", buttons: [
      { at: "features/pairing/Unpaired.tsx:68", label: "call.pairMachine", variant: "primary", icon: "LinkIcon", note: "The stage as the unpaired state (decided, V11 B): opens the pairing dialog" },
    ] },
    { where: "Stage · a voice model needs setting up", surface: "card", buttons: [
      { at: "features/call/VoiceSetupCard.tsx:26", label: "voiceModels.openSettings", variant: "primary" },
    ] },
    { where: "Call bar · microphone, skip, call, transcript", surface: "call", buttons: [
      { at: "features/call/CallIndicators.tsx:66", label: "session.mic.mute", alt: ["session.mic.unmute"], variant: "ghost", size: "icon", icon: "MicrophoneIcon", iconOnly: true, callButton: true },
      { at: "features/call/CallIndicators.tsx:28", label: "toolbar.skip", variant: "ghost", size: "icon", icon: "SkipIcon", iconOnly: true, callButton: true },
      { at: "features/call/CallIndicators.tsx:84", label: "session.call.join", alt: ["session.call.leave"], variant: "primary", size: "icon", icon: "CallIcon", iconOnly: true, callButton: "connect", note: "variant primary, painted green/red in place: the primary scope never reaches it" },
      { at: "features/call/CallIndicators.tsx:45", label: "toolbar.captionsHide", alt: ["toolbar.captionsShow"], variant: "ghost", size: "icon", icon: "CaptionsIcon", iconOnly: true, callButton: true },
      { at: "features/call/TranscriptEntry.tsx:17", label: "transcript.show", alt: ["transcript.hide"], variant: "secondary", size: "icon", icon: "TranscriptLinesIcon", iconOnly: true },
    ] },
    { where: "Call menu (⋮)", surface: "popover", buttons: [
      { at: "features/call/CallToolbar.tsx:31", label: "header.stats", variant: "ghost", tone: "neutral", size: "sm", note: "restyled in place as a menu row (.call-menu-panel #stats-open)" },
    ] },
    { where: "Person's turn on the stage · cancel sending", surface: "page", buttons: [
      { at: "features/call/PersonTurn.tsx:126", label: "stage.cancelTurn", variant: "ghost", tone: "neutral", size: "sm" },
    ] },
    { where: "Audio devices panel", surface: "popover", buttons: [
      { at: "features/call/AudioDevices.tsx:139", label: "devices.speaker", variant: "secondary", size: "md", block: true, icon: "SpeakerIcon" },
      { at: "features/call/AudioDevices.tsx:220", label: "devices.gotIt", variant: "primary", size: "sm", note: "The panel's one button once a device is lost: primary sm (Popover's Got it, V5)" },
    ] },
    { where: "Voice models panel · a model that needs something", surface: "popover", buttons: [
      { at: "features/call/VoiceModels.tsx:68", label: "voiceModels.addKey", variant: "tonal", size: "sm" },
      { at: "features/call/VoiceModels.tsx:69", label: "voiceModels.download", alt: ["voiceModels.retry"], variant: "tonal", size: "sm" },
      { at: "features/call/VoiceModels.tsx:71", label: "voiceModels.openSettings", variant: "secondary", size: "sm" },
    ] },
  ] },
  { screen: "Conversation: transcript and composer", rows: [
    { where: "Composer · send", surface: "page", buttons: [
      { at: "features/conversation/Composer.tsx:38", label: "transcript.sendLabel", variant: "primary", size: "icon-sm", icon: "SendIcon", iconOnly: true },
    ] },
    { where: "Messages · listen again, cancel a turn, jump to the latest", surface: "page", buttons: [
      { at: "features/conversation/ListenAgain.tsx:10", label: "messages.listenAgain", variant: "ghost", tone: "neutral", icon: "ReplayIcon", iconButton: { size: "xs", shape: "circle" } },
      { at: "features/conversation/MessageBubble.tsx:47", label: "messages.cancel", variant: "secondary", icon: "TurnCancelIcon", iconButton: { size: "xs", shape: "circle" }, also: ["features/call/PersonTurn.tsx:105"], note: "CancelTurn: the stage pill's × too (T20)" },
      { at: "features/conversation/MessageList.tsx:134", label: "messages.toLatest", variant: "secondary", icon: "ToLatestArrowIcon", iconButton: { size: "md", shape: "circle", elevated: true }, note: "JumpToLatest (src/ui)" },
    ] },
  ] },
  { screen: "Connection statistics dialog", rows: [
    { where: "Body · aggregates", surface: "dialog", buttons: [
      { at: "features/diagnostics/ConnectionStatsDialog.tsx:46", label: "stats.copyAggregates", variant: "secondary", size: "sm", icon: "CopyIcon", note: "CopyButton labelled (T25): its icon crossfades to ✓ and a Copied note shows over it" },
    ] },
    { where: "Footer · the only action", surface: "dialog", buttons: [
      { at: "features/diagnostics/ConnectionStatsDialog.tsx:22", label: "stats.refresh", variant: "secondary", icon: "RefreshIcon" },
    ] },
  ] },
  { screen: "Room notices, banners and boot errors", rows: [
    { where: "Banner · this computer unavailable", surface: "alert-danger", buttons: [
      { at: "features/settings/LocalHostBanner.tsx:46", label: "hosts.start", variant: "primary", size: "sm", when: "it can be started" },
      { at: "features/settings/LocalHostBanner.tsx:46", label: "hosts.retry", variant: "secondary", size: "sm", icon: "RefreshIcon", when: "otherwise" },
    ] },
    { where: "Microphone notices · listening only, or silent", surface: "alert-warning", buttons: [
      { at: "features/call/MicrophoneNotices.tsx:37", label: "call.allowMicrophone", variant: "secondary", size: "sm", icon: "MicrophoneIcon", note: "Listening only: opens Settings › Permissions; not offered where there is no microphone permission to allow" },
      { at: "features/call/MicrophoneNotices.tsx:46", label: "call.chooseMicrophone", variant: "secondary", size: "sm", icon: "MicrophoneIcon", note: "Silent: opens Settings › Call, its microphone picker focused (T34)" },
    ] },
    { where: "Crash reports notice · its link to Settings", surface: "alert-accent", buttons: [
      { at: "features/crash-reports/CrashReportsNotice.tsx:40", label: "crashReports.notice.settings", variant: "link", note: "A hand-made .crash-link until T20" },
    ] },
    { where: "Update toast · its action, then hide", surface: "alert-accent", buttons: [
      { at: "features/updates/UpdateNotice.tsx:106", label: "updates.action.download", alt: ["updates.notice.restart", "updates.reload", "updates.action.cancelDownload"], variant: "primary", size: "sm", when: "acts here" },
      { at: "features/updates/UpdateNotice.tsx:106", label: "settings.updates.see", variant: "secondary", size: "sm", when: "lands in Settings" },
      { at: "ui/primitives/Alert.tsx:37", label: "updates.notice.hide", variant: "ghost", tone: "neutral", icon: "CloseIcon", iconButton: { size: "xs" } },
    ] },
    { where: "Boot failure page", surface: "page", buttons: [
      { at: "main.tsx:94", label: "app.retry", variant: "secondary", size: "sm", icon: "RefreshIcon" },
    ] },
    { where: "Crash fallback (error boundary)", surface: "page", buttons: [
      { at: "app/ErrorBoundary.tsx:38", label: "app.reload", variant: "primary", size: "sm" },
    ] },
  ] },
  { screen: "No machine and preparing this computer", rows: [
    { where: "No machine · two ways", surface: "page", buttons: [
      { at: "features/pairing/NoMachineScreen.tsx:58", label: "localInstall.cta", variant: "primary" },
      { at: "features/pairing/NoMachineScreen.tsx:59", label: "noMachine.connect", variant: "secondary", icon: "AddIcon", when: "installing here is offered" },
    ] },
    { where: "No machine · one way", surface: "page", buttons: [
      { at: "features/pairing/NoMachineScreen.tsx:59", label: "noMachine.connect", variant: "primary", icon: "AddIcon", when: "only way" },
    ] },
    { where: "No machine · back from preparing", surface: "page", buttons: [
      { at: "features/pairing/NoMachineScreen.tsx:54", label: "wizard.back", variant: "ghost", tone: "neutral", size: "sm", icon: "BackIcon" },
    ] },
    { where: "Prepare this computer", surface: "page", buttons: [
      { at: "features/pairing/PrepareThisComputer.tsx:41", label: "wizard.prepare", variant: "primary" },
      { at: "ui/primitives/DisclosureButton.tsx:14", label: "agents.manual.toggle", variant: "ghost", size: "sm", iconEnd: "ChevronIcon" },
    ] },
    { where: "Local install · call to action (also Settings › Machines)", surface: "page", buttons: [
      { at: "features/pairing/LocalHostInstallEntry.tsx:106", label: "localInstall.cta", variant: "primary" },
    ] },
    { where: "Local install · installing", surface: "page", buttons: [
      { at: "features/pairing/LocalHostInstallEntry.tsx:135", label: "localInstall.cancel", variant: "ghost", tone: "neutral", size: "sm" },
    ] },
    { where: "Local install · failed", surface: "page", buttons: [
      { at: "features/pairing/LocalHostInstallEntry.tsx:137", label: "localInstall.retry", variant: "primary", size: "sm" },
      { at: "features/pairing/LocalHostInstallEntry.tsx:115", label: "localInstall.copyDetails", variant: "ghost", size: "sm", icon: "CopyIcon", note: "CopyButton labelled (T25): its icon crossfades to ✓ and a Copied note shows over it" },
      { at: "features/pairing/LocalHostInstallEntry.tsx:139", label: "localInstall.connectAnother", variant: "ghost", size: "sm" },
    ] },
  ] },
  { screen: "Pairing dialog (connect to a machine)", rows: [
    { where: "Form · how do I get a code, address info", surface: "dialog", buttons: [
      { at: "ui/primitives/DisclosureButton.tsx:14", label: "pairing.howToggle", variant: "ghost", size: "sm", iconEnd: "ChevronIcon" },
      { at: "ui/primitives/InfoTip.tsx:11", label: "pairing.addressWhenAbout", variant: "ghost", tone: "neutral", icon: "InfoIcon", iconButton: { size: "sm" } },
    ] },
    { where: "Code expired", surface: "alert-danger", buttons: [
      { at: "features/pairing/PairMachine.tsx:104", label: "pairing.copyCommand", variant: "secondary", size: "sm", icon: "CopyIcon", note: "CopyButton labelled (T25): its icon crossfades to ✓ and a Copied note shows over it" },
    ] },
    { where: "Machine answers only without encryption", surface: "alert-warning", buttons: [
      { at: "features/pairing/PairMachine.tsx:372", label: "pairing.connectInsecure", alt: ["pairing.connectingInsecure"], variant: "secondary" },
    ] },
    { where: "Form · scanning the code (the phone app's camera only; where Scan sits is open, VARIANTS pairingScan)", surface: "dialog", buttons: [
      { at: "features/pairing/PairMachine.tsx:433", label: "pairing.scan", variant: "secondary", icon: "ScanCodeIcon", when: "under the field (the default)" },
      { at: "features/pairing/PairMachine.tsx:412", label: "pairing.scan", variant: "ghost", tone: "neutral", icon: "ScanCodeIcon", iconButton: { size: "md" }, when: "A · in the field" },
      { at: "features/pairing/PairMachine.tsx:423", label: "pairing.scanShort", variant: "secondary", size: "lg", icon: "ScanCodeIcon", when: "B · two ways" },
      { at: "features/pairing/PairMachine.tsx:424", label: "pairing.typeCode", variant: "secondary", size: "lg", icon: "KeyboardIcon", when: "B · two ways" },
      { at: "features/pairing/PairMachine.tsx:419", label: "pairing.scan", variant: "tonal", icon: "ScanCodeIcon", when: "C · scan first, in the card", note: "on the viewfinder card's berenjena (Grafito tokens)" },
      { at: "features/pairing/PairMachine.tsx:391", label: "pairing.typeCode", variant: "ghost", size: "sm", icon: "KeyboardIcon", when: "C · under the card; beside Cancel in the camera's layer while it scans" },
      { at: "features/pairing/PairMachine.tsx:428", label: "pairing.scan", variant: "ghost", size: "sm", icon: "ScanCodeIcon", when: "D · in the label row" },
    ] },
    { where: "Camera not allowed (the system said no)", surface: "alert-warning", buttons: [
      { at: "features/pairing/PairMachine.tsx:435", label: "pairing.scanSettings", variant: "secondary", size: "sm" },
    ] },
    { where: "Viewfinder (over the camera)", surface: "dialog", buttons: [
      { at: "features/pairing/ScanOverlay.tsx:26", label: "pairing.scanCancel", variant: "secondary", also: ["features/pairing/ScanOverlay.tsx:38"], note: "on the viewfinder's berenjena scrim, Grafito tokens; C's in the card's layer" },
    ] },
    { where: "Footer", surface: "dialog", buttons: [
      { at: "features/pairing/PairingDialog.tsx:47", label: "hosts.cancel", variant: "secondary" },
      { at: "features/pairing/PairMachine.tsx:394", label: "pairing.connect", variant: "primary", icon: "LinkIcon" },
    ] },
  ] },
  { screen: "Onboarding (setup wizard)", rows: [
    { where: "Footer · a step", surface: "page", buttons: [
      { at: "features/onboarding/Wizard.tsx:405", label: "wizard.back", variant: "ghost", tone: "neutral", icon: "BackIcon" },
      { at: "features/onboarding/Wizard.tsx:443", label: "wizard.skip.later", variant: "ghost", tone: "neutral" },
      { at: "features/onboarding/Wizard.tsx:406", label: "wizard.continue", variant: "primary", also: ["features/onboarding/Wizard.tsx:408", "features/onboarding/Wizard.tsx:419", "features/onboarding/Wizard.tsx:421"], note: "steps W0; W1, W2r, W3 at the also lines" },
    ] },
    { where: "Footer · this computer still preparing", surface: "page", buttons: [
      { at: "features/onboarding/Wizard.tsx:414", label: "wizard.continue", variant: "primary", state: "waiting", note: "waiting look hard-codes --sv-accent (permissions.css), not the primary token" },
    ] },
    { where: "Microphone step · continue", surface: "page", buttons: [
      { at: "features/onboarding/PermissionsStep.tsx:42", label: "wizard.continue", variant: "primary" },
    ] },
    { where: "Prepare step · recover this computer", surface: "page", buttons: [
      { at: "features/onboarding/Wizard.tsx:162", label: "hosts.start", alt: ["hosts.retry", "hosts.reconnect"], variant: "primary" },
    ] },
    { where: "Transcription / voice step · before trying", surface: "page", buttons: [
      { at: "features/onboarding/Wizard.tsx:213", label: "wizard.continueWithoutTrying", variant: "ghost", tone: "neutral" },
      { at: "features/onboarding/Wizard.tsx:215", label: "try.tryIt", alt: ["try.stop"], variant: "primary" },
    ] },
    { where: "Transcription / voice step · tried", surface: "page", buttons: [
      { at: "features/onboarding/Wizard.tsx:210", label: "wizard.continue", variant: "primary" },
    ] },
    { where: "Turn step · skip", surface: "page", buttons: [
      { at: "features/onboarding/Wizard.tsx:336", label: "wizard.skip.turn", variant: "ghost", tone: "neutral" },
    ] },
    { where: "Skip confirmation", surface: "dialog", buttons: [
      { at: "features/onboarding/Wizard.tsx:447", label: "wizard.skip.goBack", variant: "ghost", tone: "neutral" },
      { at: "features/onboarding/Wizard.tsx:448", label: "wizard.skip.gotIt", variant: "primary" },
    ] },
    { where: "Ready · enter", surface: "page", buttons: [
      { at: "features/onboarding/Wizard.tsx:430", label: "wizard.enter", variant: "primary", size: "lg", iconEnd: "ArrowRightIcon" },
    ] },
  ] },
  { screen: "Settings: frame", rows: [
    { where: "Header · back, leave, close", surface: "page", buttons: [
      { at: "features/settings/SettingsDialog.tsx:393", label: "settings.backTo", params: { page: "Machines" }, variant: "ghost", tone: "neutral", size: "icon", icon: "BackIcon", iconOnly: true },
      { at: "features/settings/SettingsDialog.tsx:395", label: "settings.leave", variant: "ghost", tone: "neutral", size: "icon", icon: "ArrowLeftIcon", iconOnly: true },
      { at: "ui/primitives/Dialog.tsx:43", label: "ui.close", alt: ["ui.closeNamed"], variant: "ghost", tone: "neutral", icon: "CloseIcon", iconButton: { size: "md" } },
    ] },
  ] },
  { screen: "Settings › General and Advanced", rows: [
    { where: "General · reset all settings on this device", surface: "card", buttons: [
      { at: "features/settings/SettingsDialog.tsx:173", label: "settings.general.resetShort", variant: "ghost", tone: "danger", size: "sm" },
    ] },
    { where: "Advanced · downloaded models", surface: "card", buttons: [
      { at: "features/settings/DownloadedModels.tsx:163", label: "settings.advanced.deleteAllUnusedSized", params: { size: "1.2 GB" }, variant: "ghost", tone: "neutral", size: "sm", icon: "DeleteIcon" },
      { at: "features/settings/DownloadedModels.tsx:119", label: "settings.advanced.deleteNamed", params: { model: "Whisper small" }, variant: "ghost", tone: "neutral", icon: "CloseIcon", iconButton: { size: "sm" } },
    ] },
    { where: "Advanced · delete one model, confirm", surface: "card", buttons: [
      { at: "features/settings/DownloadedModels.tsx:125", label: "hosts.cancel", variant: "ghost", tone: "neutral", size: "sm" },
      { at: "features/settings/DownloadedModels.tsx:126", label: "settings.advanced.delete", variant: "danger", size: "sm" },
    ] },
    { where: "Advanced · remove all not in use, confirm", surface: "card", buttons: [
      { at: "features/settings/DownloadedModels.tsx:167", label: "hosts.cancel", variant: "ghost", tone: "neutral", size: "sm" },
      { at: "features/settings/DownloadedModels.tsx:168", label: "settings.advanced.deleteAllYes", params: { count: 2 }, variant: "danger", size: "sm" },
    ] },
    { where: "Advanced · delete unused automatically, confirm", surface: "card", buttons: [
      { at: "features/settings/DownloadedModels.tsx:214", label: "hosts.cancel", variant: "ghost", tone: "neutral", size: "sm" },
      { at: "features/settings/DownloadedModels.tsx:215", label: "settings.advanced.deleteUnusedYes", variant: "danger", size: "sm" },
    ] },
    { where: "Advanced · danger zone entries", surface: "card", buttons: [
      { at: "features/settings/DangerZone.tsx:106", label: "data.action", alt: ["data.uninstall.action"], variant: "secondary", tone: "danger", size: "sm" },
    ] },
    { where: "Advanced · danger zone, confirm", surface: "dialog", buttons: [
      { at: "features/settings/DangerZone.tsx:118", label: "data.cancel", variant: "ghost", tone: "neutral" },
      { at: "features/settings/DangerZone.tsx:119", label: "data.action", alt: ["data.uninstall.action"], variant: "danger" },
    ] },
    { where: "Advanced · reset report", surface: "card", buttons: [
      { at: "features/settings/DangerZone.tsx:49", label: "data.dismiss", variant: "ghost", size: "sm", note: "a dismiss in the accent tone, not neutral" },
    ] },
  ] },
  { screen: "Settings › Transcription and Voice", rows: [
    { where: "Catalogue failed", surface: "alert-danger", buttons: [
      { at: "features/settings/VoiceSettings.tsx:389", label: "voice.retry", variant: "secondary", size: "sm" },
    ] },
    { where: "A model to prepare", surface: "card", buttons: [
      { at: "features/settings/ModelPrepare.tsx:98", label: "voice.prepare.download", variant: "primary", size: "sm", icon: "DownloadsIcon" },
      { at: "features/settings/ModelPrepare.tsx:99", label: "voice.prepare.cancel", variant: "ghost", tone: "neutral", size: "sm" },
    ] },
    { where: "A model that failed to prepare", surface: "alert-danger", buttons: [
      { at: "features/settings/ModelPrepare.tsx:107", label: "voice.prepare.retry", variant: "secondary", size: "sm" },
    ] },
    { where: "A provider's key needed by the model", surface: "card", buttons: [
      { at: "features/settings/ProviderConnect.tsx:220", label: "keys.connect", variant: "primary", size: "sm" },
    ] },
    { where: "Try the model", surface: "card", buttons: [
      { at: "features/settings/ModelSetup.tsx:232", label: "voice.try.speak", alt: ["voice.try.listen", "try.speakAgain", "try.listenAgain", "try.stop"], variant: "tonal", size: "sm" },
      { at: "features/settings/ModelSetup.tsx:279", label: "try.seeAll", variant: "ghost", size: "sm" },
      { at: "features/settings/TryTake.tsx:151", label: "take.play", variant: "tonal", icon: "PlayRecordingIcon", iconButton: { size: "sm", shape: "circle" } },
    ] },
    { where: "Try the voice · the sentence", surface: "card", buttons: [
      { at: "features/settings/ModelSetup.tsx:374", label: "voiceTry.edit", variant: "ghost", tone: "neutral", icon: "EditIcon", iconButton: { size: "sm" } },
      { at: "features/settings/ModelSetup.tsx:377", label: "voiceTry.done", variant: "ghost", tone: "neutral", icon: "CheckIcon", iconButton: { size: "sm" } },
    ] },
    { where: "Try a turn (end of turn)", surface: "card", buttons: [
      { at: "features/settings/TurnTry.tsx:198", label: "turnTry.try", alt: ["turnTry.again", "try.stop"], variant: "tonal", size: "sm" },
      { at: "features/settings/TurnTry.tsx:197", label: "turnTry.try", variant: "tonal", size: "sm", state: "loading", when: "running from the setup" },
    ] },
    { where: "Patience · info", surface: "card", buttons: [
      { at: "ui/primitives/InfoTip.tsx:11", label: "voice.patience.infoLabel", variant: "ghost", tone: "neutral", icon: "InfoIcon", iconButton: { size: "sm" } },
    ] },
  ] },
  { screen: "Settings › Call", rows: [
    { where: "Microphone not allowed", surface: "alert-warning", buttons: [
      { at: "features/settings/SettingsDialog.tsx:135", label: "settings.call.openPermissions", variant: "secondary", size: "sm" },
    ] },
    { where: "Pause media · a permission needed", surface: "alert-warning", buttons: [
      { at: "features/settings/MediaDuckRow.tsx:84", label: "settings.call.openPermissionsLink", variant: "link", note: "Inside a warning Alert since T20" },
    ] },
    { where: "Thinking sound · try", surface: "card", buttons: [
      { at: "features/settings/ThinkingSoundRows.tsx:138", label: "settings.call.soundTry.start", alt: ["settings.call.soundTry.stop"], variant: "secondary", size: "sm" },
    ] },
  ] },
  { screen: "Settings › Floating card", rows: [
    { where: "Reset size and position", surface: "card", buttons: [
      { at: "features/settings/FloatingCardSettings.tsx:75", label: "settings.floatingCard.reset", variant: "secondary", size: "sm" },
    ] },
  ] },
  { screen: "Settings › Permissions", rows: [
    { where: "Microphone row", surface: "card", buttons: [
      { at: "features/permissions/PermissionsList.tsx:43", label: "wizard.mic.allow", alt: ["wizard.mic.checkAgain"], variant: "primary", size: "sm" },
    ] },
    { where: "Microphone blocked · how to allow it", surface: "alert-warning", buttons: [
      { at: "features/permissions/permission-view.tsx:75", label: "perm.openSettings", variant: "secondary", size: "sm", note: "its words come from the host (microphone.help().openSettings); perm.openSettings stands in" },
    ] },
    { where: "Screen capture / automation rows", surface: "card", buttons: [
      { at: "features/permissions/media-permissions.tsx:119", label: "perm.allow", variant: "primary", size: "sm" },
      { at: "features/permissions/media-permissions.tsx:124", label: "perm.capture.restartNow", variant: "primary", size: "sm" },
      { at: "features/permissions/media-permissions.tsx:159", label: "perm.openSettings", variant: "secondary", size: "sm", also: ["features/permissions/media-permissions.tsx:165"] },
    ] },
  ] },
  { screen: "Settings › Shortcuts", rows: [
    { where: "Global shortcuts need a permission", surface: "alert-warning", buttons: [
      { at: "features/settings/ShortcutsSettings.tsx:204", label: "settings.shortcuts.allow", variant: "primary", size: "sm" },
    ] },
    { where: "A shortcut clashes · use the alternative", surface: "alert-warning", buttons: [
      { at: "features/settings/ShortcutsSettings.tsx:290", label: "settings.shortcuts.use", params: { keys: "⌥ Space" }, variant: "ghost", size: "sm" },
    ] },
  ] },
  { screen: "Settings › Providers", rows: [
    { where: "Search", surface: "card", buttons: [
      { at: "features/settings/ProviderKeys.tsx:162", label: "keys.search.clear", variant: "ghost", tone: "neutral", icon: "CloseIcon", iconButton: { size: "xs", shape: "circle" } },
    ] },
    { where: "A connected provider", surface: "card", buttons: [
      { at: "features/settings/ProviderKeys.tsx:107", label: "keys.replace", variant: "secondary", size: "sm" },
      { at: "features/settings/ProviderKeys.tsx:108", label: "keys.testAgain", variant: "ghost", size: "sm" },
      { at: "features/settings/ProviderKeys.tsx:113", label: "keys.disconnect", variant: "ghost", tone: "danger", size: "sm", icon: "UnlinkIcon" },
    ] },
    { where: "An available provider (one card each)", surface: "card", buttons: [
      { at: "features/settings/ProviderKeys.tsx:136", label: "keys.connect", variant: "tonal", size: "sm", icon: "LinkIcon" },
    ] },
    { where: "Catalogue failed", surface: "alert-danger", buttons: [
      { at: "features/settings/ProviderKeys.tsx:213", label: "voice.retry", variant: "secondary", size: "sm" },
    ] },
    { where: "Key dialog · the key field", surface: "dialog", buttons: [
      { at: "features/settings/ProviderConnect.tsx:89", label: "keys.showKey", alt: ["keys.hideKey"], variant: "ghost", tone: "neutral", icon: "EyeIcon", iconButton: { size: "sm" } },
    ] },
    { where: "Key dialog · footer", surface: "dialog", buttons: [
      { at: "features/settings/ProviderConnect.tsx:148", label: "hosts.cancel", variant: "ghost", tone: "neutral" },
      { at: "features/settings/ProviderConnect.tsx:149", label: "keys.connect", alt: ["keys.replace"], variant: "primary" },
    ] },
    { where: "Disconnect dialog · footer", surface: "dialog", buttons: [
      { at: "features/settings/ProviderConnect.tsx:192", label: "hosts.cancel", variant: "ghost", tone: "neutral" },
      { at: "features/settings/ProviderConnect.tsx:193", label: "keys.disconnect", variant: "danger" },
    ] },
  ] },
  { screen: "Settings › This computer and Machines", rows: [
    { where: "Machines · none yet", surface: "page", buttons: [
      { at: "features/room/MachineList.tsx:175", label: "hosts.addShort", variant: "primary", icon: "AddIcon" },
    ] },
    { where: "Machines · under the list", surface: "page", buttons: [
      { at: "features/room/MachineList.tsx:190", label: "hosts.addShort", variant: "secondary", size: "sm", icon: "AddIcon" },
    ] },
    { where: "This computer · rename", surface: "card", buttons: [
      { at: "features/room/MachineList.tsx:251", label: "hosts.renameDevice", variant: "ghost", tone: "neutral", icon: "EditIcon", iconButton: { size: "sm" } },
    ] },
    { where: "This computer · service running", surface: "card", buttons: [
      { at: "features/room/MachineList.tsx:461", label: "hosts.restart", variant: "secondary", size: "sm" },
      { at: "features/room/MachineList.tsx:461", label: "hosts.stop", variant: "ghost", tone: "danger", size: "sm" },
    ] },
    { where: "This computer · stopped or failed", surface: "card", buttons: [
      { at: "features/room/MachineList.tsx:461", label: "hosts.start", alt: ["hosts.retry", "hosts.reconnect"], variant: "primary", size: "sm" },
      { at: "features/room/MachineList.tsx:461", label: "hosts.reinstall", variant: "secondary", size: "sm" },
      { at: "features/room/MachineList.tsx:463", label: "hosts.viewLog", variant: "ghost", size: "sm" },
      { at: "features/room/MachineList.tsx:460", label: "hosts.copyDetails", variant: "ghost", size: "sm", icon: "CopyIcon", note: "CopyButton labelled (T25): its icon crossfades to ✓ and a Copied note shows over it" },
    ] },
    { where: "This computer · stop during a call, confirm", surface: "card", buttons: [
      { at: "features/room/MachineList.tsx:456", label: "hosts.cancel", variant: "ghost", tone: "neutral", size: "sm" },
      { at: "features/room/MachineList.tsx:457", label: "hosts.stop", variant: "danger", size: "sm" },
    ] },
    { where: "A machine · rename on this device", surface: "card", buttons: [
      { at: "features/room/MachineList.tsx:292", label: "hosts.rename", params: { machine: "NUC" }, variant: "ghost", tone: "neutral", icon: "EditIcon", iconButton: { size: "sm" } },
      { at: "features/room/MachineList.tsx:297", label: "hosts.aliasReset", variant: "ghost", size: "sm" },
    ] },
    { where: "A machine · renaming", surface: "card", buttons: [
      { at: "features/room/MachineList.tsx:288", label: "hosts.devices.renameSave", variant: "primary", size: "sm" },
      { at: "features/room/MachineList.tsx:289", label: "hosts.cancel", variant: "ghost", tone: "neutral", size: "sm", note: "after the primary; every other pair puts Cancel first" },
    ] },
    { where: "A machine · no longer paired", surface: "card", buttons: [
      { at: "features/room/MachineList.tsx:304", label: "hosts.machineState.unpaired.pair", variant: "tonal", size: "sm" },
    ] },
    { where: "A machine · forget", surface: "card", buttons: [
      { at: "features/room/MachineList.tsx:343", label: "hosts.forget", params: { machine: "NUC" }, variant: "ghost", tone: "danger", size: "sm" },
    ] },
    { where: "A machine · forget, confirm", surface: "card", buttons: [
      { at: "features/room/MachineList.tsx:339", label: "hosts.cancel", variant: "ghost", tone: "neutral", size: "sm" },
      { at: "features/room/MachineList.tsx:340", label: "hosts.forgetConfirm", variant: "danger", size: "sm" },
    ] },
    { where: "A machine · its devices failed to load", surface: "card", buttons: [
      { at: "features/room/MachineList.tsx:539", label: "hosts.retry", variant: "secondary", size: "sm" },
    ] },
    { where: "A machine · a device, revoke", surface: "card", buttons: [
      { at: "features/room/MachineList.tsx:561", label: "hosts.devices.revoke", params: { device: "iPhone" }, variant: "ghost", tone: "danger", size: "sm" },
    ] },
    { where: "A machine · a device, revoke, confirm", surface: "card", buttons: [
      { at: "features/room/MachineList.tsx:558", label: "hosts.devices.revoke", params: { device: "iPhone" }, variant: "danger", size: "sm" },
      { at: "features/room/MachineList.tsx:559", label: "hosts.cancel", variant: "ghost", size: "sm", note: "Cancel in the accent tone, and after the danger" },
    ] },
  ] },
  { screen: "Settings › Agents (on a machine)", rows: [
    { where: "An agent connected", surface: "card", buttons: [
      { at: "features/settings/HostAgentsPanel.tsx:204", label: "agents.disconnect", variant: "ghost", tone: "danger", size: "sm", icon: "UnlinkIcon" },
      { at: "ui/primitives/DisclosureButton.tsx:14", label: "agents.manual.toggle", variant: "ghost", size: "sm", iconEnd: "ChevronIcon" },
    ] },
    { where: "An agent to connect (one row each)", surface: "card", buttons: [
      { at: "features/settings/HostAgentsPanel.tsx:210", label: "agents.connect", alt: ["agents.update"], variant: "tonal", size: "sm", icon: "LinkIcon" },
    ] },
    { where: "Disconnect an agent, confirm", surface: "card", buttons: [
      { at: "features/settings/HostAgentsPanel.tsx:229", label: "hosts.cancel", variant: "ghost", tone: "neutral", size: "sm" },
      { at: "features/settings/HostAgentsPanel.tsx:230", label: "agents.disconnectYes", params: { agent: "Claude Code" }, variant: "danger", size: "sm" },
    ] },
    { where: "Doing it by hand · the steps", surface: "card", buttons: [
      { at: "ui/primitives/CopyButton.tsx:141", label: "ui.copy", variant: "ghost", icon: "CopyIcon", iconButton: { size: "sm" } },
      { at: "features/settings/HostAgentsPanel.tsx:102", label: "agents.close", variant: "ghost", size: "sm", note: "a Close in the accent tone, not neutral" },
    ] },
    { where: "Search · scanned, search again", surface: "card", buttons: [
      { at: "features/settings/HostAgentsPanel.tsx:316", label: "agents.searchAgain", variant: "ghost", tone: "neutral", icon: "RefreshIcon", iconButton: { size: "sm" } },
    ] },
    { where: "Search failed", surface: "card", buttons: [
      { at: "features/settings/HostAgentsPanel.tsx:298", label: "agents.refresh", variant: "secondary", size: "sm" },
    ] },
  ] },
  { screen: "Settings › Updates", rows: [
    { where: "Check", surface: "card", buttons: [
      { at: "features/updates/AppUpdateSettings.tsx:103", label: "updates.check", variant: "ghost", size: "sm" },
    ] },
    { where: "An update available", surface: "card", buttons: [
      { at: "features/updates/AppUpdateSettings.tsx:136", label: "updates.action.download", variant: "primary", size: "sm", when: "available" },
      { at: "features/updates/AppUpdateSettings.tsx:136", label: "updates.action.retryDownload", variant: "secondary", size: "sm", when: "the download failed" },
    ] },
    { where: "Downloading · ready", surface: "card", buttons: [
      { at: "features/updates/AppUpdateSettings.tsx:138", label: "updates.action.cancelDownload", variant: "ghost", tone: "neutral", size: "sm" },
      { at: "features/updates/AppUpdateSettings.tsx:134", label: "updates.action.restartAll", variant: "primary", size: "sm" },
    ] },
  ] },
  { screen: "Settings › Crash reports and logs", rows: [
    { where: "Crash reports · the report, the logs", surface: "card", buttons: [
      { at: "ui/primitives/DisclosureButton.tsx:14", label: "crashReports.report.toggle", alt: ["logs.toggle"], variant: "ghost", size: "sm", iconEnd: "ChevronIcon" },
    ] },
    { where: "Logs · search and filters", surface: "card", buttons: [
      { at: "features/crash-reports/LogFilters.tsx:47", label: "logs.search.clear", variant: "ghost", tone: "neutral", icon: "CloseIcon", iconButton: { size: "xs", shape: "circle" } },
      { at: "features/crash-reports/LogFilters.tsx:51", label: "logs.filters", variant: "secondary", size: "sm", icon: "FiltersIcon" },
      { at: "features/crash-reports/LogFilters.tsx:57", label: "logs.filters.clear", variant: "ghost", tone: "neutral", size: "sm" },
    ] },
    { where: "Logs · filters popover", surface: "popover", buttons: [
      { at: "features/crash-reports/LogFilters.tsx:86", label: "logs.filters.reset", variant: "ghost", size: "sm" },
    ] },
    { where: "Logs · footer", surface: "card", buttons: [
      { at: "features/crash-reports/LogsViewer.tsx:200", label: "ui.copy", variant: "ghost", tone: "neutral", size: "sm", icon: "CopyIcon", note: "CopyButton labelled (T25): its icon crossfades to ✓ and a Copied note shows over it" },
      { at: "features/crash-reports/LogsViewer.tsx:218", label: "logs.folder", variant: "ghost", tone: "neutral", size: "sm", icon: "FolderIcon" },
    ] },
    { where: "Logs · failed to read, stalled", surface: "card", buttons: [
      { at: "features/crash-reports/LogsViewer.tsx:205", label: "hosts.retry", variant: "secondary", size: "sm", also: ["features/crash-reports/LogsViewer.tsx:223", "features/crash-reports/LogsViewer.tsx:225"], note: "223: a piece that cannot be read (web#648), 225: stalled; both in a quiet alert" },
    ] },
    { where: "Logs · no line matches", surface: "card", buttons: [
      { at: "features/crash-reports/LogsViewer.tsx:294", label: "logs.filters.clear", variant: "secondary", size: "sm" },
      { at: "features/crash-reports/LogsViewer.tsx:298", label: "logs.toEnd", variant: "secondary", icon: "ToLatestArrowIcon", iconButton: { size: "md", shape: "circle", elevated: true }, note: "JumpToLatest (src/ui)" },
    ] },
  ] },
  { screen: "Shared primitives (drawn wherever they are used)", rows: [
    { where: "Alert dismiss, Dialog close, InfoTip, Snippet copy, DisclosureButton", surface: "card", buttons: [
      { at: "ui/primitives/Alert.tsx:37", label: "ui.closeNotice", variant: "ghost", tone: "neutral", icon: "CloseIcon", iconButton: { size: "xs" } },
      { at: "ui/primitives/Dialog.tsx:43", label: "ui.close", variant: "ghost", tone: "neutral", icon: "CloseIcon", iconButton: { size: "md" } },
      { at: "ui/primitives/InfoTip.tsx:11", label: "pairing.addressWhenAbout", variant: "ghost", tone: "neutral", icon: "InfoIcon", iconButton: { size: "sm" } },
      { at: "ui/primitives/CopyButton.tsx:141", label: "ui.copy", variant: "ghost", icon: "CopyIcon", iconButton: { size: "sm" } },
      { at: "ui/primitives/DisclosureButton.tsx:14", label: "agents.manual.toggle", variant: "ghost", size: "sm", iconEnd: "ChevronIcon" },
    ] },
  ] },
  { screen: "Developer options (developer mode only)", rows: [
    { where: "Turn tuning · presets, reset", surface: "card", buttons: [
      { at: "features/settings/TurnTuningDev.tsx:61", text: "Preset A (defaults)", variant: "ghost", size: "sm", note: "literal English, no catalogue key" },
      { at: "features/settings/TurnTuningDev.tsx:62", text: "Reset to defaults", variant: "ghost", size: "sm", note: "literal English, no catalogue key" },
    ] },
  ] },
];
