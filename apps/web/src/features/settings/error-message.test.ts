import { expect, test } from "vitest";
import { errorLine, errorMessage, roomFailure, voiceFailure, worded } from "./error-message";
import { translator, UI_LANGUAGES } from "../../i18n/translator";

/* A failure as people read it (AGENTS.md): a known code in the bundle's words, in English and in Spanish; any other a
 * generic line about what failed, its code and its own text behind Details; a raw text never the sentence. */

const en = translator("en"), es = translator("es");
const engine = (code: string, detail?: string) => Object.assign(new Error(code), { code, params: {} }, detail ? { detail } : {});

test("a known code is the bundle's sentence, in English and in Spanish", () => {
  expect(voiceFailure(engine("download-failed"), { what: "download", t: en }))
    .toEqual({ text: "The model could not be downloaded. Check the connection and try again." });
  expect(voiceFailure(engine("download-failed"), { what: "download", t: es }))
    .toEqual({ text: "No se pudo descargar el modelo. Comprueba la conexión y vuelve a intentarlo." });
  expect(voiceFailure({ code: "microphone-denied" }, { inApp: true, t: es }).text).toMatch(/bloqueado para Sidevoice/);
  expect(roomFailure({ key: "room_is_full" }, { t: en }).text).toMatch(/maximum number of devices/);
  expect(roomFailure({ key: "room_is_full" }, { t: es }).text).toMatch(/máximo de dispositivos/);
});

test("the same failure under another name, and a build that does not fit, say why in the bundle's words", () => {
  expect(voiceFailure({ code: "synthesis-failed" }, { t: en }).text).toBe(en("voice.failure.speech-failed"));
  expect(voiceFailure({ code: "host-capabilities-memoryMb" }, { t: en }).text).toBe(en("voice.failure.host-capabilities"));
  expect(voiceFailure({ code: "wasm-memory" }, { t: es }).text)
    .toBe("Ese modelo no se puede ejecutar en este dispositivo: necesita más memoria de la que una página puede usar. Elige otro.");
  expect(voiceFailure({ code: "trial-silence" }, { t: en }).text).toBe(en("wizard.trial.silence"));
  expect(voiceFailure({ code: "trial-preparation-timeout" }, { t: en }).text).toBe(en("wizard.trial.preparation-timeout"));
  expect(voiceFailure({ code: "model-load-failed" }, { t: en }).text).toBe(en("voice.failure.model-load-failed"));
  expect(en("voice.failure.model-load-failed")).not.toContain("smaller");
  expect(voiceFailure({ code: "model-needs-memory" }, { t: en }).text).toBe(en("voice.failure.memory"));
  expect(voiceFailure(new DOMException("The operation is insecure.", "SecurityError"), { t: en }).text).toBe(en("storage.blocked"));
});

test("a try is no call: its device failures say to try again, never to join, in every language; a call's keep their words", () => {
  const device = ["microphone-denied", "microphone-unavailable", "speaker-unavailable", "audio-device-unavailable", "audio-device-failed"] as const;
  for (const language of UI_LANGUAGES) {
    const t = translator(language);
    for (const code of device) {
      const trial = voiceFailure({ code }, { what: "try", t }).text;
      expect(trial, language + " " + code).toBe(t(`wizard.trial.${code}`));
      expect(trial, language + " " + code).not.toBe(t(`voice.failure.${code}`));
    }
    const app = voiceFailure({ code: "microphone-denied" }, { what: "try", inApp: true, t }).text;
    expect(app, language).toBe(t("wizard.trial.microphoneDeniedApp"));
    expect(app, language).not.toBe(t("voice.microphoneDeniedApp"));
  }
  // The same failure under the desktop app's other names.
  expect(voiceFailure({ code: "audio-device-unknown" }, { what: "try", t: en }).text).toBe(en("wizard.trial.audio-device-unavailable"));
  expect(voiceFailure({ code: "audio-device-failed" }, { what: "try", t: es }).text).toBe(es("wizard.trial.audio-device-failed"));
  // The call still tells to join again; a code the try has no words of its own for keeps the voice's.
  expect(voiceFailure({ code: "audio-device-failed" }, { what: "call", t: en }).text).toBe("The call's audio device failed. Connect it again and join again.");
  expect(voiceFailure({ code: "transcription-failed" }, { what: "try", t: en }).text).toBe(en("voice.failure.transcription-failed"));
});

