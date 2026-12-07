import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState, type CSSProperties } from "react";
import { CallSettingsIcon, GeneralIcon, MachinesIcon, OtherMachineIcon, ShortcutsIcon, ThisComputerIcon, TranscriptionIcon, VoicesIcon } from "../icons/Icons";
import { Segmented } from "./Segmented";
import { Switch } from "./Switch";
import { TabPanel, Tabs } from "./Tabs";

/* Tabs switch which panel shows (the logs' devices, in Settings › Crash reports, is their first product use: a machine's mark in each tab, and a row that scrolls sideways when the machines do not fit). Picking one value of a few is Segmented, its own primitive. */
const meta = {
  title: "Primitives/Tabs",
  component: Tabs,
  args: { label: "Settings sections", value: "general", onChange: () => {}, items: [{ value: "general", label: "General" }, { value: "voice", label: "Voice" }] },
} satisfies Meta<typeof Tabs>;
export default meta;
type Story = StoryObj<typeof meta>;

function TabsDemo() {
  const [tab, setTab] = useState<"general" | "voice" | "keys">("general");
  return (
    <div className="catalogue-stack">
      <Tabs label="Settings sections" idPrefix="ds-tabs" value={tab} onChange={setTab}
        items={[{ value: "general", label: "General", icon: <GeneralIcon /> }, { value: "voice", label: "Voice", icon: <VoicesIcon /> }, { value: "keys", label: "Shortcuts", icon: <ShortcutsIcon />, disabled: true }]} />
      <TabPanel idPrefix="ds-tabs" value={tab}>Panel: {tab}</TabPanel>
    </div>
  );
}
export const TabsPanels: Story = { name: "Tabs", render: () => <TabsDemo /> };

/** More machines than the row holds: it scrolls sideways (no scrollbar), as the logs' devices do. */
function ScrollingDemo() {
  const names = ["This device", "NUC", "Workstation", "Old laptop", "Office desktop", "Build server"];
  const [tab, setTab] = useState(names[0]);
  return (
    <div style={{ width: 340 }}>
      <Tabs label="Devices" idPrefix="ds-tabs-scroll" value={tab} onChange={setTab}
        items={names.map((name, index) => ({ value: name, label: name, icon: index === 0 ? <ThisComputerIcon size={16} /> : <OtherMachineIcon size={16} /> }))} />
      <TabPanel idPrefix="ds-tabs-scroll" value={tab} style={{ paddingTop: 12 }}>Panel: {tab}</TabPanel>
    </div>
  );
}
export const TabsScrolling: Story = { name: "Tabs, scrolling", render: () => <ScrollingDemo /> };

/* The indicator's motion, compared: the same tabs on three springs from ui/styles/tokens.css, driven together (press one, or let them
 * play). The snappy spring is the default (operator, 2026-11-30: less linear, eased in and out, a slight bounce; Segmented
 * moves on it too); the standard spring is what tabs had (no overshoot); the bouncy one is there to judge "how much bounce".
 * Under reduced motion, or the toolbar's Motion set to Still, every one of them jumps. */
const MOTION_ITEMS = [
  { value: "general", label: "General", icon: <GeneralIcon /> }, { value: "transcription", label: "Transcription", icon: <TranscriptionIcon /> },
  { value: "voice", label: "Voice", icon: <VoicesIcon /> }, { value: "call", label: "Call", icon: <CallSettingsIcon /> }, { value: "machines", label: "Machines", icon: <MachinesIcon /> },
];
const SPRINGS: { name: string; note: string; spring?: string }[] = [
  { name: "Snappy spring (default)", note: "260ms, eased in and out, 2.8% overshoot" },
  { name: "Standard spring (before)", note: "160ms, no overshoot", spring: "standard" },
  { name: "Bouncy spring", note: "350ms, 9.4% overshoot", spring: "bouncy" },
];
/** --ui-indicator-ease / -dur on an ancestor choose the spring of the indicators under it (styles/components.css). */
const springStyle = (spring?: string) => (spring ? { "--ui-indicator-ease": `var(--sv-spring-${spring})`, "--ui-indicator-dur": `var(--sv-spring-${spring}-dur)` } : undefined) as CSSProperties | undefined;

