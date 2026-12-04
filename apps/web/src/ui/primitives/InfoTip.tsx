import type { ReactNode } from "react";
import { IconButton } from "./IconButton";
import { InfoIcon } from "../icons/Icons";
import { Tooltip } from "./Tooltip";

/* An (i) beside a label that says a little more on hover or focus — reachable by keyboard, named for screen readers.
 * What a person must know to act goes in the label or its description, not here. `pinned` holds it open (the catalogue's
 * specimens). */
export function InfoTip({ label, pinned, children }: { label: string; pinned?: boolean; children: ReactNode }) {
  return (
    <Tooltip content={children} pinned={pinned}>
      <IconButton size="sm" tooltip={false} className="ui-infotip" label={label}><InfoIcon /></IconButton>
    </Tooltip>
  );
}
