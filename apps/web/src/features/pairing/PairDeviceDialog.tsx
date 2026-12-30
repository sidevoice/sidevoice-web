import { useEffect, useId, useReducer, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Alert, Badge, Button, Dialog, DialogSurface, ProgressBar, QrCode, Snippet } from "@sidevoice/ui/primitives";
import { RefreshIcon, UnlinkIcon } from "@sidevoice/ui/icons";
import type { LocalPairingCode } from "../../host";
import type { HostDeviceView } from "../../state/room-types";
import { pluralKey, translator } from "../../i18n/translator";
import "./pairing.css";

/* Pair a device (Settings › This device, its paired devices): this computer gives another device a one-time pairing code,
 * as `pair-device` does in a terminal. The dialog opens at once and asks the app for a code (the room it will take is kept
 * meanwhile, so nothing jumps when it comes); then the code as a QR for a phone's camera (QrCode's one look: the brand's tile
 * in its centre, at Q) — how long it has left, and the code as text with its copy button, for a device that pastes it. The time left is
 * shown to the second; a screen reader is told it politely each whole minute, once more under thirty seconds, and when it
 * has run out — never every second. Run out, the QR fades and blurs past reading (nobody scans a code that no longer
 * works), the text goes, and New code makes another; what failed is said in an Alert, with Retry in the same place. A code
 * that this machine says other devices cannot reach says so under it. While it is open the machine's devices are read again
 * (`paired`): a new one is the code used, so the code goes and the dialog says who paired, with the way to undo it — whoever
 * saw the code could be the one who used it. On a phone the dialog is the whole screen, as every
 * dialog is. `PairDeviceSurface` is the same dialog drawn in place, without the modal: what the catalogue shows side by
 * side. */

/** A code as the dialog holds it: its text, when it stops working by this device's clock (counted from when it was asked
 *  for, so never later than the machine's own; null where the machine said no lifetime the page can read), and whether
 *  other devices can reach this machine. */
interface HeldCode { code: string; expiresAt: number | null; reach: LocalPairingCode["reach"] }

/** The machine's paired devices, for the dialog to see one join and to undo it. */
export interface PairedDevices { list: () => Promise<HostDeviceView[]>; revoke: (id: string) => Promise<unknown> }
/** Making a code — as it opens, or `again` from its button (New code over the one that ran out, `previous`; Retry) —,
 *  showing one, having failed to make one, or a device having paired
 *  (`undo`: how revoking it goes). */
type Phase = { name: "creating"; previous: HeldCode | null; again: boolean } | { name: "ready"; code: HeldCode } | { name: "failed" }
  | { name: "joined"; device: HostDeviceView; undo: "offered" | "working" | "failed" | "done" };

const SECOND = 1000;
const MINUTE = 60 * SECOND;
/** How often the machine's devices are read while the dialog is open. */
const LOOK_EVERY = 2 * SECOND;
/** Under this, the last thing said before it runs out. */
const SOON = 30 * SECOND;
/** A timer fires this much after the change it waits for, so the change has happened when it does. */
const SLACK = 20;

/** The time left until `expiresAt`, in ms, redrawn as `untilChange` says it next changes what is shown, and again when the
 *  page is shown after being hidden (a hidden page's timers are held back). Null without an end. */
function useTimeLeft(expiresAt: number | null, untilChange: (left: number) => number) {
  const [, redraw] = useReducer((count: number) => count + 1, 0);
  useEffect(() => {
    if (expiresAt == null) return;
    let timer = 0;
    const arm = () => {
      const left = expiresAt - Date.now();
      if (left > 0) timer = window.setTimeout(() => { redraw(); arm(); }, untilChange(left) + SLACK);
    };
    const shown = () => { if (document.visibilityState !== "visible") return; window.clearTimeout(timer); redraw(); arm(); };
    arm();
    document.addEventListener("visibilitychange", shown);
    return () => { window.clearTimeout(timer); document.removeEventListener("visibilitychange", shown); };
  }, [expiresAt]);
  return expiresAt == null ? null : expiresAt - Date.now();
}

/** Until the whole seconds left change. */
const untilSecond = (left: number) => left - (Math.ceil(left / SECOND) - 1) * SECOND;

/** What a screen reader is told of the time left: the whole minutes, then that it is under thirty seconds, then that it
 *  has run out. */
