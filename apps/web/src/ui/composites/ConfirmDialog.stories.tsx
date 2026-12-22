import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState, type ReactNode } from "react";
import { Alert } from "../primitives/Alert";
import { Button } from "../primitives/Button";
import { ConfirmDialog, ConfirmSurface } from "./ConfirmDialog";
import { DeleteIcon, RestoreIcon, StopIcon, UnlinkIcon, WarningIcon } from "../icons/Icons";

/* ConfirmDialog: the question before every destructive action, in a modal (operator, 2026-11-30: never a line under the
 * row). Built on Dialog: the question with its object as the title, what follows in a line or two, Cancel (secondary,
 * first, focused as it opens) and the action in danger led by its icon — Unlink, Delete, Stop, Restore — named as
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
    const machine = "NUC", device = "Pixel 8", agent = "Claude Code", provider = "OpenAI", model = "whisper-small", size = "466 MB";
    return <div className="catalogue-stack" style={{ display: "grid", gap: 24, gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 420px), 1fr))" }}>
      <Specimen name="Settings › Machines · Forget a machine">
        <ConfirmSurface title={`Forget ${machine}?`} confirm={"Yes, forget"} icon={<UnlinkIcon />} onConfirm={noop} onCancel={noop}>
          <p>{`Unpairs this device from ${machine}: its conversations and calls stop here until you pair it again with a new code.`}</p>
        </ConfirmSurface>
      </Specimen>
      <Specimen name="… the machine offline">
        <ConfirmSurface title={`Forget ${machine}?`} confirm={"Yes, forget"} icon={<UnlinkIcon />} onConfirm={noop} onCancel={noop}>
          <p>{`Unpairs this device from ${machine}: its conversations and calls stop here until you pair it again with a new code.`}</p>
          <p className="muted">{`${machine} is offline: it will be told when it’s back.`}</p>
        </ConfirmSurface>
      </Specimen>
      <Specimen name="Settings › Machines · Revoke a device">
        <ConfirmSurface title={`Revoke ${device}?`} confirm={`Revoke ${device}`} icon={<UnlinkIcon />} onConfirm={noop} onCancel={noop}>
          <p>{"It will need a new pairing code."}</p>
        </ConfirmSurface>
      </Specimen>
      <Specimen name="This device · Stop the service (calls may be on)">
        <ConfirmSurface title={"Stop the service on this computer?"} confirm={"Stop"} icon={<StopIcon />} onConfirm={noop} onCancel={noop}>
          <p>{"Active calls will end."}</p>
        </ConfirmSurface>
      </Specimen>
      <Specimen name="A machine's agents · Disconnect an agent">
        <ConfirmSurface title={`Disconnect ${agent}?`} confirm={`Remove from ${agent}`} icon={<UnlinkIcon />} onConfirm={noop} onCancel={noop}>
          <p>{`This removes Sidevoice from ${agent}'s MCP servers on this machine. New ${agent} conversations won't have the voice tools until you connect it again. Nothing else in ${agent} changes.`}</p>
        </ConfirmSurface>
      </Specimen>
      <Specimen name="Settings › Providers · Disconnect a provider (in use)">
        <ConfirmSurface title={`Disconnect ${provider}?`} confirm={"Disconnect"} icon={<UnlinkIcon />} onConfirm={noop} onCancel={noop}>
          <p style={{ display: "flex", alignItems: "flex-start", gap: "var(--sv-space-1-5)" }}><span style={{ flex: "none", marginTop: 3, color: "var(--sv-warning)" }}><WarningIcon size={16} /></span>{`${"Transcription and Voice"} use ${provider} and will stop working until you connect a key again or choose another source.`}</p>
          <p>{`Sidevoice will forget the key ending in ${"7f3a"}. To use ${provider} again, you'll need to paste a key.`}</p>
          <p className="muted">{`The key itself still works at ${provider}: revoke it there if you no longer need it.`}</p>
        </ConfirmSurface>
      </Specimen>
      <Specimen name="Settings › Advanced · Delete a model">
        <ConfirmSurface title={`Delete ${model} from this device and free ${size}?`} confirm={"Delete"} icon={<DeleteIcon />} onConfirm={noop} onCancel={noop}>
          <p>{"It downloads again if you choose it."}</p>
        </ConfirmSurface>
      </Specimen>
      <Specimen name="Settings › Advanced · Remove all not in use">
        <ConfirmSurface title={`Delete ${3} models not in use and free ${"1.2 GB"}?`} confirm={`Delete ${3} models`} icon={<DeleteIcon />} onConfirm={noop} onCancel={noop}>
          <p>{"Each downloads again if you choose it."}</p>
        </ConfirmSurface>
      </Specimen>
      <Specimen name="Settings › Advanced · Delete unused models, turned on with some past it">
        <ConfirmSurface title={"Delete unused models now?"} confirm={"Delete and turn on"} icon={<DeleteIcon />} onConfirm={noop} onCancel={noop}>
          <p>{`This deletes ${2} models now and frees ${"614 MB"}. After that, it happens on its own.`}</p>
        </ConfirmSurface>
      </Specimen>
      <Specimen name="Settings › Advanced · Reset all settings (new: asked first)">
        <ConfirmSurface title={"Reset all settings on this device?"} confirm={"Reset"} icon={<RestoreIcon />} onConfirm={noop} onCancel={noop}>
          <p>{"The interface language and the voice settings go back to their defaults. Pairings, downloaded models and provider keys stay."}</p>
        </ConfirmSurface>
      </Specimen>
      <Specimen name="Danger zone · Delete all Sidevoice data">
        <ConfirmSurface title={"Delete all Sidevoice data?"} confirm={"Delete all Sidevoice data"} icon={<DeleteIcon />} cancelLabel={"Cancel"} onConfirm={noop} onCancel={noop}>
          <p>{"This uninstalls the Sidevoice service and deletes this app’s data, models and provider keys, then Sidevoice restarts at setup; the app itself stays."}</p>
          <p className="muted">{"Only Sidevoice’s own data on this device is removed; nothing else is touched."}</p>
        </ConfirmSurface>
      </Specimen>
      <Specimen name="Danger zone · Uninstall Sidevoice">
        <ConfirmSurface title={"Uninstall Sidevoice?"} confirm={"Uninstall Sidevoice"} icon={<DeleteIcon />} cancelLabel={"Cancel"} onConfirm={noop} onCancel={noop}>
          <p>{"This deletes all Sidevoice data, then Sidevoice quits and moves itself to the Trash."}</p>
          <p className="muted">{"Only Sidevoice’s own data on this device is removed; nothing else is touched."}</p>
        </ConfirmSurface>
      </Specimen>
    </div>;
  },
};

/** Its states: at rest; the action under way (it spins, Cancel waits, the footer says what it is doing, no close); the
 *  action unavailable for now (in a call), in sight and disabled; a failure said inside, the question still open. */
