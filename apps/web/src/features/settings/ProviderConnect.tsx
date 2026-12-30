import { createContext, forwardRef, useContext, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Alert, Badge, Button, Dialog, Field, IconButton, IconSwap, Input, type InputProps, Link, Row, Text } from "@sidevoice/ui/primitives";
import { createPortal } from "react-dom";
import { useRoomStore } from "../../state/room-store";
import { ConfirmDialog } from "@sidevoice/ui/composites";
import { ExternalLinkIcon, EyeIcon, EyeOffIcon, LinkIcon, ProviderLogo, ReplaceKeyIcon, UnlinkIcon, WarningIcon } from "@sidevoice/ui/icons";
import { providerOffers } from "../../services/voice-settings.js";
import { errorMessage, type ErrorMessage } from "./error-message";
import { translator, type Translate, type MessageKey } from "../../i18n/translator";
import { uiLocale } from "../../i18n/locale";

/* How a provider's key is given, and taken back: one small dialog everywhere (Settings › Providers, and a voice slot
 * whose provider has no key yet, in Settings and the first-run setup). Paste the key, Connect: the provider is asked
 * with it first, and only a key it takes is kept — one it refuses, or that could not be checked because it could not be
 * reached, is said in the dialog, which stays open to fix it. Disconnecting forgets the key, after asking. The key goes
 * to the engine's host — the system keychain in the app, this browser's storage on the web — and is never read back:
 * its last four are the page's own note of it. The dialog says what the provider will be sent, and pressing its button is
 * allowing it (App Store guideline 5.1.2(i)): every way to give a key is this dialog, so none skips it. */

/** Where each provider gives its keys. */
const KEY_PAGES: Record<string, string> = {
  openai: "https://platform.openai.com/api-keys",
  elevenlabs: "https://elevenlabs.io/app/settings/api-keys",
};

/** The page's own note of a kept key: its last four and when it was added. Only this file writes it. */
const HINT_PREFIX = "sidevoice.provider-key-hint.";
export type Hint = { last4: string; addedAt: number };
export function readHint(provider: string): Hint | null {
  try { return JSON.parse(localStorage.getItem(HINT_PREFIX + provider) || "null"); } catch { return null; }
}
function writeHint(provider: string, key: string | null) {
  try {
    if (key) localStorage.setItem(HINT_PREFIX + provider, JSON.stringify({ last4: key.slice(-4), addedAt: Date.now() }));
    else localStorage.removeItem(HINT_PREFIX + provider);
  } catch { /* Shown for this visit only. */ }
}

export type KeyState = "absent" | "connected" | "rejected" | "permission" | "quota" | "limited" | "unreachable" | "unreadable" | "unknown" | "problem";

/** A provider's reason code as the key's state. */
export function reasonState(code: string | undefined): KeyState {
  if (!code) return "connected";
  if (code === "credential-rejected") return "rejected";
  if (code === "listing-not-permitted") return "permission";
  if (code === "provider-quota") return "quota";
  if (code === "rate-limited") return "limited";
  if (code === "provider-unreachable" || code === "listing-failed") return "unreachable";
  if (code === "credentials-failed" || code === "storage-blocked" || code === "credential-missing") return "unreadable";
  return "problem";
}

/** The states that are the provider answering about the key: its own words may follow what is said of them. */
export const PROVIDER_SAYS = new Set<KeyState>(["rejected", "permission", "quota", "limited", "unreachable"]);

/** What went wrong with a key, in words (error-message.ts): a provider's reason by its code, the provider's own words
 *  after it (`said`, when it gave any); anything else a generic line, what was raw about it behind Details.
 *  `typed`: a key just typed — said as what to check in it, or that it could not be checked. */
export function keyError(t: Translate, error: unknown, name: string, typed = false): ErrorMessage {
  return errorMessage(error, { t, what: "key", known: (code) => {
    const state = reasonState(code);
    return typed && state === "rejected" ? t("keys.entry.rejected", { provider: name })
      : typed && state === "unreachable" ? t("keys.entry.unreachable", { provider: name })
      : state !== "connected" && state !== "problem" ? t(("keys.why." + state) as MessageKey, { provider: name, last4: "" })
      : null;
  } });
}

/** Where the dialog says what the provider will be sent: right under the key, first in its hint and in the text's own ink
 *  (in sight whatever the height left: an error, a phone's keyboard); a line of its own above the buttons; or an inline
 *  Alert there. Open until the owner picks one in the playground (`?notice=`): the pick stays, the context goes. */
export type NoticePlacement = "hint" | "line" | "alert";
export const NoticePlacementContext = createContext<NoticePlacement>("hint");

/** What connecting sends to the provider, and that pressing the button (`action`, its words) allows it, by what the
 *  provider does here: the voice (transcription), the replies' text (speech), or both — and both while nothing says which. */
function dataNotice(t: Translate, offers: ("stt" | "tts")[], name: string, action: string) {
  const sent = offers.length === 1 ? offers[0] : "both";
  return t(("keys.notice." + sent) as MessageKey, { action, provider: name });
}

