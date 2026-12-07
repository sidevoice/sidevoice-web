import type { Meta, StoryObj } from "@storybook/react-vite";
import { useArgs } from "storybook/preview-api";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Badge, Button, Input, QR_FINAL, Segmented, Select, Slider, Snippet, Switch } from "@sidevoice/ui/primitives";
import { QR_ACCENT, QR_CARDS, QR_EYES, QR_EYE_FRAMES, QR_EYE_PUPILS, QR_EYE_STROKE, QR_FINAL_TUNING, QR_MARK_EDGES, QR_MODULE_SHAPES, QrCodeLab,
  QrEyeSwatch, qrLayout, qrMarkBudget, type QrCard, type QrEcc, type QrEye, type QrEyeFrame, type QrEyePupil, type QrMarkEdge, type QrModuleShape,
  type QrTuning } from "@sidevoice/ui/lab";
import { SidevoiceTile } from "@sidevoice/ui/icons";
import { BRAND_COLOURS, EYE_PRESETS, OPERATOR_BASE, SCAN_WAYS, STROKE_SAMPLES, contrastOnWhite, inTurn, resolveColour, sampleCode, scans,
  tileColours, type ScanWay, type TileColours } from "./qr-editor";
import { EYE_PRESET_READS, EYE_READS, EYE_READS_OUT_OF, EYE_STROKE_READS, EYE_SUMMARY, type EyeDecoders } from "./qr-eye-reads";

/* Primitives/QrCode › Editor (T48, the operator's): every part of the QR drawn as he sets it, to find the one he wants and
 * send it back. The same symbol as QrCode, with the brand's tile in its centre, drawn by QrCodeLab with its parts set (the
 * catalogue's alone: none of it is in the app). He closed the product's look with it (T54: QR_FINAL, what QrCode draws and
 * nothing else); it starts from that. Set in the Controls panel or in the panel beside the
 * QR, the same args: module shape, the modules' colours (a radial gradient or one colour; the brand's palette or any), the
 * eyes, the mark's size (as large as the error correction affords, or a share of the side, with what it affords shown), its
 * corners, the ring of white round it, the quiet zone, the level and a sample code's length. Under the QR, whether it
 * scans: paulmillr's qr reads the tile back in the page (sharp, small, softened), and whether the mark is within what the
 * error correction mends with a third to spare. Copy settings gives all of it as JSON. The words are the catalogue's, not
 * the product's.
 * T49 (the operator's): his base then (OPERATOR_BASE), a button away. The finder patterns' frame and pupil, each of fifteen
 * shapes, the ring's width, their colours and each eye's own (one pupil in mustard), the logo pupil's accent, the presets
 * in mustard; the tile's corners nested round what sits in them and the mark's white ring round the mark (nestedRadius: the
 * inner radius + the gap + any border), with a guide to see them; all of it in Copy settings. Primitives/QrCode › Eye
 * shapes, below, reads every frame with every pupil back. */

/** One eye's own colours, as the editor's args ("" for the eyes'). */
type EyeColourArgs = { tlFrame: string; tlPupil: string; trFrame: string; trPupil: string; blFrame: string; blPupil: string };
const EYE_ARGS: Record<QrEye, { frame: keyof EyeColourArgs; pupil: keyof EyeColourArgs }> = {
  "top-left": { frame: "tlFrame", pupil: "tlPupil" }, "top-right": { frame: "trFrame", pupil: "trPupil" }, "bottom-left": { frame: "blFrame", pupil: "blPupil" },
};

type EditorArgs = EyeColourArgs & {
  ecc: QrEcc;
  /** The sample pairing code's length, in characters (a real one: some 215–415). */
  length: number;
  /** The tile's width asked for, in pixels. */
  size: number;
  modules: QrModuleShape;
  eyeRing: number;
  eyeCentre: number;
  eyeStroke: number;
  gradient: boolean;
  /** "" for the tile's own colour. */
  centre: string;
  edge: string;
  eye: string;
  eyeFrame: QrEyeFrame;
  eyePupil: QrEyePupil;
  /** "" for the frames' colour. */
  pupil: string;
  /** "" for the tile's own mustard (QR_ACCENT): the logo pupil's fourth bar. */
  accent: string;
  /** As large as the error correction affords (the app's), or `markShare` of the side. */
  markAuto: boolean;
  markShare: number;
  markCorner: number;
  markGap: number;
  markEdge: QrMarkEdge;
  quietZone: number;
  card: QrCard;
  /** The nested radii drawn over the QR, faint. */
  guides: boolean;
};