export const States: Story = {
  render: () => {
    const provider = "OpenAI";
    const body = <><p>{`Sidevoice will forget the key ending in ${"7f3a"}. To use ${provider} again, you'll need to paste a key.`}</p><p className="muted">{`The key itself still works at ${provider}: revoke it there if you no longer need it.`}</p></>;
    const common = { title: `Disconnect ${provider}?`, confirm: "Disconnect", icon: <UnlinkIcon />, onConfirm: noop, onCancel: noop };
    return <div className="catalogue-stack" style={{ display: "grid", gap: 24, gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 420px), 1fr))" }}>
      <Specimen name="At rest">
        <ConfirmSurface {...common} status={"Disconnecting…"}>{body}</ConfirmSurface>
      </Specimen>
      <Specimen name="Under way (busy)">
        <ConfirmSurface {...common} busy status={"Disconnecting…"}>{body}</ConfirmSurface>
      </Specimen>
      <Specimen name="Unavailable for now (confirmDisabled)">
        <ConfirmSurface title={"Delete all Sidevoice data?"} confirm={"Delete all Sidevoice data"} icon={<DeleteIcon />} cancelLabel={"Cancel"} confirmDisabled onConfirm={noop} onCancel={noop}>
          <p>{"This uninstalls the Sidevoice service and deletes this app’s data, models and provider keys, then Sidevoice restarts at setup; the app itself stays."}</p>
          <p role="alert">{"End the current call before deleting data."}</p>
        </ConfirmSurface>
      </Specimen>
      <Specimen name="Failed (said inside, still open)">
        <ConfirmSurface {...common} status={"Disconnecting…"}>
          {body}
          <Alert tone="danger" live failure={{ text: `Couldn't disconnect ${provider}.` }} />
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
    <ConfirmDialog open={open} title={title} confirm={confirm} icon={icon} busy={busy} status={"Working…"}
      onCancel={() => setOpen(false)} onConfirm={() => { setBusy(true); setTimeout(() => { setBusy(false); setOpen(false); }, 900); }}>{children}</ConfirmDialog>
  </>;
}

