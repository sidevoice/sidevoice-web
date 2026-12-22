import { afterEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { DropdownMenu, DropdownMenuGroup, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuSub } from "./DropdownMenu";
import { Tooltip } from "./Tooltip";

afterEach(() => { cleanup(); delete document.documentElement.dataset.input; });

const trigger = <button type="button">More</button>;

test("a separator is a separator, and a destructive item has its icon (hidden from a screen reader) and the danger mark", async () => {
  const remove = vi.fn();
  render(<DropdownMenu label="Options for Fix the bug" trigger={trigger} defaultOpen>
    <DropdownMenuItem icon={<svg data-testid="edit" />}>Rename</DropdownMenuItem>
    <DropdownMenuSeparator />
    <DropdownMenuItem danger icon={<svg data-testid="unlink" />} onSelect={remove}>Remove from this device</DropdownMenuItem>
  </DropdownMenu>);
  const menu = screen.getByRole("menu", { name: "Options for Fix the bug" });
  const parts = [...menu.querySelector(".ui-menu-scroll")!.children].map((node) => node.getAttribute("role"));
  expect(parts).toEqual(["menuitem", "separator", "menuitem"]);
  const item = screen.getByRole("menuitem", { name: "Remove from this device" });
  expect(item).toHaveAttribute("data-danger");
  // The icon is drawn before the label and hidden from a screen reader; the name is the label alone.
  expect(item.querySelector(".ui-menu-item-icon")).toContainElement(screen.getByTestId("unlink"));
  expect(item.querySelector(".ui-menu-item-icon")).toHaveAttribute("aria-hidden", "true");
  expect(screen.getByRole("menuitem", { name: "Rename" })).not.toHaveAttribute("data-danger");
  await act(async () => { fireEvent.click(item); });
  expect(remove).toHaveBeenCalledOnce();
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
});

test("a group's heading names the group", () => {
  render(<DropdownMenu label="Options" trigger={trigger} defaultOpen>
    <DropdownMenuGroup label="Conversation"><DropdownMenuItem>Rename</DropdownMenuItem></DropdownMenuGroup>
    <DropdownMenuGroup><DropdownMenuItem>Details</DropdownMenuItem></DropdownMenuGroup>
  </DropdownMenu>);
  expect(screen.getByRole("group", { name: "Conversation" })).toContainElement(screen.getByRole("menuitem", { name: "Rename" }));
  // A group with no heading is named by nothing; its heading is never an item.
  const groups = screen.getAllByRole("group");
  expect(groups[1]).not.toHaveAttribute("aria-labelledby");
  expect(screen.getAllByRole("menuitem")).toHaveLength(2);
});

test("opened from the keys it shows at once (no motion); opened by a press it moves", async () => {
  render(<DropdownMenu label="Options" trigger={trigger}><DropdownMenuItem>Rename</DropdownMenuItem></DropdownMenu>);
  const button = screen.getByRole("button", { name: "Options" });
  button.focus();
  await act(async () => { fireEvent.keyDown(button, { key: "Enter" }); });
  expect(screen.getByRole("menu")).toHaveAttribute("data-keyboard");
  await act(async () => { fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" }); });
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  // jsdom has no PointerEvent: a mouse event of that type carries the button Radix reads.
  await act(async () => { fireEvent(button, new MouseEvent("pointerdown", { bubbles: true, cancelable: true, button: 0 })); });
  expect(screen.getByRole("menu")).not.toHaveAttribute("data-keyboard");
});

test("a submenu opens beside its item from the keys and goes back with ArrowLeft", async () => {
  const title = vi.fn();
  render(<DropdownMenu label="Options" trigger={trigger} defaultOpen>
    <DropdownMenuItem>Rename</DropdownMenuItem>
    <DropdownMenuSub label="Copy"><DropdownMenuItem onSelect={title}>Title</DropdownMenuItem></DropdownMenuSub>
  </DropdownMenu>);
  const sub = screen.getByRole("menuitem", { name: "Copy" });
  expect(sub).toHaveAttribute("aria-haspopup", "menu");
  act(() => { sub.focus(); });
  await act(async () => { fireEvent.keyDown(sub, { key: "ArrowRight" }); });
  await waitFor(() => expect(screen.getAllByRole("menu")).toHaveLength(2));
  await act(async () => { fireEvent.keyDown(screen.getByRole("menuitem", { name: "Title" }), { key: "ArrowLeft" }); });
  await waitFor(() => expect(screen.getAllByRole("menu")).toHaveLength(1));
  // Chosen inside the submenu, an item closes the whole menu.
  await act(async () => { fireEvent.keyDown(sub, { key: "ArrowRight" }); });
  await waitFor(() => expect(screen.getAllByRole("menu")).toHaveLength(2));
  await act(async () => { fireEvent.click(screen.getByRole("menuitem", { name: "Title" })); });
  expect(title).toHaveBeenCalledOnce();
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
});

test("a submenu opened from the keys shows at once, as its parent", async () => {
  render(<DropdownMenu label="Options" trigger={trigger} defaultOpen>
    <DropdownMenuSub label="Copy"><DropdownMenuItem>Title</DropdownMenuItem></DropdownMenuSub>
  </DropdownMenu>);
  const sub = screen.getByRole("menuitem", { name: "Copy" });
  act(() => { sub.focus(); });
  await act(async () => { fireEvent.keyDown(sub, { key: "ArrowRight" }); });
  await waitFor(() => expect(screen.getAllByRole("menu")).toHaveLength(2));
  expect(screen.getAllByRole("menu")[1]).toHaveAttribute("data-keyboard");
});

/* A Tooltip around an item steers its own bubble by cancelling the trigger's events (a focus that is not the keyboard's, a
 * click): the item still highlights and is still chosen. */
test("an item wrapped in a Tooltip still highlights when the pointer focuses it, and is still chosen", async () => {
  // A press came last: focus is not the keyboard's, so the Tooltip cancels it for its bubble.
  document.documentElement.dataset.input = "pointer";
  const rename = vi.fn(), copy = vi.fn();
  render(<DropdownMenu label="Options" trigger={trigger} defaultOpen>
    <Tooltip action content="Every device shows the new name"><DropdownMenuItem onSelect={rename}>Rename</DropdownMenuItem></Tooltip>
    <Tooltip content="The conversation's title"><DropdownMenuItem onSelect={copy}>Copy title</DropdownMenuItem></Tooltip>
  </DropdownMenu>);
  const item = screen.getByRole("menuitem", { name: "Rename" });
  act(() => { item.focus(); });
  expect(item).toHaveAttribute("data-highlighted");
  // Not an action: its Tooltip cancels the click for its bubble; the item is chosen all the same.
  await act(async () => { fireEvent.click(screen.getByRole("menuitem", { name: "Copy title" })); });
  expect(copy).toHaveBeenCalledOnce();
  expect(rename).not.toHaveBeenCalled();
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
});
