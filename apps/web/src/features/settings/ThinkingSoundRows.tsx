import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Button, IconSwap, ProgressBar, Row, Select, Slider, TextSwap } from "@sidevoice/ui/primitives";
import { StopIcon, TryIcon } from "@sidevoice/ui/icons";
import type { MessageKey, Translate } from "../../i18n/translator";
import { uiLocale } from "../../i18n/locale";
import { THINKING_SOUNDS, THINKING_SOUND_GAIN, THINKING_SOUND_INTERVAL_SCALES, scaledInterval, thinkingSound, thinkingSoundIntervalScale } from "../../services/thinking-sounds";
import { previewThinkingSound, type ThinkingSoundLoop } from "../../services/thinking-sound";

/* Settings → Call, under the thinking sound's when: which sound, how loud, how often, and a try of it. Off ("No"), the rows
 * stay in view, disabled. The volume is an offset from the sound's own level (0 dB: as it is), and the frequency a factor on
 * the sound's own gaps between plays (1: its own cadence), read as the gaps it makes for the sound chosen ("every 7–10 s");
 * each with ↺ to bring it back, as a shortcut's default is brought back. The try plays the sound for about TRY_SECONDS at
 * the volume and frequency set, in this page (services/thinking-sound.ts `previewThinkingSound`): another sound starts it
 * again from the beginning, another volume or frequency applies at once, and the sound turned off, the section left or
 * Settings closed stop it.
 *
 * Drawn as every settings row is (T21): a Row each, its control in the field's column — the Select, then the volume and the
 * frequency on the module's Slider (normal is the sound's own level and cadence: at it the track rests, no fill and no ↺;
 * moved, the fill runs from the notch at normal to the thumb and ↺ comes in), then Try, the tonal Button with its Play
 * icon. Try and Stop trade places by a crossfade of their icon (turning: IconSwap rotate) and word (TextSwap), the
 * button keeping its width at the row's end; while it plays, the ProgressBar before it says the seconds left, coming in from the button
 * and fading out as it ends. The two sliders' values hold one room, so their tracks are one length. */

export const TRY_SECONDS = 15;
const TRY_MS = TRY_SECONDS * 1000;
/** How often the try's countdown moves, only while it runs: often enough that the bar's own glide joins one step to the next. */
const TICK_MS = 100;
/** How long the bar of a try that ended takes to fade out: the stylesheet's fade is this (--try-leave, settings.css). */
const LEAVE_MS = 160;

/** A sound's name in the interface's language. */
export function thinkingSoundName(t: Translate, id: string): string {
  return t(`settings.call.sound.${id}` as MessageKey);
}

/** The offset as it reads: "+3 dB", "−6 dB" (a minus sign, not a hyphen), "0 dB". */
export function gainText(t: Translate, db: number): string {
  return t("settings.call.volume.value", { value: db > 0 ? `+${db}` : db < 0 ? `−${-db}` : "0" });
}

/** The gaps between plays of `sound` at the frequency `scale`, as they read: "every 7–10 s", "every 8.8–12.5 s" (seconds to
 *  a tenth at most, in the interface's language). */
export function frequencyText(t: Translate, sound: string, scale: number): string {
  return gapsText(t, new Intl.NumberFormat(uiLocale(), { maximumFractionDigits: 1 }), sound, scale);
}

function gapsText(t: Translate, number: Intl.NumberFormat, sound: string, scale: number): string {
  const [min, max] = scaledInterval(thinkingSound(sound), scale);
  return t("settings.call.frequency.value", { min: number.format(min), max: number.format(max) });
}

/** Every reading the volume and the frequency can have, the frequency's for every sound: the sliders' values hold the room of
 *  the widest, so their tracks end at one place and stay there whichever sound is chosen. */
function sliderRoom(t: Translate, locale: string | undefined): string[] {
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const readings = new Set(GAINS.map((db) => gainText(t, db)));
  for (const each of THINKING_SOUNDS) for (const scale of SCALES) readings.add(gapsText(t, number, each.id, scale));
  return [...readings];
}

