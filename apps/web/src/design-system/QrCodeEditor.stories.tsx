import type { Meta, StoryObj } from "@storybook/react-vite";
import { useArgs } from "storybook/preview-api";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Badge, Button, Input, QR_ACCENT, QR_EYES, QR_EYE_FRAMES, QR_EYE_PUPILS, QR_LOOK_TUNING, QR_MODULE_SHAPES, QR_QUIET_ZONE, QrCode, Segmented, Select, Slider,
  Snippet, Switch, qrMarkBudget, type QrEcc, type QrEye, type QrEyeFrame, type QrEyePupil, type QrLook, type QrModuleShape,
  type QrTuning } from "@sidevoice/ui/primitives";
import { SidevoiceTile } from "@sidevoice/ui/icons";
import { BRAND_COLOURS, EYE_PRESETS, SCAN_WAYS, contrastOnWhite, inTurn, resolveColour, sampleCode, scans, tileColours, type ScanWay,
  type TileColours } from "./qr-editor";
import { EYE_PRESET_READS, EYE_READS, EYE_READS_OUT_OF, type EyeDecoders } from "./qr-eye-reads";

/* Primitives/QrCode › Editor (T48, the operator's): every part of the QR drawn as he sets it, to find the one he wants and
 * send it back. The real QrCode, with the brand's tile in its centre, its parts set through QrCode's `tuning` (the
 * catalogue's alone: the app draws the square look until he picks). Set in the Controls panel or in the panel beside the
 * QR, the same args: module shape, the modules' colours (a radial gradient or one colour; the brand's palette or any), the
 * eyes' radii and colour, the mark's size (as large as the error correction affords, or a share of the side, with what it
 * affords shown), its corners, the ring of white round it, the quiet zone, the level and a sample code's length. Under the
 * QR, whether it scans: paulmillr's qr reads the tile back in the page (sharp, small, softened), and whether the mark is
 * within what the error correction mends with a third to spare. Copy settings gives all of it as JSON. The words are the
 * catalogue's, not the product's.
 * T49 (the operator's): the finder patterns' frame and pupil, each its own shape and colour (QrCode's eyeFrame, eyePupil,
 * eye, pupil), an accent (the logo pupil's fourth bar, one eye whole) and the eye presets in mustard; Primitives/QrCode › Eye
 * shapes, below, reads every frame with every pupil back. */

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
  eyeFrame: QrEyeFrame;
  eyePupil: QrEyePupil;
  /** "" for the frames' colour. */
  pupil: string;
  /** "" for the tile's own mustard (QR_ACCENT). */
  accent: string;
  /** The eye drawn whole in the accent, or none. */
  accentEye: "none" | QrEye;
  /** As large as the error correction affords (the app's), or `markShare` of the side. */
  markAuto: boolean;
  markShare: number;
  markCorner: number;
  markGap: number;
  quietZone: number;
};

/** A look's parts as the editor's args. */
type LookArgs = Pick<EditorArgs, "modules" | "eyeRing" | "eyeCentre" | "eyeFrame" | "eyePupil" | "gradient" | "markCorner" | "markGap" | "quietZone"
  | "centre" | "edge" | "eye" | "pupil" | "accent" | "accentEye" | "markAuto">;
const fromLook = (look: QrLook): LookArgs => {
  const { modules, eyeRing, eyeCentre, eyeFrame, eyePupil, gradient, markCorner, markGap, quietZone } = QR_LOOK_TUNING[look];
  return { modules, eyeRing, eyeCentre, eyeFrame, eyePupil, gradient, markCorner, markGap, quietZone, centre: "", edge: "", eye: "", pupil: "", accent: "",
    accentEye: "none", markAuto: true };
};
/** An eye preset (EYE_PRESETS) as the editor's args, over the square look. */
const fromPreset = ({ eyeFrame, eyePupil, eye, pupil, accent, accentEye }: Partial<QrTuning>): Partial<EditorArgs> => ({
  ...fromLook("square"), ...(eyeFrame ? { eyeFrame } : {}), ...(eyePupil ? { eyePupil } : {}), eye: eye ?? "", pupil: pupil ?? "", accent: accent ?? "",
  accentEye: accentEye ?? "none",
});

