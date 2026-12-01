import { afterEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { DropdownMenu, DropdownMenuGroup, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuSub } from "./DropdownMenu";

afterEach(cleanup);

const trigger = <button type="button">More</button>;

test("ordinary items, a separator, then the destructive item last, with its icon and the danger mark", async () => {
  const remove = vi.fn();
  render(<DropdownMenu label="Options for Fix the bug" trigger={trigger} defaultOpen>
    <DropdownMenuItem icon={<svg data-testid="edit" />}>Rename</DropdownMenuItem>
    <DropdownMenuSeparator />
    <DropdownMenuItem danger icon={<svg data-testid="unlink" />} onSelect={remove}>Remove from this device</DropdownMenuItem>
  </DropdownMenu>);
  const menu = screen.getByRole("menu", { name: "Options for Fix the bug" });
  const parts = [...menu.children].map((node) => node.getAttribute("role"));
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
