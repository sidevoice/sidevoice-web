import { forwardRef, useContext, type ButtonHTMLAttributes } from "react";
import { AddIcon } from "../../components/ui/Icons";
import { Popover } from "../../components/ui/Popover";
import { Tooltip } from "../../components/ui/Tooltip";
import { CallLayoutContext } from "../../state/call-layout";
import { translator } from "../../i18n/translator";
import { ConnectYourAgent } from "./ConnectYourAgent";
import { RailButton } from "./conversations-toggle";
import "./new-conversation.css";

/* A new conversation, from the foot of the conversations: a button (its "+" on the avatars' column, the words after it,
 * which go in the rail and leave the "+" where it stood, its frame gone as the cards' go), or, in a phone's header, a slot
 * of its row after the avatars — an empty avatar's dashed circle, never the chevron's "+3". The page cannot start one
 * yet — an agent joins the room when asked to in its own session — so it says that, and what to tell the agent, in a panel
 * wider than a popover, so the phrase to copy has room. */
export function NewConversation({ rail = false, header = false }: { rail?: boolean; header?: boolean }) {
  const t = translator();
  // From the header with the list down, the list goes first.
  const layout = useContext(CallLayoutContext);
  const trigger = header
    ? <HeaderNew label={t("sidebar.new")} onClick={() => layout?.getState().closeConversations()} />
    : <RailButton rail={rail} tip={t("sidebar.new")} variant="secondary" block className="new-conversation" aria-label={t("sidebar.new")}>
      <AddIcon /><span className="sidebar-label">{t("sidebar.new")}</span>
    </RailButton>;
  return (
    <Popover trigger={trigger} label={t("sidebar.new")} side={header ? "bottom" : rail ? "right" : "top"} align={rail ? "end" : "start"} className="connect-popover">
      <ConnectYourAgent why />
    </Popover>
  );
}

/** The header's "+": only an icon, so its name is its tooltip too. What the popover hands its trigger (its toggle, its state,
 *  its ref) reaches the button itself. */
const HeaderNew = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { label: string }>(function HeaderNew({ label, ...props }, ref) {
  return <Tooltip action content={label}>
    <button ref={ref} type="button" className="header-new" aria-label={label} {...props}><AddIcon size={18} /></button>
  </Tooltip>;
});
