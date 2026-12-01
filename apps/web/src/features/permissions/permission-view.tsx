import { useLayoutEffect, useState, useSyncExternalStore, type Ref } from "react";
import { Alert } from "../../components/ui/Alert";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { CheckIcon } from "../../components/ui/Icons";
import type { Status } from "../../components/ui/status";
import { host, type MicrophoneHelp } from "../../host";
import { createMicrophoneAccess, type MicrophoneAccess, type MicrophoneSnapshot } from "../../services/microphone-access";
import { uiLanguage, type MessageKey, type Translate } from "../../i18n/translator";
import "./permissions.css";

/* What Sidevoice needs to be allowed on this device, as the setup's permissions step and Settings › Permissions both say
 * it (briefs/plans/permissions-screen.md). The microphone, and where the app lowers or pauses other apps the permissions that needs (media-permissions.tsx). Not Accessibility: the global mute shortcut is a Carbon hot
 * key and the headset's buttons the Now Playing commands, neither of which needs macOS's Accessibility; nothing pastes,
 * notifies or listens to keys system-wide. Each permission is one row — its name, why in one line, where it stands, and
 * what can be done — so another can join the list without a new screen. */

/** The microphone's row, read from where it stands. */
export interface MicrophoneView {
  /** As shown: checking again from blocked or none found keeps what it was (only the button says it is busy). */
  state: MicrophoneSnapshot["state"];
  busy: boolean;
  blocked: boolean;
  /** Its state in a word or two. */
  label: MessageKey;
  /** A line under it: who will ask, what to answer, what happened. */
  line: MessageKey | null;
  /** Blocked (or none found): how to allow it and the settings button's label, worded by the host for this page's place and
   *  language and shown as it is; null while it is not blocked. */
  help: MicrophoneHelp | null;
}

/** The microphone's view. `language` is the one the host is asked to word its help in: the interface's. */
export function microphoneView(microphone: MicrophoneSnapshot, language: string = uiLanguage()): MicrophoneView {
  const { asker, dismissed } = microphone;
  const state = microphone.state === "requesting" && (microphone.from === "denied" || microphone.from === "missing") ? microphone.from : microphone.state;
  const fromSystem = asker === "app";
  const label: MessageKey = state === "checking" ? "wizard.mic.checking" : state === "requesting" ? "wizard.mic.state.requesting"
    : state === "granted" ? "wizard.mic.state.granted" : state === "none" ? "perm.state.none" : state === "denied" ? "wizard.mic.state.denied"
      : state === "missing" ? "wizard.mic.state.missing" : "wizard.mic.state.prompt";
  const line: MessageKey | null = state === "prompt" ? (dismissed ? "wizard.mic.dismissed" : fromSystem ? "wizard.mic.askSystem" : "wizard.mic.askBrowser")
    : state === "requesting" ? (fromSystem ? "wizard.mic.requestingSystem" : "wizard.mic.requestingBrowser")
      : state === "granted" ? "wizard.mic.granted" : state === "missing" ? "wizard.mic.missing" : null;
  const blocked = state === "denied" || state === "missing";
  return { state, busy: microphone.state === "checking" || microphone.state === "requesting", blocked,
    label, line, help: blocked ? host().microphone.help(language) : null };
}

/** What a live region says of a state: its change, not the whole screen again. */
export function announcement(microphone: MicrophoneSnapshot, t: Translate) {
  const { state, asker, dismissed, unchanged } = microphone;
  if (state === "requesting") return t(asker === "app" ? "wizard.mic.requestingSystem" : "wizard.mic.requestingBrowser");
  if (state === "granted") return t("wizard.mic.allowedNow");
  // The how-to alert is a live alert: it says a block (or none found) when it appears, so only "still ..." is said here.
  if (state === "denied") return unchanged ? t("wizard.mic.stillDenied") : "";
  if (state === "missing") return unchanged ? t("wizard.mic.stillMissing") : "";
  if (state === "prompt" && dismissed) return t("wizard.mic.dismissed");
  return "";
}

