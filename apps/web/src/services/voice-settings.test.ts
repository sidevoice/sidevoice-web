import { expect, test } from "vitest";
import { TURN_TUNING, defaultVoiceSettings, editVoiceSettings, keepsVoiceSettings, readVoiceSettings, recommendationLanguages, recommendedPatch, recommendedDownloadBytes, recommendedSetupPatch, installTarget, modelToInstall, readyVoiceSettings, remoteProviders, voiceChoices, voiceEndOfTurn, voiceHalves, voiceInput, voiceOutput, voiceSettingsToLoad, modelReady, writeVoiceSettings, VOICE_SETTINGS_KEY } from "./voice-settings.js";
import type { CatalogView } from "./model-catalogs.js";

/* The voice settings this device keeps, and the choices the pane offers from the engine's catalogues. */

const build = (id: string, extra: Record<string, unknown> = {}) => ({ id, backend: "sherpa-onnx", precision: "int8", downloadBytes: 80e6, memoryMb: 200, available: true, reasons: [], installed: false, ...extra });
const local = (id: string, family: string, capabilities: string[], extra: Record<string, unknown> = {}) =>
  ({ id, family, capabilities, parametersM: 1, license: "MIT", languages: ["es", "en"], voices: [], installed: true, builds: [build(id + "/int8", { installed: true })], ...extra });
const CATALOGS = [
  { id: "local", name: null, status: { stale: false }, models: [
    local("whisper-base", "whisper", ["stt"]),
    local("whisper-large", "whisper", ["stt"], { languages: ["en"], builds: [build("whisper-large/int8", { available: false, reasons: [{ code: "memory", params: {} }] })] }),
    local("moonshine-tiny", "moonshine", ["stt"], { languages: ["en"] }),
    local("kokoro-82m-v1.0", "kokoro", ["tts"], { voices: [{ id: "ef_dora", languages: ["es"], gender: "female" }], speed: { min: 0.5, max: 2 } }),
    local("silero-vad", "silero-vad", ["vad"]),
  ] },
  { id: "elevenlabs", name: "ElevenLabs", status: { stale: false }, models: [
    { id: "scribe_v2", capabilities: ["stt"], languages: [], voices: [] },
    { id: "eleven_flash_v2_5", capabilities: ["tts"], languages: [], voices: [{ id: "v1", name: "Rachel", languages: ["en"] }], speed: { min: 0.7, max: 1.2 } },
  ] },
  { id: "openai", name: "OpenAI", status: { stale: false, reason: { code: "credential-missing", params: {} } }, models: [] },
] as unknown as CatalogView[];
function memory(entries: Record<string, string> = {}) {
  const stored = new Map(Object.entries(entries));
  return { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => void stored.set(key, value), removeItem: (key: string) => void stored.delete(key) } as unknown as Storage;
}

test("with nothing kept, the defaults on this device's catalogue, the language heard detected; what is kept is read back field by field", () => {
  expect(readVoiceSettings(memory())).toEqual(defaultVoiceSettings());
  expect(defaultVoiceSettings().stt).toEqual({ catalog: "local", model: "whisper-base", language: null });
  const storage = memory({ [VOICE_SETTINGS_KEY]: JSON.stringify({
    stt: { catalog: "elevenlabs", model: "scribe_v2", language: null }, tts: { model: "eleven_flash_v2_5", voice: "v1", speed: 1.1 },
    patience: "eager", end_of_turn: "smart-turn",
  }) });
  // A slot that does not name its catalogue is the default slot whole: a model is never looked for in another catalogue.
  expect(readVoiceSettings(storage)).toEqual({
    stt: { catalog: "elevenlabs", model: "scribe_v2", language: null },
    tts: { catalog: "local", model: "kokoro-82m-v1.0", voice: null, speed: 1.1 },
    patience: "normal", end_of_turn: "smart-turn", idle_unload_minutes: 10, turn: TURN_TUNING,
  });
  expect(readVoiceSettings(memory({ [VOICE_SETTINGS_KEY]: "{broken" }))).toEqual(defaultVoiceSettings());
  // A voice kept from OpenAI, which has none any more, is this device's default; its transcription stays.
  const openai = { stt: { catalog: "openai", model: "gpt-4o-transcribe", language: "es" }, tts: { catalog: "openai", model: "gpt-4o-mini-tts", voice: "nova", speed: 1 } };
  expect(readVoiceSettings(memory({ [VOICE_SETTINGS_KEY]: JSON.stringify(openai) }))).toEqual({ ...defaultVoiceSettings(), stt: openai.stt });
  writeVoiceSettings(storage, defaultVoiceSettings());
  expect(readVoiceSettings(storage)).toEqual(defaultVoiceSettings());
});

