import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState, type ReactNode } from "react";
import { IconSwap, TextSwap } from "./Swap";
import { Button } from "./Button";
import { IconButton } from "./IconButton";
import { CheckIcon, CopyIcon, EyeIcon, EyeOffIcon, PauseIcon, PlayRecordingIcon, SidebarCollapseIcon, SidebarExpandIcon, StopIcon } from "../icons/Icons";

/* One thing's faces in one place, trading places by a crossfade the eye can follow, never a swap (operator, 2026-11-30;
 * the move of CopyButton's Copied). IconSwap: the icon shown scales and sharpens in as the other blurs out, smaller.
 * TextSwap: the word shown rises 4px and sharpens in; its room is the widest word's, so the button keeps its width. In a
 * Button an IconSwap leads the label as any icon does (the 2px less padding on its side). Only the face shown is heard.
 * An IconSwap travels by its motion: scale (different drawings, the default), rotate (a toggle that turns: Play ↔ Pause,
 * Play ↔ Stop — a quarter turn as they cross, back the way it came, and a little wind against the turn while pressed) or
 * fade (one drawing with or without a part: only the part comes and goes). It is the one way an icon or a word changes in
 * place (T39): CopyButton, the take's Play, the thinking sound's Try, the key's eye, the sidebar's fold all draw it.
 * Reduced motion: a fade alone; a page that holds still: no blur, no scale, no turn. Press the buttons; Foundations/Motion
 * › In components plays them slowed down. */

const meta = { title: "Primitives/Swap" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return <div><p className="catalogue-label">{label}</p>{children}</div>;
}

/** A try: Play and Try become Stop and Stop, and back (Settings › Call › the thinking sound's Try). */
function TryStop({ size = "sm" }: { size?: "sm" | "md" }) {
  const [on, setOn] = useState(false);
  return <Button variant="tonal" size={size} onClick={() => setOn((now) => !now)}>
    <IconSwap motion="rotate" show={on ? "stop" : "play"} faces={{ play: <PlayRecordingIcon />, stop: <StopIcon /> }} />
    <TextSwap show={on ? "stop" : "start"} faces={{ start: "Try", stop: "Stop" }} />
  </Button>;
}

function Pressable() {
  const [playing, setPlaying] = useState(false);
  const [copied, setCopied] = useState(false);
    return <div className="catalogue-stack">
      <Labelled label="Try ↔ Stop · tonal sm and md: icon and word, the width held"><div className="catalogue-row"><TryStop /><TryStop size="md" /></div></Labelled>
      <Labelled label="Play ↔ Pause · IconButton">
        <IconButton variant="tonal" size="sm" shape="circle" label={playing ? "Pause" : "Play"} onClick={() => setPlaying((now) => !now)}>
          <IconSwap motion="rotate" show={playing ? "pause" : "play"} faces={{ play: <PlayRecordingIcon />, pause: <PauseIcon /> }} />
        </IconButton>
      </Labelled>
      <Labelled label="Copy ↔ Copied · a word that is longer one way">
        <Button variant="secondary" size="sm" onClick={() => setCopied((now) => !now)}>
          <IconSwap show={copied ? "done" : "copy"} faces={{ copy: <CopyIcon />, done: <CheckIcon /> }} />
          <TextSwap show={copied ? "done" : "copy"} faces={{ copy: "Copy", done: "Copied" }} />
        </Button>
      </Labelled>
    </div>;
}

/** The faces in use, to press. */
export const InButtons: Story = { name: "In buttons", render: () => <Pressable /> };

/** Each face pinned, to compare the two states at rest. */
export const Pinned: Story = {
  render: () => <div className="catalogue-row">
    {(["start", "stop"] as const).map((face) => <Button key={face} variant="tonal" size="sm">
      <IconSwap show={face === "start" ? "play" : "stop"} faces={{ play: <PlayRecordingIcon />, stop: <StopIcon /> }} />
      <TextSwap show={face} faces={{ start: "Try", stop: "Stop" }} />
    </Button>)}
  </div>,
};

/** The three motions side by side, each on the same press: scale (Copy → Copied), rotate (Play ↔ Pause), fade (the key's
 *  eye, the sidebar's fold). */
function Motions() {
  const [on, setOn] = useState(false);
  const flip = () => setOn((now) => !now);
  return <div className="catalogue-stack">
    <Labelled label="scale · different drawings (default)">
      <IconButton variant="tonal" size="sm" label={on ? "Copied" : "Copy"} onClick={flip}><IconSwap show={on ? "done" : "copy"} faces={{ copy: <CopyIcon />, done: <CheckIcon /> }} /></IconButton>
    </Labelled>
    <Labelled label="rotate · a toggle that turns">
      <IconButton variant="tonal" size="sm" shape="circle" label={on ? "Pause" : "Play"} onClick={flip}><IconSwap motion="rotate" show={on ? "pause" : "play"} faces={{ play: <PlayRecordingIcon />, pause: <PauseIcon /> }} /></IconButton>
    </Labelled>
    <Labelled label="fade · one drawing, a part comes and goes">
      <div className="catalogue-row">
        <IconButton size="sm" label={on ? "Hide key" : "Show key"} onClick={flip}><IconSwap motion="fade" show={on ? "hide" : "show"} faces={{ show: <EyeIcon />, hide: <EyeOffIcon /> }} /></IconButton>
        <IconButton label={on ? "Expand" : "Collapse"} onClick={flip}><IconSwap motion="fade" show={on ? "expand" : "collapse"} faces={{ collapse: <SidebarCollapseIcon />, expand: <SidebarExpandIcon /> }} /></IconButton>
      </div>
    </Labelled>
  </div>;
}

export const MotionOptions: Story = { name: "Motions", render: () => <Motions /> };
