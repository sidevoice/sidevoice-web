import { lazy, Suspense, useEffect, useId, useRef, useState } from "react";
import { Alert } from "../../components/ui/Alert";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { useVariant } from "../../lib/variants";
import { translator } from "../../i18n/translator";
import type { LocalPairingCode } from "../../host/types";

// The QR library is loaded when a code is first shown, not with the settings screen.
const PairingQr = lazy(() => import("./pairing-qr").then((m) => ({ default: m.PairingQr })));

/** Where the pairing code is shown (operator to pick; web#650): a pop-up, inline in the settings screen, or a full screen. */
export const PAIR_DEVICE_VARIANTS = ["inline", "dialog", "fullscreen"] as const;
export type PairDeviceVariant = (typeof PAIR_DEVICE_VARIANTS)[number];

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

type Issued = { code: string; expiresAt: number };

/** "Pair a new device", only on This device: a one-time code (the app's own, the machine's local route), its QR, the time
 *  left, and a new code once it has run out. `joined` is a device that appeared while the code was live. */
export function PairNewDevice({ issue, joined, onLive }: { issue: () => Promise<LocalPairingCode>; joined: string | null; onLive: (live: boolean) => void }) {
  const t = translator();
  const variant = useVariant<PairDeviceVariant>("pairDevice", PAIR_DEVICE_VARIANTS);
  const [open, setOpen] = useState(false);
  const [issued, setIssued] = useState<Issued | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const run = useRef(0);
  const titleId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);

  const left = issued ? Math.max(0, Math.ceil((issued.expiresAt - now) / 1000)) : 0;
  const expired = !!issued && left === 0;
  const live = open && !!issued && !expired && !joined;
  useEffect(() => { onLive(live); }, [live]);
  useEffect(() => () => onLive(false), []);
  useEffect(() => {
    if (!issued || expired) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [issued, expired]);

  async function make() {
    const mine = ++run.current;
    const at = Date.now();
    setBusy(true);setFailed(false);setCopied(false);setIssued(null);
    try {
      const next = await issue();
      if (run.current !== mine) return;
      setNow(Date.now());setIssued({ code: next.code, expiresAt: at + next.expires_in * 1000 });
    } catch { if (run.current === mine) setFailed(true); }
    finally { if (run.current === mine) setBusy(false); }
  }
  function start() { setOpen(true);void make(); }
  function close() {
    run.current++;setOpen(false);setIssued(null);setFailed(false);setBusy(false);
    if (variant === "inline") requestAnimationFrame(() => openerRef.current?.focus());
  }
  useEffect(() => { if (open && variant === "inline") headingRef.current?.focus(); }, [open, variant]);
  async function copy() {
    try { await navigator.clipboard.writeText(issued!.code);setCopied(true); } catch { setCopied(false); }
  }

  const body = (
    <div className="pair-new" data-variant={variant}>
      {issued && !joined && !expired && <p className="muted">{t("hosts.devices.scanOrType")}</p>}
      {busy && <p className="muted" role="status">{t("hosts.working")}</p>}
      {failed && !busy && <Alert tone="danger" live title={t("hosts.devices.codeFailed")} action={<Button size="sm" onClick={() => void make()}>{t("hosts.retry")}</Button>} />}
      {joined && <Alert tone="positive" live title={t("hosts.devices.devicePaired", { device: joined })} />}
      {issued && !joined && !expired && <>
        <Suspense fallback={null}><PairingQr code={issued.code} className="pair-new-qr" /></Suspense>
        <div className="pair-new-code">
          <output className="issued-pairing-code" aria-label={t("hosts.devices.codeSelect")}>{issued.code}</output>
          <Button size="sm" variant="secondary" onClick={() => void copy()}>{copied ? t("hosts.devices.codeCopied") : t("hosts.devices.copyCode")}</Button>
        </div>
        <p className="muted pair-new-left" role="timer" aria-live="off">{t("hosts.devices.codeExpiresIn", { time: clock(left) })}</p>
      </>}
      {expired && !joined && <p className="muted" role="status">{t("hosts.devices.codeExpired")}</p>}
      {(expired || joined) && <Button variant="secondary" size="sm" disabled={busy} onClick={() => void make()}>{t("hosts.devices.newCode")}</Button>}
    </div>
  );

  return (
    <>
      {!(open && variant === "inline") && <Button ref={openerRef} size="sm" variant="secondary" onClick={start}>{t("hosts.devices.pairNew")}</Button>}
      {variant === "inline" && open && <section className="pair-another-device" aria-labelledby={titleId}>
        <div className="pair-new-head">
          <h4 id={titleId} ref={headingRef} tabIndex={-1}>{t("hosts.devices.pairNew")}</h4>
          <Button size="sm" variant="ghost" tone="neutral" onClick={close}>{t("hosts.devices.done")}</Button>
        </div>
        {body}
      </section>}
      {variant !== "inline" && <Dialog open={open} layout={variant === "fullscreen" ? "page" : "dialog"} size="sm" titleId={titleId} title={t("hosts.devices.pairNew")}
        onClose={close} closeLabel={t("hosts.devices.close")} footer={<Button variant="primary" onClick={close}>{t("hosts.devices.done")}</Button>}>
        {body}
      </Dialog>}
    </>
  );
}
