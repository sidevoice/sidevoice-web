import type { Meta, StoryObj } from "@storybook/react-vite";
import { useArgs } from "storybook/preview-api";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Badge, Button, Input, QR_LOOK_TUNING, QR_MODULE_SHAPES, QrCode, Segmented, Select, Slider, Snippet, Switch, qrMarkBudget,
  type QrEcc, type QrLook, type QrModuleShape, type QrTuning } from "@sidevoice/ui/primitives";
import { SidevoiceTile } from "@sidevoice/ui/icons";
import { BRAND_COLOURS, contrastOnWhite, resolveColour, sampleCode, scans, tileColours, type ScanWay } from "./qr-editor";

/* Primitives/QrCode › Editor (T48, the operator's): every part of the QR drawn as he sets it, to find the one he wants and
 * send it back. The real QrCode, with the brand's tile in its centre, its parts set through QrCode's `tuning` (the
 * catalogue's alone: the app draws the square look until he picks). Set in the Controls panel or in the panel beside the
 * QR, the same args: module shape, the modules' colours (a radial gradient or one colour; the brand's palette or any), the
 * eyes' radii and colour, the mark's size (as large as the error correction affords, or a share of the side, with what it
 * affords shown), its corners, the ring of white round it, the quiet zone, the level and a sample code's length. Under the
 * QR, whether it scans: paulmillr's qr reads the tile back in the page (sharp, small, softened), and whether the mark is
 * within what the error correction mends with a third to spare. Copy settings gives all of it as JSON. The words are the
 * catalogue's, not the product's. */

type EditorArgs = {
  ecc: QrEcc;
  /** The sample pairing code's length, in characters (a real one: some 215–415). */
  length: number;
  /** The tile's width asked for, in pixels. */
  size: number;
  modules: QrModuleShape;
  eyeRing: number;
  eyeCentre: number;
  gradient: boolean;
  /** "" for the tile's own colour. */
  centre: string;
  edge: string;
  eye: string;
  /** As large as the error correction affords (the app's), or `markShare` of the side. */
  markAuto: boolean;
  markShare: number;
  markCorner: number;
  markGap: number;
  quietZone: number;
};

/** A look's parts as the editor's args. */
type LookArgs = Pick<EditorArgs, "modules" | "eyeRing" | "eyeCentre" | "gradient" | "markCorner" | "markGap" | "quietZone" | "centre" | "edge" | "eye" | "markAuto">;
const fromLook = (look: QrLook): LookArgs => {
  const { modules, eyeRing, eyeCentre, gradient, markCorner, markGap, quietZone } = QR_LOOK_TUNING[look];
  return { modules, eyeRing, eyeCentre, gradient, markCorner, markGap, quietZone, centre: "", edge: "", eye: "", markAuto: true };
};

const PRESETS = BRAND_COLOURS.map(({ hex }) => hex);
const colour = (name: string) => ({ control: { type: "color" as const, presetColors: [...PRESETS] }, description: `${name}: "" for the tile's own; the brand's palette, or any colour` });

const meta = {
  title: "Primitives/QrCode",
  tags: ["!autodocs"],
  parameters: { catalogue: { width: 1100 } },
} satisfies Meta;
export default meta;

/** A colour's contrast on the white, as the page resolves it ("" where it cannot tell). */
const ratio = (value: string) => {
  const r = contrastOnWhite(resolveColour(value));
  return r == null ? "" : `${r.toFixed(1)}:1`;
};

/** A row of the panel: its words, then the control. */
function Row({ label, children }: { label: string; children: ReactNode }) {
  return <div style={{ display: "grid", gridTemplateColumns: "150px minmax(0, 1fr)", alignItems: "center", gap: 12 }}>
    <span className="catalogue-label" style={{ margin: 0 }}>{label}</span>
    <div className="catalogue-row" style={{ gap: 8, flexWrap: "nowrap" }}>{children}</div>
  </div>;
}

