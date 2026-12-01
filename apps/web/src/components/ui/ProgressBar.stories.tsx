import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState, type ReactNode } from "react";
import type { ModelBuild } from "@sidevoice/engine";
import { ProgressBar, type ProgressState } from "./ProgressBar";
import { Button } from "./Button";
import { formatBytes } from "../../lib/bytes";
import { translator } from "../../i18n/translator";
import { ModelPrepare, type PrepareStatus } from "../../features/settings/ModelPrepare";

/* How far something has got, one way everywhere (ds R1 §6.3, R2 §21). Two kinds: determinate — a value of a whole, said
 * as a percentage or as bytes of the total — and indeterminate, a segment that sweeps the track while nobody knows how
 * long (reduced motion, or a page that holds still: the whole track breathing slowly). The bar owns its words: the label
 * at the head's start, the value text at its end, and once it is not simply moving, the state's icon and word before the
 * value — paused (amber; a download that stalls says "No data is arriving"), done (green, the fill complete, the check
 * popping in), failed (red, the fill where it stopped). A real progressbar (aria-valuenow/min/max, aria-valuetext as the
 * value text; no valuenow while indeterminate), named by its label; a screen reader hears it politely at 25, 50 and 75%
 * and as its state changes, never at every figure. Track: the sunken surface with an inset hairline; fill: a light from
 * above and a lighter leading edge, moving on the standard spring, a sheen across it every 2.4 s while active. md 6px, sm
 * 4px. */

const meta = {
  title: "Primitives/ProgressBar",
  component: ProgressBar,
  args: { value: 0.42, label: "Downloading whisper-small", state: "active", size: "md", units: "percent" },
  argTypes: {
    value: { control: { type: "range", min: 0, max: 1, step: 0.01 } },
    state: { control: "inline-radio", options: ["active", "paused", "done", "failed"] },
    size: { control: "inline-radio", options: ["md", "sm"] },
    units: { control: "inline-radio", options: ["percent", "bytes"] },
  },
  decorators: [(Story) => <div style={{ maxWidth: 420 }}><Story /></div>],
} satisfies Meta<typeof ProgressBar>;
export default meta;
type Story = StoryObj<typeof meta>;

function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return <div><p className="catalogue-label">{label}</p>{children}</div>;
}

/** Every control at hand. */
export const Playground: Story = {};

/** A known whole: the label, the percentage, the fill from its start edge. md over sm; 0 shows no fill, anything above it
 *  at least a round dot. */
export const Determinate: Story = {
  render: () => <div className="catalogue-stack">
    {[0, 0.01, 0.25, 0.5, 0.75, 1].map((value) => <ProgressBar key={value} value={value} label="Downloading whisper-small" announce={false} />)}
    <Labelled label="sm"><div className="catalogue-stack">
      {[0.1, 0.6].map((value) => <ProgressBar key={value} size="sm" value={value} label="Downloading the service" announce={false} />)}
    </div></Labelled>
  </div>,
};

/** No whole known yet: a segment sweeps the track (a slow breath under reduced motion, or where the page holds still).
 *  Paused or failed, it holds where it is. */
export const Indeterminate: Story = {
  render: () => <div className="catalogue-stack">
    <ProgressBar value={null} label="Checking the model…" announce={false} />
    <ProgressBar value={null} size="sm" label="Starting the service" announce={false} />
    <Labelled label="paused"><ProgressBar value={null} state="paused" label="Connecting" announce={false} /></Labelled>
  </div>,
};

/** Each state in its colour, with its icon and its word: never colour alone. Paused and failed keep where they stopped. */
export const States: Story = {
  render: () => <div className="catalogue-stack">
    {(["active", "paused", "done", "failed"] as ProgressState[]).map((state) =>
      <Labelled key={state} label={state}><ProgressBar value={186e6} max={466e6} units="bytes" state={state} label="Downloading whisper-small" announce={false} /></Labelled>)}
    <Labelled label="paused, in its own words (a download that stalls)">
      <ProgressBar value={186e6} max={466e6} units="bytes" state="paused" stateText={translator()("voice.prepare.stalled")} label="Downloading whisper-small" announce={false} />
    </Labelled>
  </div>,
};

/** Units: a percentage; bytes of the total, in megabytes or gigabytes; or the caller's own words (a try's time left). */
export const WithUnits: Story = {
  name: "With units",
  render: () => <div className="catalogue-stack">
    <Labelled label="percent"><ProgressBar value={0.4} label="Sidevoice 0.4.0 · Downloading…" announce={false} /></Labelled>
    <Labelled label="bytes (MB)"><ProgressBar value={120e6} max={480e6} units="bytes" label="Downloading whisper-small" announce={false} /></Labelled>
    <Labelled label="bytes (GB)"><ProgressBar value={1.2e9} max={3.1e9} units="bytes" label="Downloading whisper-large" announce={false} /></Labelled>
    <Labelled label="valueText, label for assistive technology only (the thinking sound's try)">
      <div className="catalogue-row" style={{ flexWrap: "nowrap" }}><Button variant="tonal" size="sm">Stop</Button>
        <div style={{ flex: 1, minWidth: 0 }}><ProgressBar value={3000} max={15000} valueText="12 s left" hideLabel label="Try" announce={false} /></div></div>
    </Labelled>
    <Labelled label="compact: the track alone (a model's row in the call)"><ProgressBar value={0.4} compact size="sm" label="Transcription" announce={false} /></Labelled>
    <Labelled label="a narrow head: the value under the label"><div style={{ maxWidth: 220 }}>
      <ProgressBar value={120e6} max={480e6} units="bytes" label="Downloading the service" announce={false} />
    </div></Labelled>
  </div>,
};

