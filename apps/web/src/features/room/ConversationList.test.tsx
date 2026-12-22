import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { RoomProvider } from "../../app/RoomProvider";
import { createRoomStore } from "../../state/room-store";
import { NARROW_QUERY } from "../../state/call-layout";
import { ConversationSidebar, OPEN_CONVERSATIONS } from "./ConversationSidebar";

// The room's own controller is not started: the store is the test's.
vi.mock("../../services/room-session-controller.js", () => ({}));

/* The conversation menu and renaming from it (sidevoice-web#158): two sections, Rename and, below a hairline, the removal; the
 * name edited in the row itself. */

const actions = { renameParticipant: vi.fn(async () => {}), closeParticipant: vi.fn(async () => {}), selectParticipant: vi.fn() };
beforeEach(() => {
  localStorage.clear();
  Object.values(actions).forEach((action) => action.mockClear());
  (window as unknown as { sidevoiceActions: unknown }).sidevoiceActions = actions;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); delete (window as unknown as { sidevoiceActions?: unknown }).sidevoiceActions; });

const person = (thread_id: string, title: string) =>
  ({ thread_id, title, available: true, reach: { state: "listening" }, node: "fp-1", machine: { host: "Laptop", id: "m1" }, harness: "claude" });

function seeded() {
  const store = createRoomStore();
  act(() => store.patch({
    machinesReady: true, pairings: [{ fp: "fp-1", host: "Laptop", urls: [], device_id: "d", paired_at: 1, revoked: false }],
    machineLinks: { "fp-1": { reach: "ok", via: "node" } }, callNode: "fp-1", ws: {}, sessionId: "s1",
    roomBinding: { thread_id: "t-login", title: "Fix the slow login", binding_id: "b1" },
    people: [person("t-login", "Fix the slow login"), person("t-backup", "Review the nightly backups")],
  } as never));
  return store;
}

/** The sidebar's row of a conversation, by its title (the header's avatars carry the same names). */
const row = (title: string) => [...document.querySelectorAll<HTMLElement>(".participant-row")].find((node) => node.textContent?.includes(title))!;
const openContext = async (title: string) => { await act(async () => { fireEvent.contextMenu(row(title).querySelector(".person")!); }); };
const choose = async (name: string) => { await act(async () => { fireEvent.click(screen.getByRole("menuitem", { name })); }); };
const field = () => screen.getByRole("textbox", { name: "Conversation name" }) as HTMLInputElement;
const renameFromContext = async (title: string) => {
  await openContext(title);
  await choose("Rename");
  await waitFor(() => expect(field()).toHaveFocus(), { timeout: 3000 });
};

test("the menu is two sections split by a hairline, Rename on top and the removal below, from the secondary click and from the ⋯", async () => {
  render(<RoomProvider store={seeded()}><main><ConversationSidebar /></main></RoomProvider>);
  await openContext("Review the nightly backups");
  const context = screen.getByRole("menu", { name: "Options for Review the nightly backups" });
  expect([...context.querySelector(".ui-menu-scroll")!.children].map((node) => node.getAttribute("role"))).toEqual(["menuitem", "separator", "menuitem"]);
  expect(within(context).getByRole("menuitem", { name: "Rename" })).not.toHaveAttribute("data-danger");
  // Today's removal, with today's honest label: it takes the conversation off this device and deletes nothing.
  expect(within(context).getByRole("menuitem", { name: "Remove from this device" })).toHaveAttribute("data-danger");
  await act(async () => { fireEvent.keyDown(context, { key: "Escape" }); });
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());

  const more = within(row("Review the nightly backups")).getByRole("button", { name: "Options for Review the nightly backups" });
  more.focus();
  await act(async () => { fireEvent.keyDown(more, { key: "Enter" }); });
  const dropdown = screen.getByRole("menu", { name: "Options for Review the nightly backups" });
  expect([...dropdown.querySelector(".ui-menu-scroll")!.children].map((node) => node.getAttribute("role"))).toEqual(["menuitem", "separator", "menuitem"]);
  await act(async () => { fireEvent.click(within(dropdown).getByRole("menuitem", { name: "Remove from this device" })); });
  expect(actions.closeParticipant).toHaveBeenCalledOnce();
  expect(actions.renameParticipant).not.toHaveBeenCalled();
});

