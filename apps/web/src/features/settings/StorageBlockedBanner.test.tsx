import { afterEach, expect, test } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { StorageBlockedBanner } from "./StorageBlockedBanner";
import { RoomProvider } from "../../app/RoomProvider";
import { createRoomStore } from "../../state/room-store";

afterEach(() => cleanup());

/* A browser that blocks the page's site data: a warning at the top of the room's content, read out, with its ×; put away,
 * it stays away while the page is open (the cause is still there: the next start says it again). */
test("blocked storage is a warning with a ×, put away for as long as the page is open", () => {
  const store = createRoomStore();
  render(<RoomProvider store={store}><StorageBlockedBanner /></RoomProvider>);
  expect(document.getElementById("storage-blocked")).toBeNull();
  act(() => { store.patch({ storageBlocked: true }); });
  const notice = screen.getByRole("alert");
  expect(notice).toHaveAttribute("id", "storage-blocked");
  expect(notice).toHaveAttribute("data-tone", "warning");
  act(() => { screen.getByRole("button", { name: "Close notice" }).click(); });
  expect(document.getElementById("storage-blocked")).toBeNull();
  act(() => { store.patch({ storageBlocked: false }); });
  act(() => { store.patch({ storageBlocked: true }); });
  expect(document.getElementById("storage-blocked")).toBeNull();
});
