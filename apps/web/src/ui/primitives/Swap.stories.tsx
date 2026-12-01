import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState, type ReactNode } from "react";
import { IconSwap, TextSwap } from "./Swap";
import { Button } from "./Button";
import { IconButton } from "./IconButton";
import { CheckIcon, CopyIcon, PauseIcon, PlayIcon, StopIcon } from "../icons/Icons";

/* One thing's faces in one place, trading places by a crossfade the eye can follow, never a swap (operator, 2026-11-30;
 * the move of CopyButton's Copied). IconSwap: the icon shown scales and sharpens in as the other blurs out, smaller.
 * TextSwap: the word shown rises 4px and sharpens in; its room is the widest word's, so the button keeps its width. In a
 * Button an IconSwap leads the label as any icon does (the 2px less padding on its side). Only the face shown is heard.
 * Reduced motion: a fade alone; a page that holds still: no blur. Press the buttons. (T39 brings CopyButton and the take's
 * Play onto these.) */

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
    <IconSwap show={on ? "stop" : "play"} faces={{ play: <PlayIcon />, stop: <StopIcon /> }} />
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
          <IconSwap show={playing ? "pause" : "play"} faces={{ play: <PlayIcon />, pause: <PauseIcon /> }} />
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
      <IconSwap show={face === "start" ? "play" : "stop"} faces={{ play: <PlayIcon />, stop: <StopIcon /> }} />
      <TextSwap show={face} faces={{ start: "Try", stop: "Stop" }} />
    </Button>)}
  </div>,
};
