import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { QrCode, type QrCodeProps, type QrEcc } from "./QrCode";
import { Card } from "./Card";
import { SidevoiceMark } from "../icons/Icons";

/* A text as a QR code, for a phone's camera, with the text under it to copy (its Snippet), so it is usable without
 * scanning. Ink modules on a white tile in every theme, four modules of quiet zone, the card's hairline; an SVG in module
 * units, sharp at any size. Error correction L by default, as the connector's terminal QR (the same encoder: the same
 * symbol for the same code). The pairing stories below are this primitive in a place it goes, with the story's own words. */

/** A pairing code as `npx sidevoice pair-device` prints it: `SV1.` and the payload, base64url (some 300 characters). */
function pairingCode() {
  const payload = { v: 1, fp: "Q2v7nW1xYk8pRz3sTb6uHc0dLf5gJm9aEo4iXq2yVwN", host: "Workstation",
    urls: ["https://192.168.1.20:10829", "https://100.64.0.9:10829", "http://127.0.0.1:10829"], secret: "c2VjcmV0LW9uZS10aW1lLXBhaXJpbmctc2VjcmV0", exp: 1764590000 };
  return "SV1." + btoa(JSON.stringify(payload)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
const CODE = pairingCode();

/** QrCode without its mark, the level a plain arg: the catalogue's controls, which cannot follow the types' rule that a
 *  mark comes only with Q or H (Centre mark draws that one). */
type SpecimenProps = Pick<QrCodeProps, "value" | "size" | "label" | "showValue" | "copyLabel"> & { ecc?: QrEcc };
function Specimen({ ecc, ...props }: SpecimenProps) {
  // Two branches for the types: each narrows the level to one side of QrCode's rule.
  return ecc === "Q" || ecc === "H" ? <QrCode {...props} ecc={ecc} /> : <QrCode {...props} ecc={ecc} />;
}

const meta = {
  title: "Primitives/QrCode",
  component: Specimen,
  args: { value: CODE, size: 192, copyLabel: "Copy code" },
  argTypes: {
    size: { control: { type: "range", min: 96, max: 320, step: 8 } },
    ecc: { control: "inline-radio", options: ["L", "M", "Q", "H"] },
  },
  // Room above the copy button for its Copied tooltip.
  decorators: [(Story) => <div style={{ paddingBlock: 40 }}><Story /></div>],
} satisfies Meta<typeof Specimen>;
export default meta;
type Story = StoryObj<typeof meta>;

/** As wide as a dialog's column: the text under the tile wraps in it. */
const column: Decorator = (Story) => <div style={{ maxWidth: 420 }}><Story /></div>;

/** A pairing code, its text under it with Copy code. */
export const WithCodeText: Story = { name: "With the code as text", decorators: [column] };

/** A size is a wish: the tile is a whole number of pixels per module, never fewer than three. A short address (33 modules
 *  with the quiet zone) asked at 96, 144, 192 and 256 comes out at 99, 132, 198 and 264; a pairing code (73 modules)
 *  asked at 96 stays at 219, the least a camera at arm's length reads well, and at 256 is 292. The text is left out here
 *  (`showValue={false}`). */
export const Sizes: Story = {
  render: (args) => <div className="catalogue-stack" style={{ maxWidth: "none", gap: 32 }}>
    <div className="catalogue-row" style={{ alignItems: "flex-end", gap: 32 }}>
      {[96, 144, 192, 256].map((size) => <figure key={size} style={{ margin: 0, display: "grid", gap: 8, justifyItems: "center" }}>
        <Specimen value="https://sidevoice.ai" size={size} showValue={false} /><figcaption>{size}</figcaption>
      </figure>)}
    </div>
    <div className="catalogue-row" style={{ alignItems: "flex-end", gap: 32 }}>
      {[96, 256].map((size) => <figure key={size} style={{ margin: 0, display: "grid", gap: 8, justifyItems: "center" }}>
        <Specimen value={args.value} size={size} showValue={false} /><figcaption>{size}</figcaption>
      </figure>)}
    </div>
  </div>,
};

/** In a container narrower than it, the tile shrinks to the container (here 160 pixels), still sharp. */
export const Narrow: Story = {
  name: "Narrower than its size",
  decorators: [(Story) => <div style={{ width: 160 }}><Story /></div>],
  args: { showValue: false },
};

/** Light and dark side by side: the tile stays white and the modules ink in the dark theme (a camera reads dark on light). */
export const DarkTheme: Story = { name: "Dark theme (the tile stays white)", globals: { theme: "both" }, decorators: [column] };

/** One text at each level of error correction: the higher it is, the more modules the same text needs. L is the default,
 *  as the connector's (raised by itself where a higher level fits in the same size). */
export const ErrorCorrection: Story = {
  decorators: [(Story) => <div style={{ paddingBlock: 24 }}><Story /></div>],
  render: (args) => <div className="catalogue-row" style={{ alignItems: "flex-start", gap: 32 }}>
    {(["L", "M", "Q", "H"] as const).map((ecc) => <figure key={ecc} style={{ margin: 0, display: "grid", gap: 8, justifyItems: "center" }}>
      <Specimen value={args.value} ecc={ecc} size={176} showValue={false} />
      <figcaption>{ecc}</figcaption>
    </figure>)}
  </div>,
};

/** A mark in the centre, off by default, and only at Q or H: the modules under it are left white, and error correction
 *  brings them back. It sits on a white badge, rounded, with a hairline and a soft shadow, half a module inside that
 *  square; the brand's mark on it keeps its colours (berenjena, and mostaza for the other voice) in either theme, as the tile
 *  keeps its white. The types refuse a mark at L or M. */
export const CentreMark: Story = {
  name: "Centre mark (Q and H only)",
  decorators: [(Story) => <div style={{ paddingBlock: 24 }}><Story /></div>],
  render: (args) => <div className="catalogue-row" style={{ alignItems: "flex-start", gap: 32 }}>
    {(["Q", "H"] as const).map((ecc) => <figure key={ecc} style={{ margin: 0, display: "grid", gap: 8, justifyItems: "center" }}>
      <QrCode value={args.value} ecc={ecc} mark={<SidevoiceMark />} size={256} showValue={false} />
      <figcaption>{ecc}</figcaption>
    </figure>)}
  </div>,
};

/** The badge in both themes: white, and the mark in the brand's colours, on the dark page as on the light one. */
export const CentreMarkThemes: Story = {
  name: "Centre mark in both themes",
  globals: { theme: "both" },
  render: (args) => <QrCode value={args.value} ecc="Q" mark={<SidevoiceMark />} size={256} showValue={false} />,
};

/** A text longer than any QR code holds (some 2,900 bytes): no symbol, the text alone, still copyable. */
export const TooLong: Story = { name: "Too long for a QR code", args: { value: CODE.repeat(12) }, decorators: [column] };

/** In context: a machine giving a phone its pairing code, as the connector does in a terminal (the code, its QR, how
 *  long it lasts). The words are this story's. */
export const InContext: Story = {
  name: "In context: a machine's pairing code",
  decorators: [column],
  render: (args) => <Card style={{ display: "grid", gap: 12 }}>
    <strong>Pair a phone</strong>
    <p style={{ margin: 0 }}>Scan this with the Sidevoice app on your phone, or paste the code there.</p>
    <Specimen {...args} label="Pairing code for Workstation, as a QR code" />
    <p style={{ margin: 0, color: "var(--sv-text-muted)", fontSize: "var(--sv-font-sm)" }}>Expires in 10 minutes. Share it only with the device you are pairing.</p>
  </Card>,
};

/** The same at a phone's width: the tile keeps its size, the text wraps under it. */
export const InContextNarrow: Story = {
  name: "In context: a phone's width",
  decorators: [(Story) => <div style={{ width: 340 }}><Story /></div>],
  render: InContext.render,
};
