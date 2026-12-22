import { Button, Tooltip } from "@sidevoice/ui/primitives";
import { TranscriptLinesIcon } from "@sidevoice/ui/icons";
import { useCallLayout } from "../../state/call-layout";
import { translator } from "../../i18n/translator";

/* The one way into the whole transcript (TranscriptPanel): at the end of the band over the stage (CallStage StageBand), in every
 * window — a phone raises it as a sheet, a desktop docks it at the call's right, beside the button. It keeps #transcript-toggle,
 * where focus goes back when it closes. */
export function TranscriptEntry() {
  const t = translator();
  const open = useCallLayout((state) => state.transcriptOpen);
  const toggle = useCallLayout((state) => state.toggleTranscript);
  const label = t(open ? "transcript.hide" : "transcript.show");
  return (
    <Tooltip action content={label}>
      <Button id="transcript-toggle" variant="ghost" size="icon" className="transcript-entry" aria-controls="transcript" aria-expanded={open}
        aria-haspopup="dialog" aria-label={label} onClick={toggle}>
        <TranscriptLinesIcon size={20} />
      </Button>
    </Tooltip>
  );
}
