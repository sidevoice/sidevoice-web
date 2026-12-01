import type { VoiceTake } from "@sidevoice/voice";

/* A try's take for the catalogue (Product/Voice bars, Product/Settings/TryTake): three seconds at the call's rate — speech, a
 * pause, speech again — a tone shaped by a syllable-like envelope, with one turn marked (its speech, its pause, its end).
 * Nothing here is a real recording. */
export function syntheticTake(): VoiceTake {
  const sampleRate = 16000, seconds = 3.2;
  const samples = new Float32Array(Math.round(sampleRate * seconds));
  for (let i = 0; i < samples.length; i++) {
    const at = i / sampleRate;
    const speaking = (at > 0.3 && at < 1.3) || (at > 1.75 && at < 2.8);
    const syllable = Math.abs(Math.sin(at * Math.PI * 4.2)) * (0.5 + 0.5 * Math.sin(at * 7.3));
    samples[i] = speaking ? 0.4 * syllable * Math.sin(2 * Math.PI * 190 * at) : 0.002 * Math.sin(2 * Math.PI * 50 * at);
  }
  const started = Date.UTC(2026, 10, 7, 10);
  return { sampleRate, samples, started_at: started, ended_at: started + seconds * 1000,
    turns: [{ turn_id: "turn-1", speech_ms: 300, pauses: [{ from_ms: 1300, to_ms: 1750 }], end_ms: 2900 }] };
}
