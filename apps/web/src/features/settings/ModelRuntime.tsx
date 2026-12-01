import { useId, useState } from "react";
import { Badge } from "../../components/ui/Badge";
import { ChevronIcon } from "../../components/ui/Icons";
import { useRoomStore } from "../../state/room-store";
import type { ModelBuild } from "@sidevoice/engine";
import { translator, type Translate, type MessageKey } from "../../i18n/translator";
import type { ModelState } from "./ModelSetup";
import { buildSizes, describeBuild, engineOf, stopsInBackground } from "./model-facts";

/** What a browser tells of this device that lib.dom does not know yet. */
declare global {
  interface Navigator { deviceMemory?: number; gpu?: unknown }
}

/* How a model of this device runs, under its block, folded until asked for: what this device offers (a graphics card
 * the browser can use, its memory and cores — read at once, no benchmark) and each build of the model the engine has —
 * its engine, precision and what it runs on, its download and memory, whether it is the recommended one, on disk, or
 * why it does not run here. Automatic is the engine's recommended build; another can be chosen, and is downloaded and
 * loaded as such. */

/** This device as the engine sees it in a browser: a graphics card it can use, memory and cores. */
function DeviceLine({ t }: { t: Translate }) {
  const inApp = useRoomStore((state) => state.facts.inApp);
  if (inApp) return null;
  const parts = [globalThis.navigator?.gpu ? t("runtime.device.gpu") : t("runtime.device.noGpu"),
    globalThis.navigator?.deviceMemory ? t("runtime.device.memory", { gb: globalThis.navigator.deviceMemory }) : "",
    globalThis.navigator?.hardwareConcurrency ? t("runtime.device.cores", { n: globalThis.navigator.hardwareConcurrency }) : ""].filter(Boolean);
  return <p className="model-runtime-device">{t("runtime.device", { what: parts.join(" · ") })}</p>;
}

export function ModelRuntime({ task, state, locked }: { task: "stt" | "tts"; state: ModelState; locked: boolean }) {
  const t = translator();
  const [open, setOpen] = useState(false);
  const panel = useId();
  const builds = state.model?.builds ?? [];
  // The builds are this model's, where it is one of this device's.
  const hasBuilds = state.local && builds.length > 0;
  const recommended = state.model?.recommendedBuild;
  const choose = (build: string | null) => window.sidevoiceActions?.editVoice({ [task]: { build } });
  const option = (value: string | null, title: string, detail: string, badges: { text: string; ready?: boolean }[], available = true, why = "") => {
    const checked = value === null ? !state.buildChosen : state.buildChosen && state.build?.id === value;
    return (
      <label key={value ?? "auto"} className="model-runtime-option" data-checked={checked || undefined} data-disabled={!available || locked || undefined}>
        <input type="radio" name={task + "-build"} checked={checked} disabled={!available || locked} onChange={() => choose(value)} />
        <span className="model-runtime-copy">
          <span className="model-runtime-title">{title}{/* Recommended is a fact (accent); on this device, ready (components/ui/status.ts). Small (20px), the
              title's line height, so the radio sits on the first line with badges or without (T20). */}
            {badges.map((badge) => badge.ready ? <Badge key={badge.text} size="sm" status="connected">{badge.text}</Badge> : <Badge key={badge.text} size="sm" tone="accent">{badge.text}</Badge>)}</span>
          <span className="model-runtime-detail">{detail}</span>
          {why && <span className="model-runtime-why">{why}</span>}
        </span>
      </label>
    );
  };
  const describe = (build: ModelBuild) => describeBuild(build, t);
  const sizes = (build: ModelBuild) => buildSizes(build, t);
  const reasons = (build: ModelBuild) => build.available ? "" : t("runtime.notHere", {
    reasons: build.reasons.map((reason) => t(("voice.unfit." + reason.code) as MessageKey)).join("; ") || t("voice.model.unfitUnknown"),
  });
  const auto = builds.find((build) => build.id === recommended);
  return (
    <div className="model-runtime">
      <div className="model-runtime-head">
        <button type="button" className="model-runtime-toggle" aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)}>
          <ChevronIcon size={16} className={open ? "model-runtime-chevron-open" : undefined} />{t("runtime.advanced")}
        </button>
        {/* Its line, closed or open: engine and precision; the spec sheet says its hardware and sizes. */}
        <span className="model-runtime-summary">{hasBuilds && state.build ? engineOf(state.build) : ""}</span>
      </div>
      {open && <div className="model-runtime-panel" id={panel}>
        {/* What this is, and that most people can leave it. */}
        {hasBuilds && <p className="model-runtime-info">{t("runtime.info")}</p>}
        <DeviceLine t={t} />
        {hasBuilds && <fieldset className="model-runtime-options">
          <legend className="sr-only">{t("runtime.title")}</legend>
          {option(null, t("runtime.auto"), auto ? describe(auto) + " · " + sizes(auto) : t("runtime.autoHint"), [])}
          {builds.map((build) => option(build.id, describe(build), sizes(build), [
            ...(build.id === recommended ? [{ text: t("runtime.recommended") }] : []),
            ...(build.installed ? [{ text: t("runtime.onDisk"), ready: true }] : []),
          ], build.available, reasons(build) || (stopsInBackground(build) ? t("runtime.stopsInBackground") : "")))}
        </fieldset>}
        {locked && <p className="model-runtime-device">{t("voice.prepare.lockedHint")}</p>}
      </div>}
    </div>
  );
}
