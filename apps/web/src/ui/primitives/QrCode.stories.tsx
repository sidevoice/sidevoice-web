import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { QR_LOOKS, QrCode, type QrCodeProps, type QrEcc, type QrLook } from "./QrCode";
import { Card } from "./Card";
import { SidevoiceMark } from "../icons/Icons";

/* A text as a QR code, for a phone's camera, with the text under it to copy (its Snippet), so it is usable without
 * scanning. A white tile in every theme, four modules of quiet zone, the card's hairline; an SVG in module units, sharp at
 * any size. Error correction L by default, as the connector's terminal QR (the same encoder: the same modules for the same
 * code). How they are drawn is a look (T43, an open decision: Styles shows them side by side): square by default — square
 * modules in a gradient from noche to the brand's violet, rounded eyes in berenjena, the mark on a round berenjena badge —,
 * rounded, dots, and ink (the colours before). The pairing stories below are this primitive in a place it goes, with the
 * story's own words. */

/** A pairing code as `npx sidevoice pair-device` prints it: `SV1.` and the payload, base64url (some 300 characters). */
function pairingCode() {
  const payload = { v: 1, fp: "Q2v7nW1xYk8pRz3sTb6uHc0dLf5gJm9aEo4iXq2yVwN", host: "Workstation",
    urls: ["https://192.168.1.20:10829", "https://100.64.0.9:10829", "http://127.0.0.1:10829"], secret: "c2VjcmV0LW9uZS10aW1lLXBhaXJpbmctc2VjcmV0", exp: 1764590000 };
  return "SV1." + btoa(JSON.stringify(payload)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
const CODE = pairingCode();

/** QrCode with the level a plain arg and the mark a switch (the brand's): the catalogue's controls, which cannot follow the
 *  types' rule that a mark comes only with Q or H (it is drawn only there). */
type SpecimenProps = Pick<QrCodeProps, "value" | "size" | "label" | "showValue" | "copyLabel" | "look"> & { ecc?: QrEcc; withMark?: boolean };
function Specimen({ ecc, withMark, ...props }: SpecimenProps) {
  // Two branches for the types: each narrows the level to one side of QrCode's rule.
  return ecc === "Q" || ecc === "H" ? <QrCode {...props} ecc={ecc} mark={withMark ? <SidevoiceMark /> : undefined} /> : <QrCode {...props} ecc={ecc} />;
}

const meta = {
  title: "Primitives/QrCode",
  component: Specimen,
  args: { value: CODE, size: 192, copyLabel: "Copy code" },
  argTypes: {
    size: { control: { type: "range", min: 96, max: 320, step: 8 } },
    ecc: { control: "inline-radio", options: ["L", "M", "Q", "H"] },
    look: { control: "inline-radio", options: [...QR_LOOKS] },
    withMark: { name: "mark (Q or H)", control: "boolean" },
  },
  // Room above the copy button for its Copied tooltip.
  decorators: [(Story) => <div style={{ paddingBlock: 40 }}><Story /></div>],
} satisfies Meta<typeof Specimen>;
export default meta;
type Story = StoryObj<typeof meta>;

/** As wide as a dialog's column: the text under the tile wraps in it. */
const column: Decorator = (Story) => <div style={{ maxWidth: 420 }}><Story /></div>;

/** What each look is, in a line. */
const LOOK_NOTES: Record<QrLook, string> = {
  square: "Default. Square modules, noche → violet; rounded eyes; berenjena → lila badge",
  rounded: "Modules joined and rounded; rounder eyes; the same badge",
  dots: "A dot per module; round centres in the eyes; berenjena → mostaza badge",
  ink: "The colours before T43: ink, square eyes, the brand's mark on a white badge",
};

/** The open decision (T43; the operator's references: a cleaner, branded symbol), every look side by side on one real
 *  pairing code, as the pairing dialog draws it: at Q with the brand's mark, the badge as large as the error correction
 *  affords (here three tenths of the side; a third at most). Then each without a mark, at L. Every look draws the same
 *  modules; three decoders read every look of 70 real-length codes (sharp, at three pixels a module, softened as a camera's
 *  frame), but for jsQR on dots; on a rough frame ink holds best, then square, then rounded and dots. Which one, and its
 *  colours, is the human's. */
export const Styles: Story = {
  parameters: { catalogue: { width: 1180 } },
  render: (args) => <div className="catalogue-stack" style={{ maxWidth: "none", gap: 32 }}>
    {([["Q", true], ["L", false]] as const).map(([ecc, withMark]) => <div key={ecc} className="catalogue-row" style={{ alignItems: "flex-start", gap: 28 }}>
      {QR_LOOKS.map((look) => <figure key={look} style={{ margin: 0, display: "grid", gap: 8, justifyItems: "center", width: 260 }}>
        <Specimen value={args.value} ecc={ecc} withMark={withMark} look={look} size={256} showValue={false} />
        <figcaption style={{ display: "grid", gap: 2, textAlign: "center" }}><strong>{look}{withMark ? " · Q, mark" : " · L, no mark"}</strong>
          {withMark && <span className="muted" style={{ fontSize: "var(--sv-font-xs)" }}>{LOOK_NOTES[look]}</span>}</figcaption>
      </figure>)}
    </div>)}
  </div>,
};

/** The density: for a text this long (a pairing code, some 320 characters) the level is what sets it. At L, the connector's
 *  own, it takes 65 modules a side, with no room for a mark; at Q (the pairing dialog's), 81, the badge three tenths of the
 *  side; at H, 93, the badge a third. The badge is as large as each level affords, a third of the side at most. Follows the
 *  look control. */
export const Density: Story = {
  name: "Density: the level sets it",
  parameters: { catalogue: { width: 1000 } },
  render: (args) => <div className="catalogue-row" style={{ alignItems: "flex-start", gap: 28 }}>
    {([["L", false], ["Q", true], ["H", true]] as const).map(([ecc, withMark]) => <figure key={ecc} style={{ margin: 0, display: "grid", gap: 8, justifyItems: "center" }}>
      <Specimen value={args.value} ecc={ecc} withMark={withMark} look={args.look} size={256} showValue={false} />
      <figcaption>{ecc}{withMark ? ", mark" : ", no mark"}</figcaption>
    </figure>)}
  </div>,
};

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

/** A mark in the centre, off by default, and only at Q or H: the modules a circle round the centre touches are left
 *  white, and error correction brings them back; the circle is as large as the symbol affords (up to a third of its side),
 *  the badge half a module inside it. On a brand look the badge is a gradient and the mark white; on ink, white, the mark in
 *  the brand's colours. The types refuse a mark at L or M. */
export const CentreMark: Story = {
  name: "Centre mark (Q and H only)",
  decorators: [(Story) => <div style={{ paddingBlock: 24 }}><Story /></div>],
  render: (args) => <div className="catalogue-row" style={{ alignItems: "flex-start", gap: 32 }}>
    {(["Q", "H"] as const).map((ecc) => <figure key={ecc} style={{ margin: 0, display: "grid", gap: 8, justifyItems: "center" }}>
      <QrCode value={args.value} ecc={ecc} look={args.look} mark={<SidevoiceMark />} size={256} showValue={false} />
      <figcaption>{ecc}</figcaption>
    </figure>)}
  </div>,
};

/** Every look in both themes: the tile, the badge and the mark keep their colours on the dark page as on the light one. */
export const CentreMarkThemes: Story = {
  name: "Centre mark in both themes",
  globals: { theme: "both" },
  parameters: { catalogue: { width: 1180 } },
  render: (args) => <div className="catalogue-row" style={{ alignItems: "flex-start", gap: 20 }}>
    {QR_LOOKS.map((look) => <QrCode key={look} value={args.value} ecc="Q" look={look} mark={<SidevoiceMark />} size={192} showValue={false} />)}
  </div>,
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
