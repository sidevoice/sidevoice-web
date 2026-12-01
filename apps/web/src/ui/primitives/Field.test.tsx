import { afterEach, expect, test } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Field, FieldErrorLookScope, FIELD_ERROR_LOOK_ATTRIBUTE, applyFieldErrorLook } from "./Field";
import { Input } from "./Input";

/* The open field-error decision (V8): A, the default, the sentence as text under the control (Alert.test.tsx holds it);
 * B, a compact danger inline Alert there; C (V8b), A without Details and B with them. Either way the control is invalid and
 * described by the error. The page's root picks one, a scope over it, a field's own prop over both. */

afterEach(() => { cleanup(); document.documentElement.removeAttribute(FIELD_ERROR_LOOK_ATTRIBUTE); });

const keyField = (props: Partial<Parameters<typeof Field>[0]> = {}) => (
  <Field label="API key" error="The provider didn't accept the key." errorDetails="401 invalid_api_key" hint="Kept in this browser." {...props}>
    <Input defaultValue="sk-" />
  </Field>
);

test("B: the error is a compact danger inline Alert under the control, the sentence alone describing it, Details inside, its ×", () => {
  render(keyField({ errorLook: "alert" }));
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
  // Not read out on its own (A is not either): the control it describes is where focus goes.
  expect(alert).not.toHaveAttribute("role");
  const details = within(alert as HTMLElement).getByText("Details").closest(".ui-failure-details")!;
  expect(details.querySelector(".ui-disclosure")).toHaveAttribute("aria-expanded", "false");
  expect(details.querySelector("pre")!.textContent).toBe("401 invalid_api_key");
  expect(within(alert as HTMLElement).getByRole("button", { name: "Close notice" })).toBeInTheDocument();
  expect(document.querySelector(".ui-field-error")).toBeNull();
  // Under the control, before the hint.
  const control = input.closest(".ui-field-control")!;
  expect([...control.children].indexOf(alert)).toBe([...control.children].indexOf(document.getElementById(hintId)!) - 1);
});

test("B: its × puts the error away until the error changes, and then it is back", () => {
  const { rerender } = render(keyField({ errorLook: "alert" }));
  fireEvent.click(screen.getByRole("button", { name: "Close notice" }));
  expect(document.querySelector(".ui-field-alert")).toBeNull();
  rerender(keyField({ errorLook: "alert" }));
  expect(document.querySelector(".ui-field-alert")).toBeNull();
  rerender(keyField({ errorLook: "alert", error: "The provider is out of credit." }));
  expect(document.querySelector(".ui-field-alert")).toHaveTextContent("The provider is out of credit.");
});

test("the page's root picks the look, followed live; anything else on it is A", async () => {
  render(keyField());
  expect(document.querySelector(".ui-field-error")).not.toBeNull();
  await act(async () => { applyFieldErrorLook(document.documentElement, "alert"); });
  expect(document.documentElement).toHaveAttribute(FIELD_ERROR_LOOK_ATTRIBUTE, "alert");
  expect(document.querySelector(".ui-field-alert")).not.toBeNull();
  expect(document.querySelector(".ui-field-error")).toBeNull();
  await act(async () => { applyFieldErrorLook(document.documentElement, "text"); });
  expect(document.documentElement).not.toHaveAttribute(FIELD_ERROR_LOOK_ATTRIBUTE);
  expect(document.querySelector(".ui-field-error")).not.toBeNull();
  await act(async () => { document.documentElement.setAttribute(FIELD_ERROR_LOOK_ATTRIBUTE, "loud"); });
  expect(document.querySelector(".ui-field-error")).not.toBeNull();
  expect(document.querySelector(".ui-field-alert")).toBeNull();
});

test("a scope overrides the page's root, and a field's own look overrides the scope", () => {
  document.documentElement.setAttribute(FIELD_ERROR_LOOK_ATTRIBUTE, "alert");
  render(<>
    <FieldErrorLookScope look="text">{keyField({ label: "Scoped" })}{keyField({ label: "Own", errorLook: "alert" })}</FieldErrorLookScope>
    {keyField({ label: "Root" })}
  </>);
  const lookOf = (label: string) => screen.getByLabelText(label).closest(".ui-field-control")!.querySelector(".ui-field-error, .ui-field-alert")!.className;
  expect(lookOf("Scoped")).toContain("ui-field-error");
  expect(lookOf("Own")).toContain("ui-field-alert");
  expect(lookOf("Root")).toContain("ui-field-alert");
});

test("a field with no error draws neither look", () => {
  render(keyField({ error: undefined, errorLook: "alert" }));
  expect(screen.getByLabelText("API key")).not.toHaveAttribute("aria-invalid");
  expect(document.querySelector(".ui-alert, .ui-field-error")).toBeNull();
});

test("the page's root is still followed after every field's error has gone and another comes", async () => {
  const { unmount } = render(keyField());
  unmount();
  render(keyField({ label: "Again" }));
  await act(async () => { applyFieldErrorLook(document.documentElement, "alert"); });
  expect(document.querySelector(".ui-field-alert")).not.toBeNull();
});

test("C: an error with nothing raw about it is A's text; one with Details is B's box, the sentence alone describing the control", () => {
  render(<>
    {keyField({ label: "Plain", errorDetails: undefined, errorLook: "hybrid" })}
    {keyField({ label: "Raw", errorLook: "hybrid" })}
  </>);
  const plain = screen.getByLabelText("Plain");
  expect(plain).toHaveAttribute("aria-invalid", "true");
  const plainError = document.getElementById(plain.getAttribute("aria-describedby")!.split(" ")[0])!;
  expect(plainError).toHaveClass("ui-field-error");
  expect(plainError).toHaveTextContent(/^The provider didn't accept the key\.$/);
  expect(plain.closest(".ui-field-control")!.querySelector(".ui-alert")).toBeNull();

  const raw = screen.getByLabelText("Raw");
  expect(raw).toHaveAttribute("aria-invalid", "true");
  const sentence = document.getElementById(raw.getAttribute("aria-describedby")!.split(" ")[0])!;
  expect(sentence).toHaveTextContent(/^The provider didn't accept the key\.$/);
  const alert = sentence.closest(".ui-alert")!;
  expect(alert).toHaveClass("ui-field-alert");
  expect(alert).toHaveAttribute("data-look", "hybrid");
  expect(alert).toHaveAttribute("data-tone", "danger");
  expect(alert).not.toHaveAttribute("role");
  expect(raw.closest(".ui-field-control")!.querySelector(".ui-field-error")).toBeNull();
  // Its Details: the toggle after the sentence (laid at the end of its line by the stylesheet), the raw text in the panel.
  const toggle = within(alert as HTMLElement).getByRole("button", { name: "Details" });
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(sentence.compareDocumentPosition(toggle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  const panel = document.getElementById(toggle.getAttribute("aria-controls")!)!;
  expect(panel).toHaveClass("ui-disclosure-panel");
  expect(panel.querySelector("pre")!.textContent).toBe("401 invalid_api_key");
  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute("aria-expanded", "true");
  expect(panel).not.toHaveAttribute("hidden");
});

test("B keeps its look whether or not there are Details: C alone tells them apart", () => {
  render(keyField({ errorDetails: undefined, errorLook: "alert" }));
  const alert = document.querySelector(".ui-field-alert")!;
  expect(alert).not.toBeNull();
  expect(alert).not.toHaveAttribute("data-look");
});