test("another source takes its first model that runs; another model drops a language and a voice it lacks, and keeps the speed in its range", () => {
  const settings = { ...defaultVoiceSettings(), stt: { catalog: "local", model: "whisper-base", language: "es" }, tts: { catalog: "local", model: "kokoro-82m-v1.0", voice: "ef_dora", speed: 1.8 } };
  const remote = editVoiceSettings(settings, { stt: { catalog: "elevenlabs" }, tts: { catalog: "elevenlabs" } }, CATALOGS);
  expect(remote.stt).toEqual({ catalog: "elevenlabs", model: "scribe_v2", language: "es" });
  expect(remote.tts).toEqual({ catalog: "elevenlabs", model: "eleven_flash_v2_5", voice: null, speed: 1.2 });
  expect(editVoiceSettings(settings, { stt: { model: "moonshine-tiny" } }, CATALOGS).stt).toEqual({ catalog: "local", model: "moonshine-tiny", language: null });
  // Only the language changes: the model, and the voice, stay.
  expect(editVoiceSettings(settings, { stt: { language: "en" } }, CATALOGS).tts).toEqual(settings.tts);
  // A source with nothing for the slot leaves it with no model, for the person to choose one.
  expect(editVoiceSettings(settings, { stt: { catalog: "openai" } }, CATALOGS).stt.model).toBe("");
});

test("each slot offers this device first, then each provider, one with no models disabled with why; local models by family", () => {
  const choices = voiceChoices(CATALOGS, defaultVoiceSettings(), ["es", "en", "fr"]);
  expect(choices.stt.sources).toEqual([
    { id: "local", local: true, name: null, disabled: false, note: null },
    { id: "elevenlabs", local: false, name: "ElevenLabs", disabled: false, note: null },
    { id: "openai", local: false, name: "OpenAI", disabled: true, note: { key: "voice.catalog.reason", params: { code: "credential-missing" } } },
  ]);
  expect(choices.stt.options).toEqual([
    { id: "whisper-base", group: "whisper", disabled: false, runs: true, note: null },
    { id: "whisper-large", group: "whisper", disabled: true, runs: false, note: { key: "voice.model.unfit", reasons: ["memory"] } },
    { id: "moonshine-tiny", group: "moonshine", disabled: false, runs: true, note: null },
  ]);
  expect(choices.stt.languages).toEqual(["es", "en"]);
  expect(choices.tts.speed).toEqual({ min: 0.5, max: 2 });
  expect(choices.tts.voices).toEqual([{ id: "ef_dora", name: null, languages: ["es"], gender: "female" }]);
  expect(choices.endOfTurn).toEqual({ smartTurn: false, note: { key: "voice.endOfTurn.none" } });
});

test("a remote slot: the provider's models, its voices by name, languages for the person to pick, and its words when it refuses", () => {
  const settings = { ...defaultVoiceSettings(), stt: { catalog: "elevenlabs", model: "scribe_v2", language: null }, tts: { catalog: "elevenlabs", model: "eleven_flash_v2_5", voice: null, speed: 1 } };
  const choices = voiceChoices(CATALOGS, settings, ["es", "en", "fr"]);
  expect(choices.stt.options).toEqual([{ id: "scribe_v2", group: null, disabled: false, runs: true, note: null }]);
  expect(choices.stt.languages).toEqual(["es", "en", "fr"]);
  expect(choices.tts.voices).toEqual([{ id: "v1", name: "Rachel", languages: ["en"], gender: null }]);
  expect(choices.tts.speed).toEqual({ min: 0.7, max: 1.2 });
  const refusing = CATALOGS.map((catalog) => catalog.id === "elevenlabs" ? { ...catalog, status: { stale: true, reason: { code: "provider-refused" }, detail: "quota_exceeded" } } : catalog) as CatalogView[];
  expect(voiceChoices(refusing, settings).stt.sources[1].note).toEqual({ key: "voice.catalog.reason", params: { code: "provider-refused" }, detail: "quota_exceeded" });
});

