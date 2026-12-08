import { afterEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ContextMenu, ContextMenuGroup, ContextMenuItem, ContextMenuSeparator, ContextMenuSub } from "./ContextMenu";

afterEach(cleanup);

test("the secondary click on the row opens its options, and choosing one runs it", async () => {
  const close = vi.fn();
  render(<ContextMenu label="Options for Fix the bug" items={<ContextMenuItem danger icon={<svg />} onSelect={close}>Remove from this device</ContextMenuItem>}>
    <div data-testid="row">Fix the bug</div>
  </ContextMenu>);
  expect(screen.queryByRole("menu")).toBeNull();
  await act(async () => { fireEvent.contextMenu(screen.getByTestId("row")); });
  expect(screen.getByRole("menu", { name: "Options for Fix the bug" })).toBeInTheDocument();
  const item = screen.getByRole("menuitem", { name: "Remove from this device" });
  expect(item).toHaveAttribute("data-danger");
  await act(async () => { fireEvent.click(item); });
  // It blinks once (120ms) before it closes and runs the choice.
  await waitFor(() => expect(close).toHaveBeenCalledOnce());
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
});

test("from the keyboard (Shift+F10 or the menu key reach the row's button as a context menu): it opens, Escape closes it, and focus goes back", async () => {
  render(<ContextMenu label="Options for Fix the bug" items={<ContextMenuItem onSelect={() => {}}>Remove from this device</ContextMenuItem>}>
    <div data-testid="row"><button type="button">Fix the bug</button></div>
  </ContextMenu>);
  const button = screen.getByRole("button", { name: "Fix the bug" });
  button.focus();
  await act(async () => { fireEvent.contextMenu(button); });
  expect(screen.getByRole("menu")).toBeInTheDocument();
  await act(async () => { fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" }); });
  expect(screen.queryByRole("menu")).toBeNull();
  // The menu hands focus back once it has closed, a frame later: on a loaded runner that is after the line above.
  await waitFor(() => expect(button).toHaveFocus());
});

test("chosen inside a submenu, an item blinks, runs, and closes the whole menu, its parent too", async () => {
  const transcript = vi.fn();
  render(<ContextMenu label="Options for Fix the bug" items={<>
    <ContextMenuGroup label="Conversation">
      <ContextMenuSub label="Copy"><ContextMenuItem onSelect={transcript}>Transcript</ContextMenuItem></ContextMenuSub>
    </ContextMenuGroup>
    <ContextMenuSeparator />
    <ContextMenuItem danger icon={<svg />}>Remove from this device</ContextMenuItem>
  </>}>
    <div data-testid="row">Fix the bug</div>
  </ContextMenu>);
  await act(async () => { fireEvent.contextMenu(screen.getByTestId("row")); });
  expect(screen.getByRole("group", { name: "Conversation" })).toBeInTheDocument();
  expect(screen.getByRole("separator")).toBeInTheDocument();
  const sub = screen.getByRole("menuitem", { name: "Copy" });
  act(() => { sub.focus(); });
  await act(async () => { fireEvent.keyDown(sub, { key: "ArrowRight" }); });
  await waitFor(() => expect(screen.getAllByRole("menu")).toHaveLength(2));
  const item = screen.getByRole("menuitem", { name: "Transcript" });
  await act(async () => { fireEvent.click(item); });
  expect(item).toHaveAttribute("data-blink");
  // A second click inside the blink is not a second choice.
  await act(async () => { fireEvent.click(item); });
  await waitFor(() => expect(transcript).toHaveBeenCalledOnce());
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  expect(transcript).toHaveBeenCalledOnce();
});

test("a choice made stands if the menu is closed during its blink", async () => {
  const remove = vi.fn();
  render(<ContextMenu label="Options for Fix the bug" items={<ContextMenuItem danger icon={<svg />} onSelect={remove}>Remove from this device</ContextMenuItem>}>
    <div data-testid="row">Fix the bug</div>
  </ContextMenu>);
  await act(async () => { fireEvent.contextMenu(screen.getByTestId("row")); });
  await act(async () => { fireEvent.click(screen.getByRole("menuitem", { name: "Remove from this device" })); });
  await act(async () => { fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" }); });
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  await waitFor(() => expect(remove).toHaveBeenCalledOnce());
});

test("a context menu's submenu opens with no motion, as the menu does", async () => {
  render(<ContextMenu label="Options" items={<ContextMenuSub label="Copy"><ContextMenuItem>Title</ContextMenuItem></ContextMenuSub>}>
    <div data-testid="row">Fix the bug</div>
  </ContextMenu>);
  await act(async () => { fireEvent.contextMenu(screen.getByTestId("row")); });
  const sub = screen.getByRole("menuitem", { name: "Copy" });
  act(() => { sub.focus(); });
  await act(async () => { fireEvent.keyDown(sub, { key: "ArrowRight" }); });
  await waitFor(() => expect(screen.getAllByRole("menu")).toHaveLength(2));
  for (const menu of screen.getAllByRole("menu")) expect(menu).toHaveAttribute("data-kind", "context");
});

test("an item that opens something else can keep focus from going back to the row once the menu has closed", async () => {
  const keep = vi.fn((event: Event) => event.preventDefault());
  render(<ContextMenu label="Options" onCloseAutoFocus={keep} items={<ContextMenuItem onSelect={() => {}}>Rename</ContextMenuItem>}>
    <div data-testid="row"><button type="button">Fix the bug</button><input aria-label="Name" /></div>
  </ContextMenu>);
  await act(async () => { fireEvent.contextMenu(screen.getByTestId("row")); });
  await act(async () => { fireEvent.click(screen.getByRole("menuitem", { name: "Rename" })); });
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  const field = screen.getByRole("textbox", { name: "Name" });
  field.focus();
  // The menu's hand-back is a frame later: it was asked (and refused), so focus stays where the field took it.
  await waitFor(() => expect(keep).toHaveBeenCalledOnce());
  expect(field).toHaveFocus();
});
