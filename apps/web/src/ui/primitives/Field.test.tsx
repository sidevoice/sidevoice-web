import { afterEach, expect, test } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Field } from "./Field";
import { Input } from "./Input";

/* A field's error (V8 closed on C): with nothing raw about it, the sentence as text under the control; with Details, a compact
 * danger inline Alert there, its Details' toggle after the sentence and their panel under it, and no × (operator, 2026-12-03:
 * it goes once the field is corrected). Either way the control is invalid and described by the sentence alone. */

afterEach(cleanup);

const keyField = (props: Partial<Parameters<typeof Field>[0]> = {}) => (
  <Field label="API key" error="The provider didn't accept the key." errorDetails="401 invalid_api_key" hint="Kept in this browser." {...props}>
    <Input defaultValue="sk-" />
  </Field>
);

test("without Details: the sentence as text under the control, before the hint, describing it; no box and no ×", () => {
  render(keyField({ errorDetails: undefined }));
  const input = screen.getByLabelText("API key");
  expect(input).toHaveAttribute("aria-invalid", "true");
  const [errorId, hintId] = input.getAttribute("aria-describedby")!.split(" ");
  const error = document.getElementById(errorId)!;
  expect(error).toHaveClass("ui-field-error");
  expect(error).toHaveTextContent(/^The provider didn't accept the key\.$/);
  expect(error.querySelector("svg")).not.toBeNull();
  expect(document.getElementById(hintId)).toHaveTextContent("Kept in this browser.");
  // Not read out on its own: the control it describes is where focus goes.
  expect(error).not.toHaveAttribute("role");
  expect(document.querySelector(".ui-alert")).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
  const control = input.closest(".ui-field-control")!;
  expect([...control.children].indexOf(error)).toBe([...control.children].indexOf(document.getElementById(hintId)!) - 1);
});

test("with Details: a compact danger inline Alert under the control, the sentence alone describing it, Details at its end, no ×", () => {
  render(keyField());
  const input = screen.getByLabelText("API key");
  expect(input).toHaveAttribute("aria-invalid", "true");
  const [errorId, hintId] = input.getAttribute("aria-describedby")!.split(" ");
  const sentence = document.getElementById(errorId)!;
  expect(sentence).toHaveTextContent(/^The provider didn't accept the key\.$/);
  expect(document.getElementById(hintId)).toHaveTextContent("Kept in this browser.");
  const alert = sentence.closest(".ui-alert")!;
  expect(alert).toHaveClass("ui-field-alert");
  expect(alert).toHaveAttribute("data-tone", "danger");
  expect(alert).toHaveAttribute("data-placement", "inline");
  expect(alert.querySelector(".ui-alert-title")).toBeNull();
  expect(sentence.closest(".ui-alert-body")).not.toBeNull();
  expect(alert).not.toHaveAttribute("role");
  expect(document.querySelector(".ui-field-error")).toBeNull();
  // Its Details: the toggle after the sentence (laid at the end of its line by the stylesheet), the raw text in the panel, never
  // translated and kept in the page while shut.
  const toggle = within(alert as HTMLElement).getByRole("button", { name: "Details" });
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(sentence.compareDocumentPosition(toggle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  const panel = document.getElementById(toggle.getAttribute("aria-controls")!)!;
  expect(panel).toHaveClass("ui-disclosure-panel");
  expect(panel.closest(".ui-failure-details")).not.toBeNull();
  const raw = panel.querySelector("pre")!;
  expect(raw.textContent).toBe("401 invalid_api_key");
  expect(raw).toHaveAttribute("translate", "no");
  // The Details are not part of what describes the control.
  expect(sentence.contains(toggle)).toBe(false);
  expect(sentence.contains(raw)).toBe(false);
  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute("aria-expanded", "true");
  expect(panel).not.toHaveAttribute("hidden");
  // No ×: the Details' toggle is its only button, and nothing is drawn at the end of its line.
  expect(within(alert as HTMLElement).getAllByRole("button")).toEqual([toggle]);
  expect(alert.querySelector(".ui-alert-dismiss, .ui-alert-end")).toBeNull();
  // Under the control, before the hint.
  const control = input.closest(".ui-field-control")!;
  expect([...control.children].indexOf(alert)).toBe([...control.children].indexOf(document.getElementById(hintId)!) - 1);
});

test("with Details: there for as long as the error is, its new words at once; gone, and the control valid, once it is corrected", () => {
  const { rerender } = render(keyField());
  expect(document.querySelector(".ui-field-alert")).toHaveTextContent("The provider didn't accept the key.");
  rerender(keyField({ error: "The provider is out of credit." }));
  expect(document.querySelector(".ui-field-alert")).toHaveTextContent("The provider is out of credit.");
  rerender(keyField({ error: undefined }));
  expect(document.querySelector(".ui-field-alert")).toBeNull();
  expect(screen.getByLabelText("API key")).not.toHaveAttribute("aria-invalid");
});

test("the same field goes from text to the box and back as the error gains and loses its Details", () => {
  const { rerender } = render(keyField({ errorDetails: undefined }));
  expect(document.querySelector(".ui-field-error")).not.toBeNull();
  rerender(keyField());
  expect(document.querySelector(".ui-field-error")).toBeNull();
  expect(document.querySelector(".ui-field-alert")).not.toBeNull();
  rerender(keyField({ errorDetails: "" }));
  expect(document.querySelector(".ui-field-alert")).toBeNull();
  expect(document.querySelector(".ui-field-error")).not.toBeNull();
});

test("a field with no error draws neither, its Details or not", () => {
  render(keyField({ error: undefined }));
  const input = screen.getByLabelText("API key");
  expect(input).not.toHaveAttribute("aria-invalid");
  expect(input.getAttribute("aria-describedby")).toBe(document.querySelector(".ui-field-hint")!.id);
  expect(document.querySelector(".ui-alert, .ui-field-error")).toBeNull();
});

test("with Details, a provider's words after the sentence (Connect a provider) describe the control with it", () => {
  const providerError = (said: string) => <>OpenAI didn't accept this key.<span translate="no"> {said}</span></>;
  const { rerender } = render(keyField({ error: providerError("Incorrect API key provided.") }));
  const input = screen.getByLabelText("API key");
  expect(input).toHaveAccessibleDescription("OpenAI didn't accept this key. Incorrect API key provided. Kept in this browser.");
  rerender(keyField({ error: providerError("You exceeded your current quota.") }));
  expect(input).toHaveAccessibleDescription("OpenAI didn't accept this key. You exceeded your current quota. Kept in this browser.");
});

test("a control's own `invalid` stands without the field's error, and a field with nothing wrong leaves it alone", () => {
  render(<><Field label="Bad"><Input invalid /></Field><Field label="Good"><Input /></Field></>);
  expect(screen.getByLabelText("Bad")).toHaveAttribute("aria-invalid", "true");
  expect(screen.getByLabelText("Good")).not.toHaveAttribute("aria-invalid");
});
