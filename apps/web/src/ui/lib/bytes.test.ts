import { expect, test } from "vitest";
import { formatBytes } from "./bytes";

/* Sizes as people read them: decimal megabytes, gigabytes from 1 GB on, one decimal under 10, in the given language. */

test("megabytes, then gigabytes from 10⁹ bytes on; one decimal under 10", () => {
  expect(formatBytes(466e6, "en")).toBe("466 MB");
  expect(formatBytes(4.6e6, "en")).toBe("4.6 MB");
  expect(formatBytes(999e6, "en")).toBe("999 MB");
  expect(formatBytes(1e9, "en")).toBe("1 GB");
  expect(formatBytes(2.45e9, "en")).toBe("2.5 GB");
  expect(formatBytes(12.4e9, "en")).toBe("12 GB");
});

test("nothing is 0 MB; anything below a megabyte is 1 MB; no number is not a size", () => {
  expect(formatBytes(0, "en")).toBe("0 MB");
  expect(formatBytes(300_000, "en")).toBe("1 MB");
  expect(formatBytes(Number.NaN, "en")).toBe("0 MB");
  expect(formatBytes(-5, "en")).toBe("0 MB");
});

test("in the interface's language", () => {
  expect(formatBytes(4.6e6, "de")).toBe("4,6 MB");
  expect(formatBytes(1.2e9, "fr")).toBe("1,2 GB");
});