test("a kept model its catalogue no longer lists stays chosen and says so; smart-turn once this device has a model that ends turns", () => {
  const settings = { ...defaultVoiceSettings(), stt: { catalog: "local", model: "parakeet", language: null } };
  const withTurns = CATALOGS.map((catalog) => catalog.id === "local" ? { ...catalog, models: [...catalog.models, local("smart-turn-v3", "smart-turn", ["end-of-turn"])] } : catalog) as CatalogView[];
  const choices = voiceChoices(withTurns, settings);
  expect(choices.stt.options[0]).toEqual({ id: "parakeet", group: null, disabled: false, runs: true, note: { key: "voice.model.missing" } });
  expect(choices.endOfTurn).toEqual({ smartTurn: true, note: null });
  const gone = voiceChoices(CATALOGS, { ...settings, stt: { catalog: "deepgram", model: "nova", language: null } });
  expect(gone.stt.sources.at(-1)).toEqual({ id: "deepgram", local: false, name: null, disabled: false, note: { key: "voice.catalog.missing" } });
});

test("the remote providers are the remote catalogues", () => {
  expect(remoteProviders(CATALOGS)).toEqual([{ id: "elevenlabs", name: "ElevenLabs" }, { id: "openai", name: "OpenAI" }]);
});

test("a build chosen is the model's: another model, or Automatic, drops it", () => {
  const settings = { ...defaultVoiceSettings(), stt: { catalog: "local", model: "whisper-base", language: null, build: "whisper-base/q8" } };
  expect(editVoiceSettings(settings, { stt: { language: "es" } }, CATALOGS).stt.build).toBe("whisper-base/q8");
  expect(editVoiceSettings(settings, { stt: { model: "moonshine-tiny" } }, CATALOGS).stt).not.toHaveProperty("build");
  expect(editVoiceSettings(settings, { stt: { build: null } } as never, CATALOGS).stt).not.toHaveProperty("build");
});

test("a model chosen before it is here waits: the one in use stays, the rest of the change applies, and it switches once ready", () => {
  const saved = defaultVoiceSettings();
  const draft = { ...saved, stt: { catalog: "local", model: "moonshine-tiny", language: "en" }, patience: "calm" as const };
  const notHere = CATALOGS.map((catalog) => catalog.id === "local" ? { ...catalog, models: catalog.models.map((model) => model.id === "moonshine-tiny" ? { ...model, installed: false, builds: [build("moonshine-tiny/int8")] } : model) } : catalog) as CatalogView[];
  expect(readyVoiceSettings(draft, saved, notHere)).toEqual({ ...saved, patience: "calm" });
  expect(readyVoiceSettings(draft, saved, CATALOGS).stt).toEqual(draft.stt);
  // The same model takes its other changes at once.
  expect(readyVoiceSettings({ ...saved, stt: { ...saved.stt, language: "es" } }, saved, []).stt.language).toBe("es");
});

