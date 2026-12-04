import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState, type ReactNode } from "react";
import { Button, DialogSurface, Viewfinder, type ViewfinderState } from "@sidevoice/ui/primitives";
import { ScanCodeIcon } from "@sidevoice/ui/icons";
import { PairMachine, SCAN_VARIANTS, type ScanVariant } from "./PairMachine";
import { PairingDialog } from "./PairingDialog";
import { ScanMascot } from "./ScanOverlay";
import { StandInCamera, previewScanner, sampleScanCode, type StandInOptions } from "./preview-scanner";
import { Wizard } from "../onboarding/Wizard";
import { OnboardingProvider } from "../onboarding/onboarding-context";
import { AppHost, SeededRoom, drawn } from "../../journeys/catalogue-kit";
import { BASE_FACTS } from "../../journeys/shots";
import { ONBOARDING_STORAGE_KEY, createOnboardingRepository, emptyOnboardingRecord } from "../../services/onboarding-state";
import { translator } from "../../i18n/translator";
import { forgetVariant, setVariant } from "../../lib/variants";

/* Scanning the pairing code with the phone app's camera (`host.codeScanner`: the mobile app's; a browser and the desktop app offer
 * none, and there the code is typed or pasted as before). The QR a machine shows holds the code as it prints it, so a scan
 * fills the field as a paste does: recognised (✓ under it), Connect takes the focus; a QR that is not a Sidevoice code is said
 * under the field; a camera not allowed or not there is a warning Alert, with Open system settings where the system said no;
 * typing the code is always there. The viewfinder is the module's (Primitives/Viewfinder): the camera behind the page, the
 * page see-through, a squircle window in the brand's berenjena, Cancel secondary.
 *
 * The camera here is a stand-in (preview-scanner.tsx): it shows a laptop with the code behind the see-through page and "reads"
 * the code after a moment. Press Scan in any specimen to see the real thing: the page goes see-through to the stand-in's scene,
 * then the code lands in the field.
 *
 * Where Scan sits is an open decision (VARIANTS `pairingScan`; the app shows `current` until one is picked): today's button
 * under the field, A in the field, B two ways, C scan first (the viewfinder in the card), D in the label row. */

const VARIANT_NOTES: Record<ScanVariant, string> = {
  current: "Default (least committal): a secondary Scan QR code under the field; the viewfinder on the whole screen.",
  inField: "A · In the field: an IconButton at the field's top end, like a search field's.",
  twoWays: "B · Two ways: Scan and Type the code, two equal secondary buttons; the field comes in with the second, or with a scan.",
  scanFirst: "C · Scan first (the PR's recommendation): the viewfinder in the card, its Scan the card's own (tonal: Connect is the one primary); Type the code under it; scanning, the card's window opens on the camera in a layer of its own at the card's place.",
  labelRow: "D · Label row: a quiet ghost Scan QR code at the end of the field's label.",
};

/** An app whose camera is the stand-in, told what to come to (one app per story: the page has one host). */
function WithCamera({ camera = {}, children }: { camera?: StandInOptions; children: ReactNode }) {
  const [members] = useState(() => ({ codeScanner: previewScanner(camera) }));
  return <AppHost members={members}>{children}</AppHost>;
}

/** The pairing screen as its dialog draws it, at a phone's width: Cancel (secondary) and Connect in its footer. */
function PairSurface({ id, variant, width = 360 }: { id: string; variant?: ScanVariant; width?: number }) {
  const t = translator();
  const [actions, setActions] = useState<HTMLElement | null>(null);
  return (
    <div className="catalogue-dialog-preview" style={{ width, padding: 12 }}>
      <DialogSurface titleId={`${id}-title`} title={t("noMachine.connect")}
        footer={<><Button variant="secondary">{t("hosts.cancel")}</Button><span ref={setActions} className="pairing-submit" /></>}>
        <PairMachine idPrefix={id} rows={2} submitIn={actions} scanVariant={variant} />
      </DialogSurface>
    </div>
  );
}

function Specimen({ name, note, children }: { name: string; note: string; children: ReactNode }) {
  return (
    <div style={{ display: "grid", gap: 6, alignContent: "start" }}>
      <p className="catalogue-label" style={{ margin: 0 }}>{name}</p>
      <span className="muted" style={{ fontSize: "var(--sv-font-xs)", maxWidth: 380 }}>{note}</span>
      {children}
    </div>
  );
}

/** A phone's screen with the stand-in camera's scene in it, for a picture of what is drawn over the camera. */
function Phone({ children, height = 640 }: { children: ReactNode; height?: number }) {
  return <div style={{ position: "relative", isolation: "isolate", overflow: "hidden", width: 320, height, borderRadius: 28, boxShadow: "0 0 0 6px #18181b" }}>
    <div style={{ position: "absolute", inset: 0, zIndex: -2 }}><StandInCamera value={sampleScanCode()} size={150} /></div>
    {children}
  </div>;
}