/** Where the key is really kept, then where to get one: two muted lines, after the `notice` where it is said here. */
function KeyHelp({ provider, name, notice, t }: { provider: string; name: string; notice: ReactNode; t: Translate }) {
  const inApp = useRoomStore((state) => state.facts.inApp);
  const page = KEY_PAGES[provider];
  return <span className="provider-key-help">
    {notice}
    <Text as="span" className="provider-key-where">{t(inApp ? "keys.where.app" : "keys.where.browser")}</Text>
    {page && <Link className="provider-key-link" href={page} external>{t("keys.getKey", { provider: name })}<ExternalLinkIcon size={14} /></Link>}
  </span>;
}

/** The key's box with an eye at its end that shows or hides it, as password fields have: the eye and the struck eye are
 *  one drawing, so only the slash comes and goes (IconSwap fade). Field gives the box its id and what describes it; they
 *  go to the input. */
const KeyInput = forwardRef<HTMLInputElement, InputProps & { shown: boolean; onReveal: () => void; t: Translate }>(function KeyInput({ shown, onReveal, t, ...input }, ref) {
  return <div className="provider-key-input">
    <Input ref={ref} {...input} type={shown ? "text" : "password"} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
    <IconButton size="sm" className="provider-key-reveal" label={t(shown ? "keys.hideKey" : "keys.showKey")}
      aria-pressed={shown} onClick={onReveal}><IconSwap motion="fade" show={shown ? "hide" : "show"} faces={{ show: <EyeIcon />, hide: <EyeOffIcon /> }} /></IconButton>
  </div>;
});

export type KeyDialogProps = {
  provider: string;
  name: string;
  /** The kept key's last four ("····" when they aren't known) when this replaces it; null when connecting. */
  replacing: string | null;
  /** Kept: the provider took it. */
  onDone: () => void;
  /** Cancelled (Cancel, ×, Escape); never while the provider is being asked. */
  onCancel: () => void;
};

/** The key's dialog, drawn on the page's top layer — above Settings (a dialog itself) and the setup; Escape closes
 *  only it. Its field takes the focus; pasting fills it and Enter connects. While the provider is asked nothing closes
 *  it — the question can't be called off — and it says what it is doing. A refusal leaves the key there, selected,
 *  with the field marked and focused, to paste another over it; editing clears what was said. */
export function KeyDialog({ provider, name, replacing, onDone, onCancel }: KeyDialogProps) {
  const t = translator();
  const [value, setValue] = useState("");
  const [shown, setShown] = useState(false);
  const [error, setError] = useState<ErrorMessage | null>(null);
  const [testing, setTesting] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const noticeId = useId();
  const placement = useContext(NoticePlacementContext);
  const catalog = useRoomStore((state) => state.facts.voiceCatalogue.catalogs.find((entry) => entry.id === provider));
  const action = t(replacing ? "keys.replace" : "keys.connect");
  const notice = dataNotice(t, providerOffers(provider, catalog), name, action);
  async function submit() {
    const key = value.trim();
    if (!key || testing) return;
    setTesting(true); setError(null);
    try {
      const actions = window.sidevoiceActions;
      await (actions?.connectProviderKey ?? actions?.saveProviderKey)?.(provider, key);
    } catch (failure) {
      setTesting(false);
      setError(keyError(t, failure, name, true));
      // After the render that gives the field back (it is read-only while testing).
      window.setTimeout(() => { field.current?.focus(); field.current?.select(); }, 0);
      return;
    }
    writeHint(provider, key);
    setTesting(false);
    onDone();
  }
  // Settings around it is a form: Enter connects, and never submits what is around it.
  const enter = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    event.preventDefault();
    void submit();
  };
  return createPortal(
    <Dialog open size="sm" className="provider-key-dialog" titleId={titleId} descriptionId={placement === "hint" ? undefined : noticeId} initialFocus={field}
      title={replacing ? t("keys.replaceTitle", { provider: name }) : t("keys.connectNamed", { provider: name })}
      leading={<span className="provider-mark" aria-hidden="true"><ProviderLogo provider={provider} size={18} /></span>}
      onClose={testing ? undefined : onCancel} status={testing ? t("keys.testingWith", { provider: name }) : ""}
      footer={<>
        <Button variant="secondary" disabled={testing} onClick={onCancel}>{t("hosts.cancel")}</Button>
        <Button variant="primary" disabled={!value.trim()} loading={testing} aria-describedby={noticeId} onClick={() => void submit()}>{replacing ? <ReplaceKeyIcon /> : <LinkIcon />}{action}</Button>
      </>}>
      {replacing && <Text className="provider-key-replacing" size="sm">{t("keys.replacing", { last4: replacing })}</Text>}
      <Field label={t("keys.apiKey")} error={error ? <>{error.text}{error.said && <span className="provider-key-detail" translate="no"> {error.said}</span>}</> : undefined} errorDetails={error?.details}
        hint={<KeyHelp provider={provider} name={name} t={t} notice={placement === "hint" && <Text as="span" tone="default" id={noticeId}>{notice}</Text>} />}>
        <KeyInput ref={field} shown={shown} onReveal={() => setShown(!shown)} t={t} value={value} readOnly={testing} placeholder={t("keys.placeholder.new")}
          onChange={(event) => { setValue(event.target.value); setError(null); }} onKeyDown={enter} />
      </Field>
      {placement === "line" && <Text id={noticeId} size="sm" tone="default">{notice}</Text>}
      {placement === "alert" && <Alert id={noticeId}>{notice}</Alert>}
    </Dialog>, document.body);
}

