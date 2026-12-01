import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState, type ReactNode } from "react";
import { Alert } from "../primitives/Alert";
import { Button } from "../primitives/Button";
import { ConfirmDialog, ConfirmSurface } from "./ConfirmDialog";
import { DeleteIcon, RestoreIcon, StopIcon, UnlinkIcon, WarningIcon } from "../icons/Icons";
import { translator } from "../../i18n/translator";

/* ConfirmDialog: the question before every destructive action, in a modal (operator, 2026-11-30: never a line under the
 * row). Built on Dialog: the question with its object as the title, what follows in a line or two, Cancel (ghost
 * neutral, first, focused as it opens) and the action in danger led by its icon — Unlink, Delete, Stop, Restore — named as
 * where it started. Escape, the scrim and Cancel call it off; focus goes back to what opened it. Read out as an alert
 * dialog. The scrim blurs the page 2px in the light theme; with Motion › Still there is no blur, the scrim denser.
 * In, it rises and fades (220ms); out, it shrinks a little and fades (150ms); reduced motion, a fade only.
 * Every specimen here is the product's own question, in its words (the Language switch applies). */

const noop = () => {};

const meta = {
  title: "Composites/ConfirmDialog",
  component: ConfirmDialog,
  args: { open: false, title: "Forget NUC?", confirm: "Yes, forget", icon: <UnlinkIcon />, children: <p>Unpairs this device from NUC.</p>, onConfirm: noop, onCancel: noop },
  argTypes: { icon: { control: false }, children: { control: false }, onConfirm: { control: false }, onCancel: { control: false } },
} satisfies Meta<typeof ConfirmDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

function Specimen({ name, children }: { name: string; children: ReactNode }) {
  return <div style={{ display: "grid", gap: 6 }}>
    <p className="catalogue-label" style={{ margin: 0 }}>{name}</p>
    <div className="catalogue-dialog-preview" style={{ maxWidth: 488 }}>{children}</div>
  </div>;
}

