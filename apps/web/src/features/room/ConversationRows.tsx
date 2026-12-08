import { Fragment, type ReactElement, type ReactNode } from "react";
import type { ParticipantView } from "../../state/room-types";
import { StatusDot, type StatusDotKind, Tooltip, Truncate } from "@sidevoice/ui/primitives";

/** The shortest thing that still tells two conversations apart, for the narrow rail a phone gets. */
function initials(title: string) {
  const words = title.split(/[\s·—–-]+/).filter(Boolean);
  return (words.slice(0, 2).map((word) => word[0]).join("") || "?").toUpperCase();
}

export interface ConversationRowsProps {
  rows: ParticipantView[];
  onSelect(threadId: string): void;
  /** The line under each title. */
  sub(row: ParticipantView): ReactNode;
  /** Rows that cannot be chosen here; by default while the call is switching. */
  disabled?(row: ParticipantView): boolean;
  /** The conversation whose title is being edited in place (its threadId), and what stands in the title's place while it is: the
   *  row keeps its lead but is no longer one button (a field cannot live inside one), and the state line gives way to the field. */
  editing?: string | null;
  edit?(row: ParticipantView): ReactNode;
  /** What goes beside a row: the room's options menu, the card's unread badge. */
  aside?(row: ParticipantView): ReactNode;
  /** What holds the whole row: the room's context menu (its ⋯ options on the secondary click). */
  wrap?(row: ParticipantView, node: ReactElement): ReactNode;
  /** What closes the row itself, after its title, and chooses it like the rest of it: the room's unread badge. */
  end?(row: ParticipantView): ReactNode;
  /** The row's tooltip, on the whole row and beside it (the app's one Tooltip): what the row shows and more (the room's
   *  sidebar: its state, harness, detail, what it is doing). Without one, only the title says itself whole, while it is
   *  cut short (Truncate). */
  tooltip?(row: ParticipantView): string;
  /** Spoken name for compact rows whose visible badges may be hidden in the rail. */
  label?(row: ParticipantView): string;
  /** What leads the row; by default its initials and its state dot. The room's sidebar gives each agent's avatar. */
  lead?(row: ParticipantView): ReactNode;
  id?: string;
  className?: string;
}

/** The state dot's colour for a row: working (blinking), can't receive (the mustard of "needs you"), unreachable, or listening. */
function reachKind(row: ParticipantView): StatusDotKind {
  if (row.working) return "working";
  return row.reach === "holding" ? "attention" : row.reach === "offline" ? "offline" : "listening";
}

/** The conversations of the call, as rows to choose from: the room's sidebar (ConversationSidebar) and the desktop app's
 *  call controls card both show them through this, each with its own words, actions and styles. A row is a plain
 *  button, not the system's Button: it is a list entry laid out by whoever shows it, and its parts are its own children.
 *  Choosing one moves the call to it: the chosen one is where the call is (aria-current), not a toggle that is on. */
export function ConversationRows({ rows, onSelect, sub, disabled = (row) => row.switching, aside, wrap = (_row, node) => node, end, tooltip, label, lead, editing = null, edit, id, className }: ConversationRowsProps) {
  return (
    <div id={id} className={className}>
      {rows.map((row) => {
        const leading = lead ? lead(row) : <><span className="person-initials" aria-hidden="true">{initials(row.title)}</span><span className="person-state" data-state={row.reach} data-working={row.working || undefined}><StatusDot kind={reachKind(row)} size="sm" live={row.working ? "blink" : false} /></span></>;
        const renaming = !!edit && editing === row.threadId;
        return <Fragment key={row.threadId}>{wrap(row,
          <div className="participant-row" data-thread={row.threadId} data-selected={row.selected || undefined}>
            {renaming
              // Not a button: the field is the row's, and the row is not chosen by typing in it.
              ? <div className="person" data-editing="">{leading}<span className="participant-copy">{edit(row)}</span></div>
              // A tooltip given: on the whole row, beside it; none: the title alone, while cut short.
              : <Tooltip action side="right" content={tooltip?.(row)}>
                <button
                  type="button"
                  className="person"
                  data-reach={row.reach}
                  aria-current={row.selected || undefined}
                  disabled={disabled(row)}
                  aria-label={label?.(row)}
                  onClick={() => onSelect(row.threadId)}
                >
                  {leading}
                  <span className="participant-copy">{tooltip
                    ? <span className="person-name" translate="no">{row.title}</span>
                    : <Truncate><span className="person-name" translate="no">{row.title}</span></Truncate>}<span className="person-sub muted">{sub(row)}</span></span>
                  {end?.(row)}
                </button>
              </Tooltip>}
            {!renaming && aside?.(row)}
          </div>)}</Fragment>;
      })}
    </div>
  );
}