function MotionDemo() {
  const [tab, setTab] = useState(MOTION_ITEMS[0].value);
  const [playing, setPlaying] = useState(false);
  // Playing: the far end, back to the start, one step, then two: long travels and short ones.
  useEffect(() => {
    if (!playing) return;
    const order = [4, 0, 1, 3, 2, 0];
    let step = 0;
    const timer = window.setInterval(() => { step = (step + 1) % order.length; setTab(MOTION_ITEMS[order[step]].value); }, 1100);
    return () => window.clearInterval(timer);
  }, [playing]);
  return (
    <div className="catalogue-stack">
      <label className="catalogue-row"><Switch checked={playing} onChange={setPlaying} aria-label="Play" />Play</label>
      {SPRINGS.map((variant, index) => (
        <div key={variant.name} style={springStyle(variant.spring)}>
          <p className="catalogue-label">{variant.name} · {variant.note}</p>
          <Tabs label={variant.name} idPrefix={`ds-tabs-motion-${index}`} value={tab} onChange={setTab} items={MOTION_ITEMS} />
        </div>
      ))}
    </div>
  );
}
export const TabsMotion: Story = { name: "Tabs, motion", render: () => <MotionDemo /> };

/* Stretch travel (T39, the navigation's from T32): the edge ahead leads and the one behind follows, so the indicator stretches
 * toward the choice and settles with the spring. Tabs and Segmented take half the navigation's lag (--ind-stretch .5, the
 * default: subtle, as a row of short items is crossed often and fast); none and the navigation's whole are here to judge it
 * (--ui-indicator-stretch on an ancestor). Slow plays the glide five times slower (--ui-indicator-slow). Reduced motion and
 * the toolbar's Still: it jumps. */
const STRETCHES: { name: string; stretch?: number }[] = [
  { name: "None (a plain slide)", stretch: 0 },
  { name: "Subtle · half the navigation's (default)" },
  { name: "The navigation's", stretch: 1 },
];
const SEGMENTS = [{ value: "auto", label: "Automatic" }, { value: "light", label: "Light" }, { value: "dark", label: "Grafito" }, { value: "high", label: "High contrast" }];

function StretchDemo() {
  const [tab, setTab] = useState(MOTION_ITEMS[0].value);
  const [segment, setSegment] = useState(SEGMENTS[0].value);
  const [playing, setPlaying] = useState(false);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const order = [4, 0, 1, 3, 2, 0];
    let step = 0;
    const timer = window.setInterval(() => {
      step = (step + 1) % order.length;
      setTab(MOTION_ITEMS[order[step]].value);
      setSegment(SEGMENTS[order[step] % SEGMENTS.length].value);
    }, slow ? 2600 : 1100);
    return () => window.clearInterval(timer);
  }, [playing, slow]);
  return (
    <div className="catalogue-stack">
      <div className="catalogue-row">
        <label className="catalogue-row"><Switch checked={playing} onChange={setPlaying} aria-label="Play" />Play</label>
        <label className="catalogue-row"><Switch checked={slow} onChange={setSlow} aria-label="Slow" />Slow (×5)</label>
      </div>
      {STRETCHES.map((variant, index) => (
        <div key={variant.name} className="catalogue-stack" style={{ ...(variant.stretch !== undefined && { "--ui-indicator-stretch": variant.stretch }), ...(slow && { "--ui-indicator-slow": 5 }) } as CSSProperties}>
          <p className="catalogue-label">{variant.name}</p>
          <Tabs label={variant.name} idPrefix={`ds-tabs-stretch-${index}`} value={tab} onChange={setTab} items={MOTION_ITEMS} />
          <Segmented label={variant.name} value={segment} onChange={setSegment} items={SEGMENTS} />
        </div>
      ))}
    </div>
  );
}
export const StretchTravel: Story = { name: "Tabs and Segmented, stretch travel", render: () => <StretchDemo /> };
