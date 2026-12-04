import { afterEach, expect, test, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { FloatingCardSettings } from "./FloatingCardSettings";
import { RoomProvider } from "../../app/RoomProvider";
import { createRoomStore } from "../../state/room-store";
import { translator } from "../../i18n/translator";

vi.mock("../../services/room-session-controller.js", () => ({}));
afterEach(() => { delete (window as { __sidevoiceHost?: unknown }).__sidevoiceHost; localStorage.clear(); });

function inApp(callControls: Record<string, unknown>) {
  Object.defineProperty(window, "__sidevoiceHost", { configurable: true, value: { host: { callControls } } });
}
const base = () => ({
  settings: vi.fn(async () => ({ alwaysShown: false })),
  setAlwaysShown: vi.fn(async (alwaysShown: boolean) => ({ alwaysShown })),
});

test("a starting size drops the custom size, then every change previews the card", async () => {
  const bridge = { ...base(), clearSize: vi.fn(async () => undefined), preview: vi.fn() };
  inApp(bridge);
  render(<RoomProvider store={createRoomStore()}><FloatingCardSettings t={translator("en")} /></RoomProvider>);
  fireEvent.click(screen.getByRole("radio", { name: "Large" }));
  await waitFor(() => expect(bridge.preview).toHaveBeenCalledTimes(1));
  expect(bridge.clearSize).toHaveBeenCalledTimes(1);
  fireEvent.click(await screen.findByRole("switch"));
  await waitFor(() => expect(bridge.preview).toHaveBeenCalledTimes(2));
});

test("an app without clearSize or preview still takes a starting size", async () => {
  inApp(base());
  render(<RoomProvider store={createRoomStore()}><FloatingCardSettings t={translator("en")} /></RoomProvider>);
  fireEvent.click(screen.getByRole("radio", { name: "Small" }));
  expect(JSON.parse(localStorage.getItem("sidevoice.floatingCard")!).size).toBe("s");
});

test("the first row turns the card off: the rest stays in view, disabled, and nothing previews", async () => {
  const bridge = { ...base(), settings: vi.fn(async () => ({ alwaysShown: false, enabled: true })), setEnabled: vi.fn(async (enabled: boolean) => ({ enabled })),
    setCorner: vi.fn(), resetPlace: vi.fn(), preview: vi.fn() };
  inApp(bridge);
  render(<RoomProvider store={createRoomStore()}><FloatingCardSettings t={translator("en")} /></RoomProvider>);
  const master = await screen.findByRole("switch", { name: "Show the floating card" });
  expect(master).toBeChecked();
  expect(screen.getByRole("radio", { name: /Card/ })).toBeEnabled();
  fireEvent.click(master);
  await waitFor(() => expect(bridge.setEnabled).toHaveBeenCalledWith(false));
  await waitFor(() => expect(screen.getByRole("radio", { name: /Picture in picture/ })).toBeDisabled());
  expect(screen.getByRole("radio", { name: "Large" })).toBeDisabled();
  expect(screen.getByRole("radio", { name: "Top left" })).toBeDisabled();
  expect(screen.getByRole("switch", { name: "Always show the call controls" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Reset size and position" })).toBeDisabled();
  expect(screen.getByText(/No card during calls/)).toBeInTheDocument();
  expect(bridge.preview).not.toHaveBeenCalled();
});

test("Always show the call controls sits right under Style, and the previews draw their controls only when it is on", async () => {
  const bridge = { ...base(), settings: vi.fn(async () => ({ alwaysShown: false })), preview: vi.fn() };
  inApp(bridge);
  render(<RoomProvider store={createRoomStore()}><FloatingCardSettings t={translator("en")} /></RoomProvider>);
  await screen.findByRole("switch", { name: "Always show the call controls" });
  const rows = [...document.querySelectorAll(".ui-row")].map((row) => row.textContent ?? "");
  expect(rows.findIndex((text) => text.includes("Always show the call controls"))).toBe(rows.findIndex((text) => text.includes("Style")) + 1);
  expect(document.querySelector(".fcp-card-controls")).toBeNull();
  fireEvent.click(await screen.findByRole("switch", { name: "Always show the call controls" }));
  await waitFor(() => expect(document.querySelectorAll(".fcp-card-controls, .fcp-compact")).toHaveLength(2));
  expect(document.querySelectorAll(".fcp-pip .fcp-actions")).toHaveLength(1);
  // Just the avatar: the compact card right under the creature, one title line over the four controls.
  const compact = document.querySelector(".fcp-compact")!;
  expect(compact.previousElementSibling).toHaveClass("fcp-avatar");
  expect(compact.querySelectorAll(".fcp-lines .fcp-line")).toHaveLength(1);
  expect(compact.querySelectorAll(".fcp-bar .fcp-dot")).toHaveLength(4);
  // Off again: the card stays up as a preview first (it would otherwise leave the screen), then shows its new state.
  fireEvent.click(screen.getByRole("switch", { name: "Always show the call controls" }));
  await waitFor(() => expect(bridge.setAlwaysShown).toHaveBeenLastCalledWith(false));
  expect(bridge.preview.mock.invocationCallOrder[bridge.preview.mock.calls.length - 2]).toBeLessThan(bridge.setAlwaysShown.mock.invocationCallOrder[1]);
  expect(document.querySelector(".fcp-card-controls")).toBeNull();
});

test("Reset size and position is always there to press, and leaving Settings ends a preview showing", async () => {
  const bridge = { ...base(), settings: vi.fn(async () => ({ alwaysShown: false, moved: false })), resetPlace: vi.fn(async () => undefined), preview: vi.fn(), endPreview: vi.fn() };
  inApp(bridge);
  const view = render(<RoomProvider store={createRoomStore()}><FloatingCardSettings t={translator("en")} /></RoomProvider>);
  expect(screen.getByRole("button", { name: "Reset size and position" })).toBeEnabled();
  view.unmount();
  expect(bridge.endPreview).toHaveBeenCalledTimes(1);
});

/* The styles and the corners are radio groups (RadioGroup): one Tab stop each, on the chosen one; an arrow moves to the next
 * and chooses it, through the same press a click is (a style shows the card, a corner is the app's to set); pressing the
 * chosen style again still shows the card. */
test("the styles and the corners are radio groups: one Tab stop each, the arrows choose the next, the chosen style pressed again shows the card", async () => {
  const bridge = { ...base(), settings: vi.fn(async () => ({ alwaysShown: false, corner: "tr" })), setCorner: vi.fn(async (corner: string) => ({ corner })), preview: vi.fn() };
  inApp(bridge);
  render(<RoomProvider store={createRoomStore()}><FloatingCardSettings t={translator("en")} /></RoomProvider>);
  const styles = within(screen.getByRole("radiogroup", { name: "Style" })).getAllByRole("radio");
  const pip = screen.getByRole("radio", { name: /Picture in picture/ });
  expect(pip).toHaveAttribute("aria-checked", "true");
  expect(styles.filter((style) => style.tabIndex === 0)).toEqual([pip]);
  fireEvent.click(pip);
  expect(bridge.preview).toHaveBeenCalledTimes(1);
  pip.focus();
  fireEvent.keyDown(pip, { key: "ArrowRight" });
  const avatar = styles[2];
  expect(avatar).toHaveFocus();
  await waitFor(() => expect(avatar).toHaveAttribute("aria-checked", "true"));
  expect(bridge.preview).toHaveBeenCalledTimes(2);
  expect(JSON.parse(localStorage.getItem("sidevoice.floatingCard")!).format).toBe("avatar");
  const topRight = await screen.findByRole("radio", { name: "Top right" });
  await waitFor(() => expect(topRight).toHaveAttribute("aria-checked", "true"));
  const corners = within(screen.getByRole("radiogroup", { name: "Preferred position" })).getAllByRole("radio");
  expect(corners.filter((corner) => corner.tabIndex === 0)).toEqual([topRight]);
  topRight.focus();
  fireEvent.keyDown(topRight, { key: "ArrowRight" });
  expect(corners[2]).toHaveFocus();
  expect(bridge.setCorner).toHaveBeenCalledWith("bl");
});
