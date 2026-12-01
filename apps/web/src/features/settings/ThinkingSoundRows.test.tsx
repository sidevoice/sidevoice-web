import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { ThinkingSoundRows, TRY_SECONDS, frequencyText, gainText, type FrequencyControl } from "./ThinkingSoundRows";
import { translator } from "../../i18n/translator";
import { THINKING_SOUNDS } from "../../services/thinking-sounds";
import { chooseOption, listOptions, selectedValue } from "../../test/select";

/* Settings → Call's thinking sound, as the approved prototype has it: the sound (16, the soft heartbeat first and the
 * default), the volume as an offset in dB with ↺ back to 0, the frequency as steps on the sound's gaps with ↺ back to its
 * own cadence, and a try of about 15 s that plays the sound at the volume and frequency set; all disabled while the sound
 * is off. Drawn as every settings row is (T21): the sliders are the module's Slider (normal: the sound's own level and
 * cadence), Try the tonal Button with its Play icon, trading places with Stop, and the seconds left in the ProgressBar. */

type Choice = { sound: string; gainDb: number; intervalScale: number };
const preview = vi.hoisted(() => ({ started: [] as Choice[], gains: [] as number[], scales: [] as number[], playing: 0 }));
vi.mock("../../services/thinking-sound", () => ({
  previewThinkingSound: (choice: Choice) => {
    preview.started.push(choice); preview.playing++;
    let stopped = false;
    return {
      setGain: (gainDb: number) => { preview.gains.push(gainDb); },
      setIntervalScale: (scale: number) => { preview.scales.push(scale); },
      stop: () => { if (!stopped) { stopped = true; preview.playing--; } },
    };
  },
}));

beforeEach(() => { vi.useFakeTimers(); preview.started = []; preview.gains = []; preview.scales = []; preview.playing = 0; });
afterEach(() => { cleanup(); vi.useRealTimers(); document.documentElement.lang = ""; });

const t = translator("en");

/** The rows as Call holds them: the choice kept by the caller, as Settings keeps it in the call's preferences. */
function Rows({ off = false, active = true, initial = {}, frequencyControl }: { off?: boolean; active?: boolean; initial?: Partial<Choice>; frequencyControl?: FrequencyControl }) {
  const [choice, setChoice] = useState<Choice>({ sound: "soft-heartbeat", gainDb: 0, intervalScale: 1, ...initial });
  return <ThinkingSoundRows t={t} sound={choice.sound} gainDb={choice.gainDb} intervalScale={choice.intervalScale} disabled={off} active={active} frequencyControl={frequencyControl}
    onChange={(patch) => setChoice((now) => ({
      sound: patch.sound ?? now.sound, gainDb: patch.soundGainDb ?? now.gainDb, intervalScale: patch.soundIntervalScale ?? now.intervalScale,
    }))} />;
}

const volume = () => screen.getByRole("slider", { name: "Volume" });
const frequency = () => screen.getByRole("slider", { name: "Frequency" });
const restore = () => document.getElementById("thinking-sound-restore") as HTMLButtonElement;
const restoreFrequency = () => document.getElementById("thinking-sound-frequency-restore") as HTMLButtonElement;
const tryButton = () => document.getElementById("thinking-sound-try") as HTMLButtonElement;
/** The words a slider shows at its end (its value's room also holds every other reading, unseen). */
const shown = (id: string) => document.getElementById(id)!.closest(".ui-slider")!.querySelector(".ui-slider-value-text")!.textContent;
/** Whether a slider's ↺ is in sight (absent at normal, its room kept). */
const restoreShown = (button: HTMLElement) => button.closest(".ui-slider-restore")!.hasAttribute("data-shown");
/** The slider's drawn fill, as Slider sets it: where it starts (--o) and how far, either way, it runs (--d). */
const fill = (id: string) => { const style = (document.getElementById(id)!.closest(".ui-slider") as HTMLElement).style; return { from: Number(style.getPropertyValue("--o")), by: Number(style.getPropertyValue("--d")) }; };