/** The frequency's steps as the slider has them: further right is more often. */
const SCALES = THINKING_SOUND_INTERVAL_SCALES;
/** The sound's own cadence: what the frequency's ↺ brings back. */
const NORMAL_STEP = SCALES.indexOf(1);
/** Every volume the slider can be at. */
const GAINS = Array.from({ length: (THINKING_SOUND_GAIN.max - THINKING_SOUND_GAIN.min) / THINKING_SOUND_GAIN.step + 1 }, (_, i) => THINKING_SOUND_GAIN.min + i * THINKING_SOUND_GAIN.step);

/** How the frequency is chosen: on a slider of its steps, or from a list of them (a Select, as the sound is; most often
 *  first, no ↺). The slider until the human decides; the list is the catalogue's option (ThinkingSoundRows › Frequency). */
export type FrequencyControl = "slider" | "list";

export interface ThinkingSoundRowsProps {
  t: Translate;
  sound: string;
  gainDb: number;
  /** The frequency: a factor on the sound's own gaps between plays (1: its own cadence). */
  intervalScale: number;
  /** The thinking sound is off: nothing to choose or try. */
  disabled: boolean;
  /** The section is shown: a try stops when it is not. */
  active: boolean;
  onChange(patch: { sound?: string; soundGainDb?: number; soundIntervalScale?: number }): void;
  /** The catalogue's comparison only (see FrequencyControl). */
  frequencyControl?: FrequencyControl;
  /** What plays the try: the page's own player; the catalogue passes a silent one. */
  preview?: typeof previewThinkingSound;
}

export function ThinkingSoundRows({ t, sound, gainDb, intervalScale, disabled, active, onChange, frequencyControl = "slider", preview }: ThinkingSoundRowsProps) {
  const restore = t("settings.call.volume.restore", { value: gainText(t, 0) });
  const scale = thinkingSoundIntervalScale(intervalScale);
  const restoreFrequency = t("settings.call.frequency.restore", { value: frequencyText(t, sound, 1) });
  const frequencies = SCALES.map((each) => frequencyText(t, sound, each));
  const slider = frequencyControl === "slider";
  const locale = uiLocale();
  // The sliders' values in one room (the list's volume, its own readings): the two tracks end at one place.
  const room = useMemo(() => sliderRoom(t, locale), [t, locale]);
  const sizes = slider ? room : undefined;
  return <>
    <Row label={t("settings.call.sound")} description={t("settings.call.sound.hint")} htmlFor="thinking-sound" disabled={disabled}>
      <Select id="thinking-sound" value={sound} disabled={disabled} onValueChange={(next) => onChange({ sound: next })}
        options={THINKING_SOUNDS.map((each) => ({ value: each.id, label: thinkingSoundName(t, each.id) }))} />
    </Row>
    <Row label={t("settings.call.volume")} description={t("settings.call.volume.hint")} htmlFor="thinking-sound-volume" disabled={disabled}>
      <Slider id="thinking-sound-volume" min={THINKING_SOUND_GAIN.min} max={THINKING_SOUND_GAIN.max} step={THINKING_SOUND_GAIN.step} value={gainDb}
        disabled={disabled} format={(db) => gainText(t, db)} sizeTo={sizes} normal={0} restoreLabel={restore} restoreId="thinking-sound-restore"
        onValueChange={(db) => onChange({ soundGainDb: db })} />
    </Row>
    <Row label={t("settings.call.frequency")} description={t("settings.call.frequency.hint")} htmlFor="thinking-sound-frequency" disabled={disabled}>
      {slider
        ? <Slider id="thinking-sound-frequency" min={0} max={SCALES.length - 1} step={1} value={SCALES.indexOf(scale)} disabled={disabled}
          format={(step) => frequencies[step] ?? frequencyText(t, sound, 1)} sizeTo={sizes} normal={NORMAL_STEP} restoreLabel={restoreFrequency}
          restoreId="thinking-sound-frequency-restore" onValueChange={(step) => onChange({ soundIntervalScale: SCALES[step] ?? 1 })} />
        : <Select id="thinking-sound-frequency" value={String(scale)} disabled={disabled} onValueChange={(next) => onChange({ soundIntervalScale: Number(next) })}
          options={[...SCALES].reverse().map((each) => ({ value: String(each), label: frequencyText(t, sound, each) }))} />}
    </Row>
    <ThinkingSoundTry t={t} sound={sound} gainDb={gainDb} intervalScale={scale} disabled={disabled} active={active} preview={preview ?? previewThinkingSound} />
  </>;
}

