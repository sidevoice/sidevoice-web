import { useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Dialog, DialogSurface } from "./Dialog";

afterEach(cleanup);

/* A dialog gives focus back to what opened it as it closes, whichever way it closes: never on to what follows it in the
 * page (the stage's model chips, whose tooltip opened). */

/** A press, as a browser does it: the pointer down, focus on what was pressed, the click. */
function press(element: HTMLElement) {
  fireEvent.pointerDown(element);
  element.focus();
  fireEvent.click(element);
}

function Page({ unmount = false }: { unmount?: boolean }) {
  const [open, setOpen] = useState(false);
  const dialog = <Dialog open={open} titleId="rename-title" title="Rename machine" onClose={() => setOpen(false)}><input aria-label="Name" /></Dialog>;
  return <main>
    <button type="button" onClick={() => setOpen(true)}>Rename</button>
    <span className="voice-chip" tabIndex={0}>whisper-base</span>
    {/* A dialog drawn only while open (a key's): gone from the page as it closes. */}
    {unmount ? open && dialog : dialog}
  </main>;
}

async function openAndClose(close: () => void) {
  const rename = screen.getByRole("button", { name: "Rename" });
  await act(async () => { press(rename); });
  const name = screen.getByRole("textbox", { name: "Name" });
  await act(async () => { name.focus(); });
  expect(name).toHaveFocus();
  await act(async () => { close(); });
  return rename;
}

test("closed by its ×, focus goes back to what opened it, not to what follows it", async () => {
  render(<Page />);
  const rename = await openAndClose(() => press(screen.getByRole("button", { name: "Close Rename machine" })));
  await waitFor(() => expect(rename).toHaveFocus());
  expect(document.querySelector(".voice-chip")).not.toHaveFocus();
});

test("closed by Escape, focus goes back to what opened it", async () => {
  render(<Page />);
  const rename = await openAndClose(() => { fireEvent(document.querySelector("dialog")!, new Event("cancel", { cancelable: true })); });
  await waitFor(() => expect(rename).toHaveFocus());
});

test("drawn only while open, gone as it closes, focus goes back to what opened it", async () => {
  render(<Page unmount />);
  const rename = await openAndClose(() => press(screen.getByRole("button", { name: "Close Rename machine" })));
  expect(document.querySelector("dialog")).toBeNull();
  await waitFor(() => expect(rename).toHaveFocus());
});

test("a press on the scrim leaves a dialog open unless it is one a press outside only calls off (closeOnScrim)", async () => {
  function Scrim({ closeOnScrim }: { closeOnScrim?: boolean }) {
    const [open, setOpen] = useState(true);
    return <Dialog open={open} titleId="scrim-title" title="Rename machine" closeOnScrim={closeOnScrim} onClose={() => setOpen(false)}><input aria-label="Name" /></Dialog>;
  }
  const view = render(<Scrim />);
  const dialog = document.querySelector("dialog")!;
  expect(dialog).not.toHaveAttribute("role");
  await act(async () => { fireEvent.pointerDown(dialog); fireEvent.click(dialog); });
  expect(dialog).toHaveAttribute("open");
  view.unmount();
  render(<Scrim closeOnScrim />);
  const closing = document.querySelector("dialog")!;
  await act(async () => { fireEvent.pointerDown(closing); fireEvent.click(closing); });
  expect(closing).not.toHaveAttribute("open");
});

/* A close whose click is bound outside React (`closeable`, no `onClose`: a handler set as its `onclick`) keeps that
 * handler: its tooltip opening drew the button again with a press handler of React's, which resets `onclick`. */
test("a close the runtime binds keeps its handler as its tooltip opens and goes", async () => {
  render(<DialogSurface titleId="stats-title" title="Connection statistics" closeId="stats-close" closeable closeLabel="Close connection statistics">body</DialogSurface>);
  const close = document.getElementById("stats-close") as HTMLButtonElement;
  const closed = vi.fn();
  close.onclick = closed;
  act(() => { close.focus(); });
  expect(await screen.findByRole("tooltip")).toHaveTextContent("Close connection statistics");
  act(() => { close.blur(); });
  fireEvent.click(close);
  expect(close.onclick).toBe(closed);
  expect(closed).toHaveBeenCalledTimes(1);
});

