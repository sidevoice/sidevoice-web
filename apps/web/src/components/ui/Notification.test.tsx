import { useLayoutEffect, useRef, useState } from "react";
import { afterEach, expect, onTestFinished, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Button } from "./Button";
import { NOTIFICATION_LEAVE_MS, NOTIFICATION_LEAVE_QUIET_MS, Notification, NotificationRegion, useNotificationPresence } from "./Notification";

/* Said outside the page's flow, for the person to act on or put away: an icon in its tone, its words (cut short before its
 * action), at most one action and a ×; a pill on one line, a card on two. Said in a NotificationRegion, the "Notifications"
 * landmark with a polite live region that is in the page before anything is said in it. It comes and goes softly, held
 * while it leaves, and focus in it as it goes moves on to the page's main region. */

afterEach(() => { cleanup(); localStorage.removeItem("sidevoice.settings"); delete document.documentElement.dataset.motion; vi.useRealTimers(); });

const noop = () => {};

test("its parts: the tone's icon, its words, its action, then × named Close notice by default; a pill on one line", () => {
  const { container } = render(<Notification action={<Button variant="secondary" size="sm">Restart</Button>} onDismiss={noop}>Sidevoice 0.4.0 is ready</Notification>);
  const box = container.querySelector<HTMLElement>(".ui-notification")!;
  expect(box).toHaveAttribute("data-tone", "accent");
  expect(box).toHaveAttribute("data-lines", "1");
  expect(box).toHaveAttribute("data-action", "");
  expect([...box.children].map((child) => child.className.split(" ")[0])).toEqual(["ui-notification-icon", "ui-notification-message", "ui-notification-action", "ui-button"]);
  expect(box.querySelector(".ui-notification-icon")).toHaveAttribute("aria-hidden", "true");
  expect(box.querySelector(".ui-notification-icon svg")).not.toBeNull();
  // Its words, whole in the page however short they are drawn; never a native title (one tooltip in the app: Truncate's,
  // while it is cut — jsdom lays nothing out, so nothing is cut here).
  expect(box.querySelector(".ui-notification-text")).toHaveTextContent(/^Sidevoice 0\.4\.0 is ready$/);
  expect(box.querySelector(".ui-notification-text")).not.toHaveAttribute("title");
  expect(box.querySelector(".ui-notification-text")).not.toHaveAttribute("data-cut");
  expect(box.lastElementChild).toBe(screen.getByRole("button", { name: "Close notice" }));
  // Not a live region of its own, nor a landmark: its region is.
  expect(box).not.toHaveAttribute("role");
});

test("a card where it may take two lines, or says a title over a body; no action, no × unless asked", () => {
  const { container, rerender } = render(<Notification lines={2}>A new version of Sidevoice is ready</Notification>);
  const box = () => container.querySelector<HTMLElement>(".ui-notification")!;
  expect(box()).toHaveAttribute("data-lines", "2");
  expect(box().querySelector("button")).toBeNull();
  expect(box()).not.toHaveAttribute("data-action");
  rerender(<Notification title="Sidevoice 0.4.0 is ready">Restart when the call ends.</Notification>);
  expect(box()).toHaveAttribute("data-lines", "2");
  expect(box().querySelector(".ui-notification-title")).toHaveTextContent("Sidevoice 0.4.0 is ready");
  rerender(<Notification title="Sidevoice 0.4.0 is ready" />);
  expect(box()).toHaveAttribute("data-lines", "1");
});

