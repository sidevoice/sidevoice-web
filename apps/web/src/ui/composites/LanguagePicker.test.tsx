import { afterEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Field } from "../primitives/Field";
import { LanguagePicker } from "./LanguagePicker";

afterEach(cleanup);

// Focus goes back to the box a moment after the list closes (Radix's own timing).
const tick = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)));

/* The language list every picker shares: a searchable Select (typed in the box itself), named by its label, found by any
 * name of a language. */

const LONG = [{ value: "", label: "Automatic" }, ...Array.from({ length: 64 }, (_, n) => ({ value: `lang-${n}`, label: `Language ${n}` })),
  { value: "es", label: "Español", lang: "es" }, { value: "de", label: "Deutsch", lang: "de" }];

test("searches a long language list by its name, accents ignored, and chooses from the keyboard", async () => {
  const change = vi.fn();
  render(<Field label="Language"><LanguagePicker id="language" value="" onValueChange={change} options={LONG} /></Field>);
  const box = screen.getByRole("combobox", { name: "Language" });
  expect(box).toHaveValue("Automatic");
  fireEvent.click(box);
  expect(box).toHaveFocus();
  fireEvent.change(box, { target: { value: "espanol" } });
  expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["Español"]);
  fireEvent.keyDown(box, { key: "Enter" });
  expect(change).toHaveBeenCalledWith("es");
  expect(box).toHaveAttribute("aria-expanded", "false");
  await tick();
  expect(box).toHaveFocus();
});

test("finds a language by its English name and by its code too; nothing found, it says what was looked for", () => {
  render(<LanguagePicker id="language" aria-label="Language" value="" onValueChange={() => {}} options={LONG} />);
  const input = screen.getByRole("combobox", { name: "Language" });
  fireEvent.click(input);
  fireEvent.change(input, { target: { value: "spanish" } });
  expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["Español"]);
  fireEvent.change(input, { target: { value: "DE" } });
  expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["Deutsch"]);
  fireEvent.change(input, { target: { value: "klingon" } });
  expect(screen.queryAllByRole("option")).toEqual([]);
  expect(screen.getByText("No language matches “klingon”.")).toBeInTheDocument();
});

test("a language's own name is read in its language; a name in the interface's language is not marked", () => {
  render(<LanguagePicker id="language" aria-label="Language" value="de" onValueChange={() => {}} options={LONG} />);
  // The box: the chosen language in its own name, as it shows and as its field holds it.
  expect(document.getElementById("language")!.closest(".ui-select")!.querySelector("[data-face] [lang]")).toHaveAttribute("lang", "de");
  expect(document.getElementById("language")).toHaveAttribute("lang", "de");
  fireEvent.click(screen.getByRole("combobox", { name: "Language" }));
  expect(screen.getByRole("option", { name: "Español" }).querySelector("[lang]")).toHaveAttribute("lang", "es");
  expect(screen.getByRole("option", { name: "Language 3" }).querySelector("[lang]")).toBeNull();
});

test("the language icon shows only where no visible label names the box", () => {
  const options = [{ value: "", label: "Automatic" }];
  render(<Field label="Language"><LanguagePicker id="labelled" value="" onValueChange={() => {}} options={options} /></Field>);
  expect(document.getElementById("labelled")!.closest(".ui-select")!.querySelector('[data-icon-key="language"]')).toBeNull();
  render(<LanguagePicker id="filter" aria-label="Language" value="" onValueChange={() => {}} options={options} />);
  expect(document.getElementById("filter")!.closest(".ui-select")!.querySelector('[data-icon-key="language"]')).toBeInTheDocument();
});

test("a Field's hint and error reach the box through the composite", () => {
  render(<Field label="Language" hint="What you speak" error="Not available"><LanguagePicker id="language" value="" onValueChange={() => {}} options={LONG} /></Field>);
  const box = screen.getByRole("combobox", { name: "Language" });
  expect(box).toHaveAccessibleDescription(/Not available.*What you speak/);
  expect(box).toHaveAttribute("aria-invalid", "true");
});
