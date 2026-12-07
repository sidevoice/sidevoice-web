import { afterEach, expect, test } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { IconSwap, TextSwap } from "./Swap";
import { Button } from "./Button";
import { PlayRecordingIcon, StopIcon } from "../icons/Icons";

/* IconSwap and TextSwap: every face drawn in one cell, the shown one marked (the stylesheet crossfades them) and the only
 * one heard. */

afterEach(cleanup);

test("every face is drawn, in its order; the one shown is marked and heard, the others hidden from assistive technology", () => {
  render(<Button variant="tonal" size="sm">
    <IconSwap show="stop" faces={{ play: <PlayRecordingIcon />, stop: <StopIcon /> }} />
    <TextSwap show="stop" faces={{ start: "Try", stop: "Stop" }} />
  </Button>);
  const button = screen.getByRole("button");
  expect(button).toHaveAccessibleName("Stop");
  const faces = [...button.querySelectorAll(".ui-swap--text > .ui-swap-face")];
  expect(faces.map((face) => [face.getAttribute("data-face"), face.textContent, face.hasAttribute("data-shown"), face.getAttribute("aria-hidden")]))
    .toEqual([["start", "Try", false, "true"], ["stop", "Stop", true, null]]);
  const icons = button.querySelector(".ui-swap--icon")!;
  expect(icons).toHaveAttribute("data-show", "stop");
  expect(icons.querySelectorAll(".ui-swap-face")).toHaveLength(2);
  expect(icons.querySelector('[data-face="stop"]')).toHaveAttribute("data-shown");
});

test("another face shown: the same cells, only the mark moves (a crossfade, never a remount)", () => {
  const { rerender } = render(<TextSwap show="start" faces={{ start: "Try", stop: "Stop" }} />);
  const first = document.querySelector('[data-face="stop"]');
  rerender(<TextSwap show="stop" faces={{ start: "Try", stop: "Stop" }} />);
  expect(document.querySelector('[data-face="stop"]')).toBe(first);
  expect(first).toHaveAttribute("data-shown");
  expect(document.querySelector('[data-face="start"]')).not.toHaveAttribute("data-shown");
});

test("rotate: a face before the one shown has turned past, one after it is still to come; the swap winds against the turn to come", () => {
  const faces = { play: <PlayRecordingIcon />, stop: <StopIcon /> };
  const { rerender } = render(<IconSwap motion="rotate" show="play" faces={faces} />);
  const swap = document.querySelector(".ui-swap")!;
  const side = (face: string) => swap.querySelector(`[data-face="${face}"]`)!.getAttribute("data-side");
  expect(swap).toHaveClass("ui-swap--icon", "ui-swap--rotate");
  expect([side("play"), side("stop")]).toEqual([null, "after"]);
  expect(swap).toHaveAttribute("data-wind", "on");
  rerender(<IconSwap motion="rotate" show="stop" faces={faces} />);
  expect([side("play"), side("stop")]).toEqual(["before", null]);
  expect(swap).toHaveAttribute("data-wind", "back");
});

test("fade and the default scale: no sides and no wind; fade says so in its class, the default in none", () => {
  render(<>
    <IconSwap motion="fade" show="a" faces={{ a: <PlayRecordingIcon />, b: <StopIcon /> }} />
    <IconSwap show="a" faces={{ a: <PlayRecordingIcon />, b: <StopIcon /> }} />
  </>);
  const [fade, scale] = [...document.querySelectorAll(".ui-swap")];
  expect(fade).toHaveClass("ui-swap--fade");
  expect(scale.className).toBe("ui-swap ui-swap--icon");
  for (const swap of [fade, scale]) {
    expect(swap).not.toHaveAttribute("data-wind");
    expect(swap.querySelectorAll("[data-side]")).toHaveLength(0);
  }
});
