import { Badge, DisclosureButton, DisclosurePanel, RowPart, Text, useDisclosure } from "@sidevoice/ui/primitives";
import { useRoomStore } from "../../state/room-store";
import type { ModelBuild } from "@sidevoice/engine";
import { translator, type Translate, type MessageKey } from "../../i18n/translator";
import type { ModelState } from "./ModelSetup";
import { buildSizes, describeBuild, engineOf, stopsInBackground } from "./model-facts";

/** What a browser tells of this device that lib.dom does not know yet. */
declare global {
  interface Navigator { deviceMemory?: number; gpu?: unknown }
}

/* How a model of this device runs, under its block, folded until asked for (a disclosure, its panel under the toggle): what this device offers (a graphics card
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
  return <Text className="model-runtime-device" size="sm">{t("runtime.device", { what: parts.join(" · ") })}</Text>;
}

export function ModelRuntime({ task, state, locked }: { task: "stt" | "tts"; state: ModelState; locked: boolean }) {
  const t = translator();
  const { buttonProps, panelProps } = useDisclosure();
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
          <span className="model-runtime-title">{title}{/* Recommended is a fact (accent); on this device, ready (ui/primitives/status.ts). Small (20px), the
              title's line height, so the radio sits on the first line with badges or without (T20). */}
            {badges.map((badge) => badge.ready ? <Badge key={badge.text} appearance="plain" size="sm" status="connected">{badge.text}</Badge> : <Badge key={badge.text} size="sm" tone="accent">{badge.text}</Badge>)}</span>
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
    <RowPart className="model-runtime">
      <div className="model-runtime-head">
        <DisclosureButton className="model-runtime-toggle" {...buttonProps}>{t("runtime.advanced")}</DisclosureButton>
        {/* Its line, closed or open: engine and precision; the spec sheet says its hardware and sizes. */}
        <span className="model-runtime-summary">{hasBuilds && state.build ? engineOf(state.build) : ""}</span>
      </div>
      <DisclosurePanel {...panelProps}><div className="model-runtime-panel">
        {/* What this is, and that most people can leave it. */}
        {hasBuilds && <Text className="model-runtime-info" size="sm">{t("runtime.info")}</Text>}
        <DeviceLine t={t} />
        {hasBuilds && <fieldset className="model-runtime-options">
          <legend className="sr-only">{t("runtime.title")}</legend>
          {option(null, t("runtime.auto"), auto ? describe(auto) + " · " + sizes(auto) : t("runtime.autoHint"), [])}
          {builds.map((build) => option(build.id, describe(build), sizes(build), [
            ...(build.id === recommended ? [{ text: t("runtime.recommended") }] : []),
            ...(build.installed ? [{ text: t("runtime.onDisk"), ready: true }] : []),
          ], build.available, reasons(build) || (stopsInBackground(build) ? t("runtime.stopsInBackground") : "")))}
        </fieldset>}
        {locked && <Text className="model-runtime-device" size="sm">{t("voice.prepare.lockedHint")}</Text>}
      </div></DisclosurePanel>
    </RowPart>
  );
}
