import type { ReactNode } from "react";
import { SettingsIcon, SidevoiceMark } from "../components/ui/Icons";
import "./AlertsPlacement.css";

/* A mock room for the catalogue's placement boards (Product/Alerts placement, Product/Updates/UpdateNotice): painted with
 * the tokens, at a fixed phone or desktop size, so what a notice takes comes out of the stage as in the room (the stage's
 * tile is the one part that shrinks). Lines stand for the words; nothing in it is the product's, nor in the message
 * catalogues. A phone has the header (the conversations as avatars, Settings); a desktop the conversations' column and the
 * conversation's title above the tile. */

export type MockRoomSize = "phone" | "desktop";

/** A line of words, as a bar. */
const Line = ({ width }: { width?: number | string }) => <span className="ap-line" style={{ width }} />;

/** A phone's header: the conversations as avatars from the left, Settings at the right (RoomHeader). */
const PhoneHeader = () => <header className="ap-header">
  <span className="ap-avatar" data-selected="" /><span className="ap-avatar" /><span className="ap-avatar" />
  <span className="ap-gear"><SettingsIcon size={18} /></span>
</header>;

/** A desktop's conversations' column: the brand at its head, then the conversations (ConversationSidebar). */
const Sidebar = () => <aside className="ap-sidebar">
  <div className="ap-brand"><SidevoiceMark size={22} /> <span>Sidevoice</span></div>
  <div className="ap-list">
    {[0, 1, 2, 3].map((n) => <div key={n} className="ap-conv" data-selected={n === 0 || undefined}><span className="ap-avatar" /><span className="ap-lines"><Line /><Line /></span></div>)}
  </div>
</aside>;

/** The room at `size`: `notices` stacked at the top of its content (App.tsx .room-notices), `stage` where the stage's own
 *  things hang between the title (a desktop's) and the tile (CallStage: the update notice's anchor), then the tile and the
 *  call bar. `className` and `data-*` for a board's own frame size. */
export function MockRoom({ size, notices, stage, className }: { size: MockRoomSize; notices?: ReactNode; stage?: ReactNode; className?: string }) {
  return (
    <div className={className ? `ap-frame ${className}` : "ap-frame"} data-size={size}>
      {size === "phone" && <PhoneHeader />}
      <div className="ap-body">
        {size === "desktop" && <Sidebar />}
        <main className="ap-main">
          {notices && <div className="ap-stack">{notices}</div>}
          {size === "desktop" && <div className="ap-title"><Line width={180} /></div>}
          {stage}
          <div className="ap-tile"><span className="ap-avatar" /><span className="ap-bubble" /></div>
          <div className="ap-toolbar"><span /><span /><span /><span /></div>
        </main>
      </div>
    </div>
  );
}