/** Where it stands, as a badge whose word says it (its colour only repeats it, components/ui/status.ts): allowed is ready
 *  (green, its check in the dot's place), blocked or none found needs the person (amber), not allowed yet is not
 *  connected (grey), being read or asked is on its way (a spinner); with nothing to allow, a fact. `focusRef`: where
 *  focus lands once it is allowed (programmatic only, never a tab stop). */
export function MicrophoneBadge({ view, t, focusRef }: { view: MicrophoneView; t: Translate; focusRef?: Ref<HTMLSpanElement> }) {
  const status: Status | null = view.state === "granted" ? "connected" : view.state === "denied" || view.state === "missing" ? "attention"
    : view.state === "checking" || view.state === "requesting" ? "pending" : view.state === "none" ? null : "disconnected";
  const icon = view.busy ? <span className="ui-spinner ui-spinner--inline" aria-hidden /> : view.state === "granted" ? <CheckIcon size={12} /> : undefined;
  const props = { icon, className: focusRef ? "perm-badge perm-badge-focus" : "perm-badge", ref: focusRef, tabIndex: focusRef ? -1 : undefined };
  return status ? <Badge status={status} {...props}>{t(view.label)}</Badge> : <Badge {...props}>{t(view.label)}</Badge>;
}

/** Blocked or none found: what to do, with the system settings where the app opens them. Blocked: how to allow it where this page runs — and, where the app can open them, the system's settings. */
export function MicrophoneHowTo({ view, openSettings, t, id = MIC_HELP_ID }: { view: MicrophoneView; openSettings: (() => Promise<void>) | null; t: Translate; id?: string }) {
  if (!view.blocked || !view.help) return null;
  const { steps, openSettings: settingsLabel } = view.help;
  const missing = view.state === "missing";
  return <>
    <Alert tone="warning" live id={id} className="wizard-mic-help perm-help" title={t(missing ? "wizard.mic.state.missing" : "wizard.mic.denied.title")}
      action={openSettings && settingsLabel ? <Button type="button" variant="secondary" size="sm" id="wizard-mic-settings" onClick={() => void openSettings()}>{settingsLabel}</Button> : undefined}>
      {missing ? t("wizard.mic.missing") : steps[0]}
    </Alert>
    {!missing && steps[1] && <p className="wizard-mic-also perm-also">{steps[1]}</p>}
  </>;
}

/** This device's microphone access for a screen that is not the setup (Settings › Permissions): its own reader, made
 *  as the screen shows and let go as it goes. */
export function useMicrophoneAccess(): { access: MicrophoneAccess | null; microphone: MicrophoneSnapshot | null } {
  const [access, setAccess] = useState<MicrophoneAccess | null>(null);
  useLayoutEffect(() => {
    const made = createMicrophoneAccess();
    setAccess(made);
    return () => made.dispose();
  }, []);
  const microphone = useSyncExternalStore(
    (listener) => access?.subscribe(listener) ?? (() => {}),
    () => access?.getSnapshot() ?? null,
    () => null);
  return { access, microphone };
}

/** The blocked how-to's id: the action that checks again points to it (aria-describedby). */
export const MIC_HELP_ID = "wizard-mic-help";

/** The one action's words, from the state: Allow microphone, Check again once blocked or none found (also while it asks
 *  from there), Continue once allowed or nothing to ask. Settings and the setup share it, so a button keeps its place
 *  and only its label changes. */
export function microphoneAction(microphone: MicrophoneSnapshot): { label: MessageKey; done: boolean; again: boolean; busy: boolean } {
  const { state, from } = microphone;
  const done = state === "granted" || state === "none";
  const again = state === "denied" || state === "missing" || (state === "requesting" && (from === "denied" || from === "missing"));
  return { label: done ? "wizard.continue" : again ? "wizard.mic.checkAgain" : "wizard.mic.allow", done, again, busy: state === "requesting" || state === "checking" };
}
