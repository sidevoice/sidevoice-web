import { afterEach, beforeEach, expect, onTestFinished, test, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { COPY_FAILED_MS, COPY_FEEDBACK_MS } from "./CopyButton";
import { Snippet } from "./Snippet";

const previousClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
function clipboard(writeText?: (text: string) => Promise<void>) {
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: writeText ? { writeText } : undefined });
}

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => {
  vi.useRealTimers();
  localStorage.removeItem("sidevoice.variants");
  if (previousClipboard) Object.defineProperty(navigator, "clipboard", previousClipboard);
  else Reflect.deleteProperty(navigator, "clipboard");
});

const click = (name: string) => act(async () => { fireEvent.click(screen.getByRole("button", { name })); });

test("a Snippet is a command or a file's lines in monospace, with its copy button", () => {
  render(<>
    <Snippet text={'{\n  "mcpServers": {}\n}'} label="Copy the configuration" />
    <Snippet text="npx sidevoice@latest install" label="Copy the command" />
  </>);
  // As it is, line breaks and all. Several lines may be selected in part (styles/components.css); one line, a tap selects whole.
  expect(document.querySelector(".ui-snippet pre code")?.textContent).toBe('{\n  "mcpServers": {}\n}');
  expect(document.querySelector(".ui-snippet pre")).toHaveAttribute("data-lines", "many");
  expect(document.querySelectorAll(".ui-snippet pre")[1]).not.toHaveAttribute("data-lines");
  expect(screen.getByRole("button", { name: "Copy the configuration" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Copy the command" })).toBeInTheDocument();
});

test("copied, the button itself turns into a check and says so out of sight, then is the copy button again", async () => {
  const writeText = vi.fn(async (_text: string) => {});
  clipboard(writeText);
  render(<Snippet text="npx sidevoice@latest install" label="Copy setup command" />);
  const button = screen.getByRole("button", { name: "Copy setup command" });
  expect(screen.getByRole("status")).toHaveTextContent("");
  await click("Copy setup command");
  expect(writeText).toHaveBeenCalledWith("npx sidevoice@latest install");
  expect(button).toHaveAttribute("data-state", "copied");
  expect(screen.getByRole("status")).toHaveTextContent(/^Copied$/);
  expect(screen.getByRole("status")).toHaveClass("ui-copy-live");
  // The name stays what the button does; only the live text says how it went.
  expect(button).toHaveAccessibleName("Copy setup command");
  act(() => { vi.advanceTimersByTime(COPY_FEEDBACK_MS - 1); });
  expect(button).toHaveAttribute("data-state", "copied");
  act(() => { vi.advanceTimersByTime(1); });
  expect(button).not.toHaveAttribute("data-state");
  expect(screen.getByRole("status")).toHaveTextContent("");
});

/** The older way to copy (execCommand on a hidden selection), answering `works` — and, when it does, raising the copy event
 *  a browser raises where the selection is; jsdom has none of its own. */
function legacy(works: boolean) {
  const execCommand = vi.fn((_command: string) => {
    if (!works) return false;
    const node = window.getSelection()!.getRangeAt(0).commonAncestorContainer;
    (node instanceof Element ? node : node.parentElement)!.dispatchEvent(new Event("copy", { bubbles: true, cancelable: true }));
    return true;
  });
  Object.defineProperty(document, "execCommand", { configurable: true, value: execCommand });
  onTestFinished(() => { Reflect.deleteProperty(document, "execCommand"); });
  return execCommand;
}

test("without the clipboard API (a page over plain http) the older way copies, and the button says Copied", async () => {
  clipboard();
  const execCommand = legacy(true);
  render(<Snippet text="npx sidevoice@latest install" label="Copy setup command" />);
  await click("Copy setup command");
  expect(execCommand).toHaveBeenCalledWith("copy");
  // Its hidden field goes once it has copied.
  expect(document.querySelector("textarea")).toBeNull();
  expect(screen.getByRole("button", { name: "Copy setup command" })).toHaveAttribute("data-state", "copied");
  expect(screen.getByRole("status")).toHaveTextContent(/^Copied$/);
});

test("when neither way copies, the text is selected and Select and copy shows by the button, for longer", async () => {
  for (const refuse of [() => clipboard(vi.fn(async () => { throw new Error("denied"); })), () => clipboard()]) {
    refuse();
    legacy(false);
    const view = render(<Snippet text="Connect to Sidevoice" label="Copy the message" />);
    const button = screen.getByRole("button", { name: "Copy the message" });
    await click("Copy the message");
    expect(button).toHaveAttribute("data-state", "failed");
    expect(window.getSelection()?.toString()).toBe("Connect to Sidevoice");
    // In words by the button, on a phone too, and the same said to a screen reader.
    expect(document.querySelector(".ui-copy-failed")).toHaveTextContent("Select and copy");
    expect(screen.getByRole("status")).toHaveTextContent("Select and copy");
    act(() => { vi.advanceTimersByTime(COPY_FEEDBACK_MS); });
    expect(button).toHaveAttribute("data-state", "failed");
    act(() => { vi.advanceTimersByTime(COPY_FAILED_MS - COPY_FEEDBACK_MS); });
    expect(button).not.toHaveAttribute("data-state");
    expect(document.querySelector(".ui-copy-failed")).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("");
    view.unmount();
    window.getSelection()?.removeAllRanges();
  }
});

test("a second copy before the first has gone shows its own result for the whole time again", async () => {
  clipboard(vi.fn(async () => {}));
  render(<Snippet text="npx sidevoice@latest pair-device" />);
  const button = screen.getByRole("button", { name: "Copy" });
  await click("Copy");
  act(() => { vi.advanceTimersByTime(COPY_FEEDBACK_MS - 100); });
  await click("Copy");
  act(() => { vi.advanceTimersByTime(COPY_FEEDBACK_MS - 1); });
  expect(button).toHaveAttribute("data-state", "copied");
  act(() => { vi.advanceTimersByTime(1); });
  expect(button).not.toHaveAttribute("data-state");
});

test("the design-system page can keep one in a state", () => {
  render(<><Snippet text="a" label="Copied one" feedback="copied" /><Snippet text="b" label="Failed one" feedback="failed" /></>);
  expect(screen.getByRole("button", { name: "Copied one" })).toHaveAttribute("data-state", "copied");
  expect(screen.getByRole("button", { name: "Failed one" })).toHaveAttribute("data-state", "failed");
});


/** styles/components.css, comments out. */
const css = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "../styles/components.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const declarations = (selector: string) => css.match(new RegExp("(?:^|[}\\s])" + selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*\\{([^}]*)\\}"))?.[1] ?? "";