/** One of the symbol's colours: the tile's own, one of the brand's (with its contrast on the white), or any (the picker). */
function Colour({ label, value: asked, shown, onChange }: { label: string; value?: string; shown: string; onChange: (value: string) => void }) {
  // Cleared in the Controls panel, the arg is undefined: the tile's own.
  const value = asked ?? "";
  const brand = BRAND_COLOURS.find(({ hex }) => hex === value.toLowerCase());
  const picked = resolveColour(value || shown);
  const options = [{ value: "", label: `The tile's own (${shown})` },
    ...BRAND_COLOURS.map(({ name, hex }) => ({ value: hex, label: `${name} ${hex} · ${ratio(hex)}` })),
    ...(value && !brand ? [{ value, label: `Custom ${value} · ${ratio(value)}` }] : [])];
  return <Row label={label}>
    <Select size="sm" value={value} onValueChange={onChange} options={options} style={{ minWidth: 0, flex: 1 }} aria-label={label} />
    <Input size="sm" type="color" value={/^#[0-9a-f]{6}$/i.test(picked) ? picked : "#000000"} onChange={(event) => onChange(event.target.value)}
      aria-label={`${label}: any colour`} style={{ width: 44, padding: 0 }} />
  </Row>;
}

const SCAN_WORDS: Record<ScanWay, string> = { sharp: "Sharp (4 px a module)", small: "Small (3 px)", soft: "Softened" };

/** The editor's page; `set` changes its args (useArgs is a story hook: called in the story's render and handed down). */
function QrEditor({ set, ...args }: EditorArgs & { set: (next: Partial<EditorArgs>) => void }) {
  const value = useMemo(() => sampleCode(args.length), [args.length]);
  const tuning: Partial<QrTuning> = {
    modules: args.modules, eyeRing: args.eyeRing, eyeCentre: args.eyeCentre, gradient: args.gradient,
    centre: args.centre || undefined, edge: args.edge || undefined, eye: args.eye || undefined,
    markShare: args.markAuto ? undefined : args.markShare, markCorner: args.markCorner, markGap: args.markGap, quietZone: args.quietZone,
  };
  const key = JSON.stringify([value, args.ecc, tuning, args.size]);
  const budget = qrMarkBudget(value, args.ecc, tuning);
  const marked = args.ecc === "Q" || args.ecc === "H";
  // The brand's tile; its corners the brand's own unless set otherwise.
  const mark = <SidevoiceTile corner={args.markCorner === QR_LOOK_TUNING.square.markCorner ? undefined : args.markCorner} />;

  // Read back after every change, once it settles: the page's own decoder on the tile as drawn.
  const holder = useRef<HTMLDivElement>(null);
  const [read, setRead] = useState<Record<ScanWay, boolean> | "reading" | null>(null);
  const [shown, setShown] = useState({ deep: "", edge: "", eye: "" });
  useEffect(() => {
    const tile = holder.current?.querySelector(".ui-qr-tile");
    if (!tile) { setRead(null); return; }
    setShown(tileColours(tile));
    setRead("reading");
    let current = true;
    const timer = setTimeout(() => { scans(tile, value).then((result) => { if (current) setRead(result); }, () => { if (current) setRead(null); }); }, 200);
    return () => { current = false; clearTimeout(timer); };
  }, [key, value]);

  // The decoder here binarizes as it likes and reads even mostaza modules; a phone's camera may not: under about 4:1 on the
  // white, said apart (and a colour it cannot measure, too).
  const parts = [[args.gradient ? "centre" : "modules", shown.deep], ...(args.gradient ? [["edge", shown.edge] as const] : []), ["eyes", shown.eye]] as const;
  const light = parts.filter(([, c]) => c && (contrastOnWhite(resolveColour(c)) ?? 0) < 4).map(([part]) => part);
  const share = (side: number) => (budget ? `${Math.round((side / budget.modules) * 100)}%` : "");
  // As QrTuning has them (no edge without the gradient, no share for the largest), the colours as the page drew them; then
  // the sample it was tried on and what it read.
  const settings = JSON.stringify({
    ecc: args.ecc,
    tuning: { ...tuning, centre: args.centre || shown.deep || undefined, edge: args.gradient ? args.edge || shown.edge || undefined : undefined,
      eye: args.eye || shown.eye || undefined },
    sample: budget ? { length: value.length, modules: budget.modules, version: budget.version, level: budget.level,
      ...(marked ? { markSide: budget.side, markLargest: budget.largest, withinBudget: budget.fits } : {}) } : undefined,
    scans: read && read !== "reading" ? read : undefined,
  }, null, 2);

  return <div className="catalogue-row" style={{ alignItems: "flex-start", gap: 32, flexWrap: "wrap" }}>
    <div style={{ display: "grid", gap: 12, justifyItems: "center", width: Math.max(args.size, 280) + 40 }}>
      <div ref={holder}>
        {args.ecc === "Q" || args.ecc === "H" ? <QrCode value={value} ecc={args.ecc} tuning={tuning} mark={mark} size={args.size} showValue={false} />
          : <QrCode value={value} ecc={args.ecc} tuning={tuning} size={args.size} showValue={false} />}
      </div>
      <div style={{ display: "grid", gap: 6, justifyItems: "start", width: "100%" }}>
        <span className="catalogue-label">Scans? (paulmillr's qr, in this page)</span>
        <div className="catalogue-row" style={{ gap: 6 }} role="status">
          {read === "reading" || read === null ? <Badge status="pending">{read === null ? "Nothing to read" : "Reading…"}</Badge>
            : (Object.keys(SCAN_WORDS) as ScanWay[]).map((way) => <Badge key={way} status={read[way] ? "connected" : "error"}>{SCAN_WORDS[way]}: {read[way] ? "reads" : "fails"}</Badge>)}
        </div>
        <span className="catalogue-label">Error-correction margin</span>
        {!budget ? <Badge status="error">Too long for a QR code at {args.ecc}</Badge>
          : !marked ? <Badge tone="neutral">No mark at {args.ecc}: only at Q or H</Badge>
          : budget.side === 0 ? <Badge tone="neutral">No mark fits at version {budget.version}</Badge>
          : <Badge status={budget.fits ? "connected" : "error"}>{budget.fits ? "Within what it mends, a third to spare" : "Past what it mends with a third to spare"}</Badge>}
        {light.length > 0 && <Badge status="attention">Under 4:1 on the white ({light.join(", ")}): a phone's camera may miss them</Badge>}
        {budget && <span className="muted" style={{ fontSize: "var(--sv-font-xs)" }}>
          Version {budget.version}, {budget.modules} modules, level {budget.level}{marked && budget.side > 0 ? `; mark ${budget.side} modules (${share(budget.side)}), the error correction affords up to ${budget.largest} (${share(budget.largest)})` : ""}
        </span>}
      </div>
    </div>
    <div style={{ display: "grid", gap: 10, width: 440 }}>
      <div className="catalogue-row" style={{ gap: 8 }}>
        <span className="catalogue-label" style={{ margin: 0 }}>Start from</span>
        <Button size="sm" variant="secondary" onClick={() => set(fromLook("square"))}>Square look</Button>
        <Button size="sm" variant="secondary" onClick={() => set(fromLook("rounded"))}>Rounded look</Button>
      </div>
      <Row label="Level"><Segmented size="sm" label="Level" value={args.ecc} onChange={(ecc) => set({ ecc })} items={(["L", "M", "Q", "H"] as const).map((level) => ({ value: level, label: level }))} /></Row>
      <Row label="Code length"><Slider aria-label="Code length" value={args.length} min={20} max={600} onValueChange={(length) => set({ length })} format={(v) => `${v} chars`} /></Row>
      <Row label="Tile size"><Slider aria-label="Tile size" value={args.size} min={160} max={480} step={8} onValueChange={(size) => set({ size })} format={(v) => `${v} px`} /></Row>
      <Row label="Modules"><Segmented size="sm" label="Modules" value={args.modules} onChange={(modules) => set({ modules })} items={QR_MODULE_SHAPES.map((shape) => ({ value: shape, label: shape }))} /></Row>
      <Row label="Gradient"><Switch size="sm" checked={args.gradient} onChange={(gradient) => set({ gradient })} aria-label="Gradient" /></Row>
      <Colour label={args.gradient ? "Centre colour" : "Module colour"} value={args.centre} shown={shown.deep} onChange={(centre) => set({ centre })} />
      {args.gradient && <Colour label="Edge colour" value={args.edge} shown={shown.edge} onChange={(edge) => set({ edge })} />}
      <Colour label="Eye colour" value={args.eye} shown={shown.eye} onChange={(eye) => set({ eye })} />
      <Row label="Eye ring radius"><Slider aria-label="Eye ring radius" value={args.eyeRing} min={0} max={3.5} step={0.25} onValueChange={(eyeRing) => set({ eyeRing })} format={(v) => `${v} mod`} /></Row>
      <Row label="Eye centre radius"><Slider aria-label="Eye centre radius" value={args.eyeCentre} min={0} max={1.5} step={0.05} onValueChange={(eyeCentre) => set({ eyeCentre })} format={(v) => `${v.toFixed(2)} mod`} /></Row>
      <Row label="Mark: largest"><Switch size="sm" checked={args.markAuto} onChange={(markAuto) => set({ markAuto, markShare: budget && budget.side ? Math.round((budget.side / budget.modules) * 100) / 100 : args.markShare })} aria-label="Mark: largest" /></Row>
      <Row label="Mark size"><Slider aria-label="Mark size" disabled={args.markAuto} value={args.markShare} min={0.1} max={0.5} step={0.01} onValueChange={(markShare) => set({ markShare })} format={(v) => `${Math.round(v * 100)}%`} /></Row>
      <Row label="Mark corners"><Slider aria-label="Mark corners" value={args.markCorner} min={0} max={0.5} step={0.01} onValueChange={(markCorner) => set({ markCorner })} format={(v) => `${Math.round(v * 100)}%`} /></Row>
      <Row label="White ring"><Slider aria-label="White ring" value={args.markGap} min={0} max={3} step={0.5} onValueChange={(markGap) => set({ markGap })} format={(v) => `${v} mod`} /></Row>
      <Row label="Quiet zone"><Slider aria-label="Quiet zone" value={args.quietZone} min={0} max={8} onValueChange={(quietZone) => set({ quietZone })} format={(v) => `${v} mod`} /></Row>
      <span className="catalogue-label">Settings</span>
      <Snippet text={settings} label="Copy settings" />
    </div>
  </div>;
}

/** The editor (see the top of this file): starts from the square look, at Q, with a pairing code of 300 characters. */
export const Editor: StoryObj<EditorArgs> = {
  args: { ecc: "Q", length: 300, size: 320, ...fromLook("square"), markShare: 0.28 },
  argTypes: {
    ecc: { control: "inline-radio", options: ["L", "M", "Q", "H"] },
    length: { control: { type: "range", min: 20, max: 600, step: 1 } },
    size: { control: { type: "range", min: 160, max: 480, step: 8 } },
    modules: { control: "inline-radio", options: [...QR_MODULE_SHAPES] },
    eyeRing: { control: { type: "range", min: 0, max: 3.5, step: 0.25 } },
    eyeCentre: { control: { type: "range", min: 0, max: 1.5, step: 0.05 } },
    gradient: { control: "boolean" },
    centre: colour("The modules' colour (the centre's, with the gradient)"),
    edge: colour("The modules' colour at the edges, with the gradient"),
    eye: colour("The eyes' colour"),
    markAuto: { control: "boolean", description: "As large as the error correction affords (the app's); off, markShare" },
    markShare: { control: { type: "range", min: 0.1, max: 0.5, step: 0.01 }, description: "The mark's side as a share of the symbol's, while markAuto is off (the page's switch starts it at the largest's)" },
    markCorner: { control: { type: "range", min: 0, max: 0.5, step: 0.01 } },
    markGap: { control: { type: "range", min: 0, max: 3, step: 0.5 } },
    quietZone: { control: { type: "range", min: 0, max: 8, step: 1 } },
  },
  render: function Render(args) {
    const [, update] = useArgs<EditorArgs>();
    return <QrEditor {...args} set={update} />;
  },
};
