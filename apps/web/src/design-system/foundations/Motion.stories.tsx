import type { Meta, StoryObj } from "@storybook/react-vite";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Badge, Button, ChoiceCard, Chip, CopyButton, DisclosureButton, DisclosurePanel, Field, IconButton, IconSwap, ProgressBar, Segmented, Select,
  Slider, Switch, Tabs, TextSwap, useDisclosure } from "@sidevoice/ui/primitives";
import { JumpToLatest } from "@sidevoice/ui/composites";
import { CheckIcon, CopyIcon, EyeIcon, EyeOffIcon, PauseIcon, PlayRecordingIcon, SidebarCollapseIcon, SidebarExpandIcon, StopIcon } from "@sidevoice/ui/icons";
import "./foundations.css";

/* The motion vocabulary as the components wear it (T39): every component that moves, live, each with the tokens it moves on
 * (ui/styles/tokens.css: --sv-dur-*, --sv-ease*, --sv-spring-*; test/motion-tokens-css.test.cjs holds the components to
 * them). Slow motion plays everything in the board five times slower — every transition and animation under it, whatever
 * started it — so the curves, the springs' landing and the stretch of the indicators can be watched; "Play by itself"
 * flips each specimen every couple of seconds (but the Select, whose value swap plays only for a pick: press it). The toolbar's Motion switch (data-motion="still") and the browser's
 * reduced motion (devtools › Rendering) show what each keeps: a fade, no blur, no turn. Catalogue labels are English. */

