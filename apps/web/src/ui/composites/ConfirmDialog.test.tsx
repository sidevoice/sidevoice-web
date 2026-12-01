import { useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ConfirmDialog, ConfirmSurface } from "./ConfirmDialog";
import { DeleteIcon, UnlinkIcon } from "../icons/Icons";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

/* A destructive action's question, always a modal: the question as its title, what follows as its description, Cancel
 * first and focused, the action in danger with its icon; Escape, the scrim and Cancel call it off and give the focus
 * back to what opened it; while the action runs nothing calls it off. */

function Page({ busy = false, onConfirm = () => {} }: { busy?: boolean; onConfirm?: () => void }) {
  const [open, setOpen] = useState(false);
  return <main>
    <button type="button" onClick={() => setOpen(true)}>Forget NUC</button>
    <span tabIndex={0}>after</span>
    <ConfirmDialog open={open} title="Forget NUC?" confirm="Forget NUC" icon={<UnlinkIcon />} busy={busy} status="Working…"
      onCancel={() => setOpen(false)} onConfirm={() => { onConfirm(); setOpen(false); }}>
      <p>Unpairs this device from NUC.</p>
      <p className="muted">NUC is offline: it will be told when it’s back.</p>
    </ConfirmDialog>
  </main>;
}

/** A press as a browser does it, each its own moment: focus on what was pressed, then the click. */
async function press(element: HTMLElement) {
  await act(async () => { element.focus(); fireEvent.click(element); });
}

test("opened, it is an alert dialog named by its question and described by what follows; Cancel first and focused, then the action in danger with its icon", async () => {
  render(<Page />);
  expect(screen.queryByRole("alertdialog")).toBeNull();
  await press(screen.getByRole("button", { name: "Forget NUC" }));
  const question = screen.getByRole("alertdialog", { name: "Forget NUC?" });
  expect(question.tagName).toBe("DIALOG");
  // In the page's body, above whatever opened it, never inside its row.
  expect(question.parentElement).toBe(document.body);
  expect(question).toHaveAccessibleDescription("Unpairs this device from NUC. NUC is offline: it will be told when it’s back.");
  const [cancel, action] = within(question.querySelector("footer")!).getAllByRole("button");
  expect(cancel).toHaveTextContent("Cancel");
  expect(cancel).toHaveClass("ui-button--ghost", "ui-button--neutral");
  expect(cancel).toHaveFocus();
  expect(action).toHaveTextContent("Forget NUC");
  expect(action).toHaveClass("ui-button--danger");
  expect(action.querySelector("svg")).not.toBeNull();
});

