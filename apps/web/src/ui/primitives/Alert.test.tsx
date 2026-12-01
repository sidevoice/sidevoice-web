import { useState } from "react";
import { afterEach, expect, test } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Alert } from "./Alert";
import { Button } from "./Button";
import { Field } from "./Field";
import { Input } from "./Input";

/* One message, one structure: an icon, a title, a body, its Details, at most one action and a ×. A failure is said by it:
 * its sentence, a provider's words after it, and what was raw about it closed behind Details — in the interface's
 * language, and never translated itself. A field's own error is the one failure said as text, in Field, with the same
 * Details. */

afterEach(() => { cleanup(); localStorage.removeItem("sidevoice.settings"); });

test("a failure: its sentence is the body; what was raw is closed behind Details, untranslated", () => {
  const { container } = render(<Alert tone="danger" live failure={{ text: "Something went wrong with the voice.", details: "format-model\nformat model q5 unsupported" }} />);
  const alert = screen.getByRole("alert");
  expect(alert).toHaveAttribute("data-tone", "danger");
  expect(alert.querySelector(".ui-alert-title")).toBeNull();
  expect(alert.querySelector(".ui-alert-body")).toHaveTextContent(/^Something went wrong with the voice\.$/);
  const details = container.querySelector(".ui-failure-details")!;
  expect(details.querySelector(".ui-disclosure")).toHaveAttribute("aria-expanded", "false");
  expect(details.querySelector(".ui-disclosure")).toHaveTextContent("Details");
  expect(details.querySelector("pre")).toHaveAttribute("translate", "no");
  expect(details.querySelector("pre")!.textContent).toBe("format-model\nformat model q5 unsupported");
});

test("a provider's words follow the sentence, untranslated; with nothing raw there is no Details", () => {
  const { container } = render(<Alert tone="danger" failure={{ text: "The provider didn't accept the key.", said: "invalid_api_key" }} />);
  expect(container.querySelector(".ui-alert-body")).toHaveTextContent("The provider didn't accept the key. invalid_api_key");
  expect(container.querySelector(".ui-alert-said")).toHaveAttribute("translate", "no");
  expect(container.querySelector(".ui-failure-details")).toBeNull();
});

test("Details speaks the interface's language", () => {
  localStorage.setItem("sidevoice.settings", JSON.stringify({ ui_language: "es" }));
  const { container } = render(<Alert tone="danger" title="Algo falló con la máquina." details="TypeError\nFailed to fetch" />);
  expect(container.querySelector(".ui-alert-title")).toHaveTextContent(/^Algo falló con la máquina\.$/);
  expect(container.querySelector(".ui-failure-details > .ui-disclosure")).toHaveTextContent("Detalles");
});

test("one structure and no filler: the icon, the words, and an end only for an action or a ×; read out only when live", () => {
  const { container, rerender } = render(<Alert tone="accent">A single line, without a title.</Alert>);
  const alert = container.querySelector(".ui-alert")!;
  expect(alert).not.toHaveAttribute("role");
  expect(alert).not.toHaveAttribute("data-titled");
  expect([...alert.children].map((child) => child.className)).toEqual(["ui-alert-icon", "ui-alert-content"]);
  expect(alert.querySelector(".ui-alert-icon")).toHaveAttribute("aria-hidden", "true");

  rerender(<Alert tone="danger" title="The download failed" action={<Button variant="secondary" size="sm">Retry</Button>} onDismiss={() => {}}>Check the connection.</Alert>);
  expect(alert).toHaveAttribute("data-titled");
  expect(alert).toHaveAttribute("data-action");
  expect([...alert.children].map((child) => child.className)).toEqual(["ui-alert-icon", "ui-alert-content", "ui-alert-end"]);
  const end = alert.querySelector(".ui-alert-end")!;
  expect(end.firstElementChild).toHaveClass("ui-alert-action");
  expect(end.lastElementChild).toBe(screen.getByRole("button", { name: "Close notice" }));
});

test("the × is named Close notice unless it says otherwise, and puts the alert away", () => {
  function Notice({ label }: { label?: string }) {
    const [shown, setShown] = useState(true);
    return <main>{shown && <Alert tone="accent" title="Sidevoice sends crash reports." onDismiss={() => setShown(false)} dismissLabel={label} />}</main>;
  }
  render(<Notice label="Hide until a newer version" />);
  expect(screen.getByRole("button", { name: "Hide until a newer version" })).toBeInTheDocument();
  cleanup();
  render(<Notice />);
  fireEvent.click(screen.getByRole("button", { name: "Close notice" }));
  expect(document.querySelector(".ui-alert")).toBeNull();
});

test("put away, the focus it held goes on to the page's main region, not to nothing", async () => {
  function Page() {
    const [shown, setShown] = useState(true);
    return <main>{shown && <Alert tone="warning" title="Site data is blocked" onDismiss={() => setShown(false)} />}<button type="button">next</button></main>;
  }
  render(<Page />);
  const close = screen.getByRole("button", { name: "Close notice" });
  close.focus();
  fireEvent.click(close);
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("main")));
});

test("put away inside a popover or a dialog, the focus stays in it (focus outside a popover closes it)", async () => {
  function Popover() {
    const [shown, setShown] = useState(true);
    return <main>
      <div role="dialog" aria-label="Microphone and speaker" tabIndex={-1}>
        <select aria-label="Microphone"><option>Default</option></select>
        {shown && <Alert tone="danger" failure={{ text: "The microphone could not be chosen." }} onDismiss={() => setShown(false)} />}
      </div>
    </main>;
  }
  render(<Popover />);
  const close = screen.getByRole("button", { name: "Close notice" });
  close.focus();
  fireEvent.click(close);
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("dialog")));
});

test("a field's own error stays text under its control, its Details folded in, and describes the control", () => {
  render(<Field label="API key" error="The provider didn't accept the key." errorDetails="401 invalid_api_key"><Input defaultValue="sk-" /></Field>);
  const input = screen.getByLabelText("API key");
  expect(input).toHaveAttribute("aria-invalid", "true");
  const error = document.getElementById(input.getAttribute("aria-describedby")!)!;
  expect(error).toHaveClass("ui-field-error");
  expect(error.querySelector(".ui-field-error-text")).toHaveTextContent(/^The provider didn't accept the key\.Details/);
  const details = within(error).getByText("Details").closest(".ui-failure-details")!;
  expect(details.querySelector(".ui-disclosure")).toHaveAttribute("aria-expanded", "false");
  expect(details.querySelector("pre")).toHaveAttribute("translate", "no");
  expect(details.querySelector("pre")!.textContent).toBe("401 invalid_api_key");
  expect(document.querySelector(".ui-alert")).toBeNull();
});