type Said = { kind: "minutes"; minutes: number } | { kind: "soon" } | { kind: "expired" };
function saidAt(left: number): Said {
  if (left <= 0) return { kind: "expired" };
  if (left <= SOON) return { kind: "soon" };
  return { kind: "minutes", minutes: Math.ceil(left / MINUTE) };
}
/** Until what is said changes: the next whole minute, the thirty seconds, the end. */
function untilSaid(left: number) {
  if (left <= SOON) return left;
  return left - Math.max((Math.ceil(left / MINUTE) - 1) * MINUTE, SOON);
}

/** How long the code has left, to the second (9:42): a badge under the QR, amber in its last thirty seconds. Drawn on its
 *  own, so the second's redraw is this badge's alone. */
function TimeLeft({ expiresAt }: { expiresAt: number }) {
  const t = translator();
  const left = Math.max(0, useTimeLeft(expiresAt, untilSecond) ?? 0);
  const seconds = Math.ceil(left / SECOND);
  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  const colour = left <= SOON ? { status: "attention" as const } : { tone: "neutral" as const };
  return <Badge className="pair-device-time" {...colour}>{t("hosts.devices.expiresIn", { time })}</Badge>;
}

export interface PairDeviceDialogProps {
  open: boolean;
  /** Makes a one-time code: the app's (`host().localHost.pairingCode`), asked as the dialog opens and at New code. */
  create: () => Promise<LocalPairingCode>;
  /** The devices of the machine the code is for; without them the dialog cannot say that one paired. */
  paired?: PairedDevices;
  onClose: () => void;
}

export function PairDeviceDialog(props: PairDeviceDialogProps) {
  return <Pairing {...props} frame="modal" />;
}

/** The dialog drawn in place, open, without the modal around it (ConfirmSurface's counterpart). */
export function PairDeviceSurface({ create, paired, onClose }: Omit<PairDeviceDialogProps, "open">) {
  return <Pairing open create={create} paired={paired} onClose={onClose} frame="surface" />;
}

