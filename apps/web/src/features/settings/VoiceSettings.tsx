import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useRoomStore } from "../../state/room-store";
import { Select, type SelectOption } from "../../components/ui/Select";
import { LanguagePicker } from "../../components/ui/LanguagePicker";
import { Button } from "../../components/ui/Button";
import { Field } from "../../components/ui/Field";
import { Group, Row } from "../../components/ui/Card";
import { Alert } from "../../components/ui/Alert";
import { RefreshIcon } from "../../components/ui/Icons";
import { Badge } from "../../components/ui/Badge";
import { Segmented } from "../../components/ui/Segmented";
import { voiceChoices, voiceSettingsToLoad, endOfTurnModel, endOfTurnModels, IDLE_UNLOAD_MINUTES, SPEED, type DeviceVoiceSettings as Settings, type Note } from "../../services/voice-settings.js";
import { SPEECH_LANGUAGES } from "../../services/system-language.js";
import { voicePreview } from "../../services/voice-preview";
import { useUiLanguage } from "../../i18n/use-ui-language";
import { translator, type Translate, type MessageKey } from "../../i18n/translator";
import { PROVIDER_SAYS, ProviderKeyNeeded, reasonState } from "./ProviderConnect";
import { NewMark } from "../highlights/highlights";
import { ModelPrepare } from "./ModelPrepare";
import { ModelRuntime } from "./ModelRuntime";
import { InfoTip } from "../../components/ui/InfoTip";
import { cancelDownload, catalogueShown, downloadModel, TryButton, TryPanel, useModelState, useVoiceTry, type ModelState, type SetupTry, type VoiceTry } from "./ModelSetup";
import { TurnTry, type TurnTryHandle } from "./TurnTry";
import { useMedia } from "../../state/call-layout";
import { SETTINGS_PHONE_QUERY, useSectionShown } from "./settings-levels";
import { VoicePicker } from "./VoicePicker";
import { ModelLanguageNotice, ModelLanguages } from "./ModelLanguages";
import { languageName, languageSupported } from "./model-languages";
import { listedOption } from "./model-facts";
import type { ModelBuild } from "@sidevoice/engine";

/* The call's voice as the person chooses it, for what transcribes and for what speaks: where it runs — this device, or
 * a remote provider — then, on this device, a family of models and one of them, made ready here (ModelPrepare); then
 * its own options once it is ready (the language heard; the voice and its speed). When a turn ends is Advanced's. The
 * choices are the engine's catalogues; what cannot be chosen is listed greyed out, with why. Each choice applies as it is
 * made; a model not ready yet waits while the one in use stays (`useVoiceReadiness` says which wait). The first-run
 * setup shows the same, with `setup`, and its Continue waits for them. */

/** A family as people read it: its id with a capital ("whisper" → "Whisper"); families are products' own names. */
const familyName = (family: string) => family.charAt(0).toUpperCase() + family.slice(1);

/** What the pane says about a choice, in words: its message, why a model does not run here, a catalogue's reason by its
 *  code, and a provider's own words after a reason that is the provider answering. */
function noteText(t: Translate, note: Note | null | undefined) {
  if (!note) return "";
  const reasons = note.reasons?.map((code) => t(("voice.unfit." + code) as MessageKey)).join("; ");
  const code = note.key === "voice.catalog.reason" ? String(note.params?.code ?? "") : "";
  const state = code ? reasonState(code) : null;
  const text = code === "credential-missing" ? t("voice.catalog.noKey")
    : code === "storage-blocked" ? t("storage.blocked")
    : state && state !== "problem" && state !== "connected" ? t(("voice.catalog.why." + state) as MessageKey)
    : t(note.key as MessageKey, { ...note.params, ...(reasons ? { reasons } : {}) });
  return note.detail && state && PROVIDER_SAYS.has(state) ? text + " — " + note.detail : text;
}

type Source = { id: string; local: boolean; name: string | null; disabled: boolean; note: Note | null };
type Option = { id: string; group: string | null; disabled: boolean; runs: boolean; note: Note | null };
type Task = "stt" | "tts";

