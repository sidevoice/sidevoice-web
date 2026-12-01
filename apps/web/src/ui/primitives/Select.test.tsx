import { afterEach, expect, test, vi } from "vitest";
import { useState } from "react";
import { act, cleanup, createEvent, fireEvent, render, screen } from "@testing-library/react";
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

/* With search: the box is the field the search is typed in (an editable combobox), focus staying in it. */

const ZONES: SelectItems = [
  { value: "", label: "Automatic" },
  { label: "Europe", options: [{ value: "Europe/Madrid", label: "Madrid", keywords: ["Spain"] }, { value: "Europe/Paris", label: "Paris", keywords: ["France"] },
    { value: "Europe/Lisbon", label: "Lisbon", disabled: true, reason: "Not in this build" }] },
  { label: "America", options: [{ value: "America/Bogota", label: "Bogotá", keywords: ["Colombia"] }, { value: "America/Lima", label: "Lima", keywords: ["Peru"] }] },
];
const tick = (ms = 0) => act(() => new Promise((resolve) => setTimeout(resolve, ms)));
const zone = () => screen.getByRole("combobox", { name: "Time zone" });
const shownOptions = () => screen.queryAllByRole("option").map((option) => option.getAttribute("data-value"));
const highlighted = () => document.getElementById(zone().getAttribute("aria-activedescendant") ?? "")?.getAttribute("data-value");
const boxOf = (field: HTMLElement) => field.closest(".ui-select")!;

test("with search: the box is the field; closed it holds the chosen name, open it is emptied for a search on the chosen option", () => {
  render(<Select id="zone" aria-label="Time zone" value="Europe/Paris" options={ZONES} searchable />);
  const field = zone();
  expect(field.tagName).toBe("INPUT");
  expect(field).toBe(document.getElementById("zone"));
  // Closed: the chosen name, which a screen reader reads as its value; what shows is the face, hidden from assistive tech.
  expect(field).toHaveValue("Paris");
  expect(field).toHaveAttribute("aria-expanded", "false");
  expect(field).toHaveAttribute("aria-autocomplete", "list");
  expect(boxOf(field).querySelector(".ui-select-face")).toHaveAttribute("aria-hidden", "true");
  expect(boxOf(field).querySelector("[data-face]")).toHaveTextContent("Paris");
  // No field of its own in the list: the options alone.
  fireEvent.click(field);
  expect(field).toHaveAttribute("aria-expanded", "true");
  expect(field).toHaveFocus();
  expect(field).toHaveValue("");
  expect(screen.getAllByRole("combobox")).toEqual([field]);
  expect(document.querySelector(".ui-select-popover input")).toBeNull();
  expect(field).toHaveAttribute("aria-controls", screen.getByRole("listbox").id);
  expect(shownOptions()).toEqual(["", "Europe/Madrid", "Europe/Paris", "Europe/Lisbon", "America/Bogota", "America/Lima"]);
  expect(highlighted()).toBe("Europe/Paris");
  // A press on the field again keeps it open (it is where the caret goes); one on the chevron closes it.
  fireEvent.click(field);
  expect(field).toHaveAttribute("aria-expanded", "true");
  fireEvent.click(boxOf(field).querySelector(".ui-select-chevron")!);
  expect(field).toHaveAttribute("aria-expanded", "false");
  expect(field).toHaveValue("Paris");
  expect(listOptions("zone").find((option) => option.selected)?.value).toBe("Europe/Paris");
});

test("with search: typing filters by name, value and other words, accents ignored; the label gives way to what is typed", () => {
  const change = vi.fn();
  render(<Select id="zone" aria-label="Time zone" value="Europe/Paris" onValueChange={change} options={ZONES} searchable />);
  const field = zone();
  fireEvent.click(field);
  const where = boxOf(field).querySelector(".ui-select-field")!;
  expect(where).not.toHaveAttribute("data-typing");
  fireEvent.change(field, { target: { value: "bogota" } });
  expect(where).toHaveAttribute("data-typing");
  expect(shownOptions()).toEqual(["America/Bogota"]);
  // A group with nothing left in it goes with its options; one with some keeps its label.
  expect(screen.getAllByRole("group").map((group) => document.getElementById(group.getAttribute("aria-labelledby")!)?.textContent)).toEqual(["America"]);
  fireEvent.change(field, { target: { value: "spain" } });
  expect(shownOptions()).toEqual(["Europe/Madrid"]);
  fireEvent.change(field, { target: { value: "europe/" } });
  expect(shownOptions()).toEqual(["Europe/Madrid", "Europe/Paris", "Europe/Lisbon"]);
  // The first that can be chosen is highlighted, and Enter picks it.
  expect(highlighted()).toBe("Europe/Madrid");
  fireEvent.keyDown(field, { key: "Enter" });
  expect(change).toHaveBeenLastCalledWith("Europe/Madrid");
  expect(field).toHaveAttribute("aria-expanded", "false");
  expect(where).not.toHaveAttribute("data-typing");
});

