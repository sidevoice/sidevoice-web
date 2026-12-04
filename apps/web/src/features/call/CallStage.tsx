import { useCallback, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from "react";
import { Alert, Badge, Button, Text, Tooltip, VisuallyHidden } from "@sidevoice/ui/primitives";
import { ConversationsIcon, HarnessIcon, MachinesIcon, StateGlyph } from "@sidevoice/ui/icons";
import { NARROW_QUERY, useCallLayout, useMedia } from "../../state/call-layout";
import { RoomStoreContext, useRoomStore } from "../../state/room-store";
import type { ChatMessage, ConversationView } from "../../state/room-types";
import { avatarFor, avatarTone } from "../avatar/avatar-spec";
import { avatarColor } from "../avatar/bicho-draw";
import { useSceneScale, type PosterWords } from "../avatar/StageScene";
import type { MouthLevel } from "../avatar/avatar-state";
import { uiLanguage, translator, type Translate } from "../../i18n/translator";
import { moodText } from "./conversation-state";
import { SENT_LEAVING_MS, useAgentTurns, useReadingClock, useSpokenFrom, type AgentTurn } from "./speech-reading";
import type { Reading } from "./speech-chunks";
import { LitText } from "./LitText";
import { PagedText } from "./PagedText";
import { useStageConversation, type StageConversation } from "./stage-view";
import { AgentCaption, type CaptionsLook } from "./StageCaptions";
import { StageFigure } from "./StageFigure";
import { BalloonTail } from "./BalloonTail";
import { PersonTurn } from "./PersonTurn";
import { StageVoice, useStageFrame } from "./StageVoice";
import { TranscriptEntry } from "./TranscriptEntry";
import { useVoiceModels } from "./VoiceModels";
import { harnessName, StageHeading } from "./CallDetails";
import { useConversationAvatar, useConversationAvatars, useMovingCopy } from "./conversation-avatars";
import { errorLine } from "../settings/error-message";
import { host } from "../../host";
import { useCaptions, useCaptionsOptions } from "../../state/captions";
import { useStageRef } from "./stage-visibility";
import { UnpairedStage, useUnpaired } from "../pairing/Unpaired";

import "./call-view.css";

/* The call as a stage (2026-10-10): the conversation's agent fills it, and what it says plays in a bubble, a chunk at
 * a time as the voice reaches it, the spoken words lit and the chunk before kept dim above. Between turns its
 * activity stands where the bubble was. The person has no picture: a bubble of their own rises at the stage's foot
 * while they speak. One agent: the call talks to one conversation at a time. The whole transcript is a button away
 * (TranscriptPanel). Its look is call-view.css.
 *
 * The agent is the conversation's creature (features/avatar/creature/), on the scene its seed rolls (features/avatar/
 * StageScene.tsx): a backdrop, and a wanted poster in its place while the room cannot reach it. The desk it used to work
 * at is off, as the design reference has it (sidevoice-web#476). */

/* The balloon, decided 2026-10-15: made of the agent's own skin (its colour, pale, its ink and its gloss), pushed left of
 * the agent with its tail out of its bottom-right corner toward it, three lines tall, a page at a time (the last page
 * turning only as far as its last line: PagedText fixed). */

/* The stage's look (`card`, the design reference's `.vcap.card`, T24–T36): the reply in a card, a page at a time, lit as the
 * voice says it. What the cards wear is StageCaptions': on the room's stage the lower third (decided 2026-12-03: one dark box at
 * the stage's foot, two lines, over the stage); on the desktop card's picture of the stage today's white card under the creature,
 * never over it (StageVoice places it), three lines tall. Where the stage is not a tile (the desktop card's title card and avatar)
 * the same cards dock over or under the card (DockedVoice). */
export type AgentLook = "balloon" | "card";

/** `on`, once it has held for `ms`; off as soon as it lets go. */
function useHeldFor(on: boolean, ms: number): boolean {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!on) { setHeld(false); return; }
    const timer = window.setTimeout(() => setHeld(true), ms);
    return () => window.clearTimeout(timer);
  }, [on, ms]);
  return on && held;
}

/** A card the person's turn cut in on (`cut`), as it goes: `away` (lifting) from the first moment of the cut, `gone` once it has lifted
 *  away. It stays away when the turn closes, until its reply sounds again (`sounding`: the voice took it up where it held it), not until
 *  the turn closes: a turn with words has the room withdraw the reply after those words are sent, so the card of a reply that will
 *  never sound again would come back for the seconds it lingers. */
