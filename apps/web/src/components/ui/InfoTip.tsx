import type { ReactNode } from "react";
import { IconButton } from "./IconButton";
import { InfoIcon } from "./Icons";
import { Tooltip } from "./Tooltip";

/* An (i) beside a label that says a little more on hover or focus — reachable by keyboard, named for screen readers.
 * What a person must know to act goes in the label or its description, not here. */
export function InfoTip({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Tooltip content={children}>
      <IconButton size="sm" tooltip={false} className="ui-infotip" label={label}><InfoIcon /></IconButton>
    </Tooltip>
  );
}