test("the voice is given Smart only with its model on disk: silence until End of turn's Download, so no call or try downloads it", () => {
  const smart = { ...defaultVoiceSettings(), end_of_turn: "smart-turn" as const };
  const withTurn = (installed: boolean) => CATALOGS.map((catalog) => catalog.id === "local"
    ? { ...catalog, models: [...catalog.models, local("smart-turn-v3", "smart-turn", ["end-of-turn"], { installed, builds: [build("smart-turn-v3/fp32", { installed })] })] }
    : catalog) as CatalogView[];
  expect(voiceSettingsToLoad(smart, withTurn(false))).toEqual({ ...smart, end_of_turn: "silence" });
  expect(voiceSettingsToLoad(smart, withTurn(true))).toEqual(smart);
  // Nothing read yet, nothing known to be on disk; no model that ends turns here, silence as before.
  expect(voiceSettingsToLoad(smart, [])).toEqual({ ...smart, end_of_turn: "silence" });
  expect(voiceSettingsToLoad(smart, CATALOGS)).toEqual({ ...smart, end_of_turn: "silence" });
  // What the settings keep is untouched: Smart stays the choice, and switches in once its model is there.
  expect(readyVoiceSettings(smart, smart, withTurn(false)).end_of_turn).toBe("smart-turn");
});

test("the voice detector every call uses is the local Silero VAD where it runs, else another VAD that does", async () => {
  const { vadModel } = await import("./voice-settings.js");
  const vad = (id: string, family: string, runs = true) => ({ id, family, capabilities: ["vad"], builds: [{ id: id + "-b", available: runs, installed: true }] });
  const catalogs = (models: unknown[]) => [{ id: "local", name: null, status: { stale: false }, models }] as never;
  expect(vadModel(catalogs([vad("other-vad", "other"), vad("silero-vad", "silero-vad")]))?.id).toBe("silero-vad");
  expect(vadModel(catalogs([vad("other-vad", "other"), vad("silero-vad", "silero-vad", false)]))?.id).toBe("other-vad");
});

test("a catalogue from a newer engine is read: a model without capabilities, or with them in a shape not known, offers none (core#112)", () => {
  const newer = [{ ...CATALOGS[0], models: [...(CATALOGS[0] as unknown as { models: unknown[] }).models,
    { id: "future-model", family: "future", languages: ["en"], voices: [], builds: [build("future-model/int8")], tier: "pro" },
    { id: "odd-model", family: "odd", capabilities: { stt: true }, languages: ["en"], voices: [], builds: [build("odd-model/int8")] }] },
    ...CATALOGS.slice(1)] as unknown as CatalogView[];
  const choices = voiceChoices(newer, defaultVoiceSettings(), ["es", "en"]);
  expect(choices.stt.options.map((option: { id: string }) => option.id)).toEqual(["whisper-base", "whisper-large", "moonshine-tiny"]);
  expect(choices.tts.options.map((option: { id: string }) => option.id)).toEqual(["kokoro-82m-v1.0"]);
});

test("a call is given its halves: the input where it listens, the output where it speaks, and the settings' own choices in each", () => {
  const settings = {
    ...defaultVoiceSettings(), patience: "calm" as const, idle_unload_minutes: 30,
    stt: { catalog: "local", model: "whisper-base", language: "es", build: "whisper-base/int8" },
    tts: { catalog: "local", model: "kokoro-82m-v1.0", voice: "ef_dora", speed: 1.1 },
    end_of_turn: "silence" as const,
  };
  // Both halves: the transcriber with its language and build, a silence end of turn, the patience; the speaker with its
  // voice and pace, and the person's language for what is said where no transcriber gives one.
  expect(voiceHalves(settings)).toEqual({
    input: {
      stt: { catalog: "local", model: "whisper-base", language: "es", build: "whisper-base/int8" }, endOfTurn: { kind: "silence" }, patience: "calm",
      listening_bar: { quiet: 0.5, playing: 0.6 }, barge_in_min_speech: 0.5, barge_in_window: 2.5, vad_confidence: 0.65, speech_start_ms: 150, pre_roll_ms: 1000,
    },
    output: { tts: { catalog: "local", model: "kokoro-82m-v1.0" }, voice: "ef_dora", speed: 1.1, fade_ms: 30, language: "es" },
    audio_grace_ms: 350,
    idle_unload_minutes: 30,
  });
  // A call that only speaks has no input half, a call that only listens no output half: nothing else of them is there.
  expect(Object.keys(voiceHalves(settings, { input: false }))).toEqual(["output", "audio_grace_ms", "idle_unload_minutes"]);
  expect(Object.keys(voiceHalves(settings, { output: false }))).toEqual(["input", "audio_grace_ms", "idle_unload_minutes"]);
  expect(voiceOutput({ ...settings, tts: { ...settings.tts, build: "kokoro/fp16" } }).tts).toEqual({ catalog: "local", model: "kokoro-82m-v1.0", build: "kokoro/fp16" });
});