test("the sixteen sounds in the approved order, each by its own name, the soft heartbeat chosen", () => {
  render(<Rows />);
  expect(screen.getByText("Choose which one plays.")).toBeInTheDocument();
  const listed = listOptions("thinking-sound");
  expect(listed.map((option) => option.value)).toEqual(THINKING_SOUNDS.map((sound) => sound.id));
  expect(listed).toHaveLength(16);
  expect(listed.map((option) => option.label)).toEqual(["Soft heartbeat", "Warm pad pulse", "Slow heartbeat", "Echoing heartbeat", "Pulsing hum",
    "Muffled heartbeat", "Slow double beat", "Single beat", "Heartbeat in a room", "Breathing pad", "Double pad pulse", "Slow breath",
    "Deep heartbeat", "Warm heartbeat", "Soft pad pulse", "Low breath"]);
  expect(selectedValue("thinking-sound")).toBe("soft-heartbeat");
});

test("the volume is an offset from the sound's own level, −20 to +10 dB a step at a time, read with its sign", () => {
  render(<Rows />);
  expect(volume()).toHaveAttribute("min", "-20");
  expect(volume()).toHaveAttribute("max", "10");
  expect(volume()).toHaveAttribute("step", "1");
  expect(volume()).toHaveValue("0");
  expect(volume()).toHaveAttribute("aria-valuetext", "0 dB");
  expect(shown("thinking-sound-volume")).toBe("0 dB");
  fireEvent.change(volume(), { target: { value: "3" } });
  expect(shown("thinking-sound-volume")).toBe("+3 dB");
  fireEvent.change(volume(), { target: { value: "-6" } });
  expect(shown("thinking-sound-volume")).toBe("−6 dB");
  expect(volume()).toHaveAttribute("aria-valuetext", "−6 dB");
  expect(gainText(translator("es"), 10)).toBe("+10 dB");
});

test("↺ brings the volume back to 0 dB, and there is nothing to bring back at 0 dB: out of sight there, its room kept", () => {
  render(<Rows />);
  expect(restore()).toBeDisabled();
  expect(restoreShown(restore())).toBe(false);
  expect(restore()).toHaveAccessibleName("Restore default: 0 dB");
  fireEvent.change(volume(), { target: { value: "-4" } });
  expect(restore()).toBeEnabled();
  expect(restoreShown(restore())).toBe(true);
  fireEvent.click(restore());
  expect(volume()).toHaveValue("0");
  expect(restore()).toBeDisabled();
  expect(restoreShown(restore())).toBe(false);
  // Pressed, it leaves the focus on what it brought back, not on a button gone out of sight.
  expect(volume()).toHaveFocus();
});

test("at normal the track rests, with no fill; moved, the fill runs from normal to the thumb, either way", () => {
  render(<Rows />);
  // 0 dB is two thirds of the way from −20 to +10.
  expect(fill("thinking-sound-volume")).toEqual({ from: 2 / 3, by: 0 });
  fireEvent.change(volume(), { target: { value: "-5" } });
  expect(fill("thinking-sound-volume").by).toBeCloseTo(-1 / 6);
  fireEvent.change(volume(), { target: { value: "10" } });
  expect(fill("thinking-sound-volume").by).toBeCloseTo(1 / 3);
  // The frequency's normal is the sound's own cadence, the fifth of its seven steps.
  expect(fill("thinking-sound-frequency")).toEqual({ from: 4 / 6, by: 0 });
  fireEvent.change(frequency(), { target: { value: "6" } });
  expect(fill("thinking-sound-frequency").by).toBeCloseTo(2 / 6);
});

