import { forwardRef, useContext, useState, type ButtonHTMLAttributes } from "react";
import { AddIcon, CloseIcon } from "@sidevoice/ui/icons";
import { Button, IconButton, Popover, Pressable, Text, Tooltip } from "@sidevoice/ui/primitives";
import { CallLayoutContext } from "../../state/call-layout";
import { translator } from "../../i18n/translator";
import { ConnectYourAgent } from "./ConnectYourAgent";
import { RailButton } from "./conversations-toggle";
import "./new-conversation.css";

/* A new conversation, from the foot of the conversations: a button (its "+" on the avatars' column, the words after it,
 * which go in the rail and leave the "+" where it stood, its frame gone as the cards' go), or, in a phone's header, a slot
 * of its row after the avatars — an empty avatar's dashed circle, never the chevron's "+3". The page cannot start one
 * yet — an agent joins the room when asked to in its own session — so it says that, and what to tell the agent, in a panel
 * wider than a popover, so the phrase to copy has room. It closes as a popover does (Escape, a press outside) and by its own
 * two ways (NewConversationPanel), focus going back to what opened it. */
export function NewConversation({ rail = false, header = false }: { rail?: boolean; header?: boolean }) {
  const t = translator();
  // From the header with the list down, the list goes first.
  const layout = useContext(CallLayoutContext);
  // Held here, so the panel's own Got it and × can close it.
  const [open, setOpen] = useState(false);
  const trigger = header
    ? <HeaderNew label={t("sidebar.new")} onClick={() => layout?.getState().closeConversations()} />
    : <RailButton rail={rail} tip={t("sidebar.new")} variant="secondary" block className="new-conversation" aria-label={t("sidebar.new")}>
      <AddIcon /><Text as="span" className="sidebar-label">{t("sidebar.new")}</Text>
    </RailButton>;
  return (
    <Popover trigger={trigger} label={t("sidebar.new")} open={open} onOpenChange={setOpen} side={header ? "bottom" : rail ? "right" : "top"} align={rail ? "end" : "start"} className="connect-popover">
      <NewConversationPanel onClose={() => setOpen(false)} />
    </Popover>
  );
}

/** What the panel holds: what to tell the agent (ConnectYourAgent), then Got it (primary, sm: read, nothing left to do here),
 *  and a × at its top corner. The × comes last in the page, so the focus the panel takes as it opens lands on the phrase's
 *  copy button, the panel's purpose, as it did before there was a ×; both close it, and the popover gives the focus back
 *  to its trigger. */
export function NewConversationPanel({ onClose }: { onClose(): void }) {
  const t = translator();
  return <>
    <ConnectYourAgent why />
    <Button variant="primary" size="sm" className="connect-popover-done" onClick={onClose}>{t("devices.gotIt")}</Button>
    <IconButton size="sm" label={t("ui.close")} className="connect-popover-close" onClick={onClose}><CloseIcon /></IconButton>
  </>;
}

/** The header's "+": only an icon, so its name is its tooltip too. What the popover hands its trigger (its toggle, its state,
 *  its ref) reaches the button itself. */
const HeaderNew = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { label: string }>(function HeaderNew({ label, ...props }, ref) {
  return <Tooltip action content={label}>
    <Pressable ref={ref} shape="circle" className="header-new" aria-label={label} {...props}><AddIcon size={18} /></Pressable>
  </Tooltip>;
});
