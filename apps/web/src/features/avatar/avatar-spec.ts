/* What an avatar shows, and how it is feeling. A conversation's agent is a creature rolled from the conversation's
 * identity (its key, `<machine fingerprint>|<thread id>`) and nothing else: the same conversation gets the same creature
 * on every reload and every device, and nothing is stored (creature/catalogue.ts). Choosing one by hand, and keeping the
 * choice, is sidevoice/sidevoice-web#65. The creature is drawn by creature/ (a 3D rig); the person is still the bichos
 * engine's drawing (engine/, reached through bicho-draw.ts). The kind keeps its old name, "bicho". */

/** What an avatar draws: a conversation's creature ("bicho") or the person's own. Where no conversation's agent is there to
 *  show, the agent to come (AGENT_TO_COME). */
export type AvatarSpec = { kind: "bicho"; seed: string } | { kind: "person"; hold?: "microphone" };

/** The state an avatar acts out. An agent's, by priority: offline > speaking > listening > working > idle
 *  (features/call/conversation-state.ts derives them). `present` is the person in a call, not speaking. */
export type AvatarMood = "offline" | "speaking" | "listening" | "working" | "idle" | "present";

/** The creature of the agent behind `identity`: the conversation's key, `<machine fingerprint>|<thread id>`
 *  (state/room-session-state.js conversationKey). */
export function avatarFor(identity: string): AvatarSpec {
  return { kind: "bicho", seed: identity };
}

/** The person's own bicho, until they choose one (#65). */
export const PERSON_AVATAR: Extract<AvatarSpec, { kind: "person" }> = { kind: "person" };

/** The agent to come, where no conversation's agent is there to show: always the same creature, drawn as every agent's is. Its
 *  seed, "new", rolls a purple one in headphones: the brand's colour and a listener's. */
export const AGENT_TO_COME: Extract<AvatarSpec, { kind: "bicho" }> = { kind: "bicho", seed: "new" };

/** One key per drawing: two specs with the same key draw the same figure. */
export function avatarKey(spec: AvatarSpec): string {
  return spec.kind === "bicho" ? "bicho:" + spec.seed : spec.hold ? "person:" + spec.hold : "person";
}

/** The CSS variables an avatar (and the stage and the picture-in-picture behind it) is tinted with: its figure's main
 *  colour, and a dark ground of that colour for the round small ones. */
export function avatarTone(tone: string): Record<string, string> {
  return { "--av-color": tone, "--av-bg": `color-mix(in srgb, ${tone} 22%, var(--sv-surface))` };
}