test("what ends a turn is the voice's: silence at the patience, or Smart with the model the settings chose", () => {
  const settings = defaultVoiceSettings();
  expect(voiceEndOfTurn({ ...settings, end_of_turn: "silence" })).toEqual({ kind: "silence" });
  expect(voiceEndOfTurn({ ...settings, end_of_turn: "smart-turn" })).toEqual({ kind: "smart" });
  expect(voiceEndOfTurn({ ...settings, end_of_turn: "smart-turn", turn_model: "smart-turn-v3" })).toEqual({ kind: "smart", model: { catalog: "local", model: "smart-turn-v3" } });
  // A try of transcription asks for its own end of turn; the rest of the input half is the settings'.
  expect(voiceInput({ ...settings, end_of_turn: "smart-turn" }, { kind: "silence", ms: 1500 }).endOfTurn).toEqual({ kind: "silence", ms: 1500 });
  expect(voiceInput({ ...settings, end_of_turn: "smart-turn" }).endOfTurn).toEqual({ kind: "smart" });
});

test("the app owns the turn numbers: its defaults equal the voice's documented ones, and every one reaches the voice", () => {
  // The voice's own defaults today (sidevoice-voice README): what the app runs with unless it tunes them.
  expect(defaultVoiceSettings().turn).toEqual({
    listening_bar: { quiet: 0.5, playing: 0.6 }, barge_in_min_speech: 0.5, barge_in_window: 2.5, vad_confidence: 0.65,
    speech_start_ms: 150, pre_roll_ms: 1000, audio_grace_ms: 350, fade_ms: 30,
  });
  const tuned = { ...defaultVoiceSettings(), turn: { listening_bar: { quiet: 0.4, playing: 0.9 }, barge_in_min_speech: 0.3, barge_in_window: 4, vad_confidence: 0.75, speech_start_ms: 250, pre_roll_ms: 500, audio_grace_ms: 300, fade_ms: 80 } };
  const halves = voiceHalves(tuned);
  expect(halves.input).toMatchObject({ listening_bar: { quiet: 0.4, playing: 0.9 }, barge_in_min_speech: 0.3, barge_in_window: 4, vad_confidence: 0.75, speech_start_ms: 250, pre_roll_ms: 500 });
  expect(halves.output).toMatchObject({ fade_ms: 80 });
  expect(halves.audio_grace_ms).toBe(300);
});

test("kept turn numbers survive normalising; one out of the voice's bounds takes the default, and an edit merges into them", () => {
  const storage = memory({ [VOICE_SETTINGS_KEY]: JSON.stringify({ turn: { barge_in_min_speech: 0.35, listening_bar: { playing: 0.8 }, vad_confidence: 0, pre_roll_ms: -5, fade_ms: "slow", barge_in_window: 11 } }) });
  expect(readVoiceSettings(storage).turn).toEqual({ ...TURN_TUNING, barge_in_min_speech: 0.35, listening_bar: { quiet: 0.5, playing: 0.8 } });
  const settings = defaultVoiceSettings();
  const edited = editVoiceSettings(settings, { turn: { barge_in_min_speech: 1.2, listening_bar: { quiet: 0.45 } } });
  expect(edited.turn).toEqual({ ...TURN_TUNING, barge_in_min_speech: 1.2, listening_bar: { quiet: 0.45, playing: 0.6 } });
  expect(editVoiceSettings(settings, { turn: { speech_start_ms: 99999 } }).turn).toEqual(TURN_TUNING);
  expect(settings.turn).toEqual(TURN_TUNING);
});

