import { Fragment, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { IconButton, IconSwap, Text, Tooltip, VisuallyHidden } from "@sidevoice/ui/primitives";
import { PauseRecordingIcon, PlayRecordingIcon } from "@sidevoice/ui/icons";
import type { VoiceTake } from "@sidevoice/voice";
import { takeMs } from "./take-audio";
import { VoiceBars, VOICE_PITCH } from "../conversation/VoiceBars";
import { createTakePlayer, takeColumns } from "./take-audio";
import { seconds } from "./try-time";
import type { Translate } from "../../i18n/translator";
import "./try-take.css";

/* A try's take, once the try is over (transcription's in its try block, the end of turn's in its own card): the whole
 * of it as a waveform, from the moment the voice listened to the moment it stopped — the end of turn's with where
 * speech started, the pauses within a turn and where the voice ended it; transcription's with its start and its stop
 * only, as it ends no turn (`turns`, decided 2026-10-15) — Play, and a click, a drag or the arrow keys to move in it. It
 * plays from memory and goes with the try (TryState.take, TurnTrial.take): nothing of it is sent or kept.
 *
 * Its marks are said in words as well (the line under it, which the waveform's slider names as its description), and
 * the slider says where it stands and how long it lasts. React draws the take and its marks; where it stands — the
 * playhead, the part played, the clock and the slider's value — is written here, after each render and, while it plays,
 * frame by frame, never through a render.
 *
 * Drawn as a voice note (T29): one raised capsule (try-take.css) holding Play — the IconButton, a circle concentric with the
 * capsule's round ends — the waveform and the clock. Play turns into Pause by IconSwap's turn (the two icons crossfade in one
 * cell as they turn a quarter, back the way they came on the way back; pressed, the icon winds a little first); the
 * capsule's edge takes the accent while it plays; the playhead shows once the take has been played or moved in (or the
 * slider has keyboard focus), so a take at rest is the capsule, Play, the bars and the clock. */

/** The take's columns are the live wave's (VoiceBars): one every `VOICE_PITCH.cell` px. */
const CELL = VOICE_PITCH.cell;
/** How far an arrow key moves, and Page Up or Down. */
const STEP_MS = 500;
const PAGE_MS = 2000;
/** The playhead's fade (try-take.css, --sv-dur-fast): at rest again it fades where it stood, then goes back unseen. */
const HEAD_FADE_MS = 120;

type Mark = { kind: "speech" | "pause" | "end"; text: string };

/** Play's role in the capsule: tonal until the human decides (Product/Settings/TryTake › Play options shows the three). */
export type TakePlay = "tonal" | "primary" | "ghost";

/** `turns`: whether the voice's turns are marked in it (the end of turn's try); without them, only its ends are.
 *  `inline`: drawn in the try's first row, where the live level was (Play, the waveform and the clock): no title, its
 *  marks in words only for assistive tech (TakeKey says what the colours are). Each mark names itself on hover either way.
 *  `play`: Play's role (TakePlay); the catalogue's options only. */
export function TryTake({ take, id, turns = true, inline = false, play = "tonal", t }: { take: VoiceTake; id: string; turns?: boolean; inline?: boolean; play?: TakePlay; t: Translate }) {
  const length = takeMs(take);
  const marked = turns ? take.turns : [];
  const player = useMemo(() => createTakePlayer(take), [take]);
  // Unmounted, or another take: the player stops and lets go of its copy.
  useEffect(() => () => player.release(), [player]);
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  const wave = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLSpanElement>(null);
  const played = useRef<HTMLSpanElement>(null);
  const clock = useRef<HTMLSpanElement>(null);
  /** The tenth of a second the clock and the slider's value say now (-1: to be said). */
  const said = useRef(-1);
  useEffect(() => {
    const follow = () => { setPlaying(player.playing); setAt(player.position()); };
    // Another take starts where its player stands, still at its start, and its clock and length are said anew.
    said.current = -1;
    follow();
    return player.subscribe(follow);
  }, [player]);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const node = wave.current;
    if (!node) return;
    // Recounted only when the width changes by a whole column: a pixel or two (the row reflowing) keeps the bars still.
    const observer = new ResizeObserver(([entry]) => { const next = Math.round(entry.contentRect.width); setWidth((now) => (Math.abs(next - now) >= CELL ? next : now)); });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const count = width ? Math.max(16, Math.floor(width / CELL)) : 64;
  const columns = useMemo(() => takeColumns(take, count), [take, count]);

  const share = (ms: number) => (length > 0 ? Math.max(0, Math.min(1, ms / length)) : 0);
  const percent = (ms: number) => `${share(ms) * 100}%`;
  const clip = (ms: number) => `inset(0 ${100 - share(ms) * 100}% 0 0)`;
  const valueOf = (ms: number) => Math.round(ms / 100) / 10;
  const valueText = (ms: number) => t("take.at", { at: seconds(ms), total: seconds(length) });

  // Played, or moved in: the playhead shows (try-take.css).
  const started = playing || at > 0;
  const placeHead = (ms: number) => head.current?.style.setProperty("left", percent(ms));
  /** Where it stands, written into the page: the playhead and the part played; the clock and the slider's value only
   *  when the tenth of a second they say changes. At rest again (played to its end, or back at its start), the playhead
   *  is left where it stood while it fades, unless the slider has focus (where it stays in sight): it never snaps back
   *  across the take as it goes. */
  const show = (ms: number) => {
    if (started || document.activeElement === wave.current) placeHead(ms);
    played.current?.style.setProperty("clip-path", clip(ms));
    const tenth = Math.round(ms / 100);
    if (tenth === said.current) return;
    said.current = tenth;
    if (clock.current) clock.current.textContent = seconds(ms);
    wave.current?.setAttribute("aria-valuenow", String(valueOf(ms)));
    wave.current?.setAttribute("aria-valuetext", valueText(ms));
  };
  // Still: where it was left, after each render (a new width, a seek, a pause, the end).
  useLayoutEffect(() => { if (!playing) show(at); });
  // At rest again: once faded, the playhead goes back to the start, unseen.
  useEffect(() => {
    if (started) return;
    const timer = setTimeout(() => placeHead(at), HEAD_FADE_MS);
    return () => clearTimeout(timer);
  }, [started, at]);
  // Playing: each frame.
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const tick = () => { show(player.position()); frame = requestAnimationFrame(tick); };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, player]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = () => { if (player.playing) player.pause(); else void player.play().catch(() => {}); };
  const seekBy = (ms: number) => player.seek(player.position() + ms);
  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    const moves: Record<string, () => void> = {
      ArrowLeft: () => seekBy(-STEP_MS), ArrowDown: () => seekBy(-STEP_MS),
      ArrowRight: () => seekBy(STEP_MS), ArrowUp: () => seekBy(STEP_MS),
      PageDown: () => seekBy(-PAGE_MS), PageUp: () => seekBy(PAGE_MS),
      Home: () => player.seek(0), End: () => player.seek(length),
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    move();
  }
  // A press on the waveform moves there, and a drag follows the pointer until it lets go.
  const dragging = useRef(false);
  const seekAt = (x: number) => {
    const box = wave.current?.getBoundingClientRect();
    if (box && box.width > 0) player.seek(((x - box.left) / box.width) * length);
  };
  function pointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    dragging.current = true;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    seekAt(event.clientX);
  }
  const pointerMove = (event: PointerEvent<HTMLDivElement>) => { if (dragging.current) seekAt(event.clientX); };
  const pointerUp = (event: PointerEvent<HTMLDivElement>) => {
    dragging.current = false;
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };

  // The marks in words, in the order they came: each turn's speech, its pauses, its end; none but its length where
  // its turns are not marked.
  const marks: Mark[] = marked.flatMap((turn) => [
    { kind: "speech" as const, text: t("take.speech", { s: seconds(turn.speech_ms) }) },
    ...turn.pauses.map((pause) => ({ kind: "pause" as const, text: t("take.pause", { from: seconds(pause.from_ms), to: seconds(pause.to_ms) }) })),
    ...(turn.end_ms != null ? [{ kind: "end" as const, text: t("take.end", { s: seconds(turn.end_ms) }) }] : []),
  ]);
  const described = useId();

  // Its title names it (read, never seen, where it sits inline in a try's row); the marks in words describe its slider.
  const words = <>
    <Text as="span">{t("take.length", { s: seconds(length) })}</Text>
    {marks.length ? marks.map((mark, index) => <Text as="span" key={index} data-kind={mark.kind}><span className="try-take-key" aria-hidden />{mark.text}</Text>)
      : turns && <Text as="span">{t("take.noSpeech")}</Text>}
  </>;
  return <figure className="try-take" id={id} aria-labelledby={id + "-title"} data-inline={inline || undefined} data-playing={playing || undefined} data-started={started || undefined}>
    {inline ? <VisuallyHidden as="div" id={id + "-title"}>{t("take.title")}</VisuallyHidden>
      : <Text as="div" className="try-take-title" tone="muted" id={id + "-title"}>{t("take.title")}</Text>}
    <div className="try-take-player">
      <IconButton variant={play} tone={play === "ghost" ? "accent" : undefined} size="sm" shape="circle" id={id + "-play"} label={t("take.play")} aria-pressed={playing} onClick={toggle}>
        {/* Both icons in one cell, the one not shown faded, smaller and blurred: Play and Pause turn into each other, never swap. */}
        <IconSwap motion="rotate" show={playing ? "pause" : "play"} faces={{ play: <PlayRecordingIcon />, pause: <PauseRecordingIcon /> }} />
      </IconButton>
      <div ref={wave} className="try-take-wave" id={id + "-wave"} role="slider" tabIndex={0} aria-label={t("take.position")} aria-describedby={described}
        aria-valuemin={0} aria-valuemax={valueOf(length)}
        onKeyDown={keyDown} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={pointerUp}>
        <VoiceBars variant="take" className="try-take-bars" columns={columns} />
        <span ref={played} className="try-take-played" aria-hidden><VoiceBars variant="take" className="try-take-bars" columns={columns} /></span>
        {marked.map((turn) => <Fragment key={turn.turn_id}>
          {turn.pauses.map((pause) => <Tooltip key={pause.from_ms} content={t("take.pause", { from: seconds(pause.from_ms), to: seconds(pause.to_ms) })}><span className="try-take-pause" data-kind="pause" aria-hidden
            style={{ left: percent(pause.from_ms), width: `${(share(pause.to_ms) - share(pause.from_ms)) * 100}%` }} /></Tooltip>)}
          <Tooltip content={t("take.speech", { s: seconds(turn.speech_ms) })}><span className="try-take-mark" data-kind="speech" aria-hidden style={{ left: percent(turn.speech_ms) }} /></Tooltip>
          {turn.end_ms != null && <Tooltip content={t("take.end", { s: seconds(turn.end_ms) })}><span className="try-take-mark" data-kind="end" aria-hidden style={{ left: percent(turn.end_ms) }} /></Tooltip>}
        </Fragment>)}
        <span ref={head} className="try-take-head" aria-hidden />
      </div>
      <Text as="span" className="try-take-clock" tone="muted" aria-hidden><span ref={clock} /> / {seconds(length)} s</Text>
    </div>
    {/* Inline with turns: what the colours mean, as the recording's own caption (TakeKey). */}
    {inline && turns && <TakeKey t={t} />}
    {inline ? <VisuallyHidden as="p" id={described}>{words}</VisuallyHidden>
      : <Text className="try-take-marks" size="xs" tone="muted" weight="regular" id={described}>{words}</Text>}
  </figure>;
}

/** What the take's mark colours mean, in one quiet line: the inline take's caption, under its capsule. */
function TakeKey({ t }: { t: Translate }) {
  return <Text className="try-take-key-line" size="xs" tone="muted" weight="regular" aria-hidden>
    <Text as="span" data-kind="speech"><span className="try-take-key" />{t("take.keySpeech")}</Text>
    <Text as="span" data-kind="pause"><span className="try-take-key" />{t("take.keyPause")}</Text>
    <Text as="span" data-kind="end"><span className="try-take-key" />{t("take.keyEnd")}</Text>
  </Text>;
}