type Edit = Parameters<NonNullable<typeof window.sidevoiceActions>["editVoice"]>[0];
const edit = (patch: Edit) => window.sidevoiceActions?.editVoice(patch);
const keyless = (note: Note | null | undefined) => note?.key === "voice.catalog.reason" && note.params?.code === "credential-missing";

/** What a slot offers, from the engine's catalogues and the settings being edited. */
function useChoices(draft: Settings) {
  const catalogs = useRoomStore((state) => state.facts.voiceCatalogue.catalogs);
  return useMemo(() => voiceChoices(catalogs, draft, SPEECH_LANGUAGES), [catalogs, draft]);
}

/** What the pane says about a choice, in its list: under it, or as why it cannot be chosen when it cannot. */
function noted(t: Translate, option: { disabled: boolean; note: Note | null }): Pick<SelectOption, "description" | "reason"> {
  const text = noteText(t, option.note);
  if (!text) return {};
  return option.disabled ? { reason: text } : { description: text };
}

type Listed = { id: string; builds?: ModelBuild[]; recommendedBuild?: string; installed?: boolean; languages?: string[] };

/** The app's «Recomendado»: the one Badge "Avanzado" draws next to the recommended build (ModelRuntime.tsx), the same
 *  wherever the engine's recommendation is said — Model's label row, the model and family lists. */
function RecommendedBadge({ t }: { t: Translate }) {
  return <Badge tone="accent">{t("runtime.recommended")}</Badge>;
}

/** What a model of this device says in the Model list, while it can be chosen: its download size at the end of its
 *  name's line, its hardware under it (model-facts.tsx, sidevoice-web#340). Put before what the pane says of the model
 *  (`noted`), which takes the line under it. */
function optionFacts(t: Translate) {
  return (model: Listed | undefined, disabled: boolean): Pick<SelectOption, "badge" | "description"> => model && !disabled ? listedOption(model, t) : {};
}

function SourceSelect({ id, value, sources, onChange, t }: { id: string; value: string; sources: Source[]; onChange: (catalog: string) => void; t: Translate }) {
  return (
    <Select id={id} value={value} onValueChange={onChange} options={sources.map((source) => ({
      value: source.id, label: source.local ? t("voice.source.local") : source.name ?? source.id, disabled: source.disabled, ...noted(t, source),
    }))} />
  );
}

/** The family first, then a model of it: a family changed picks its best model for this device (its first in the
 *  engine's recommended list), else its first that runs here. A provider's models have no family, and are one list.
 *  On this device the engine's recommendation is said with «Recomendado» (RecommendedBadge): in Model's label row while
 *  the recommended model is the one chosen, and on its entry and its family's in the open lists; its family comes
 *  first, and each family's models in the order the engine ranks them. A model that does not speak the language in use
 *  says so quietly under it, and can still be chosen. */