test("its own icon over the tone's; its words' id for its action's description; its × in the interface's language", () => {
  localStorage.setItem("sidevoice.settings", JSON.stringify({ ui_language: "es" }));
  render(<Notification tone="positive" icon={<svg data-own="" />} messageId="words" onDismiss={noop}
    action={<Button variant="secondary" size="sm" aria-describedby="words">Reiniciar</Button>}>Sidevoice 0.4.0 está listo</Notification>);
  expect(document.querySelector("[data-own]")).not.toBeNull();
  expect(screen.getByRole("button", { name: "Reiniciar", description: "Sidevoice 0.4.0 está listo" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Cerrar aviso" })).toBeInTheDocument();
});

test("leaving: out of reach while it goes", () => {
  const { container } = render(<Notification leaving onDismiss={noop}>Gone</Notification>);
  const box = container.querySelector(".ui-notification")!;
  expect(box).toHaveAttribute("data-leaving");
  expect(box).toHaveAttribute("inert");
});

test("its region: the Notifications landmark, its polite live region in the page first and what it says in it on the next commit", () => {
  // What the live region held as each commit reached the page (a layout effect runs once its commit is in the DOM).
  const seen: number[] = [];
  function Probe() { useLayoutEffect(() => { seen.push(document.querySelector(".ui-notification-live")!.childElementCount); }); return null; }
  render(<><NotificationRegion><Notification>Said</Notification></NotificationRegion><Probe /></>);
  const region = screen.getByRole("region", { name: "Notifications" });
  expect(region.tagName).toBe("SECTION");
  const live = within(region).getByRole("status");
  expect(live).toHaveAttribute("aria-atomic", "false");
  expect(live).toContainElement(document.querySelector(".ui-notification"));
  // The first commit drew the region alone, empty; what it says came on the next.
  expect(seen[0]).toBe(0);
});

test("its region is named in the interface's language, or as its caller says", () => {
  localStorage.setItem("sidevoice.settings", JSON.stringify({ ui_language: "es" }));
  const { rerender } = render(<NotificationRegion />);
  expect(screen.getByRole("region", { name: "Notificaciones" })).toBeInTheDocument();
  rerender(<NotificationRegion label="Actualizaciones" />);
  expect(screen.getByRole("region", { name: "Actualizaciones" })).toBeInTheDocument();
});

/** A notification shown or not by a button, as a caller holds it (useNotificationPresence). */
function Held({ instant = false }: { instant?: boolean }) {
  const [shown, setShown] = useState<string | null>("First");
  const box = useRef<HTMLDivElement>(null);
  const { item, leaving } = useNotificationPresence(shown, box, { instant });
  return <main>
    <button type="button" onClick={() => setShown(null)}>off</button>
    <button type="button" onClick={() => setShown("Second")}>on</button>
    {item && <Notification ref={box} leaving={leaving} onDismiss={() => setShown(null)}>{item}</Notification>}
  </main>;
}
const box = () => document.querySelector<HTMLElement>(".ui-notification");

test("held while it leaves (its way out), then gone; another arriving meanwhile shows at once", () => {
  vi.useFakeTimers();
  render(<Held />);
  fireEvent.click(screen.getByRole("button", { name: "off" }));
  expect(box()).toHaveAttribute("data-leaving");
  expect(box()).toHaveTextContent("First");
  act(() => { vi.advanceTimersByTime(NOTIFICATION_LEAVE_MS - 1); });
  expect(box()).not.toBeNull();
  act(() => { vi.advanceTimersByTime(1); });
  expect(box()).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "on" }));
  fireEvent.click(screen.getByRole("button", { name: "off" }));
  fireEvent.click(screen.getByRole("button", { name: "on" }));
  expect(box()).not.toHaveAttribute("data-leaving");
  act(() => { vi.advanceTimersByTime(NOTIFICATION_LEAVE_MS * 2); });
  expect(box()).toHaveTextContent("Second");
});

test("a quicker fade where the page holds still; at once under reduced motion (the page cuts every animation there), or when it has no way out", () => {
  vi.useFakeTimers();
  document.documentElement.dataset.motion = "still";
  render(<Held />);
  fireEvent.click(screen.getByRole("button", { name: "off" }));
  act(() => { vi.advanceTimersByTime(NOTIFICATION_LEAVE_QUIET_MS - 1); });
  expect(box()).toHaveAttribute("data-leaving");
  act(() => { vi.advanceTimersByTime(1); });
  expect(box()).toBeNull();
  cleanup();
  const matchMedia = window.matchMedia;
  window.matchMedia = ((media: string) => ({ ...matchMedia(media), matches: media.includes("reduce") })) as typeof window.matchMedia;
  onTestFinished(() => { window.matchMedia = matchMedia; });
  render(<Held />);
  fireEvent.click(screen.getByRole("button", { name: "off" }));
  act(() => { vi.advanceTimersByTime(0); });
  expect(box()).toBeNull();
  window.matchMedia = matchMedia;
  cleanup();
  delete document.documentElement.dataset.motion;
  render(<Held instant />);
  fireEvent.click(screen.getByRole("button", { name: "off" }));
  act(() => { vi.advanceTimersByTime(0); });
  expect(box()).toBeNull();
});

test("focus in it as it goes — its × pressed — moves on to the page's main region, never to nothing", () => {
  vi.useFakeTimers();
  render(<Held />);
  const close = screen.getByRole("button", { name: "Close notice" });
  act(() => close.focus());
  fireEvent.click(close);
  expect(document.activeElement).toBe(screen.getByRole("main"));
  act(() => { vi.advanceTimersByTime(NOTIFICATION_LEAVE_MS); });
  expect(box()).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole("main"));
});

test("unheld, a notification its × takes away at once still sends the focus it held to the main region", async () => {
  function Unheld() {
    const [shown, setShown] = useState(true);
    return <main>{shown && <Notification onDismiss={() => setShown(false)}>Said</Notification>}</main>;
  }
  render(<Unheld />);
  const close = screen.getByRole("button", { name: "Close notice" });
  act(() => close.focus());
  fireEvent.click(close);
  expect(box()).toBeNull();
  await act(async () => { await new Promise((resolve) => requestAnimationFrame(() => resolve(null))); });
  expect(document.activeElement).toBe(screen.getByRole("main"));
});