function useCutAway(cut: boolean, sounding: boolean): { away: boolean; gone: boolean } {
  const [away, setAway] = useState(cut);
  const now = cut ? true : sounding ? false : away;
  if (now !== away) setAway(now);
  return { away: now, gone: useHeldFor(now, SENT_LEAVING_MS) };
}

/** One reply on the stage, in a speech balloon whose tail points down at the agent (call-view.css), or the stage's card:
 *  a few lines at a time (PagedText), lit as the voice says them, moving on with the words heard. `cut`: the person's
 *  turn took its place under the creature, so it lifts away, and is gone once it has (useCutAway): faded, it would still hold its
 *  room in the docked column's one cell (call-card.css), and the person's pill beside it would be as tall and as wide as the reply.
 *  `sounding`: the voice is saying this reply now; the card comes back, popping in, when it is. */
function AgentBubble({ turn, look = "balloon", cut = false, sounding = false, docked = false, captions }: { turn: AgentTurn; look?: AgentLook; cut?: boolean; sounding?: boolean;
  /** Docked over or under the desktop card's avatar (DockedVoice): no creature over the card for its tail to point at. */
  docked?: boolean;
  /** What the card wears (StageCaptions): the room's stage, the lower third; the desktop card, today's. */
  captions?: CaptionsLook }) {
  const { away, gone } = useCutAway(cut, sounding);
  if (look === "card") return gone ? null : <AgentCaption text={turn.text} spoken={turn.spoken} leaving={turn.leaving || away} tail={!docked} look={captions} />;
  return (
    <div className="speech-bubble stage-bubble" data-visible="" data-leaving={turn.leaving || undefined} aria-hidden="true" translate="no">
      <PagedText measure={turn.text} follow=".lit-heard" lines={3} turn="page" fixed>
        <LitText text={turn.text} spoken={turn.spoken} />
      </PagedText>
      {/* The bichos' gloss, as on their skin. */}
      <svg className="balloon-shine" viewBox="0 0 40 20" aria-hidden="true"><path d="M3 17Q5 4 24 3" /></svg>
      <BalloonTail shape="agent" />
    </div>
  );
}

/* Where the call is (decided 2026-10-15): the conversation's name in a display weight, and under it the machine it runs on
 * as a chip; across from them, on a desktop, what it is talked to with
 * — the voice's models; the agent's harness, model and effort stay a chip at the tile's foot. On a phone the name sits on
 * the tile's corner and the models are a dot only when one needs something. */
function AgentBadge({ stage }: { stage: StageConversation }) {
  if (!stage.row?.harness && !stage.row?.model) return null;
  const words = [stage.row?.model, stage.row?.effort].filter(Boolean).join(" · ");
  // Its own tooltip names the harness its icon stands for, then the words, which a narrow tile cuts short.
  return <Tooltip content={[harnessName(stage.row?.harness), words].filter(Boolean).join(" · ")}>
    <Badge size="stage" appearance="glass" className="stage-tag stage-badge" tabIndex={0} tooltip={false}
      icon={stage.row?.harness ? <HarnessIcon harness={stage.row.harness} size={12} /> : undefined}>
      <span>{words || harnessName(stage.row?.harness)}</span>
    </Badge>
  </Tooltip>;
}

/** The conversation's name over its machine, opening what the call runs on (CallDetails); above the tile on a desktop,
 *  on its corner on a phone. */
function StageName({ stage, className, tone, voice }: { stage: StageConversation; className: string; tone: string;
  voice: ReturnType<typeof useVoiceModels> }) {
  const Tag = className === "stage-title" ? "header" : "div";
  return (
    // Its own tint: above the tile on a desktop, outside the tile that carries it.
    <Tag className={className} translate="no" style={avatarTone(tone) as CSSProperties}>
      <StageHeading stage={stage} voice={voice} />
      {stage.mood === "holding" && <StageHolding stage={stage} t={translator()} />}
    </Tag>
  );
}

/** The agent's replies on the stage: the one sounding, followed as it is heard; once its last words are said it stays
 *  PAGE_MS, then leaves. A new reply over it: the one before lifts away at once (as the person's sent turn does).
 *
 *  The words go on five times a second while the voice says them: that draws the balloons and nothing around them, so the
 *  clock is here and not in the tile (its caller keeps `reading`, so captions turned on mid-reply pick it up where it is). */