test("Rename turns the row's title into a field with the name selected; Enter saves it and focus goes back to the row", async () => {
  render(<RoomProvider store={seeded()}><main><ConversationSidebar /></main></RoomProvider>);
  await renameFromContext("Review the nightly backups");
  const input = field();
  expect(input).toHaveValue("Review the nightly backups");
  // Not a `maxlength`: it counts UTF-16 units where the room counts characters, and would cut a paste without a word.
  expect(input).not.toHaveAttribute("maxlength");
  expect(input.selectionStart).toBe(0);
  expect(input.selectionEnd).toBe("Review the nightly backups".length);
  // The row is no button while its name is edited (a field cannot live in one) and offers no ⋯ then.
  const editing = input.closest<HTMLElement>(".participant-row")!;
  expect(editing.querySelector("button.person")).toBeNull();
  expect(within(editing).queryByRole("button", { name: /^Options for/ })).toBeNull();
  // The other conversation is untouched.
  expect(row("Fix the slow login").querySelector("button.person")).not.toBeNull();

  fireEvent.change(input, { target: { value: "  Nightly   backups " } });
  await act(async () => { fireEvent.keyDown(input, { key: "Enter" }); });
  expect(actions.renameParticipant).toHaveBeenCalledOnce();
  expect(actions.renameParticipant).toHaveBeenCalledWith(expect.stringContaining("t-backup"), "Nightly backups");
  expect(screen.queryByRole("textbox", { name: "Conversation name" })).toBeNull();
  await waitFor(() => expect(row("Review the nightly backups").querySelector(".person")).toHaveFocus());
});

test("Escape puts the edit away and sends nothing, and the sheet it is in is not put away with it", async () => {
  render(<RoomProvider store={seeded()}><main><ConversationSidebar /></main></RoomProvider>);
  await renameFromContext("Review the nightly backups");
  fireEvent.change(field(), { target: { value: "Something else" } });
  const escape = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
  await act(async () => { field().dispatchEvent(escape); });
  expect(escape.defaultPrevented).toBe(true);
  expect(screen.queryByRole("textbox", { name: "Conversation name" })).toBeNull();
  expect(actions.renameParticipant).not.toHaveBeenCalled();
  expect(row("Review the nightly backups").querySelector("button.person")).not.toBeNull();
});

test("an empty name is refused where it is typed: said under the field, kept open, nothing sent; correcting it clears the refusal", async () => {
  render(<RoomProvider store={seeded()}><main><ConversationSidebar /></main></RoomProvider>);
  await renameFromContext("Review the nightly backups");
  const input = field();
  fireEvent.change(input, { target: { value: "   " } });
  await act(async () => { fireEvent.keyDown(input, { key: "Enter" }); });
  const alert = screen.getByRole("alert");
  expect(alert).toHaveTextContent("Give the conversation a name.");
  expect(input).toHaveAttribute("aria-invalid", "true");
  expect(input.getAttribute("aria-describedby")).toBe(alert.id);
  expect(actions.renameParticipant).not.toHaveBeenCalled();
  expect(screen.getByRole("textbox", { name: "Conversation name" })).toBeInTheDocument();
  fireEvent.change(input, { target: { value: "Backups" } });
  expect(screen.queryByRole("alert")).toBeNull();
  expect(input).not.toHaveAttribute("aria-invalid");
  await act(async () => { fireEvent.keyDown(input, { key: "Enter" }); });
  expect(actions.renameParticipant).toHaveBeenCalledWith(expect.stringContaining("t-backup"), "Backups");
});

test("a name with a control or hidden character is refused the same way", async () => {
  render(<RoomProvider store={seeded()}><main><ConversationSidebar /></main></RoomProvider>);
  await renameFromContext("Review the nightly backups");
  fireEvent.change(field(), { target: { value: "bell\u0007" } });
  await act(async () => { fireEvent.keyDown(field(), { key: "Enter" }); });
  expect(screen.getByRole("alert")).toHaveTextContent("A name needs 1 to 80 characters, with no hidden or control characters.");
  expect(actions.renameParticipant).not.toHaveBeenCalled();
  // A zero-width space pasted in is no better: the room refuses it, so the page says so before it asks.
  fireEvent.change(field(), { target: { value: "Back\u200Bups" } });
  await act(async () => { fireEvent.keyDown(field(), { key: "Enter" }); });
  expect(screen.getByRole("alert")).toHaveTextContent("A name needs 1 to 80 characters, with no hidden or control characters.");
  expect(actions.renameParticipant).not.toHaveBeenCalled();
});