/** Disconnecting, asked first in its question (ConfirmDialog, Cancel focused): what stops working (where the provider is
 *  in use), that the key is forgotten here, and that it still works at the provider. The host forgets it, and the page
 *  its last four. A failure says so and stays. */
export function DisconnectDialog({ provider, name, last4, inUse, onDone, onCancel }: {
  provider: string; name: string; last4: string | null; inUse: string[]; onDone: () => void; onCancel: () => void;
}) {
  const t = translator();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ErrorMessage | null>(null);
  async function disconnect() {
    if (busy) return;
    setBusy(true); setError(null);
    try { await window.sidevoiceActions?.saveProviderKey(provider, null); }
    catch (failure) {
      setBusy(false);
      // Its own sentence, whatever failed: what the key's failure said goes behind Details.
      const why = keyError(t, failure, name);
      setError({ text: t("keys.disconnectFailed", { provider: name }), details: [why.text, why.said, why.details].filter(Boolean).join("\n") });
      return;
    }
    writeHint(provider, null);
    setBusy(false);
    onDone();
  }
  const uses = listed(inUse);
  return (
    <ConfirmDialog open className="provider-disconnect-dialog" title={t("keys.disconnectTitle", { provider: name })} confirm={t("keys.disconnect")}
      icon={<UnlinkIcon />} busy={busy} status={t("keys.disconnecting")} onCancel={onCancel} onConfirm={() => void disconnect()}>
      {inUse.length > 0 && <Text className="provider-disconnect-in-use"><WarningIcon size={16} />
        {t(inUse.length > 1 ? "keys.disconnectInUse.many" : "keys.disconnectInUse.one", { uses, provider: name })}</Text>}
      <Text>{last4 ? t("keys.disconnectForget", { last4, provider: name }) : t("keys.disconnectForgetPlain", { provider: name })}</Text>
      <Text tone="muted">{t("keys.disconnectRevoke", { provider: name })}</Text>
      {error && <Alert tone="danger" live className="provider-key-error" failure={error} />}
    </ConfirmDialog>
  );
}

/** Section names as one phrase ("Transcription and Voice"), in the page's language. */
export function listed(names: string[]) {
  try { return new Intl.ListFormat(uiLocale(), { type: "conjunction" }).format(names); } catch { return names.join(", "); }
}

/** A voice slot's provider while it has no key (`needed`): its key's line — "OpenAI API key", the warning badge,
 *  Connect, which opens the key's dialog (keeping the key where Providers keeps it). Its dialog stays open while the
 *  provider is asked, even if the slot stops needing it meanwhile. Once kept, the row goes: `onDone` is for the slot to
 *  say so and take the focus. */
export function ProviderKeyNeeded({ provider, name, needed, onDone }: { provider: string; name: string; needed: boolean; onDone: () => void }) {
  const t = translator();
  const [open, setOpen] = useState(false);
  const connect = useRef<HTMLButtonElement>(null);
  const focusBack = useFocusBack(() => connect.current);
  if (!needed && !open) return null;
  return <Row label={t("keys.label", { provider: name })} className="provider-key-needed">
    <Badge appearance="plain" size="sm" status="attention">{t("voice.prepare.badge.needsKey")}</Badge>
    <Button ref={connect} variant="primary" size="sm" aria-label={t("keys.connectNamed", { provider: name })} aria-haspopup="dialog"
      onClick={() => setOpen(true)}><LinkIcon />{t("keys.connect")}</Button>
    {open && <KeyDialog provider={provider} name={name} replacing={null} onDone={() => { setOpen(false); onDone(); }} onCancel={() => { setOpen(false); focusBack(); }} />}
  </Row>;
}

/** Focus back on what opened something once it has closed — the opener as it is drawn then (`target`) — unless focus
 *  went somewhere else meanwhile: only when what had it is gone. Looked at on the next tick, after the render that
 *  closed it. */
export function useFocusBack(target: () => HTMLElement | null) {
  const [asked, setAsked] = useState(0);
  const to = useRef(target);
  to.current = target;
  useEffect(() => {
    if (!asked) return;
    const timer = window.setTimeout(() => {
      const active = document.activeElement;
      if (!active || active === document.body) to.current()?.focus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [asked]);
  return () => setAsked((count) => count + 1);
}