test("an unknown code is the generic line about what failed; its code and its own text go to the details", () => {
  const raw = engine("format-model-unsupported", "invalid_request_error: Unsupported format model gpt-x");
  expect(voiceFailure(raw, { what: "try", t: en })).toEqual({
    text: "Something went wrong with the try.",
    details: "format-model-unsupported\ninvalid_request_error: Unsupported format model gpt-x",
  });
  expect(voiceFailure(raw, { what: "try", t: es }).text).toBe("Algo falló con la prueba.");
  expect(roomFailure(new TypeError("Failed to fetch"), { t: es }))
    .toEqual({ text: "Algo falló con la máquina.", details: "TypeError\nFailed to fetch" });
  // A caller's own generic line, in place of the generic one.
  expect(errorMessage({ key: "agents.mystery" }, { t: en, generic: en("agents.error.unknown") }))
    .toEqual({ text: "This action could not be completed.", details: "agents.mystery" });
});

test("a raw text is never the sentence, whatever shape the failure comes in", () => {
  const raw = "The native engine failed: format model ggml-small-q5 is not supported";
  for (const failure of [new Error(raw), raw, { message: raw }, { key: "internal", message: raw }, engine("internal", raw)]) {
    for (const t of [en, es]) {
      const said = voiceFailure(failure, { t });
      expect(said.text).not.toContain("format model");
      expect(said.said ?? "").not.toContain("format model");
      expect(said.details).toContain(raw);
    }
  }
  // A machine's refusal: its sentence, in whatever language it came, is only a detail.
  expect(roomFailure({ message: "The connection or conversation changed. The text was not sent." }, { t: es }))
    .toEqual({ text: "Algo falló con la máquina.", details: "The connection or conversation changed. The text was not sent." });
});

test("an engine failure that is not a provider's keeps its detail behind Details; a provider's refusal follows the sentence", () => {
  const transcription = voiceFailure(engine("transcription-failed", "400: format model whisper-1 unsupported"), { t: en });
  expect(transcription).toEqual({ text: en("voice.failure.transcription-failed"), details: "400: format model whisper-1 unsupported" });
  const rejected = voiceFailure(engine("credential-rejected", "invalid_api_key: Incorrect API key provided"), { t: es });
  expect(rejected).toEqual({ text: es("voice.failure.credential-rejected"), said: "invalid_api_key: Incorrect API key provided" });
  expect(errorLine(rejected)).toBe(es("voice.failure.credential-rejected") + " invalid_api_key: Incorrect API key provided");
});

test("a failure already worded for people is said as it is", () => {
  expect(roomFailure(worded("Ninguna máquina disponible."), { t: en })).toEqual({ text: "Ninguna máquina disponible." });
  expect(voiceFailure(Object.assign(new Error("x"), { code: "x", words: { text: "Said.", details: "raw" } }), { t: en }))
    .toEqual({ text: "Said.", details: "raw" });
});

test("nothing to go on is the generic line alone", () => {
  expect(voiceFailure(undefined, { what: "models", t: en })).toEqual({ text: "Something went wrong with the list of models." });
  expect(roomFailure(new Error(""), { t: es })).toEqual({ text: "Algo falló con la máquina." });
});