test("a line of description is first in its body and read out with the title, unless descriptionId names something else", () => {
  const { rerender } = render(<Dialog open titleId="pair-title" title="Pair a phone" description="Scan the code." onClose={() => {}}><input aria-label="Code" /></Dialog>);
  const dialog = document.querySelector("dialog")!;
  const line = document.getElementById("pair-title-description")!;
  expect(line).toHaveTextContent("Scan the code.");
  expect(line.parentElement?.firstElementChild).toBe(line);
  expect(dialog).toHaveAttribute("aria-describedby", "pair-title-description");
  rerender(<Dialog open titleId="pair-title" title="Pair a phone" description="Scan the code." descriptionId="other" onClose={() => {}}><p id="other">Else.</p></Dialog>);
  expect(dialog).toHaveAttribute("aria-describedby", "other");
  rerender(<Dialog open titleId="pair-title" title="Pair a phone" onClose={() => {}}><p>No line.</p></Dialog>);
  expect(dialog).not.toHaveAttribute("aria-describedby");
  expect(document.getElementById("pair-title-description")).toBeNull();
});

/* Opened and closed outside React (`open="external"`: Settings, which the page's runtime opens by its id): always drawn, its
 * openness never touched here, Escape left to the browser (a cancel that is not held back), and focus back on what opened it
 * once it closes. */
test("an external dialog is drawn closed, opened and closed by whoever holds it, and gives focus back as it closes", async () => {
  const ref = { current: null as HTMLDialogElement | null };
  render(<main>
    <button type="button" id="opener">Settings</button>
    <Dialog ref={ref} open="external" id="settings" layout="page" titleId="settings-title" title="Settings" label="Settings menu"><input aria-label="Name" /></Dialog>
  </main>);
  const dialog = document.getElementById("settings") as HTMLDialogElement;
  expect(ref.current).toBe(dialog);
  expect(dialog.open).toBe(false);
  expect(dialog).toHaveAttribute("data-layout", "page");
  // Its name is the label given, in place of its title.
  expect(dialog).toHaveAttribute("aria-label", "Settings menu");
  expect(dialog).not.toHaveAttribute("aria-labelledby");
  expect(dialog).not.toHaveAttribute("inert");
  // Drawn while closed: what is in it is there before the runtime opens it.
  expect(dialog.querySelector("input")).not.toBeNull();
  const opener = document.getElementById("opener") as HTMLButtonElement;
  await act(async () => { press(opener); dialog.setAttribute("open", ""); });
  await act(async () => { (dialog.querySelector("input") as HTMLInputElement).focus(); });
  // A close request is the browser's: nothing here holds it back.
  const cancel = new Event("cancel", { cancelable: true });
  dialog.dispatchEvent(cancel);
  expect(cancel.defaultPrevented).toBe(false);
  await act(async () => { dialog.removeAttribute("open"); });
  await waitFor(() => expect(opener).toHaveFocus());
});

test("without a label an external dialog is named by its title", () => {
  render(<Dialog open="external" titleId="settings-title" title="Settings">body</Dialog>);
  expect(document.querySelector("dialog")).toHaveAttribute("aria-labelledby", "settings-title");
});

test("a footer's status line is first in it, a polite live region there from the start, empty while there is nothing to say", () => {
  const { rerender } = render(<Dialog open titleId="key-title" title="Connect" status="" footer={<button type="button">Cancel</button>} onClose={() => {}}>body</Dialog>);
  const footer = document.querySelector(".ui-dialog-foot")!;
  const status = screen.getByRole("status");
  expect(footer.firstElementChild).toBe(status);
  expect(status).toBeEmptyDOMElement();
  rerender(<Dialog open titleId="key-title" title="Connect" status="Testing the key…" footer={<button type="button">Cancel</button>} onClose={() => {}}>body</Dialog>);
  expect(screen.getByRole("status")).toHaveTextContent("Testing the key…");
  rerender(<Dialog open titleId="key-title" title="Connect" footer={<button type="button">Cancel</button>} onClose={() => {}}>body</Dialog>);
  expect(screen.queryByRole("status")).toBeNull();
});