/** Each frame and pupil in the pickers' words. */
const FRAME_WORDS: Record<QrEyeFrame, string> = {
  rounded: "Rounded (the looks', ring radius)", square: "Square", circle: "Circle", squircle: "Squircle", leaf: "Leaf (points at the centre)",
  pill: "Pill", sound: "Sound (a broken ring; jsQR misses it)", tile: "Tile (the logo's corners)",
};
const PUPIL_WORDS: Record<QrEyePupil, string> = {
  rounded: "Rounded (the looks', centre radius)", square: "Square", circle: "Circle", leaf: "Leaf", diamond: "Diamond",
  sound: "Sound (level bars)", logo: "Logo bars (the fourth mustard; no reader finds it)",
};
const EYE_WORDS: Record<"none" | QrEye, string> = { none: "None", "top-left": "Top left", "top-right": "Top right", "bottom-left": "Bottom left" };

const PRESETS = BRAND_COLOURS.map(({ hex }) => hex);
const colour = (description: string) => ({ control: { type: "color" as const, presetColors: [...PRESETS] }, description: `${description}; the brand's palette, or any colour` });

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

/** One of the symbol's colours: the tile's own (`own` says whose), one of the brand's (with its contrast on the white), or any
 *  (the picker). */
function Colour({ label, own = "The tile's own", value: asked, shown, onChange }: { label: string; own?: string; value?: string; shown: string; onChange: (value: string) => void }) {
  // Cleared in the Controls panel, the arg is undefined: the tile's own.
  const value = asked ?? "";
  const brand = BRAND_COLOURS.find(({ hex }) => hex === value.toLowerCase());
  const picked = resolveColour(value || shown);
  const options = [{ value: "", label: `${own} (${shown}${shown ? ` · ${ratio(shown)}` : ""})` },
    ...BRAND_COLOURS.map(({ name, hex }) => ({ value: hex, label: `${name} ${hex} · ${ratio(hex)}` })),
    ...(value && !brand ? [{ value, label: `Custom ${value} · ${ratio(value)}` }] : [])];
  return <Row label={label}>
    <Select size="sm" value={value} onValueChange={onChange} options={options} style={{ minWidth: 0, flex: 1 }} aria-label={label} />
    <Input size="sm" type="color" value={/^#[0-9a-f]{6}$/i.test(picked) ? picked : "#000000"} onChange={(event) => onChange(event.target.value)}
      aria-label={`${label}: any colour`} style={{ width: 44, padding: 0 }} />
  </Row>;
}

/** jsQR's and ZXing's counts, said (sharp·small·soft, of EYE_READS_OUT_OF). */
const counts = ({ jsqr, zxing }: EyeDecoders) => `jsQR ${jsqr.join("·")}, ZXing ${zxing.join("·")} of ${EYE_READS_OUT_OF}`;
/** Whether jsQR or ZXing read half the codes or fewer, sharp or small (softened, they miss the looks' own too: not counted). */
const missed = ({ jsqr, zxing }: EyeDecoders) => [jsqr, zxing].some(([sharp, small]) => Math.min(sharp, small) <= EYE_READS_OUT_OF / 2);

const SCAN_WORDS: Record<ScanWay, string> = { sharp: "Sharp (4 px a module)", small: "Small (3 px)", soft: "Softened" };

/** The editor's page; `set` changes its args (useArgs is a story hook: called in the story's render and handed down). */
function QrEditor({ set, ...args }: EditorArgs & { set: (next: Partial<EditorArgs>) => void }) {
  const value = useMemo(() => sampleCode(args.length), [args.length]);
  const tuning: Partial<QrTuning> = {
    modules: args.modules, eyeRing: args.eyeRing, eyeCentre: args.eyeCentre, gradient: args.gradient,
    centre: args.centre || undefined, edge: args.edge || undefined, eye: args.eye || undefined,
    eyeFrame: args.eyeFrame, eyePupil: args.eyePupil, pupil: args.pupil || undefined, accent: args.accent || undefined,
    accentEye: args.accentEye && args.accentEye !== "none" ? args.accentEye : undefined,
    markShare: args.markAuto ? undefined : args.markShare, markCorner: args.markCorner, markGap: args.markGap, quietZone: args.quietZone,
  };
  // The accent is drawn only by the logo pupil and an accent eye.
  const accented = args.eyePupil === "logo" || tuning.accentEye != null;
  // What three decoders made of this frame and pupil apart (over the square look, in its colours).
  const apart: EyeDecoders | undefined = EYE_READS[`${args.eyeFrame} × ${args.eyePupil}`];
  const key = JSON.stringify([value, args.ecc, tuning, args.size]);
  const budget = qrMarkBudget(value, args.ecc, tuning);
  const marked = args.ecc === "Q" || args.ecc === "H";
  // The brand's tile; its corners the brand's own unless set otherwise.
  const mark = <SidevoiceTile corner={args.markCorner === QR_LOOK_TUNING.square.markCorner ? undefined : args.markCorner} />;

  // Read back after every change, once it settles: the page's own decoder on the tile as drawn.
  const holder = useRef<HTMLDivElement>(null);
  const [read, setRead] = useState<Record<ScanWay, boolean> | "reading" | null>(null);
  const [shown, setShown] = useState<TileColours>({ deep: "", edge: "", eye: "", pupil: "", accent: "" });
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
  const parts: [string, string][] = [[args.gradient ? "centre" : "modules", shown.deep], ...(args.gradient ? [["edge", shown.edge] as [string, string]] : []),
    ["eye frames", shown.eye], ["pupils", shown.pupil], ...(accented ? [["accent", shown.accent || QR_ACCENT] as [string, string]] : [])];
  const light = parts.filter(([, c]) => c && (contrastOnWhite(resolveColour(c)) ?? 0) < 4).map(([part]) => part);
  const share = (side: number) => (budget ? `${Math.round((side / budget.modules) * 100)}%` : "");
  // As QrTuning has them (no edge without the gradient, no share for the largest), the colours as the page drew them; then
  // the sample it was tried on and what it read.
  const settings = JSON.stringify({
    ecc: args.ecc,
    tuning: { ...tuning, centre: args.centre || shown.deep || undefined, edge: args.gradient ? args.edge || shown.edge || undefined : undefined,
      eye: args.eye || shown.eye || undefined, pupil: args.pupil || shown.pupil || undefined,
      accent: accented ? args.accent || shown.accent || QR_ACCENT : undefined },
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
        {light.length > 0 && <span className="muted" style={{ fontSize: "var(--sv-font-xs)" }}>
          The reads above are paulmillr's, the most lenient of the three decoders T49 tried: jsQR and ZXing-js read a mustard eye far less often (Eye shapes).
        </span>}
        {apart && missed(apart) && <Badge status="attention">Stricter readers miss this frame and pupil (Eye shapes)</Badge>}
        {apart && <span className="muted" style={{ fontSize: "var(--sv-font-xs)" }}>
          This frame and pupil over the square look, in its colours, apart (T49, sharp·small·soft): paulmillr {apart.paulmillr.join("·")}, {counts(apart)}
        </span>}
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
      <div className="catalogue-row" style={{ gap: 8 }}>
        <span className="catalogue-label" style={{ margin: 0 }}>Mustard</span>
        {EYE_PRESETS.map((preset) => <Button key={preset.name} size="sm" variant="secondary" onClick={() => set(fromPreset(preset.tuning))}>{preset.name}</Button>)}
      </div>
      <Row label="Level"><Segmented size="sm" label="Level" value={args.ecc} onChange={(ecc) => set({ ecc })} items={(["L", "M", "Q", "H"] as const).map((level) => ({ value: level, label: level }))} /></Row>
      <Row label="Code length"><Slider aria-label="Code length" value={args.length} min={20} max={600} onValueChange={(length) => set({ length })} format={(v) => `${v} chars`} /></Row>
      <Row label="Tile size"><Slider aria-label="Tile size" value={args.size} min={160} max={480} step={8} onValueChange={(size) => set({ size })} format={(v) => `${v} px`} /></Row>
      <Row label="Modules"><Segmented size="sm" label="Modules" value={args.modules} onChange={(modules) => set({ modules })} items={QR_MODULE_SHAPES.map((shape) => ({ value: shape, label: shape }))} /></Row>
      <Row label="Gradient"><Switch size="sm" checked={args.gradient} onChange={(gradient) => set({ gradient })} aria-label="Gradient" /></Row>
      <Colour label={args.gradient ? "Centre colour" : "Module colour"} value={args.centre} shown={shown.deep} onChange={(centre) => set({ centre })} />
      {args.gradient && <Colour label="Edge colour" value={args.edge} shown={shown.edge} onChange={(edge) => set({ edge })} />}
      <Row label="Eye frame"><Select size="sm" value={args.eyeFrame} onValueChange={(eyeFrame) => set({ eyeFrame: eyeFrame as QrEyeFrame })} aria-label="Eye frame"
        options={QR_EYE_FRAMES.map((shape) => ({ value: shape, label: FRAME_WORDS[shape] }))} style={{ minWidth: 0, flex: 1 }} /></Row>
      <Row label="Eye pupil"><Select size="sm" value={args.eyePupil} onValueChange={(eyePupil) => set({ eyePupil: eyePupil as QrEyePupil })} aria-label="Eye pupil"
        options={QR_EYE_PUPILS.map((shape) => ({ value: shape, label: PUPIL_WORDS[shape] }))} style={{ minWidth: 0, flex: 1 }} /></Row>
      <Row label="Eye ring radius"><Slider aria-label="Eye ring radius" disabled={args.eyeFrame !== "rounded"} value={args.eyeRing} min={0} max={3.5} step={0.25} onValueChange={(eyeRing) => set({ eyeRing })} format={(v) => `${v} mod`} /></Row>
      <Row label="Eye centre radius"><Slider aria-label="Eye centre radius" disabled={args.eyePupil !== "rounded"} value={args.eyeCentre} min={0} max={1.5} step={0.05} onValueChange={(eyeCentre) => set({ eyeCentre })} format={(v) => `${v.toFixed(2)} mod`} /></Row>
      <Colour label="Eye frame colour" value={args.eye} shown={shown.eye} onChange={(eye) => set({ eye })} />
      <Colour label="Pupil colour" own="The frames'" value={args.pupil} shown={shown.pupil} onChange={(pupil) => set({ pupil })} />
      <Row label="Eye in the accent"><Select size="sm" value={args.accentEye ?? "none"} onValueChange={(accentEye) => set({ accentEye: accentEye as EditorArgs["accentEye"] })} aria-label="Eye in the accent"
        options={(["none", ...QR_EYES] as const).map((eye) => ({ value: eye, label: EYE_WORDS[eye] }))} style={{ minWidth: 0, flex: 1 }} /></Row>
      <Colour label="Accent colour" own="The tile's mustard" value={args.accent} shown={shown.accent || QR_ACCENT} onChange={(accent) => set({ accent })} />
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
    centre: colour("The modules' colour (the centre's, with the gradient): \"\" for the tile's own"),
    edge: colour("The modules' colour at the edges, with the gradient: \"\" for the tile's own"),
    eye: colour("The eyes' frames' colour (their pupils' too, unless pupil): \"\" for the tile's own"),
    eyeFrame: { control: "select", options: [...QR_EYE_FRAMES], description: "The finder patterns' frame (ring radius only for rounded)" },
    eyePupil: { control: "select", options: [...QR_EYE_PUPILS], description: "The finder patterns' pupil (centre radius only for rounded)" },
    pupil: colour("The eyes' pupils' colour: \"\" for the frames'"),
    accent: colour("The accent (the logo pupil's fourth bar, the accent eye): \"\" for the tile's own mustard"),
    accentEye: { control: "inline-radio", options: ["none", ...QR_EYES], description: "One eye drawn whole in the accent, or none" },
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

/** The sample every eye shape is read on: the editor's, at its start (a pairing code of 300 characters, at Q, the brand's
 *  tile as large as Q affords). */
const EYE_SAMPLE = sampleCode(300);
/** Its tile's side, in modules (the quiet zone with it). */
const EYE_SIDE = (qrMarkBudget(EYE_SAMPLE, "Q")?.modules ?? 0) + 2 * QR_QUIET_ZONE;
/** The enlarged eye's pixels a module: the tile drawn that large behind a window onto its top-left eye. */
const ZOOM = 12;

/** What a tile is drawn in that a camera may miss: its eyes' colours under 4:1 on the white, with their ratios. */
function lightEyes(tile: Element) {
  const { eye, pupil, accent } = tileColours(tile);
  return ([["frames", eye], ["pupils", pupil], ["accent", accent]] as const)
    .filter(([, c]) => c && (contrastOnWhite(resolveColour(c)) ?? 0) < 4).map(([part, c]) => `${part} ${ratio(c)}`);
}

/** One QR of Eye shapes, drawn with `tuning` over the square look: its top-left eye enlarged (the same tile, drawn ZOOM pixels a
 *  module behind a window), the tile as it is, read back in turn by paulmillr's qr as the editor reads it (sharp, small, soft)
 *  and flagged where a way fails; then what jsQR and ZXing made of it apart (EYE_READS), flagged where they read half or
 *  fewer, and its eyes' colours under 4:1, flagged. */
function EyeSample({ tuning, caption, apart }: { tuning: Partial<QrTuning>; caption: string; apart?: EyeDecoders }) {
  const holder = useRef<HTMLDivElement>(null);
  const [read, setRead] = useState<Record<ScanWay, boolean> | "reading" | null>("reading");
  const [light, setLight] = useState<string[]>([]);
  const key = JSON.stringify(tuning);
  useEffect(() => {
    const tile = holder.current?.querySelector(".ui-qr-tile");
    if (!tile) { setRead(null); return; }
    setLight(lightEyes(tile));
    let current = true;
    setRead("reading");
    // One at a time, the page's QRs in turn; one gone from the page before its turn is skipped.
    inTurn(() => (current ? scans(tile, EYE_SAMPLE) : Promise.resolve(null))).then((result) => { if (current) setRead(result); }, () => { if (current) setRead(null); });
    return () => { current = false; };
  }, [key]);
  const fails = read && read !== "reading" ? SCAN_WAYS.filter((way) => !read[way]) : [];
  return <figure style={{ margin: 0, display: "grid", gap: 6, alignContent: "start", width: 150 }}>
    {/* The enlarged eye: a window onto modules 2 to 14 across and 2 to 11 down (the eye is 4 to 11), for the eyes only. */}
    <div aria-hidden="true" style={{ position: "relative", width: 150, height: 9 * ZOOM + 4, overflow: "hidden", borderRadius: 6, background: "#ffffff", boxShadow: "0 0 0 1px var(--sv-hairline)" }}>
      <div style={{ position: "absolute", left: -2 * ZOOM, top: -2 * ZOOM, width: EYE_SIDE * ZOOM }}>
        <QrCode value={EYE_SAMPLE} ecc="Q" mark={<SidevoiceTile />} tuning={tuning} size={EYE_SIDE * ZOOM} showValue={false} />
      </div>
    </div>
    <div ref={holder}><QrCode value={EYE_SAMPLE} ecc="Q" mark={<SidevoiceTile />} tuning={tuning} size={150} showValue={false} label={`QR code: ${caption}`} /></div>
    <figcaption style={{ display: "grid", gap: 4, justifyItems: "start" }}>
      <span style={{ fontSize: "var(--sv-font-xs)" }}>{caption}</span>
      <div className="catalogue-row" style={{ gap: 4 }} role="status">
        {read === "reading" || read === null ? <Badge size="sm" status="pending">{read === null ? "Nothing to read" : "Reading…"}</Badge>
          : SCAN_WAYS.map((way) => <Badge key={way} size="sm" status={read[way] ? "connected" : "error"}>{way}</Badge>)}
      </div>
      {fails.length > 0 && <Badge size="sm" status="error">Fails here: {fails.join(", ")}</Badge>}
      {apart && missed(apart) && <Badge size="sm" status="attention">Stricter readers miss it</Badge>}
      {light.length > 0 && <Badge size="sm" status="attention">Under 4:1: {light.join(", ")}</Badge>}
      {apart && <span className="muted" style={{ fontSize: "var(--sv-font-xs)" }}>Apart: {counts(apart)}</span>}
    </figcaption>
  </figure>;
}

/** The same grid read by three decoders apart from the catalogue (qr-eye-reads.ts): what this page cannot show, in short. */
function EyeSummary() {
  const line = (text: string) => <li style={{ margin: 0 }}>{text}</li>;
  return <div style={{ display: "grid", gap: 6, maxWidth: 900 }}>
    <span className="catalogue-label" style={{ margin: 0 }}>Read by three decoders (T49, apart: 11 real-length pairing codes, 215–415 characters, at Q with the tile, the three ways above; each card&apos;s &quot;Apart&quot; line, sharp·small·soft)</span>
    <ul className="muted" style={{ margin: 0, paddingInlineStart: 18, display: "grid", gap: 4, fontSize: "var(--sv-font-xs)" }}>
      {line("paulmillr's qr (the one this page uses, the most lenient): every frame with every pupil read every code every way, but the logo pupil.")}
      {line("The logo pupil: no decoder reads it. The tile's bars leave the 3×3 mostly light: the pupil a reader looks for is not there (bolder bars, or all five berenjena, read no better).")}
      {line("The sound frame: jsQR reads none, with any pupil, any way; ZXing as with the other frames.")}
      {line("jsQR, sharp, misses some frames round a pupil of the other kind (square-cornered round a round one, or the other way about): the cards say which.")}
      {line("Softened, jsQR and ZXing drop for most shapes, the looks' own too: the editor's softening is a harsh one, so a card is flagged by its sharp and small reads only.")}
      {line("Mustard (2.1:1 on the white): paulmillr reads every preset but the logo's; jsQR and ZXing read mustard pupils or frames on none or next to none, one mustard eye on about half the codes small and next to none sharp or soft.")}
    </ul>
  </div>;
}

/** Primitives/QrCode › Eye shapes (T49, the operator's): every frame (a row) with every pupil (a column), over the square
 *  look, on the editor's sample, each with its top-left eye enlarged, read back here by paulmillr's qr as the editor reads
 *  it — sharp at four pixels a module, small at three, softened — and flagged where a way fails (nothing is hidden); with
 *  what jsQR and ZXing-js made of it apart, flagged where they read half the codes or fewer. Every shape keeps the finder's
 *  footprint: 7 modules, the dark ring one module, the light one module, the 3×3 pupil, the 1:1:3:1:1 whole on its middle
 *  row and column; the shapes deform within those modules. Then the presets with mustard, their light colours flagged with
 *  their contrast on the white. */
export const EyeShapes: StoryObj = {
  name: "Eye shapes",
  parameters: { catalogue: { width: 1320 } },
  render: () => <div className="catalogue-stack" style={{ maxWidth: "none", gap: 28 }}>
    <EyeSummary />
    <div style={{ display: "grid", gridTemplateColumns: `110px repeat(${QR_EYE_PUPILS.length}, 150px)`, gap: "22px 14px", alignItems: "start" }}>
      <span />
      {QR_EYE_PUPILS.map((pupil) => <span key={pupil} className="catalogue-label" style={{ margin: 0 }}>Pupil: {PUPIL_WORDS[pupil]}</span>)}
      {QR_EYE_FRAMES.map((frame) => [
        <span key={frame} className="catalogue-label" style={{ margin: 0, paddingTop: 40 }}>Frame: {FRAME_WORDS[frame]}</span>,
        ...QR_EYE_PUPILS.map((pupil) => <EyeSample key={`${frame}-${pupil}`} tuning={{ eyeFrame: frame, eyePupil: pupil }} caption={`${frame} × ${pupil}`}
          apart={EYE_READS[`${frame} × ${pupil}`]} />),
      ])}
    </div>
    <div style={{ display: "grid", gap: 12 }}>
      <span className="catalogue-label" style={{ margin: 0 }}>With mustard (the brand&apos;s mostaza, {ratio("#e0a82e")} on the white, where a module wants 4:1)</span>
      <div className="catalogue-row" style={{ alignItems: "flex-start", gap: 20 }}>
        {EYE_PRESETS.map(({ name, tuning }) => <EyeSample key={name} tuning={tuning} caption={name} apart={EYE_PRESET_READS[name]} />)}
      </div>
    </div>
  </div>,
};
