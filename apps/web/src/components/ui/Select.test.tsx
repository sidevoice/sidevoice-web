import { afterEach, expect, test, vi } from "vitest";
import { useState } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Select, type SelectItems } from "./Select";
import { Field } from "./Field";
import { chooseOption, listOptions, selectedValue } from "../../test/select";

afterEach(cleanup);

/* The shared Select: "" a value like any other, options that say more, groups, the keyboard, a label and a field. */

const LANGUAGES: SelectItems = [
  { value: "", label: "Automatic" },
  { label: "Common", options: [{ value: "en", label: "English", description: "The fallback" }, { value: "es", label: "Español" }] },
  { label: "Others", options: [{ value: "de", label: "Deutsch", disabled: true, reason: "No voice for it yet" }, { value: "fr", label: "Français" }] },
];

test("lists its options in their groups, each named by its label and described by its lines, the chosen one checked", () => {
  render(<Select id="lang" aria-label="Language" value="es" options={LANGUAGES} />);
  expect(screen.getByRole("combobox", { name: "Language" })).toHaveTextContent("Español");
  expect(listOptions("lang")).toEqual([
    { value: "", label: "Automatic", detail: "", disabled: false, selected: false },
    { value: "en", label: "English", detail: "The fallback", disabled: false, selected: false },
    { value: "es", label: "Español", detail: "", disabled: false, selected: true },
    { value: "de", label: "Deutsch", detail: "No voice for it yet", disabled: true, selected: false },
    { value: "fr", label: "Français", detail: "", disabled: false, selected: false },
  ]);
  expect(screen.queryByRole("listbox")).toBeNull();
  fireEvent.click(screen.getByRole("combobox"));
  expect(screen.getAllByRole("group").map((group) => group.getAttribute("aria-labelledby") && document.getElementById(group.getAttribute("aria-labelledby")!)?.textContent))
    .toEqual(["Common", "Others"]);
});

test("\"\" is a choice like any other: chosen, it shows; picked, it is what the change says", () => {
  const change = vi.fn();
  render(<Select id="lang" aria-label="Language" value="" onValueChange={change} options={LANGUAGES} />);
  expect(screen.getByRole("combobox")).toHaveTextContent("Automatic");
  expect(listOptions("lang")[0].selected).toBe(true);
  chooseOption("lang", "fr");
  expect(change).toHaveBeenLastCalledWith("fr");
  cleanup();
  render(<Select id="lang" aria-label="Language" value="fr" onValueChange={change} options={LANGUAGES} />);
  chooseOption("lang", "");
  expect(change).toHaveBeenLastCalledWith("");
});

test("a disabled option cannot be picked; with no value of its own, the placeholder shows", () => {
  const change = vi.fn();
  render(<Select id="lang" aria-label="Language" defaultValue="en" onValueChange={change} options={LANGUAGES} />);
  chooseOption("lang", "de");
  expect(change).not.toHaveBeenCalled();
  chooseOption("lang", "es");
  expect(selectedValue("lang")).toBe("es");
  cleanup();
  render(<Select id="family" aria-label="Family" value="" placeholder="Choose a family" options={[{ value: "whisper", label: "Whisper" }]} />);
  expect(screen.getByRole("combobox")).toHaveTextContent("Choose a family");
});

test("the keyboard opens it on the chosen option, moves past disabled ones, and Escape closes only the list", async () => {
  const change = vi.fn();
  const outer = vi.fn();
  window.addEventListener("keydown", outer);
  render(<Select id="lang" aria-label="Language" value="es" onValueChange={change} options={LANGUAGES} />);
  const box = screen.getByRole("combobox");
  // Focus moves once the list is placed, and from option to option, a moment after the key (Radix's own timing).
  const press = async (target: Element, key: string) => {
    fireEvent.keyDown(target, { key });
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  };
  await press(box, "Enter");
  expect(box).toHaveAttribute("aria-expanded", "true");
  expect(document.activeElement).toHaveAttribute("data-value", "es");
  await press(document.activeElement!, "ArrowDown");
  // Deutsch is disabled: the next is Français.
  expect(document.activeElement).toHaveAttribute("data-value", "fr");
  await press(document.activeElement!, "Home");
  expect(document.activeElement).toHaveAttribute("data-value", "");
  await press(document.activeElement!, "Escape");
  expect(box).toHaveAttribute("aria-expanded", "false");
  // What else listens for Escape is told it was taken (a bar, a panel or a dialog it is in stays open).
  expect(outer.mock.calls.at(-1)?.[0].defaultPrevented).toBe(true);
  window.removeEventListener("keydown", outer);
  await press(box, "Enter");
  await press(document.activeElement!, "End");
  await press(document.activeElement!, "Enter");
  expect(change).toHaveBeenLastCalledWith("fr");
});