/** Any parts (the product's, the operator's base, a preset over it) as the editor's args. */
type LookArgs = Omit<EditorArgs, "ecc" | "length" | "size" | "markShare" | "guides">;
function argsOf(tuning: Partial<QrTuning>): LookArgs {
  const t = { ...QR_FINAL_TUNING, ...tuning };
  const eyes = Object.fromEntries(QR_EYES.flatMap((eye) => [[EYE_ARGS[eye].frame, t.eyeColours?.[eye]?.frame ?? ""], [EYE_ARGS[eye].pupil, t.eyeColours?.[eye]?.pupil ?? ""]])) as EyeColourArgs;
  return { modules: t.modules, eyeRing: t.eyeRing, eyeCentre: t.eyeCentre, eyeStroke: t.eyeStroke, eyeFrame: t.eyeFrame, eyePupil: t.eyePupil,
    gradient: t.gradient, centre: t.centre ?? "", edge: t.edge ?? "", eye: t.eye ?? "", pupil: t.pupil ?? "", accent: t.accent ?? "",
    markAuto: t.markShare == null, markCorner: t.markCorner, markGap: t.markGap, markEdge: t.markEdge, quietZone: t.quietZone, card: t.card, ...eyes };
}
const fromFinal = () => argsOf(QR_FINAL_TUNING);
const fromPreset = (tuning: Partial<QrTuning>) => argsOf({ ...OPERATOR_BASE, ...tuning });

/** The editor's args as QrCodeLab's tuning (colours left unset where the tile's own). */
function tuningOf(args: EditorArgs): Partial<QrTuning> {
  const eyeColours = Object.fromEntries(QR_EYES.flatMap((eye) => {
    const frame = args[EYE_ARGS[eye].frame] || undefined, pupil = args[EYE_ARGS[eye].pupil] || undefined;
    return frame || pupil ? [[eye, { ...(frame ? { frame } : {}), ...(pupil ? { pupil } : {}) }]] : [];
  }));
  return {
    modules: args.modules, eyeRing: args.eyeRing, eyeCentre: args.eyeCentre, eyeStroke: args.eyeStroke, gradient: args.gradient,
    centre: args.centre || undefined, edge: args.edge || undefined, eye: args.eye || undefined, eyeFrame: args.eyeFrame, eyePupil: args.eyePupil,
    pupil: args.pupil || undefined, accent: args.accent || undefined, ...(Object.keys(eyeColours).length ? { eyeColours } : {}),
    markShare: args.markAuto ? undefined : args.markShare, markCorner: args.markCorner, markGap: args.markGap, markEdge: args.markEdge,
    quietZone: args.quietZone, card: args.card,
  };
}

/** Each frame and pupil in the pickers' words. */
const FRAME_WORDS: Record<QrEyeFrame, string> = {
  rounded: "Rounded (ring radius)", square: "Square", circle: "Circle", squircle: "Squircle (the product's)", "round-out": "Round outside, square inside",
  tile: "Tile (the mark's corners)", leaf: "Leaf (points at the centre)", drop: "Drop (points at the centre)", shield: "Shield (points at the centre)",
  pill: "Pill (T54's)", cut: "Cut corners", notched: "Notched corners", double: "Double ring (ring radius)", dotted: "Dotted ring", sound: "Sound (a broken ring)",
};
const PUPIL_WORDS: Record<QrEyePupil, string> = {
  rounded: "Rounded (centre radius)", square: "Square", circle: "Circle", squircle: "Squircle", leaf: "Leaf", drop: "Drop",
  diamond: "Diamond", cut: "Cut corners", notched: "Notched corners", cross: "Cross", dots: "Dots", bars: "Bars", sound: "Sound (level bars: the product's)",
  wave: "Wave (five bars)", logo: "Logo bars (the fourth mustard; no reader finds it)",
};
const EYE_WORDS: Record<QrEye, string> = { "top-left": "Top left", "top-right": "Top right", "bottom-left": "Bottom left" };

const PRESETS = BRAND_COLOURS.map(({ hex }) => hex);
/** Noche: the gradient's centre when it is turned on with no colours set (the product's ink at both ends draws no gradient). */
const NOCHE = BRAND_COLOURS.find(({ name }) => name === "Noche")!.hex;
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
/** Whether jsQR or ZXing read half the codes or fewer, sharp or small (softened, they miss the base's own too: not counted). */
const missed = ({ jsqr, zxing }: EyeDecoders) => [jsqr, zxing].some(([sharp, small]) => Math.min(sharp, small) <= EYE_READS_OUT_OF / 2);

/** A layout's numbers, short (three decimals). */
const short = (value: number) => Math.round(value * 1000) / 1000;