test("leaving the field saves a name that is valid and changed; one that is not, or is the same, is let go of and sends nothing", async () => {
  render(<RoomProvider store={seeded()}><main><ConversationSidebar /></main></RoomProvider>);
  await renameFromContext("Review the nightly backups");
  fireEvent.change(field(), { target: { value: "Backups" } });
  await act(async () => { fireEvent.blur(field()); });
  expect(actions.renameParticipant).toHaveBeenCalledWith(expect.stringContaining("t-backup"), "Backups");
  expect(screen.queryByRole("textbox", { name: "Conversation name" })).toBeNull();

  actions.renameParticipant.mockClear();
  await renameFromContext("Fix the slow login");
  await act(async () => { fireEvent.blur(field()); });
  expect(screen.queryByRole("textbox", { name: "Conversation name" })).toBeNull();

  await renameFromContext("Fix the slow login");
  fireEvent.change(field(), { target: { value: "" } });
  await act(async () => { fireEvent.blur(field()); });
  expect(screen.queryByRole("textbox", { name: "Conversation name" })).toBeNull();
  expect(actions.renameParticipant).not.toHaveBeenCalled();
});

test("Enter in the middle of an IME composition is the composition's, not a save", async () => {
  render(<RoomProvider store={seeded()}><main><ConversationSidebar /></main></RoomProvider>);
  await renameFromContext("Review the nightly backups");
  fireEvent.change(field(), { target: { value: "かいぎ" } });
  await act(async () => { fireEvent.keyDown(field(), { key: "Enter", isComposing: true }); });
  expect(actions.renameParticipant).not.toHaveBeenCalled();
  expect(field()).toBeInTheDocument();
});

test("a key that ends an IME composition on WebKit (Enter as 229, after the composition has ended) is the composition's too", async () => {
  render(<RoomProvider store={seeded()}><main><ConversationSidebar /></main></RoomProvider>);
  await renameFromContext("Review the nightly backups");
  fireEvent.change(field(), { target: { value: "会議" } });
  await act(async () => { fireEvent.keyDown(field(), { key: "Enter", keyCode: 229, isComposing: false }); });
  expect(actions.renameParticipant).not.toHaveBeenCalled();
  expect(field()).toBeInTheDocument();
  await act(async () => { fireEvent.keyDown(field(), { key: "Enter", keyCode: 13 }); });
  expect(actions.renameParticipant).toHaveBeenCalledWith(expect.stringContaining("t-backup"), "会議");
});

test("leaving the window (alt-tab, a notification) blurs the field but is not leaving it: the edit stays open, nothing is sent", async () => {
  render(<RoomProvider store={seeded()}><main><ConversationSidebar /></main></RoomProvider>);
  await renameFromContext("Review the nightly backups");
  fireEvent.change(field(), { target: { value: "Rev" } });
  const hasFocus = vi.spyOn(document, "hasFocus").mockReturnValue(false);
  await act(async () => { fireEvent.blur(field()); });
  expect(actions.renameParticipant).not.toHaveBeenCalled();
  expect(field()).toHaveValue("Rev");
  // Back in the window, leaving the field is leaving it.
  hasFocus.mockReturnValue(true);
  await act(async () => { fireEvent.blur(field()); });
  expect(actions.renameParticipant).toHaveBeenCalledWith(expect.stringContaining("t-backup"), "Rev");
});

