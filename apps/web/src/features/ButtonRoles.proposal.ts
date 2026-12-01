import type { ButtonVariant } from "@sidevoice/ui/primitives";
import type { MessageKey } from "../i18n/translator";
import { BUTTON_AUDIT, type AuditButton, type AuditIcon, type AuditSurface } from "./ButtonAudit.inventory";

/* The button roles proposal (briefs/design-system-handover-2026-11-30/button-roles-proposal.md), as data. It is drawn by
 * the "Product/Button roles" story. It does not repeat the inventory (ButtonAudit.inventory.ts, the current state of every
 * call site): it says only what changes, and for which entry, and the board is derived from both. Catalogue-only:
 * nothing in the app imports it. Its reasons and asks are the catalogue's English, not the product's: they are not
 * in the message catalogues. */

export type Tone = NonNullable<AuditButton["tone"]>;
/** What a proposal changes: the button's role, the icon it leads with, its place in its row, or a token behind its look. */
export type Change = "role" | "icon" | "order" | "token";
export type AskId = "A" | "B" | "C" | "D" | "E";

/** What the proposal does to one inventory entry. */
export interface Proposal {
  /** The entry: its `at`, and its label where one call site draws several buttons. */
  at: string;
  label?: MessageKey;
  variant?: ButtonVariant;
  /** Its tone once proposed; "accent" is a ghost's default, spelled out. */
  tone?: Tone;
  /** The icon it leads with once proposed; null takes it away. */
  icon?: AuditIcon | null;
  /** Its place among its row's buttons once proposed (0 is first). */
  order?: number;
  /** The proposed entry's condition, where it differs from the current one. */
  when?: string;
  change: Change[];
  reason: string;
  /** A judgement call the operator decides; the proposal draws its recommended option. */
  ask?: AskId;
}

/** Words a button sits in or after, drawn in both columns (a link reads as the end of its sentence). */
export interface Sentence { at: string; key: MessageKey; params?: Record<string, string | number> }

/* A button the inventory folds into another entry or into another row, drawn on its own in both columns so its change shows. */
const ADDED: { where: string; index: number; button: AuditButton }[] = [
  // The toast's one button also reads Cancel download (the inventory lists it among the primary's other words).
  { where: "Update toast · its action, then hide", index: 1, button:
    { at: "features/updates/UpdateNotice.tsx:106", label: "updates.action.cancelDownload", variant: "primary", size: "sm", when: "downloading" } },
  // Settings › Machines with none yet, in a browser: the install entry's call to action under the empty state's Add.
  { where: "Machines · none yet", index: 1, button:
    { at: "features/pairing/LocalHostInstallEntry.tsx:106", label: "localInstall.cta", variant: "primary", when: "install offered" } },
];

export const SENTENCES: Sentence[] = [
  { at: "features/settings/MediaDuckRow.tsx:75", key: "settings.call.mediaNeed.automation" },
  { at: "features/room/MachineList.tsx:297", key: "hosts.aliasOf", params: { name: "nuc-01" } },
];

