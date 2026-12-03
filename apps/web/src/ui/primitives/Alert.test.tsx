import { useState, type ComponentPropsWithRef, type ReactElement } from "react";
import { afterEach, expect, test } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Alert, type AlertPlacement, type AlertTone } from "./Alert";
import { Button } from "./Button";

/* One message, one structure: an icon, a title, a body, its Details, at most one action, and its × — always. A failure is said by it:
 * its sentence, a provider's words after it, and what was raw about it closed behind Details — in the interface's
 * language, and never translated itself. A field's own error is Field's: text under its control, or its compact box where
 * it has Details (Field.test.tsx). */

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

test("one structure and no filler: the icon, the words, and the end with its ×, the action before it; read out only when live", () => {
  const { container, rerender } = render(<Alert tone="accent">A single line, without a title.</Alert>);
  const alert = container.querySelector(".ui-alert")!;
  expect(alert).not.toHaveAttribute("role");
  expect(alert).not.toHaveAttribute("data-titled");
  expect([...alert.children].map((child) => child.className)).toEqual(["ui-alert-icon", "ui-alert-content", "ui-alert-end"]);
  expect(alert.querySelector(".ui-alert-icon")).toHaveAttribute("aria-hidden", "true");
  expect([...alert.querySelector(".ui-alert-end")!.children]).toEqual([screen.getByRole("button", { name: "Close notice" })]);

  rerender(<Alert tone="danger" title="The download failed" action={<Button variant="secondary" size="sm">Retry</Button>} onDismiss={() => {}}>Check the connection.</Alert>);
  expect(alert).toHaveAttribute("data-titled");
  expect(alert).toHaveAttribute("data-action");
  expect([...alert.children].map((child) => child.className)).toEqual(["ui-alert-icon", "ui-alert-content", "ui-alert-end"]);
  const end = alert.querySelector(".ui-alert-end")!;
  expect(end.firstElementChild).toHaveClass("ui-alert-action");
  expect(end.lastElementChild).toBe(screen.getByRole("button", { name: "Close notice" }));
});

/* Every alert has its × (operator, 2026-12-01: "every Alert, always"): the primitive draws it in every tone, placement and
 * shape, with or without a caller's onDismiss, and no prop turns it off. */
const TONES: AlertTone[] = ["neutral", "accent", "positive", "warning", "danger"];
const PLACEMENTS: AlertPlacement[] = ["inline", "quiet"];
const SHAPES: [string, (tone: AlertTone, placement: AlertPlacement) => ReactElement][] = [
  ["body only", (tone, placement) => <Alert tone={tone} placement={placement}>A single line.</Alert>],
  ["title only", (tone, placement) => <Alert tone={tone} placement={placement} title="A title" />],
  ["title and body", (tone, placement) => <Alert tone={tone} placement={placement} title="A title">A body.</Alert>],
  ["a failure with Details", (tone, placement) => <Alert tone={tone} placement={placement} live failure={{ text: "It failed.", said: "said so", details: "raw" }} />],
  ["an action", (tone, placement) => <Alert tone={tone} placement={placement} title="A title" action={<Button variant="secondary" size="sm">Retry</Button>} />],
  ["a footer", (tone, placement) => <Alert tone={tone} placement={placement} title="A title" footer={<code>npx sidevoice</code>} />],
  ["its own icon, as an aside", (tone, placement) => <Alert tone={tone} placement={placement} as="aside" icon={<svg />} title="A title" />],
  ["a caller's onDismiss and label", (tone, placement) => <Alert tone={tone} placement={placement} title="A title" onDismiss={() => {}} dismissLabel="Hide it" />],
  ["nothing but its tone", (tone, placement) => <Alert tone={tone} placement={placement} />],
];

test.each(TONES.flatMap((tone) => PLACEMENTS.flatMap((placement) => SHAPES.map(([shape, draw]) => [tone, placement, shape, draw] as const))))(
  "the × is always there: %s, %s, %s", (_tone, _placement, shape, draw) => {
    const { container } = render(draw(_tone, _placement));
    const end = container.querySelector(".ui-alert > .ui-alert-end")!;
    const close = end.lastElementChild!;
    expect(close.tagName).toBe("BUTTON");
    expect(close).toHaveClass("ui-alert-dismiss");
    expect(close).toHaveAccessibleName(shape === "a caller's onDismiss and label" ? "Hide it" : "Close notice");
    expect(close).not.toBeDisabled();
  });

test("no prop of its own turns the × off: its props are these, and none of them is a switch for it", () => {
  // A new prop of the Alert's own fails the typecheck here until it is listed; none listed may hide or gate the ×.
  type Own = Exclude<keyof Parameters<typeof Alert>[0], keyof ComponentPropsWithRef<"div">>;
  const own: Record<Own, true> = { tone: true, placement: true, failure: true, details: true, action: true, footer: true, live: true, icon: true, onDismiss: true, dismissLabel: true, remains: true, as: true };
  expect(Object.keys(own).filter((name) => /dismissible|closable|closeable|hide|noClose|show(Close|Dismiss)/i.test(name))).toEqual([]);
});

