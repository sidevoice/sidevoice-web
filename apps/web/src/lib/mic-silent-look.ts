import { rootLook } from "./root-look";

/* The open silent-microphone decision (V10, operator 2026-12-01: he dislikes it as a warning Alert at the top). What the room
 * does when the microphone gives no sound though the person has not muted it (another app holds it; mic.silent):
 *   alert  — today's, the default: a warning Alert in the room's notices with Choose microphone (Settings › Call) and a ×, the
 *            microphone's button ringed in the warning (features/call/MicrophoneNotices.tsx);
 *   button — no Alert: the mark is on the microphone itself — the warning ring and a dot at its corner —, its tooltip and
 *            description carry the sentence, the devices' button beside it shows its chevron and is named Choose microphone,
 *            and its panel opens with the sentence over the microphone's picker, which takes the focus; said once, politely,
 *            when it starts (features/call/CallIndicators.tsx, AudioDevices.tsx).
 * The page's root carries it as `data-sv-mic-silent` (lib/root-look.ts); the app follows `mic-silent-look` under
 * `sidevoice.variants`, the catalogue's toolbar ("Mic silent") and the playground's panel set the same. The floating card keeps
 * today's ring (it has no notices: its page starts no look). Deleted with whichever option loses. */

export const MIC_SILENT_LOOKS = ["alert", "button"] as const;
export type MicSilentLook = (typeof MIC_SILENT_LOOKS)[number];

const look = rootLook<MicSilentLook>("mic-silent-look", "data-sv-mic-silent", MIC_SILENT_LOOKS);

export const MIC_SILENT_LOOK_ATTRIBUTE = look.attribute;
export const applyMicSilentLook = look.apply;
export const startMicSilentLook = look.start;
export const useMicSilentLook = look.useLook;
export const MicSilentLookScope = look.Scope;