function ModelPickers({ task, draft, options, locked, needsKey, t }: { task: Task; draft: Settings; options: Option[]; locked: boolean; needsKey: boolean; t: Translate }) {
  const catalogs = useRoomStore((state) => state.facts.voiceCatalogue.catalogs);
  const recommendation = useRoomStore((state) => state.facts.voiceRecommendation?.[task]);
  const ui = useUiLanguage();
  const facts = optionFacts(t);
  const local = draft[task].catalog === "local";
  // This device's models as its catalogue lists them, for their facts; a provider's say none.
  const listed: Listed[] = local ? catalogs.find((catalog) => catalog.id === "local")?.models ?? [] : [];
  // The engine's recommendation is this device's: none for a provider's models.
  const ranked = local ? recommendation?.ranked ?? [] : [];
  const recommended = local ? recommendation?.choice?.model ?? null : null;
  const recommendedFamily = options.find((option) => option.id === recommended)?.group ?? null;
  const place = (id: string) => { const index = ranked.findIndex((pick) => pick.model === id); return index < 0 ? ranked.length : index; };
  const families = [...new Set(options.map((option) => option.group).filter((group): group is string => !!group))];
  const current = options.find((option) => option.id === draft[task].model);
  const family = current?.group ?? null;
  // What runs here is the engine's word (voiceChoices): a family with no model that does, and a model that does not, are
  // left out of the main view (Advanced lists them, with why); the one in use stays so the list can show it.
  const familyRuns = (name: string) => options.some((option) => option.group === name && option.runs);
  const runningFamilies = families.filter((name) => familyRuns(name) || name === family);
  const shownFamilies = recommendedFamily && runningFamilies.includes(recommendedFamily)
    ? [recommendedFamily, ...runningFamilies.filter((name) => name !== recommendedFamily)] : runningFamilies;
  const inFamily = families.length ? options.filter((option) => option.group === family || (!option.group && option.id === draft[task].model)) : options;
  // A stable sort: what the engine does not rank keeps the catalogue's order, after what it does.
  const shown = inFamily.filter((option) => option.runs || option.id === draft[task].model).sort((a, b) => place(a.id) - place(b.id));
  // The language in use, as the model block says whether a model supports it (ModelLanguageNotice).
  const inUse = draft.stt.language ?? ui;
  const unsupported = (model: Listed | undefined) => !!model?.languages && !languageSupported(model.languages, inUse);
  const unsupportedText = () => {
    const text = t("voice.languages.unsupported", { language: languageName(inUse) });
    return text.charAt(0).toLocaleUpperCase(ui) + text.slice(1);
  };
  // Only a model that runs here is ever picked for the person: the family's best for this device, else its first.
  const pickFamily = (next: string) => {
    const runsIn = (id: string) => options.some((option) => option.id === id && option.group === next && option.runs);
    const best = ranked.find((pick) => runsIn(pick.model))?.model ?? options.find((option) => option.group === next && option.runs)?.id;
    if (best) edit({ [task]: { model: best } });
  };
  const modelOption = (option: Option) => {
    const model = listed.find((each) => each.id === option.id);
    const { badge, description } = facts(model, option.disabled);
    const isRecommended = option.id === recommended;
    const soft = !option.disabled && unsupported(model);
    return {
      value: option.id, label: option.id, disabled: option.disabled,
      ...(isRecommended ? { badge: <span className="model-list-badges"><RecommendedBadge t={t} />{badge}</span> } : badge ? { badge } : {}),
      ...(description || soft ? { description: <>{description}{soft && <span className="model-list-unsupported">{description && <span className="sr-only"> · </span>}{unsupportedText()}</span>}</> } : {}),
      ...noted(t, option),
    };
  };
  return <>
    {shownFamilies.length > 0 && <Field label={t("voice.family")}>
      <Select id={task + "-family"} value={family ?? ""} disabled={locked || needsKey} onValueChange={pickFamily} placeholder={t("voice.family.none")}
        options={shownFamilies.map((name) => ({ value: name, label: familyName(name), ...(name === recommendedFamily ? { badge: <RecommendedBadge t={t} /> } : {}) }))} />
    </Field>}
    <Field label={t("voice.model")} aside={recommended && draft[task].model === recommended ? <RecommendedBadge t={t} /> : undefined}>
      <Select id={task + "-model"} value={needsKey ? "" : draft[task].model} disabled={locked || needsKey} placeholder={needsKey ? t("voice.prepare.badge.needsKey") : undefined}
        onValueChange={(model) => edit({ [task]: { model } })} options={shown.map(modelOption)} />
    </Field>
  </>;
}

/** A slot chosen with no model (a provider whose key just came) takes its catalogue's first runnable one: on this
 *  device, the one the engine recommends when it runs. */
function useFirstModel(task: "stt" | "tts") {
  const draft = useRoomStore((state) => state.facts.voiceDraft ?? state.facts.voiceSettings);
  const catalogs = useRoomStore((state) => state.facts.voiceCatalogue.catalogs);
  const recommended = useRoomStore((state) => state.facts.voiceRecommendation?.[task]?.choice?.model);
  useEffect(() => {
    const slot = draft?.[task];
    if (!slot || slot.model) return;
    const runnable = (catalogs.find((catalog) => catalog.id === slot.catalog)?.models ?? [])
      .filter((model) => model.capabilities.includes(task) && (!model.builds || model.builds.some((build) => build.available)));
    const first = (slot.catalog === "local" ? runnable.find((model) => model.id === recommended) : undefined) ?? runnable[0];
    if (first) window.sidevoiceActions?.editVoice({ [task]: { model: first.id } });
  }, [draft, catalogs, task, recommended]);
}

