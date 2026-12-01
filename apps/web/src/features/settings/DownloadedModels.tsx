import { useState, type ReactNode } from "react";
import { useRoomStore } from "../../state/room-store";
import { Button } from "../../components/ui/Button";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { IconButton } from "../../components/ui/IconButton";
import { Select } from "../../components/ui/Select";
import { Badge } from "../../components/ui/Badge";
import { InfoTip } from "../../components/ui/InfoTip";
import { EndOfTurnIcon, TranscriptionIcon, VoicesIcon, DeleteIcon, VoiceDetectionIcon } from "../../components/ui/Icons";
import { Row } from "../../components/ui/Card";
import { Alert } from "../../components/ui/Alert";
import { LOCAL_CATALOG } from "../../services/model-catalogs.js";
import { DELETE_UNUSED_DAYS, modelPurposes, staleModels, type ModelPurpose } from "../../services/model-housekeeping.js";
import { translator, type Translate, type MessageKey } from "../../i18n/translator";
import { sizeText } from "./ModelSetup";
import { voiceFailure, type ErrorMessage } from "./error-message";

/* The models on this device's storage, each with the space it takes and what it is for — a purpose chip: Transcription,
 * Voice, End of turn, Every call (the voice activity detector) — so a person knows Kokoro is a voice. Those in use come
 * first, marked In use, and are never offered for deletion; the others have Delete where the engine takes a model off the
 * device (`modelsRemovable`), asking first in its question (ConfirmDialog), with when they were last used where the
 * engine says, and Remove all, asked the same way. How
 * the list is organised is a design to compare (VARIANTS `models-list`): grouped in use / not in use, one plain list,
 * by purpose, or cards. Beside it, how long a model not used is kept (DeleteUnusedChoice). Freeing memory is another
 * thing (IdleUnloadChoice): it never deletes. */

/** A model on this device: its size, its last use, and what it is for (by what it can do). */
type Downloaded = { id: string; bytes: number; lastUsedAt: number | null; purpose: ModelPurpose };

/** What a model is for, by what it can do: the purpose chip. */
function purposeOf(capabilities: readonly string[] | undefined): ModelPurpose {
  const can = capabilities ?? [];
  return can.includes("stt") ? "transcription" : can.includes("tts") ? "voice" : can.includes("end-of-turn") ? "end-of-turn" : "every-call";
}

const PURPOSE_ICON: Record<ModelPurpose, ReactNode> = {
  transcription: <TranscriptionIcon size={13} />, voice: <VoicesIcon size={13} />, "end-of-turn": <EndOfTurnIcon size={13} />, "every-call": <VoiceDetectionIcon size={13} />,
};

function PurposeChip({ purpose, t }: { purpose: ModelPurpose; t: Translate }) {
  const label = PURPOSES.find((item) => item.purpose === purpose)!.chip;
  return <Badge size="sm" icon={PURPOSE_ICON[purpose]} className="model-purpose" data-purpose={purpose}>{t(label)}</Badge>;
}

const PURPOSES: { purpose: ModelPurpose; label: MessageKey; chip: MessageKey }[] = [
  { purpose: "transcription", label: "settings.section.transcription", chip: "settings.section.transcription" },
  { purpose: "voice", label: "settings.section.voice", chip: "settings.section.voice" },
  { purpose: "end-of-turn", label: "voice.endOfTurn", chip: "voice.endOfTurn" },
  { purpose: "every-call", label: "settings.advanced.everyCall", chip: "settings.advanced.everyCallChip" },
];

function useDownloaded(): Downloaded[] {
  const catalogs = useRoomStore((state) => state.facts.voiceCatalogue.catalogs);
  const local = catalogs.find((catalog) => catalog.id === LOCAL_CATALOG);
  return (local?.models ?? []).flatMap((model) => {
    const builds = (model.builds ?? []).filter((build) => build.installed);
    return builds.length ? [{ id: model.id, bytes: builds.reduce((sum, build) => sum + (build.downloadBytes || 0), 0), lastUsedAt: model.lastUsedAt ?? null, purpose: purposeOf(model.capabilities) }] : [];
  });
}

/** "12 days ago", in the interface's language. */
function ago(at: number, t: Translate) {
  const days = Math.floor((Date.now() - at) / 86_400_000);
  return days < 1 ? t("settings.advanced.usedToday") : days === 1 ? t("settings.advanced.usedYesterday") : t("settings.advanced.usedDaysAgo", { n: days });
}

/** What uses a model: what the saved settings use it for, and what the ones being edited do — while editing, the model
 *  in use is still in use. */
function usePurposes() {
  const catalogs = useRoomStore((state) => state.facts.voiceCatalogue.catalogs);
  const saved = useRoomStore((state) => state.facts.voiceSettings);
  const draft = useRoomStore((state) => state.facts.voiceDraft);
  const now = modelPurposes(catalogs, saved), editing = modelPurposes(catalogs, draft ?? saved);
  return (model: string) => [...new Set([...editing(model), ...now(model)])];
}

