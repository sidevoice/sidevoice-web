import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Input, Text } from "@sidevoice/ui/primitives";
import { translator } from "../../i18n/translator";
import { conversationTitleProblem, normalizeConversationTitle } from "../../services/conversation-title.js";

/** How the edit ended: the keyboard (Enter, Escape: focus goes back to the row) or by leaving the field (focus is where the
 *  person put it). */
export type RenameEnd = "key" | "blur";

/** The words for what the room would refuse in a name. `tooLong` is said as it is typed or pasted: the field does not stop typing
 *  (an HTML `maxLength` counts UTF-16 units, the room counts characters, and it would cut a paste without a word). */
const PROBLEMS = { empty: "sidebar.renameEmpty", tooLong: "sidebar.renameInvalid", invalid: "sidebar.renameInvalid" } as const;

/* A conversation's name edited where it is (sidevoice-web#158): its row's title becomes this field, with the name as it is
 * selected, so typing replaces it. Enter saves, Escape puts the edit away, leaving the field saves what is valid and changed
 * (a name not valid, or not changed since the edit began, is simply let go of: nothing is sent). Leaving the window is not leaving
 * the field: the edit stays open for when the person comes back. An empty name is refused, as the room refuses it
 * (the name is mandatory: there is no going back to the agent's): the field says so under itself and keeps the edit. It
 * answers Escape itself (`data-own-escape`), so a phone's sheet it sits in is not put away with it, and its own secondary
 * click and long press are the field's, not the row's menu. While a composition is under way (an IME's, or the key that ends
 * it, which WebKit gives as 229), Enter and Escape are the composition's. */
export function ConversationRename({ title, onSave, onCancel }: { title: string; onSave(title: string, end: RenameEnd): void; onCancel(end: RenameEnd): void }) {
  const t = translator();
  const [value, setValue] = useState(title);
  // The name the edit began with, not the row's live one: another device may rename the conversation while this field is open,
  // and an untouched field must not put the old name back over it.
  const [initial] = useState(title);
  const [problem, setProblem] = useState<keyof typeof PROBLEMS | null>(null);
  const input = useRef<HTMLInputElement>(null);
  // One ending only: Enter then the blur that follows it is not a second save, nor Escape then its blur a save.
  const ended = useRef(false);
  const errorId = useId();

  // Focus after the menu that opened it has closed and the list has settled (a rail that is expanding, a sheet that opens): the
  // first frame, then each one until the field can take it — a field that is not yet shown cannot, and neither can one while the
  // menu is still on the page: a closing menu's focus trap (WebKit's timing) takes focus straight back, and that blur would end the edit.
  useEffect(() => {
    let frame = 0, tries = 0;
    const take = () => {
      const field = input.current;
      if (!field) return;
      if (!document.querySelector('[role="menu"]')) {
        field.focus({ preventScroll: false });
        if (document.activeElement === field) { field.select(); return; }
      }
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
    if (found || name === initial) onCancel(end);
    else onSave(name, end);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // A key that ends an input method's composition (WebKit gives the confirming Enter as 229) is the composition's.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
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
      <Input ref={input} size="sm" value={value} translate="no" autoComplete="off" enterKeyHint="done"
        aria-label={t("sidebar.renameLabel")} invalid={problem !== null} aria-describedby={problem ? errorId : undefined} data-own-escape=""
        onChange={(event) => { setValue(event.target.value); setProblem(conversationTitleProblem(event.target.value) === "tooLong" ? "tooLong" : null); }}
        // The window losing focus blurs the field too (alt-tab, a notification, the app going to the background): not leaving it.
        onKeyDown={onKeyDown} onBlur={() => { if (document.hasFocus()) finish("blur"); }}
        onContextMenu={(event) => event.stopPropagation()} onPointerDown={(event) => event.stopPropagation()} />
      {problem && <Text as="span" size="xs" tone="danger" announce="assertive" id={errorId} className="conversation-rename-error">{t(PROBLEMS[problem])}</Text>}
    </span>
  );
}
