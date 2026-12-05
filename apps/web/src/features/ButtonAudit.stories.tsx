import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ComponentType, CSSProperties } from "react";
import { Alert, Button, type ButtonVariant, Card, IconButton, Tooltip } from "@sidevoice/ui/primitives";
import * as Icons from "@sidevoice/ui/icons";
import { translator, type MessageKey, type Translate } from "../i18n/translator";
import { cn } from "@sidevoice/ui";
import { BUTTON_AUDIT, type AuditButton, type AuditIcon, type AuditRow } from "./ButtonAudit.inventory";
import "./ButtonAudit.css";

/* Every button the product draws, in the decided primary (2026-12-01: mustard with the body's ink in light, the lila accent in
 * Grafito; ui/styles/tokens.css): each screen's buttons with their real variant, tone, size, icon and words
 * (ButtonAudit.inventory.ts), on the surface they sit on. */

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
    <figure className={cn("audit-specimen", spec.block && "audit-specimen--block")}>
      {button}
      {/* Where it is, on its caption: the specimen's own button keeps its state (a lazy tooltip draws what it is on anew). */}
      <Tooltip lazy content={[spec.at, spec.when, spec.note].filter(Boolean).join(" — ")}>
        <figcaption><b>{caption(spec)}</b>{spec.when ? ` (${spec.when})` : ""}<br />{file}{spec.note ? " *" : ""}</figcaption>
      </Tooltip>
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
  if (row.surface === "card") return <div>{where}<Card padded={false} className="audit-surface">{buttons}</Card></div>;
  return <div>{where}<div className={cn("audit-surface", row.surface === "call" && "call-bar-end")} data-surface={row.surface}>{buttons}</div></div>;
}

const meta = {
  title: "Product/Button audit",
  tags: ["!autodocs"],
  // About 600px, so a screen's buttons keep their row; the frame scrolls sideways.
  parameters: { catalogue: { width: 600 } },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Every button the product draws, grouped by screen. A caption's * marks a note (hover it). */
export const ByScreen: Story = {
  name: "By screen",
  render: () => {
    const t = translator();
    return (
      <div className="audit">
        {BUTTON_AUDIT.map(({ screen, rows }) => (
          <section key={screen} className="audit-screen">
            <h2>{screen}</h2>
            <div className="audit-col">{rows.map((row, index) => <Surface key={index} row={row} t={t} />)}</div>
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
  { variant: "ghost", tone: "neutral", label: "wizard.skip.later" },
  { variant: "danger", label: "hosts.forgetConfirm" },
  { variant: "link", label: "try.seeAll" },
];

/** The hierarchy, loudest to quietest: the primary's place in it. */
export const Hierarchy: Story = {
  parameters: { catalogue: { width: 700 } },
  render: () => {
    const t = translator();
    return (
      <Card padded={false} className="audit-surface">
        <div className="audit-buttons">
          {LADDER.map(({ variant, tone, label, icon: name }) => {
            const Lead = icon(name);
            return <figure key={variant} className="audit-specimen">
              <Button variant={variant} tone={tone}>{Lead && <Lead />}{t(label)}</Button>
              <figcaption><b>{[variant, tone].filter(Boolean).join(" · ")}</b></figcaption>
            </figure>;
          })}
        </div>
      </Card>
    );
  },
};
