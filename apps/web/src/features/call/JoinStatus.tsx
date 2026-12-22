import { useContext, useState } from "react";
import { RoomStoreContext, useRoomStore } from "../../state/room-store";
import { Alert, StatusDot } from "@sidevoice/ui/primitives";
import { HostMismatchHelp } from "../pairing/HostMismatchHelp";

/**
 * The single line that accompanies a join: one step at a time, above the call controls, where the
 * person just tapped. It disappears the moment the call is up. The download modal is a different thing: it belongs to the long
 * steps. What is not a step — a join that failed, a call that ended by itself, no machine to talk to — is one of the room's
 * notices (JoinNotice), at the top with the others.
 * That the device is paired with no machine at all the stage itself says (features/pairing/Unpaired.tsx), so the line says it
 * to assistive tech only.
 */
export function JoinStatus() {
  const join = useRoomStore((state) => state.join);
  const line = join && !join.failed && (!join.note || join.unpaired) ? join : null;
  return (
    <div id="join-status" className="join-status" role="status" aria-live="polite" data-state={line ? line.note ? "note" : "busy" : ""} hidden={!line}>
      {line && <>
        {!line.note && <StatusDot kind="accent" size="sm" live="blink" className="join-status-dot" />}
        <span className={line.unpaired ? "sr-only" : undefined}>{line.text}</span>
      </>}
    </div>
  );
}

/**
 * What a join, or a call that ended by itself, leaves to be read, as the room says its notices (App.tsx .room-notices): a failure as a
 * danger Alert, its raw text, when it has any, behind its Details; a call left because nobody was there as a warning, since nothing failed; with no machine to talk to, before any tap, a standing
 * warning, gone the moment the machine answers. Each can be put away; a note is said again when it comes back or changes.
 * The region is in the page from the first paint, so what arrives in it is read out.
 *
 * A paired machine that answered under another name than the address used (a reverse proxy that does not pass the original Host
 * on) is told with its cause and the line that fixes it. `paused`: while the call's space waits on something else, nothing is said.
 */
export function JoinNotice({ paused = false }: { paused?: boolean }) {
  const store = useContext(RoomStoreContext);
  const join = useRoomStore((state) => state.join);
  const [put, setPut] = useState("");
  const note = join?.note && !join.unpaired ? join.text : "";
  if (put && put !== note) setPut("");
  const failure = join?.failed && !join.ended;
  const footer = join?.mismatch ? <HostMismatchHelp /> : undefined;
  return (
    <div id="join-notice" role={failure ? "alert" : "status"} aria-live={failure ? "assertive" : "polite"}>
      {paused ? null
        : join?.failed ? <Alert tone={join.ended ? "warning" : "danger"} title={join.text} details={join.details} footer={footer}
          onDismiss={() => store?.patch({ joinFailure: "", joinFailureDetails: "" })} />
        : note && put !== note ? <Alert tone="warning" title={note} footer={footer} onDismiss={() => setPut(note)} /> : null}
    </div>
  );
}