const meta = {
  title: "Product/Pairing/Scan a code",
  component: PairMachine,
  parameters: { catalogue: { width: 1240 } },
} satisfies Meta<typeof PairMachine>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Where Scan sits, every option side by side on the pairing screen at a phone's width, each with the stand-in camera: press its
 *  Scan. */
export const WhereScanSits: Story = {
  name: "Entry · where Scan sits (open decision)",
  render: () => (
    <WithCamera>
      <div className="catalogue-row" style={{ alignItems: "flex-start", gap: 24 }}>
        {SCAN_VARIANTS.map((variant) => (
          <Specimen key={variant} name={variant} note={VARIANT_NOTES[variant]}>
            <PairSurface id={`scan-where-${variant}`} variant={variant} />
          </Specimen>
        ))}
      </div>
    </WithCamera>
  ),
};

const PICTURES: { state: ViewfinderState; note: string }[] = [
  { state: "idle", note: "Idle: C's card at rest, the mascot in its lens. (On the screen the viewfinder opens scanning.)" },
  { state: "scanning", note: "Scanning: the corners breathe; the camera through the window, Cancel at the foot." },
  { state: "found", note: "Found: corners joined in mustard, a check. C's card shows it after a scan; the screen viewfinder closes as the scan ends (holding it a moment is a decision)." },
  { state: "error", note: "Error: the danger's ink, a warning. C's card after a QR that is not a code, or a camera refused; the words are the field's and the Alert's." },
];

/** What the pairing draws over the camera, as pictures: on the whole screen (every option but C), and in C's card. */
export const ViewfinderStates: Story = {
  name: "Viewfinder · idle, scanning, found, error",
  render: () => {
    const t = translator();
    return (
      <div style={{ display: "grid", gap: 32 }}>
        <div className="catalogue-row" style={{ alignItems: "flex-start", gap: 24 }}>
          {PICTURES.map(({ state, note }) => (
            <Specimen key={state} name={`screen · ${state}`} note={note}>
              <Phone>
                <Viewfinder picture surround="screen" state={state} title={t("pairing.scanTitle")} hint={t("pairing.scanHint")} mark={<ScanMascot />}
                  actions={<Button variant="secondary">{t("pairing.scanCancel")}</Button>} />
              </Phone>
            </Specimen>
          ))}
        </div>
        <div className="catalogue-row" style={{ alignItems: "flex-start", gap: 24 }}>
          {PICTURES.map(({ state, note }) => (
            <Specimen key={state} name={`card (C) · ${state}`} note={note}>
              <div style={{ width: 320 }}><ScanCardPicture state={state} /></div>
            </Specimen>
          ))}
        </div>
      </div>
    );
  },
};

/** C's card as a picture: scanning, the stand-in camera behind its window and the dialog's colour round it. */
function ScanCardPicture({ state }: { state: ViewfinderState }) {
  const t = translator();
  return <div style={{ position: "relative", isolation: "isolate", overflow: "hidden", padding: 16, borderRadius: 16, background: state === "scanning" ? undefined : "var(--sv-surface)", boxShadow: "0 0 0 1px var(--sv-hairline)" }}>
    {state === "scanning" && <div style={{ position: "absolute", inset: 0, zIndex: -2 }}><StandInCamera value={sampleScanCode()} size={92} /></div>}
    <Viewfinder picture surround="card" state={state} label={t("pairing.scanTitle")} hint={t("pairing.scanHint")} mark={<ScanMascot />}
      actions={state === "scanning" ? <Button variant="secondary">{t("pairing.scanCancel")}</Button> : <Button variant="tonal"><ScanCodeIcon />{t("pairing.scan")}</Button>} />
  </div>;
}

/** Presses Scan in the story's specimen, as the person would. */
const pressScan = async ({ canvasElement }: { canvasElement: HTMLElement }) => {
  await drawn(150);
  const scan = [...canvasElement.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent?.trim() === translator()("pairing.scan"));
  scan?.click();
  await drawn(900);
};

/** A scan read a Sidevoice code: it is in the field as a pasted one would be, recognised (✓, its machine and minutes left), and
 *  Connect has the focus. */
export const Found: Story = {
  name: "After a scan · a code",
  tags: ["!autodocs"],
  render: () => <WithCamera camera={{ after: 300 }}><PairSurface id="scan-found" /></WithCamera>,
  play: pressScan,
};

/** A scan read some other QR: said under the field at once, as a pasted one would be said on Connect; the field takes the focus. */
export const NotACode: Story = {
  name: "After a scan · not a Sidevoice code",
  tags: ["!autodocs"],
  render: () => <WithCamera camera={{ outcome: "other", after: 300 }}><PairSurface id="scan-other" /></WithCamera>,
  play: pressScan,
};

