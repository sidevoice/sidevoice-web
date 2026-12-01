import type { Meta, StoryObj } from "@storybook/react-vite";
import { composeStories } from "@storybook/react-vite";
import type { ComponentType, CSSProperties, ReactNode } from "react";
import * as Icons from "@sidevoice/ui/icons";
import { ICON_KEYS, ICON_SET_CANDIDATES, IconSetScope, loadIconSet, type IconKey, type IconLine, type IconSet } from "@sidevoice/ui/icons";
import * as SidebarStories from "../../features/room/ConversationSidebar.stories";
import * as ToolbarStories from "../../features/call/CallToolbar.stories";
import * as SettingsDialogStories from "../../features/settings/SettingsDialog.stories";
import "./icon-sets.css";

/* The open icon-set decision (V2, operator 2026-12-01: today's icons feel generic; compare cleaner sets). A is today's set:
 * lucide at the room's line (2.2) and the hand-drawn marks of the state-colours demo (the state icons, the call's). B to D
 * are the candidates, each mapping every meaning of ui/icons/Icons.tsx to a drawing of its own set (ui/icons/sets/map.ts),
 * at the same size in the same box: B Phosphor, C Hugeicons, D Tabler. A candidate is drawn at its own line (as its
 * designers draw it) or at the room's 2.2 (today's weight): Phosphor's room line is its bold weight. Every board draws the
 * sets side by side, each in its own IconSetScope; the toolbar's "Icons" and "Icon line" put one on the whole catalogue
 * instead (the screens below follow "Icon line"). The captions are the catalogue's, not the product's. */

interface Column { set: IconSet; line: IconLine; name: string; note: string }
const COLUMNS: Column[] = [
  { set: "current", line: "set", name: "A · today", note: "lucide + hand-drawn, 2.2" },
  { set: "phosphor", line: "set", name: "B · Phosphor", note: "regular (1.5)" },
  { set: "phosphor", line: "room", name: "B · Phosphor", note: "bold (2.25)" },
  { set: "hugeicons", line: "set", name: "C · Hugeicons", note: "stroke rounded, 1.5" },
  { set: "hugeicons", line: "room", name: "C · Hugeicons", note: "at 2.2" },
  { set: "tabler", line: "set", name: "D · Tabler", note: "2" },
  { set: "tabler", line: "room", name: "D · Tabler", note: "at 2.2" },
];
/** One column per set, each at the toolbar's line: the screens. */
const SETS: Column[] = COLUMNS.filter((column) => column.line === "set").map((column) => ({ ...column, note: column.set === "current" ? column.note : ICON_SET_CANDIDATES[column.set].label }));

const componentOf = (key: IconKey) => (Icons as unknown as Record<string, ComponentType>)[key[0].toUpperCase() + key.slice(1) + "Icon"];

/** The drawing a column gives `key`, by its set's name for it. */
function drawingName(column: Column, key: IconKey) {
  if (column.set === "current") return "";
  const candidate = ICON_SET_CANDIDATES[column.set];
  const pick = candidate.icons[key];
  const { name, strike, fill } = typeof pick === "string" ? { name: pick, strike: false, fill: false } : { strike: false, fill: false, ...pick };
  const weight = "weights" in candidate ? candidate.weights[column.line].suffix : "";
  return (weight && !name.endsWith("-fill") ? name + weight : name) + (strike ? " + slash" : "") + (fill ? " (filled)" : "");
}

function Head({ column }: { column: Column }) {
  return <div className="is-head"><strong>{column.name}</strong><span>{column.note}</span></div>;
}

/** Every meaning, at the size the room draws it, in every set and line. */
function EveryIcon() {
  return (
    <div className="is-table" style={{ "--is-columns": COLUMNS.length } as CSSProperties}>
      <div className="is-row is-row-head"><span className="is-meaning">Meaning</span>{COLUMNS.map((column) => <Head key={column.set + column.line} column={column} />)}</div>
      {ICON_KEYS.map((key) => {
        const Icon = componentOf(key);
        return (
          <div className="is-row" key={key}>
            <span className="is-meaning"><b>{key}</b><small>{key[0].toUpperCase() + key.slice(1)}Icon</small></span>
            {COLUMNS.map((column) => (
              <IconSetScope key={column.set + column.line} set={column.set} line={column.line}>
                <span className="is-cell"><span className="is-art"><Icon /></span><small>{drawingName(column, key)}</small></span>
              </IconSetScope>
            ))}
          </div>
        );
      })}
    </div>
  );
}

