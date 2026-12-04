import { useState } from "react";
import { expect, test, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { Radio, RadioGroup } from "./RadioGroup";
import { ChoiceCard } from "./Card";

/* RadioGroup: one choice of a few (WAI-ARIA radio group). One stop for Tab, on the chosen item; the arrows move and choose,
 * round the ends, Home and End, past what is disabled; a key does what a press does. Items: Radio rows or ChoiceCards. */

type Level = "all" | "warn" | "error" | "debug";

function Levels({ initial, disabled = [] as Level[], groupDisabled = false, onChange = (_: Level) => {} }: { initial?: Level; disabled?: Level[]; groupDisabled?: boolean; onChange?(value: Level): void }) {
  const [value, setValue] = useState<Level | undefined>(initial);
  return <RadioGroup label="Level" value={value} disabled={groupDisabled} onValueChange={(next) => { setValue(next); onChange(next); }}>
    <Radio value="all" description="Every line" disabled={disabled.includes("all")}>All</Radio>
    <Radio value="warn" disabled={disabled.includes("warn")}>Warnings</Radio>
    <Radio value="error" disabled={disabled.includes("error")}>Errors</Radio>
    <Radio value="debug" disabled={disabled.includes("debug")}>Debug</Radio>
  </RadioGroup>;
}

const radio = (name: string) => screen.getByRole("radio", { name });
const tabStops = () => screen.getAllByRole("radio").filter((item) => item.tabIndex === 0).map((item) => item.textContent);
const key = (name: string) => fireEvent.keyDown(document.activeElement!, { key: name });

test("a named radio group of radio rows: each named by its label, described by its line; the chosen one checked", () => {
  render(<Levels initial="warn" />);
  expect(screen.getByRole("radiogroup", { name: "Level" })).toHaveClass("ui-radio-group");
  const all = radio("All");
  expect(all).toHaveAccessibleDescription("Every line");
  expect(all).toHaveAttribute("type", "button");
  expect(all).not.toBeChecked();
  expect(radio("Warnings")).toBeChecked();
  expect(radio("Warnings")).toHaveAttribute("data-selected");
  expect(radio("Warnings")).not.toHaveAccessibleDescription();
});

test("a press chooses; pressing the chosen one again says nothing", () => {
  const changed = vi.fn();
  render(<Levels initial="all" onChange={changed} />);
  fireEvent.click(radio("Errors"));
  expect(radio("Errors")).toBeChecked();
  expect(radio("All")).not.toBeChecked();
  expect(changed).toHaveBeenCalledWith("error");
  fireEvent.click(radio("Errors"));
  expect(changed).toHaveBeenCalledTimes(1);
});

test("one stop for Tab: the chosen item; with none chosen, the first that can be chosen", () => {
  const { unmount } = render(<Levels initial="error" />);
  expect(tabStops()).toEqual(["Errors"]);
  unmount();
  render(<Levels disabled={["all"]} />);
  expect(tabStops()).toEqual(["Warnings"]);
  expect(radio("All")).toHaveAttribute("tabindex", "-1");
});

test("the arrows move to the next or previous item and choose it, round the ends; Home and End to the ends", () => {
  render(<Levels initial="all" />);
  radio("All").focus();
  key("ArrowDown");
  expect(radio("Warnings")).toHaveFocus();
  expect(radio("Warnings")).toBeChecked();
  expect(tabStops()).toEqual(["Warnings"]);
  key("ArrowRight");
  expect(radio("Errors")).toBeChecked();
  key("ArrowUp");
  key("ArrowLeft");
  expect(radio("All")).toHaveFocus();
  expect(radio("All")).toBeChecked();
  key("ArrowUp");
  expect(radio("Debug")).toHaveFocus();
  expect(radio("Debug")).toBeChecked();
  key("ArrowDown");
  expect(radio("All")).toBeChecked();
  key("End");
  expect(radio("Debug")).toBeChecked();
  key("Home");
  expect(radio("All")).toBeChecked();
});

test("the arrows pass over what is disabled; other keys are left alone", () => {
  render(<Levels initial="all" disabled={["warn", "debug"]} />);
  radio("All").focus();
  key("ArrowDown");
  expect(radio("Errors")).toHaveFocus();
  key("ArrowDown");
  expect(radio("All")).toHaveFocus();
  key("End");
  expect(radio("Errors")).toBeChecked();
  const typed = fireEvent.keyDown(radio("Errors"), { key: "a" });
  expect(typed).toBe(true);
});

test("the whole group disabled: every item, none a stop for Tab", () => {
  render(<Levels initial="warn" groupDisabled />);
  expect(screen.getByRole("radiogroup")).toHaveAttribute("aria-disabled", "true");
  for (const item of screen.getAllByRole("radio")) expect(item).toBeDisabled();
  expect(tabStops()).toEqual([]);
});

test("a modified arrow is left to the browser (Alt+Left goes back), and so are keys typed in a field inside the group", () => {
  render(<RadioGroup label="Voice" value="a" onValueChange={() => {}}>
    <Radio value="a">A</Radio>
    <Radio value="b">B</Radio>
    <input aria-label="Other" />
  </RadioGroup>);
  radio("A").focus();
  for (const modifier of [{ altKey: true }, { ctrlKey: true }, { metaKey: true }]) {
    expect(fireEvent.keyDown(radio("A"), { key: "ArrowDown", ...modifier })).toBe(true);
    expect(radio("A")).toHaveFocus();
  }
  const field = screen.getByRole("textbox", { name: "Other" });
  field.focus();
  expect(fireEvent.keyDown(field, { key: "ArrowLeft" })).toBe(true);
  expect(field).toHaveFocus();
  expect(radio("A")).toBeChecked();
});

test("named by what names it", () => {
  render(<><span id="level-title">Level</span><RadioGroup aria-labelledby="level-title" value="a"><Radio value="a">A</Radio></RadioGroup></>);
  expect(screen.getByRole("radiogroup", { name: "Level" })).toBeInTheDocument();
});

test("ChoiceCards given a value take their choice from the group, its keys and its disabled", () => {
  function Style({ disabled = false }) {
    const [format, setFormat] = useState("card");
    return <RadioGroup label="Style" value={format} onValueChange={setFormat} disabled={disabled} className="floating-card-choices">
      <ChoiceCard value="card">Card</ChoiceCard>
      <ChoiceCard value="pip">Picture</ChoiceCard>
      <ChoiceCard value="avatar" compact count={3}>Avatar</ChoiceCard>
    </RadioGroup>;
  }
  const { unmount } = render(<Style />);
  expect(screen.getByRole("radiogroup", { name: "Style" })).toHaveClass("ui-radio-group", "floating-card-choices");
  expect(radio("Card")).toBeChecked();
  expect(radio("Card")).toHaveAttribute("data-selected");
  expect(tabStops()).toEqual(["Card"]);
  fireEvent.click(radio("Picture"));
  expect(radio("Picture")).toBeChecked();
  expect(radio("Card")).not.toBeChecked();
  radio("Picture").focus();
  key("ArrowDown");
  expect(radio("Avatar 3")).toBeChecked();
  unmount();
  render(<Style disabled />);
  for (const item of screen.getAllByRole("radio")) expect(item).toBeDisabled();
});

test("a disabled group disables ChoiceCards that keep their own choice too", () => {
  render(<RadioGroup label="Corner" disabled><ChoiceCard selected onSelect={() => {}}>Top right</ChoiceCard></RadioGroup>);
  expect(radio("Top right")).toBeDisabled();
});

test("ChoiceCards that keep their own selected and onSelect: the group gives them its keys and its Tab stop", () => {
  const chosen = vi.fn();
  render(<RadioGroup label="Where Sidevoice runs">
    <ChoiceCard selected={false} onSelect={() => chosen("agents")}>This computer</ChoiceCard>
    <ChoiceCard selected onSelect={() => chosen("remote")}>Another machine</ChoiceCard>
  </RadioGroup>);
  expect(tabStops()).toEqual(["Another machine"]);
  radio("Another machine").focus();
  key("ArrowDown");
  expect(radio("This computer")).toHaveFocus();
  expect(chosen).toHaveBeenCalledWith("agents");
});

test("a group inside it keeps its own items: the arrows never cross into it", () => {
  render(<RadioGroup label="Outer" value="a" onValueChange={() => {}}>
    <Radio value="a">A</Radio>
    <Radio value="b">B</Radio>
    <RadioGroup label="Inner" value="x" onValueChange={() => {}}><Radio value="x">X</Radio><Radio value="y">Y</Radio></RadioGroup>
  </RadioGroup>);
  radio("B").focus();
  fireEvent.keyDown(radio("B"), { key: "ArrowDown" });
  expect(radio("A")).toHaveFocus();
  expect(radio("X")).toHaveAttribute("tabindex", "0");
  expect(radio("Y")).toHaveAttribute("tabindex", "-1");
});