test("with search: arrows move past disabled options and wrap; a press picks, and a disabled option is not picked", async () => {
  const change = vi.fn();
  render(<Select id="zone" aria-label="Time zone" value="Europe/Paris" onValueChange={change} options={ZONES} searchable />);
  const field = zone();
  field.focus();
  fireEvent.keyDown(field, { key: "ArrowDown" });
  expect(field).toHaveAttribute("aria-expanded", "true");
  expect(field).toHaveFocus();
  fireEvent.keyDown(field, { key: "ArrowDown" });
  // Lisbon is disabled: the next is Bogotá.
  expect(highlighted()).toBe("America/Bogota");
  fireEvent.keyDown(field, { key: "ArrowDown" });
  fireEvent.keyDown(field, { key: "ArrowDown" });
  expect(highlighted()).toBe("");
  fireEvent.keyDown(field, { key: "ArrowUp" });
  expect(highlighted()).toBe("America/Lima");
  fireEvent.click(screen.getByRole("option", { name: "Lisbon" }));
  expect(change).not.toHaveBeenCalled();
  expect(screen.getByRole("option", { name: "Lisbon" })).toHaveAccessibleDescription("Not in this build");
  fireEvent.click(screen.getByRole("option", { name: "Lima" }));
  expect(change).toHaveBeenLastCalledWith("America/Lima");
  expect(screen.queryByRole("listbox")).toBeNull();
  await tick();
  expect(field).toHaveFocus();
});

test("with search: Escape takes back what was typed first, then closes the list and only the list; Tab leaves it with nothing picked", async () => {
  const change = vi.fn();
  const outer = vi.fn();
  window.addEventListener("keydown", outer);
  render(<Select id="zone" aria-label="Time zone" value="Europe/Madrid" onValueChange={change} options={ZONES} searchable />);
  const field = zone();
  fireEvent.click(field);
  fireEvent.change(field, { target: { value: "lim" } });
  expect(highlighted()).toBe("America/Lima");
  fireEvent.keyDown(field, { key: "Escape" });
  expect(field).toHaveAttribute("aria-expanded", "true");
  expect(field).toHaveValue("");
  expect(boxOf(field).querySelector(".ui-select-field")).not.toHaveAttribute("data-typing");
  expect(shownOptions()).toHaveLength(6);
  expect(highlighted()).toBe("Europe/Madrid");
  expect(outer.mock.calls.at(-1)?.[0].defaultPrevented).toBe(true);
  fireEvent.keyDown(field, { key: "Escape" });
  expect(field).toHaveAttribute("aria-expanded", "false");
  expect(field).toHaveValue("Madrid");
  // What else listens for Escape is told it was taken (a dialog it is in stays open).
  expect(outer.mock.calls.at(-1)?.[0].defaultPrevented).toBe(true);
  window.removeEventListener("keydown", outer);
  fireEvent.click(field);
  fireEvent.change(field, { target: { value: "par" } });
  fireEvent.keyDown(field, { key: "Tab" });
  expect(field).toHaveAttribute("aria-expanded", "false");
  expect(field).toHaveValue("Madrid");
  expect(change).not.toHaveBeenCalled();
});

