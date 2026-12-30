import type { MachineTransport } from "./types";

/* The browser's way to a machine: its own `fetch`, which takes the certificates the browser trusts and cannot be told to take
 * one key and no other. So a browser reaches a machine on this computer, one it was served by, or one behind a public name. */
export function browserMachines(): MachineTransport {
  return { fetch: () => (input, init) => fetch(input, init) };
}