function AgentBubbles({ reading, reply, sounding, messages, onUp, look, cut, docked, captions }: { reading: RefObject<Reading | null>; reply: ChatMessage | null; docked?: boolean;
  sounding: boolean; messages: ChatMessage[]; onUp: (up: boolean) => void; look?: AgentLook; cut?: boolean; captions?: CaptionsLook }) {
  const spokenTo = useSpokenFrom(reading, reply, sounding, messages);
  const turns = useAgentTurns(reply, spokenTo);
  // Whether a balloon is on the stage, for the agent to hold still under it (no idle pastime until it has gone).
  const up = turns.length > 0;
  useEffect(() => { onUp(up); }, [up, onUp]);
  useEffect(() => () => onUp(false), [onUp]);
  // Only the reply on the stage now can be the one sounding: an older one leaving is not made to come back by it.
  const now = reply ? reply.segment ?? String(reply.time) : null;
  return <>{turns.map((turn) => <AgentBubble key={turn.key} turn={turn} look={look} cut={cut} sounding={sounding && turn.key === now} docked={docked}
    captions={captions} />)}</>;
}

/** What is said, as the stage's cards: the agent's reply and the person's turn (the pill where their words will come, then
 *  what was sent), one turn's card at a time: the person's turn coming in lifts the agent's reply away, and a reply
 *  starting lifts away what was sent. The stage lays them (StageVoice: at its foot, or under the creature on the desktop card's
 *  picture of it); the desktop card docks them
 *  (DockedVoice). `reading`: the reply's clock, kept by the caller; `onUp`: told whether a reply's card is up.
 *
 *  Whose words show is the person's (state/captions.ts: both, only the agent's, only theirs): the agent's reply is not drawn when
 *  only theirs show (its reading is the caller's, so it is where the voice is when it shows again); the person's turn keeps its
 *  clocks and its spoken announcement ("Transcribing") when only the agent's show, drawing nothing (no pill, so no × on the
 *  stage, as with captions off). The room's stage wears the lower third (StageCaptions: one dark box at its foot, no names, the person's
 *  words in their lila); the desktop card (`plain`: its docked cards and its picture of the stage) keeps today's white cards. */
function VoiceCards({ stage, conversation, reply, reading, onUp, t, docked = false, plain = docked }: { stage: StageConversation; conversation: ConversationView; reply: ChatMessage | null; docked?: boolean;
  plain?: boolean; reading: RefObject<Reading | null>; onUp: (up: boolean) => void; t: Translate }) {
  const pending = !!conversation.pendingText || !!conversation.pendingPhase;
  const { who } = useCaptionsOptions();
  const captions: CaptionsLook = plain ? "card" : "lower-third";
  return <>
    {who !== "me" && <AgentBubbles key={stage.threadId} reading={reading} reply={reply} sounding={stage.speaking} messages={conversation.messages} onUp={onUp}
      look="card" cut={pending} docked={docked} captions={captions} />}
    <PersonTurn conversation={conversation} t={t} look="card" cut={!!reply && stage.speaking} captions={captions} unseen={who === "agent"} />
  </>;
}

/** The agent cannot receive what the person says: the words, and why and what to do when the core says (ParticipantView.detail
 *  carries the reason and its remedy). Not the resting look: the slashed tray in the state's mustard, with the words in the
 *  ink's colour, laid in the title block under the name and machine (StageName), so it never covers the name nor the balloons. */
function StageHolding({ stage, t }: { stage: StageConversation; t: Translate }) {
  return <Text className="stage-holding" announce="polite"><Text as="span" className="stage-holding-line"><StateGlyph kind="holding" size={14} />{t("state.holding")}</Text>
    {stage.row?.detail && <span className="stage-holding-why" translate="no">{stage.row.detail}</span>}</Text>;
}

/** The room's errors (#error is the runtime's id), as people read them: what was raw about one is behind its Details.
 *  Laid over the top of the stage, over its title rather than the call (decided 2026-10-15), never pushing anything,
 *  and closed by the person. The box stays in the page so what appears in it is read out at once. */
function BootError() {
  const t = translator();
  const error = useRoomStore((state) => state.bootError);
  const store = useContext(RoomStoreContext);
  return <div id="error" className="stage-error" role="alert" hidden={!error}>
    {error && <Alert tone="danger" title={errorLine(error)} details={error.details}
      onDismiss={() => store?.patch({ bootError: null })} dismissLabel={t("ui.close")} />}
  </div>;
}