const BUILD: ModelBuild = { id: "whisper-small/int8", backend: "whisper-cpp", precision: "int8", accelerator: "metal", acceleratorClass: "gpu",
  downloadBytes: 466e6, memoryMb: 852, available: true, reasons: [], installed: false };

/** A model downloading, as Settings and the first-run setup show it (ModelPrepare composes the bar, through its steps):
 *  its status row beside Cancel, or its spec sheet's Status row; then its check, the same bar with no figure. Press Run
 *  to watch one go from the first byte to ready. */
export const InContext: Story = {
  name: "In context (model download row)",
  render: () => <div className="catalogue-stack" style={{ maxWidth: 520 }}>
    <Labelled label="live"><LiveDownload /></Labelled>
    <Labelled label="status row: downloading"><ModelPrepare status="downloading" model="whisper-small" size={466e6} fraction={0.42} /></Labelled>
    <Labelled label="spec sheet: downloading"><ModelPrepare status="downloading" model="whisper-small" size={466e6} fraction={0.42} build={BUILD} /></Labelled>
    <Labelled label="spec sheet: checking"><ModelPrepare status="verifying" model="whisper-small" size={466e6} build={BUILD} /></Labelled>
    <Labelled label="a provider's model, its size unknown: a percentage"><ModelPrepare status="downloading" model="kokoro" fraction={0.64} /></Labelled>
  </div>,
};

/** A download that runs by itself: bytes in uneven steps, then checked and loaded, then ready. */
function LiveDownload() {
  const [run, setRun] = useState(0);
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (!run) return;
    setAt(0);
    let step = 0;
    const timer = setInterval(() => { step += 1; setAt(step); if (step >= 16) clearInterval(timer); }, 450);
    return () => clearInterval(timer);
  }, [run]);
  const fraction = Math.min(1, at / 11);
  const status: PrepareStatus = !run ? "absent" : at <= 11 ? "downloading" : at <= 13 ? "verifying" : at <= 15 ? "loading" : "ready";
  return <div className="catalogue-stack" style={{ gap: 8 }}>
    <ModelPrepare status={status} model="whisper-small" size={466e6} fraction={fraction} build={BUILD} onDownload={() => setRun((n) => n + 1)}
      onCancel={() => setRun(0)} readyAction={<Button variant="tonal" size="sm" onClick={() => setRun((n) => n + 1)}>Run again</Button>} />
  </div>;
}

/** The value text: how a download says how far (Decision for the human, R2 §21). Today's standard is bytes of the total
 *  (the operator's "120 MB of 480 MB"); the alternatives side by side. */
export const ValueTextOptions: Story = {
  name: "Value text options (decision)",
  render: () => {
    const t = translator();
    const amount = t("ui.progress.amount", { done: formatBytes(120e6), total: formatBytes(480e6) });
    const percent = new Intl.NumberFormat(document.documentElement.lang || "en", { style: "percent" }).format(0.25);
    return <div className="catalogue-stack">
      <Labelled label="A · bytes of the total (current)"><ProgressBar value={120e6} max={480e6} units="bytes" label="Downloading whisper-small" announce={false} /></Labelled>
      <Labelled label="B · bytes and percentage"><ProgressBar value={0.25} valueText={`${amount} · ${percent}`} label="Downloading whisper-small" announce={false} /></Labelled>
      <Labelled label="C · percentage only"><ProgressBar value={0.25} label="Downloading whisper-small" announce={false} /></Labelled>
    </div>;
  },
};

/** The motion on its own: figures arriving every 700 ms on the spring, then a state to choose. A lower figure (Back)
 *  jumps rather than running the fill back. Its polite words are on: a screen reader hears 25, 50, 75% and each state. */
export const Motion: Story = {
  render: () => <MotionDemo />,
};

function MotionDemo() {
  const [value, setValue] = useState(0.05);
  const [state, setState] = useState<ProgressState>("active");
  useEffect(() => {
    if (state !== "active") return;
    const timer = setInterval(() => setValue((v) => Math.min(1, v + 0.035 + Math.random() * 0.05)), 700);
    return () => clearInterval(timer);
  }, [state]);
  return <div className="catalogue-stack">
    <ProgressBar value={value} state={state} label="Downloading whisper-small" />
    <div className="catalogue-row">
      <Button size="sm" variant="secondary" onClick={() => { setValue(0.05); setState("active"); }}>Restart</Button>
      <Button size="sm" variant="secondary" onClick={() => setValue((v) => Math.max(0, v - 0.2))}>Back</Button>
      {(["active", "paused", "done", "failed"] as ProgressState[]).map((next) =>
        <Button key={next} size="sm" variant={next === state ? "tonal" : "ghost"} onClick={() => setState(next)}>{next}</Button>)}
    </div>
  </div>;
}
