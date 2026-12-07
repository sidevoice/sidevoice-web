import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Input, Text } from "@sidevoice/ui/primitives";
import { translator } from "../../i18n/translator";
import { MAX_CONVERSATION_TITLE, conversationTitleProblem, normalizeConversationTitle } from "../../services/conversation-title.js";

/** How the edit ended: the keyboard (Enter, Escape: focus goes back to the row) or by leaving the field (focus is where the
 *  person put it). */
export type RenameEnd = "key" | "blur";

/** The words for what the room would refuse in a name; `tooLong` cannot be typed (`maxLength`) but can be pasted past it. */
const PROBLEMS = { empty: "sidebar.renameEmpty", tooLong: "sidebar.renameInvalid", invalid: "sidebar.renameInvalid" } as const;

/* A conversation's name edited where it is (sidevoice-web#158): its row's title becomes this field, with the name as it is
 * selected, so typing replaces it. Enter saves, Escape puts the edit away, leaving the field saves what is valid and changed
 * (a name not valid, or not changed, is simply let go of: nothing is sent). An empty name is refused, as the room refuses it
 * (the name is mandatory: there is no going back to the agent's): the field says so under itself and keeps the edit. It
 * answers Escape itself (`data-own-escape`), so a phone's sheet it sits in is not put away with it, and its own secondary
 * click and long press are the field's, not the row's menu. While a composition is under way (an IME's), Enter and Escape
 * are the composition's. */
export function ConversationRename({ title, onSave, onCancel }: { title: string; onSave(title: string, end: RenameEnd): void; onCancel(end: RenameEnd): void }) {
  const t = translator();
  const [value, setValue] = useState(title);
  const [problem, setProblem] = useState<keyof typeof PROBLEMS | null>(null);
  const input = useRef<HTMLInputElement>(null);
  // One ending only: Enter then the blur that follows it is not a second save, nor Escape then its blur a save.
  const ended = useRef(false);
  const errorId = useId();

  // Focus after the menu that opened it has closed and the list has settled (a rail that is expanding, a sheet that opens): the
  // first frame, then each one until the field can take it — a field that is not yet shown cannot.
  useEffect(() => {
    let frame = 0, tries = 0;
    const take = () => {
      const field = input.current;
      if (!field) return;
      field.focus({ preventScroll: false });
      if (document.activeElement === field) { field.select(); return; }
      if (++tries < 60) frame = requestAnimationFrame(take);
    };
    frame = requestAnimationFrame(take);
    return () => cancelAnimationFrame(frame);
  }, []);

  const finish = (end: RenameEnd) => {
    if (ended.current) return;
    const found = conversationTitleProblem(value);
    // Enter on a name the room would refuse: said here, and not sent. Leaving the field is not asking for it to be said.
    if (found && end === "key") { setProblem(found); return; }
    ended.current = true;
    const name = normalizeConversationTitle(value);
    if (found || name === title) onCancel(end);
    else onSave(name, end);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.key === "Process") return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (ended.current) return;
      ended.current = true;
      onCancel("key");
    } else if (event.key === "Enter") {
      event.preventDefault();
      finish("key");
    }
  };

  return (
    <span className="conversation-rename">
      <Input ref={input} size="sm" value={value} maxLength={MAX_CONVERSATION_TITLE} translate="no" autoComplete="off" enterKeyHint="done"
        aria-label={t("sidebar.renameLabel")} invalid={problem !== null} aria-describedby={problem ? errorId : undefined} data-own-escape=""
        onChange={(event) => { setValue(event.target.value); setProblem(null); }}
        onKeyDown={onKeyDown} onBlur={() => finish("blur")}
        onContextMenu={(event) => event.stopPropagation()} onPointerDown={(event) => event.stopPropagation()} />
      {problem && <Text as="span" size="xs" tone="danger" announce="assertive" id={errorId} className="conversation-rename-error">{t(PROBLEMS[problem])}</Text>}
    </span>
  );
}