test("with no onDismiss, its × puts it away until its cause changes: its tone, its title, its body or its Details", () => {
  const { rerender } = render(<Alert tone="warning" title="The machine is not answering">Last seen 10 minutes ago.</Alert>);
  const close = () => fireEvent.click(screen.getByRole("button", { name: "Close notice" }));
  const shown = () => document.querySelector(".ui-alert");
  close();
  expect(shown()).toBeNull();
  // The same cause drawn again: still away.
  rerender(<Alert tone="warning" title="The machine is not answering">Last seen 10 minutes ago.</Alert>);
  expect(shown()).toBeNull();
  // Its words: back.
  rerender(<Alert tone="warning" title="The machine is not answering">Last seen 12 minutes ago.</Alert>);
  expect(shown()).toHaveTextContent("Last seen 12 minutes ago.");
  close();
  // Its tone: back.
  rerender(<Alert tone="danger" title="The machine is not answering">Last seen 12 minutes ago.</Alert>);
  expect(shown()).toHaveAttribute("data-tone", "danger");
  close();
  // What was raw about it: back.
  rerender(<Alert tone="danger" title="The machine is not answering" details="ETIMEDOUT">Last seen 12 minutes ago.</Alert>);
  expect(shown()).not.toBeNull();
  close();
  // A title drawn as markup is read for its words.
  rerender(<Alert tone="danger" title={<span>The machine <strong>NUC</strong> is not answering</span>} details="ETIMEDOUT">Last seen 12 minutes ago.</Alert>);
  expect(shown()).not.toBeNull();
  close();
  rerender(<Alert tone="danger" title={<span>The machine <strong>NUC</strong> is not answering</span>} details="ETIMEDOUT">Last seen 12 minutes ago.</Alert>);
  expect(shown()).toBeNull();
  // Back to a cause it had before is a change too: it comes back.
  rerender(<Alert tone="warning" title="The machine is not answering">Last seen 10 minutes ago.</Alert>);
  expect(shown()).not.toBeNull();
});

test("a new key brings it back; a caller's onDismiss is told and the caller hides it, the alert does not", () => {
  const { rerender } = render(<Alert key="a" tone="danger" failure={{ text: "The download failed." }} />);
  fireEvent.click(screen.getByRole("button", { name: "Close notice" }));
  expect(document.querySelector(".ui-alert")).toBeNull();
  rerender(<Alert key="b" tone="danger" failure={{ text: "The download failed." }} />);
  expect(document.querySelector(".ui-alert")).not.toBeNull();
  cleanup();
  let told = 0;
  render(<Alert tone="accent" title="Sidevoice sends crash reports." onDismiss={() => { told++; }} />);
  fireEvent.click(screen.getByRole("button", { name: "Close notice" }));
  expect(told).toBe(1);
  // It is the caller's to take away (it keeps the dismissal, and may play the alert out).
  expect(document.querySelector(".ui-alert")).not.toBeNull();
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

test("where its action is the only way back, what remains (remains) stays in its place, focused, until the cause changes", async () => {
  const retry = <Button variant="secondary" size="sm">Retry</Button>;
  const { rerender } = render(<main><Alert tone="danger" title="The download failed" action={retry} remains={retry} /></main>);
  const close = screen.getByRole("button", { name: "Close notice" });
  close.focus();
  fireEvent.click(close);
  expect(document.querySelector(".ui-alert")).toBeNull();
  expect(document.querySelector(".ui-alert-remains")).toContainElement(screen.getByRole("button", { name: "Retry" }));
  expect(screen.queryByText("The download failed")).toBeNull();
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Retry" })));
  rerender(<main><Alert tone="danger" title="The download failed again" action={retry} remains={retry} /></main>);
  expect(document.querySelector(".ui-alert")).toHaveTextContent("The download failed again");
  expect(document.querySelector(".ui-alert-remains")).toBeNull();
});

test("put away by itself (no onDismiss), the focus it held goes on all the same", async () => {
  render(<main><Alert tone="neutral">Logs are kept on this device for seven days.</Alert></main>);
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

/* The one exception (operator, 2026-12-03): a field's error with Details has no × — it goes once the field is corrected. The
 * Field draws the Alert's look itself (AlertFrame, alert-frame.tsx, which the module's doors do not export) rather than an
 * Alert with a switch, and nothing else draws it: every other alert is an Alert, and has its ×. */
const globbed = import.meta.glob<string>(["../../**/*.{ts,tsx}", "!../../**/*.test.{ts,tsx}"], { query: "?raw", import: "default", eager: true });
/** Each source by its path under src/ (the glob names this folder's own files "./…"). */
const moduleSources = Object.fromEntries(Object.entries(globbed).map(([path, source]) => [new URL(path, "file:///src/ui/primitives/").pathname.slice("/src/".length), source]));

test("only Alert and Field draw the Alert's look, the Field once — a danger field error without an end — and no door exports it", () => {
  const importers = Object.entries(moduleSources).filter(([, source]) => /from "\.{1,2}\/(?:[\w-]+\/)*alert-frame"/.test(source)).map(([path]) => path);
  expect(importers.sort()).toEqual(["ui/primitives/Alert.tsx", "ui/primitives/Field.tsx"]);
  const field = moduleSources["ui/primitives/Field.tsx"];
  // Each one drawn, to the end of its line (it is written on one).
  const drawn = [...field.matchAll(/<AlertFrame\b.*/g)].map((match) => match[0]);
  expect(drawn).toHaveLength(1);
  expect(drawn[0]).toMatch(/tone="danger"/);
  expect(drawn[0]).toMatch(/className="ui-field-alert"/);
  expect(drawn[0]).not.toMatch(/\bend=/);
  const doors = Object.entries(moduleSources).filter(([path]) => /ui\/(primitives\/|composites\/)?index\.ts$|ui\/lab\.ts$/.test(path));
  expect(doors.length).toBeGreaterThan(0);
  for (const [path, source] of doors) expect(source, path).not.toMatch(/from "[^"]*alert-frame"|AlertFrame/);
});