/** One slot: where it runs, its model made ready and tried in its block, then its options. A provider that only lacks
 *  its key can be chosen, and a row under it says so, with Connect: the key's entry, as Providers opens it, saved where
 *  Providers keeps it; once kept, the row goes and its source takes the focus. `setup`: the first-run setup's, whose
 *  try is its own (`trial`), shown in the block all the same. */
function SlotSettings({ task, draft, setup, trial: setupTry }: { task: Task; draft: Settings; setup: boolean; trial?: SetupTry }) {
  useFirstModel(task);
  const t = translator();
  const choices = useChoices(draft);
  const slot = choices[task];
  const model = useModelState(task, draft);
  // A model chosen that is not here yet waits; the one in use stays until it is ready, then it switches.
  const inUse = useRoomStore((state) => state.facts.voiceSettings?.[task]);
  const pending = !setup && inUse && (inUse.catalog !== draft[task].catalog || inUse.model !== draft[task].model)
    ? t("voice.prepare.willSwitch", { model: inUse.model }) : undefined;
  const speechLanguage = useRoomStore((state) => state.facts.speechLanguage);
  const own = useVoiceTry(setup ? null : task, { keep: false });
  // On a phone, Settings' section left for the list of them, or Settings closed, stops its try: it is out of sight.
  const phone = useMedia(SETTINGS_PHONE_QUERY);
  const shown = useSectionShown(task === "stt" ? "transcription" : "voice");
  const away = phone && !shown;
  useEffect(() => { if (!setup && away && own.trial.phase === "running") own.cancel(); }, [away]); // eslint-disable-line react-hooks/exhaustive-deps
  // A provider that only lacks its key can be chosen, and asks for it below.
  const sources = slot.sources.map((source) => keyless(source.note) ? { ...source, disabled: false } : source);
  const sourceNote = slot.sources.find((source) => source.id === draft[task].catalog)?.note;
  const current = slot.sources.find((source) => source.id === draft[task].catalog);
  const remote = current && !current.local ? current : null;
  const provider = model.needsKey ? current : null;
  const optionNote = slot.options.find((option: Option) => option.id === draft[task].model)?.note;
  // Its languages, after its note: the one chosen to transcribe is the one the voice speaks too (none: automatic).
  const languages = model.model?.languages ?? [];
  const chosenLanguage = draft.stt.language ?? null;
  const note = optionNote ? noteText(t, optionNote) : "";
  const catalogs = useRoomStore((state) => state.facts.voiceCatalogue.catalogs);
  const preview = voicePreview(draft, catalogs, speechLanguage, useUiLanguage());
  // Settings' try says its sentence (the sample, editable once it is shown); the first-run setup's is the setup's,
  // started from its footer too.
  const [sentence, setSentence] = useState(() => preview.sample);
  const edited = useRef(false);
  useEffect(() => { if (!edited.current) setSentence(preview.sample); }, [preview.sample]);
  const editSentence = (text: string) => { edited.current = true; setSentence(text); };
  const handle: VoiceTry | null = setupTry ?? (setup ? null : { ...own, start: () => void own.run(task === "stt" ? {} : { text: sentence.trim(), language: preview.language }),
    ...(task === "tts" ? { sentence, setSentence: editSentence } : {}) });
  // Why the try cannot run now, in the words the setup's footer uses: its model not ready, no sentence to say. Said in
  // the try's block, which the setup shows whether or not the model is ready (Settings, once it is).
  const reasonId = useId();
  const tryReason = !model.model || !model.ready ? t(task === "stt" ? "settings.save.waitTranscription" : "settings.save.waitVoice")
    : task === "tts" && !(setupTry?.sentence ?? sentence).trim() ? t("wizard.wait.sentence") : "";
  const tryButton = handle && <TryButton task={task} handle={handle} id={setupTry ? "wizard-card-try" : task + "-try"} again={setupTry?.tried}
    reason={tryReason} reasonId={reasonId} t={t} />;
  const tryPanel = handle && <TryPanel task={task} handle={handle} model={draft[task].model} hint={setupTry?.hint} sample={setupTry?.sample} button={tryButton} t={t} />;
  const voices = task === "tts" ? choices.tts.voices : [];
  const speed = task === "tts" ? choices.tts.speed : null;
  // A key kept from here: said, and the focus on the slot's source (its box, found in this slot's group: the setup and
  // Settings may both be drawn, each with its own).
  const announce = useRef<HTMLParagraphElement>(null);
  const [keyNote, setKeyNote] = useState("");
  const keyKept = (name: string) => {
    setKeyNote(t("keys.connected", { provider: name }));
    announce.current?.closest(".ui-group")?.querySelector<HTMLElement>(`#${task}-source`)?.focus();
  };
  // The model's own settings (language; voice and speed), in a card of their own under the model once it can take them.
  const modelSettings = model.ready ? <>
    {model.ready && task === "stt" && <Row label={<>{t("voice.language")}<NewMark id="feature:speech-language" /></>} description={t("voice.language.hint")} htmlFor="stt-language">
      <LanguagePicker id="stt-language" value={draft.stt.language ?? ""} label={t("voice.language")} onValueChange={(language) => edit({ stt: { language: language || null } })}
        options={[{ value: "", label: t("voice.language.detect") }, ...choices.stt.languages.map((tag: string) => ({ value: tag, label: languageName(tag) }))]} />
    </Row>}
    {/* Always a list, even with the automatic voice alone in it: what the voice is, and that it is a choice. */}
    {model.ready && task === "tts" && <Row label={t("voice.voice")} htmlFor="tts-voice">
      <VoicePicker id="tts-voice" value={draft.tts.voice ?? ""} automatic={t(choices.tts.automaticVoice as MessageKey)}
        voices={voices} onValueChange={(voice) => edit({ tts: { voice: voice || null } })} />
    </Row>}
    {model.ready && speed && <Row label={t("voice.speed")} htmlFor="tts-speed">
      <span className="voice-speed">
        <input id="tts-speed" type="range" min={speed.min} max={speed.max} step={SPEED.step} value={draft.tts.speed} onChange={(event) => edit({ tts: { speed: Number(event.target.value) } })} />
        <output id="tts-speed-value" htmlFor="tts-speed">{draft.tts.speed.toFixed(2)}×</output>
      </span>
    </Row>}
  </> : null;
  return (
    <Group>
      <Row label={t("voice.source")} description={sourceNote && !provider ? noteText(t, sourceNote) : undefined} htmlFor={task + "-source"}>
        <SourceSelect id={task + "-source"} value={draft[task].catalog} sources={sources} onChange={(catalog) => edit({ [task]: { catalog } })} t={t} />
      </Row>
      {remote && <ProviderKeyNeeded key={remote.id} provider={remote.id} name={remote.name ?? remote.id} needed={!!provider} onDone={() => keyKept(remote.name ?? remote.id)} />}
      <Row label={t("voice.model")} block>
        <ModelPrepare id={task + "-model-card"} actionIds={task + "-model"} pending={pending} status={model.status} model={draft[task].model} size={model.local ? model.size : null} fraction={model.fraction} error={model.failure} errorDetails={model.failureDetails}
          meta={!model.needsKey && note || undefined} pickers={(locked) => <ModelPickers task={task} draft={draft} options={slot.options} locked={locked} needsKey={model.needsKey} t={t} />}
          languages={!model.needsKey && languages.length ? <ModelLanguages languages={languages} chosen={chosenLanguage} /> : undefined}
          notice={model.needsKey ? undefined : <ModelLanguageNotice languages={languages} chosen={chosenLanguage} />} build={model.local ? model.build : null}
          runtime={<ModelRuntime task={task} state={model} locked={model.installing} />}
          onDownload={() => downloadModel(task)} onCancel={cancelDownload} onRetry={() => downloadModel(task)} />
      </Row>
      {modelSettings && <Row label={t("voice.modelSettings")} block>
        <div className="turn-try-card model-settings-card" id={task + "-model-settings"}>{modelSettings}</div>
      </Row>}
      {/* The try, last, after all of the slot's settings: the same place and the same block as End of turn's. In the
          setup there before its model is, its button waiting for it and saying why, so the step looks the same. */}
      {handle && (model.ready || setup) && <Row label={t(task === "stt" ? "try.title.stt" : "try.title.tts")} block>
        <div className="turn-try turn-try-card" id={task + "-try-block"}>
          {/* Each try lays out its own button, beside its level (SttTry, TtsTry). */}
          {tryPanel}
          {tryReason && handle.trial.phase !== "running" && <p className="turn-try-reason" id={reasonId}>{tryReason}</p>}
        </div>
      </Row>}
      <p ref={announce} className="sr-only" role="status">{keyNote}</p>
    </Group>
  );
}