test("the volume's and the frequency's values hold one room, so their tracks end at one place", () => {
  render(<Rows />);
  const room = (id: string) => [...document.getElementById(id)!.closest(".ui-slider")!.querySelectorAll(".ui-slider-value-size")].map((size) => size.getAttribute("data-size"));
  expect(room("thinking-sound-volume")).toEqual(room("thinking-sound-frequency"));
  expect(room("thinking-sound-volume")).toEqual(expect.arrayContaining(["−20 dB", "+10 dB", "every 10.5–15 s", "every 21–30 s"]));
  // Every sound's readings: another sound leaves the tracks where they end.
  const before = room("thinking-sound-frequency");
  chooseOption("thinking-sound", "single-beat");
  expect(room("thinking-sound-frequency")).toEqual(before);
  expect(before).toEqual(expect.arrayContaining([frequencyText(t, "single-beat", 3), frequencyText(t, "deep-heartbeat", 0.5)]));
  // Seen only: what a screen reader hears is each slider's value text.
  expect(document.querySelector(".ui-slider-value")).toHaveAttribute("aria-hidden", "true");
});

test("Try plays the sound for about 15 s at the volume set, counting down, and stops by itself or by Stop", () => {
  render(<Rows initial={{ sound: "slow-breath", gainDb: -2 }} />);
  expect(screen.getByText("About 15 seconds.")).toBeInTheDocument();
  expect(screen.queryByRole("progressbar")).toBeNull();
  fireEvent.click(tryButton());
  expect(preview.started).toEqual([{ sound: "slow-breath", gainDb: -2, intervalScale: 1 }]);
  expect(tryButton()).toHaveAccessibleName("Stop");
  expect(screen.getByRole("progressbar", { name: "Try" })).toBeInTheDocument();
  expect(screen.getByText(`${TRY_SECONDS} s`)).toBeInTheDocument();
  act(() => { vi.advanceTimersByTime(5000); });
  expect(screen.getByText("10 s")).toBeInTheDocument();
  act(() => { vi.advanceTimersByTime(10_250); });
  expect(preview.playing).toBe(0);
  expect(tryButton()).toHaveAccessibleName("Try");
  expect(screen.queryByRole("progressbar")).toBeNull();
  fireEvent.click(tryButton());
  fireEvent.click(tryButton());
  expect(preview.playing).toBe(0);
  expect(preview.started).toHaveLength(2);
});

test("Try wears its Play icon, and Play and Try trade places with Stop by a crossfade, the button keeping both words", () => {
  render(<Rows />);
  // Its row gives it the field's column, so the bar coming beside it moves no words.
  expect(tryButton().closest(".ui-row")).toHaveClass("ui-row--wide");
  const icons = () => tryButton().querySelector(".ui-swap--icon")!;
  const words = () => tryButton().querySelector(".ui-swap--text")!;
  // The icon leads the label (the Button's leading icon), both faces drawn, one shown.
  expect(tryButton().querySelector(".ui-button-content")!.firstElementChild).toBe(icons());
  expect(icons()).toHaveAttribute("data-show", "play");
  expect(icons().querySelectorAll("svg")).toHaveLength(2);
  expect([...words().querySelectorAll(".ui-swap-face")].map((face) => face.textContent)).toEqual(["Try", "Stop"]);
  fireEvent.click(tryButton());
  expect(icons()).toHaveAttribute("data-show", "stop");
  expect(words()).toHaveAttribute("data-show", "stop");
  // Only the face shown is heard.
  expect(words().querySelector('[data-face="start"]')).toHaveAttribute("aria-hidden", "true");
  expect(words().querySelector('[data-face="stop"]')).not.toHaveAttribute("aria-hidden");
});

test("stopped, the bar fades out unheard, holding where the try had got, then goes", () => {
  render(<Rows />);
  fireEvent.click(tryButton());
  act(() => { vi.advanceTimersByTime(4000); });
  fireEvent.click(tryButton());
  const time = document.querySelector(".thinking-sound-try-time")!;
  expect(time).toHaveAttribute("data-leaving");
  expect(time).toHaveAttribute("aria-hidden", "true");
  expect(screen.queryByRole("progressbar")).toBeNull();
  expect(screen.getByText("11 s")).toBeInTheDocument();
  act(() => { vi.advanceTimersByTime(200); });
  expect(document.querySelector(".thinking-sound-try-time")).toBeNull();
  // Pressed again while it fades: the bar is the new try's, from its start.
  fireEvent.click(tryButton());
  fireEvent.click(tryButton());
  fireEvent.click(tryButton());
  expect(document.querySelector(".thinking-sound-try-time")).not.toHaveAttribute("data-leaving");
  expect(screen.getByRole("progressbar", { name: "Try" })).toBeInTheDocument();
  expect(screen.getByText(`${TRY_SECONDS} s`)).toBeInTheDocument();
});