test("with search: what is typed in the closed box opens the list searching for it; its keys open it, Space and Enter too", () => {
  render(<form onSubmit={() => { throw new Error("sent"); }}><Select id="zone" aria-label="Time zone" value="Europe/Madrid" options={ZONES} searchable /></form>);
  const field = zone();
  field.focus();
  // Focused while closed, its name is selected whole: what is typed replaces it.
  expect([field as HTMLInputElement].map((node) => [node.selectionStart, node.selectionEnd])).toEqual([[0, "Madrid".length]]);
  fireEvent.change(field, { target: { value: "m" } });
  expect(field).toHaveAttribute("aria-expanded", "true");
  expect(field).toHaveValue("m");
  expect(field).toHaveFocus();
  expect(shownOptions()).toEqual(["", "Europe/Madrid", "America/Bogota", "America/Lima"]);
  fireEvent.keyDown(field, { key: "Escape" });
  fireEvent.keyDown(field, { key: "Escape" });
  expect(field).toHaveAttribute("aria-expanded", "false");
  // Typed after the name (nothing selected), what follows the name is the search.
  fireEvent.change(field, { target: { value: "Madridli" } });
  expect(field).toHaveValue("li");
  fireEvent.keyDown(field, { key: "Escape" });
  fireEvent.keyDown(field, { key: "Escape" });
  for (const key of [" ", "Enter", "ArrowUp", "Backspace"]) {
    const event = createEvent.keyDown(field, { key });
    fireEvent(field, event);
    expect(event.defaultPrevented).toBe(true);
    expect(field).toHaveAttribute("aria-expanded", "true");
    expect(field).toHaveValue("");
    fireEvent.keyDown(field, { key: "Escape" });
  }
});

test("with search: how many match is said once typing pauses; with none, the list says what was looked for", async () => {
  render(<Select id="zone" aria-label="Time zone" value="" options={ZONES} searchable noMatch={(query) => `No zone like ${query}`} />);
  const field = zone();
  // The live region is the box's, there before anything is said.
  const status = screen.getByRole("status");
  expect(boxOf(field)).toContainElement(status);
  fireEvent.click(field);
  expect(status).toHaveTextContent("");
  fireEvent.change(field, { target: { value: "a" } });
  expect(status).toHaveTextContent("");
  await tick(550);
  expect(status).toHaveTextContent("5 results");
  fireEvent.change(field, { target: { value: "madrid" } });
  await tick(550);
  expect(status).toHaveTextContent("1 result");
  fireEvent.change(field, { target: { value: "oslo" } });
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
      const box = screen.getByRole("combobox", { name: "Language" }).closest(".ui-select")!;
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

test("with search: the keys typed in it stay its own (a list it is drawn inside of gets none), but Escape and Tab go on", () => {
  const outer = vi.fn();
  render(<div onKeyDown={(event) => outer(event.key)}><Select id="zone" aria-label="Time zone" value="" options={ZONES} searchable /></div>);
  // Enter on the closed box opens it, and goes no further (a list around it would pick with it).
  fireEvent.keyDown(zone(), { key: "Enter" });
  expect(zone()).toHaveAttribute("aria-expanded", "true");
  expect(outer).not.toHaveBeenCalled();
  for (const key of ["Home", "End", "n", "ArrowDown", "Enter"]) fireEvent.keyDown(zone(), { key, ctrlKey: key === "n" });
  expect(outer).not.toHaveBeenCalled();
  fireEvent.click(zone());
  fireEvent.keyDown(zone(), { key: "Escape" });
  expect(outer.mock.calls).toEqual([["Escape"]]);
  fireEvent.click(zone());
  fireEvent.keyDown(zone(), { key: "Tab" });
  expect(outer.mock.calls).toEqual([["Escape"], ["Tab"]]);
});

test("with search: opened by typing, the list is measured with all its options before the search goes in", () => {
  // As tall as the options drawn in it.
  const measured = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
    return this.classList.contains("ui-select-popover") ? this.querySelectorAll("[role=option]").length * 40 : 0;
  });
  try {
    render(<Select id="zone" aria-label="Time zone" value="" options={ZONES} searchable />);
    fireEvent.change(zone(), { target: { value: "lim" } });
    expect(zone()).toHaveValue("lim");
    expect(shownOptions()).toEqual(["America/Lima"]);
    expect(document.querySelector<HTMLElement>(".ui-select-popover")!.style.getPropertyValue("--ui-select-kept")).toBe("240px");
  } finally {
    measured.mockRestore();
  }
});

test("with search: while open the list keeps the tallest it has been, and an option it already has is no change", () => {
  let height = 240;
  const measured = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(() => height);
  try {
    const change = vi.fn();
    render(<Select id="zone" aria-label="Time zone" value="Europe/Paris" onValueChange={change} options={ZONES} searchable />);
    const field = zone();
    fireEvent.change(field, { target: { value: "p" } });
    const list = document.querySelector<HTMLElement>(".ui-select-popover")!;
    expect(list.style.getPropertyValue("--ui-select-kept")).toBe("240px");
    // Fewer match: it does not shrink. More: it grows.
    height = 80;
    fireEvent.change(field, { target: { value: "pa" } });
    expect(list.style.getPropertyValue("--ui-select-kept")).toBe("240px");
    height = 300;
    fireEvent.change(field, { target: { value: "" } });
    expect(list.style.getPropertyValue("--ui-select-kept")).toBe("300px");
    fireEvent.click(screen.getByRole("option", { name: "Paris" }));
    expect(change).not.toHaveBeenCalled();
    expect(screen.queryByRole("listbox")).toBeNull();
  } finally {
    measured.mockRestore();
  }
});