function posterWords(t: Translate): PosterWords {
  return { title: t("stage.poster.title"), status: t("stage.poster.status"), fine: [t("stage.poster.fine1"), t("stage.poster.fine2"), t("stage.poster.fine3")] };
}

/** The stage. */
export function CallStage() {
  const t = translator();
  const stage = useStageConversation();
  const showConversations = useCallLayout((state) => state.showConversations);
  // A phone keeps the transcript's button in the tile's corner; a desktop has it at the bar's right (CallToolbar).
  const narrow = useMedia(NARROW_QUERY);
  // What the call runs on, behind the title (CallDetails); and whether a voice model needs something, for its dot.
  const voice = useVoiceModels();
  // Captions off (the call bar's toggle): no balloons on the stage; the transcript keeps everything said.
  const captions = useCaptions();
  // The choose screen is the room's stage with nothing on it: it keeps the desktop card from opening over it.
  const emptyRef = useStageRef<HTMLDivElement>(true, true);
  // A device paired with nothing: the stage is that state, whatever else it would show (features/pairing/Unpaired.tsx).
  const unpaired = useUnpaired();

  if (unpaired) {
    return (
      <section className="call-stage" aria-label={t("stage.label")}>
        <BootError />
        <UnpairedStage ref={emptyRef} text={unpaired}>{narrow && <TranscriptEntry />}</UnpairedStage>
      </section>
    );
  }
  if (!stage.threadId) {
    return (
      <section className="call-stage" aria-label={t("stage.label")}>
        <BootError />
        <div ref={emptyRef} className="stage-tile stage-empty">
          <Text>{t("stage.empty")}</Text>
          <Button variant="primary" className="stage-choose" onClick={showConversations}><ConversationsIcon />{t("stage.chooseConversation")}</Button>
          {narrow && <TranscriptEntry />}
        </div>
      </section>
    );
  }
  const tone = avatarColor(avatarFor(stage.threadId));
  return (
    <section className="call-stage" aria-label={t("stage.label")}>
        <BootError />
      {/* Named above the tile where the room has no header (a desktop), in place of the tile's own name. */}
      <StageName stage={stage} className="stage-title" tone={tone} voice={voice} />
      <StageTile />
    </section>
  );
}

/** The stage's tile in its slot: the conversation's agent on its scene, its balloons, its badge. The room's, and the
 *  desktop's floating card's picture-in-picture (`card`: the tile alone, 16:9 whatever the window, without the name on
 *  its corner or the transcript's button, which the card has elsewhere or not at all). */