type TryProps = Pick<ThinkingSoundRowsProps, "t" | "sound" | "gainDb" | "intervalScale" | "disabled" | "active"> & { preview: typeof previewThinkingSound };

function ThinkingSoundTry({ t, sound, gainDb, intervalScale, disabled, active, preview }: TryProps) {
  // When the try that plays began, and how far it has got; null while none plays.
  const [began, setBegan] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  // How far the try that just ended had got, while its bar fades out; null once it is gone.
  const [leaving, setLeaving] = useState<number | null>(null);
  const loop = useRef<ThinkingSoundLoop | null>(null);
  const latest = useRef({ sound, gainDb, intervalScale });
  const end = () => {
    loop.current?.stop();
    loop.current = null;
    if (began !== null) setLeaving(Math.min(TRY_MS, performance.now() - began));
    setBegan(null);
  };
  // From the press itself: a browser starts a page's audio only in a gesture.
  const begin = (choice: { sound: string; gainDb: number; intervalScale: number }) => {
    loop.current?.stop();
    loop.current = preview(choice);
    const at = performance.now();
    setBegan(at);
    setNow(at);
    setLeaving(null);
  };
  useEffect(() => {
    latest.current.gainDb = gainDb;
    loop.current?.setGain(gainDb);
  }, [gainDb]);
  useEffect(() => {
    latest.current.intervalScale = intervalScale;
    loop.current?.setIntervalScale(intervalScale);
  }, [intervalScale]);
  // Another sound while it plays: that one, from the start (the page's audio already runs, from the press).
  useEffect(() => {
    if (latest.current.sound === sound) return;
    latest.current.sound = sound;
    if (loop.current) begin({ ...latest.current });
  }, [sound]);
  useEffect(() => { if ((disabled || !active) && loop.current) end(); }, [disabled, active]);
  useEffect(() => () => { loop.current?.stop(); loop.current = null; }, []);
  useEffect(() => {
    if (began === null) return;
    const tick = setInterval(() => {
      const at = performance.now();
      if (at - began >= TRY_MS) end(); else setNow(at);
    }, TICK_MS);
    return () => clearInterval(tick);
  }, [began]);
  useEffect(() => {
    if (leaving === null) return;
    const gone = setTimeout(() => setLeaving(null), LEAVE_MS);
    return () => clearTimeout(gone);
  }, [leaving]);
  const playing = began !== null;
  const elapsed = playing ? Math.min(TRY_MS, now - began) : leaving ?? 0;
  const left = Math.max(0, Math.ceil((TRY_MS - elapsed) / 1000));
  return <Row label={t("settings.call.soundTry")} description={t("settings.call.soundTry.hint", { seconds: TRY_SECONDS })} disabled={disabled} wide>
    <span className="thinking-sound-try">
      {/* How long it has played, and what is left of it as the bar's value; named Try for assistive technology only (the
          button beside it says it), and silent: speech would talk over the sound being tried. Ended, it fades out, unheard. */}
      {(playing || leaving !== null) && <span className="thinking-sound-try-time" data-leaving={!playing || undefined} aria-hidden={!playing || undefined}
        style={{ "--try-leave": `${LEAVE_MS}ms` } as CSSProperties}>
        <ProgressBar size="sm" value={elapsed} max={TRY_MS} label={t("settings.call.soundTry.progress")} hideLabel
          valueText={t("settings.call.soundTry.left", { seconds: left })} announce={false} />
      </span>}
      <Button id="thinking-sound-try" variant="tonal" size="sm" disabled={disabled} onClick={() => (playing ? end() : begin({ sound, gainDb, intervalScale }))}>
        <IconSwap motion="rotate" show={playing ? "stop" : "play"} faces={{ play: <TryIcon />, stop: <StopIcon /> }} />
        <TextSwap show={playing ? "stop" : "start"} faces={{ start: t("settings.call.soundTry.start"), stop: t("settings.call.soundTry.stop") }} />
      </Button>
    </span>
  </Row>;
}