test("with search: named by its field's label, the list is named by it too, and is no dialog", () => {
  render(<Field label="Time zone" hint="Where you are" error="Choose one"><Select id="zone" value="" placeholder="Choose a zone" options={ZONES.slice(1)} searchable /></Field>);
  const field = zone();
  expect(field).toHaveAccessibleDescription(/Choose one.*Where you are/);
  expect(field).toHaveAttribute("aria-invalid", "true");
  expect(boxOf(field)).toHaveAttribute("data-invalid");
  // Nothing chosen: the placeholder shows, and the field says it to a screen reader.
  expect(boxOf(field).querySelector(".ui-select-placeholder")).toHaveTextContent("Choose a zone");
  expect(field).toHaveAttribute("placeholder", "Choose a zone");
  fireEvent.click(field);
  expect(screen.getByRole("listbox")).toHaveAccessibleName("Time zone");
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("with search: disabled, the box neither opens nor takes focus from a press", () => {
  render(<Select id="zone" aria-label="Time zone" value="Europe/Paris" options={ZONES} searchable disabled />);
  const field = zone();
  expect(field).toBeDisabled();
  expect(boxOf(field)).toHaveAttribute("data-disabled");
  const chevron = boxOf(field).querySelector(".ui-select-chevron")!;
  expect(fireEvent.mouseDown(chevron)).toBe(true);
  expect(field).not.toHaveFocus();
  fireEvent.click(chevron);
  fireEvent.click(field);
  expect(field).toHaveAttribute("aria-expanded", "false");
});

test("with search: a press on the box but its field keeps focus in the field", () => {
  render(<Select id="zone" aria-label="Time zone" value="Europe/Paris" options={ZONES} searchable />);
  const chevron = boxOf(zone()).querySelector(".ui-select-chevron")!;
  // Its default (focus to nothing) is prevented, and focus goes to the field.
  expect(fireEvent.mouseDown(chevron)).toBe(false);
  expect(zone()).toHaveFocus();
});

test("with search, on a touch screen: a pick or a press on the box closing it moves focus to the box, so the keyboard goes", () => {
  const touch = vi.spyOn(window, "matchMedia").mockImplementation((query: string) => ({ matches: query === "(pointer: coarse)", media: query } as MediaQueryList));
  try {
    const change = vi.fn();
    render(<Select id="zone" aria-label="Time zone" value="Europe/Paris" onValueChange={change} options={ZONES} searchable />);
    const field = zone();
    const box = boxOf(field) as HTMLElement;
    field.focus();
    // No selection on a touch screen (it would show its handles).
    expect([(field as HTMLInputElement).selectionStart, (field as HTMLInputElement).selectionEnd]).not.toEqual([0, "Paris".length]);
    fireEvent.click(field);
    fireEvent.click(screen.getByRole("option", { name: "Lima" }));
    expect(change).toHaveBeenLastCalledWith("America/Lima");
    expect(box).toHaveFocus();
    // A key typed on the box is the field's; its own keys open the list.
    fireEvent.keyDown(box, { key: "ArrowDown" });
    expect(field).toHaveFocus();
    expect(field).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(box.querySelector(".ui-select-chevron")!);
    expect(field).toHaveAttribute("aria-expanded", "false");
    expect(box).toHaveFocus();
  } finally {
    touch.mockRestore();
  }
});

test("with search: a language's own name is read in it, in the list and in the closed field", () => {
  const options = [{ value: "de", label: "Deutsch", lang: "de" }, { value: "en", label: "English" }];
  render(<Select id="lang" aria-label="Language" value="de" options={options} searchable />);
  const field = screen.getByRole("combobox", { name: "Language" });
  expect(field).toHaveAttribute("lang", "de");
  fireEvent.click(field);
  expect(screen.getByRole("option", { name: "Deutsch" }).querySelector("[lang]")).toHaveAttribute("lang", "de");
  expect(screen.getByRole("option", { name: "English" }).querySelector("[lang]")).toBeNull();
});
