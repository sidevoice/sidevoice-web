import { useCallback, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from "react";
import { Alert, Button, Text, VisuallyHidden } from "@sidevoice/ui/primitives";
import { ConversationsIcon, StateGlyph } from "@sidevoice/ui/icons";
import { NARROW_QUERY, useCallLayout, useMedia } from "../../state/call-layout";
import { RoomStoreContext, useRoomStore } from "../../state/room-store";
import type { ChatMessage, ConversationView } from "../../state/room-types";
import { avatarFor, avatarTone } from "../avatar/avatar-spec";
import { avatarColor } from "../avatar/bicho-draw";
import { useSceneScale } from "../avatar/StageScene";
import type { PosterWords } from "../avatar/WantedPoster";
import type { MouthLevel } from "../avatar/avatar-state";
import { uiLanguage, translator, type Translate } from "../../i18n/translator";
import { moodText } from "./conversation-state";
import { SENT_LEAVING_MS, useAgentTurns, useReadingClock, useSpokenFrom, type AgentTurn } from "./speech-reading";
import type { Reading } from "./speech-chunks";
import { useStageConversation, type StageConversation } from "./stage-view";
import { AgentCaption, type CaptionsLook } from "./StageCaptions";
import { StageFigure } from "./StageFigure";
import { PersonTurn } from "./PersonTurn";
import { PageCaptions, StageVoice, useStageFrame, useWordsFace } from "./StageVoice";
import { TranscriptEntry } from "./TranscriptEntry";
import { useVoiceModels } from "./VoiceModels";
import { StageHeading } from "./CallDetails";
import { useConversationAvatar, useConversationAvatars, useMovingCopy } from "./conversation-avatars";
import { errorLine } from "../settings/error-message";
import { host } from "../../host";
import { useCaptions, useCaptionsOptions } from "../../state/captions";
import { useStageRef } from "./stage-visibility";
import { UnpairedStage, useUnpaired } from "../pairing/Unpaired";

import "./call-view.css";

/* The call as a stage (2026-10-10): the conversation's agent stands on the plain page and what it says is written under it, two
 * lines at a time as the voice reaches them, the words to come in a quieter ink. The person has no picture: their pill, then
 * their words, take the same place. One agent: the call talks to one conversation at a time. The whole transcript is a button
 * away (TranscriptPanel), at the end of the band that names the conversation. Its look is call-view.css.
 *
 * The room's stage is three things one over another (side by side where the window is short: a phone on its side): the band, the
 * agent's tile and the captions' row. The row keeps its height whether or not anything is said, with captions on or off, so the
 * creature is framed once for a window and nothing said ever reaches its face (decided 2026-12-22).
 *
 * The agent is the conversation's creature (features/avatar/creature/), with nothing behind it, and a wanted poster in its place
 * while the room cannot reach it. */

/* What is said, by who draws it (StageCaptions): on the stage, large ink straight on the page, under the creature, and so on the desktop
 * card's picture of it (the picture-in-picture). Where the card has no stage (its title card and its avatar) the same words dock over or
 * under it in the transcript's bubbles, for there is no page behind them (DockedVoice). */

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

/** One reply on the stage, as the stage's card: a few lines at a time (PagedText), lit as the voice says them, moving on with the
 *  words heard. `cut`: the person's
 *  turn took its place under the creature, so it lifts away, and is gone once it has (useCutAway): faded, it would still hold its
 *  room in the docked column's one cell (call-card.css), and the person's pill beside it would be as tall and as wide as the reply.
 *  `sounding`: the voice is saying this reply now; the card comes back, popping in, when it is. */
function AgentBubble({ turn, cut = false, sounding = false, captions }: { turn: AgentTurn; cut?: boolean; sounding?: boolean;
  /** What it wears (StageCaptions): on the stage, ink on the page; docked, a bubble. */
  captions?: CaptionsLook }) {
  const { away, gone } = useCutAway(cut, sounding);
  return gone ? null : <AgentCaption text={turn.text} spoken={turn.spoken} leaving={turn.leaving || away} look={captions} />;
}

/** The band over the stage, as tall as every top band: the conversation's name over its machine and its agent's model, opening what the call runs on
 *  (CallDetails), and the transcript's button at its end, where the transcript opens. With no conversation, the button alone. */
function StageBand({ stage }: { stage?: StageConversation }) {
  // What the call runs on, behind the title (CallDetails); and whether a voice model needs something, for its dot.
  const voice = useVoiceModels();
  return (
    <header className="stage-band">
      {stage && <div className="stage-title" translate="no">
        <StageHeading stage={stage} voice={voice} />
        {stage.mood === "holding" && <StageHolding stage={stage} t={translator()} />}
      </div>}
      <TranscriptEntry />
      <BootError />
    </header>
  );
}

/** The agent's replies on the stage: the one sounding, followed as it is heard; once its last words are said it stays
 *  PAGE_MS, then leaves. A new reply over it: the one before lifts away at once (as the person's sent turn does).
 *
 *  The words go on five times a second while the voice says them: that draws the cards and nothing around them, so the
 *  clock is here and not in the tile (its caller keeps `reading`, so captions turned on mid-reply pick it up where it is). */
function AgentBubbles({ reading, reply, sounding, messages, onUp, cut, captions }: { reading: RefObject<Reading | null>; reply: ChatMessage | null;
  sounding: boolean; messages: ChatMessage[]; onUp: (up: boolean) => void; cut?: boolean; captions?: CaptionsLook }) {
  const spokenTo = useSpokenFrom(reading, reply, sounding, messages);
  const turns = useAgentTurns(reply, spokenTo);
  // Whether a reply's card is on the stage, for the agent to hold still under it (no idle pastime until it has gone).
  const up = turns.length > 0;
  useEffect(() => { onUp(up); }, [up, onUp]);
  useEffect(() => () => onUp(false), [onUp]);
  // Only the reply on the stage now can be the one sounding: an older one leaving is not made to come back by it.
  const now = reply ? reply.segment ?? String(reply.time) : null;
  return <>{turns.map((turn) => <AgentBubble key={turn.key} turn={turn} cut={cut} sounding={sounding && turn.key === now} captions={captions} />)}</>;
}

/** What is said, as the stage's cards: the agent's reply and the person's turn (the pill where their words will come, then
 *  what was sent), one turn's card at a time: the person's turn coming in lifts the agent's reply away, and a reply
 *  starting lifts away what was sent. The stage lays them in its captions' row (PageCaptions), and the desktop
 *  card's formats with no stage dock them (DockedVoice). `reading`: the reply's clock, kept by the caller; `onUp`: told whether a reply's card is up.
 *
 *  Whose words show is the person's (state/captions.ts: both, only the agent's, only theirs): the agent's reply is not drawn when
 *  only theirs show (its reading is the caller's, so it is where the voice is when it shows again); the person's turn keeps its
 *  clocks and its spoken announcement ("Transcribing") when only the agent's show, drawing nothing (no pill, so no × on the
 *  stage, as with captions off). The stage writes them on the page (no box, no names, the person's words in their violet);
 *  docked, they are bubbles (`look`). */
function VoiceCards({ stage, conversation, reply, reading, onUp, look }: { stage: StageConversation; conversation: ConversationView; reply: ChatMessage | null;
  look: CaptionsLook; reading: RefObject<Reading | null>; onUp: (up: boolean) => void }) {
  const pending = !!conversation.pendingText || !!conversation.pendingPhase;
  const { who } = useCaptionsOptions();
  return <>
    {who !== "me" && <AgentBubbles key={stage.threadId} reading={reading} reply={reply} sounding={stage.speaking} messages={conversation.messages} onUp={onUp}
      cut={pending} captions={look} />}
    <PersonTurn conversation={conversation} cut={!!reply && stage.speaking} captions={look} unseen={who === "agent"} />
  </>;
}

/** The agent cannot receive what the person says: the words, and why and what to do when the core says (ParticipantView.detail
 *  carries the reason and its remedy). Not the resting look: the slashed tray in the state's mustard, with the words in the
 *  ink's colour, hung from the band under the name and machine (StageBand): it moves nothing as it comes and goes, and stays clear
 *  of the creature and of what is said. */
export function StageHolding({ stage, t }: { stage: StageConversation; t: Translate }) {
  return <Text className="stage-holding" announce="polite"><Text as="span" className="stage-holding-line"><StateGlyph kind="holding" size={14} />{t("state.holding")}</Text>
    {stage.row?.detail && <span className="stage-holding-why" translate="no">{stage.row.detail}</span>}</Text>;
}

/** The room's errors (#error is the runtime's id), as people read them: what was raw about one is behind its Details.
 *  Hung from the band over the top of the creature, clear of the title and the transcript's button, never pushing anything,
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
  // The choose screen is the room's stage with nothing on it: it keeps the desktop card from opening over it.
  const emptyRef = useStageRef<HTMLDivElement>(true, true);
  // A device paired with nothing: the stage is that state, whatever else it would show (features/pairing/Unpaired.tsx).
  const unpaired = useUnpaired();
  const here = !unpaired && !!stage.threadId;
  return (
    <section className="call-stage" aria-label={t("stage.label")} data-empty={here ? undefined : ""}>
      <StageBand stage={here ? stage : undefined} />
      {unpaired ? <UnpairedStage ref={emptyRef} text={unpaired} />
        : here ? <StageTile />
        : <div ref={emptyRef} className="stage-tile stage-empty">
          <Text>{t("stage.empty")}</Text>
          <Button variant="primary" className="stage-choose" onClick={showConversations}><ConversationsIcon />{t("stage.chooseConversation")}</Button>
        </div>}
    </section>
  );
}

/** The stage's tile in its slot, the conversation's agent on it, and under it the captions' row with what is said. The room's, and
 *  the desktop's floating card's picture-in-picture (`card`), which is the same, small. */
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
  // Captions off (the call bar's toggle): nothing written on the stage; the transcript keeps everything said.
  const captions = useCaptions();
  // The room's stage, for the desktop app's floating card (stage-visibility.ts): not the card's own picture of it.
  const stageRef = useStageRef<HTMLDivElement>(!card);
  // The voice it hears while it listens: the person's microphone, as the room measures it (0–100).
  const hearLevel = useMemo<MouthLevel | undefined>(() => {
    const mic = typeof window === "undefined" ? undefined : window.sidevoiceUI?.micLevel;
    return mic ? (paint) => mic.subscribe((value) => paint(value / 100)) : undefined;
  }, []);
  // The stage's framing: the creature drawn there solves it (StageVoice asks).
  const frame = useStageFrame();
  // Where its feet stand (a share of the scene's height) once the framing settles: the light its state casts is anchored there.
  const [ground, setGround] = useState<number | undefined>();
  const onGround = useCallback((share: number | null) => setGround(share ?? undefined), []);
  // No conversation: the room's stage draws its tile of the agent to come (UnpairedStage); the desktop card's picture draws that same
  // tile, with the stage's words for it and none of the room's buttons (operator, 2026-12-04: the picture is the stage in small).
  const unpaired = useUnpaired();
  if (!stage.threadId) return card ? <UnpairedStage text={unpaired ?? t("stage.empty")} action={false} /> : null;
  const tone = avatarColor(avatarFor(stage.threadId));
  const said = captions && <VoiceCards stage={stage} conversation={conversation} reply={reply} reading={reading} onUp={holdStill} look="page" />;
  return <>
    {/* The tile keeps its form factor's shape, as large as the room allows, centred (useSceneScale fits it in its slot;
        call-view.css names the shapes). */}
    <div ref={sceneRef} className="stage-slot">
      <div ref={stageRef} className="stage-tile" data-mood={avatar.mood} data-app={host().identity.build ? "" : undefined} style={avatarTone(tone) as CSSProperties}>
        <StageFigure seed={stage.threadId} state={avatar} ground={ground} frame={frame} poster={{ words: posterWords(t), language: uiLanguage() }}
          mouthLevel={avatars.mouth(stage.threadId)} hearLevel={hearLevel} label={t("stage.agentState", { title: stage.title, state: moodText(stage.mood, t) })} />
        {/* Working is said only to assistive tech here: the sidebar shows it. */}
        {stage.mood === "working" && <VisuallyHidden as="p" announce="polite">{t("stage.working")}</VisuallyHidden>}
        <StageVoice frame={frame} handset={narrow && !card} onGround={onGround} />
      </div>
    </div>
    {/* In a row of its own under the creature: one turn's words at a time, the newer sending the older away. Its own conversation's:
        another one on the stage starts with none of the replies before it. */}
    <PageCaptions>{said}</PageCaptions>
  </>;
}

/** The call's conversation's voice text, apart from a stage: the agent's reply, the person's pill and
 *  what was sent, docked in a column over or under the desktop card's title card and avatar, as the design reference docks
 *  them (T23). Nothing is measured or placed here: the caller's
 *  column is their place (call-card.css). `look`: how they are laid — cards three lines tall (the title card), or the lower third
 *  (the avatar, operator 2026-12-04, decided: subtitles, two lines); both in the transcript's bubbles, for their ground, in the type
 *  the stage writes them in (stage-voice.css). */
export function DockedVoice({ look = "card" }: { look?: CaptionsLook }) {
  const stage = useStageConversation();
  const avatars = useConversationAvatars();
  const holdStill = useCallback((up: boolean) => { if (stage.threadId) avatars.hold(stage.threadId, up); }, [avatars, stage.threadId]);
  const conversation = useRoomStore((state) => state.conversation);
  const reply = stage.isTarget ? conversation.saying ?? null : null;
  const reading = useRef<Reading | null>(null);
  useReadingClock(reading, reply, stage.speaking, conversation.messages);
  useWordsFace();
  if (!stage.threadId) return null;
  return <VoiceCards stage={stage} conversation={conversation} reply={reply} reading={reading} onUp={holdStill} look={look} />;
}
