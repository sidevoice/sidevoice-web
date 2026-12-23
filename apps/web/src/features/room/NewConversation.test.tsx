import { afterEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NewConversation } from "./NewConversation";
import { CallLayoutContext, createCallLayoutStore } from "../../state/call-layout";
import { messages as en } from "../../i18n/locales/en";
import { messages as es } from "../../i18n/locales/es";

const previousClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  if (previousClipboard) Object.defineProperty(navigator, "clipboard", previousClipboard);
  else Reflect.deleteProperty(navigator, "clipboard");
  Reflect.deleteProperty(document, "execCommand");
});

/* A new conversation can't be started from the page yet: its button says what to tell the agent, ready to copy. */

/** Every language's catalogue, by its file. */
const catalogues = import.meta.glob<{ messages: Record<string, string> }>("../../i18n/locales/*.ts", { eager: true });

test("the phrase to say is the landing's, in every language, and names no tool: an agent connects from it alone", () => {
  expect(en["connect.phrase"]).toBe("Connect this conversation to Sidevoice.");
  expect(es["connect.phrase"]).toBe("Conecta esta conversación a Sidevoice.");
  expect(Object.keys(catalogues).length).toBeGreaterThan(1);
  for (const [file, { messages }] of Object.entries(catalogues)) {
    expect(messages["connect.phrase"], file).toContain("Sidevoice");
    expect(messages["connect.phrase"], file).not.toMatch(/voice_connect/);
  }
});

test("the button opens a panel: where to say it, the phrase with its copy button, why, and the × last", () => {
  render(<NewConversation />);
  fireEvent.click(screen.getByRole("button", { name: "New conversation" }));
  const panel = screen.getByRole("dialog", { name: "New conversation" });
  // Wider than a popover, so the phrase has room (new-conversation.css).
  expect(panel).toHaveClass("connect-popover");
  const [heading, phrase, note, close, ...rest] = panel.querySelector(".ui-popover-body")!.children;
  expect(heading).toHaveTextContent(/^In your agent's session, say:$/);
  expect(phrase.querySelector("blockquote")).toHaveTextContent(/^Connect this conversation to Sidevoice\.$/);
  expect(phrase.querySelector("button")).toHaveAccessibleName("Copy the message for your agent");
  expect(note).toHaveTextContent(/^You can't start a conversation from here yet\.$/);
  expect(close).toHaveAccessibleName("Close");
  expect(rest).toEqual([]);
  // Nothing else to press.
  expect(panel.querySelectorAll("button")).toHaveLength(2);
  // A phrase to say, not a command for a terminal (a Snippet).
  expect(panel.querySelector(".ui-snippet")).toBeNull();
});

/** A press as a browser makes it: the pointer goes down, the button takes the focus, the pointer goes up, a click. */
async function press(button: HTMLElement) {
  await act(async () => {
    fireEvent.pointerDown(button, { pointerType: "mouse", button: 0 });
    fireEvent.mouseDown(button);
    button.focus();
    fireEvent.pointerUp(button, { pointerType: "mouse", button: 0 });
    fireEvent.mouseUp(button);
    fireEvent.click(button);
  });
}

test("copying the phrase never closes the panel, either way it copies, and moves no focus", async () => {
  const ways = {
    "the clipboard API": () => Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: vi.fn(async () => {}) } }),
    // A page over plain http (a phone at a machine's address), or a clipboard that refuses: the older way. It used to
    // select a hidden field in the page's body, which a browser focuses as it selects it (jsdom does not: done here as
    // Chromium does), and a popover closes when the focus goes out of it. No focus may move as it copies.
    "the older way": () => {
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
      // It copies as a browser does: a copy event raised where the selection is.
      Object.defineProperty(document, "execCommand", { configurable: true, value: vi.fn(() => {
        const node = window.getSelection()!.getRangeAt(0).commonAncestorContainer;
        (node instanceof Element ? node : node.parentElement)!.dispatchEvent(new Event("copy", { bubbles: true, cancelable: true }));
        return true;
      }) });
      const select = HTMLTextAreaElement.prototype.select;
      vi.spyOn(HTMLTextAreaElement.prototype, "select").mockImplementation(function (this: HTMLTextAreaElement) { this.focus(); select.call(this); });
    },
  };
  for (const [way, use] of Object.entries(ways)) {
    use();
    const view = render(<NewConversation />);
    fireEvent.click(screen.getByRole("button", { name: "New conversation" }));
    // Radix listens for a press outside from the next task on, as in a browser.
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    const copy = screen.getByRole("button", { name: "Copy the message for your agent" });
    // The press focuses the button (as Chromium does); nothing else may take the focus.
    const moved: EventTarget[] = [];
    const watch = (event: FocusEvent) => { if (event.target !== copy) moved.push(event.target!); };
    document.addEventListener("focusin", watch);
    await press(copy);
    document.removeEventListener("focusin", watch);
    expect(moved, way).toEqual([]);
    expect(copy, way).toHaveAttribute("data-state", "copied");
    expect(document.querySelector(".ui-popover"), way).toBeInTheDocument();
    expect(copy, way).toHaveFocus();
    // Pressed again while it says Copied: still open.
    await press(copy);
    expect(document.querySelector(".ui-popover"), way).toBeInTheDocument();
    view.unmount();
    vi.restoreAllMocks();
  }
});

