import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState, type ReactNode } from "react";
import { Slider, type SliderProps } from "./Slider";
import { Group, Row } from "./Card";

/* A value on a range (M1 §4): dragged, or stepped with the arrow keys (Page Up/Down by more, Home/End to the ends). A native
 * range input does the work — keys, touch, what assistive technology hears — under what is drawn: the ProgressBar's sunken
 * track (4px), the accent fill, the Switch's white thumb on its own depth. The value's words at its end, muted, hold the
 * room of the widest they can be, so the track never resizes while it moves; sliders in one group can share that room, so
 * their tracks end at one place. With `normal` (the setting's own value, which its hint calls normal), the fill runs from
 * a notch at normal to the thumb, either way, so at normal the track rests with no fill; with `restoreLabel` too, ↺ comes
 * in beside the value as it leaves normal (faded in, from smaller and blurred; its room always kept) and puts the focus
 * back on the slider when pressed. A key or ↺ glides the thumb on the standard spring; a drag follows the pointer at once.
 * Under the pointer the thumb grows a little; held, more, in a soft halo of the accent. The ring is the keyboard's only.
 * Reduced motion: the thumb jumps, ↺ only fades. In a Row it takes the field's column (336px at most), as a Select does. */

const db = (value: number) => (value > 0 ? `+${value} dB` : value < 0 ? `−${-value} dB` : "0 dB");
const speed = (value: number) => `${value.toFixed(2)}×`;
const SCALES = [3, 2, 1.5, 1.25, 1, 0.75, 0.5];
const GAPS = ["every 21–30 s", "every 14–20 s", "every 10.5–15 s", "every 8.8–12.5 s", "every 7–10 s", "every 5.3–7.5 s", "every 3.5–5 s"];
const DBS = Array.from({ length: 31 }, (_, i) => db(i - 20));

/** A slider that keeps what it is moved to. */
function Held({ initial, ...props }: Omit<SliderProps, "value" | "onValueChange"> & { initial: number }) {
  const [value, setValue] = useState(initial);
  return <Slider {...props} value={value} onValueChange={setValue} />;
}

function Labelled({ label, note, children }: { label: string; note?: string; children: ReactNode }) {
  return <div>
    <p className="catalogue-label">{label}</p>
    {note && <span className="muted" style={{ display: "block", marginBottom: 6, fontSize: "var(--sv-font-xs)" }}>{note}</span>}
    {children}
  </div>;
}

type Args = { value: number; min: number; max: number; step: number; normal?: number; disabled: boolean; hideValue: boolean };

const meta = {
  title: "Primitives/Slider",
  args: { value: -6, min: -20, max: 10, step: 1, normal: 0, disabled: false, hideValue: false },
  argTypes: {
    value: { control: { type: "number" } },
    normal: { control: { type: "number" }, description: "The setting's own value: the fill runs from it; empty for a fill from the start." },
  },
  render: ({ value, ...args }) => <div style={{ maxWidth: 360 }}><Held key={`${value}|${args.normal}|${args.min}|${args.max}`} initial={value} aria-label="Volume" format={db} restoreLabel="Restore default: 0 dB" {...args} /></div>,
} satisfies Meta<Args>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Every control at hand. */
export const Playground: Story = {};

/** The two fills. From the start (Voices › Speed: how fast the voice speaks) and from normal (Call › the thinking sound's
 *  volume, an offset from the sound's own level): at normal the track rests — no fill, no ↺ —; moved either way, the fill
 *  runs from the notch at normal, and ↺ comes in. */
export const Fills: Story = {
  render: () => <div className="catalogue-stack" style={{ maxWidth: 360 }}>
    <Labelled label="From the start" note="Speed: 0.5–2× in steps of 0.05"><Held aria-label="Speed" min={0.5} max={2} step={0.05} initial={1.25} format={speed} /></Labelled>
    <Labelled label="From normal · at normal" note="the track at rest; ↺ out of sight, its room kept"><Held aria-label="Volume" min={-20} max={10} initial={0} format={db} normal={0} restoreLabel="Restore default: 0 dB" /></Labelled>
    <Labelled label="From normal · quieter" note="the fill runs back from the notch to the thumb"><Held aria-label="Volume" min={-20} max={10} initial={-9} format={db} normal={0} restoreLabel="Restore default: 0 dB" /></Labelled>
    <Labelled label="From normal · louder"><Held aria-label="Volume" min={-20} max={10} initial={6} format={db} normal={0} restoreLabel="Restore default: 0 dB" /></Labelled>
  </div>,
};