export const Modal: Story = {
  render: () => {
    return <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
      <Opener label={`Forget ${"NUC"}`} icon={<UnlinkIcon />} title={`Forget ${"NUC"}?`} confirm={"Yes, forget"}>
        <p>{`Unpairs this device from ${"NUC"}: its conversations and calls stop here until you pair it again with a new code.`}</p>
      </Opener>
      <Opener label={`Delete ${"whisper-small"} from this device`} icon={<DeleteIcon />} title={`Delete ${"whisper-small"} from this device and free ${"466 MB"}?`} confirm={"Delete"}>
        <p>{"It downloads again if you choose it."}</p>
      </Opener>
      <Opener label={"Stop"} icon={<StopIcon />} title={"Stop the service on this computer?"} confirm={"Stop"}>
        <p>{"Active calls will end."}</p>
      </Opener>
      <Opener label={"Reset"} icon={<RestoreIcon />} title={"Reset all settings on this device?"} confirm={"Reset"}>
        <p>{"The interface language and the voice settings go back to their defaults. Pairings, downloaded models and provider keys stay."}</p>
      </Opener>
    </div>;
  },
};

/** Open as the page loads, over a busy page, to look at the scrim and its blur (Motion › Still: none, denser) and the
 *  card's way in. Only on its own page (not in the docs, where it would cover them). */
export const OpenOverThePage: Story = {
  tags: ["!autodocs"],
  render: () => {
    const [open, setOpen] = useState(true);
    return <div style={{ display: "grid", gap: 12 }}>
      <Button variant="secondary" size="sm" style={{ justifySelf: "start" }} onClick={() => setOpen(true)}>{`Revoke ${"Pixel 8"}`}</Button>
      {Array.from({ length: 8 }, (_, index) => <p key={index} className="muted" style={{ margin: 0 }}>{`Unpairs this device from ${"NUC"}: its conversations and calls stop here until you pair it again with a new code.`}</p>)}
      <ConfirmDialog open={open} title={`Revoke ${"Pixel 8"}?`} confirm={`Revoke ${"Pixel 8"}`}
        icon={<UnlinkIcon />} onCancel={() => setOpen(false)} onConfirm={() => setOpen(false)}>
        <p>{"It will need a new pairing code."}</p>
      </ConfirmDialog>
    </div>;
  },
};

/** At a phone's size (under 600px), open over the page. Open (R2 §19, for the human): today every dialog there is the whole
 *  screen, this question too; the option, beside it, is a compact card centred over the page (as wide as the screen less
 *  16px each side, as tall as what it says), so the row it is about stays in sight around it. Catalogue only: the option is
 *  a class of the catalogue's own stylesheet (.storybook/catalogue.css), nothing ships. */
function OnAPhone({ card }: { card: boolean }) {
  const [open, setOpen] = useState(true);
  return <div style={{ display: "grid", gap: 12, padding: 16 }}>
    <Button variant="secondary" size="sm" style={{ justifySelf: "start" }} onClick={() => setOpen(true)}><UnlinkIcon />{`Forget ${"NUC"}`}</Button>
    {Array.from({ length: 10 }, (_, index) => <p key={index} className="muted" style={{ margin: 0 }}>{`Unpairs this device from ${"NUC"}: its conversations and calls stop here until you pair it again with a new code.`}</p>)}
    <ConfirmDialog open={open} className={card ? "confirm-option-card" : undefined} title={`Forget ${"NUC"}?`} confirm={"Yes, forget"}
      icon={<UnlinkIcon />} onCancel={() => setOpen(false)} onConfirm={() => setOpen(false)}>
      <p>{`Unpairs this device from ${"NUC"}: its conversations and calls stop here until you pair it again with a new code.`}</p>
    </ConfirmDialog>
  </div>;
}

export const PhoneWholeScreen: Story = {
  name: "Phone · the whole screen (today)",
  tags: ["!autodocs"],
  globals: { viewport: { value: "mobile2", isRotated: false } },
  parameters: { layout: "fullscreen", catalogue: { width: 0 } },
  render: () => <OnAPhone card={false} />,
};

export const PhoneCompactCard: Story = {
  name: "Phone · a compact card (option, open)",
  tags: ["!autodocs"],
  globals: { viewport: { value: "mobile2", isRotated: false } },
  parameters: { layout: "fullscreen", catalogue: { width: 0 } },
  render: () => <OnAPhone card />,
};
