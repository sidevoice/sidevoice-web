import type { Meta, StoryObj } from "@storybook/react-vite";
import type { CSSProperties } from "react";
import { Button, type ButtonVariant } from "@sidevoice/ui/primitives";
import { LinkIcon } from "@sidevoice/ui/icons";
import { translator, type MessageKey } from "../i18n/translator";
import { BUTTON_SCREENS, openEveryRename, stubMachineDevices } from "./ButtonScreens.parts";

/* The decided primary (2026-12-01: mustard with the body's ink in light, the lila accent in Grafito; ui/styles/tokens.css) on three
 * real screens that have one (ButtonScreens.parts.tsx), every button tagged with its role when the toolbar's Roles is on
 * (catalogue.css, `data-sv-roles`). The board's captions are the catalogue's, not the product's: they are not in the message
 * catalogues. */

/** What each role is for, in one line, with the button it draws. */
const ROLES: { role: string; variant: ButtonVariant; tone?: "neutral" | "danger"; label: MessageKey; params?: Record<string, string>; linkIcon?: boolean; line: string }[] = [
  { role: "primary", variant: "primary", label: "wizard.continue", line: "The region's one next step: one per dialog, card or setup step." },
  { role: "tonal", variant: "tonal", label: "keys.connect", linkIcon: true, line: "An affirmative action repeated on every row or card: Connect on each provider, each agent." },
  { role: "secondary", variant: "secondary", label: "keys.replace", line: "A supporting action beside the primary, or an alert's one action." },
  { role: "secondary · cancel", variant: "secondary", label: "hosts.cancel", line: "Cancel: backing out without doing anything, with an edge so it reads as a button." },
  { role: "ghost · neutral", variant: "ghost", tone: "neutral", label: "wizard.skip.later", line: "Skip for now, Close, Back: moving on quietly." },
  { role: "ghost · accent", variant: "ghost", label: "hosts.viewLog", line: "A quiet action in place that is not the next step (How do I get a code?)." },
  { role: "ghost · danger", variant: "ghost", tone: "danger", label: "hosts.forget", params: { machine: "NUC" }, line: "The way into something destructive: it only asks, nothing is lost yet." },
  { role: "danger", variant: "danger", label: "hosts.forgetConfirm", line: "Only the step that confirms a destructive action." },
  { role: "link", variant: "link", label: "try.seeAll", line: "Words inside a sentence. No product screen uses it today." },
];

function Legend() {
  const t = translator();
  return (
    <section className="screens-legend" aria-label="Roles">
      <h2>Which button for what</h2>
      {ROLES.map(({ role, variant, tone, label, params, linkIcon, line }) => (
        <figure key={role} className="screens-role">
          <Button variant={variant} tone={tone}>{linkIcon && <LinkIcon />}{t(label, params)}</Button>
          <figcaption><b>{role}</b><p>{line}</p></figcaption>
        </figure>
      ))}
    </section>
  );
}

/* ----- The board. */

const ONE_COLUMN = { "--screens-options": 1 } as CSSProperties;

const meta = {
  title: "Product/Button screens",
  tags: ["!autodocs"],
  // The legend's four columns: the frame scrolls sideways rather than squeezing them.
  parameters: { catalogue: { width: 1560 } },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Three screens with a primary: what the primary does next to the other roles. */
export const Board: Story = {
  name: "Screens",
  render: () => (
    <div className="screens">
      <Legend />
      {BUTTON_SCREENS.map(({ key, title, note, draw }) => (
        <section key={key} className="screens-row" data-screen={key}>
          <header><h3>{title}</h3><p>{note}</p></header>
          <div className="screens-grid" style={ONE_COLUMN}>
            <div className="screens-col">{draw(`screens-${key}`)}</div>
          </div>
        </section>
      ))}
    </div>
  ),
  // The machine's devices as NUC lists them, and the machine renamed (ButtonScreens.parts.tsx).
  beforeEach: stubMachineDevices,
  play: ({ canvasElement }) => openEveryRename(canvasElement),
};
