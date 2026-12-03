import { installApp, installedMembers, removeApp } from "../host/testing";
import { previewScanner } from "../features/pairing/preview-scanner";
import { sampleCode } from "./mock-room";

/** The phone app's camera, stood in (features/pairing/preview-scanner.tsx): offered as the app's `codeScanner`, it shows a
 *  laptop with this playground's pairing code behind the see-through page, and reads it (Connect then adds the Workstation). */
const camera = () => previewScanner({ code: sampleCode });

/** Offers the stand-in camera as the app's member, or takes it back; a browser's page with it is an app that offers only that. The
 *  pairing screen reads it as it opens. */
export function standCamera(on: boolean) {
  const members = installedMembers();
  if (on) members.codeScanner = camera(); else delete members.codeScanner;
  if (Object.keys(members).length) installApp(members); else removeApp();
}
