import QRCode from "qrcode";
import { useMemo } from "react";
import { translator } from "../../i18n/translator";

/* The pairing code as a QR: the standard `qrcode` library makes the matrix at error correction H (30% of it may be
 * lost), and the Sidevoice mark sits in the middle on a plate that hides about 5% of the area, so any reader still
 * decodes it. Brand colours are fixed, not themed: a QR needs dark modules on a light ground in both themes
 * (the light theme's --sv-accent and --sv-border-strong's ground, tokens.css / theme.css). */
const INK = "#4a2f6b";
const GROUND = "#ffffff";
const MUSTARD = "#e0a82e";
const QUIET = 4;
/** The plate's side as a share of the code's: with H, up to ~30% of the area can be hidden; this is under 6%. */
const PLATE = 0.24;

export interface QrLayout {
  /** Modules per side, and the side with the quiet zone round it. */
  size: number;
  total: number;
  modules: boolean[][];
  plate: { x: number; y: number; side: number };
}

export function qrLayout(text: string): QrLayout {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: "H" });
  const size = modules.size;
  const rows = Array.from({ length: size }, (_, y) => Array.from({ length: size }, (_, x) => !!modules.get(y, x)));
  // An odd number of modules so the plate is centred on a module, whatever the code's size.
  const side = Math.max(1, Math.round(size * PLATE) | 1);
  const at = QUIET + Math.floor((size - side) / 2);
  return { size, total: size + QUIET * 2, modules: rows, plate: { x: at, y: at, side } };
}

export function PairingQr({ code, className }: { code: string; className?: string }) {
  const t = translator();
  const { total, modules, plate } = useMemo(() => qrLayout(code), [code]);
  let path = "";
  modules.forEach((row, y) => row.forEach((on, x) => { if (on) path += `M${x + QUIET} ${y + QUIET}h1v1h-1z`; }));
  const unit = plate.side / 5;
  // The mark (public/favicon.svg): five bars, the fourth in mustard.
  const bars = [[0, 1.5, 0.6, 2], [1, 1, 0.6, 3], [2, 0, 0.6, 5], [3, 1, 0.6, 3], [4, 1.5, 0.6, 2]] as const;
  return (
    <svg className={className} viewBox={`0 0 ${total} ${total}`} role="img" aria-label={t("hosts.devices.qrLabel")} shapeRendering="crispEdges" data-testid="pairing-qr">
      <rect width={total} height={total} fill={GROUND} />
      <path d={path} fill={INK} />
      <rect x={plate.x} y={plate.y} width={plate.side} height={plate.side} rx={plate.side * 0.18} fill={GROUND} />
      <g transform={`translate(${plate.x} ${plate.y}) scale(${unit})`} shapeRendering="geometricPrecision">
        {bars.map(([i, y, w, h]) => <rect key={i} x={i + (1 - w) / 2} y={y} width={w} height={h} rx={w / 2} fill={i === 3 ? MUSTARD : INK} />)}
      </g>
    </svg>
  );
}