test("a chosen build that no longer runs gives way to the engine's own choice: ready, loaded and shown agree", () => {
  const build = (id: string, available: boolean, installed: boolean) => ({ id, backend: "sherpa-onnx", precision: "q8", downloadBytes: 1, memoryMb: 1, available, installed, reasons: available ? [] : [{ code: "build-accelerator", params: {} }] });
  const catalogs = (cpuInstalled: boolean) => [{ id: "local", name: null, status: { stale: false }, models: [{ id: "stale-model", family: "stale", capabilities: ["tts"], languages: [], voices: [], installed: true,
    builds: [build("stale/cuda", false, true), build("stale/cpu", true, cpuInstalled)] }] }] as unknown as CatalogView[];
  const settings = { ...defaultVoiceSettings(), tts: { ...defaultVoiceSettings().tts, catalog: "local", model: "stale-model", build: "stale/cuda" } };
  // The CPU build is not on disk: the CUDA one that is cannot be used, so the model is not ready.
  expect(modelReady(settings, "tts", catalogs(false))).toBe(false);
  // The fallback is downloaded: ready, and the voice is loaded without the stale build id.
  expect(modelReady(settings, "tts", catalogs(true))).toBe(true);
  expect(voiceOutput(voiceSettingsToLoad(settings, catalogs(true))).tts).toEqual({ catalog: "local", model: "stale-model" });
  // A build that does run stays as chosen.
  expect(voiceOutput(voiceSettingsToLoad({ ...settings, tts: { ...settings.tts, build: "stale/cpu" } }, catalogs(true))).tts).toEqual({ catalog: "local", model: "stale-model", build: "stale/cpu" });
});

test("Automatic is ready by the build recommended now: a new recommendation not on disk makes it not ready (sidevoice-web#449)", () => {
  const build = (id: string, installed: boolean) => ({ id, backend: "x", precision: "q8", downloadBytes: 1, memoryMb: 1, available: true, installed, reasons: [] });
  const catalogs = (recommendedBuild: string) => [{ id: "local", name: null, status: { stale: false }, models: [{ id: "m", family: "m", capabilities: ["stt"], languages: [], voices: [], installed: true, recommendedBuild,
    builds: [build("m/sherpa", true), build("m/metal", false)] }] }] as unknown as CatalogView[];
  const settings = { ...defaultVoiceSettings(), stt: { ...defaultVoiceSettings().stt, catalog: "local", model: "m" } };
  expect(modelReady(settings, "stt", catalogs("m/sherpa"))).toBe(true);
  expect(modelReady(settings, "stt", catalogs("m/metal"))).toBe(false);
});

const pick = (model: string) => ({ model, build: model + "/int8" });
const RECOMMENDATION = { stt: { choice: pick("moonshine-tiny"), ranked: [pick("moonshine-tiny"), pick("whisper-base")] }, tts: { choice: pick("kokoro-82m-v1.0"), ranked: [pick("kokoro-82m-v1.0")] } };

test("the engine is asked to recommend for the language chosen to transcribe, else the interface's, for both slots", () => {
  expect(recommendationLanguages(defaultVoiceSettings(), "it")).toEqual({ stt: "it", tts: "it" });
  const spanish = { ...defaultVoiceSettings(), stt: { catalog: "local", model: "whisper-base", language: "es" } };
  expect(recommendationLanguages(spanish, "it")).toEqual({ stt: "es", tts: "es" });
});

test("a device that keeps no settings starts on the recommended models: only slots still on this device's default", () => {
  // Kokoro is the default voice already: only transcription changes.
  expect(recommendedPatch(defaultVoiceSettings(), RECOMMENDATION)).toEqual({ stt: { model: "moonshine-tiny" } });
  expect(recommendedPatch(defaultVoiceSettings(), { ...RECOMMENDATION, tts: { choice: pick("supertonic-3"), ranked: [pick("supertonic-3")] } }))
    .toEqual({ stt: { model: "moonshine-tiny" }, tts: { model: "supertonic-3" } });
  // A slot on a provider, or on another model, is the person's: left as it is.
  const chosen = { ...defaultVoiceSettings(), stt: { catalog: "elevenlabs", model: "scribe_v2", language: null } };
  expect(recommendedPatch(chosen, { ...RECOMMENDATION, tts: { ranked: [] } })).toBeNull();
  expect(recommendedPatch(defaultVoiceSettings(), { stt: { ranked: [] }, tts: { ranked: [] } })).toBeNull();
  expect(keepsVoiceSettings(memory())).toBe(false);
  expect(keepsVoiceSettings(memory({ [VOICE_SETTINGS_KEY]: "{}" }))).toBe(true);
});