const meta = { title: "Foundations/Motion", tags: ["!autodocs"], parameters: { layout: "fullscreen" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const SLOW = 5;
const BEAT_MS = 1800;

/** Every animation on the page played at `rate`, frame by frame while it is on: a transition started by a press, a keyframe,
 *  a script's own (Web Animations), all alike, with no second list of their times — what the board's specimens open in the
 *  page's overlay layer (a Select's list, a tooltip) too, which is outside the board. The story is the page's only content. */
function usePlaybackRate(root: RefObject<HTMLElement | null>, rate: number) {
  useEffect(() => {
    const node = root.current;
    if (!node || typeof document.getAnimations !== "function") return;
    const all = () => document.getAnimations();
    if (rate === 1) { for (const animation of all()) animation.playbackRate = 1; return; }
    let frame = 0;
    const slow = () => { for (const animation of all()) if (animation.playbackRate !== rate) animation.playbackRate = rate; };
    // As an animation starts (before its first frame), and on every frame for what started some other way.
    const tick = () => { slow(); frame = requestAnimationFrame(tick); };
    document.addEventListener("transitionrun", slow);
    document.addEventListener("animationstart", slow);
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("transitionrun", slow);
      document.removeEventListener("animationstart", slow);
      for (const animation of all()) animation.playbackRate = 1;
    };
  }, [root, rate]);
}

/** A beat every BEAT_MS (slowed with the board) while "Play by itself" is on: each specimen flips on it. */
const Beat = createContext(0);
function useOnBeat(flip: () => void) {
  const beat = useContext(Beat);
  const latest = useRef(flip);
  latest.current = flip;
  useEffect(() => { if (beat) latest.current(); }, [beat]);
}
/** A specimen's on/off: pressed by hand, or flipped on the beat. */
function useToggle() {
  const [on, setOn] = useState(false);
  useOnBeat(() => setOn((now) => !now));
  return [on, () => setOn((now) => !now)] as const;
}

function Specimen({ name, tokens, children }: { name: string; tokens: string; children: ReactNode }) {
  return <section className="fd-motion-specimen">
    <h3>{name}</h3>
    <p className="fd-value">{tokens}</p>
    <div className="fd-motion-stage">{children}</div>
  </section>;
}

function SwapScale() {
  const [on, flip] = useToggle();
  return <IconButton variant="tonal" size="sm" label={on ? "Copied" : "Copy"} onClick={flip}>
    <IconSwap show={on ? "done" : "copy"} faces={{ copy: <CopyIcon />, done: <CheckIcon /> }} />
  </IconButton>;
}

function SwapRotate() {
  const [on, flip] = useToggle();
  return <div className="catalogue-row">
    <IconButton variant="tonal" size="sm" shape="circle" label={on ? "Pause" : "Play"} aria-pressed={on} onClick={flip}>
      <IconSwap motion="rotate" show={on ? "pause" : "play"} faces={{ play: <PlayRecordingIcon />, pause: <PauseIcon /> }} />
    </IconButton>
    <Button variant="tonal" size="sm" onClick={flip}>
      <IconSwap motion="rotate" show={on ? "stop" : "play"} faces={{ play: <PlayRecordingIcon />, stop: <StopIcon /> }} />
      <TextSwap show={on ? "stop" : "try"} faces={{ try: "Try", stop: "Stop" }} />
    </Button>
  </div>;
}

function SwapFade() {
  const [on, flip] = useToggle();
  return <div className="catalogue-row">
    <IconButton size="sm" label={on ? "Hide key" : "Show key"} aria-pressed={on} onClick={flip}>
      <IconSwap motion="fade" show={on ? "hide" : "show"} faces={{ show: <EyeIcon />, hide: <EyeOffIcon /> }} />
    </IconButton>
    <IconButton label={on ? "Expand" : "Collapse"} onClick={flip}>
      <IconSwap motion="fade" show={on ? "expand" : "collapse"} faces={{ collapse: <SidebarCollapseIcon />, expand: <SidebarExpandIcon /> }} />
    </IconButton>
  </div>;
}

function Copy() {
  const beat = useContext(Beat);
  const [copied, setCopied] = useState(false);
  useOnBeat(() => setCopied((now) => !now));
  return <div className="catalogue-row">
    <CopyButton text="npx sidevoice" feedback={beat ? (copied ? "copied" : undefined) : undefined} />
    <CopyButton text="npx sidevoice" labelled variant="secondary" label="Copy details" feedback={beat ? (copied ? "copied" : undefined) : undefined} />
  </div>;
}

function SwitchSpecimen() {
  const [on, flip] = useToggle();
  return <Switch checked={on} onChange={flip} aria-label="Captions" />;
}

const SEGMENTS = [{ value: "auto", label: "Automatic" }, { value: "light", label: "Light" }, { value: "dark", label: "Grafito" }] as const;
const TABS = [{ value: "call", label: "Call" }, { value: "voice", label: "Voices" }, { value: "agents", label: "Agents" }, { value: "about", label: "About this app" }] as const;
/** A row of choices walked on the beat: one step, then a jump back across. */
function useWalk<V extends string>(values: readonly V[]) {
  const [at, setAt] = useState(0);
  useOnBeat(() => setAt((now) => (now + 1) % values.length));
  return [values[at], (value: V) => setAt(values.indexOf(value))] as const;
}

function SegmentedSpecimen() {
  const [value, set] = useWalk(SEGMENTS.map((item) => item.value));
  return <Segmented label="Theme" items={[...SEGMENTS]} value={value} onChange={set} />;
}

function TabsSpecimen() {
  const [value, set] = useWalk(TABS.map((item) => item.value));
  return <Tabs label="Settings" items={[...TABS]} value={value} onChange={set} />;
}

function ChipSpecimen() {
  const [on, flip] = useToggle();
  return <Chip pressed={on} onClick={flip} count={3}>Connector</Chip>;
}

function ChoiceSpecimen() {
  const [on, flip] = useToggle();
  return <div className="fd-motion-choice"><ChoiceCard selected={on} onSelect={flip}>This computer</ChoiceCard></div>;
}

function DisclosureSpecimen() {
  const { buttonProps, panelProps, setOpen } = useDisclosure();
  useOnBeat(() => setOpen((now) => !now));
  return <div className="fd-motion-wide">
    <DisclosureButton {...buttonProps}>How do I get a code?</DisclosureButton>
    <DisclosurePanel {...panelProps}><p>Open Sidevoice on the other machine, then Settings › Machines › Pair a device.</p></DisclosurePanel>
  </div>;
}

const LANGUAGES = [{ value: "en", label: "English" }, { value: "es", label: "Español" }, { value: "fr", label: "Français" }];
/** Pressed only: its value swap plays for a pick (a value set from outside changes at once), so it sits out the beat. */
function SelectSpecimen() {
  const [value, setValue] = useState("en");
  return <div className="fd-motion-wide"><Field label="Language"><Select value={value} onValueChange={setValue} options={LANGUAGES} /></Field></div>;
}

function SliderSpecimen() {
  const [value, setValue] = useState(0);
  useOnBeat(() => setValue((now) => (now === 0 ? 6 : 0)));
  return <div className="fd-motion-wide">
    <Slider aria-label="Volume" value={value} min={-12} max={12} normal={0} restoreLabel="Back to normal" onValueChange={setValue} format={(db) => `${db > 0 ? "+" : ""}${db} dB`} />
  </div>;
}

function ProgressSpecimen() {
  const [step, setStep] = useState(0);
  useOnBeat(() => setStep((now) => (now + 1) % 5));
  const value = Math.min(1, step / 3);
  return <div className="fd-motion-wide">
    <ProgressBar label="Downloading whisper-small" value={value} state={step >= 3 ? "done" : "active"} announce={false} />
    <Button variant="ghost" tone="neutral" size="sm" onClick={() => setStep((now) => (now + 1) % 5)}>Step</Button>
  </div>;
}

function JumpSpecimen() {
  const [on, flip] = useToggle();
  return <div className="fd-motion-jump">
    <Button variant="ghost" tone="neutral" size="sm" onClick={flip}>{on ? "Hide" : "Show"}</Button>
    <JumpToLatest shown={on} label="Jump to the latest" onJump={flip} />
  </div>;
}

function BadgeSpecimen() {
  const [count, setCount] = useState(1);
  useOnBeat(() => setCount((now) => (now % 9) + 1));
  return <div className="catalogue-row">
    <Badge key={count} tone="accent" count={count} />
    <Button variant="ghost" tone="neutral" size="sm" onClick={() => setCount((now) => (now % 9) + 1)}>One more</Button>
  </div>;
}

function Board() {
  const board = useRef<HTMLDivElement>(null);
  const [slow, setSlow] = useState(false);
  const [auto, setAuto] = useState(false);
  const [beat, setBeat] = useState(0);
  usePlaybackRate(board, slow ? 1 / SLOW : 1);
  useEffect(() => {
    if (!auto) { setBeat(0); return; }
    const timer = setInterval(() => setBeat((now) => now + 1), BEAT_MS * (slow ? SLOW : 1));
    return () => clearInterval(timer);
  }, [auto, slow]);
  return <div className="fd-motion-board">
    <div className="catalogue-row fd-motion-controls">
      <label className="catalogue-row"><Switch checked={slow} onChange={setSlow} aria-label="Slow motion" /><span>Slow motion (×{SLOW})</span></label>
      <label className="catalogue-row"><Switch checked={auto} onChange={setAuto} aria-label="Play by itself" /><span>Play by itself</span></label>
    </div>
    <Beat.Provider value={beat}>
      <div className="fd-motion-grid" ref={board}>
        <Specimen name="IconSwap · scale (Copy → Copied)" tokens="in: --sv-dur-swap ease-out, size on --sv-spring-snappy · out: --sv-dur-fast ease-in"><SwapScale /></Specimen>
        <Specimen name="IconSwap · rotate (Play ↔ Pause, Try ↔ Stop) + TextSwap" tokens="a quarter turn on --sv-spring-snappy · press winds 12° on --sv-dur-press · words rise 4px"><SwapRotate /></Specimen>
        <Specimen name="IconSwap · fade (Show key, sidebar fold)" tokens="opacity only: --sv-dur-swap in, --sv-dur-fast out"><SwapFade /></Specimen>
        <Specimen name="CopyButton (icon, labelled)" tokens="IconSwap scale · tooltip in --sv-dur-fast, out --sv-dur-exit"><Copy /></Specimen>
        <Specimen name="Switch" tokens="thumb on --sv-spring-snappy, stretch --sv-dur-swap · track --sv-dur-swap on / --sv-dur-fast off"><SwitchSpecimen /></Specimen>
        <Specimen name="Segmented · stretch travel" tokens="--sv-spring-snappy, 240–280ms by distance · trailing edge lags (half the nav's)"><SegmentedSpecimen /></Specimen>
        <Specimen name="Tabs · stretch travel" tokens="--sv-spring-snappy, 240–280ms by distance · trailing edge lags (half the nav's)"><TabsSpecimen /></Specimen>
        <Specimen name="Chip · check" tokens="slot --sv-dur-swap · check pops on --sv-spring-snappy · off --sv-dur-exit"><ChipSpecimen /></Specimen>
        <Specimen name="ChoiceCard · check" tokens="pops on --sv-spring-bouncy (a rare moment) · off --sv-dur-exit"><ChoiceSpecimen /></Specimen>
        <Specimen name="Disclosure · chevron + panel" tokens="chevron --ui-chevron-in (--sv-spring-snappy) · panel --sv-dur-slow ease-out / --sv-dur-base ease-in"><DisclosureSpecimen /></Specimen>
        <Specimen name="Select · chevron + value (press it: it sits out the beat)" tokens="chevron --ui-chevron-in · list --sv-dur-swap in / --sv-dur-exit out · value swap --sv-dur-fast out, --sv-dur-swap in"><SelectSpecimen /></Specimen>
        <Specimen name="Slider · glide + ↺" tokens="thumb --sv-spring-standard · ↺ in --sv-dur-swap + --sv-spring-snappy, out --sv-dur-fast"><SliderSpecimen /></Specimen>
        <Specimen name="ProgressBar · fill + done" tokens="fill --sv-spring-standard · ✓ pops on --sv-spring-bouncy"><ProgressSpecimen /></Specimen>
        <Specimen name="JumpToLatest" tokens="rises on --sv-spring-snappy · sinks --sv-dur-fast ease-in"><JumpSpecimen /></Specimen>
        <Specimen name="Badge · a count arriving" tokens="--sv-dur-swap ease-out, from .9"><BadgeSpecimen /></Specimen>
      </div>
    </Beat.Provider>
  </div>;
}

/** Every component that moves, with the tokens it moves on: slow it down, or let it play by itself. */
export const InComponents: Story = { name: "In components", render: () => <Board /> };