/** Every destructive action the product asks about, as its question draws it: the title, what follows, the action. */
export const EveryQuestion: Story = {
  render: () => {
    const t = translator();
    const machine = "NUC", device = "Pixel 8", agent = "Claude Code", provider = "OpenAI", model = "whisper-small", size = "466 MB";
    return <div className="catalogue-stack" style={{ display: "grid", gap: 24, gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 420px), 1fr))" }}>
      <Specimen name="Settings › Machines · Forget a machine">
        <ConfirmSurface title={t("hosts.forgetTitle", { machine })} confirm={t("hosts.forgetConfirm")} icon={<UnlinkIcon />} onConfirm={noop} onCancel={noop}>
          <p>{t("hosts.forgetHint", { machine })}</p>
        </ConfirmSurface>
      </Specimen>
      <Specimen name="… the machine offline">
        <ConfirmSurface title={t("hosts.forgetTitle", { machine })} confirm={t("hosts.forgetConfirm")} icon={<UnlinkIcon />} onConfirm={noop} onCancel={noop}>
          <p>{t("hosts.forgetHint", { machine })}</p>
          <p className="muted">{t("hosts.forgetOffline", { machine })}</p>
        </ConfirmSurface>
      </Specimen>
      <Specimen name="Settings › Machines · Revoke a device">
        <ConfirmSurface title={t("hosts.devices.revokeTitle", { device })} confirm={t("hosts.devices.revoke", { device })} icon={<UnlinkIcon />} onConfirm={noop} onCancel={noop}>
          <p>{t("hosts.devices.revokeConsequence")}</p>
        </ConfirmSurface>
      </Specimen>
      <Specimen name="This device · Stop the service (calls may be on)">
        <ConfirmSurface title={t("hosts.stopTitle")} confirm={t("hosts.stop")} icon={<StopIcon />} onConfirm={noop} onCancel={noop}>
          <p>{t("hosts.stopCallsEnd")}</p>
        </ConfirmSurface>
      </Specimen>
      <Specimen name="A machine's agents · Disconnect an agent">
        <ConfirmSurface title={t("agents.disconnectTitle", { agent })} confirm={t("agents.disconnectYes", { agent })} icon={<UnlinkIcon />} onConfirm={noop} onCancel={noop}>
          <p>{t("agents.disconnectConfirm", { agent })}</p>
        </ConfirmSurface>
      </Specimen>
      <Specimen name="Settings › Providers · Disconnect a provider (in use)">
        <ConfirmSurface title={t("keys.disconnectTitle", { provider })} confirm={t("keys.disconnect")} icon={<UnlinkIcon />} onConfirm={noop} onCancel={noop}>
          <p className="provider-disconnect-in-use"><WarningIcon size={16} />{t("keys.disconnectInUse.many", { uses: "Transcription and Voice", provider })}</p>
          <p>{t("keys.disconnectForget", { last4: "7f3a", provider })}</p>
          <p className="muted">{t("keys.disconnectRevoke", { provider })}</p>
        </ConfirmSurface>
      </Specimen>
      <Specimen name="Settings › Advanced · Delete a model">
        <ConfirmSurface title={t("settings.advanced.deleteConfirm", { model, size })} confirm={t("settings.advanced.delete")} icon={<DeleteIcon />} onConfirm={noop} onCancel={noop}>
          <p>{t("settings.advanced.deleteAgain")}</p>
        </ConfirmSurface>
      </Specimen>
      <Specimen name="Settings › Advanced · Remove all not in use">
        <ConfirmSurface title={t("settings.advanced.deleteAllTitle", { count: 3, size: "1.2 GB" })} confirm={t("settings.advanced.deleteAllYes", { count: 3 })} icon={<DeleteIcon />} onConfirm={noop} onCancel={noop}>
          <p>{t("settings.advanced.deleteAllAgain")}</p>
        </ConfirmSurface>
      </Specimen>
      <Specimen name="Settings › Advanced · Delete unused models, turned on with some past it">
        <ConfirmSurface title={t("settings.advanced.deleteUnusedTitle")} confirm={t("settings.advanced.deleteUnusedYes")} icon={<DeleteIcon />} onConfirm={noop} onCancel={noop}>
          <p>{t("settings.advanced.deleteUnusedNow", { count: 2, size: "614 MB" })}</p>
        </ConfirmSurface>
      </Specimen>
      <Specimen name="Settings › Advanced · Reset all settings (new: asked first)">
        <ConfirmSurface title={t("settings.general.resetTitle")} confirm={t("settings.general.resetShort")} icon={<RestoreIcon />} onConfirm={noop} onCancel={noop}>
          <p>{t("settings.general.resetConsequence")}</p>
        </ConfirmSurface>
      </Specimen>
      <Specimen name="Danger zone · Delete all Sidevoice data">
        <ConfirmSurface title={t("data.confirmTitle")} confirm={t("data.action")} icon={<DeleteIcon />} cancelLabel={t("data.cancel")} onConfirm={noop} onCancel={noop}>
          <p>{t("data.confirmWhat")}</p>
          <p className="muted">{t("data.confirmLimits")}</p>
        </ConfirmSurface>
      </Specimen>
      <Specimen name="Danger zone · Uninstall Sidevoice">
        <ConfirmSurface title={t("data.uninstall.confirmTitle")} confirm={t("data.uninstall.action")} icon={<DeleteIcon />} cancelLabel={t("data.cancel")} onConfirm={noop} onCancel={noop}>
          <p>{t("data.uninstall.confirmWhat")}</p>
          <p className="muted">{t("data.confirmLimits")}</p>
        </ConfirmSurface>
      </Specimen>
    </div>;
  },
};

/** Its states: at rest; the action under way (it spins, Cancel waits, the footer says what it is doing, no close); the
 *  action unavailable for now (in a call), in sight and disabled; a failure said inside, the question still open. */
