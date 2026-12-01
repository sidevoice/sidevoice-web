import { afterEach, expect, test } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { startNativeMenuGuard } from "./native-menu";
import { ContextMenu, ContextMenuItem } from "../components/ui/ContextMenu";

/* The browser's own context menu never opens in the app: kept where a person types, and left to the app's own menu where
 * it offers one. `fireEvent` answers whether the event went on to its default (the browser's menu): false when it was
 * stopped. */
let stop: () => void = () => {};
// Only stopped here: what a test rendered is taken out by the setup's cleanup, which runs after this.
afterEach(() => stop());

function place(html: string) {
  document.body.innerHTML = html;
  return (selector: string) => document.querySelector<HTMLElement>(selector)!;
}
/** Whether the browser's menu would open on `target`. */
const nativeMenu = (target: Element, init: MouseEventInit = {}) => fireEvent.contextMenu(target, init);

test("on the app's chrome — a button, a row, a picture, plain text, a link, a checkbox — it never opens", () => {
  stop = startNativeMenuGuard();
  const $ = place(`<nav><button><svg><path/></svg>Settings</button></nav><div class="row"><span>Fix the bug</span></div>
    <img alt=""><p>Some words</p><a href="https://example.com">Docs</a><input type="checkbox"><select><option>One</option></select>`);
  for (const target of ["button", "svg path", ".row span", "img", "p", "a", "input[type=checkbox]", "select", "body"]) expect(nativeMenu($(target)), target).toBe(false);
});

test("read-only text a person may copy has none either, even selected (ours with Copy may come later)", () => {
  stop = startNativeMenuGuard();
  const $ = place(`<pre class="logview">line one</pre>`);
  const range = document.createRange();
  range.selectNodeContents($("pre"));
  document.getSelection()!.addRange(range);
  expect(nativeMenu($("pre"))).toBe(false);
  document.getSelection()!.removeAllRanges();
});

test("where a person types it stays: spelling, paste and the system's writing tools are its", () => {
  stop = startNativeMenuGuard();
  const $ = place(`<input><input type="search"><input type="email"><input type="password"><input readonly value="code"><textarea></textarea>
    <div contenteditable="true"><b>bold</b></div><div contenteditable=""><i>it</i></div><div contenteditable="false"><span>not</span></div>`);
  for (const target of ["input:not([type])", "input[type=search]", "input[type=email]", "input[type=password]", "input[readonly]", "textarea", "[contenteditable=true] b", "[contenteditable=''] i"])
    expect(nativeMenu($(target)), target).toBe(true);
  expect(nativeMenu($("[contenteditable=false] span"))).toBe(false);
});

test("where the app offers its own menu (a conversation row's options) that one opens, and the browser's does not", async () => {
  stop = startNativeMenuGuard();
  render(<ContextMenu label="Options for Fix the bug" items={<ContextMenuItem danger icon={<svg />} onSelect={() => {}}>Remove from this device</ContextMenuItem>}>
    <div data-testid="row"><button type="button">Fix the bug</button></div>
  </ContextMenu>);
  let native = true;
  await act(async () => { native = nativeMenu(screen.getByRole("button", { name: "Fix the bug" })); });
  expect(native).toBe(false);
  expect(screen.getByRole("menu", { name: "Options for Fix the bug" })).toBeInTheDocument();
});

test("a development build lets Alt with the secondary click through, to Inspect; a release does not", () => {
  const $ = place(`<button>Settings</button>`);
  stop = startNativeMenuGuard(document, { inspect: true });
  expect(nativeMenu($("button"), { altKey: true })).toBe(true);
  expect(nativeMenu($("button"))).toBe(false);
  stop();
  stop = startNativeMenuGuard();
  expect(nativeMenu($("button"), { altKey: true })).toBe(false);
});

test("stopped, the browser has its menu back", () => {
  const $ = place(`<button>Settings</button>`);
  stop = startNativeMenuGuard();
  stop();
  expect(nativeMenu($("button"))).toBe(true);
});