test("another sound while it plays starts that one from the beginning; another volume applies at once", () => {
  render(<Rows />);
  fireEvent.click(tryButton());
  act(() => { vi.advanceTimersByTime(6000); });
  expect(screen.getByText("9 s")).toBeInTheDocument();
  fireEvent.change(volume(), { target: { value: "5" } });
  expect(preview.gains).toEqual([5]);
  expect(preview.started).toHaveLength(1);
  chooseOption("thinking-sound", "deep-heartbeat");
  expect(preview.started).toEqual([{ sound: "soft-heartbeat", gainDb: 0, intervalScale: 1 }, { sound: "deep-heartbeat", gainDb: 5, intervalScale: 1 }]);
  expect(preview.playing).toBe(1);
  expect(screen.getByText(`${TRY_SECONDS} s`)).toBeInTheDocument();
  // Not playing, a change of sound starts nothing.
  fireEvent.click(tryButton());
  chooseOption("thinking-sound", "single-beat");
  expect(preview.started).toHaveLength(2);
});

test("with the sound off, Sound, Volume, Frequency and Try are disabled, their words in the disabled ink, and a try that played stops", () => {
  const { rerender } = render(<Rows />);
  fireEvent.click(tryButton());
  expect(preview.playing).toBe(1);
  rerender(<Rows off />);
  expect(preview.playing).toBe(0);
  expect(document.getElementById("thinking-sound")).toBeDisabled();
  expect(volume()).toBeDisabled();
  expect(restore()).toBeDisabled();
  expect(frequency()).toBeDisabled();
  expect(restoreFrequency()).toBeDisabled();
  expect(tryButton()).toBeDisabled();
  const rows = [...document.querySelectorAll(".ui-row")];
  expect(rows).toHaveLength(4);
  expect(rows.every((row) => row.hasAttribute("data-disabled"))).toBe(true);
});

test("the section left, or Settings closed, stops the try", () => {
  const { rerender, unmount } = render(<Rows />);
  fireEvent.click(tryButton());
  rerender(<Rows active={false} />);
  expect(preview.playing).toBe(0);
  rerender(<Rows />);
  fireEvent.click(tryButton());
  unmount();
  expect(preview.playing).toBe(0);
});

test("the frequency reads as the gaps it makes for the sound chosen: every 7–10 s for the soft heartbeat, as it ships", () => {
  render(<Rows />);
  expect(screen.getByText("More or less often than normal.")).toBeInTheDocument();
  expect(frequency()).toHaveAttribute("aria-valuetext", "every 7–10 s");
  expect(shown("thinking-sound-frequency")).toBe("every 7–10 s");
  chooseOption("thinking-sound", "single-beat");
  expect(frequency()).toHaveAttribute("aria-valuetext", "every 2–3 s");
  // In the interface's language, its numbers as it writes them.
  document.documentElement.lang = "es";
  expect(frequencyText(translator("es"), "soft-heartbeat", 1)).toBe("cada 7–10 s");
  expect(frequencyText(translator("es"), "soft-heartbeat", 1.25)).toBe("cada 8,8–12,5 s");
  expect(frequencyText(translator("de"), "soft-heartbeat", 0.5)).toBe("alle 3,5–5 s");
  document.documentElement.lang = "en";
  expect(frequencyText(t, "soft-heartbeat", 0.75)).toBe("every 5.3–7.5 s");
  expect(frequencyText(t, "soft-heartbeat", 3)).toBe("every 21–30 s");
});

