import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState, type CSSProperties, type ReactNode } from "react";
import { ThinkingSoundRows, type FrequencyControl } from "./ThinkingSoundRows";
import { Group, Segmented } from "@sidevoice/ui/primitives";
import { THINKING_SOUNDS, THINKING_SOUND_GAIN, THINKING_SOUND_INTERVAL_SCALES } from "../../services/thinking-sounds";
import type { ThinkingSoundLoop } from "../../services/thinking-sound";
import { translator } from "../../i18n/translator";
import "./settings.css";

/* Settings › Call, under "While the agent works": which thinking sound, how loud, how often, and a try of it — four Rows of
 * the group, the parent's own "Play a sound" row above them (not shown). Drawn as every settings row is (T21): the label and
 * its line, the control in the field's column (336px at most) — the Select; the volume and the frequency on the Slider; then Try.
 *
 * The volume is an offset in dB from the sound's own level, read with its sign, and the frequency a factor on the sound's
 * own gaps between plays, read as the gaps it makes ("every 7–10 s"). Normal is the sound's own level and cadence: at it
 * the slider's track rests — no fill, no ↺ —; moved either way, the fill runs from a notch at normal to the thumb and ↺
 * comes in beside the value (pressed, it glides the thumb back and leaves the focus on the slider). The two values hold
 * one room, so the two tracks end at one place. Try is the tonal Button with its Play icon; pressed, Play and Try trade
 * places with Stop by a crossfade (the button keeps its width) and the seconds left come in beside it on a small
 * ProgressBar, which fades out as the try ends. With the sound off ("No" above) the four stay in view, each Row
 * `disabled`: its words in the disabled ink, its control disabled. Each specimen keeps its own choice, as Settings keeps
 * it. The try plays the sound in this page for about 15 s (Playground: press Try to hear it); Trying is silent. */

type Choice = { sound: string; gainDb: number; intervalScale: number };

/** The catalogue's try: it plays nothing (Trying is pressed for you when it opens). */
const silent = (): ThinkingSoundLoop => ({ setGain: () => {}, setIntervalScale: () => {}, stop: () => {} });

/** The rows as Call holds them: the choice kept here, the sound off or on. */
function Rows({ initial, disabled, frequencyControl, quiet = false }: { initial: Choice; disabled: boolean; frequencyControl?: FrequencyControl; quiet?: boolean }) {
  const t = translator();
  const [choice, setChoice] = useState(initial);
  return (
    <Group title={t("settings.call.working")}>
      <ThinkingSoundRows t={t} sound={choice.sound} gainDb={choice.gainDb} intervalScale={choice.intervalScale} disabled={disabled} active
        frequencyControl={frequencyControl} preview={quiet ? silent : undefined}
        onChange={(patch) => setChoice((now) => ({ sound: patch.sound ?? now.sound, gainDb: patch.soundGainDb ?? now.gainDb, intervalScale: patch.soundIntervalScale ?? now.intervalScale }))} />
    </Group>
  );
}

function Labelled({ name, note, children }: { name: string; note?: string; children: ReactNode }) {
  return <div>
    <p className="catalogue-label" style={{ margin: 0 }}>{name}</p>
    {note && <span className="muted" style={{ display: "block", marginBottom: 6, fontSize: "var(--sv-font-xs)" }}>{note}</span>}
    {children}
  </div>;
}

type Args = { sound: string; gainDb: number; intervalScale: number; disabled: boolean; frequency: FrequencyControl };

const meta = {
  title: "Product/Settings/ThinkingSoundRows",
  args: { sound: THINKING_SOUNDS[0].id, gainDb: 0, intervalScale: 1, disabled: false, frequency: "slider" },
  argTypes: {
    sound: { control: "select", options: THINKING_SOUNDS.map((sound) => sound.id) },
    gainDb: { control: { type: "range", min: THINKING_SOUND_GAIN.min, max: THINKING_SOUND_GAIN.max, step: THINKING_SOUND_GAIN.step } },
    intervalScale: { control: "select", options: [...THINKING_SOUND_INTERVAL_SCALES], description: "A factor on the sound's own gaps between plays: above 1 is less often, below 1 more often." },
    disabled: { control: "boolean", description: "The thinking sound is off (Play a sound: No)." },
    frequency: { control: "inline-radio", options: ["slider", "list"], description: "How the frequency is chosen: the slider (as built) or a Select of its steps (the option to decide)." },
  },
  // A choice from the controls is the one kept from then on: the rows drawn again with it.
  render: ({ sound, gainDb, intervalScale, disabled, frequency }) => <div style={{ maxWidth: 640 }}>
    <Rows key={`${sound}|${gainDb}|${intervalScale}|${frequency}`} initial={{ sound, gainDb, intervalScale }} disabled={disabled} frequencyControl={frequency} />
  </div>,
} satisfies Meta<Args>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The rows to play with: press Try to hear the sound and see the seconds left. */
export const Playground: Story = {};

/** At rest (the soft heartbeat at 0 dB, its own cadence: both tracks at rest, no ↺), the volume and the frequency moved
 *  (the fill from the notch at normal, ↺ in), and the sound off. */