test("deleting a model: one still downloading, and one that could not be deleted, its detail only behind Details", () => {
  expect(voiceFailure(engine("model-installing"), { t: en }))
    .toEqual({ text: "This model is still downloading. Try again when it finishes." });
  expect(voiceFailure(engine("model-installing"), { t: es }))
    .toEqual({ text: "Este modelo aún se está descargando. Vuelve a intentarlo cuando termine." });
  const detail = "EBUSY: resource busy or locked, unlink '/models/whisper-small.bin'";
  expect(voiceFailure(engine("uninstall-failed", detail), { t: en })).toEqual({ text: "Couldn't delete this model.", details: detail });
  const said = voiceFailure(engine("uninstall-failed", detail), { t: es });
  expect(said).toEqual({ text: "No se pudo borrar este modelo.", details: detail });
  expect(said.text).not.toContain("EBUSY");
  expect(said.said).toBeUndefined();
});

test("what a provider refuses with is five distinct sentences, each followed by the provider's own words", () => {
  // The engine's codes for ElevenLabs' answers (sidevoice-engine's provider/api.rs): a key it does not know, a spent
  // quota, a scoped key without a permission, a plan without the voice or model, and too many requests at once. All
  // but the first used to read as the first, a key "revoked or mistyped".
  const refusals = [
    ["voice.failure.credential-rejected", "credential-rejected", "invalid_api_key: Invalid API key"],
    ["voice.failure.provider-quota", "provider-quota", "quota_exceeded: This request exceeds your quota of 10000."],
    ["voice.failure.permission-missing", "permission-missing", "missing_permissions: The API key you used is missing the permission text_to_speech to execute this operation."],
    ["voice.failure.plan-not-allowed", "plan-not-allowed", "voice_access_denied: You have no access to this voice."],
    ["voice.failure.rate-limited", "rate-limited", "too_many_concurrent_requests: Too many concurrent requests."],
  ] as const;
  for (const t of [en, es]) {
    const texts = refusals.map(([key, code, said]) => {
      const message = voiceFailure(engine(code, said), { t });
      expect(message).toEqual({ text: t(key), said });
      return message.text;
    });
    expect(new Set(texts).size).toBe(refusals.length);
  }
  expect(en("voice.failure.permission-missing")).toMatch(/missing a permission.*text to speech/);
  expect(en("voice.failure.plan-not-allowed")).toMatch(/plan doesn't allow/);
});

test("the room's absent-device refusal is said in this page's words, in every language, never as the machine's sentence or as a browser", () => {
  const refusal = { key: "room.browser_absent", message: "That browser is not in the call." };
  expect(roomFailure(refusal, { t: en })).toEqual({ text: "This device is no longer in the call. Tap to join again." });
  expect(roomFailure(refusal, { t: es }).text).toBe("Este dispositivo ya no está en la llamada. Pulsa para volver a entrar.");
  for (const language of UI_LANGUAGES) {
    const t = translator(language);
    expect(roomFailure(refusal, { t }).text, language).toBe(t("room.failure.deviceAbsent"));
    expect(t("room.failure.deviceAbsent") + t("room.failure.deviceAbsentRejoining"), language).not.toMatch(/browser/i);
  }
  expect(en("room.failure.deviceAbsentRejoining")).toBe("This device is no longer in the call. Joining again…");
});

test("a rename the room refuses is said in this page's words, in every language, its own sentence only behind Details", () => {
  const refusals = [
    { key: "room.title_invalid", message: "A conversation name needs 1 to 80 characters and no control characters.", words: "sidebar.renameInvalid" },
    { key: "room.thread_unknown", message: "That conversation was not found.", words: "room.failure.threadUnknown" },
    { key: "room.state_save_failed", message: "The state could not be saved.", words: "room.failure.stateNotSaved" },
  ] as const;
  for (const language of UI_LANGUAGES) {
    const t = translator(language);
    for (const { key, message, words } of refusals) {
      const said = roomFailure({ key, message }, { t, generic: t("sidebar.renameFailed") });
      expect(said.text, language + " " + key).toBe(t(words));
      expect(said.details, language + " " + key).toBe(message);
    }
  }
  // A failure that is none of those (the machine unreachable, an older room with no such route) is the rename's own line.
  expect(roomFailure(new TypeError("Failed to fetch"), { t: en, generic: en("sidebar.renameFailed") }).text).toBe("Could not rename the conversation.");
});