test("Cancel calls it off, nothing done, and the focus goes back to what opened it", async () => {
  const done = vi.fn();
  render(<Page onConfirm={done} />);
  const opener = screen.getByRole("button", { name: "Forget NUC" });
  await press(opener);
  await press(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Cancel" }));
  expect(screen.queryByRole("alertdialog")).toBeNull();
  await waitFor(() => expect(opener).toHaveFocus());
  expect(done).not.toHaveBeenCalled();
});

test("Escape calls it off, and the focus goes back to what opened it", async () => {
  const done = vi.fn();
  render(<Page onConfirm={done} />);
  const opener = screen.getByRole("button", { name: "Forget NUC" });
  await press(opener);
  await act(async () => { fireEvent(screen.getByRole("alertdialog"), new Event("cancel", { cancelable: true })); });
  expect(screen.queryByRole("alertdialog")).toBeNull();
  await waitFor(() => expect(opener).toHaveFocus());
  expect(done).not.toHaveBeenCalled();
});

test("a press on the scrim calls it off; one that starts in the card and ends outside it does not", async () => {
  render(<Page />);
  const opener = screen.getByRole("button", { name: "Forget NUC" });
  await press(opener);
  const question = screen.getByRole("alertdialog");
  await act(async () => { fireEvent.pointerDown(within(question).getByText("Unpairs this device from NUC.")); fireEvent.click(question); });
  expect(screen.getByRole("alertdialog")).toBe(question);
  await act(async () => { fireEvent.pointerDown(question); fireEvent.click(question); });
  expect(screen.queryByRole("alertdialog")).toBeNull();
  await waitFor(() => expect(opener).toHaveFocus());
});

test("the action confirms once, and the question goes", async () => {
  const done = vi.fn();
  render(<Page onConfirm={done} />);
  await press(screen.getByRole("button", { name: "Forget NUC" }));
  await press(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Forget NUC" }));
  expect(done).toHaveBeenCalledOnce();
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

test("while the action runs it says so and nothing calls it off: Cancel disabled, no close, Escape and the scrim do nothing", async () => {
  function Busy() {
    const [open, setOpen] = useState(true);
    return <ConfirmDialog open={open} title="Disconnect OpenAI?" confirm="Disconnect" icon={<UnlinkIcon />} busy status="Disconnecting…"
      onCancel={() => setOpen(false)} onConfirm={() => {}}><p>Sidevoice will forget the key.</p></ConfirmDialog>;
  }
  render(<Busy />);
  const question = screen.getByRole("alertdialog", { name: "Disconnect OpenAI?" });
  expect(within(question).getByRole("button", { name: "Cancel" })).toBeDisabled();
  expect(within(question).getByRole("button", { name: "Disconnect" })).toHaveAttribute("aria-busy", "true");
  expect(within(question).getByRole("status")).toHaveTextContent("Disconnecting…");
  expect(within(question).queryByRole("button", { name: /^Close/ })).toBeNull();
  const escape = new Event("cancel", { cancelable: true });
  await act(async () => { fireEvent(question, escape); });
  expect(escape.defaultPrevented).toBe(true);
  await act(async () => { fireEvent.pointerDown(question); fireEvent.click(question); });
  expect(screen.getByRole("alertdialog")).toBe(question);
});

test("an action that can't run now stays in sight, disabled", () => {
  render(<ConfirmDialog open title="Delete all Sidevoice data?" confirm="Delete all Sidevoice data" icon={<DeleteIcon />} confirmDisabled
    onCancel={() => {}} onConfirm={() => {}}><p>This uninstalls the service.</p></ConfirmDialog>);
  expect(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete all Sidevoice data" })).toBeDisabled();
});

test("as it closes it keeps what it said for as long as its way out lasts, then goes; reopened, it is the new question", async () => {
  vi.useFakeTimers();
  try {
    // A browser's computed transition on the dialog (styles/components.css: 150ms out); a test's DOM has none.
    const computed = window.getComputedStyle;
    vi.spyOn(window, "getComputedStyle").mockImplementation((element, pseudo) => {
      const style = computed(element, pseudo);
      return element instanceof HTMLDialogElement ? Object.assign(Object.create(style), { transitionDuration: "0.15s, 0.15s" }) : style;
    });
    function Revoke() {
      const [device, setDevice] = useState<string | null>("Phone");
      return <>
        <button type="button" onClick={() => setDevice("Tablet")}>Revoke Tablet</button>
        <ConfirmDialog open={device !== null} title={`Revoke ${device}?`} confirm={`Revoke ${device}`} icon={<UnlinkIcon />}
          onCancel={() => setDevice(null)} onConfirm={() => setDevice(null)}><p>It will need a new pairing code.</p></ConfirmDialog>
      </>;
    }
    render(<Revoke />);
    const dialog = document.querySelector("dialog")!;
    act(() => { fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" })); });
    // Closed, but still drawn with its question as it was (not "Revoke null?"), so it can fade out; no longer pressed.
    expect(dialog).not.toHaveAttribute("open");
    expect(dialog).toHaveAttribute("inert");
    expect(dialog.querySelector(".ui-dialog-title")).toHaveTextContent("Revoke Phone?");
    act(() => { vi.advanceTimersByTime(150); });
    expect(dialog.querySelector(".ui-dialog-surface")).toBeNull();
    act(() => { fireEvent.click(screen.getByRole("button", { name: "Revoke Tablet" })); });
    expect(screen.getByRole("alertdialog", { name: "Revoke Tablet?" })).toBe(dialog);
  } finally {
    vi.useRealTimers();
  }
});

test("drawn in place, the same question without the modal: the catalogue's specimens", () => {
  render(<ConfirmSurface title="Revoke Phone?" confirm="Revoke Phone" icon={<UnlinkIcon />} onCancel={() => {}} onConfirm={() => {}}>
    <p>It will need a new pairing code.</p></ConfirmSurface>);
  expect(document.querySelector("dialog")).toBeNull();
  expect(screen.getByRole("heading", { name: "Revoke Phone?" })).toBeInTheDocument();
  expect(within(document.querySelector("footer")!).getAllByRole("button").map((button) => button.textContent)).toEqual(["Cancel", "Revoke Phone"]);
});

test("Escape is the question's own: it never reaches what drew it (the setup, which stops every Escape at the key)", async () => {
  const drawer = vi.fn();
  function InTheSetup() {
    const [open, setOpen] = useState(true);
    return <div onKeyDown={drawer}>
      <ConfirmDialog open={open} title="Disconnect Codex?" confirm="Remove from Codex" icon={<UnlinkIcon />} onCancel={() => setOpen(false)} onConfirm={() => {}}>
        <p>This removes Sidevoice from Codex.</p>
      </ConfirmDialog>
    </div>;
  }
  render(<InTheSetup />);
  const cancel = within(screen.getByRole("alertdialog")).getByRole("button", { name: "Cancel" });
  const escape = fireEvent.keyDown(cancel, { key: "Escape" });
  // Not put off: the browser goes on to its close request (the dialog's cancel), which calls it off.
  expect(escape).toBe(true);
  expect(drawer).not.toHaveBeenCalled();
});

test("the second press of a double one on what opened it is not a press on the action, nor on the scrim; a key's press is", async () => {
  const done = vi.fn();
  render(<Page onConfirm={done} />);
  await press(screen.getByRole("button", { name: "Forget NUC" }));
  const question = screen.getByRole("alertdialog");
  // Just opened: a pointer's press (its detail counts clicks) lands on the action, then on the scrim, and neither counts.
  await act(async () => { fireEvent.click(within(question).getByRole("button", { name: "Forget NUC" }), { detail: 2 }); });
  expect(done).not.toHaveBeenCalled();
  await act(async () => { fireEvent.pointerDown(question); fireEvent.click(question, { detail: 2 }); });
  expect(screen.getByRole("alertdialog")).toBe(question);
  // A key's press (no detail) is the person's, at once.
  await act(async () => { fireEvent.click(within(question).getByRole("button", { name: "Forget NUC" }), { detail: 0 }); });
  expect(done).toHaveBeenCalledOnce();
});
