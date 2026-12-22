import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState, type CSSProperties, type ReactNode } from "react";
import { Button } from "./Button";
import { QrCode } from "./QrCode";
import { Viewfinder, ViewfinderDialog, type ViewfinderState } from "./Viewfinder";
import { ScanCodeIcon } from "../icons/Icons";

/* What goes over a camera that scans a QR code: the camera is the host's, behind the page;
 * the viewfinder is the window to aim at — its corners a squircle's, the QR eyes' family — the brand's berenjena round it, what to
 * do in a line and Cancel (secondary, words alone). Its own palette in every theme. States: idle (still), scanning (the corners
 * breathe), found (they join, in mustard, a check in the middle), error (the danger's ink, a warning). On the whole screen
 * (ViewfinderDialog, a modal, the page see-through while it is open); nothing else is drawn by the window. Here as pictures over a
 * stand-in scene (a laptop showing a QR): the picture alone does nothing to the page. The words are the story's own. */

const CODE = "SV1.eyJ2IjoxLCJob3N0IjoiV29ya3N0YXRpb24iLCJ1cmxzIjpbImh0dHBzOi8vMTkyLjE2OC4xLjIwOjEwODI5Il19";
const STATES: { state: ViewfinderState; note: string; status?: string }[] = [
  { state: "idle", note: "Idle: at rest, the corners still." },
  { state: "scanning", note: "Scanning: the corners breathe (held still or reduced, they don't)." },
  { state: "found", note: "Found: the corners join, in mustard, a check in the middle.", status: "Code for “Workstation”" },
  { state: "error", note: "Error: the danger's ink, a warning in the middle.", status: "That's not a code this app reads." },
];

const SCENE: CSSProperties = { position: "absolute", inset: 0, zIndex: -2, display: "grid", placeItems: "center",
  background: "radial-gradient(ellipse at 50% 42%, #6b6f78 0, #34363c 58%, #1d1e22 100%)" };
const LAPTOP: CSSProperties = { padding: 14, borderRadius: 12, rotate: "-3deg", background: "linear-gradient(160deg, #2b2d33, #121317)", boxShadow: "0 0 0 2px #3c3f46, 0 24px 48px rgb(0 0 0 / 55%)" };

/** A stand-in camera: a laptop on a desk showing a QR, behind the picture. */
function Scene({ size = 132, at = "50% 46%" }: { size?: number; at?: string }) {
  return <div style={{ ...SCENE, placeItems: undefined }} aria-hidden>
    <div style={{ position: "absolute", left: at.split(" ")[0], top: at.split(" ")[1], translate: "-50% -50%" }}><div style={LAPTOP}><QrCode value={CODE} size={size} showValue={false} /></div></div>
  </div>;
}

/** A phone's screen, the picture inside it (its own stacking context: what the picture paints round itself stays in it). */
function Phone({ children, height = 600 }: { children: ReactNode; height?: number }) {
  return <div style={{ position: "relative", isolation: "isolate", overflow: "hidden", width: 300, height, borderRadius: 28, boxShadow: "0 0 0 6px #18181b" }}>{children}</div>;
}

function Specimen({ name, note, children }: { name: string; note: string; children: ReactNode }) {
  return <div style={{ display: "grid", gap: 6, alignContent: "start", width: 300 }}>
    <p className="catalogue-label" style={{ margin: 0 }}>{name}</p>
    <span className="muted" style={{ minHeight: "2lh", marginBottom: 6, fontSize: "var(--sv-font-xs)" }}>{note}</span>
    {children}
  </div>;
}

const meta = {
  title: "Primitives/Viewfinder",
  component: Viewfinder,
  args: { state: "scanning", title: "Scan the code", hint: "Point the camera at the QR code." },
  argTypes: { state: { control: "inline-radio", options: ["idle", "scanning", "found", "error"] } },
  parameters: { catalogue: { width: 0 } },
} satisfies Meta<typeof Viewfinder>;
export default meta;
type Story = StoryObj<typeof meta>;

/** On the whole screen: the title and its line at the top, the window, what came of it, Cancel at the foot. */
export const Screen: Story = {
  name: "Screen · states",
  render: () => (
    <div className="catalogue-row" style={{ alignItems: "flex-start", gap: "32px 24px", padding: 6 }}>
      {STATES.map(({ state, note, status }) => (
        <Specimen key={state} name={state} note={note}>
          <Phone><Scene />
            <Viewfinder state={state} title="Scan the code" hint="Point the camera at the QR code the machine shows." status={status}
              actions={<Button variant="secondary">Cancel</Button>} />
          </Phone>
        </Specimen>
      ))}
    </div>
  ),
};

/** One picture, its state from the controls. */
export const Playground: Story = {
  render: (args) => <div style={{ padding: 6 }}><Phone><Scene /><Viewfinder {...args} actions={<Button variant="secondary">Cancel</Button>} /></Phone></div>,
};

/** The real modal: Open it, and the page goes see-through (in a browser there is no camera behind it: the page's own ground
 *  shows); Cancel or Escape ends it. On a page of its own (a modal would cover the docs). */
export const Dialog: Story = {
  tags: ["!autodocs"],
  parameters: { catalogue: { width: 0 } },
  render: () => <OpenDialog />,
};

function OpenDialog() {
  const [open, setOpen] = useState(false);
  return <div style={{ padding: 16 }}>
    <Button variant="secondary" onClick={() => setOpen(true)}><ScanCodeIcon />Scan QR code</Button>
    {open && <ViewfinderDialog title="Scan the code" hint="Point the camera at the QR code the machine shows." onCancel={() => setOpen(false)}
      actions={<Button variant="secondary" autoFocus onClick={() => setOpen(false)}>Cancel</Button>} />}
  </div>;
}