type SlotProps = { draft: Settings; setup?: boolean; trial?: SetupTry };

/** Where speech is transcribed: source, model, language. */
export function TranscriptionChoices({ draft, setup = false, trial }: SlotProps) {
  return <SlotSettings task="stt" draft={draft} setup={setup} trial={trial} />;
}

/** How replies sound: source, model, voice, speed. */
export function SpeechChoices({ draft, setup = false, trial }: SlotProps) {
  return <SlotSettings task="tts" draft={draft} setup={setup} trial={trial} />;
}

/** When the person's turn ends: how long a pause may be (fast, normal, calm), and what decides it — silence, or the
 *  smart model when it runs here (else why not); and a try of both together (TurnTry), in a card of its own after
 *  the choices. `setup`: the first-run setup's;
 *  `active`: in sight (Settings' section on show), a try that runs stopping when it is not. */
export function TurnChoices({ draft, setup = false, active = true, turnTry }: { draft: Settings; setup?: boolean; active?: boolean; turnTry?: TurnTryHandle }) {
  const t = translator();
  const choices = useChoices(draft);
  const patience: { value: Settings["patience"]; label: MessageKey; hint: MessageKey }[] = [
    { value: "fast", label: "voice.patience.fastShort", hint: "voice.patience.fast" },
    { value: "normal", label: "voice.patience.normal", hint: "voice.patience.normalHint" },
    { value: "calm", label: "voice.patience.calmShort", hint: "voice.patience.calm" },
  ];
  const current = patience.find((option) => option.value === draft.patience) ?? patience[1];
  // Smart where its model runs here; silence where it does not (voiceSettingsHere), whatever was kept.
  const smart = draft.end_of_turn === "smart-turn" && choices.endOfTurn.smartTurn;
  const turn = useModelState("end-of-turn", draft);
  const catalogs = useRoomStore((state) => state.facts.voiceCatalogue.catalogs);
  const turnModels = useMemo(() => endOfTurnModels(catalogs), [catalogs]);
  const listFacts = optionFacts(t);
  const saved = useRoomStore((state) => state.facts.voiceSettings);
  // What ends turns until the chosen model is ready: the smart model in use when it is on disk, else silence — Smart
  // kept without its model too (voiceSettingsToLoad). As the slots say it, outside the setup (nothing is in use there).
  const inUse = saved ? voiceSettingsToLoad(saved, catalogs) : null;
  const inUseModel = inUse?.end_of_turn === "smart-turn" ? endOfTurnModel(catalogs, inUse.turn_model)?.id ?? null : null;
  const turnPending = !setup && inUse && inUseModel !== turn.model?.id
    ? t(inUseModel ? "voice.prepare.willSwitch" : "voice.prepare.willSwitchSilence", { model: inUseModel ?? "" }) : undefined;
  // In the same place whichever end of turn is chosen, so switching keeps a try that runs, and the focus.
  const tryIt = <TurnTry draft={draft} smart={smart} smartReady={turn.ready} setup={setup} active={active} handle={turnTry} />;
  return (
    <Group title={t("settings.call.turn")}>
      <Row label={<>{t("voice.patience")}<InfoTip label={t("voice.patience.infoLabel")}>{t("voice.patience.info")}</InfoTip></>} description={t(current.hint)}>
        <Segmented size="sm" label={t("voice.patience")} value={draft.patience} onChange={(value) => edit({ patience: value })}
          items={patience.map((option) => ({ value: option.value, label: t(option.label) }))} />
      </Row>
      <Row label={<>{t("voice.endOfTurn")}<InfoTip label={t("voice.endOfTurn.infoLabel")}>{t("voice.endOfTurn.info")}</InfoTip><NewMark id="feature:end-of-turn-smart" /></>}
        description={choices.endOfTurn.note ? noteText(t, choices.endOfTurn.note) : t(smart ? "voice.endOfTurn.smartHint" : "voice.endOfTurn.silenceHint")}>
        <Select id="voice-end-of-turn" aria-label={t("voice.endOfTurn")} value={smart ? "smart-turn" : "silence"} onValueChange={(value) => edit({ end_of_turn: value as Settings["end_of_turn"] })}
          options={[{ value: "smart-turn", label: t("voice.endOfTurn.smart"), disabled: !choices.endOfTurn.smartTurn }, { value: "silence", label: t("voice.endOfTurn.silence") }]} />
      </Row>
      {smart && turn.model && <Row label={t("voice.endOfTurn.model")} description={t("voice.endOfTurn.modelHint")} block>
        <ModelPrepare id="turn-model-card" actionIds="turn-model" pending={turnPending} status={turn.status} model={turn.model.id} size={turn.size} build={turn.build} fraction={turn.fraction} error={turn.failure} errorDetails={turn.failureDetails}
          pickers={(locked) => <Field label={t("voice.model")}>
            {/* Just the models: one today, more later; no families or runtime here. */}
            <Select id="turn-model" value={turn.model!.id} disabled={locked} onValueChange={(model) => edit({ turn_model: model })}
              options={turnModels.filter((model: Listed) => model.id === turn.model!.id || model.builds?.some((build) => build.available)).map((model: Listed) => {
                const disabled = !model.builds?.some((build) => build.available);
                return { value: model.id, label: model.id, disabled, ...listFacts(model, disabled) };
              })} />
          </Field>}
          onDownload={() => downloadModel("end-of-turn")} onCancel={cancelDownload} onRetry={() => downloadModel("end-of-turn")} />
      </Row>}
      {tryIt}
    </Group>
  );
}