test("an untouched field does not put the old name back over a rename made on another device meanwhile", async () => {
  const store = seeded();
  render(<RoomProvider store={store}><main><ConversationSidebar /></main></RoomProvider>);
  await renameFromContext("Review the nightly backups");
  // Another device renames it; the next poll changes the row while this field still holds the name it began with.
  await act(async () => { store.patch({ people: [person("t-login", "Fix the slow login"), person("t-backup", "Nightly backups")] } as never); });
  expect(field()).toHaveValue("Review the nightly backups");
  await act(async () => { fireEvent.keyDown(field(), { key: "Enter" }); });
  expect(actions.renameParticipant).not.toHaveBeenCalled();
  expect(screen.queryByRole("textbox", { name: "Conversation name" })).toBeNull();
  expect(row("Nightly backups").querySelector("button.person")).not.toBeNull();

  // Nor does leaving it; a name the person did change is theirs to send, the last rename wins.
  await renameFromContext("Nightly backups");
  await act(async () => { store.patch({ people: [person("t-login", "Fix the slow login"), person("t-backup", "Backups, renamed again")] } as never); });
  await act(async () => { fireEvent.blur(field()); });
  expect(actions.renameParticipant).not.toHaveBeenCalled();
  await renameFromContext("Backups, renamed again");
  fireEvent.change(field(), { target: { value: "Mine" } });
  await act(async () => { fireEvent.keyDown(field(), { key: "Enter" }); });
  expect(actions.renameParticipant).toHaveBeenCalledWith(expect.stringContaining("t-backup"), "Mine");
});

test("the limit is 80 characters, not 80 UTF-16 units: emoji count one each, and a paste over it is not cut but refused where it is typed", async () => {
  render(<RoomProvider store={seeded()}><main><ConversationSidebar /></main></RoomProvider>);
  await renameFromContext("Review the nightly backups");
  const long = "a".repeat(81);
  fireEvent.change(field(), { target: { value: long } });
  expect(field()).toHaveValue(long);
  expect(screen.getByRole("alert")).toHaveTextContent("A name needs 1 to 80 characters");
  await act(async () => { fireEvent.keyDown(field(), { key: "Enter" }); });
  expect(actions.renameParticipant).not.toHaveBeenCalled();
  // Back to the limit: the refusal goes and the name is sent whole.
  const emoji = "😀".repeat(80);
  fireEvent.change(field(), { target: { value: emoji } });
  expect(screen.queryByRole("alert")).toBeNull();
  await act(async () => { fireEvent.keyDown(field(), { key: "Enter" }); });
  expect(actions.renameParticipant).toHaveBeenCalledWith(expect.stringContaining("t-backup"), emoji);
});

test("the secondary click inside the field is the field's own: it does not open the row's menu", async () => {
  render(<RoomProvider store={seeded()}><main><ConversationSidebar /></main></RoomProvider>);
  await renameFromContext("Review the nightly backups");
  await act(async () => { fireEvent.contextMenu(field()); });
  expect(screen.queryByRole("menu")).toBeNull();
});

test("a conversation closed while its name is edited takes the field with it", async () => {
  const store = seeded();
  render(<RoomProvider store={store}><main><ConversationSidebar /></main></RoomProvider>);
  await renameFromContext("Review the nightly backups");
  await act(async () => { store.patch({ people: [person("t-login", "Fix the slow login")] } as never); });
  expect(screen.queryByRole("textbox", { name: "Conversation name" })).toBeNull();
});

test("on a phone the list is a sheet over the call: Escape in the field puts the edit away and leaves the sheet, a second Escape puts the sheet away", async () => {
  vi.spyOn(window, "matchMedia").mockImplementation((media: string) => ({
    media, matches: media === NARROW_QUERY, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  }) as unknown as MediaQueryList);
  render(<RoomProvider store={seeded()}><main><ConversationSidebar /></main></RoomProvider>);
  const sheet = document.getElementById("conversations")!;
  await act(async () => { window.dispatchEvent(new Event(OPEN_CONVERSATIONS)); });
  expect(sheet).toHaveAttribute("data-open");
  expect(sheet).toHaveAttribute("role", "dialog");
  await renameFromContext("Review the nightly backups");
  expect(sheet.contains(field())).toBe(true);
  await act(async () => { field().dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); });
  expect(screen.queryByRole("textbox", { name: "Conversation name" })).toBeNull();
  expect(sheet).toHaveAttribute("data-open");
  expect(actions.renameParticipant).not.toHaveBeenCalled();
  await act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); });
  expect(sheet).not.toHaveAttribute("data-open");
});
