import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useRef, useState } from "react";
import { Badge } from "./Badge";
import { Button } from "./Button";
import { Field } from "./Field";
import { MachinesIcon, MicrophoneIcon, ProviderLogo, SpeakerIcon } from "../icons/Icons";
import { PopoverSurface } from "./Popover";
import { ListOption, Select, SelectButton, type SelectItems, type SelectOption } from "./Select";

const IDLE: SelectItems = [
  { value: "5", label: "After 5 minutes" },
  { value: "10", label: "After 10 minutes" },
  { value: "30", label: "After 30 minutes" },
  { value: "never", label: "Never" },
];
const SOURCES: SelectItems = [
  { value: "local", label: "On this device", icon: <MachinesIcon /> },
  { value: "openai", label: "OpenAI", icon: <ProviderLogo provider="openai" size={16} /> },
  { value: "elevenlabs", label: "ElevenLabs", icon: <ProviderLogo provider="elevenlabs" size={16} /> },
];
const FAMILIES: SelectItems = [
  { label: "Whisper", options: [{ value: "whisper-base", label: "whisper-base" }, { value: "whisper-small", label: "whisper-small" }, { value: "whisper-large", label: "whisper-large" }] },
  { label: "Moonshine", options: [{ value: "moonshine-tiny", label: "moonshine-tiny" }, { value: "moonshine-base", label: "moonshine-base" }] },
];
const MODELS: SelectItems = [
  { label: "Whisper", options: [
    { value: "whisper-base", label: "whisper-base", description: "74 MB · fast, good accuracy", badge: <Badge status="connected">Downloaded</Badge> },
    { value: "whisper-small", label: "whisper-small", description: "466 MB · better accuracy", badge: <Badge tone="accent">Recommended</Badge> },
    { value: "whisper-large", label: "whisper-large", description: "3 GB · the best accuracy", disabled: true, reason: "Does not fit in this device's memory." },
  ] },
  { label: "Moonshine", options: [{ value: "moonshine-tiny", label: "moonshine-tiny", description: "English only · the fastest" }] },
];
// A list long enough to want a search: cities by their time zone, found by city, zone or country.
const CITIES: [string, string, string][] = [
  ["America/Anchorage", "Anchorage", "United States"], ["America/Bogota", "Bogotá", "Colombia"], ["America/Buenos_Aires", "Buenos Aires", "Argentina"],
  ["America/Chicago", "Chicago", "United States"], ["America/Los_Angeles", "Los Angeles", "United States"], ["America/Mexico_City", "Mexico City", "Mexico"],
  ["America/New_York", "New York", "United States"], ["America/Santiago", "Santiago", "Chile"], ["America/Sao_Paulo", "São Paulo", "Brazil"],
  ["America/Toronto", "Toronto", "Canada"], ["Africa/Cairo", "Cairo", "Egypt"], ["Africa/Johannesburg", "Johannesburg", "South Africa"],
  ["Africa/Lagos", "Lagos", "Nigeria"], ["Africa/Nairobi", "Nairobi", "Kenya"], ["Asia/Bangkok", "Bangkok", "Thailand"],
  ["Asia/Dubai", "Dubai", "United Arab Emirates"], ["Asia/Kolkata", "Kolkata", "India"], ["Asia/Seoul", "Seoul", "South Korea"],
  ["Asia/Shanghai", "Shanghai", "China"], ["Asia/Singapore", "Singapore", "Singapore"], ["Asia/Tokyo", "Tokyo", "Japan"],
  ["Australia/Sydney", "Sydney", "Australia"], ["Europe/Berlin", "Berlin", "Germany"], ["Europe/Istanbul", "Istanbul", "Türkiye"],
  ["Europe/Lisbon", "Lisbon", "Portugal"], ["Europe/London", "London", "United Kingdom"], ["Europe/Madrid", "Madrid", "Spain"],
  ["Europe/Paris", "Paris", "France"], ["Europe/Rome", "Rome", "Italy"], ["Europe/Warsaw", "Warsaw", "Poland"],
  ["Pacific/Auckland", "Auckland", "New Zealand"], ["Pacific/Honolulu", "Honolulu", "United States"],
];
const ZONES: SelectOption[] = CITIES.map(([value, label, country]) => ({ value, label, keywords: [country] }));

/* The shared select: plain by default; icons, groups and a search typed in the box when a list needs them. Stories go from the plainest
 * to the most it can do. Open one to see the list; pick an option to see the row blink and the value change. */