const SIZES = [12, 16, 20, 24];
const SAMPLE: IconKey[] = ["microphone", "microphoneOff", "speaker", "call", "hangup", "captions", "settings", "conversations", "machines", "more", "close", "check", "warning", "info", "sent", "read"];

/** A handful of meanings at each size the room uses, to judge them small. */
function Sizes() {
  return (
    <div className="is-sizes">
      {COLUMNS.map((column) => (
        <IconSetScope key={column.set + column.line} set={column.set} line={column.line}>
          <section className="is-panel">
            <Head column={column} />
            {SIZES.map((size) => (
              <div className="is-strip" key={size}>
                <small>{size}</small>
                {SAMPLE.map((key) => { const Icon = componentOf(key) as ComponentType<{ size?: number }>; return <Icon key={key} size={size} />; })}
              </div>
            ))}
          </section>
        </IconSetScope>
      ))}
    </div>
  );
}

const STATES = ["listening", "transcribing", "speaking", "working", "muted", "holding", "offline"] as const;

/** The state icons in their states' colours (the operator's favourites in A): each set's. */
function States() {
  return (
    <div className="is-sizes">
      {COLUMNS.map((column) => (
        <IconSetScope key={column.set + column.line} set={column.set} line={column.line}>
          <section className="is-panel">
            <Head column={column} />
            <div className="is-states">
              {STATES.map((kind) => <span key={kind} className="is-state"><Icons.StateGlyph kind={kind} size={20} /><small>{kind}</small></span>)}
            </div>
          </section>
        </IconSetScope>
      ))}
    </div>
  );
}

/** One column per set (today's and the three candidates), at the toolbar's line. */
function Columns({ width, draw }: { width: number; draw: () => ReactNode }) {
  return (
    <div className="is-columns" style={{ "--is-columns": SETS.length, "--is-col": `${width}px` } as CSSProperties}>
      {SETS.map((column) => (
        <IconSetScope key={column.set} set={column.set}>
          <section className="is-panel"><Head column={column} />{draw()}</section>
        </IconSetScope>
      ))}
    </div>
  );
}

/** One row per set: a whole page. */
function Rows({ draw }: { draw: () => ReactNode }) {
  return (
    <div className="is-rows">
      {SETS.map((column) => (
        <IconSetScope key={column.set} set={column.set}>
          <section className="is-panel"><Head column={column} /><div className="is-screen">{draw()}</div></section>
        </IconSetScope>
      ))}
    </div>
  );
}

const sidebar = composeStories(SidebarStories);
const toolbar = composeStories(ToolbarStories);
const settings = composeStories(SettingsDialogStories);

const meta = {
  title: "Foundations/Icon sets",
  tags: ["!autodocs"],
  parameters: { layout: "fullscreen" },
  // Every candidate's drawings before the first paint (each loads only when asked for: until then today's stand in).
  loaders: [() => Promise.all(COLUMNS.map((column) => loadIconSet(column.set, column.line)))],
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Every meaning of Icons.tsx in every set, at its own default size; under each candidate's drawing, its name in that set. */
export const EveryIconStory: Story = { name: "Every icon", parameters: { catalogue: { width: 1300 } }, render: () => <EveryIcon /> };

/** A handful at 12, 16, 20 and 24 px. */
export const SizesStory: Story = { name: "Sizes", parameters: { catalogue: { width: 1300 } }, render: () => <Sizes /> };

/** The seven state icons in their states' colours. */
export const StatesStory: Story = { name: "State icons", parameters: { catalogue: { width: 1300 } }, render: () => <States /> };

/** The conversations' column, open and folded to its rail (Product/Room/ConversationSidebar › Expanded, Rail). */
export const Sidebar: Story = {
  parameters: { catalogue: { width: 2000 } },
  render: () => <Columns width={460} draw={() => <div className="is-pair"><sidebar.Expanded /><sidebar.Rail /></div>} />,
};

/** The call's toolbar in the call, and muted (Product/Call/CallToolbar › In call, Muted). */
export const CallToolbar: Story = {
  name: "Call toolbar",
  parameters: { catalogue: { width: 2700 } },
  render: () => <Columns width={640} draw={() => <><toolbar.InCall /><toolbar.Muted /></>} />,
};

/** Settings at General (Product/Settings/SettingsDialog › General): every section's mark in the nav. */
export const Settings: Story = {
  globals: { viewport: { value: "desktop", isRotated: false } },
  parameters: { catalogue: { width: 1280 } },
  render: () => <Rows draw={() => <settings.General />} />,
};