test("on several lines, or one long line wrapping, the copy button stays at the top right, as tall as the first line", () => {
  const { container } = render(<Snippet text={"sidevoice pair \\\n  --machine studio.local \\\n  --name \"Studio\""} label="Copy the command" />);
  const snippet = container.querySelector(".ui-snippet")!;
  // The button follows the text in the row (the end, in either direction), and nothing else stands in the row's flow.
  expect(snippet.firstElementChild).toHaveClass("ui-snippet-text");
  expect(snippet.querySelector(":scope > .ui-copy-button")).toBe(screen.getByRole("button", { name: "Copy the command" }));
  // A row from the top: the button never centres on a block; the text takes the rest, wraps and scrolls once tall.
  expect(declarations(".ui-snippet")).toMatch(/display:\s*flex/);
  expect(declarations(".ui-snippet")).toMatch(/align-items:\s*flex-start/);
  expect(declarations(".ui-snippet-text")).toMatch(/flex:\s*1/);
  expect(declarations(".ui-snippet-text")).toMatch(/white-space:\s*pre-wrap/);
  expect(declarations(".ui-snippet-text")).toMatch(/overflow:\s*auto/);
  // 6px above and below a 20px line: the first line stands as tall as the 32px button beside it.
  expect(declarations(".ui-snippet-text")).toMatch(/padding:\s*6px 0/);
  expect(declarations(".ui-snippet-text")).toMatch(/calc\(1\.25rem/);
});