test("this device as the source again takes the recommended model when it runs, else its first that does", () => {
  const remote = { ...defaultVoiceSettings(), stt: { catalog: "elevenlabs", model: "scribe_v2", language: null } };
  expect(editVoiceSettings(remote, { stt: { catalog: "local" } }, CATALOGS, RECOMMENDATION).stt.model).toBe("moonshine-tiny");
  expect(editVoiceSettings(remote, { stt: { catalog: "local" } }, CATALOGS).stt.model).toBe("whisper-base");
  const unrunnable = { ...RECOMMENDATION, stt: { choice: pick("whisper-large"), ranked: [] } };
  expect(editVoiceSettings(remote, { stt: { catalog: "local" } }, CATALOGS, unrunnable).stt.model).toBe("whisper-base");
});

test("Recommended in the first-run setup: this device's recommended models in both slots, the defaults where the engine cannot say, Smart at the end", () => {
  // What the engine recommends goes in both slots, over a model chosen before; a build chosen before gives way to the engine's own.
  const chosen = { ...defaultVoiceSettings(), end_of_turn: "silence" as const, stt: { catalog: "local", model: "whisper-large", language: null, build: "whisper-large/int8" } };
  expect(recommendedSetupPatch(chosen, RECOMMENDATION)).toEqual({ stt: { catalog: "local", model: "moonshine-tiny", build: null }, end_of_turn: "smart-turn" });
  // A provider's slot comes back to this device's.
  const remote = { ...defaultVoiceSettings(), tts: { catalog: "elevenlabs", model: "eleven_flash_v2_5", voice: "v1", speed: 1 } };
  expect(recommendedSetupPatch(remote, RECOMMENDATION)).toEqual({ stt: { catalog: "local", model: "moonshine-tiny", build: null }, tts: { catalog: "local", model: "kokoro-82m-v1.0", build: null } });
  // No recommendation (the page's engine): the defaults, so a model picked by hand before is not kept.
  expect(recommendedSetupPatch(chosen, null)).toEqual({ stt: { catalog: "local", model: "whisper-base", build: null }, end_of_turn: "smart-turn" });
  // Already so: nothing to change.
  expect(recommendedSetupPatch(defaultVoiceSettings(), null)).toBeNull();
  const applied = editVoiceSettings(chosen, recommendedSetupPatch(chosen, RECOMMENDATION)!, CATALOGS, RECOMMENDATION);
  expect(applied.stt).toEqual({ catalog: "local", model: "moonshine-tiny", language: null });
  expect(applied.end_of_turn).toBe("smart-turn");
});

test("what a task still needs downloaded: the slot's model, or the end of turn's, of this device's catalogue and not on disk", () => {
  const catalogs = (installed: boolean) => CATALOGS.map((catalog) => catalog.id === "local"
    ? { ...catalog, models: [...catalog.models.map((model) => model.id === "moonshine-tiny" ? { ...model, installed, builds: [build("moonshine-tiny/int8", { installed })] } : model),
      local("smart-turn-v3", "smart-turn", ["end-of-turn"], { installed, builds: [build("smart-turn-v3/fp32", { installed })] })] } : catalog) as CatalogView[];
  const settings = { ...defaultVoiceSettings(), stt: { catalog: "local", model: "moonshine-tiny", language: null } };
  expect(installTarget(settings, "stt", catalogs(false))).toBe("moonshine-tiny");
  expect(installTarget(settings, "end-of-turn", catalogs(false))).toBe("smart-turn-v3");
  expect(modelToInstall(settings, "stt", catalogs(false))).toBe("moonshine-tiny");
  expect(modelToInstall(settings, "end-of-turn", catalogs(false))).toBe("smart-turn-v3");
  expect(modelToInstall(settings, "stt", catalogs(true))).toBeNull();
  expect(modelToInstall(settings, "end-of-turn", catalogs(true))).toBeNull();
  // No end-of-turn model on this device, or a slot on a provider: nothing to download.
  expect(installTarget(settings, "end-of-turn", CATALOGS)).toBeNull();
  expect(installTarget({ ...settings, tts: { catalog: "elevenlabs", model: "eleven_flash_v2_5", voice: "v1", speed: 1 } }, "tts", catalogs(false))).toBeNull();
  expect(modelToInstall({ ...settings, tts: { catalog: "elevenlabs", model: "eleven_flash_v2_5", voice: "v1", speed: 1 } }, "tts", catalogs(false))).toBeNull();
});

