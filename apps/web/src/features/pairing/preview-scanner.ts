import type { CodeScan, CodeScannerBridge } from "../../host";

/* A stand-in for the mobile app's camera, so the scan variants can be reviewed in a browser (VARIANTS `pairingScan`). It is
 * used only where the page has no scanner and the preview's panel has picked a variant; an app's own is always preferred. A
 * scan "reads" a sample code after a moment, or ends cancelled when Cancel is pressed. Goes with the variant switch. */
const SCAN_TIME_MS = 2500;

function sampleCode(): string {
  const payload = { v: 1, fp: "A".repeat(43), host: "preview-machine", urls: ["https://preview-machine.example:8768"], secret: "preview",
    exp: Math.floor(Date.now() / 1000) + 600 };
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  return "SV1." + btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function previewScanner(): CodeScannerBridge {
  let end: ((result: CodeScan) => void) | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const finish = (result: CodeScan) => { clearTimeout(timer); const done = end; end = null; done?.(result); };
  return {
    permission: async () => "granted",
    request: async () => "granted",
    scan: () => new Promise<CodeScan>((resolve) => {
      end = resolve;
      timer = setTimeout(() => finish({ status: "scanned", text: sampleCode() }), SCAN_TIME_MS);
    }),
    cancel: async () => finish({ status: "cancelled" }),
    openSettings: async () => {},
  };
}
