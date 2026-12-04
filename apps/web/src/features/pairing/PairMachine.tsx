import { Fragment, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { Alert, Button, CopyButton, DisclosureButton, DisclosureLink, DisclosurePanel, Field, IconButton, InfoTip, Input, Textarea } from "@sidevoice/ui/primitives";
import { CheckIcon, KeyboardIcon, LinkIcon, ScanCodeIcon } from "@sidevoice/ui/icons";
import { host as hostOfPage } from "../../host";
import { currentDeviceName } from "../../state/device-name";
import { translator, type Translate, type MessageKey } from "../../i18n/translator";
import { errorMessage, failureParts, type ErrorMessage } from "../settings/error-message";
import {
  ADDRESS_INSECURE, ADDRESS_INVALID, PAIRING_HTTP_BLOCKED, PAIRING_HTTP_ONLY, PAIRING_HTTP_PRIVATE, machineAddress, previewPairingCode,
  type PairingCodePreview,
} from "../../services/device-pairing.js";
import { ConnectorSteps } from "./ConnectorSteps";
import { ScanInCard, ScanOverlay } from "./ScanOverlay";
import type { CodeScan, CodeScannerBridge } from "../../host";
import { useVariant } from "../../lib/variants";
import { CONNECTOR_PAIR_DEVICE } from "./connector-commands";
import "./pairing.css";

/* "Connect to your machine": the one-time code from the machine where the agents run (`npx sidevoice pair-device`, or the
 * agent), pasted on this device — in the first-run setup (W2r) and in the pairing dialog (Settings › Machines › Add a
 * machine), the same everywhere: one card, the code first, and how to get one behind a disclosure for when it is needed.
 * This computer's own machine pairs by itself and never comes here. */


type AlertKind = "expired" | "unreachable" | "httpPrivate" | "httpOnly" | "httpBlocked" | "said" | "failed";
/** Why a code was not redeemed, and where that is said: under the field it is about, or in the form's alert. The
 *  controller rejects with device-pairing.js's code; anything else is said in the generic words of a failure, what it
 *  said behind Details (error-message.ts). */
type Failure = { field: "code" | "address"; key: MessageKey } | { alert: AlertKind; key?: MessageKey; why?: ErrorMessage };

const FAILURES: Record<string, Failure> = {
  [ADDRESS_INVALID]: { field: "address", key: "pairing.addressInvalid" },
  [ADDRESS_INSECURE]: { field: "address", key: "pairing.addressInsecure" },
  [PAIRING_HTTP_PRIVATE]: { alert: "httpPrivate" },
  [PAIRING_HTTP_ONLY]: { alert: "httpOnly" },
  [PAIRING_HTTP_BLOCKED]: { alert: "httpBlocked" },
  "code-empty": { field: "code", key: "pairing.empty" },
  "code-invalid": { field: "code", key: "pairing.invalid" },
  "code-damaged": { field: "code", key: "pairing.invalid" },
  "code-version": { field: "code", key: "pairing.incompatible" },
  "code-expired": { alert: "expired" },
  // The machine said the code was not one it could take: used, or expired.
  "code-spent": { alert: "expired" },
  "code-no-address": { field: "address", key: "pairing.addressNeeded" },
  "code-plaintext": { field: "address", key: "pairing.addressNeeded" },
  "no-webcrypto": { alert: "said", key: "pairing.noWebCrypto" },
  "identity-mismatch": { alert: "said", key: "pairing.identityMismatch" },
  unreachable: { alert: "unreachable" },
};

function failure(reason: unknown, t: Translate): Failure {
  const known = FAILURES[failureParts(reason).code];
  if (known) return known;
  // The machine answered and said no (its own sentence behind Details), or something this screen has no words for.
  return { alert: "failed", why: errorMessage(reason, { t, what: "pairing", known: (code) => code === "pair-refused" ? t("pairing.failed") : null }) };
}

/** What the code pasted says, or nothing while it is not one that could be used. */
function readCode(code: string, now: number): PairingCodePreview | null {
  try { return previewPairingCode(code, now); } catch { return null; }
}

const minutesLeft = (code: PairingCodePreview, now: number) => Math.max(1, Math.ceil((code.exp * 1000 - now) / 60_000));
/** The machine as a sentence names it: its name, quoted as the language quotes, or "the machine". */
const named = (host: string | null | undefined, t: Translate) => host ? t("pairing.named", { host }) : t("pairing.theMachine");
const upperFirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
/** A phone or a tablet: the keyboard would cover the screen, so nothing takes the focus by itself. */
const touchFirst = () => typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;

/* Where Scan sits is an open design decision (VARIANTS `pairingScan`; the catalogue's Product/Pairing/Scan a code shows them
 * side by side): `current` (the default, the least committal) a secondary Scan QR code under the code; A `inField`: an
 * IconButton inside the code's field, at its top end (the Textarea's slot), like a search field's; B `twoWays`: Scan and
 * Type the code as two equal secondary buttons, the field coming in with the second; C `scanFirst`: the viewfinder inside the
 * card (ScanInCard), its Scan the card's own, typing the alternative under it; D `labelRow`: a quiet ghost Scan at the end of
 * the field's label row. Every one but C scans on the whole screen (ScanOverlay); what a scan does is the same in all of
 * them. Once one is chosen, the others and this switch go. */
export const SCAN_VARIANTS = ["current", "inField", "twoWays", "scanFirst", "labelRow"] as const;
export type ScanVariant = (typeof SCAN_VARIANTS)[number];

/** What the camera could not do, said under the code: not allowed (the system said no: its settings offered), not allowed yet
 *  (the person was asked and did not answer, or the system has not asked), no camera, or a camera that failed. */
type ScanNote = "denied" | "ask" | "unavailable" | "failed";
const SCAN_NOTES: Record<ScanNote, MessageKey> = { denied: "pairing.scanDenied", ask: "pairing.scanAsk", unavailable: "pairing.scanUnavailable", failed: "pairing.scanFailed" };

/** A call to the app's camera whose answer is awaited, that cannot throw where it is made: a member that throws, or returns no
 *  promise, rejects instead. */
const ask = <T,>(call: () => Promise<T>) => Promise.resolve().then(call);
/** A call to the app's camera that is not awaited (cancel, its settings), made now: whatever it throws or rejects is let go. */
function tell(call: () => unknown) {
  try { void Promise.resolve(call()).catch(() => undefined); } catch { /* the camera's own failure: nothing to say here */ }
}
/** What a scan came to, as the page can trust it: anything but the four answers (or a text that is not one) is a camera that failed. */
function scanOf(found: unknown): CodeScan | null {
  const result = found as Partial<{ status: unknown; text: unknown }> | null | undefined;
  if (result?.status === "scanned") return typeof result.text === "string" ? { status: "scanned", text: result.text } : null;
  return result?.status === "cancelled" || result?.status === "denied" || result?.status === "unavailable" ? { status: result.status } : null;
}

/** The command that prints a new code, copied from the alert that says the old one is spent: the alert's action, the one
 *  copy action (CopyButton). The command is not on screen there, so a refusal has nothing to select. */
function CopyCommand() {
  const t = translator();
  return <CopyButton labelled variant="secondary" size="sm" label={t("pairing.copyCommand")} text={CONNECTOR_PAIR_DEVICE} />;
}

/** The pairing screen's content: the code, the machine's address when it is needed, and what came of connecting, and how
 *  to get one. Its Connect sits at the end of the form, or, given `submitIn`, in the footer of whatever
 *  holds it (the dialog's, the setup's), still submitting it through its `form` attribute; `null` while that footer is
 *  not there. */
export function PairMachine({ idPrefix = "device-pairing", autoFocus = false, rows = 3, submitIn, shown = true, scanVariant }: {
  idPrefix?: string; autoFocus?: boolean; rows?: number; submitIn?: HTMLElement | null;
  /** False while what holds it is closed (its dialog, kept in the page): a scan in progress ends. */
  shown?: boolean;
  /** The catalogue's specimens: a variant of Scan's place, over the one the preview's panel picked. */
  scanVariant?: ScanVariant;
}) {
  const t = translator();
  const [code, setCode] = useState("");
  const [address, setAddress] = useState("");
  // The address's disclosure open: by the person (it opens and closes), or by itself where the address is needed.
  const [addressOpen, setAddressOpen] = useState(false);
  const addressOpenedByUser = useRef(false);
  // This code's addresses (or the one typed) did not reach its machine: in A and B, an address is needed until another code.
  const [unreached, setUnreached] = useState(false);
  // Connecting: over https (Connect), or without encryption once the person agreed (its own button).
  const [busy, setBusy] = useState<"https" | "insecure" | null>(null);
  const [fieldError, setFieldError] = useState<{ field: "code" | "address"; key: MessageKey } | null>(null);
  // `n`: which refusal it is, so the same one again is said again (its alert drawn anew, even if its × had put it away).
  const [alert, setAlert] = useState<{ kind: AlertKind; key?: MessageKey; why?: ErrorMessage; host: string; address: string; n: number } | null>(null);
  const refusals = useRef(0);
  const [connected, setConnected] = useState("");
  // What a screen reader hears once when a code is recognised; the line under the field counts the minutes down quietly.
  const [heard, setHeard] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [how, setHow] = useState(false);
  // The camera that scans the code (the mobile app's, host().codeScanner; null in a browser): the viewfinder is open while a
  // scan lasts; a camera that cannot be used is said under the code, with its way out. A stand-in camera (the catalogue's, the
  // playground's) is an app's too, injected through the dev harness: never looked for here.
  const scanner: CodeScannerBridge | null = hostOfPage().codeScanner;
  const scannerRef = useRef(scanner);
  scannerRef.current = scanner;
  const pickedLook = useVariant("pairingScan", SCAN_VARIANTS);
  const look = scanVariant ?? pickedLook;
  // B and C: typing is the other way, chosen; until then the field is not shown (unless it holds something, or is wrong).
  const [typing, setTyping] = useState(false);
  const focusCode = useRef(false);
  // Type the code chosen while scanning: the scan ends cancelled, and the focus stays in the field.
  const typedOverScan = useRef(false);
  const [scanning, setScanning] = useState(false);
  const [scanNote, setScanNote] = useState<ScanNote | null>(null);
  // What the last scan came to, for C's viewfinder in the card (found's check, error's warning; the words are the field's and
  // the notice's): until the code is typed in, or another scan starts.
  const [scanResult, setScanResult] = useState<"found" | "error" | null>(null);
  const scanStarted = useRef(false);
  // Scans ended so far: the focus is put back after each, even one that ended before its viewfinder was drawn.
  const [scansEnded, setScansEnded] = useState(0);
  // Still on the page: what the camera answers after it left (the dialog closed during the system's question) starts nothing.
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const scanButton = useRef<HTMLButtonElement>(null);
  // Where the focus goes once the viewfinder is gone: it is modal, and the page behind is inert and hidden until it closes.
  const refocusAfterScan = useRef<"scan" | "connect" | null>(null);
  const focusAddress = useRef(false);
  const codeField = useRef<HTMLTextAreaElement>(null);
  const addressField = useRef<HTMLInputElement>(null);
  const alertBox = useRef<HTMLDivElement>(null);
  const warningTitle = useRef<HTMLSpanElement>(null);
  const connectButton = useRef<HTMLButtonElement>(null);
  const refocusConnect = useRef(false);

  const preview = useMemo(() => readCode(code, now), [code, now]);
  const recognised = preview !== null;
  useEffect(() => {
    if (!recognised) return;
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, [recognised]);
  useEffect(() => { if (autoFocus && !touchFirst()) codeField.current?.focus(); }, [autoFocus]);
  // A field's error takes the person to that field; a failure to connect leaves the focus where it was (Connect).
  useEffect(() => { if (fieldError) (fieldError.field === "code" ? codeField : addressField).current?.focus(); }, [fieldError]);
  // The address asked for (B's link brings its field in), or where else the machine might be: its field, once drawn.
  useEffect(() => { if (focusAddress.current && addressOpen) { focusAddress.current = false; addressField.current?.focus(); } });
  // The form scrolls inside its dialog and Connect stays in the footer: what came of it is brought into sight.
  useEffect(() => { if (alert) alertBox.current?.scrollIntoView?.({ block: "nearest" }); }, [alert]);
  // Asked to agree to no encryption, the person is taken to what it means, not to the button: the next Tab reaches it.
  useEffect(() => { if (alert?.kind === "httpPrivate" && !busy) warningTitle.current?.focus(); }, [alert, busy]);
  // Leaving this screen during a scan (the page navigated, the dialog closed) lets the camera go: it is the app's, and would
  // otherwise keep running under the page. The cleanup also runs when a scan ends, where cancelling is a no-op.
  useEffect(() => {
    if (!scanning) return;
    return () => { const camera = scannerRef.current; if (camera) tell(() => camera.cancel()); };
  }, [scanning]);
  // What holds it closed while it scans (its dialog put away by the page): the scan ends, and the camera with it.
  useEffect(() => {
    const camera = scannerRef.current;
    if (!shown && scanning && camera) tell(() => camera.cancel());
  }, [shown, scanning]);
  // The scan ended: the focus goes to Connect (a code was read) or back to Scan, once the viewfinder has closed and Scan is
  // enabled again. Not before: a focus asked while the viewfinder is still open lands on nothing.
  useEffect(() => {
    if (scanning || !refocusAfterScan.current) return;
    (refocusAfterScan.current === "connect" ? connectButton : scanButton).current?.focus();
    refocusAfterScan.current = null;
  }, [scanning, scansEnded]);
  // Type the code chosen (B, C): its field, once drawn.
  // Chosen during a scan, once the camera's layer has gone and the page can take the focus again.
  useEffect(() => { if (focusCode.current && typing && !scanning) { focusCode.current = false; codeField.current?.focus(); } });
  // That button gone with what replaced the warning, the focus goes back to Connect.
  useEffect(() => { if (!busy && refocusConnect.current) { refocusConnect.current = false; connectButton.current?.focus(); } }, [busy]);

  // The address is needed when the code does not say where another device finds the machine; in A and B, also once
  // the addresses it does say did not reach it. Otherwise it is optional (C: only ever when the code says nowhere).
  const needsAddress = !!preview && !preview.reachable && !preview.plain.length;
  const addressRequired = needsAddress || (recognised && unreached);
  const addressShown = addressOpen;

  function changeCode(next: string) {
    const at = Date.now(), seen = readCode(next, at);
    setCode(next);
    setScanNote(null);
    setNow(at);
    setConnected("");
    setUnreached(false);
    // A code with an embedded private address can use it without opening the manual field.
    if (seen) setAddressOpen(addressOpenedByUser.current || (!seen.reachable && !seen.plain.length));
    // Agreeing to no encryption is for the code and the address it was asked about, and no other.
    if (alert?.kind === "httpPrivate") setAlert(null);
    setHeard(seen ? t("pairing.recognised", { host: named(seen.host, t), minutes: minutesLeft(seen, at) }) : "");
    // What was said about the code, or about an address it needed, no longer stands. The code never writes in the address field.
    if (fieldError && (fieldError.field === "code" || fieldError.key === "pairing.addressNeeded" || fieldError.key === "pairing.addressUnreached")) setFieldError(null);
  }

  /** Scans the code the machine shows. The camera is asked for first, outside the viewfinder, so that a denial is said on this
   *  screen and not behind the camera; what is scanned goes where a pasted code goes. Typing stays as it was. */
  async function scan() {
    if (!scanner || scanning || busy || scanStarted.current) return;
    scanStarted.current = true;
    typedOverScan.current = false;
    setScanNote(null);
    setScanResult(null);
    const permission = await ask(() => scanner.request()).catch(() => null);
    if (!mounted.current) return;
    if (permission !== "granted") {
      scanStarted.current = false;
      // The system said no (its settings are the way back); not yet (ask again by scanning again); or a camera that failed.
      setScanNote(permission === "denied" ? "denied" : permission === "prompt" ? "ask" : "failed");
      setScanResult("error");
      return;
    }
    setScanning(true);
    // A scan never rejects by contract; one that does, or answers what a scan cannot, is a camera that failed.
    const result = scanOf(await ask(() => scanner.scan()).catch(() => null));
    scanStarted.current = false;
    if (!mounted.current) return;
    setScanning(false);
    setScansEnded((count) => count + 1);
    const typed = typedOverScan.current;
    typedOverScan.current = false;
    switch (result?.status) {
      case "scanned": {
        const text = result.text.trim();
        changeCode(text);
        // Not a Sidevoice code (any other QR): said at once under the field, where a pasted one would be said on Connect.
        if (!readCode(text, Date.now())) { setFieldError({ field: "code", key: text ? "pairing.invalid" : "pairing.empty" }); setScanResult("error"); return; }
        setScanResult("found");
        refocusAfterScan.current = "connect";
        return;
      }
      case "denied": setScanNote("denied"); setScanResult("error"); return;
      case "unavailable": setScanNote("unavailable"); setScanResult("error"); return;
      case "cancelled": refocusAfterScan.current = typed ? null : "scan"; return;
      default: setScanNote("failed"); setScanResult("error"); refocusAfterScan.current = "scan";
    }
  }

  function changeAddress(next: string) {
    // Kept as typed: a scheme written is meant (a bare host is tried over https and, on a private network, http).
    setAddress(next);
    if (fieldError?.field === "address") setFieldError(null);
    if (alert?.kind === "httpPrivate") setAlert(null);
  }

  function refuse(why: Failure, host: string, typed: string) {
    if ("field" in why) {
      setAlert(null);
      // Said under the address: its field is opened to say it.
      if (why.field === "address") setAddressOpen(true);
      setFieldError({ field: why.field, key: why.key });
      return;
    }
    setFieldError(null);
    // The code's own addresses (or the one typed) did not answer: where else it might be is asked for, in its field —
    // unless the focus is going back to Connect, from the button that agreed to no encryption.
    if (why.alert === "unreachable") {
      setUnreached(true);
      setAddressOpen(true);
      if (!refocusConnect.current) focusAddress.current = true;
    }
    setAlert({ kind: why.alert, key: why.key, why: why.why, host, address: typed, n: ++refusals.current });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    // While the camera is open the code is the scan's to fill: Connect waits for it.
    if (busy || scanning) return;
    setConnected("");
    let seen: PairingCodePreview;
    try { seen = previewPairingCode(code); } catch (reason) { refuse(failure(reason, t), "", ""); return; }
    const host = named(seen.host, t);
    // A folded manual field is not used: only an address written in the open field is. The code's own addresses are always raced.
    const typed = (addressShown || addressRequired) && address.trim() ? address.trim() : "";
    if (!seen.reachable && !seen.plain.length && !typed) { refuse({ field: "address", key: "pairing.addressNeeded" }, host, ""); return; }
    if (addressRequired && !typed) { refuse({ field: "address", key: "pairing.addressUnreached" }, host, ""); return; }
    if (typed) {
      // http:// to a private-network address goes straight to agreeing to no encryption, with no https attempt; to any
      // other, it is refused under the field (machineAddress).
      try { machineAddress(typed, { reach: hostOfPage().reach }); } catch (reason) { refuse(failure(reason, t), host, typed); return; }
    }
    await redeem(seen, typed, false);
  }

  /** The code redeemed at the address typed (if any): over https, or — `insecure`, the person agreed — over plain http
   *  to that private address. Agreeing keeps the warning in sight until something else replaces it; nothing is kept on
   *  a failure. */
  async function redeem(seen: PairingCodePreview, typed: string, insecure: boolean) {
    const host = named(seen.host, t);
    setBusy(insecure ? "insecure" : "https");
    setFieldError(null);
    if (!insecure) setAlert(null);
    try {
      const name = currentDeviceName();
      const result = insecure ? await window.sidevoiceActions?.pairDevice(code, name, typed, { insecure: true })
        : await window.sidevoiceActions?.pairDevice(code, name, typed);
      setCode("");
      setHeard("");
      setAlert(null);
      setUnreached(false);
      setConnected(t("pairing.connected", { host: named(result?.host ?? seen.host, t) }));
    } catch (reason) {
      const why = failure(reason, t);
      if (insecure && !("field" in why)) refocusConnect.current = true;
      // Not reached without encryption either: the machine is named, not the https address.
      refuse(why, host, insecure ? "" : typed);
    } finally {
      setBusy(null);
    }
  }

  /** Connect without encryption: Connect's attempt again, to the same address, once the person agreed. */
  function agree() {
    if (busy || alert?.kind !== "httpPrivate") return;
    let seen: PairingCodePreview;
    try { seen = previewPairingCode(code); } catch (reason) { refuse(failure(reason, t), "", ""); return; }
    void redeem(seen, alert.address, true);
  }

  // Enter in the code connects; a code never needs a new line.
  function enterSubmits(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  }

  function alertView() {
    if (!alert) return null;
    switch (alert.kind) {
      case "expired": return <Alert tone="danger" live title={t("pairing.expired")} action={<CopyCommand />} />;
      case "unreachable": return <Alert tone="danger" live title={alert.address ? t("pairing.unreachableTyped", { address: alert.address }) : t("pairing.unreachable", { host: alert.host })} />;
      // Not an alert that interrupts: the focus is brought to it.
      case "httpPrivate": return <Alert tone="warning" className="pairing-consent" title={<span ref={warningTitle} tabIndex={-1}>{t("pairing.httpPrivate")}</span>}>
        <Button variant="secondary" className="pairing-insecure" loading={busy === "insecure"} onClick={agree}>
          {t(busy === "insecure" ? "pairing.connectingInsecure" : "pairing.connectInsecure")}
        </Button>
      </Alert>;
      case "httpOnly": return <Alert tone="danger" live title={upperFirst(t("pairing.httpOnly", { host: alert.host }))} />;
      case "httpBlocked": return <Alert tone="warning" live title={t("pairing.httpBlocked")} />;
      case "said": return <Alert tone="danger" live title={t(alert.key ?? "pairing.unreachable")} />;
      case "failed": return <Alert tone="danger" live title={alert.why?.text ?? t("pairing.failed")} details={alert.why?.details} />;
    }
  }

  const twoWays = !!scanner && (look === "twoWays" || look === "scanFirst");
  const codeShown = !twoWays || typing || !!code || fieldError?.field === "code";
  // Chosen while the camera is on (C's viewfinder is in the card): the scan ends, and the focus goes to the field.
  const cancelScan = () => { if (scanner) tell(() => scanner.cancel()); };
  const chooseTyping = () => { focusCode.current = true; setTyping(true); if (scanning) { typedOverScan.current = true; cancelScan(); } };
  const scanBusy = !!busy || scanning;
  const startScan = () => void scan();
  // C's other way: under the card, or beside Cancel in it while the camera is open (the rest of the page is out of reach then).
  const typeInstead = <Button variant="ghost" size="sm" className="pairing-type-link" aria-controls={`${idPrefix}-code`} onClick={chooseTyping}><KeyboardIcon />{t("pairing.typeCode")}</Button>;
  const formId = `${idPrefix}-form`, howId = `${idPrefix}-how`, addressBodyId = `${idPrefix}-address-body`;
  // Connect only ever tries https: no encryption is never the default, nor what Enter does.
  const connect = <Button ref={connectButton} type="submit" form={formId} variant="primary" loading={busy === "https"} disabled={busy === "insecure"}><LinkIcon />{t("pairing.connect")}</Button>;
  const status = busy === "https" ? t("pairing.connectingTo", { host: named(preview?.host, t) }) : busy ? "" : connected;
  // The machine's address (an IP or a domain): optional while the code carries addresses that reach it, needed when not.
  // Its label is for assistive tech only (the toggle says it, the placeholder shows it); when to use it, the toggle's tip.
  const addressInput = (
    <Field className="pairing-address" label={t("pairing.address")}
      error={fieldError?.field === "address" ? t(fieldError.key) : undefined}
      hint={needsAddress && !preview?.plain.length && fieldError?.field !== "address" ? t("pairing.addressNeeded") : undefined}>
      <Input ref={addressField} id={`${idPrefix}-address`} type="text" inputMode="url" value={address} placeholder={t("pairing.addressPlaceholder")}
        required={addressRequired} readOnly={!!busy} spellCheck={false} autoComplete="off" autoCapitalize="off" autoCorrect="off"
        onChange={(event) => changeAddress(event.currentTarget.value)} />
    </Field>
  );
  const codeId = `${idPrefix}-code`;
  const codeInput = (
    <Textarea ref={codeField} id={codeId} className="pairing-code" minRows={rows} maxRows={6} value={code} placeholder={t("pairing.codePlaceholder")}
      readOnly={!!busy} spellCheck={false} autoComplete="off" autoCapitalize="off" autoCorrect="off"
      onChange={(event) => { setScanResult(null); changeCode(event.currentTarget.value); }} onKeyDown={enterSubmits}
      trailing={scanner && look === "inField" ? <IconButton ref={scanButton} label={t("pairing.scan")} disabled={scanBusy} onClick={startScan}><ScanCodeIcon /></IconButton> : undefined} />
  );
  const form = (
    <form id={formId} className="pairing-form" onSubmit={submit} aria-busy={!!busy} noValidate>
      <p className="pairing-intro">{t("pairing.intro")}</p>
      {scanner && look === "scanFirst" && <>
        <ScanInCard state={scanning ? "scanning" : scanResult ?? "idle"} onCancel={cancelScan} alternative={scanning ? typeInstead : undefined}
          start={<Button ref={scanButton} variant="tonal" disabled={scanBusy} onClick={startScan}><ScanCodeIcon />{t("pairing.scan")}</Button>} />
        {!scanning && !codeShown && typeInstead}
      </>}
      {scanner && look === "twoWays" && <div className="pairing-ways">
        <Button ref={scanButton} variant="secondary" size="lg" disabled={scanBusy} onClick={startScan}><ScanCodeIcon />{t("pairing.scanShort")}</Button>
        <Button variant="secondary" size="lg" aria-expanded={codeShown} aria-controls={codeId} onClick={chooseTyping}><KeyboardIcon />{t("pairing.typeCode")}</Button>
      </div>}
      <div className="pairing-code-field" hidden={!codeShown}>
        <Field label={t("pairing.code")} error={fieldError?.field === "code" ? t(fieldError.key) : undefined}
          aside={scanner && look === "labelRow" ? <Button ref={scanButton} variant="ghost" size="sm" className="pairing-scan-link" disabled={scanBusy} onClick={startScan}><ScanCodeIcon />{t("pairing.scan")}</Button> : undefined}
          hint={preview ? <span className="pairing-recognised"><CheckIcon size={14} />{t("pairing.recognised", { host: named(preview.host, t), minutes: minutesLeft(preview, now) })}</span> : undefined}>
          {codeInput}
        </Field>
      </div>
      {scanner && look === "current" && <Button ref={scanButton} variant="secondary" className="pairing-scan" disabled={scanBusy} onClick={startScan}><ScanCodeIcon />{t("pairing.scan")}</Button>}
      {scanNote && <Alert tone="warning" live title={t(SCAN_NOTES[scanNote])}
        action={scanNote === "denied" && scanner ? <Button variant="secondary" size="sm" onClick={() => tell(() => scanner.openSettings())}>{t("pairing.scanSettings")}</Button> : undefined} />}
      {scanning && scanner && look !== "scanFirst" && <ScanOverlay onCancel={cancelScan} />}
      <p className="sr-only" role="status">{heard}</p>
      {/* The address, a disclosure under the code that opens its field (in the disclosure's panel) and closes it again: a
          DisclosureButton, as what it opens changes where the pairing goes (decided 2026-12-03: secondary options that change
          something); open by itself, and needed, where the code carries no usable address or its addresses did not reach the
          machine. */}
      <span className="pairing-address-head" hidden={!codeShown && !addressOpen}>
        <DisclosureButton className="pairing-address-toggle" open={addressOpen} controls={addressBodyId}
          onClick={() => { addressOpenedByUser.current = !addressOpen; if (!addressOpen) focusAddress.current = true; setAddressOpen(!addressOpen); }}>
          {t(addressRequired ? "pairing.addressToggleNeeded" : "pairing.addressToggle")}
        </DisclosureButton>
        <InfoTip label={t("pairing.addressWhenAbout")}>{t("pairing.addressWhen")}</InfoTip>
      </span>
      <DisclosurePanel id={addressBodyId} className="pairing-address-body" open={addressOpen} keepMounted>{addressInput}</DisclosurePanel>
      <p className="pairing-status" role="status" data-connected={(!busy && !!connected) || undefined}>{!busy && connected && <CheckIcon size={16} />}{status}</p>
      <div ref={alertBox} className="pairing-alert"><Fragment key={alert?.n}>{alertView()}</Fragment></div>
      {/* How to get a code, last: the quiet link (help, it changes nothing), the commands in its panel. */}
      <div className="pairing-how">
        <DisclosureLink className="pairing-how-toggle" open={how} controls={howId} onClick={() => setHow(!how)}>{t("pairing.howToggle")}</DisclosureLink>
        <DisclosurePanel id={howId} className="pairing-how-body" open={how}><ConnectorSteps /></DisclosurePanel>
      </div>
      {submitIn === undefined ? <div className="pairing-form-actions">{connect}</div> : submitIn && createPortal(connect, submitIn)}
    </form>
  );

  return <div className="pair-machine">{form}</div>;
}