/** Deletes `ids` one by one: how many went, and the first that stayed with why (running now, or why in words). */
async function deleteAll(ids: string[]) {
  let done = 0, kept: { id: string; running: boolean; why: ErrorMessage } | null = null;
  for (const id of ids) {
    try { await window.sidevoiceActions?.uninstallVoiceModel?.(id); done++; }
    catch (failure) {
      kept ??= { id, running: (failure as { code?: string } | null)?.code === "model-in-use", why: voiceFailure(failure, { what: "delete" }) };
    }
  }
  return { done, kept };
}

function DownloadedModel({ model, inUse, removable, chip = true, t }: { model: Downloaded; inUse: boolean; removable: boolean; chip?: boolean; t: Translate }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  // Why it was not deleted: in use (needs attention, amber) or a failure (red).
  const [error, setError] = useState<{ failure: ErrorMessage; tone: "warning" | "danger" } | null>(null);
  const size = sizeText(model.bytes);
  async function remove() {
    setBusy(true); setError(null);
    try {
      await window.sidevoiceActions?.uninstallVoiceModel?.(model.id);
      setAsking(false);
      // Its row goes: the focus goes to the list rather than to the page (after its question has given it back to Delete).
      requestAnimationFrame(() => document.getElementById("downloaded-models")?.focus());
    }
    catch (failure) {
      const code = (failure as { code?: string } | null)?.code;
      setError(code === "model-in-use" ? { failure: { text: t("settings.advanced.deleteBusy", { model: model.id }) }, tone: "warning" }
        : { failure: voiceFailure(failure, { what: "delete" }), tone: "danger" });
      setAsking(false);
    } finally { setBusy(false); }
  }
  return (
    <div className="downloaded-model" data-model={model.id}>
      <div className="downloaded-model-main">
        <span className="downloaded-model-copy">
          <span className="downloaded-model-title"><code className="downloaded-model-name">{model.id}</code>
            {/* The voice detector: every call needs it, so it is never offered for deletion — said why, right by its name. */}
            {inUse && model.purpose === "every-call" && <InfoTip label={t("settings.advanced.vadInfoLabel")}>{t("settings.advanced.vadInfo")}</InfoTip>}
            {chip && <PurposeChip purpose={model.purpose} t={t} />}
            {inUse && <Badge status="connected" size="sm" data-animate>{t("settings.advanced.inUse")}</Badge>}
            {!inUse && model.lastUsedAt ? <span className="downloaded-model-used">{ago(model.lastUsedAt, t)}</span> : null}</span>
          {/* Its size, then Delete as a quiet × at the far end, in a column kept for every row (empty where it cannot go):
              both always in the same place, whatever the row carries. */}
          <span className="downloaded-model-size">{size}</span>
          <span className="downloaded-model-action">{removable && !inUse && <IconButton size="sm" label={t("settings.advanced.deleteNamed", { model: model.id })} aria-haspopup="dialog" onClick={() => setAsking(true)}><DeleteIcon /></IconButton>}</span>
        </span>
      </div>
      <ConfirmDialog open={asking} className="downloaded-model-dialog" title={t("settings.advanced.deleteConfirm", { model: model.id, size })}
        confirm={t("settings.advanced.delete")} icon={<DeleteIcon />} busy={busy} status={t("ui.loading")}
        onCancel={() => setAsking(false)} onConfirm={() => void remove()}>
        <p>{t("settings.advanced.deleteAgain")}</p>
      </ConfirmDialog>
      {error && <Alert tone={error.tone} live className="downloaded-model-error" failure={error.failure} onDismiss={() => setError(null)} />}
    </div>
  );
}