const meta = {
  title: "Primitives/Select",
  component: Select,
  args: { "aria-label": "Unload the model", defaultValue: "10", options: IDLE },
  argTypes: { size: { control: "inline-radio", options: ["sm", "md"] } },
  decorators: [(Story) => <div style={{ maxWidth: 360 }}><Story /></div>],
} satisfies Meta<typeof Select>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Options with a label each, one chosen. */
export const Basic: Story = {};

/** Nothing chosen yet: the box says what to choose. */
export const WithPlaceholder: Story = { name: "With placeholder", args: { defaultValue: undefined, placeholder: "Choose when to unload" } };

export const Disabled: Story = { args: { disabled: true } };

/** An icon before each option; the chosen one's shows in the box. */
export const WithIcons: Story = { name: "With icons", args: { "aria-label": "Source", defaultValue: "local", options: SOURCES } };

/** Options in labelled groups. */
export const WithGroups: Story = { name: "With groups", args: { "aria-label": "Model", defaultValue: "whisper-small", options: FAMILIES } };

/** The search is typed in the box itself (Semantic UI's search selection), no field above the options: open, the box
 *  empties for a search with the chosen value dimmed under the caret; typing filters (by city, zone or country, accents
 *  ignored) and takes the value's place; arrows move, Enter picks, Escape takes back what was typed and then closes, Tab
 *  leaves with nothing picked. Typing on the closed box opens it searching. Not typing, it shows the chosen value. */
export const WithSearch: Story = { name: "With search", args: { "aria-label": "Time zone", defaultValue: "Europe/Madrid", options: ZONES, searchable: true } };

/** With search, the box keeps what it shows without: the chosen option's icon (the typing starts after it), and the
 *  placeholder while nothing is chosen. */
export const WithSearchIconsPlaceholder: Story = {
  name: "With search, icons and placeholder",
  render: () => (
    <div className="catalogue-stack">
      <Field label="Source"><Select defaultValue="openai" options={SOURCES} searchable /></Field>
      <Field label="Time zone"><Select placeholder="Choose a time zone" options={ZONES} searchable /></Field>
      <Field label="Disabled"><Select defaultValue="Europe/Madrid" options={ZONES} searchable disabled /></Field>
    </div>
  ),
};

/** A pick after a search, five times slower (T38): what the box showed — what was typed, else its value dimmed under the
 *  caret — blurs out rising, and the new value sharpens in from below once the old one is all but gone, so two readable
 *  texts are never seen at once; the list blinks the picked row and fades meanwhile. Replay types "par" or "mad" and picks
 *  Paris or Madrid; or type and pick yourself. Without search, the old value leaves the same way. Reduced motion, or the
 *  toolbar's Motion "still": the new value at once. */