const SCAN_WORDS: Record<ScanWay, string> = { sharp: "Sharp (4 px a module)", small: "Small (3 px)", soft: "Softened" };

/** The editor's page; `set` changes its args (useArgs is a story hook: called in the story's render and handed down). */
function QrEditor({ set, ...args }: EditorArgs & { set: (next: Partial<EditorArgs>) => void }) {
  const value = useMemo(() => sampleCode(args.length), [args.length]);
  const tuning = tuningOf(args);
  // The accent is drawn only by the logo pupil.
  const accented = args.eyePupil === "logo";
  // What three decoders made of this frame and pupil apart (over the operator's base, in its colours).
  const apart: EyeDecoders | undefined = EYE_READS[`${args.eyeFrame} × ${args.eyePupil}`];
  const key = JSON.stringify([value, args.ecc, tuning, args.size]);
  const budget = qrMarkBudget(value, args.ecc, tuning);
  const marked = args.ecc === "Q" || args.ecc === "H";
  const layout = qrLayout(value, args.ecc, tuning);
  // The brand's tile, its corners the mark's (its own are a quarter of its side), as the product's.
  const mark = <SidevoiceTile corner={args.markCorner} />;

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
  const eyeOwn = QR_EYES.flatMap((eye) => [[`${EYE_WORDS[eye].toLowerCase()} frame`, args[EYE_ARGS[eye].frame]], [`${EYE_WORDS[eye].toLowerCase()} pupil`, args[EYE_ARGS[eye].pupil]]] as [string, string][]);
  const parts: [string, string][] = [[args.gradient ? "centre" : "modules", shown.deep], ...(args.gradient ? [["edge", shown.edge] as [string, string]] : []),
    ["eye frames", shown.eye], ["pupils", shown.pupil], ...eyeOwn, ...(accented ? [["accent", shown.accent || QR_ACCENT] as [string, string]] : [])];
  const light = parts.filter(([, c]) => c && (contrastOnWhite(resolveColour(c)) ?? 0) < 4).map(([part]) => part);
  const share = (side: number) => (budget ? `${Math.round((side / budget.modules) * 100)}%` : "");
  // As QrTuning has them (no edge without the gradient, no share for the largest), the colours as the page drew them; the
  // corners nested (in modules); then the sample it was tried on and what it read.
  const settings = JSON.stringify({
    ecc: args.ecc,
    tuning: { ...tuning, centre: args.centre || shown.deep || undefined, edge: args.gradient ? args.edge || shown.edge || undefined : undefined,
      eye: args.eye || shown.eye || undefined, pupil: args.pupil || shown.pupil || undefined,
      accent: accented ? args.accent || shown.accent || QR_ACCENT : undefined },
    corners: layout ? { rule: "outer = inner + gap + border", tile: layout.tile.map(short), eyes: layout.eyes.map(short),
      mark: layout.mark ? { corner: short(layout.mark.corner), ring: short(layout.mark.ring) } : undefined } : undefined,
    sample: budget ? { length: value.length, modules: budget.modules, version: budget.version, level: budget.level,
      ...(marked ? { markSide: budget.side, markLargest: budget.largest, withinBudget: budget.fits } : {}) } : undefined,
    scans: read && read !== "reading" ? read : undefined,
  }, null, 2);

  return <div className="catalogue-row" style={{ alignItems: "flex-start", gap: 32, flexWrap: "wrap" }}>
    <div style={{ display: "grid", gap: 12, justifyItems: "center", width: Math.max(args.size, 280) + 40 }}>
      <div ref={holder}>
        {args.ecc === "Q" || args.ecc === "H" ? <QrCodeLab value={value} ecc={args.ecc} tuning={tuning} mark={mark} size={args.size} guides={args.guides} />
          : <QrCodeLab value={value} ecc={args.ecc} tuning={tuning} size={args.size} guides={args.guides} />}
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
          This frame and pupil over the operator's base, in its colours, apart (T49, sharp·small·soft): paulmillr {apart.paulmillr.join("·")}, {counts(apart)}
        </span>}
        {layout && <span className="muted" style={{ fontSize: "var(--sv-font-xs)" }}>
          Corners (modules, outer = inner + gap + border): tile {layout.tile.map(short).join(" · ")} round eyes {layout.eyes.map(short).join(" · ")} + quiet zone {layout.quietZone}{layout.mark ? `; mark ${short(layout.mark.corner)} + white ring ${args.markGap} = ${short(layout.mark.ring)}` : ""}
        </span>}
        {budget && <span className="muted" style={{ fontSize: "var(--sv-font-xs)" }}>
          Version {budget.version}, {budget.modules} modules, level {budget.level}{marked && budget.side > 0 ? `; mark ${budget.side} modules (${share(budget.side)}), the error correction affords up to ${budget.largest} (${share(budget.largest)})` : ""}
        </span>}
      </div>
    </div>
    <div style={{ display: "grid", gap: 10, width: 460 }}>
      <div className="catalogue-row" style={{ gap: 8 }}>
        <span className="catalogue-label" style={{ margin: 0 }}>Start from</span>
        <Button size="sm" variant="secondary" onClick={() => set({ ...fromFinal(), ecc: QR_FINAL.ecc })}>The product's</Button>
        <Button size="sm" variant="secondary" onClick={() => set({ ...fromPreset({}), ecc: "Q" })}>Operator's base (T49)</Button>
      </div>
      <div className="catalogue-row" style={{ gap: 8 }}>
        <span className="catalogue-label" style={{ margin: 0 }}>Mustard</span>
        {EYE_PRESETS.map((preset) => <Button key={preset.name} size="sm" variant="secondary" onClick={() => set(fromPreset(preset.tuning))}>{preset.name}</Button>)}
      </div>
      <Row label="Level"><Segmented size="sm" label="Level" value={args.ecc} onChange={(ecc) => set({ ecc })} items={(["L", "M", "Q", "H"] as const).map((level) => ({ value: level, label: level }))} /></Row>
      <Row label="Code length"><Slider aria-label="Code length" value={args.length} min={20} max={600} onValueChange={(length) => set({ length })} format={(v) => `${v} chars`} /></Row>
      <Row label="Tile size"><Slider aria-label="Tile size" value={args.size} min={160} max={480} step={8} onValueChange={(size) => set({ size })} format={(v) => `${v} px`} /></Row>
      <Row label="Modules"><Segmented size="sm" label="Modules" value={args.modules} onChange={(modules) => set({ modules })} items={QR_MODULE_SHAPES.map((shape) => ({ value: shape, label: shape }))} /></Row>
      <Row label="Gradient"><Switch size="sm" checked={args.gradient} onChange={(gradient) => set({ gradient, ...(gradient && !args.centre && !args.edge ? { centre: NOCHE } : {}) })} aria-label="Gradient" /></Row>
      <Colour label={args.gradient ? "Centre colour" : "Module colour"} value={args.centre} shown={shown.deep} onChange={(centre) => set({ centre })} />
      {args.gradient && <Colour label="Edge colour" value={args.edge} shown={shown.edge} onChange={(edge) => set({ edge })} />}
      <Row label="Eye frame"><Select size="sm" value={args.eyeFrame} onValueChange={(eyeFrame) => set({ eyeFrame: eyeFrame as QrEyeFrame })} aria-label="Eye frame"
        options={QR_EYE_FRAMES.map((shape) => ({ value: shape, label: FRAME_WORDS[shape] }))} style={{ minWidth: 0, flex: 1 }} /></Row>
      <Row label="Eye pupil"><Select size="sm" value={args.eyePupil} onValueChange={(eyePupil) => set({ eyePupil: eyePupil as QrEyePupil })} aria-label="Eye pupil"
        options={QR_EYE_PUPILS.map((shape) => ({ value: shape, label: PUPIL_WORDS[shape] }))} style={{ minWidth: 0, flex: 1 }} /></Row>
      <Row label="Ring width"><Slider aria-label="Ring width" value={args.eyeStroke} min={QR_EYE_STROKE.min} max={QR_EYE_STROKE.max} step={0.05} onValueChange={(eyeStroke) => set({ eyeStroke })} format={(v) => `${v.toFixed(2)} mod`} /></Row>
      <Row label="Eye ring radius"><Slider aria-label="Eye ring radius" disabled={args.eyeFrame !== "rounded" && args.eyeFrame !== "double"} value={args.eyeRing} min={0} max={3.5} step={0.25} onValueChange={(eyeRing) => set({ eyeRing })} format={(v) => `${v} mod`} /></Row>
      <Row label="Eye centre radius"><Slider aria-label="Eye centre radius" disabled={args.eyePupil !== "rounded"} value={args.eyeCentre} min={0} max={1.5} step={0.05} onValueChange={(eyeCentre) => set({ eyeCentre })} format={(v) => `${v.toFixed(2)} mod`} /></Row>
      <Colour label="Eye frame colour" value={args.eye} shown={shown.eye} onChange={(eye) => set({ eye })} />
      <Colour label="Pupil colour" own="The frames'" value={args.pupil} shown={shown.pupil} onChange={(pupil) => set({ pupil })} />
      {QR_EYES.map((eye) => [
        <Colour key={`${eye}-frame`} label={`${EYE_WORDS[eye]}: frame`} own="The eyes'" value={args[EYE_ARGS[eye].frame]} shown={args.eye || shown.eye} onChange={(fill) => set({ [EYE_ARGS[eye].frame]: fill })} />,
        <Colour key={`${eye}-pupil`} label={`${EYE_WORDS[eye]}: pupil`} own="The eyes'" value={args[EYE_ARGS[eye].pupil]} shown={args.pupil || shown.pupil} onChange={(fill) => set({ [EYE_ARGS[eye].pupil]: fill })} />,
      ])}
      <Colour label="Accent (logo bar)" own="The tile's mustard" value={args.accent} shown={shown.accent || QR_ACCENT} onChange={(accent) => set({ accent })} />
      <Row label="Mark: largest"><Switch size="sm" checked={args.markAuto} onChange={(markAuto) => set({ markAuto, markShare: budget && budget.side ? Math.round((budget.side / budget.modules) * 100) / 100 : args.markShare })} aria-label="Mark: largest" /></Row>
      <Row label="Mark size"><Slider aria-label="Mark size" disabled={args.markAuto} value={args.markShare} min={0.1} max={0.5} step={0.01} onValueChange={(markShare) => set({ markShare })} format={(v) => `${Math.round(v * 100)}%`} /></Row>
      <Row label="Mark corners"><Slider aria-label="Mark corners" value={args.markCorner} min={0} max={0.5} step={0.01} onValueChange={(markCorner) => set({ markCorner })} format={(v) => `${Math.round(v * 100)}%`} /></Row>
      <Row label="White ring"><Slider aria-label="White ring" value={args.markGap} min={0} max={3} step={0.5} onValueChange={(markGap) => set({ markGap })} format={(v) => `${v} mod`} /></Row>
      <Row label="White ring edge"><Segmented size="sm" label="White ring edge" value={args.markEdge} onChange={(markEdge) => set({ markEdge })} items={QR_MARK_EDGES.map((edge) => ({ value: edge, label: edge === "smooth" ? "smooth (nested: the product's)" : "whole modules" }))} /></Row>
      <Row label="Quiet zone"><Slider aria-label="Quiet zone" value={args.quietZone} min={0} max={8} onValueChange={(quietZone) => set({ quietZone })} format={(v) => `${v} mod`} /></Row>
      <Row label="Tile corners"><Segmented size="sm" label="Tile corners" value={args.card} onChange={(card) => set({ card })} items={QR_CARDS.map((card) => ({ value: card, label: card === "nested" ? "nested (the product's)" : "the quiet zone's" }))} /></Row>
      <Row label="Nested radii"><Switch size="sm" checked={args.guides} onChange={(guides) => set({ guides })} aria-label="Show the nested radii" /></Row>
      <span className="catalogue-label">Settings</span>
      <Snippet text={settings} label="Copy settings" />
    </div>
  </div>;
}