export const PROPOSALS: Proposal[] = [
  // Room notices, banners and boot errors
  { at: "features/settings/LocalHostBanner.tsx:46", label: "hosts.start", variant: "secondary", change: ["role"], ask: "A",
    reason: "A banner's action is secondary, like Retry in the same slot." },
  { at: "features/updates/UpdateNotice.tsx:106", label: "updates.action.download", variant: "secondary", change: ["role"], ask: "A",
    reason: "A notice's action is secondary: it never outranks the screen under it (also Restart to update, Reload)." },
  { at: "features/updates/UpdateNotice.tsx:106", label: "updates.action.cancelDownload", variant: "ghost", tone: "neutral", change: ["role"],
    reason: "A back-out is never primary; Settings › Updates already draws it neutral." },
  // No machine and preparing this computer
  { at: "features/pairing/LocalHostInstallEntry.tsx:115", label: "localInstall.copyDetails", variant: "ghost", tone: "accent", change: ["role"],
    reason: "Copy details is a helper: ghost · accent, as on This computer's card." },
  // Onboarding
  { at: "features/onboarding/Wizard.tsx:414", change: ["token"],
    reason: "The waiting look hard-codes --sv-accent (permissions.css:36): use the primary's tokens." },
  { at: "features/onboarding/PermissionsStep.tsx:42", change: ["token"],
    reason: "Same waiting look when the microphone is not allowed yet: same token fix." },
  // Settings › General and Advanced
  { at: "features/settings/SettingsDialog.tsx:173", variant: "secondary", tone: "danger", icon: "RestoreIcon", change: ["role", "icon"], ask: "C",
    reason: "A settings row's only control, like Delete all data on this page; it has no confirm yet." },
  { at: "features/settings/DownloadedModels.tsx:163", tone: "danger", change: ["role"],
    reason: "It opens a deletion confirm: a danger entry, not a neutral one." },
  { at: "features/settings/DownloadedModels.tsx:119", icon: "DeleteIcon", change: ["icon"], ask: "E",
    reason: "× reads as close, not delete. Trash, kept neutral (or red: ask E)." },
  { at: "features/settings/DownloadedModels.tsx:126", icon: "DeleteIcon", change: ["icon"], reason: "The destructive confirm carries its icon." },
  { at: "features/settings/DownloadedModels.tsx:168", icon: "DeleteIcon", change: ["icon"], reason: "The destructive confirm carries its icon." },
  { at: "features/settings/DownloadedModels.tsx:215", icon: "DeleteIcon", change: ["icon"], reason: "The destructive confirm carries its icon." },
  { at: "features/settings/DangerZone.tsx:106", icon: "DeleteIcon", change: ["icon"], reason: "A settings row's only control; the entry carries its icon." },
  { at: "features/settings/DangerZone.tsx:119", icon: "DeleteIcon", change: ["icon"], reason: "The destructive confirm carries its icon." },
  { at: "features/settings/DangerZone.tsx:49", tone: "neutral", change: ["role"], reason: "A dismissal is neutral." },
  // Settings › Call
  { at: "features/settings/MediaDuckRow.tsx:75", variant: "link", change: ["role"],
    reason: "It goes to another page, right after the note's sentence; its › already says so." },
  { at: "features/settings/ThinkingSoundRows.tsx:138", variant: "tonal", change: ["role"], reason: "Try is tonal in every settings card." },
  // Settings › Permissions
  { at: "features/permissions/PermissionsList.tsx:43", variant: "tonal", change: ["role"], ask: "B",
    reason: "One Allow per row: three primaries on a Mac today." },
  { at: "features/permissions/media-permissions.tsx:119", variant: "tonal", change: ["role"], reason: "One Allow per row." },
  { at: "features/permissions/media-permissions.tsx:124", variant: "tonal", change: ["role"], reason: "Per row; also the Call page's media note." },
  // Settings › Shortcuts
  { at: "features/settings/ShortcutsSettings.tsx:204", variant: "secondary", change: ["role"], ask: "A", reason: "An Alert's action is secondary." },
  { at: "features/settings/ShortcutsSettings.tsx:290", variant: "secondary", change: ["role"],
    reason: "An Alert's action is secondary; a ghost in a warning reads as text." },
  // Settings › Providers
  { at: "features/settings/ProviderKeys.tsx:108", variant: "secondary", change: ["role"],
    reason: "The same alert slot as Replace key, the same weight." },
  { at: "features/settings/ProviderConnect.tsx:193", icon: "UnlinkIcon", change: ["icon"], reason: "The confirm wears the entry's icon." },
  // Settings › This computer and Machines
  { at: "features/room/MachineList.tsx:175", variant: "secondary", when: "install CTA beside it", change: ["role"],
    reason: "Two primaries today. As the no-machine screen: install here first. Primary when alone." },
  { at: "features/room/MachineList.tsx:461", label: "hosts.stop", icon: "StopIcon", change: ["icon"],
    reason: "It ends active calls: the entry carries its icon." },
  { at: "features/room/MachineList.tsx:457", icon: "StopIcon", change: ["icon"], reason: "The destructive confirm carries its icon." },
  { at: "features/room/MachineList.tsx:297", variant: "link", change: ["role"], reason: "An inline undo inside the “Its own name: …” sentence." },
  { at: "features/room/MachineList.tsx:288", order: 1, change: ["order"], reason: "The commit goes last, as in every other pair." },
  { at: "features/room/MachineList.tsx:289", order: 0, change: ["order"], reason: "Cancel first." },
  { at: "features/room/MachineList.tsx:304", variant: "primary", change: ["role"],
    reason: "The page's one blocking fix, like Start on This computer." },
  { at: "features/room/MachineList.tsx:343", icon: "UnlinkIcon", change: ["icon"], ask: "D", reason: "Forgetting unpairs this device from it." },
  { at: "features/room/MachineList.tsx:340", icon: "UnlinkIcon", change: ["icon"], ask: "D", reason: "The confirm wears the entry's icon." },
  { at: "features/room/MachineList.tsx:561", icon: "UnlinkIcon", change: ["icon"], reason: "Revoking unpairs the device." },
  { at: "features/room/MachineList.tsx:558", icon: "UnlinkIcon", order: 1, change: ["icon", "order"],
    reason: "The destructive confirm goes last, with its icon." },
  { at: "features/room/MachineList.tsx:559", tone: "neutral", order: 0, change: ["role", "order"], reason: "Cancel is neutral, and first." },
  // Settings › Agents
  { at: "features/settings/HostAgentsPanel.tsx:230", icon: "UnlinkIcon", change: ["icon"], reason: "The confirm wears the entry's icon." },
  { at: "features/settings/HostAgentsPanel.tsx:102", tone: "neutral", change: ["role"], reason: "A close is neutral." },
  // Settings › Updates
  { at: "features/updates/AppUpdateSettings.tsx:136", label: "updates.action.retryDownload", variant: "primary", change: ["role"],
    reason: "Same slot, same step: a retry keeps Download's role." },
];