export const PickAfterSearchSlowMotion: Story = {
  name: "Pick after search (slow motion)",
  render: () => <PickAfterSearch />,
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function PickAfterSearch() {
  const [slow, setSlow] = useState(true);
  const [zone, setZone] = useState("Europe/Madrid");
  const frame = useRef<HTMLDivElement>(null);
  // Slow motion: what starts moving in the specimen, or in the list of one of its selects (drawn elsewhere, found while
  // open by its box's aria-controls, and the same list as it fades), after a press or a key runs at a fifth of its speed;
  // no other story's select on the same page. Looked for only for two seconds after each, so nothing runs while nobody
  // touches it.
  useEffect(() => {
    if (!slow) return;
    const slowed = new WeakSet<Animation>();
    let until = 0;
    let next = 0;
    const lists = new WeakSet<Element>();
    const ours = (target: Element) => {
      const list = target.closest(".ui-select-content");
      return !!frame.current?.contains(target) || (!!list && lists.has(list));
    };
    const tick = () => {
      next = 0;
      for (const box of frame.current?.querySelectorAll("[aria-controls]") ?? []) {
        const list = document.getElementById(box.getAttribute("aria-controls") ?? "")?.closest(".ui-select-content");
        if (list) lists.add(list);
      }
      for (const animation of document.getAnimations()) {
        const target = (animation.effect as KeyframeEffect | null)?.target;
        if (slowed.has(animation) || !target || !ours(target)) continue;
        slowed.add(animation);
        animation.playbackRate = 0.2;
      }
      if (performance.now() < until) next = requestAnimationFrame(tick);
    };
    const burst = () => {
      until = performance.now() + 2000;
      if (!next) next = requestAnimationFrame(tick);
    };
    const events = ["pointerdown", "pointerup", "click", "keydown", "input"] as const;
    for (const type of events) document.addEventListener(type, burst, true);
    return () => {
      for (const type of events) document.removeEventListener(type, burst, true);
      cancelAnimationFrame(next);
    };
  }, [slow]);
  const replay = async () => {
    const field = frame.current?.querySelector<HTMLInputElement>("#slow-search");
    if (!field) return;
    const [typed, target] = zone === "Europe/Paris" ? ["mad", "Europe/Madrid"] : ["par", "Europe/Paris"];
    field.focus();
    field.click();
    // Typed as a person does, a letter at a time (the field is React's: its value set as the page's own setter would).
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    for (let end = 1; end <= typed.length; end += 1) {
      await wait(220);
      set.call(field, typed.slice(0, end));
      field.dispatchEvent(new Event("input", { bubbles: true }));
    }
    await wait(800);
    document.getElementById(field.getAttribute("aria-controls") ?? "")?.querySelector<HTMLElement>(`[data-value="${target}"]`)?.click();
  };
  return (
    <div ref={frame} className="catalogue-stack">
      <div className="catalogue-row" style={{ gap: 16 }}>
        <label><input type="checkbox" checked={slow} onChange={(event) => setSlow(event.target.checked)} /> Slow motion (×5)</label>
        <Button size="sm" variant="secondary" onClick={replay}>Replay</Button>
      </div>
      <Field label="With search"><Select id="slow-search" value={zone} onValueChange={setZone} options={ZONES} searchable /></Field>
      <Field label="Without search"><Select defaultValue="Europe/Madrid" options={ZONES} /></Field>
      <Field label="With search, icons"><Select defaultValue="openai" options={SOURCES} searchable /></Field>
    </div>
  );
}

/** A long list, both ways: without search it scrolls and jumps to a typed name; with search it filters. */
export const LongList: Story = {
  name: "Long list",
  render: () => (
    <div className="catalogue-stack">
      <Field label="Without search" hint="Scroll, or type a name to jump to it."><Select defaultValue="Europe/Madrid" options={ZONES} /></Field>
      <Field label="With search" hint="Type in the box to filter the list."><Select defaultValue="Europe/Madrid" options={ZONES} searchable /></Field>
    </div>
  ),
};

/** In a Field with an error: the box is marked invalid and the error describes it. */
export const ErrorInField: Story = {
  name: "Error in Field",
  render: () => (
    <Field label="Model" error="Choose a model to continue."><Select placeholder="Choose a model" options={FAMILIES} /></Field>
  ),
};

/** Both sizes, with and without search. */
export const Small: Story = {
  name: "Sizes",
  render: () => (
    <div className="catalogue-stack">
      <Select aria-label="Unload the model (md)" defaultValue="10" options={IDLE} />
      <Select aria-label="Unload the model (sm)" size="sm" defaultValue="10" options={IDLE} />
      <Select aria-label="Time zone (sm)" size="sm" defaultValue="Europe/Madrid" options={ZONES} searchable />
    </div>
  ),
};

/** Options that say more: a line under each, a badge, a disabled one with why. Every check sits in the same column, the
 *  badges just before it. */
export const DescriptionsBadgesReasons: Story = { name: "Descriptions, badges and reasons", args: { "aria-label": "Model", defaultValue: "whisper-small", options: MODELS } };

/** The same box for a list that is not a Select (the voice picker's searchable list in a Popover): SelectButton. */
export const AsAButton: Story = {
  name: "As a button",
  render: () => (
    <div className="catalogue-stack">
      <SelectButton aria-haspopup="dialog">Automatic</SelectButton>
      <SelectButton aria-haspopup="dialog" open>Rachel</SelectButton>
      <SelectButton aria-haspopup="dialog" size="sm">Rachel</SelectButton>
    </div>
  ),
};

/** Rows that each show what is in use (`caption`), as the call's microphone and speaker: the list opens beside its row, or
 *  under it where there is no room. SelectButton draws the same row for what opens elsewhere. */
export const Rows: Story = {
  render: () => (
    <PopoverSurface label="Microphone and speaker" layout="rows">
      <Select aria-label="Microphone" caption="Microphone" leading={<MicrophoneIcon />} defaultValue="built-in"
        options={[{ value: "", label: "System default" }, { value: "built-in", label: "MacBook Pro Microphone" }, { value: "usb", label: "Studio Display Microphone" }]} />
      <SelectButton caption="Speaker" icon={<SpeakerIcon />} aria-haspopup="dialog">AirPods Pro</SelectButton>
    </PopoverSurface>
  ),
};

/** The rows of a list that is not a Select (ListOption), as the voice picker's: the chosen one has the check. */
export const ListOptions: Story = {
  name: "List options",
  render: () => (
    <PopoverSurface label="Voice" layout="rows">
      <ListOption label="Automatic" />
      <ListOption label="Rachel" checked description="English, Spanish" />
      <ListOption label="Adam" badge={<Badge tone="accent">Recommended</Badge>} />
    </PopoverSurface>
  ),
};
