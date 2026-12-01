import { act, cleanup, render } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { MicrophoneIcon } from "./Icons";
import { applyIconSet, loadIconSet } from "./icon-sets";

/* A candidate whose file cannot be loaded (offline, a stale deploy): today's drawing stays, nothing throws, and asking for it
 * again does not reject either. */
vi.mock("./sets/tabler", () => { throw new Error("offline"); });

afterEach(() => { cleanup(); applyIconSet(document.documentElement, "current"); });

test("a set that fails to load leaves today's drawing", async () => {
  const { container, rerender } = render(<MicrophoneIcon />);
  await act(async () => { applyIconSet(document.documentElement, "tabler"); });
  await act(async () => { await loadIconSet("tabler"); });
  rerender(<MicrophoneIcon size={20} />);
  const svg = container.querySelector("svg")!;
  expect(svg).not.toHaveAttribute("data-icon-set");
  expect(svg).toHaveAttribute("width", "20");
  await expect(loadIconSet("tabler")).resolves.toBeUndefined();
});
