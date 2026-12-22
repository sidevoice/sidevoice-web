import { useEffect, useRef, useState } from "react";
import { Button, Group, IconSwap, Row, Text, VisuallyHidden } from "@sidevoice/ui/primitives";
import { AllowIcon, MicrophoneIcon, MicrophoneOffIcon, RefreshIcon } from "@sidevoice/ui/icons";
import { MicrophoneHero } from "../avatar/MicrophoneHero";
import type { MicState } from "../avatar/creature/mic-hero-spec";
import { announcement, MicrophoneBadge, MicrophoneHowTo, microphoneAction, MIC_HELP_ID, microphoneView, type MicrophoneView } from "./permission-view";
import type { MicrophoneSnapshot } from "../../services/microphone-access";
import type { Translate } from "../../i18n/translator";
import { MediaPermissionRows } from "./media-permissions";

/* What Sidevoice needs allowed, one look wherever it is asked (operator, 2026-10-16): the setup's permissions step and
 * Settings › Permissions. The microphone hero on top (T23: a creature of its own, a microphone floating by its mouth once
 * allowed) and under it a list, each permission a row: its icon, its name, why it is needed in a few words, and at the
 * right its action, Allow, that becomes the green Allowed badge (focus moves to the badge, never to the page); blocked,
 * Check again and, under the row, how to allow it. It follows the platform by itself. Another permission is one more row. */
function MicrophoneRow({ microphone, view, onRequest, openSettings, t, actionId, helpId }: {
  microphone: MicrophoneSnapshot; view: MicrophoneView; onRequest(): void; openSettings: (() => Promise<void>) | null; t: Translate; actionId: string; helpId: string;
}) {
  const { busy, again } = microphoneAction(microphone);
  const allowed = view.state === "granted" || view.state === "none";
  const badge = useRef<HTMLSpanElement>(null);
  const hadFocus = useRef(false);
  // Focus on the check-again button or inside the how-to alert (its settings button) moves to the badge once allowed.
  useEffect(() => {
    const inHelp = (target: EventTarget | null) => target instanceof Node && !!document.getElementById(helpId)?.contains(target);
    const enter = (event: FocusEvent) => { if (inHelp(event.target)) hadFocus.current = true; };
    const leave = (event: FocusEvent) => { if (inHelp(event.target)) hadFocus.current = false; };
    document.addEventListener("focusin", enter);
    document.addEventListener("focusout", leave);
    return () => { document.removeEventListener("focusin", enter); document.removeEventListener("focusout", leave); };
  }, [helpId]);
  useEffect(() => {
    if (allowed && hadFocus.current) badge.current?.focus();
    hadFocus.current = false;
  }, [allowed]);
  return <>
    <Row inline className="perm-settings-row perm-step-row" label={<Text as="span" className="perm-label"><Text as="span" tone="muted" className="perm-plain-icon" aria-hidden><IconSwap motion="fade" show={view.blocked ? "blocked" : "open"} faces={{ open: <MicrophoneIcon size={18} />, blocked: <MicrophoneOffIcon size={18} /> }} /></Text>{t("wizard.mic.label")}</Text>}
      description={t("perm.mic.why")}>
      <span className="perm-settings-control">
        {allowed
          ? <MicrophoneBadge view={view} t={t} focusRef={badge} />
          : <Button id={actionId} size="sm" variant="tonal" loading={busy}
              aria-describedby={view.blocked ? helpId : undefined}
              onFocus={() => { hadFocus.current = true; }} onBlur={() => { hadFocus.current = false; }}
              onClick={() => { hadFocus.current = true; onRequest(); }}>
              <IconSwap show={again ? "again" : "allow"} faces={{ allow: <AllowIcon />, again: <RefreshIcon /> }} />
              {/* Plain words, not a TextSwap: it would keep the longer ones' room, a hole beside these for as long as they stand. */}
              {t(again ? "wizard.mic.checkAgain" : "wizard.mic.allow")}</Button>}
      </span>
    </Row>
    <MicrophoneHowTo view={view} openSettings={openSettings} t={t} id={helpId} />
  </>;
}

/** The microphone's state as the hero acts it out: checking, and nothing to allow here, are the calm of not asked yet. */
export function heroState(state: MicrophoneView["state"]): MicState {
  return state === "granted" || state === "requesting" || state === "denied" || state === "missing" ? state : "prompt";
}

/** `microphone` null, or with nothing to ask (`none`): no microphone row; the list still shows for the media permissions the
 *  app reports, if any. */
export function PermissionsList({ microphone, openSettings, onRequest, t, actionId = "wizard-mic-action", helpId = MIC_HELP_ID }: {
  microphone: MicrophoneSnapshot | null; openSettings: (() => Promise<void>) | null; onRequest(): void; t: Translate; actionId?: string; helpId?: string;
}) {
  const view = microphone && microphone.state !== "none" ? microphoneView(microphone) : null;
  const state = view?.state ?? "none";
  // What a media row's Allow came to, said in the same live region as the microphone's changes.
  const [mediaSaid, setMediaSaid] = useState("");
  return <div className="wizard-perm perm-list" data-state={state}>
    <MicrophoneHero className="perm-hero-figure" state={heroState(view?.state ?? "prompt")} />
    <Group>
      {microphone && view && <MicrophoneRow microphone={microphone} view={view} onRequest={onRequest} openSettings={openSettings} t={t} actionId={actionId} helpId={helpId} />}
      {/* Where the app lowers or pauses other apps' media in a call, the permissions that needs (macOS). */}
      <MediaPermissionRows t={t} onSay={setMediaSaid} />
    </Group>
    {/* Each change said once, as it happens. */}
    <VisuallyHidden as="p" announce="polite" aria-live="polite">{microphone && view ? announcement(microphone, t) : ""}</VisuallyHidden>
    {/* The media rows' answers in a region of their own, so one changing does not have the other read again. */}
    <VisuallyHidden as="p" announce="polite" aria-live="polite">{mediaSaid}</VisuallyHidden>
  </div>;
}
