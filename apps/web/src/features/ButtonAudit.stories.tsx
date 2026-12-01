import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ComponentType, CSSProperties, ReactNode } from "react";
import { Alert } from "../components/ui/Alert";
import { Button, type ButtonVariant } from "../components/ui/Button";
import { IconButton } from "../components/ui/IconButton";
import * as Icons from "../components/ui/Icons";
import { translator, type MessageKey, type Translate } from "../i18n/translator";
import { cn } from "../lib/cn";
import { BUTTON_AUDIT, type AuditButton, type AuditIcon, type AuditRow } from "./ButtonAudit.inventory";
import { PRIMARY_OPTIONS as OPTIONS, type PrimaryOption } from "./ButtonAudit.options";
import "./ButtonAudit.css";

/* The open primary decision (web#644), on every button the product draws: each screen's buttons with their real variant,
 * tone, size, icon and words (ButtonAudit.inventory.ts), on the surface they sit on, once per option side by side — A
 * berenjena (the default, no scope), then B to F, the data-sv-primary scopes of theme.css (ButtonAudit.options.ts). Light
 * only: dark is not under review. A scope swaps the primary's tokens, and D to F the tonal's too: secondary, ghost and
 * danger look the same in all six. */

/** The columns: as many as there are options. */
const COLUMNS = { "--audit-options": OPTIONS.length } as CSSProperties;

const icon = (name: AuditIcon | undefined) => (name ? Icons[name] as ComponentType<{ size?: number }> : null);

/* The call button is painted in place (call-view.css #call-controls #connect): green to join. The ids it hangs on can't
 * repeat on one page, so the board paints it with the same tokens. */
const CONNECT: CSSProperties = { width: 64, background: "var(--sv-positive)", color: "var(--sv-positive-soft)" };

function caption(spec: AuditButton) {
  const kind = spec.iconButton
    ? `IconButton ${spec.iconButton.size}${spec.iconButton.shape === "circle" ? " circle" : ""}${spec.iconButton.elevated ? " elevated" : ""}`
    : spec.size && spec.size !== "md" ? spec.size : "";
  return [spec.variant, spec.tone, kind].filter(Boolean).join(" · ");
}

function Specimen({ spec, t }: { spec: AuditButton; t: Translate }) {
  const Lead = icon(spec.icon);
  const End = icon(spec.iconEnd);
  const words = spec.text ?? t(spec.label as MessageKey, spec.params);
  const file = spec.at.split("/").pop();
  const button = spec.iconButton
    ? <IconButton label={words} variant={spec.variant} tone={spec.tone} size={spec.iconButton.size} shape={spec.iconButton.shape} elevated={spec.iconButton.elevated}>
        {Lead && <Lead />}
      </IconButton>
    : <Button variant={spec.variant} tone={spec.tone} size={spec.size} block={spec.block} loading={spec.state === "loading"} disabled={spec.state === "waiting"}
        className={cn(spec.callButton && "call-button", spec.state === "waiting" && "wizard-continue-waiting")} style={spec.callButton === "connect" ? CONNECT : undefined}
        aria-label={spec.iconOnly ? words : undefined}>
        {Lead && <Lead />}{!spec.iconOnly && words}{End && <End />}
      </Button>;
  return (
    <figure className={cn("audit-specimen", spec.block && "audit-specimen--block")} title={[spec.at, spec.when, spec.note].filter(Boolean).join(" — ")}>
      {button}
      <figcaption><b>{caption(spec)}</b>{spec.when ? ` (${spec.when})` : ""}<br />{file}{spec.note ? " *" : ""}</figcaption>
    </figure>
  );
}

/** One row of the inventory on its surface: the buttons as they stand together there. */
function Surface({ row, t }: { row: AuditRow; t: Translate }) {
  const buttons = <div className="audit-buttons">{row.buttons.map((spec, index) => <Specimen key={spec.at + index} spec={spec} t={t} />)}</div>;
  const where = <p className="audit-where">{row.where}</p>;
  if (row.surface === "dialog") {
    return <div>{where}<div className="catalogue-dialog-preview audit-dialog"><div className="ui-dialog-surface">{buttons}</div></div></div>;
  }
  if (row.surface.startsWith("alert-")) {
    const tone = row.surface.slice("alert-".length) as "danger" | "warning" | "accent";
    return <div>{where}<Alert tone={tone} action={buttons} /></div>;
  }
  if (row.surface === "card") return <div>{where}<div className="ui-group-card audit-surface">{buttons}</div></div>;
  return <div>{where}<div className={cn("audit-surface", row.surface === "call" && "call-bar-end")} data-surface={row.surface}>{buttons}</div></div>;
}

/** The same content once per option, each column in its scope. */
function Columns({ children }: { children: ReactNode }) {
  return <div className="audit-cols" style={COLUMNS}>{OPTIONS.map(({ scope, name }) => <div key={name} className="audit-col" data-sv-primary={scope}>{children}</div>)}</div>;
}

const Option = ({ name, note }: PrimaryOption) => <div className="audit-option"><strong>{name}</strong><span>{note}</span></div>;

const meta = {
  title: "Product/Button audit",
  tags: ["!autodocs"],
  // Light, and the toolbar's primary at A and palette at berenjena, so each column's scope is the only one in play.
  globals: { theme: "light", primary: "brand", palette: "berenjena" },
  // About 400px a column, so a screen's buttons keep their row; the frame scrolls sideways.
  parameters: { catalogue: { width: 2480 } },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Every button the product draws, grouped by screen, in the six options at once. A caption's * marks a note (hover it). */
export const ByScreen: Story = {
  name: "By screen",
  render: () => {
    const t = translator();
    return (
      <div className="audit">
        <div className="audit-cols audit-head" style={COLUMNS}>{OPTIONS.map((option) => <Option key={option.name} {...option} />)}</div>
        {BUTTON_AUDIT.map(({ screen, rows }) => (
          <section key={screen} className="audit-screen">
            <h2>{screen}</h2>
            <Columns>{rows.map((row, index) => <Surface key={index} row={row} t={t} />)}</Columns>
          </section>
        ))}
      </div>
    );
  },
};

const LADDER: { variant: ButtonVariant; tone?: "neutral"; label: MessageKey; icon?: AuditIcon }[] = [
  { variant: "primary", label: "wizard.continue" },
  { variant: "tonal", label: "keys.connect", icon: "LinkIcon" },
  { variant: "secondary", label: "keys.replace" },
  { variant: "ghost", tone: "neutral", label: "hosts.cancel" },
  { variant: "danger", label: "hosts.forgetConfirm" },
  { variant: "link", label: "try.seeAll" },
];

/** The hierarchy, loudest to quietest, once per option: what each option does to the primary's place in it. */
export const Hierarchy: Story = {
  parameters: { catalogue: { width: 860 } },
  render: () => {
    const t = translator();
    return (
      <div className="audit-ladder">
        {OPTIONS.map((option) => (
          <div key={option.name} className="audit-ladder-row" data-sv-primary={option.scope}>
            <Option {...option} />
            <div className="ui-group-card audit-surface">
              <div className="audit-buttons">
                {LADDER.map(({ variant, tone, label, icon: name }) => {
                  const Lead = icon(name);
                  return <figure key={variant} className="audit-specimen">
                    <Button variant={variant} tone={tone}>{Lead && <Lead />}{t(label)}</Button>
                    <figcaption><b>{[variant, tone].filter(Boolean).join(" · ")}</b></figcaption>
                  </figure>;
                })}
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  },
};