test("the frequency steps from three times as long between plays to half; further right is more often", () => {
  render(<Rows />);
  expect(frequency()).toHaveAttribute("min", "0");
  expect(frequency()).toHaveAttribute("max", "6");
  expect(frequency()).toHaveAttribute("step", "1");
  expect(frequency()).toHaveValue("4");
  const readings = ["0", "1", "2", "3", "4", "5", "6"].map((step) => {
    fireEvent.change(frequency(), { target: { value: step } });
    return frequency().getAttribute("aria-valuetext");
  });
  expect(readings).toEqual(["every 21–30 s", "every 14–20 s", "every 10.5–15 s", "every 8.8–12.5 s", "every 7–10 s", "every 5.3–7.5 s", "every 3.5–5 s"]);
});

test("↺ brings the frequency back to the sound's own cadence, and there is nothing to bring back there", () => {
  render(<Rows initial={{ intervalScale: 2 }} />);
  expect(frequency()).toHaveValue("1");
  expect(restoreFrequency()).toBeEnabled();
  expect(restoreFrequency()).toHaveAccessibleName("Restore default: every 7–10 s");
  fireEvent.click(restoreFrequency());
  expect(frequency()).toHaveValue("4");
  expect(shown("thinking-sound-frequency")).toBe("every 7–10 s");
  expect(restoreFrequency()).toBeDisabled();
  expect(restoreShown(restoreFrequency())).toBe(false);
  expect(frequency()).toHaveFocus();
  // The volume's ↺ is its own: the frequency moved leaves it with nothing to bring back.
  fireEvent.change(frequency(), { target: { value: "6" } });
  expect(restore()).toBeDisabled();
  expect(restoreFrequency()).toBeEnabled();
});

test("Try plays at the frequency set, and another frequency applies to the try that plays", () => {
  render(<Rows initial={{ intervalScale: 1.5 }} />);
  fireEvent.click(tryButton());
  expect(preview.started).toEqual([{ sound: "soft-heartbeat", gainDb: 0, intervalScale: 1.5 }]);
  fireEvent.change(frequency(), { target: { value: "6" } });
  expect(preview.scales).toEqual([0.5]);
  expect(preview.started).toHaveLength(1);
  // Another sound starts it again, at the frequency now set.
  chooseOption("thinking-sound", "deep-heartbeat");
  expect(preview.started.at(-1)).toEqual({ sound: "deep-heartbeat", gainDb: 0, intervalScale: 0.5 });
});

test("the frequency from a list (the catalogue's option): its seven steps most often first, each as the gaps it makes", () => {
  render(<Rows frequencyControl="list" initial={{ intervalScale: 2 }} />);
  expect(screen.queryByRole("slider", { name: "Frequency" })).toBeNull();
  expect(listOptions("thinking-sound-frequency").map((option) => option.label)).toEqual(["every 3.5–5 s", "every 5.3–7.5 s", "every 7–10 s",
    "every 8.8–12.5 s", "every 10.5–15 s", "every 14–20 s", "every 21–30 s"]);
  expect(selectedValue("thinking-sound-frequency")).toBe("2");
  fireEvent.click(tryButton());
  chooseOption("thinking-sound-frequency", "0.75");
  expect(preview.scales).toEqual([0.75]);
  expect(restoreFrequency()).toBeNull();
  // The volume's value keeps a room of its own, then.
  const room = [...volume().closest(".ui-slider")!.querySelectorAll(".ui-slider-value-size")].map((size) => size.getAttribute("data-size"));
  expect(room).toHaveLength(31);
});

test("what plays the try can be another player (the catalogue's silent one)", () => {
  const started: unknown[] = [];
  render(<ThinkingSoundRows t={t} sound="soft-heartbeat" gainDb={0} intervalScale={1} disabled={false} active onChange={() => {}}
    preview={(choice) => { started.push(choice); return { setGain: () => {}, setIntervalScale: () => {}, stop: () => {} }; }} />);
  fireEvent.click(tryButton());
  expect(started).toEqual([{ sound: "soft-heartbeat", gainDb: 0, intervalScale: 1 }]);
  expect(preview.started).toEqual([]);
});
