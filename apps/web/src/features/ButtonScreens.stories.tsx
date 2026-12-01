import type { Meta, StoryObj } from "@storybook/react-vite";
import type { CSSProperties } from "react";
import { Button, type ButtonVariant } from "../components/ui/Button";
import { LinkIcon } from "../components/ui/Icons";
import { translator, type MessageKey } from "../i18n/translator";
import { PRIMARY_OPTIONS, type PrimaryOption } from "./ButtonAudit.options";
import { BUTTON_SCREENS, openEveryRename, stubMachineDevices } from "./ButtonScreens.parts";

/* The open primary decision (web#644) on three real screens that have a primary (ButtonScreens.parts.tsx), each drawn once
 * per option side by side (A berenjena, then the data-sv-primary scopes B to F: ButtonAudit.options.ts), light only, every
 * button tagged with its role when the toolbar's Roles is on (catalogue.css, `data-sv-roles`). The board's captions are the
 * catalogue's, not the product's: they are not in the message catalogues. */

/** What each role is for, in one line, with the button it draws (option A). */
const ROLES: { role: string; variant: ButtonVariant; tone?: "neutral" | "danger"; label: MessageKey; params?: Record<string, string>; linkIcon?: boolean; line: string }[] = [
  { role: "primary", variant: "primary", label: "wizard.continue", line: "The region's one next step: one per dialog, card or setup step." },
  { role: "tonal", variant: "tonal", label: "keys.connect", linkIcon: true, line: "An affirmative action repeated on every row or card: Connect on each provider, each agent." },
  { role: "secondary", variant: "secondary", label: "keys.replace", line: "A supporting action beside the primary, or an alert's one action." },
  { role: "ghost · neutral", variant: "ghost", tone: "neutral", label: "hosts.cancel", line: "Cancel, Close, Back: leaving without doing anything." },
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

const COLUMNS = { "--screens-options": PRIMARY_OPTIONS.length } as CSSProperties;
const Option = ({ name, note }: PrimaryOption) => <div className="screens-option"><strong>{name}</strong><span>{note}</span></div>;

const meta = {
  title: "Product/Button screens",
  tags: ["!autodocs"],
  // Light, and the toolbar's primary at A and palette at berenjena, so each column's scope is the only one in play.
  globals: { theme: "light", primary: "brand", palette: "berenjena" },
  // Six columns of a settings pane's width: the frame scrolls sideways rather than squeezing them.
  parameters: { catalogue: { width: 3400 } },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Three screens with a primary, once per option: what each primary colour does next to the other roles. */
export const Board: Story = {
  name: "Screens × options",
  render: () => (
    <div className="screens">
      <Legend />
      <div className="screens-grid screens-head" style={COLUMNS}>{PRIMARY_OPTIONS.map((option) => <Option key={option.name} {...option} />)}</div>
      {BUTTON_SCREENS.map(({ key, title, note, draw }) => (
        <section key={key} className="screens-row" data-screen={key}>
          <header><h3>{title}</h3><p>{note}</p></header>
          <div className="screens-grid" style={COLUMNS}>
            {PRIMARY_OPTIONS.map(({ scope, name }) => (
              <div key={name} className="screens-col" data-sv-primary={scope}>{draw(`screens-${key}-${scope ?? "brand"}`)}</div>
            ))}
          </div>
        </section>
      ))}
    </div>
  ),
  // The machine's devices as NUC lists them, and the machine renamed in every column (ButtonScreens.parts.tsx).
  beforeEach: stubMachineDevices,
  play: ({ canvasElement }) => openEveryRename(canvasElement),
};