test("in the rail it is the same button, named, its words still there for the rail to fade (T9: never swapped mid-fold)", () => {
  const view = render(<NewConversation />);
  const open = screen.getByRole("button", { name: "New conversation" });
  view.rerender(<NewConversation rail />);
  const rail = screen.getByRole("button", { name: "New conversation" });
  // The same element: folding into the rail draws nothing again (room.css narrows it and fades its words).
  expect(rail).toBe(open);
  expect(rail).toHaveClass("new-conversation");
  expect(rail.querySelector(".sidebar-label")).toHaveTextContent(/^New conversation$/);
  expect(rail.querySelector("svg")).not.toBeNull();
});

test("in a phone's header it is the empty avatar's slot, named, and opens the same panel", () => {
  render(<NewConversation header />);
  const button = screen.getByRole("button", { name: "New conversation" });
  expect(button).toHaveClass("header-new");
  fireEvent.click(button);
  expect(document.querySelector(".ui-popover .agent-message")).toBeInTheDocument();
});

test("the panel opens with the focus on the phrase's copy button; its × closes it and gives the focus back to the button", async () => {
  render(<NewConversation />);
  const trigger = screen.getByRole("button", { name: "New conversation" });
  await press(trigger);
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  // The panel's purpose, not the × (last in the page).
  expect(screen.getByRole("button", { name: "Copy the message for your agent" })).toHaveFocus();
  await press(screen.getByRole("button", { name: "Close" }));
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  expect(document.querySelector(".ui-popover")).toBeNull();
  expect(trigger).toHaveFocus();
});

test("held open by its own state, it still closes as a popover does: Escape (after the copy button's tooltip, the layer above it, if" +
  " open), focus back on the button; a press outside, focus left where the press put it", async () => {
  const first = render(<NewConversation />);
  const trigger = screen.getByRole("button", { name: "New conversation" });
  await press(trigger);
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  for (let tries = 0; tries < 2 && document.querySelector(".ui-popover"); tries++)
    await act(async () => { fireEvent.keyDown(document.activeElement!, { key: "Escape" }); await new Promise((resolve) => setTimeout(resolve, 0)); });
  expect(document.querySelector(".ui-popover")).toBeNull();
  await vi.waitFor(() => expect(trigger).toHaveFocus());
  first.unmount();
  render(<><NewConversation /><button type="button">elsewhere</button></>);
  await press(screen.getByRole("button", { name: "New conversation" }));
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  expect(document.querySelector(".ui-popover")).toBeInTheDocument();
  await press(screen.getByRole("button", { name: "elsewhere" }));
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  expect(document.querySelector(".ui-popover")).toBeNull();
});

test("in a phone's header the panel closes the same way, the focus back on the header's +; pressing it still puts the list away first", async () => {
  const layout = createCallLayoutStore(null);
  act(() => layout.getState().openConversations());
  render(<CallLayoutContext.Provider value={layout}><NewConversation header /></CallLayoutContext.Provider>);
  const trigger = screen.getByRole("button", { name: "New conversation" });
  expect(layout.getState().conversationsOpen).toBe(true);
  await press(trigger);
  expect(layout.getState().conversationsOpen).toBe(false);
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  await press(screen.getByRole("button", { name: "Close" }));
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  expect(document.querySelector(".ui-popover")).toBeNull();
  expect(trigger).toHaveFocus();
});