/** The editor (see the top of this file): starts from the product's look, at Q, with a pairing code of 300 characters. */
export const Editor: StoryObj<EditorArgs> = {
  args: { ecc: QR_FINAL.ecc, length: 300, size: 320, ...fromFinal(), markShare: 0.28, guides: false },
  argTypes: {
    ecc: { control: "inline-radio", options: ["L", "M", "Q", "H"] },
    length: { control: { type: "range", min: 20, max: 600, step: 1 } },
    size: { control: { type: "range", min: 160, max: 480, step: 8 } },
    modules: { control: "inline-radio", options: [...QR_MODULE_SHAPES] },
    eyeRing: { control: { type: "range", min: 0, max: 3.5, step: 0.25 }, description: "The rounded and double frames' corner radius (the product's squircle reads none)" },
    eyeCentre: { control: { type: "range", min: 0, max: 1.5, step: 0.05 }, description: "The rounded pupil's corner radius (the product's sound reads none)" },
    eyeStroke: { control: { type: "range", min: QR_EYE_STROKE.min, max: QR_EYE_STROKE.max, step: 0.05 }, description: "The eyes' ring width, in modules (1 the standard's and the product's)" },
    gradient: { control: "boolean" },
    centre: colour("The modules' colour (the centre's, with the gradient): \"\" for the tile's own (the product's berenjena)"),
    edge: colour("The modules' colour at the edges, with the gradient: \"\" for the tile's own (the product's berenjena)"),
    eye: colour("The eyes' frames' colour (their pupils' too, unless pupil): \"\" for the tile's own (the product's berenjena)"),
    eyeFrame: { control: "select", options: [...QR_EYE_FRAMES], description: "The finder patterns' frame" },
    eyePupil: { control: "select", options: [...QR_EYE_PUPILS], description: "The finder patterns' pupil" },
    pupil: colour("The eyes' pupils' colour: \"\" for the frames'"),
    tlFrame: colour("The top-left eye's frame, its own: \"\" for the eyes'"),
    tlPupil: colour("The top-left eye's pupil, its own: \"\" for the eyes'"),
    trFrame: colour("The top-right eye's frame, its own: \"\" for the eyes'"),
    trPupil: colour("The top-right eye's pupil, its own: \"\" for the eyes'"),
    blFrame: colour("The bottom-left eye's frame, its own: \"\" for the eyes'"),
    blPupil: colour("The bottom-left eye's pupil, its own: \"\" for the eyes'"),
    accent: colour("The logo pupil's fourth bar: \"\" for the tile's own mustard"),
    markAuto: { control: "boolean", description: "As large as the error correction affords (the product's); off, markShare" },
    markShare: { control: { type: "range", min: 0.1, max: 0.5, step: 0.01 }, description: "The mark's side as a share of the symbol's, while markAuto is off (the page's switch starts it at the largest's)" },
    markCorner: { control: { type: "range", min: 0, max: 0.5, step: 0.01 } },
    markGap: { control: { type: "range", min: 0, max: 3, step: 0.5 } },
    markEdge: { control: "inline-radio", options: [...QR_MARK_EDGES], description: "The white ring's edge: whole modules, or smooth, nested round the mark (the product's)" },
    quietZone: { control: { type: "range", min: 0, max: 8, step: 1 } },
    card: { control: "inline-radio", options: [...QR_CARDS], description: "The tile's corners: no rounder than the quiet zone, or nested round what sits in each, the quiet zone away (the product's)" },
    guides: { control: "boolean", description: "Draw the nested radii over the QR" },
  },
  render: function Render(args) {
    const [, update] = useArgs<EditorArgs>();
    return <QrEditor {...args} set={update} />;
  },
};

