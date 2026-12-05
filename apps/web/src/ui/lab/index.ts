/* `@sidevoice/ui/lab`: the catalogue's tools, never the app's — the QR editor (QrCodeLab: Primitives/QrCode › Editor and › Eye
 * shapes), which draws QrCode's symbol any other way. Only src/design-system, stories and tests import this door (lint's
 * ui/boundary), so the app's module graph never reaches it and its bundle holds none of it. */
export * from "./QrCodeLab";