test("what Recommended downloads: the recommended models , the end of turn's and the voice detector not on disk, in the build each install takes; unknown while one size is", () => {
  const catalogs = (here: string[] = [], turnBytes = 32e6) => [{ id: "local", name: null, status: { stale: false }, models: [
    local("whisper-base", "whisper", ["stt"], { installed: here.includes("whisper-base"), builds: [build("whisper-base/int8", { downloadBytes: 150e6, installed: here.includes("whisper-base") })] }),
    local("moonshine-tiny", "moonshine", ["stt"], { installed: here.includes("moonshine-tiny"), recommendedBuild: "moonshine-tiny/int8",
      builds: [build("moonshine-tiny/fp16", { downloadBytes: 900e6 }), build("moonshine-tiny/int8", { downloadBytes: 40e6, installed: here.includes("moonshine-tiny") })] }),
    local("kokoro-82m-v1.0", "kokoro", ["tts"], { installed: here.includes("kokoro-82m-v1.0"), builds: [build("kokoro/int8", { downloadBytes: 130e6, installed: here.includes("kokoro-82m-v1.0") })] }),
    local("smart-turn-v3", "smart-turn", ["end-of-turn"], { installed: here.includes("smart-turn-v3"), builds: [build("smart-turn-v3/fp32", { downloadBytes: turnBytes, installed: here.includes("smart-turn-v3") })] }),
  ] }] as unknown as CatalogView[];
  // The engine's pick, whatever was chosen before it; the defaults where it cannot say.
  const remote = { ...defaultVoiceSettings(), end_of_turn: "silence" as const, stt: { catalog: "elevenlabs", model: "scribe_v2", language: null } };
  expect(recommendedDownloadBytes(remote, RECOMMENDATION, catalogs())).toBe(40e6 + 130e6 + 32e6);
  expect(recommendedDownloadBytes(remote, null, catalogs())).toBe(150e6 + 130e6 + 32e6);
  expect(recommendedDownloadBytes(defaultVoiceSettings(), null, catalogs(["kokoro-82m-v1.0"]))).toBe(150e6 + 32e6);
  expect(recommendedDownloadBytes(defaultVoiceSettings(), null, catalogs(["whisper-base", "kokoro-82m-v1.0", "smart-turn-v3"]))).toBe(0);
  // The voice detector, which the voice installs by itself, with whichever build of it is here counting as here.
  const detector = (installed: boolean, available = true) => catalogs(["whisper-base", "kokoro-82m-v1.0", "smart-turn-v3"]).map((catalog) => ({ ...catalog, models: [...catalog.models,
    local("silero-vad", "silero-vad", ["vad"], { recommendedBuild: "silero-vad/a", builds: [build("silero-vad/a", { downloadBytes: 2e6, available }), build("silero-vad/b", { downloadBytes: 3e6, installed, available })] })] })) as CatalogView[];
  expect(recommendedDownloadBytes(defaultVoiceSettings(), null, detector(false))).toBe(2e6);
  expect(recommendedDownloadBytes(defaultVoiceSettings(), null, detector(true))).toBe(0);
  expect(recommendedDownloadBytes(defaultVoiceSettings(), null, detector(false, false))).toBe(0);
  expect(recommendedDownloadBytes(defaultVoiceSettings(), null, catalogs([], 0))).toBeNull();
  expect(recommendedDownloadBytes(defaultVoiceSettings(), null, [])).toBeNull();
});
