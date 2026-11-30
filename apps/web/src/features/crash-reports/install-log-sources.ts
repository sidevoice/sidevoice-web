import { host } from "../../host";
import type { MachineView } from "../../state/room-types";
import { appLogSource } from "./app-log-source";
import { coreLogSource } from "./core-log-source";
import type { LogPiece } from "./log-model";
import { mergedLogSource, type MergedPart } from "./merged-log-source";
import { installLogSources, type LogPlace, type LogSource, type LogSources } from "./log-sources";

/* What this page can read of the logs, by place. Each place is one stream: its pieces' lines merged by time (merged-log-source.ts).
 *   - a paired machine: its core's log and its connector's, over the pairing (`GET /api/logs`, `?source=connector`), from any device.
 *   - this device: the app's own log, where the app serves it (`host().appLog`), and, where the app hosts a core (its local machine
 *     is paired), that core's and its connector's over that local pairing; a browser has none of them. */

/** The core's and the connector's logs of the machine paired as `fp`. */
const machineParts = (fp: string): MergedPart[] => (["core", "connector"] as const).map((piece) => ({
  piece,
  source: coreLogSource((path, signal) => {
    const fetchHost = window.sidevoiceActions?.hostFetch;
    if (!fetchHost) return Promise.reject(new Error("unreachable"));
    return fetchHost(fp, path, { signal, cache: "no-store", headers: { accept: "application/json" } });
  }, piece),
}));

const place = (parts: MergedPart[]) => parts.length === 0 ? null : parts.length === 1 ? parts[0].source : mergedLogSource(parts);

export function webLogSources(machines: () => readonly MachineView[]): LogSources {
  return {
    open(at: LogPlace): LogSource | null {
      if (at.kind === "device") {
        const bridge = host().appLog;
        const local = machines().find((machine) => machine.local)?.pairingId;
        return place([...(bridge ? [{ piece: "app" as LogPiece, source: appLogSource(bridge) }] : []), ...(local ? machineParts(local) : [])]);
      }
      const fp = machines().find((machine) => machine.id === at.id)?.pairingId;
      return fp ? place(machineParts(fp)) : null;
    },
  };
}

/** Makes the page's logs what the viewer reads; returns how to take them away. */
export const installWebLogSources = (machines: () => readonly MachineView[]) => installLogSources(webLogSources(machines));