export function StageTile({ card = false }: { card?: boolean }) {
  const t = translator();
  const stage = useStageConversation();
  const sceneRef = useSceneScale();
  // The agent is its conversation's one state, the one its thumbnails show too (conversation-avatars.ts); the stage
  // tells it when its reply's card is up, for it to hold still and show as speaking while its words are there.
  const avatars = useConversationAvatars();
  const avatar = useConversationAvatar(stage.threadId);
  const holdStill = useCallback((up: boolean) => { if (stage.threadId) avatars.hold(stage.threadId, up); }, [avatars, stage.threadId]);
  // The stage's agent moves (where the GPU moves it): it takes up its pastimes.
  useMovingCopy(stage.threadId);
  const conversation = useRoomStore((state) => state.conversation);
  const reply = stage.isTarget ? conversation.saying ?? null : null;
  const reading = useRef<Reading | null>(null);
  useReadingClock(reading, reply, stage.speaking, conversation.messages);
  const narrow = useMedia(NARROW_QUERY);
  const voice = useVoiceModels();
  // Captions off (the call bar's toggle): no balloons on the stage; the transcript keeps everything said.
  const captions = useCaptions();
  // The room's stage, for the desktop app's floating card (stage-visibility.ts): not the card's own picture of it.
  const stageRef = useStageRef<HTMLDivElement>(!card);
  // The voice it hears while it listens: the person's microphone, as the room measures it (0–100).
  const hearLevel = useMemo<MouthLevel | undefined>(() => {
    const mic = typeof window === "undefined" ? undefined : window.sidevoiceUI?.micLevel;
    return mic ? (paint) => mic.subscribe((value) => paint(value / 100)) : undefined;
  }, []);
  // The stage's framing: the creature drawn there solves it; the desktop card's cards ask it for room under it (StageVoice).
  const frame = useStageFrame();
  // Where its feet stand (a share of the scene's height) once the framing settles: the backdrop's ground line is painted there.
  const [ground, setGround] = useState<number | undefined>();
  const onGround = useCallback((share: number | null) => setGround(share ?? undefined), []);
  // No conversation: the room's stage draws its tile of the agent to come (UnpairedStage); the desktop card's picture draws that same
  // tile, with the stage's words for it and none of the room's buttons (operator, 2026-12-04: the picture is the stage in small).
  const unpaired = useUnpaired();
  if (!stage.threadId) return card ? <UnpairedStage text={unpaired ?? t("stage.empty")} action={false} /> : null;
  const tone = avatarColor(avatarFor(stage.threadId));
  return (
      /* The tile keeps its form factor's shape, as a slide does: as large as the room allows, centred, the app's own
          background around it (useSceneScale fits it in its slot; call-view.css names the shapes). What the tile says —
          the name, the voice models, the replies, the badge — is laid on the tile, at its corners. */
      <div ref={sceneRef} className="stage-slot">
      <div ref={stageRef} className="stage-tile" data-mood={avatar.mood} data-app={host().identity.build ? "" : undefined} data-card={card || undefined} style={avatarTone(tone) as CSSProperties}>
        <StageFigure seed={stage.threadId} state={avatar} ground={ground} frame={frame} poster={{ words: posterWords(t), language: uiLanguage() }}
          mouthLevel={avatars.mouth(stage.threadId)} hearLevel={hearLevel} label={t("stage.agentState", { title: stage.title, state: moodText(stage.mood, t) })} />
        {!card && <StageName stage={stage} className="stage-name" tone={tone} voice={voice} />}
        {/* Working is said only to assistive tech here: the sidebar shows it. Not in the floating card (FLOATING-CARD-SPEC, "What
            the card leaves out"): its page has no .sr-only rule, so it would show over the creature; its figure label and state
            line carry it. */}
        {!card && stage.mood === "working" && <VisuallyHidden as="p" announce="polite">{t("stage.working")}</VisuallyHidden>}
        {/* The agent's harness, model and effort, at the tile's foot (it gives the stage its touch: operator, 2026-10-15). */}
        <div className="stage-tags"><AgentBadge stage={stage} /></div>
        {/* What is said (the lower third at the stage's foot; the desktop card's under the creature): one turn's card at a time, the newer sending the older away. Its own
            conversation's: another one on the stage starts with none of the replies before it. */}
        <StageVoice frame={frame} turn={avatar.mood === "speaking" || avatar.mood === "listening" ? avatar.mood : null} phone={narrow && !card} onGround={onGround} plain={card}>
          {captions && <VoiceCards stage={stage} conversation={conversation} reply={reply} reading={reading} onUp={holdStill} t={t} plain={card} />}
        </StageVoice>
        {narrow && !card && <TranscriptEntry />}
      </div>
      </div>
  );
}

/** The call's conversation's voice text, apart from a tile: the stage's own cards (the agent's reply, the person's pill and
 *  what was sent) docked in a column over or under the desktop card's title card and avatar, as the design reference docks
 *  them (T23), where the stage lays them under a creature by its framing. Nothing is measured or placed here: the caller's
 *  column is their place (call-card.css). `look`: what they wear — today's white cards (the title card), or the room's lower third
 *  (the avatar, operator 2026-12-04, decided: its column is then the stage's voice layer in that look, stage-voice.css). */
export function DockedVoice({ look = "card" }: { look?: CaptionsLook }) {
  const t = translator();
  const stage = useStageConversation();
  const avatars = useConversationAvatars();
  const holdStill = useCallback((up: boolean) => { if (stage.threadId) avatars.hold(stage.threadId, up); }, [avatars, stage.threadId]);
  const conversation = useRoomStore((state) => state.conversation);
  const reply = stage.isTarget ? conversation.saying ?? null : null;
  const reading = useRef<Reading | null>(null);
  useReadingClock(reading, reply, stage.speaking, conversation.messages);
  if (!stage.threadId) return null;
  return <VoiceCards stage={stage} conversation={conversation} reply={reply} reading={reading} onUp={holdStill} t={t} docked plain={look === "card"} />;
}
