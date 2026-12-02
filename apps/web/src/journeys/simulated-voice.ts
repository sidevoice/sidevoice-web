import { host } from "../host";
import { waveColumn } from "../features/conversation/VoiceBars";

/* A voice for the catalogue and the playground, which have no call: the microphone's level over time, as the runtime would
 * report it (0 to 1, the meter's 60 dB window), from a simulated speaker or from this device's own microphone, and whether the
 * person's turn is open. What they do with it is theirs: the runtime writes the level as `--mic-level` on the microphone's pill and
 * keeps `window.sidevoiceAudio.level` for the turn's bars (room-session-controller.js voiceLevel); a story or the playground
 * writes the same (`publishLevel`) and opens the turn in its room's store. Used by Product/Call/Dock devices · live and by the
 * playground's "Your voice" row, so both move the same way. */

/** What the voice is doing: speaking (a turn open, the level moving like speech), quiet (the microphone on, nobody speaking:
 *  the room's floor), silent (the microphone gives no sound: another app holds it) or muted (the person turned it off). */
export type VoiceMoment = "speaking" | "quiet" | "silent" | "muted";

/** A seeded pseudo-random sequence (mulberry32): the same voice on every visit, so a frame can be found again. */
function sequence(seed: number) {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (value: number) => Math.max(0, Math.min(1, value));

interface Syllable { start: number; length: number; peak: number }
interface Phrase { start: number; end: number; syllables: Syllable[] }

/** The room's floor on the meter's scale: noise suppression leaves a breath of it. */
export const ROOM_FLOOR = 0.05;

/** A speech-like level at `time` (ms), looping every `loopMs`: phrases of 1.4–3.2 s with pauses of 0.35–1 s between them; in a
 *  phrase, syllables of 150–260 ms (about five a second), each its own loudness, the phrase's own loudness over them, now and then
 *  a short gap; between syllables the voice does not fall to the floor. On the meter's scale: speech peaks at 0.55–0.9, a pause is
 *  the room's floor. The same seed draws the same voice. */
export function speechLevels(seed = 7, loopMs = 12_000): (time: number) => number {
  const random = sequence(seed);
  const phrases: Phrase[] = [];
  let at = 300;
  while (at < loopMs - 1_200) {
    const end = Math.min(at + 1_400 + random() * 1_800, loopMs - 400);
    const loud = 0.72 + random() * 0.16;
    const syllables: Syllable[] = [];
    for (let t = at; t < end - 80;) {
      const length = Math.min(150 + random() * 110, end - t);
      syllables.push({ start: t, length, peak: loud * (0.78 + random() * 0.3) });
      t += length + (random() < 0.15 ? 60 + random() * 120 : 0);
    }
    phrases.push({ start: at, end, syllables });
    at = end + 350 + random() * 650;
  }
  return (time) => {
    const t = ((time % loopMs) + loopMs) % loopMs;
    const floor = ROOM_FLOOR + 0.015 * Math.sin(t / 37);
    const phrase = phrases.find((each) => t >= each.start && t < each.end);
    if (!phrase) return clamp(floor);
    // The phrase comes in and goes out over a moment, not at once.
    const envelope = Math.min(1, (t - phrase.start) / 120, (phrase.end - t) / 160);
    const syllable = phrase.syllables.find((each) => t >= each.start && t < each.start + each.length);
    if (!syllable) return clamp(Math.max(floor, 0.3 * envelope));
    const shape = Math.sin(Math.PI * ((t - syllable.start) / syllable.length)) ** 0.7;
    return clamp(Math.max(floor, (0.3 + (syllable.peak - 0.3) * shape) * envelope + 0.025 * Math.sin(t / 11.3)));
  };
}

/** Whether the microphone could be opened: listening, or why not — the voice runs in an app here (it opens its own), the person
 *  or the browser refused it, or there is none. */
export type MicrophoneAnswer = "listening" | "app" | "denied" | "unavailable";

/** The voice, driven: a level every reading (~30 a second, as the runtime's) and the turn opening and closing. */
export interface VoiceDriver {
  /** What the voice is doing from now on. */
  set(moment: VoiceMoment): void;
  /** Holds the level and the turn where they are (to look at a frame), or lets them go on. */
  pause(paused: boolean): void;
  /** Opens this device's microphone through the host (`voice.activate`, the call's own way): its level from then on, the turn
   *  opening while it hears a voice. Call it from the click that asks: the browser lets audio start only from a gesture. "closed": it
   *  was closed, asked again or stopped before it opened (nothing changed: the later ask answers). */
  microphone(): Promise<MicrophoneAnswer | "closed">;
  /** Back to the simulated voice; the microphone closed. */
  closeMicrophone(): void;
  /** The level last given. */
  level(): number;
  /** Stops it all, the microphone closed. */
  stop(): void;
}

/** How often a reading comes: the runtime's level arrives about thirty times a second. */
export const READING_MS = 33;
/** The microphone's turn: open once the voice is over OPEN for a moment, closed once it stays under CLOSE for CLOSE_AFTER_MS. */
const OPEN = 0.42, CLOSE = 0.28, OPEN_AFTER_MS = 90, CLOSE_AFTER_MS = 900;

/** Drives a voice: `onLevel` with each reading (0 to 1), `onTurn` each time the person's turn opens or closes. Starts speaking. */
export function startVoice({ onLevel, onTurn, moment: first = "speaking", paused: held = false, seed = 7 }: {
  onLevel(level: number): void; onTurn(open: boolean): void; moment?: VoiceMoment; paused?: boolean; seed?: number;
}): VoiceDriver {
  const speech = speechLevels(seed);
  let moment = first;
  let paused = held;
  // The simulated voice's own clock, which a pause holds.
  let clock = 0, last = performance.now();
  let level = 0, open = false;
  let mic: { read(): number; close(): void } | null = null;
  // Which opening of the microphone is the one wanted: one closed, superseded or stopped while it was asked lets go of what it got.
  let opening = 0, stopped = false;
  let heardSince = 0, quietSince = 0;
  const turn = (next: boolean) => { if (next !== open) { open = next; onTurn(open); } };

  const tick = () => {
    const now = performance.now();
    if (paused) { last = now; return; }
    clock += now - last;
    last = now;
    const live = moment === "speaking" || moment === "quiet";
    if (!live) { level = 0; turn(false); }
    else if (mic) {
      level = mic.read();
      // The turn follows what the microphone hears, as the call's end of turn would (roughly): open on a voice, closed after a pause.
      if (level >= OPEN) { quietSince = 0; heardSince ||= now; if (now - heardSince >= OPEN_AFTER_MS) turn(true); }
      else { heardSince = 0; if (level < CLOSE) { quietSince ||= now; if (now - quietSince >= CLOSE_AFTER_MS) turn(false); } else quietSince = 0; }
    } else if (moment === "speaking") { level = speech(clock); turn(true); }
    else { level = clamp(ROOM_FLOOR * 0.6 + 0.01 * Math.sin(clock / 53)); turn(false); }
    onLevel(level);
  };
  const timer = window.setInterval(tick, READING_MS);
  tick();

  const closeMicrophone = () => { opening += 1; mic?.close(); mic = null; heardSince = quietSince = 0; };
  return {
    set(next) { moment = next; heardSince = quietSince = 0; tick(); },
    pause(next) { paused = next; },
    async microphone() {
      closeMicrophone();
      // Inside the click: the host begins the microphone and the audio as the call's Join does. None where an app runs the voice
      // (it opens the microphone itself), or where this browser has no microphone or audio to give.
      const voice = host().voice;
      const activation = stopped ? null : voice.activate(null);
      if (!activation) return voice.runs === "app" ? "app" : "unavailable";
      const mine = opening;
      try {
        const [stream] = await Promise.all([activation.stream, activation.resumed]);
        if (mine !== opening || stopped) { activation.release(); return "closed"; }
        const { context } = activation;
        const analyser = context.createAnalyser();
        analyser.fftSize = 1024;
        context.createMediaStreamSource(stream).connect(analyser);
        const samples = new Float32Array(analyser.fftSize);
        let smooth = 0;
        mic = {
          read() {
            analyser.getFloatTimeDomainData(samples);
            // The meter's own window (waveColumn: 60 dB), quick to rise and slower to fall, as a meter is read.
            const now = waveColumn(samples);
            smooth = now > smooth ? now : smooth * 0.8 + now * 0.2;
            return smooth;
          },
          close() { activation.release(); },
        };
        return "listening";
      } catch (failure) {
        activation.release();
        if (mine !== opening || stopped) return "closed";
        return (failure as { code?: string } | null)?.code === "microphone-denied" ? "denied" : "unavailable";
      }
    },
    closeMicrophone,
    level: () => (stopped ? 0 : level),
    stop() { stopped = true; window.clearInterval(timer); closeMicrophone(); },
  };
}

type AudioGlobal = { sidevoiceAudio?: { readWaveform(): Float32Array | null; level?(): number } };
type StandIn = { readWaveform(): null; level(): number };

/** The voices standing in now, the newest last, and what the page had before the first (two stories drawn at once — the toolbar's
 *  light and dark — stand in twice and go in either order). */
const standing: StandIn[] = [];
let before: AudioGlobal["sidevoiceAudio"];

/** Stands in for the runtime's level on this page while a voice is driven: the turn's bars read `level` (as they read the runtime's
 *  `window.sidevoiceAudio`); returns what takes it away again, the newest still standing in its place, else what was there. */
export function standInForAudio(level: () => number): () => void {
  const page = window as unknown as AudioGlobal;
  if (!standing.length) before = page.sidevoiceAudio;
  const mine: StandIn = { readWaveform: () => null, level };
  standing.push(mine);
  page.sidevoiceAudio = mine;
  return () => {
    const at = standing.indexOf(mine);
    if (at < 0) return;
    standing.splice(at, 1);
    if (standing.length) page.sidevoiceAudio = standing[standing.length - 1];
    else if (before) page.sidevoiceAudio = before;
    else delete page.sidevoiceAudio;
  };
}

/** Writes a reading as the runtime does: `--mic-level` (0 to 1) on `pill`, which the bar's level reads, and the meter's value for a
 *  screen reader where there is one. */
export function writeLevel(pill: HTMLElement | null, level: number, meter?: HTMLElement | null) {
  pill?.style.setProperty("--mic-level", String(Math.round(level * 100) / 100));
  meter?.setAttribute("aria-valuenow", String(Math.round(level * 100)));
}