/** The judgement calls, each with the option the board draws (1) and the other. */
export const ASKS: { id: AskId; question: string; recommended: string; other: string }[] = [
  { id: "A", question: "Can a notice (Alert, banner, toast) carry a primary?",
    recommended: "No: a notice's action is always secondary; it never outranks the screen under it.",
    other: "Yes, when its action is the one thing to do (Restart to update, Start, Allow)." },
  { id: "B", question: "Allow in the permissions list, shared by the setup step and Settings.",
    recommended: "Tonal everywhere; in the setup step the footer's Continue stays the only primary.",
    other: "Allow microphone primary in the setup step only (a prop on PermissionsList)." },
  { id: "C", question: "Reset all settings acts on one click, with no confirm and no undo.",
    recommended: "An inline confirm like Forget: Reset → Cancel / Reset (danger, RestoreIcon).",
    other: "Keep one click, and add an Undo to its “Settings reset” note." },
  { id: "D", question: "Forget {machine}'s icon.",
    recommended: "UnlinkIcon: it unpairs, like Revoke; nothing on the machine is deleted.",
    other: "DeleteIcon: it disappears from the list." },
  { id: "E", question: "Delete {model}, the icon on every unused model's row.",
    recommended: "A neutral trash: the glyph says it, red waits for the confirm.",
    other: "A red trash (ghost danger) on every row." },
];

/* ----- the board's data: each inventory row, its buttons current and proposed. */

export interface RoleButton {
  current: AuditButton;
  proposed: AuditButton;
  proposal?: Proposal;
  sentence?: Sentence;
}
export interface RoleRow { where: string; surface: AuditSurface; buttons: RoleButton[]; proposedOrder: RoleButton[]; changed: number }
export interface RoleScreen { screen: string; rows: RoleRow[]; changed: number }

const words = (button: AuditButton) => button.label ?? button.text;
const matches = (proposal: Proposal, button: AuditButton) => proposal.at === button.at && (!proposal.label || proposal.label === words(button));

function propose(button: AuditButton, proposal: Proposal | undefined): AuditButton {
  if (!proposal) return button;
  const next: AuditButton = { ...button };
  if (proposal.variant) next.variant = proposal.variant;
  if (proposal.tone) next.tone = proposal.tone === "accent" ? undefined : proposal.tone;
  if (proposal.icon !== undefined) next.icon = proposal.icon ?? undefined;
  if (proposal.when) next.when = proposal.when;
  return next;
}

const used = new Set<Proposal>();

export const BUTTON_ROLES: RoleScreen[] = BUTTON_AUDIT.map(({ screen, rows }) => {
  const drawn = rows.map((row): RoleRow => {
    const inventory = [...row.buttons];
    for (const added of ADDED.filter((each) => each.where === row.where)) inventory.splice(added.index, 0, added.button);
    const buttons = inventory.map((current): RoleButton => {
      const proposal = PROPOSALS.find((each) => matches(each, current));
      if (proposal) used.add(proposal);
      return { current, proposed: propose(current, proposal), proposal, sentence: SENTENCES.find((each) => each.at === current.at) };
    });
    const proposedOrder = buttons.map((button, index) => ({ button, place: button.proposal?.order ?? index }))
      .sort((a, b) => a.place - b.place).map(({ button }) => button);
    return { where: row.where, surface: row.surface, buttons, proposedOrder, changed: buttons.filter((button) => button.proposal).length };
  });
  return { screen, rows: drawn, changed: drawn.reduce((sum, row) => sum + row.changed, 0) };
});

/** Proposals that name no inventory entry (a line that moved, a label mistyped): the board says so rather than drop them. */
export const UNMATCHED: Proposal[] = PROPOSALS.filter((proposal) => !used.has(proposal));

/** How many buttons each kind of change touches (a button counts once per kind). */
export function tally() {
  const counts: Record<Change, number> = { role: 0, icon: 0, order: 0, token: 0 };
  for (const proposal of used) for (const change of proposal.change) counts[change] += 1;
  return counts;
}