export const States: Story = {
  render: () => {
    const t = translator();
    const provider = "OpenAI";
    const body = <><p>{t("keys.disconnectForget", { last4: "7f3a", provider })}</p><p className="muted">{t("keys.disconnectRevoke", { provider })}</p></>;
    const common = { title: t("keys.disconnectTitle", { provider }), confirm: t("keys.disconnect"), icon: <UnlinkIcon />, onConfirm: noop, onCancel: noop };
    return <div className="catalogue-stack" style={{ display: "grid", gap: 24, gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 420px), 1fr))" }}>
      <Specimen name="At rest">
        <ConfirmSurface {...common} status={t("keys.disconnecting")}>{body}</ConfirmSurface>
      </Specimen>
      <Specimen name="Under way (busy)">
        <ConfirmSurface {...common} busy status={t("keys.disconnecting")}>{body}</ConfirmSurface>
      </Specimen>
      <Specimen name="Unavailable for now (confirmDisabled)">
        <ConfirmSurface title={t("data.confirmTitle")} confirm={t("data.action")} icon={<DeleteIcon />} cancelLabel={t("data.cancel")} confirmDisabled onConfirm={noop} onCancel={noop}>
          <p>{t("data.confirmWhat")}</p>
          <p role="alert">{t("data.endCall")}</p>
        </ConfirmSurface>
      </Specimen>
      <Specimen name="Failed (said inside, still open)">
        <ConfirmSurface {...common} status={t("keys.disconnecting")}>
          {body}
          <Alert tone="danger" live failure={{ text: t("keys.disconnectFailed", { provider }) }} />
        </ConfirmSurface>
      </Specimen>
    </div>;
  },
};

/** The real modal: press one to open its question over the page (scrim, blur, motion), Tab stays inside it, Escape, the
 *  scrim or Cancel call it off and the focus comes back to the button; the action spins a moment, then it closes. */
function Opener({ label, icon, title, confirm, children }: { label: string; icon: ReactNode; title: string; confirm: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  return <>
    <Button variant="ghost" tone="danger" size="sm" aria-haspopup="dialog" onClick={() => setOpen(true)}>{icon}{label}</Button>
    <ConfirmDialog open={open} title={title} confirm={confirm} icon={icon} busy={busy} status={translator()("ui.loading")}
      onCancel={() => setOpen(false)} onConfirm={() => { setBusy(true); setTimeout(() => { setBusy(false); setOpen(false); }, 900); }}>{children}</ConfirmDialog>
  </>;
}

export const Modal: Story = {
  render: () => {
    const t = translator();
    return <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
      <Opener label={t("hosts.forget", { machine: "NUC" })} icon={<UnlinkIcon />} title={t("hosts.forgetTitle", { machine: "NUC" })} confirm={t("hosts.forgetConfirm")}>
        <p>{t("hosts.forgetHint", { machine: "NUC" })}</p>
      </Opener>
      <Opener label={t("settings.advanced.deleteNamed", { model: "whisper-small" })} icon={<DeleteIcon />} title={t("settings.advanced.deleteConfirm", { model: "whisper-small", size: "466 MB" })} confirm={t("settings.advanced.delete")}>
        <p>{t("settings.advanced.deleteAgain")}</p>
      </Opener>
      <Opener label={t("hosts.stop")} icon={<StopIcon />} title={t("hosts.stopTitle")} confirm={t("hosts.stop")}>
        <p>{t("hosts.stopCallsEnd")}</p>
      </Opener>
      <Opener label={t("settings.general.resetShort")} icon={<RestoreIcon />} title={t("settings.general.resetTitle")} confirm={t("settings.general.resetShort")}>
        <p>{t("settings.general.resetConsequence")}</p>
      </Opener>
    </div>;
  },
};

/** Open as the page loads, over a busy page, to look at the scrim and its blur (Motion › Still: none, denser) and the
 *  card's way in. Only on its own page (not in the docs, where it would cover them). */
export const OpenOverThePage: Story = {
  tags: ["!autodocs"],
  render: () => {
    const t = translator();
    const [open, setOpen] = useState(true);
    return <div style={{ display: "grid", gap: 12 }}>
      <Button variant="secondary" size="sm" style={{ justifySelf: "start" }} onClick={() => setOpen(true)}>{t("hosts.devices.revoke", { device: "Pixel 8" })}</Button>
      {Array.from({ length: 8 }, (_, index) => <p key={index} className="muted" style={{ margin: 0 }}>{t("hosts.forgetHint", { machine: "NUC" })}</p>)}
      <ConfirmDialog open={open} title={t("hosts.devices.revokeTitle", { device: "Pixel 8" })} confirm={t("hosts.devices.revoke", { device: "Pixel 8" })}
        icon={<UnlinkIcon />} onCancel={() => setOpen(false)} onConfirm={() => setOpen(false)}>
        <p>{t("hosts.devices.revokeConsequence")}</p>
      </ConfirmDialog>
    </div>;
  },
};