export const States: Story = {
  render: () => (
    <div className="catalogue-stack">
      {([
        ["At rest · 0 dB · its own cadence", "both at normal: the tracks at rest, no fill and no ↺ (their room kept)", { sound: "soft-heartbeat", gainDb: 0, intervalScale: 1 }, false],
        ["Quieter · −6 dB", "another sound, the volume moved: its fill runs back from normal; ↺ brings it back to 0 dB", { sound: "warm-pad-pulse", gainDb: -6, intervalScale: 1 }, false],
        ["Louder · +4 dB", "read with its sign; the fill runs on from normal", { sound: "slow-breath", gainDb: 4, intervalScale: 1 }, false],
        ["Less often · ×2", "the gaps stretched: toward the slider's left end, the least often", { sound: "soft-heartbeat", gainDb: 0, intervalScale: 2 }, false],
        ["More often · ×0.5", "the gaps shortened: the slider's right end", { sound: "soft-heartbeat", gainDb: 0, intervalScale: 0.5 }, false],
        ["Off · at normal", "Play a sound: No — every Row disabled, its control disabled", { sound: "soft-heartbeat", gainDb: 0, intervalScale: 1 }, true],
        ["Off · moved", "what is set still shows: the fill and ↺ in the disabled colours", { sound: "soft-heartbeat", gainDb: -6, intervalScale: 1.5 }, true],
      ] as const).map(([name, note, initial, disabled]) => (
        <Labelled key={name} name={name} note={note}><Rows initial={initial} disabled={disabled} /></Labelled>
      ))}
    </div>
  ),
};

/** Try pressed for you, silent here: Play and Try have become Stop, the seconds left count down on the bar beside it, and
 *  at the end the bar fades out and the button turns back. Press Stop, or Try again (silent too). */
export const Trying: Story = {
  render: () => <div style={{ maxWidth: 640 }}><Rows initial={{ sound: "soft-heartbeat", gainDb: -4, intervalScale: 1 }} disabled={false} quiet /></div>,
  play: async ({ canvasElement }) => {
    await new Promise((resolve) => setTimeout(resolve, 300));
    canvasElement.querySelector<HTMLButtonElement>("#thinking-sound-try")?.click();
  },
};

/** The decision: the frequency on a slider of its seven steps (as built: one gesture, the notch at the sound's own cadence,
 *  ↺ back to it, lined up with the volume's slider), or from a list of them, as the sound is chosen (most often first; the
 *  sound's own cadence is not marked and there is no ↺). */
export const FrequencyOptions: Story = {
  name: "Frequency: slider or list",
  render: () => (
    <div className="catalogue-stack">
      <Labelled name="A · slider (built)" note="the volume's and the frequency's tracks end at one place"><Rows initial={{ sound: "soft-heartbeat", gainDb: -4, intervalScale: 1.5 }} disabled={false} frequencyControl="slider" quiet /></Labelled>
      <Labelled name="B · list" note="a Select of the seven steps, as the sound's"><Rows initial={{ sound: "soft-heartbeat", gainDb: -4, intervalScale: 1.5 }} disabled={false} frequencyControl="list" quiet /></Labelled>
    </div>
  ),
};

/** A phone's type and controls (iOS's 17/15/13px, 36px small controls), or a desktop's narrow window. */
const PHONE_TYPE = { "--sv-font-xs": "13px", "--sv-font-sm": "15px", "--sv-font-md": "17px", "--sv-font-body": "17px", "--sv-line-k": "1.12",
  "--sv-control-sm": "36px", "--sv-control-md": "44px", fontSize: "var(--sv-font-body)" } as CSSProperties;

function Phones() {
  const [phoneType, setPhoneType] = useState(true);
  return <div style={{ display: "grid", gap: 16 }}>
    <div style={{ maxWidth: 260 }}>
      <Segmented size="sm" label="Type" value={phoneType ? "phone" : "desktop"} onChange={(value) => setPhoneType(value === "phone")}
        items={[{ value: "phone", label: "Phone type" }, { value: "desktop", label: "Desktop type" }]} />
    </div>
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", gap: 24 }}>
      {[320, 360, 390].map((width) => <div key={width} style={{ display: "grid", alignContent: "start", gap: 12, width, boxSizing: "border-box", padding: "0 16px", ...(phoneType ? PHONE_TYPE : {}) }}>
        <p className="catalogue-label" style={{ margin: 0 }}>{width}px</p>
        <Rows initial={{ sound: "soft-heartbeat", gainDb: -6, intervalScale: 1 }} disabled={false} quiet />
      </div>)}
    </div>
  </div>;
}

/** On a phone: under 520px each Row stacks, its control under its words at the full width — the Select, the sliders (their
 *  tracks still ending at one place, the thumb 44px to touch), and Try with the seconds left beside it. At 320, 360 and
 *  390px, in a phone's type and controls, or a desktop's (the desktop app's narrow window). */
export const OnAPhone: Story = {
  parameters: { catalogue: { width: 1180 } },
  render: () => <Phones />,
};