/** The camera not allowed: the system said no, so the viewfinder never opens; a warning Alert under the field with Open system
 *  settings (secondary, words alone). Typing the code still works. A camera still to be asked offers no settings. */
export const PermissionDenied: Story = {
  name: "Camera not allowed",
  tags: ["!autodocs"],
  render: () => <WithCamera camera={{ permission: "denied" }}><PairSurface id="scan-denied" /></WithCamera>,
  play: pressScan,
};

/** The camera not allowed yet: the person was asked and did not answer (or the system has not asked). Said with the way on — scan
 *  again to be asked — and no settings to open. */
export const NotAllowedYet: Story = {
  name: "Camera not allowed yet",
  tags: ["!autodocs"],
  render: () => <WithCamera camera={{ permission: "prompt" }}><PairSurface id="scan-ask" /></WithCamera>,
  play: pressScan,
};

/** A camera that failed (its scan rejected, or answered what a scan cannot): try again, or type the code. */
export const CameraFailed: Story = {
  name: "Camera failed",
  tags: ["!autodocs"],
  render: () => <WithCamera camera={{ outcome: "failed", after: 300 }}><PairSurface id="scan-failed" /></WithCamera>,
  play: pressScan,
};

/** No camera to scan with (a phone without one, a simulator): the same Alert's words for it, no settings to open. */
export const NoCamera: Story = {
  name: "No camera",
  tags: ["!autodocs"],
  render: () => <WithCamera camera={{ outcome: "unavailable", after: 300 }}><PairSurface id="scan-none" /></WithCamera>,
  play: pressScan,
};


/** The real pairing dialog on a phone (the whole screen), in an app with the stand-in camera: Scan QR code under the field,
 *  the viewfinder over the camera, the code in the field. On a page of its own (a modal would cover the docs). */
export const PhoneDialog: Story = {
  name: "Phone · the pairing dialog",
  tags: ["!autodocs"],
  globals: { viewport: { value: "mobile2", isRotated: false } },
  parameters: { layout: "fullscreen", catalogue: { width: 0 } },
  render: () => <WithCamera><SeededRoom facts={{ pairingOpen: true }}><PairingDialog /></SeededRoom></WithCamera>,
};

/** C, live, in the real pairing dialog on a phone: Scan opens the camera inside the card (the page see-through round it, the
 *  dialog's colour painted round the card, the rest of the dialog in place); Escape or Cancel ends it, Type the code brings the
 *  field; after a scan the card shows found or error. The variant is set for this story and forgotten after it. */
export const ScanFirstLive: Story = {
  name: "Scan first (C) · live, phone",
  tags: ["!autodocs"],
  globals: { viewport: { value: "mobile2", isRotated: false } },
  parameters: { layout: "fullscreen", catalogue: { width: 0 } },
  beforeEach: () => { setVariant("pairingScan", "scanFirst"); return () => forgetVariant("pairingScan"); },
  render: () => <WithCamera><SeededRoom facts={{ pairingOpen: true }}><PairingDialog /></SeededRoom></WithCamera>,
};

/** The first-run setup's pairing step on a phone, in an app with the stand-in camera. */
export const PhoneSetup: Story = {
  name: "Phone · the setup's pairing step",
  tags: ["!autodocs"],
  globals: { viewport: { value: "mobile2", isRotated: false } },
  parameters: { layout: "fullscreen", catalogue: { width: 0 } },
  render: () => <Setup />,
};

function Setup() {
  const [repository] = useState(() => {
    const memory = new Map([[ONBOARDING_STORAGE_KEY, JSON.stringify({ ...emptyOnboardingRecord(), basics_done: true, choice: "remote" })]]);
    return createOnboardingRepository({ getItem: (key) => memory.get(key) ?? null, setItem: (key, value) => void memory.set(key, value) });
  });
  return <WithCamera><SeededRoom facts={{ ...BASE_FACTS, pairings: [], callNode: null, machineLinks: {} }}>
    <OnboardingProvider repository={repository} startAt="W2r"><Wizard /></OnboardingProvider>
  </SeededRoom></WithCamera>;
}

/** A large screen with a camera (a tablet): the same dialog, a card in the middle; the viewfinder's window stays 288px at most in
 *  the middle of the screen. The desktop app and a browser offer no camera: there the screen is the typed code alone, as before
 *  (Product/Onboarding › Pair). */
export const Desktop: Story = {
  name: "Desktop size · with a camera",
  tags: ["!autodocs"],
  globals: { viewport: { value: "desktop", isRotated: false } },
  parameters: { layout: "fullscreen", catalogue: { width: 0 } },
  render: () => <WithCamera><SeededRoom facts={{ pairingOpen: true }}><PairingDialog /></SeededRoom></WithCamera>,
};

