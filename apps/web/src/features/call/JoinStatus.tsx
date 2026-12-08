import { useRoomStore } from "../../state/room-store";
import { Alert, StatusDot } from "@sidevoice/ui/primitives";
import { HostMismatchHelp } from "../pairing/HostMismatchHelp";

/**
 * The single line that accompanies a join: one step at a time, above the call controls, where the
 * person just tapped. It disappears the moment the call is up, and a failure stays in its place
 * with what to do about it. The download modal is a different thing: it belongs to the long steps.
 * Before any tap it can hold one standing note — no machine to talk to — which is not a step and
 * so has no progress dot. A failure takes the line's place as an Alert (danger: the icon and the ring, not the colour
 * alone), its raw text, when it has any, behind its Details; the line's region reads it out.
 * That the device is paired with no machine at all the stage itself says (features/pairing/Unpaired.tsx), so the line says it
 * to assistive tech only.
 *
 * A paired machine that answered under another name than the address used (a reverse proxy that does not pass the original Host
 * on) is told, with its cause and the line that fixes it, as an alert (warning as a standing note, danger as a failed join): a
 * note that has something to do is not a line to read past.
 */
export function JoinStatus() {
  const join = useRoomStore((state) => state.join);
  const unpaired = !!join?.unpaired;
  const line = join
    ? { text: join.text, state: join.failed ? "failed" as const : join.note ? "note" as const : "busy" as const, details: join.details } : null;
  return (
    <div
      id="join-status"
      className="join-status"
      role={line?.state === "failed" ? "alert" : "status"}
      aria-live="polite"
      data-state={line?.state ?? ""}
      data-help={join?.mismatch ? "" : undefined}
      hidden={!line}
    >
      {line ? line.state === "failed" ? <Alert tone="danger" failure={{ text: line.text, details: line.details }} footer={join?.mismatch ? <HostMismatchHelp /> : undefined} />
        : join?.mismatch ? <Alert tone="warning" title={line.text} footer={<HostMismatchHelp />} />
        : <>
          {line.state === "note" ? null : <StatusDot kind="accent" size="sm" live="blink" className="join-status-dot" />}
          <span className={unpaired ? "sr-only" : undefined}>{line.text}</span>
        </> : null}
    </div>
  );
}