/** How long this device keeps its models loaded with nothing to do, before freeing their memory. */
export function IdleUnloadChoice({ draft }: { draft: Settings }) {
  const t = translator();
  return (
    <Row label={t("settings.advanced.idleUnload")} description={t("settings.advanced.idleUnloadHint")} htmlFor="voice-idle-unload">
      <Select id="voice-idle-unload" value={String(draft.idle_unload_minutes)} onValueChange={(minutes) => edit({ idle_unload_minutes: Number(minutes) })}
        options={IDLE_UNLOAD_MINUTES.map((minutes: number) => ({ value: String(minutes), label: t("settings.advanced.minutes", { n: minutes }) }))} />
    </Row>
  );
}

/** Whether Save can keep what is being edited: each slot's chosen model ready to use — on this device, or a provider's.
 *  What waits says why, by slot. */
export function useVoiceReadiness() {
  const draft = useRoomStore((state) => state.facts.voiceDraft ?? state.facts.voiceSettings);
  const stt = useModelState("stt", draft);
  const tts = useModelState("tts", draft);
  const turn = useModelState("end-of-turn", draft);
  const waits = (model: ModelState) => !!model.model && !model.ready;
  return { stt: waits(stt), tts: waits(tts), turn: waits(turn) };
}

/** A slot's pane in Settings: the catalogue loading or failed, else the slot. */
export function SlotPane({ task }: { task: Task }) {
  const t = translator();
  const draft = useRoomStore((state) => state.facts.voiceDraft ?? state.facts.voiceSettings);
  const catalogue = useRoomStore((state) => state.facts.voiceCatalogue);
  return <>
    {!catalogueShown(catalogue) && (catalogue.state === "loading" || catalogue.state === "idle") ? <p className="muted" role="status">{t("voice.loading")}</p> : null}
    {catalogue.state === "failed" ? <Alert tone="danger" title={catalogue.error} details={catalogue.details} action={<Button variant="secondary" id={task + "-catalogue-retry"} size="sm" onClick={() => void window.sidevoiceActions?.loadVoiceCatalogue()}><RefreshIcon />{t("voice.retry")}</Button>} /> : null}
    {catalogueShown(catalogue) && draft ? (task === "stt" ? <TranscriptionChoices draft={draft} /> : <SpeechChoices draft={draft} />) : null}
  </>;
}