export function DownloadedModels() {
  const t = translator();
  const models = useDownloaded();
  const purposes = usePurposes();
  const removable = useRoomStore((state) => state.facts.modelsRemovable);
  const total = sizeText(models.reduce((sum, model) => sum + model.bytes, 0));
  const [askingAll, setAskingAll] = useState(false);
  const [busyAll, setBusyAll] = useState(false);
  const [allNote, setAllNote] = useState<{ failure: ErrorMessage; tone: "warning" | "danger" } | null>(null);
  const inUse = (model: Downloaded) => purposes(model.id).length > 0;
  // One plain list: the voice detector first (every call needs it), then the rest in use by purpose, then those not in
  // use, the largest first, as storage lists are.
  const rank = (model: Downloaded) => model.purpose === "every-call" && inUse(model) ? 0 : inUse(model) ? 1 : 2;
  const order = (list: Downloaded[]) => [...list].sort((x, y) => rank(x) - rank(y)
    || (inUse(x) ? PURPOSES.findIndex((p) => p.purpose === x.purpose) - PURPOSES.findIndex((p) => p.purpose === y.purpose) : y.bytes - x.bytes));
  const sorted = order(models);
  const unused = sorted.filter((model) => !inUse(model));
  const freed = sizeText(unused.reduce((sum, model) => sum + model.bytes, 0));
  // Remove all's question says what it said when asked, while it deletes (the list shrinks under it).
  const [asked, setAsked] = useState({ count: 0, size: "" });
  async function removeAll() {
    setBusyAll(true); setAllNote(null);
    const { done, kept } = await deleteAll(unused.map((model) => model.id));
    setBusyAll(false); setAskingAll(false);
    if (kept) setAllNote(kept.running ? { failure: { text: t("settings.advanced.deleteAllPartial", { done, count: unused.length, model: kept.id }) }, tone: "warning" }
      : { failure: { text: t("settings.advanced.deleteAllFailed", { done, count: unused.length, model: kept.id, reason: kept.why.text }), details: kept.why.details }, tone: "danger" });
    // After its question has given the focus back to Remove all (gone, with nothing left to remove): the list.
    requestAnimationFrame(() => document.getElementById("downloaded-models")?.focus());
  }
  const row = (model: Downloaded, chip = true) => <DownloadedModel key={model.id} model={model} inUse={inUse(model)} removable={removable} chip={chip} t={t} />;
  // Remove all, and its question: with the models not in use, wherever the design puts them.
  const removeAllControl = (removable && unused.length > 1 || askingAll || allNote) && <div className="downloaded-remove-all">
    {removable && unused.length > 1 && <Button variant="ghost" tone="danger" size="sm" id="downloaded-remove-all" aria-haspopup="dialog"
      onClick={() => { setAsked({ count: unused.length, size: freed }); setAskingAll(true); }}><DeleteIcon />{t("settings.advanced.deleteAllUnusedSized", { size: freed })}</Button>}
    <ConfirmDialog open={askingAll} className="downloaded-remove-all-dialog" title={t("settings.advanced.deleteAllTitle", asked)}
      confirm={t("settings.advanced.deleteAllYes", { count: asked.count })} icon={<DeleteIcon />} busy={busyAll} status={t("ui.loading")}
      onCancel={() => setAskingAll(false)} onConfirm={() => void removeAll()}>
      <p>{t("settings.advanced.deleteAllAgain")}</p>
    </ConfirmDialog>
    {allNote && <Alert tone={allNote.tone} role="status" className="downloaded-model-error" failure={allNote.failure} onDismiss={() => setAllNote(null)} />}
  </div>;
  return (
    <Row block label={t("settings.advanced.downloaded")}
      description={models.length ? <>{t("settings.advanced.downloadedHint", { total })}{!removable && <> {t("settings.advanced.cantDelete")}</>}</> : t("settings.advanced.downloadedNone")}>
      {models.length > 0 && <div id="downloaded-models" className="downloaded-models" tabIndex={-1}>
        {sorted.map((model) => row(model))}
        {removeAllControl}
      </div>}
    </Row>
  );
}

/** How long a downloaded model nobody uses is kept before it is deleted: a week by default, so a model switched away from does not stay for good. */
export function DeleteUnusedChoice() {
  const t = translator();
  const days = useRoomStore((state) => state.facts.deleteUnusedDays);
  const removable = useRoomStore((state) => state.facts.modelsRemovable);
  const catalogs = useRoomStore((state) => state.facts.voiceCatalogue.catalogs);
  const saved = useRoomStore((state) => state.facts.voiceSettings);
  const draft = useRoomStore((state) => state.facts.voiceDraft);
  const models = useDownloaded();
  // Turning it on deletes at once what is already past it: that is asked first, with what it frees.
  const [pending, setPending] = useState<{ days: number; ids: string[] } | null>(null);
  if (!removable) return null;
  const choose = (next: number | null) => {
    const ids = next == null ? [] : staleModels(catalogs, saved, next, Date.now(), draft);
    if (ids.length) setPending({ days: next!, ids });
    else void window.sidevoiceActions?.setDeleteUnusedModels?.(next);
  };
  // The question goes: the focus goes back to the choice it came from (a list of options, gone by then).
  const backToChoice = () => requestAnimationFrame(() => document.getElementById("delete-unused-models")?.focus());
  const size = pending ? sizeText(models.filter((model) => pending.ids.includes(model.id)).reduce((sum, model) => sum + model.bytes, 0)) : "";
  return (<>
    <Row label={t("settings.advanced.deleteUnused")} description={t("settings.advanced.deleteUnusedHint")} htmlFor="delete-unused-models">
      <Select id="delete-unused-models" value={days == null ? "" : String(days)}
        onValueChange={(value) => choose(value ? Number(value) : null)}
        options={DELETE_UNUSED_DAYS.map((value) => ({ value: value == null ? "" : String(value),
          label: value == null ? t("settings.advanced.never") : t("settings.advanced.days", { n: value }) }))} />
    </Row>
    <ConfirmDialog open={!!pending} className="downloaded-unused-dialog" title={t("settings.advanced.deleteUnusedTitle")}
      confirm={t("settings.advanced.deleteUnusedYes")} icon={<DeleteIcon />} onCancel={() => { setPending(null); backToChoice(); }}
      onConfirm={() => { if (pending) void window.sidevoiceActions?.setDeleteUnusedModels?.(pending.days); setPending(null); backToChoice(); }}>
      <p>{pending && (pending.ids.length === 1 ? t("settings.advanced.deleteUnusedNowOne", { size }) : t("settings.advanced.deleteUnusedNow", { count: pending.ids.length, size }))}</p>
    </ConfirmDialog>
  </>);
}
