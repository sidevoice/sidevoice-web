import { useRef } from "react";
import type { MessageKey } from "../../i18n/locales/en";
import type { MachineView } from "../../state/room-types";
import {
  ADDRESS_DUPLICATE, ADDRESS_FULL, ADDRESS_INSECURE, ADDRESS_INVALID, ADDRESS_LAST, ADDRESS_LOOPBACK, ADDRESS_NOT_THIS_MACHINE, ADDRESS_TOO_LONG, MAX_PAIRING_URLS,
  PAIRING_HTTP_BLOCKED, PAIRING_HTTP_PRIVATE,
} from "../../services/device-pairing.js";
import { MachineAddressList, type AddressCheck, type AddressProblem } from "./MachineAddressList";

/* A machine's addresses (web#592), the section of a remote machine's page: the list this device keeps of where the machine can
 * be reached, which the person edits in place — add, change, remove, undo — without pairing again. The list is this app's own
 * (nothing is asked of the machine); every address is tried whenever the machine is looked for, and none is kept before the
 * machine answers there as itself. MachineAddressList draws it; this is what connects it to the machine's page and the app's
 * actions, and says what each refusal means. */

const FIELD_ERRORS: Record<string, MessageKey> = {
  [ADDRESS_INVALID]: "pairing.addressInvalid", [ADDRESS_INSECURE]: "pairing.addressInsecure", [PAIRING_HTTP_BLOCKED]: "pairing.httpBlocked",
  [ADDRESS_DUPLICATE]: "addresses.duplicate", [ADDRESS_FULL]: "addresses.full", [ADDRESS_LAST]: "addresses.lastOne", [ADDRESS_LOOPBACK]: "addresses.loopback",
  [ADDRESS_TOO_LONG]: "addresses.tooLong", [ADDRESS_NOT_THIS_MACHINE]: "addresses.notThisMachine",
};

/** What the app's refusal (device-pairing.js: its `code`) is to say, and where: under the field, with the proxy's fix for `host-mismatch`, or as the one choice that is the person's. */
export function problemOf(error: unknown): AddressProblem {
  const { code, signedHost, usedHost } = (error ?? {}) as { code?: string; signedHost?: unknown; usedHost?: unknown };
  if (code === "host-mismatch" && typeof signedHost === "string" && typeof usedHost === "string") return { kind: "hostMismatch", host: signedHost, address: usedHost };
  if (code === PAIRING_HTTP_PRIVATE) return { kind: "httpPrivate" };
  return { kind: "field", key: (code && FIELD_ERRORS[code]) || "addresses.failed" };
}

/** What a removal left, to put back as it was (`restoreMachineAddress`): the address, its place in the stored list, whether it answered last. */
type Removed = { url: string; index: number; last: boolean };

/** The section of a remote machine's page: its addresses. */
export function MachineAddresses({ machine, name }: { machine: MachineView; name: string }) {
  const fp = machine.pairingId ?? "";
  const removed = useRef<Removed | null>(null);
  if (!machine.pairingId || machine.local || machine.revoked) return null;
  const actions = () => window.sidevoiceActions;
  const addresses = machine.addresses ?? [];
  // Those it is reached by: what its pairing lists as usable (plain http to a private address, without consent, is stored but not usable).
  const reached = machine.urls ?? [];
  const headingId = "host-addresses-" + machine.id;
  return <section className="host-section host-addresses" aria-labelledby={headingId}>
    <MachineAddressList machine={name} headingId={headingId} addresses={addresses} lastUrl={machine.lastUrl ?? null}
      usable={addresses.filter((url) => reached.includes(url))} count={Math.max(addresses.length, machine.addressCount ?? 0)} max={MAX_PAIRING_URLS}
      check={async (url): Promise<AddressCheck> => (await actions()?.checkMachineAddress?.(fp, url)) ?? { status: "unreachable" }}
      save={async (text, options) => {
        try {
          const add = actions()?.addMachineAddress;
          if (!add) throw new Error("unavailable");
          return await add(fp, text, options);
        } catch (error) { throw problemOf(error); }
      }}
      remove={async (url) => {
        try {
          const remove = actions()?.removeMachineAddress;
          if (!remove) throw new Error("unavailable");
          removed.current = await remove(fp, url);
        } catch (error) { throw problemOf(error); }
      }}
      restore={async (url) => {
        const entry = removed.current;
        removed.current = null;
        if (!entry || entry.url !== url) throw new Error("nothing to restore");
        await actions()?.restoreMachineAddress?.(fp, entry);
      }} />
  </section>;
}