/** The sample every eye shape is read on: the editor's, at its start (a pairing code of 300 characters, at Q, the brand's
 *  tile as large as Q affords), over the operator's base. */
const EYE_SAMPLE = sampleCode(300);
/** The enlarged eye's pixels a module: the tile drawn that large behind a window onto its eye. */
const ZOOM = 12;
/** The brand's tile with the base's corners (its white ring is nested round those). */
const BASE_MARK = <SidevoiceTile corner={OPERATOR_BASE.markCorner} />;
/** The base's tile side and quiet zone, in modules: where the enlarged eye's window sits. */
const EYE_SIDE = qrLayout(EYE_SAMPLE, "Q", OPERATOR_BASE)?.side ?? 0;
const EYE_ZONE = OPERATOR_BASE.quietZone;

/** What a tile is drawn in that a camera may miss: its eyes' colours under 4:1 on the white, with their ratios (each eye's own
 *  too). */
function lightEyes(tile: Element) {
  const { eye, pupil, accent } = tileColours(tile);
  const own = [...tile.querySelectorAll<SVGElement>(".ui-qr-eyes, .ui-qr-pupils")].map((path) => path.style.fill).filter(Boolean);
  const found = ([["frames", eye], ["pupils", pupil], ["accent", accent], ...own.map((fill) => ["an eye's own", fill])] as [string, string][])
    .filter(([, c]) => c && (contrastOnWhite(resolveColour(c)) ?? 0) < 4).map(([part, c]) => `${part} ${ratio(c)}`);
  return [...new Set(found)];
}