test("a Field labels it, describes it and marks it invalid; size and disabled reach its box", () => {
  render(<Field label="Speaker" hint="It plays through the system's speaker." error="Not available"><Select id="speaker" size="sm" disabled value="" options={[{ value: "", label: "System default" }]} /></Field>);
  const box = screen.getByLabelText("Speaker");
  expect(box).toBe(document.getElementById("speaker"));
  expect(box).toHaveAccessibleDescription(/Not available.*system's speaker/);
  expect(box).toHaveAttribute("aria-invalid", "true");
  expect(box).toBeDisabled();
  expect(box).toHaveClass("ui-control--sm");
});

test("in a form, a value and the options that hold it, changed together, are not taken back as a choice of nothing", () => {
  // Radix keeps a hidden native select for the form, set to the new value before the new options are drawn in it: it
  // reports "" (no option has the value yet). Taken as a choice, that clears the value it echoes, and whatever sets it
  // again loops (the first-run setup choosing a model of another family while Settings, a form, is drawn behind it).
  const change = vi.fn();
  const kokoro = [{ value: "kokoro-82m-v0.19", label: "kokoro-82m-v0.19" }, { value: "kokoro-82m-v1.0", label: "kokoro-82m-v1.0" }];
  const supertonic = [{ value: "supertonic-3", label: "supertonic-3" }, { value: "supertonic-2", label: "supertonic-2" }];
  const { rerender } = render(<form><Select id="model" aria-label="Model" value="kokoro-82m-v1.0" onValueChange={change} options={kokoro} /></form>);
  rerender(<form><Select id="model" aria-label="Model" value="supertonic-3" onValueChange={change} options={supertonic} /></form>);
  expect(change).not.toHaveBeenCalled();
  expect(selectedValue("model")).toBe("supertonic-3");
  // With "" a choice of its own (Automatic), it is no more picked by it.
  const voices = (ids: string[]) => [{ value: "", label: "Automatic" }, ...ids.map((value) => ({ value, label: value }))];
  rerender(<form><Select id="voice" aria-label="Voice" value="af_heart" onValueChange={change} options={voices(["af_heart"])} /></form>);
  rerender(<form><Select id="voice" aria-label="Voice" value="ef_dora" onValueChange={change} options={voices(["ef_dora", "em_alex"])} /></form>);
  expect(change).not.toHaveBeenCalled();
  chooseOption("voice", "em_alex");
  expect(change).toHaveBeenLastCalledWith("em_alex");
});

/* desktop#464: a headset's double press read Nothing again after another setting changed. Every Settings select is in a form,
 * where Radix keeps a hidden native select that echoes each value back and puts back the first value on a form reset; neither is
 * the person's choice, and neither may reach whatever keeps the value. A pick from the list, and a name typed on the box, are. */
test("in a form, only what the person picks is a choice: not the hidden select's echo, not a reset of the form", async () => {
  const change = vi.fn();
  function Kept() {
    const [value, setValue] = useState("en");
    return <form id="settings"><Select id="lang" aria-label="Language" value={value} onValueChange={(next) => { change(next); setValue(next); }} options={LANGUAGES} /></form>;
  }
  render(<Kept />);
  chooseOption("lang", "fr");
  expect(change.mock.calls).toEqual([["fr"]]);
  expect(selectedValue("lang")).toBe("fr");
  // The hidden select, as Radix dispatches its echo or a person reaches it: a value nobody picked from the list.
  const hidden = document.querySelector<HTMLSelectElement>("#settings select[aria-hidden]")!;
  expect(hidden).toBeTruthy();
  await act(async () => { hidden.value = "es"; hidden.dispatchEvent(new Event("change", { bubbles: true })); });
  await act(async () => { (document.getElementById("settings") as HTMLFormElement).reset(); });
  expect(change.mock.calls).toEqual([["fr"]]);
  expect(selectedValue("lang")).toBe("fr");
  // A name typed on the closed box jumps to its option, as on a native select.
  fireEvent.keyDown(screen.getByRole("combobox"), { key: "e" });
  expect(change.mock.calls.at(-1)).toEqual(["en"]);
});

/* With search: a field on top of the list (an editable combobox), focus staying in it. */

const ZONES: SelectItems = [
  { value: "", label: "Automatic" },
  { label: "Europe", options: [{ value: "Europe/Madrid", label: "Madrid", keywords: ["Spain"] }, { value: "Europe/Paris", label: "Paris", keywords: ["France"] },
    { value: "Europe/Lisbon", label: "Lisbon", disabled: true, reason: "Not in this build" }] },
  { label: "America", options: [{ value: "America/Bogota", label: "Bogotá", keywords: ["Colombia"] }, { value: "America/Lima", label: "Lima", keywords: ["Peru"] }] },
];
const tick = (ms = 0) => act(() => new Promise((resolve) => setTimeout(resolve, ms)));
const field = () => screen.getByRole("combobox", { name: "Search" });
const shownOptions = () => screen.queryAllByRole("option").map((option) => option.getAttribute("data-value"));
const highlighted = () => document.getElementById(field().getAttribute("aria-activedescendant") ?? "")?.getAttribute("data-value");

test("with search: it opens with focus in its field on the chosen option; typing filters by name, value and other words, accents ignored", () => {
  const change = vi.fn();
  render(<Select id="zone" aria-label="Time zone" value="Europe/Paris" onValueChange={change} options={ZONES} searchable />);
  const box = screen.getByRole("combobox", { name: "Time zone" });
  expect(box).toHaveTextContent("Paris");
  fireEvent.click(box);
  expect(box).toHaveAttribute("aria-expanded", "true");
  expect(field()).toHaveFocus();
  expect(field()).toHaveAttribute("aria-autocomplete", "list");
  expect(field()).toHaveAttribute("aria-controls", screen.getByRole("listbox").id);
  expect(shownOptions()).toEqual(["", "Europe/Madrid", "Europe/Paris", "Europe/Lisbon", "America/Bogota", "America/Lima"]);
  expect(highlighted()).toBe("Europe/Paris");
  expect(listOptions("zone").find((option) => option.selected)?.value).toBe("Europe/Paris");
  fireEvent.click(box);
  fireEvent.change(field(), { target: { value: "bogota" } });
  expect(shownOptions()).toEqual(["America/Bogota"]);
  // A group with nothing left in it goes with its options; one with some keeps its label.
  expect(screen.getAllByRole("group").map((group) => document.getElementById(group.getAttribute("aria-labelledby")!)?.textContent)).toEqual(["America"]);
  fireEvent.change(field(), { target: { value: "spain" } });
  expect(shownOptions()).toEqual(["Europe/Madrid"]);
  fireEvent.change(field(), { target: { value: "europe/" } });
  expect(shownOptions()).toEqual(["Europe/Madrid", "Europe/Paris", "Europe/Lisbon"]);
  // The first that can be chosen is highlighted, and Enter picks it.
  expect(highlighted()).toBe("Europe/Madrid");
  fireEvent.keyDown(field(), { key: "Enter" });
  expect(change).toHaveBeenLastCalledWith("Europe/Madrid");
  expect(box).toHaveAttribute("aria-expanded", "false");
});

test("with search: arrows move past disabled options and wrap; a press picks, and a disabled option is not picked", async () => {
  const change = vi.fn();
  render(<Select id="zone" aria-label="Time zone" value="Europe/Paris" onValueChange={change} options={ZONES} searchable />);
  const box = screen.getByRole("combobox", { name: "Time zone" });
  fireEvent.keyDown(box, { key: "ArrowDown" });
  expect(field()).toHaveFocus();
  fireEvent.keyDown(field(), { key: "ArrowDown" });
  // Lisbon is disabled: the next is Bogotá.
  expect(highlighted()).toBe("America/Bogota");
  fireEvent.keyDown(field(), { key: "ArrowDown" });
  fireEvent.keyDown(field(), { key: "ArrowDown" });
  expect(highlighted()).toBe("");
  fireEvent.keyDown(field(), { key: "ArrowUp" });
  expect(highlighted()).toBe("America/Lima");
  fireEvent.click(screen.getByRole("option", { name: "Lisbon" }));
  expect(change).not.toHaveBeenCalled();
  expect(screen.getByRole("option", { name: "Lisbon" })).toHaveAccessibleDescription("Not in this build");
  fireEvent.click(screen.getByRole("option", { name: "Lima" }));
  expect(change).toHaveBeenLastCalledWith("America/Lima");
  expect(screen.queryByRole("listbox")).toBeNull();
  await tick();
  expect(box).toHaveFocus();
});

test("with search: Escape clears the search first, then closes the list and only the list; Tab leaves it with nothing picked", async () => {
  const change = vi.fn();
  const outer = vi.fn();
  window.addEventListener("keydown", outer);
  render(<Select id="zone" aria-label="Time zone" value="" onValueChange={change} options={ZONES} searchable />);
  const box = screen.getByRole("combobox", { name: "Time zone" });
  fireEvent.click(box);
  fireEvent.change(field(), { target: { value: "lim" } });
  fireEvent.keyDown(field(), { key: "Escape" });
  expect(box).toHaveAttribute("aria-expanded", "true");
  expect(field()).toHaveValue("");
  expect(shownOptions()).toHaveLength(6);
  fireEvent.keyDown(field(), { key: "Escape" });
  expect(box).toHaveAttribute("aria-expanded", "false");
  // What else listens for Escape is told it was taken (a dialog it is in stays open).
  expect(outer.mock.calls.at(-1)?.[0].defaultPrevented).toBe(true);
  window.removeEventListener("keydown", outer);
  fireEvent.click(box);
  fireEvent.keyDown(field(), { key: "ArrowDown" });
  fireEvent.keyDown(field(), { key: "Tab" });
  expect(box).toHaveAttribute("aria-expanded", "false");
  expect(change).not.toHaveBeenCalled();
});

test("with search: a letter typed on the closed box opens the list searching for it", () => {
  render(<Select id="zone" aria-label="Time zone" value="" options={ZONES} searchable />);
  fireEvent.keyDown(screen.getByRole("combobox", { name: "Time zone" }), { key: "m" });
  expect(field()).toHaveValue("m");
  expect(field()).toHaveFocus();
  expect(shownOptions()).toEqual(["", "Europe/Madrid", "America/Bogota", "America/Lima"]);
});

test("with search: how many match is said once typing pauses; with none, the list says what was looked for", async () => {
  render(<Select id="zone" aria-label="Time zone" value="" options={ZONES} searchable searchLabel="Search zones" noMatch={(query) => `No zone like ${query}`} />);
  fireEvent.click(screen.getByRole("combobox", { name: "Time zone" }));
  const input = screen.getByRole("combobox", { name: "Search zones" });
  const status = screen.getByRole("status");
  expect(status).toHaveTextContent("");
  fireEvent.change(input, { target: { value: "a" } });
  expect(status).toHaveTextContent("");
  await tick(550);
  expect(status).toHaveTextContent("5 results");
  fireEvent.change(input, { target: { value: "madrid" } });
  await tick(550);
  expect(status).toHaveTextContent("1 result");
  fireEvent.change(input, { target: { value: "oslo" } });
  expect(screen.queryByRole("listbox")).toBeNull();
  expect(screen.getByText("No zone like oslo")).toBeInTheDocument();
  await tick(550);
  expect(status).toHaveTextContent("No zone like oslo");
});

test("every row keeps its check in the last place, a badge just before it, with search or without", () => {
  const options: SelectItems = [{ value: "a", label: "A", badge: <span>New</span> }, { value: "b", label: "B" }];
  for (const searchable of [false, true]) {
    render(<Select id="rows" aria-label="Rows" value="a" options={options} searchable={searchable} />);
    fireEvent.click(screen.getByRole("combobox", { name: "Rows" }));
    for (const option of screen.getAllByRole("option")) {
      const parts = [...option.children].map((part) => part.className);
      expect(parts.at(-1)).toBe("ui-select-item-check");
      if (option.getAttribute("data-value") === "a") expect(parts.at(-2)).toBe("ui-select-item-badge");
    }
    cleanup();
  }
});

test("a pick crossfades the box's value: the old one fades out, hidden from assistive tech, and goes once it has", () => {
  const played: { node: Element; finish: () => void }[] = [];
  const animate = vi.fn(function (this: Element) {
    const animation = { onfinish: null as null | (() => void), oncancel: null as null | (() => void) };
    played.push({ node: this, finish: () => animation.onfinish?.() });
    return animation;
  });
  Object.defineProperty(Element.prototype, "animate", { configurable: true, value: animate });
  try {
    for (const searchable of [false, true]) {
      render(<Select id="lang" aria-label="Language" defaultValue="en" options={[{ value: "en", label: "English" }, { value: "fr", label: "Français" }]} searchable={searchable} />);
      chooseOption("lang", "fr");
      const box = screen.getByRole("combobox", { name: "Language" });
      const ghost = box.querySelector(".ui-select-ghost")!;
      expect(ghost).toHaveAttribute("aria-hidden", "true");
      expect(ghost).toHaveTextContent("English");
      expect(box.querySelector("[data-face]")).toHaveTextContent("Français");
      expect(played.map((animation) => animation.node.textContent)).toEqual(["English", "Français"]);
      played[0].finish();
      expect(ghost).toBeEmptyDOMElement();
      played.length = 0;
      cleanup();
    }
  } finally {
    delete (Element.prototype as { animate?: unknown }).animate;
  }
});

test("with search: the keys typed in it stay its own (a list it is drawn inside of gets none), but Escape goes on", () => {
  const outer = vi.fn();
  render(<div onKeyDown={(event) => outer(event.key)}><Select id="zone" aria-label="Time zone" value="" options={ZONES} searchable /></div>);
  // Enter on the closed box opens it, and goes no further (a list around it would pick with it).
  fireEvent.keyDown(screen.getByRole("combobox", { name: "Time zone" }), { key: "Enter" });
  expect(field()).toHaveFocus();
  expect(outer).not.toHaveBeenCalled();
  for (const key of ["Home", "End", "n", "ArrowDown", "Enter"]) fireEvent.keyDown(field(), { key, ctrlKey: key === "n" });
  expect(outer).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("combobox", { name: "Time zone" }));
  fireEvent.keyDown(field(), { key: "Escape" });
  expect(outer.mock.calls).toEqual([["Escape"]]);
});

test("with search: the list keeps the height it opened with, taken once it is drawn, and an option it already has is no change", () => {
  const height = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(240);
  try {
    const change = vi.fn();
    render(<Select id="zone" aria-label="Time zone" value="Europe/Paris" onValueChange={change} options={ZONES} searchable />);
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Time zone" }), { key: "p" });
    expect(screen.getByRole("dialog")).toHaveStyle({ height: "240px" });
    // The search the key started went in after the height was taken.
    expect(field()).toHaveValue("p");
    fireEvent.click(screen.getByRole("option", { name: "Paris" }));
    expect(change).not.toHaveBeenCalled();
    expect(screen.queryByRole("listbox")).toBeNull();
  } finally {
    height.mockRestore();
  }
});

test("with search: named by its field's label, the list is named by it too", () => {
  render(<Field label="Time zone" hint="Where you are"><Select id="zone" value="" options={ZONES} searchable /></Field>);
  const box = screen.getByRole("combobox", { name: "Time zone" });
  expect(box).toHaveAccessibleDescription("Where you are");
  fireEvent.click(box);
  expect(screen.getByRole("listbox")).toHaveAccessibleName("Time zone");
  expect(screen.getByRole("dialog")).toHaveAccessibleName("Time zone");
});