/** Two sliders of one group sharing their values' room (`sizeTo`): their tracks end at one place, whichever value each
 *  shows. Below, the same two each holding only its own room. */
export const OneRoom: Story = {
  name: "One room for two values",
  render: () => <div className="catalogue-stack" style={{ maxWidth: 360 }}>
    <Labelled label="Shared room (sizeTo)">
      <div className="catalogue-stack" style={{ maxWidth: 360 }}>
        <Held aria-label="Volume" min={-20} max={10} initial={-6} format={db} sizeTo={[...DBS, ...GAPS]} normal={0} restoreLabel="Restore default: 0 dB" />
        <Held aria-label="Frequency" min={0} max={6} initial={2} format={(step) => GAPS[step]} sizeTo={[...DBS, ...GAPS]} normal={SCALES.indexOf(1)} restoreLabel="Restore default: every 7–10 s" />
      </div>
    </Labelled>
    <Labelled label="Each its own room" note="the tracks end at different places">
      <div className="catalogue-stack" style={{ maxWidth: 360 }}>
        <Held aria-label="Volume" min={-20} max={10} initial={-6} format={db} normal={0} restoreLabel="Restore default: 0 dB" />
        <Held aria-label="Frequency" min={0} max={6} initial={2} format={(step) => GAPS[step]} normal={SCALES.indexOf(1)} restoreLabel="Restore default: every 7–10 s" />
      </div>
    </Labelled>
  </div>,
};

/** Disabled (another setting turns it off): the Switch's disabled colours, the value in the disabled ink; away from
 *  normal, ↺ stays in sight, disabled, since what is set still shows. */
export const Disabled: Story = {
  render: () => <div className="catalogue-stack" style={{ maxWidth: 360 }}>
    <Labelled label="At normal"><Slider aria-label="Volume" min={-20} max={10} value={0} format={db} normal={0} restoreLabel="Restore default: 0 dB" disabled onValueChange={() => {}} /></Labelled>
    <Labelled label="Moved"><Slider aria-label="Volume" min={-20} max={10} value={-6} format={db} normal={0} restoreLabel="Restore default: 0 dB" disabled onValueChange={() => {}} /></Labelled>
    <Labelled label="From the start"><Slider aria-label="Speed" min={0.5} max={2} step={0.05} value={1.5} format={speed} disabled onValueChange={() => {}} /></Labelled>
  </div>,
};

/** In settings rows: the field's column (336px at most), lined up with a Select's; under 520px the row stacks and the slider takes
 *  the whole width. Right to left, it runs from the right. */
export const InRows: Story = {
  name: "In rows, narrow, right to left",
  render: () => <div className="catalogue-stack" style={{ maxWidth: 680 }}>
    <Group title="While the agent works">
      <Row label="Volume" description="More or less than normal." htmlFor="slider-row-volume">
        <Held id="slider-row-volume" min={-20} max={10} initial={-6} format={db} sizeTo={[...DBS, ...GAPS]} normal={0} restoreLabel="Restore default: 0 dB" />
      </Row>
      <Row label="Frequency" description="More or less often than normal." htmlFor="slider-row-frequency">
        <Held id="slider-row-frequency" min={0} max={6} initial={4} format={(step) => GAPS[step]} sizeTo={[...DBS, ...GAPS]} normal={4} restoreLabel="Restore default: every 7–10 s" />
      </Row>
    </Group>
    <Labelled label="360px: the rows stacked">
      <div style={{ maxWidth: 360 }}>
        <Group>
          <Row label="Volume" description="More or less than normal." htmlFor="slider-narrow-volume">
            <Held id="slider-narrow-volume" min={-20} max={10} initial={3} format={db} normal={0} restoreLabel="Restore default: 0 dB" />
          </Row>
        </Group>
      </div>
    </Labelled>
    <Labelled label="Right to left">
      <div dir="rtl" style={{ maxWidth: 360 }}><Held aria-label="Volume" min={-20} max={10} initial={-9} format={db} normal={0} restoreLabel="Restore default: 0 dB" /></div>
    </Labelled>
  </div>,
};