/** One QR of Eye shapes, drawn with `tuning` over the operator's base: one eye enlarged (the same tile, drawn ZOOM pixels a
 *  module behind a window), the tile as it is, read back in turn by paulmillr's qr as the editor reads it (sharp, small,
 *  soft) and flagged where a way fails; then what jsQR and ZXing made of it apart (qr-eye-reads.ts), flagged where they read
 *  half or fewer, and its eyes' colours under 4:1, flagged. */
function EyeSample({ tuning, caption, apart, eye = "top-left" }: { tuning: Partial<QrTuning>; caption: string; apart?: EyeDecoders; eye?: QrEye }) {
  const holder = useRef<HTMLDivElement>(null);
  const [read, setRead] = useState<Record<ScanWay, boolean> | "reading" | null>("reading");
  const [light, setLight] = useState<string[]>([]);
  const drawn = { ...OPERATOR_BASE, ...tuning };
  const key = JSON.stringify(drawn);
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
  // The window: 12.5 modules across and 9.3 down, from two modules outside the eye (the top-right one's from its right).
  const left = eye === "top-right" ? EYE_SIDE - EYE_ZONE - 7 - 3.5 : EYE_ZONE - 2, top = eye === "bottom-left" ? EYE_SIDE - EYE_ZONE - 7 - 2 : EYE_ZONE - 2;
  return <figure style={{ margin: 0, display: "grid", gap: 6, alignContent: "start", width: 150 }}>
    <div aria-hidden="true" style={{ position: "relative", width: 150, height: 9 * ZOOM + 4, overflow: "hidden", borderRadius: 6, background: "#ffffff", boxShadow: "0 0 0 1px var(--sv-hairline)" }}>
      <div style={{ position: "absolute", left: -left * ZOOM, top: -top * ZOOM, width: EYE_SIDE * ZOOM }}>
        <QrCodeLab value={EYE_SAMPLE} ecc="Q" mark={BASE_MARK} tuning={drawn} size={EYE_SIDE * ZOOM} />
      </div>
    </div>
    <div ref={holder}><QrCodeLab value={EYE_SAMPLE} ecc="Q" mark={BASE_MARK} tuning={drawn} size={150} label={`QR code: ${caption}`} /></div>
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

/** Every frame × every pupil: each eye drawn alone, read back in turn on one tile kept off the page (paulmillr, the editor's
 *  three ways), with the stricter readers' flag from the record. One tile at a time: 225 whole QRs would be some megabytes of
 *  paths. */
function EyeMatrix() {
  const combos = useMemo(() => QR_EYE_FRAMES.flatMap((frame) => QR_EYE_PUPILS.map((pupil) => `${frame} × ${pupil}`)), []);
  const [results, setResults] = useState<Record<string, Record<ScanWay, boolean> | null>>({});
  const [at, setAt] = useState(0);
  const holder = useRef<HTMLDivElement>(null);
  const [frame, pupil] = (combos[at] ?? combos[0]).split(" × ") as [QrEyeFrame, QrEyePupil];
  useEffect(() => {
    if (at >= combos.length) return;
    const tile = holder.current?.querySelector(".ui-qr-tile");
    if (!tile) return;
    let current = true;
    inTurn(() => scans(tile, EYE_SAMPLE)).then((result) => result, () => null).then((result) => {
      if (!current) return;
      setResults((before) => ({ ...before, [combos[at]]: result }));
      setAt((i) => i + 1);
    });
    return () => { current = false; };
  }, [at, combos]);
  const cell = (key: string) => {
    const result = results[key], apart = EYE_READS[key];
    const fails = result ? SCAN_WAYS.filter((way) => !result[way]) : [];
    const [f, p] = key.split(" × ") as [QrEyeFrame, QrEyePupil];
    return <div key={key} style={{ display: "grid", gap: 3, justifyItems: "center", alignContent: "start" }}>
      <QrEyeSwatch tuning={{ ...OPERATOR_BASE, eyeFrame: f, eyePupil: p }} />
      {result === undefined ? <span className="muted" style={{ fontSize: 10 }}>…</span>
        : result === null ? <Badge size="sm" status="pending">?</Badge>
        : fails.length ? <Badge size="sm" status="error">{fails.join(" ")}</Badge> : <span className="muted" style={{ fontSize: 10 }}>reads</span>}
      {apart && missed(apart) && <Badge size="sm" status="attention">J/Z</Badge>}
    </div>;
  };
  return <div style={{ display: "grid", gap: 10 }}>
    <span className="catalogue-label" style={{ margin: 0 }}>Every frame × every pupil ({Object.keys(results).length} of {combos.length} read here): a red badge names the ways paulmillr fails; J/Z, jsQR or ZXing read half the codes or fewer (apart)</span>
    <div style={{ display: "grid", gridTemplateColumns: `110px repeat(${QR_EYE_PUPILS.length}, 56px)`, gap: "10px 6px", alignItems: "start" }}>
      <span />
      {QR_EYE_PUPILS.map((name) => <span key={name} className="catalogue-label" style={{ margin: 0, fontSize: 10, justifySelf: "center" }}>{name}</span>)}
      {QR_EYE_FRAMES.map((name) => [
        <span key={name} className="catalogue-label" style={{ margin: 0, paddingTop: 14 }}>{name}</span>,
        ...QR_EYE_PUPILS.map((p) => cell(`${name} × ${p}`)),
      ])}
    </div>
    {/* The tile read: off the page, one shape at a time. */}
    <div ref={holder} aria-hidden="true" style={{ position: "absolute", left: -10000, top: 0, width: 300 }}>
      {at < combos.length && <QrCodeLab value={EYE_SAMPLE} ecc="Q" mark={BASE_MARK} tuning={{ ...OPERATOR_BASE, eyeFrame: frame, eyePupil: pupil }} size={300} />}
    </div>
  </div>;
}

/** The same shapes read by three decoders apart from the catalogue (qr-eye-reads.ts): what this page cannot show, in short. */
function EyeSummary() {
  return <div style={{ display: "grid", gap: 6, maxWidth: 960 }}>
    <span className="catalogue-label" style={{ margin: 0 }}>Read by three decoders (T49, apart: {EYE_READS_OUT_OF} real-length pairing codes at Q with the tile, over the operator&apos;s base, the three ways below; each card&apos;s &quot;Apart&quot; line, sharp·small·soft)</span>
    <ul className="muted" style={{ margin: 0, paddingInlineStart: 18, display: "grid", gap: 4, fontSize: "var(--sv-font-xs)" }}>
      {EYE_SUMMARY.map((text) => <li key={text} style={{ margin: 0 }}>{text}</li>)}
    </ul>
  </div>;
}

/** Primitives/QrCode › Eye shapes (T49, the operator's): every shape over his base (OPERATOR_BASE) — every frame with the base's
 *  rounded pupil, every pupil in the base's rounded frame, each with an eye enlarged; then every frame × every pupil as a
 *  matrix of eyes alone; then the presets with mustard and rings thinner and heavier than a module. Each read back here by
 *  paulmillr's qr as the editor reads it — sharp at four pixels a module, small at three, softened — and flagged where a way
 *  fails (nothing is hidden); with what jsQR and ZXing-js made of it apart, flagged where they read half the codes or fewer.
 *  Every shape keeps the finder's footprint: 7 modules, the 3×3 pupil, the 1:1:3:1:1 whole on its middle row and column
 *  (the ring a module wide but where its width is set); the shapes deform within those modules. The tile's corners are
 *  nested round what sits in each, the mark's white ring round the mark (the base's). */
export const EyeShapes: StoryObj = {
  name: "Eye shapes",
  parameters: { catalogue: { width: 1320 } },
  render: () => <div className="catalogue-stack" style={{ maxWidth: "none", gap: 28 }}>
    <EyeSummary />
    <div style={{ display: "grid", gap: 12 }}>
      <span className="catalogue-label" style={{ margin: 0 }}>Frames (the base&apos;s rounded pupil)</span>
      <div className="catalogue-row" style={{ alignItems: "flex-start", gap: 16 }}>
        {QR_EYE_FRAMES.map((frame) => <EyeSample key={frame} tuning={{ eyeFrame: frame }} caption={FRAME_WORDS[frame]} apart={EYE_READS[`${frame} × rounded`]} />)}
      </div>
    </div>
    <div style={{ display: "grid", gap: 12 }}>
      <span className="catalogue-label" style={{ margin: 0 }}>Pupils (the base&apos;s rounded frame)</span>
      <div className="catalogue-row" style={{ alignItems: "flex-start", gap: 16 }}>
        {QR_EYE_PUPILS.map((pupil) => <EyeSample key={pupil} tuning={{ eyePupil: pupil }} caption={PUPIL_WORDS[pupil]} apart={EYE_READS[`rounded × ${pupil}`]} />)}
      </div>
    </div>
    <EyeMatrix />
    <div style={{ display: "grid", gap: 12 }}>
      <span className="catalogue-label" style={{ margin: 0 }}>With mustard (the brand&apos;s mostaza, {ratio("#e0a82e")} on the white, where a module wants 4:1; one eye&apos;s own colours shown on the top-right eye)</span>
      <div className="catalogue-row" style={{ alignItems: "flex-start", gap: 16 }}>
        {EYE_PRESETS.map(({ name, tuning }) => <EyeSample key={name} tuning={tuning} caption={name} apart={EYE_PRESET_READS[name]} eye={tuning.eyeColours ? "top-right" : "top-left"} />)}
      </div>
    </div>
    <div style={{ display: "grid", gap: 12 }}>
      <span className="catalogue-label" style={{ margin: 0 }}>Ring width (the standard&apos;s is a module: thinner or heavier, the light between ring and pupil the rest)</span>
      <div className="catalogue-row" style={{ alignItems: "flex-start", gap: 16 }}>
        {STROKE_SAMPLES.map(({ name, tuning }) => <EyeSample key={name} tuning={tuning} caption={name} apart={EYE_STROKE_READS[name]} />)}
      </div>
    </div>
  </div>,
};