function Pairing({ open, create, paired, onClose, frame }: PairDeviceDialogProps & { frame: "modal" | "surface" }) {
  const t = translator();
  const titleId = useId();
  const [phase, setPhase] = useState<Phase>({ name: "creating", previous: null, again: false });
  // Each code asked for is one ask: an answer to an older one (closed meanwhile, or asked again) is dropped.
  const asked = useRef(0);
  const primary = useRef<HTMLButtonElement>(null);
  const code = useRef<HTMLDivElement>(null);

  function make(previous: HeldCode | null, again: boolean) {
    const ask = ++asked.current;
    const askedAt = Date.now();
    setPhase({ name: "creating", previous, again });
    let answer: Promise<LocalPairingCode>;
    try { answer = Promise.resolve(create()); } catch (error) { answer = Promise.reject(error); }
    answer.then((made) => {
      if (asked.current !== ask) return;
      if (typeof made?.code !== "string" || !made.code) throw new Error("no code");
      const life = made.expires_in;
      const expiresAt = typeof life === "number" && Number.isFinite(life) ? askedAt + Math.max(0, life) * SECOND : null;
      setPhase({ name: "ready", code: { code: made.code, expiresAt, reach: made.reach } });
    }).catch(() => { if (asked.current === ask) setPhase({ name: "failed" }); });
  }

  // Opened, a code is asked for; closed, whatever is on its way is dropped and the next opening starts afresh (the card
  // that fades out keeps what it showed).
  useEffect(() => {
    if (open) make(null, false);
    else if (asked.current > 0) { asked.current++; setPhase({ name: "creating", previous: null, again: false }); }
  }, [open]);

  // Who is paired already, read as it opens; from then on a new one is who used the code. A read that fails is tried again.
  const devices = useRef(paired);
  devices.current = paired;
  useEffect(() => {
    if (!open) return;
    let known: Set<string> | null = null, over = false, timer = 0;
    const look = async () => {
      const now = await devices.current?.list().catch(() => null);
      if (over) return;
      const joined = known && now?.find((device) => device.kind !== "local" && !known!.has(device.device_id));
      if (now) known = new Set(now.map((device) => device.device_id));
      if (joined) { asked.current++; setPhase({ name: "joined", device: joined, undo: "offered" }); }
      timer = window.setTimeout(() => void look(), LOOK_EVERY);
    };
    if (devices.current) void look();
    return () => { over = true; window.clearTimeout(timer); };
  }, [open]);

  const joined = phase.name === "joined" ? phase : null;
  const joinedName = joined ? joined.device.name || joined.device.device_id : "";
  async function undo() {
    if (!joined || joined.undo === "working") return;
    const ask = asked.current, say = (undo: "working" | "failed" | "done") => { if (asked.current === ask) setPhase({ ...joined, undo }); };
    say("working");
    try { await paired?.revoke(joined.device.device_id); say("done"); } catch { say("failed"); }
  }

  const ready = phase.name === "ready" ? phase.code : null;
  const left = useTimeLeft(ready?.expiresAt ?? null, untilSaid);
  const said = left == null ? null : saidAt(left);
  const creating = phase.name === "creating" ? phase : null;
  // The QR shown: the code's, or, while a new one is made, the one that ran out — faded, and said to have run out, until
  // the new one comes.
  const shown = ready ?? creating?.previous ?? null;
  const runOut = (!!ready && said?.kind === "expired") || !!creating?.previous;
  const live = ready && !runOut ? ready : null;

  // The copy button goes with a code that runs out, and New code with the one that replaces it: the focus that was on
  // either goes to what follows (New code; the new code's copy button) rather than to the page.
  const lost = () => !document.activeElement || document.activeElement === document.body;
  useEffect(() => { if (runOut && lost()) primary.current?.focus(); }, [runOut]);
  useEffect(() => { if (phase.name === "failed" && lost()) primary.current?.focus(); }, [phase.name]);
  useEffect(() => { if (live && lost()) code.current?.querySelector<HTMLElement>("button")?.focus(); }, [live]);

  const spoken = joined ? "" : creating ? t("hosts.devices.creating")
    : !ready || !said ? ""
    : said.kind === "expired" ? t("hosts.devices.codeExpired")
    : said.kind === "soon" ? t("hosts.devices.codeSoon")
    : t(pluralKey("hosts.devices.codeMinutes", said.minutes), { n: said.minutes });
  // One button for what comes next, in one place, busy while it makes the code: New code once it ran out, Retry once it
  // failed.
  const next = runOut || joined ? t("hosts.devices.newCode") : phase.name === "failed" || creating?.again ? t("hosts.retry") : null;

  const surface = {
    titleId, title: t("hosts.devices.pair"), description: t("hosts.devices.pairScan"), onClose,
    footer: <>
      <Button variant="secondary" onClick={onClose}>{t("hosts.devices.close")}</Button>
      {next && <Button ref={primary} variant={joined ? "secondary" : "primary"} loading={!!creating} onClick={() => { if (!creating) make(runOut ? shown : null, true); }}><RefreshIcon />{next}</Button>}
    </>,
  };
  const body = <>
    {(shown || creating) && <div className="pair-device-code" ref={code} data-faded={runOut || undefined}>
      {/* Faded past reading once it ran out (hidden from a screen reader too, which is told it ran out); while the first
          code is made, the room its QR will take, and that it is being made. */}
      {shown ? <div className="pair-device-symbol" aria-hidden={runOut || undefined} inert={runOut || undefined}>
          <QrCode value={shown.code} size={256} showValue={false} label={t("hosts.devices.qrLabel")} />
        </div>
        : <div className="pair-device-wait"><ProgressBar label={t("hosts.devices.creating")} value={null} size="sm" announce={false} /></div>}
      {live?.expiresAt != null && <TimeLeft expiresAt={live.expiresAt} />}
      {live && <div className="pair-device-text"><Snippet text={live.code} label={t("hosts.devices.copyCode")} /></div>}
    </div>}
    {runOut && <Alert tone="warning">{t("hosts.devices.codeExpired")}</Alert>}
    {joined && (joined.undo === "done" ? <Alert tone="neutral" live title={t("hosts.devices.revoked")} />
      : <Alert tone="positive" live title={t("hosts.devices.joined", { device: joinedName })}
          action={<Button variant="secondary" size="sm" loading={joined.undo === "working"} onClick={() => void undo()}><UnlinkIcon />{t("hosts.devices.revoke", { device: joinedName })}</Button>}>
          {t("hosts.devices.joinedNotYou")}</Alert>)}
    {joined?.undo === "failed" && <Alert tone="danger" live title={t("hosts.actionFailed")} />}
    {phase.name === "failed" && <Alert tone="danger" live title={t("hosts.devices.codeFailed")} />}
    {live?.reach === "local-only" && <Alert tone="warning">{t("hosts.devices.reach.local-only")}</Alert>}
    {/* What a screen reader is told as it changes: that a code is being made, the minutes left, under thirty seconds, run out. */}
    <span className="sr-only" role="status">{spoken}</span>
  </>;
  if (frame === "surface") return <DialogSurface {...surface}>{body}</DialogSurface>;
  return createPortal(<Dialog open={open} size="sm" {...surface}>{body}</Dialog>, document.body);
}
