import { useRoomStore } from "../../state/room-store";
import { Alert, StatusDot } from "@sidevoice/ui/primitives";
import { useUnpairedLook } from "../../lib/unpaired-look";

/**
 * The single line that accompanies a join: one step at a time, above the call controls, where the
 * person just tapped. It disappears the moment the call is up, and a failure stays in its place
 * with what to do about it. The download modal is a different thing: it belongs to the long steps.
 * Before any tap it can hold one standing note — no machine to talk to — which is not a step and
 * so has no progress dot. A failure takes the line's place as an Alert (danger: the icon and the ring, not the colour
 * alone), its raw text, when it has any, behind its Details; the line's region reads it out.
 * That the device is paired with no machine at all may be said elsewhere instead (V11, open: lib/unpaired-look.ts): in the
 * room's notices (A), and the line says nothing; or by the stage itself (B), and the line says it to assistive tech only.
 */
export function JoinStatus() {
  const join = useRoomStore((state) => state.join);
  const look = useUnpairedLook();
  const elsewhere = !!join?.unpaired && look !== "current";
  const line = join && !(elsewhere && look === "alert")
    ? { text: join.text, state: join.failed ? "failed" as const : join.note ? "note" as const : "busy" as const, details: join.details } : null;
  return (
    <div
      id="join-status"
      className="join-status"
      role={line?.state === "failed" ? "alert" : "status"}
      aria-live="polite"
      data-state={line?.state ?? ""}
      hidden={!line}
    >
      {line ? line.state === "failed" ? <Alert tone="danger" failure={{ text: line.text, details: line.details }} />
        : <>
          {line.state === "note" ? null : <StatusDot kind="accent" size="sm" live="blink" className="join-status-dot" />}
          <span className={elsewhere ? "sr-only" : undefined}>{line.text}</span>
        </> : null}
    </div>
  );
}
