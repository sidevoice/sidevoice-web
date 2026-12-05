import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";
import { QrCode } from "./QrCode";
import { Card } from "./Card";

/* A text as a QR code, for a phone's camera, with the text under it to copy (its Snippet), so it is usable without scanning.
 * One look, the operator's (closed 2026-12-02, T54), nothing to choose: error correction Q, the modules rounded, the eyes a
 * squircle frame (a pill until 2026-12-03) round a sound pupil, all of it berenjena on a white tile in every theme; the
 * brand's tile in the centre as large as Q affords, in a smooth white ring two modules wide nested round its corners; six
 * modules of quiet zone, the tile's corners nested round what sits in each. Every other way to draw it is the catalogue's
 * Editor, and the eyes' shapes side by side in Eye shapes (Lab/QrCode, src/design-system/QrCodeEditor.stories.tsx); none of
 * it is in the app. The words in the in-context cards are the story's own. */

/** A pairing code as `npx sidevoice pair-device` prints it: `SV1.` and the payload, base64url. Its length follows the
 *  addresses the machine gives: one makes some 250 characters, three some 320, four with a tailnet name some 390. */
function pairingCode(host: string, addresses: number) {
  const urls = ["https://192.168.1.20:10829", "https://100.64.0.9:10829", "http://127.0.0.1:10829", "https://workstation.tailnet-1234.ts.net:10829"].slice(0, addresses);
  const payload = { v: 1, fp: "Q2v7nW1xYk8pRz3sTb6uHc0dLf5gJm9aEo4iXq2yVwN", host, urls, secret: "c2VjcmV0LW9uZS10aW1lLXBhaXJpbmctc2VjcmV0", exp: 1764590000 };
  return "SV1." + btoa(JSON.stringify(payload)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
const CODE = pairingCode("Workstation", 3);
const CODES = [pairingCode("MacBook", 1), CODE, pairingCode("Workstation", 4)];

const meta = {
  title: "Primitives/QrCode",
  component: QrCode,
  args: { value: CODE, size: 192, copyLabel: "Copy code" },
  argTypes: { size: { control: { type: "range", min: 96, max: 320, step: 8 } } },
  // Room above the copy button for its Copied tooltip.
  decorators: [(Story) => <div style={{ paddingBlock: 40 }}><Story /></div>],
} satisfies Meta<typeof QrCode>;
export default meta;
type Story = StoryObj<typeof meta>;

/** As wide as a dialog's column: the text under the tile wraps in it. */
const column: Decorator = (Story) => <div style={{ maxWidth: 420 }}><Story /></div>;

/** A pairing code, its text under it with Copy code. */
export const WithCodeText: Story = { name: "With the code as text", decorators: [column] };

/** A section of Final: its words, then what it shows. */
function Section({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return <section style={{ display: "grid", gap: 10 }}>
    <p className="catalogue-label" style={{ margin: 0 }}>{title}</p>
    <span className="muted" style={{ fontSize: "var(--sv-font-xs)", maxWidth: 760 }}>{note}</span>
    {children}
  </section>;
}

/** One QR with its caption under it. */
function Figure({ caption, children }: { caption: string; children: ReactNode }) {
  return <figure style={{ margin: 0, display: "grid", gap: 8, justifyItems: "center", alignContent: "start" }}>
    {children}
    <figcaption className="muted" style={{ fontSize: "var(--sv-font-xs)", textAlign: "center" }}>{caption}</figcaption>
  </figure>;
}

/** A machine giving a phone its pairing code, as the connector does in a terminal (the code, its QR, how long it lasts). */
function PairAPhone({ value }: { value: string }) {
  return <Card style={{ display: "grid", gap: 12 }}>
    <strong>Pair a phone</strong>
    <p style={{ margin: 0 }}>Scan this with the Sidevoice app on your phone, or paste the code there.</p>
    <QrCode value={value} label="Pairing code for Workstation, as a QR code" copyLabel="Copy code" />
    <p style={{ margin: 0, color: "var(--sv-text-muted)", fontSize: "var(--sv-font-sm)" }}>Expires in 10 minutes. Share it only with the device you are pairing.</p>
  </Card>;
}

/** The product's QR (T54), every way it shows: sizes, the dark theme, in context, narrow, too long. The pairing dialog draws
 *  it as it is (Product/Settings/PairDeviceDialog). */
export const Final: Story = {
  parameters: { catalogue: { width: 1080 } },
  render: () => <div className="catalogue-stack" style={{ maxWidth: "none", gap: 36 }}>
    <Section title="Sizes" note="A size is a wish: the tile is a whole number of pixels per module, never fewer than three. A short address asked at 96, 144, 192 and 256 (25 modules: too few to spare a logo in its ring of two, so none); then real-length pairing codes (one address, three, four with a tailnet name) at 192 and at 256, the pairing dialog's: the longer the code, the more modules, the smaller the logo's share where Q affords less.">
      <div className="catalogue-row" style={{ alignItems: "flex-end", gap: 28 }}>
        {[96, 144, 192, 256].map((size) => <Figure key={size} caption={`address, ${size}`}><QrCode value="https://sidevoice.ai" size={size} showValue={false} /></Figure>)}
      </div>
      <div className="catalogue-row" style={{ alignItems: "flex-end", gap: 28 }}>
        {CODES.map((code) => <Figure key={code} caption={`${code.length} characters, 192`}><QrCode value={code} showValue={false} /></Figure>)}
        <Figure caption={`${CODE.length} characters, 256`}><QrCode value={CODE} size={256} showValue={false} /></Figure>
      </div>
    </Section>
    <Section title="Dark theme" note="The tile stays white and the symbol berenjena on a dark page: a camera reads dark on light. Light and dark side by side.">
      <div className="catalogue-row" style={{ alignItems: "stretch", gap: 0, flexWrap: "nowrap" }}>
        {(["light", "dark"] as const).map((theme) => <div key={theme} className="catalogue-column" data-theme={theme} style={{ minHeight: 0, width: 440 }}>
          <QrCode value={CODE} copyLabel="Copy code" />
        </div>)}
      </div>
    </Section>
    <Section title="In context" note="A machine giving a phone its pairing code, as the connector does in a terminal: the code, its QR, how long it lasts. At a dialog's column, and at a phone's width (340): the tile keeps its size, the text wraps under it.">
      <div className="catalogue-row" style={{ alignItems: "flex-start", gap: 28 }}>
        <div style={{ width: 420 }}><PairAPhone value={CODE} /></div>
        <div style={{ width: 340 }}><PairAPhone value={CODE} /></div>
      </div>
    </Section>
    <Section title="Narrow" note="In a container narrower than the tile (here 160 pixels), the tile shrinks to it, still sharp: an SVG in module units.">
      <div style={{ width: 160 }}><QrCode value={CODE} showValue={false} /></div>
    </Section>
    <Section title="Too long" note="A text longer than a QR code holds at Q (some 1,660 bytes): no symbol, the text alone, still copyable.">
      <div style={{ maxWidth: 420 }}><QrCode value={CODE.repeat(6)} copyLabel="Copy code" /></div>
    </Section>
  </div>,
};
