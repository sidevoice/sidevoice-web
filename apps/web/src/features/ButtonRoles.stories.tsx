import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ComponentType, CSSProperties, ReactNode } from "react";
import { Alert, Button, type ButtonVariant, Card, IconButton, Tooltip } from "@sidevoice/ui/primitives";
import * as Icons from "@sidevoice/ui/icons";
import { translator, type MessageKey, type Translate } from "../i18n/translator";
import { cn } from "@sidevoice/ui";
import type { AuditButton, AuditIcon, AuditSurface } from "./ButtonAudit.inventory";
import { ASKS, BUTTON_ROLES, UNMATCHED, tally, type RoleButton, type RoleRow, type RoleScreen, type Sentence } from "./ButtonRoles.proposal";
import "./ButtonRoles.css";

/* The button roles proposal (briefs/design-system-handover-2026-11-30/button-roles-proposal.md), for the operator to
 * approve screen by screen. For every row the product draws, the buttons as they are now and as proposed, side by side.
 * They are drawn with the real Button and IconButton, on the surface they sit on. A changed button is lightly highlighted
 * with its reason under it. Light theme, in the decided colours (the mustard primary): the decision here is which role each
 * button has, not its colour. The data is ButtonRoles.proposal.ts over the inventory (ButtonAudit.inventory.ts). The board's captions are
 * the catalogue's, not the product's: they are not in the message catalogues. */

const icon = (name: AuditIcon | undefined) => (name ? Icons[name] as ComponentType<{ size?: number }> : null);

/* The call button is painted in place (call-view.css #connect), green to join; the board paints it with the same tokens. */
const CONNECT: CSSProperties = { width: 64, background: "var(--sv-positive)", color: "var(--sv-positive-soft)" };

/** A button's role in the proposal's words. */
function roleOf(spec: AuditButton): string {
  if (spec.callButton) return "call bar";
  const tone = spec.tone ?? (spec.iconButton && spec.variant === "ghost" ? "neutral" : undefined);
  switch (spec.variant) {
    case "secondary": return tone === "danger" ? "danger entry · secondary" : "secondary";
    case "ghost": return tone === "danger" ? "danger entry" : tone === "neutral" ? "ghost · neutral" : "ghost · accent";
    case "danger": return "danger confirm";
    default: return spec.variant;
  }
}

/** The button itself, as the call site draws it. */
function Drawn({ spec, t }: { spec: AuditButton; t: Translate }) {
  const Lead = icon(spec.icon);
  const End = icon(spec.iconEnd);
  const words = spec.text ?? t(spec.label as MessageKey, spec.params);
  if (spec.iconButton) {
    return <IconButton label={words} variant={spec.variant} tone={spec.tone} size={spec.iconButton.size} shape={spec.iconButton.shape} elevated={spec.iconButton.elevated}>
      {Lead && <Lead />}
    </IconButton>;
  }
  return <Button variant={spec.variant} tone={spec.tone} size={spec.size} block={spec.block} loading={spec.state === "loading"} disabled={spec.state === "waiting"}
    className={cn(spec.callButton && "call-button", spec.state === "waiting" && "wizard-continue-waiting")} style={spec.callButton === "connect" ? CONNECT : undefined}
    aria-label={spec.iconOnly ? words : undefined}>
    {Lead && <Lead />}{!spec.iconOnly && words}{End && <End />}
  </Button>;
}

/** A link's sentence around it, the same in both columns, so the link reads as the sentence's end. */
function InSentence({ sentence, t, children }: { sentence?: Sentence; t: Translate; children: ReactNode }) {
  return sentence ? <p className="roles-sentence">{t(sentence.key, sentence.params)} {children}</p> : <>{children}</>;
}

/** One button in one column, its caption under it: its role, and in the proposed column what changes and why. */
function Specimen({ button, side, t }: { button: RoleButton; side: "current" | "proposed"; t: Translate }) {
  const spec = side === "current" ? button.current : button.proposed;
  const proposal = side === "proposed" ? button.proposal : undefined;
  const file = spec.at.split("/").pop();
  return (
    <figure className={cn("roles-specimen", spec.block && "roles-specimen--block")} data-changed={proposal ? "" : undefined}>
      <InSentence sentence={button.sentence} t={t}><Drawn spec={spec} t={t} /></InSentence>
      {/* Where it is, on its caption: the specimen's own button keeps its state (a lazy tooltip draws what it is on anew). */}
      <Tooltip lazy content={[spec.at, spec.when, spec.note].filter(Boolean).join(" — ")}><figcaption>
        <b>{roleOf(spec)}</b>{spec.when ? ` (${spec.when})` : ""}
        {side === "current" && <span className="roles-file">{file}</span>}
        {proposal && <>
          <span className="roles-tags">{proposal.change.map((change) => <span key={change} className="roles-tag" data-change={change}>{change}</span>)}
            {proposal.ask && <span className="roles-tag" data-change="ask">ask {proposal.ask}</span>}</span>
          <span className="roles-reason">{proposal.reason}</span>
        </>}
      </figcaption></Tooltip>
    </figure>
  );
}

/** A row's buttons on the surface they sit on: a page, a card, a dialog's footer, a popover, an alert, the call bar. */
function Surface({ surface, children }: { surface: AuditSurface; children: ReactNode }) {
  if (surface === "dialog") return <div className="catalogue-dialog-preview roles-dialog"><div className="ui-dialog-surface">{children}</div></div>;
  if (surface.startsWith("alert-")) return <Alert tone={surface.slice("alert-".length) as "danger" | "warning" | "accent"} action={children} />;
  if (surface === "card") return <Card padded={false} className="roles-surface">{children}</Card>;
  return <div className={cn("roles-surface", surface === "call" && "call-bar-end")} data-surface={surface}>{children}</div>;
}

function Row({ row, t }: { row: RoleRow; t: Translate }) {
  const side = (which: "current" | "proposed") => (
    <Surface surface={row.surface}>
      <div className="roles-buttons">
        {(which === "current" ? row.buttons : row.proposedOrder).map((button, index) => <Specimen key={button.current.at + index} button={button} side={which} t={t} />)}
      </div>
    </Surface>
  );
  return (
    <div className="roles-row" data-changed={row.changed ? "" : undefined}>
      <p className="roles-where">{row.where}{row.changed ? <span className="roles-count">{row.changed} changed</span> : null}</p>
      <div className="roles-col">{side("current")}</div>
      <div className="roles-col">{side("proposed")}</div>
    </div>
  );
}

function Screen({ screen, only, t }: { screen: RoleScreen; only: boolean; t: Translate }) {
  const rows = only ? screen.rows.filter((row) => row.changed) : screen.rows;
  if (!rows.length) return null;
  return (
    <section className="roles-screen">
      <h2>{screen.screen}<span className="roles-count">{screen.changed ? `${screen.changed} changed` : "no change"}</span></h2>
      {rows.map((row, index) => <Row key={index} row={row} t={t} />)}
    </section>
  );
}

/** The board's head: what is counted, the open questions and their recommended option (drawn), then the columns' names. */
function Head() {
  const counts = tally();
  return <>
    <header className="roles-intro">
      <h1>Button roles: current and proposed</h1>
      <p>Light theme. {counts.role} buttons change role, {counts.icon} gain or swap a destructive icon, {counts.order} move
        in their row, {counts.token} take a token fix. A changed button is highlighted with its reason; “ask” marks a judgement call, drawn
        with its recommended option.</p>
      {UNMATCHED.length > 0 && <p className="roles-unmatched" role="alert">Not found in the inventory: {UNMATCHED.map((each) => `${each.at} ${each.label ?? ""}`).join(", ")}</p>}
      <dl className="roles-asks">
        {ASKS.map(({ id, question, recommended, other }) => (
          <div key={id}><dt>ask {id} · {question}</dt><dd><b>1 (drawn)</b> {recommended}</dd><dd><b>2</b> {other}</dd></div>
        ))}
      </dl>
    </header>
    <div className="roles-row roles-head"><span /><strong>Current</strong><strong>Proposed</strong></div>
  </>;
}

function Board({ only }: { only: boolean }) {
  const t = translator();
  return <div className="roles"><Head />{BUTTON_ROLES.map((screen) => <Screen key={screen.screen} screen={screen} only={only} t={t} />)}</div>;
}

const meta = {
  title: "Product/Button roles",
  tags: ["!autodocs"],
  // Light: the roles are under review here, not the colour.
  globals: { theme: "light" },
  // Two columns of a settings pane's width beside the rows' names: the frame scrolls rather than squeezing them.
  parameters: { catalogue: { width: 1440 } },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Every row the product draws, screen by screen: the buttons now, and as proposed. */
export const ByScreen: Story = { name: "By screen", render: () => <Board only={false} /> };

/** Only the rows where something changes. */
export const ChangesOnly: Story = { name: "Changes only", render: () => <Board only /> };

/* ----- the rules, each role once. */

const RULES: { role: string; variant: ButtonVariant; tone?: "neutral" | "danger"; label: MessageKey; params?: Record<string, string>; icon?: AuditIcon;
  iconEnd?: AuditIcon; sentence?: MessageKey; line: string }[] = [
  { role: "primary", variant: "primary", label: "wizard.continue", iconEnd: "ArrowRightIcon",
    line: "The region's one next step: a dialog's or step's forward action, a first-run empty state, a page's one blocking fix. One enabled per region; never in a notice, never per row." },
  { role: "tonal", variant: "tonal", label: "keys.connect", icon: "LinkIcon",
    line: "An affirmative action repeated on every row or card: Connect, Allow, Try it." },
  { role: "secondary", variant: "secondary", label: "keys.replace",
    line: "Beside a primary; the action of any notice (an Alert); a settings row's own button." },
  { role: "secondary · cancel", variant: "secondary", label: "hosts.cancel",
    line: "Cancel: backing out without doing anything, first in a footer or a confirm row, or alone while something runs (Cancel download). Its edge makes it read as a button." },
  { role: "ghost · neutral", variant: "ghost", tone: "neutral", label: "wizard.skip.later",
    line: "Moving on quietly, or closing what is open: Skip for now, Close, Back, Dismiss." },
  { role: "ghost · accent", variant: "ghost", label: "hosts.viewLog",
    line: "A quiet helper in place, not the next step: disclosures, View log, Copy details." },
  { role: "danger entry", variant: "ghost", tone: "danger", label: "hosts.forget", params: { machine: "NUC" }, icon: "UnlinkIcon",
    line: "Opens a destructive confirm; nothing is lost yet. Always with its icon." },
  { role: "danger entry · secondary", variant: "secondary", tone: "danger", label: "data.action", icon: "DeleteIcon",
    line: "The same, where it is a settings row's only control." },
  { role: "danger confirm", variant: "danger", label: "hosts.forgetConfirm", icon: "UnlinkIcon",
    line: "Only the step that destroys: last in its row, with the entry's icon." },
  { role: "link", variant: "link", label: "settings.call.openPermissionsLink", sentence: "settings.call.mediaNeed.automation",
    line: "Words in or right after a sentence: another page, an inline undo. Never a footer's or a row's main control." },
];

/** The destructive icons, what each means. */
const DESTRUCTIVE: { icon: AuditIcon; means: string }[] = [
  { icon: "UnlinkIcon", means: "Breaks a pairing or connection, nothing deleted: Disconnect, Revoke, Forget." },
  { icon: "DeleteIcon", means: "Deletes data: a model, all unused models, all Sidevoice data, Uninstall." },
  { icon: "StopIcon", means: "Stops something running: this computer's service." },
  { icon: "RestoreIcon", means: "Puts settings back to their defaults: Reset." },
];

/** Which buttons carry an icon (Button.tsx, operator 2026-12-01): each role, with an icon or without one, and why. */
const ICON_ROLES: { role: string; variant: ButtonVariant; tone?: "neutral" | "danger"; label: MessageKey; icon?: AuditIcon; iconEnd?: AuditIcon; note: string }[] = [
  { role: "primary", variant: "primary", label: "wizard.continue", iconEnd: "ArrowRightIcon", note: "always; an arrow that goes on follows the words" },
  { role: "primary", variant: "primary", label: "try.tryIt", icon: "TryIcon", note: "always: Try is a play wherever it is" },
  { role: "tonal", variant: "tonal", label: "perm.allow", icon: "AllowIcon", note: "always: its row's affirmative action" },
  { role: "secondary (a notice)", variant: "secondary", label: "hosts.start", icon: "StartIcon", note: "the action keeps its icon in any role" },
  { role: "a retry, any role", variant: "secondary", label: "hosts.retry", icon: "RefreshIcon", note: "always" },
  { role: "danger", variant: "danger", label: "keys.disconnect", icon: "UnlinkIcon", note: "always, entry and confirm" },
  { role: "secondary · cancel", variant: "secondary", label: "hosts.cancel", note: "never: leaving does nothing to show" },
  { role: "ghost · neutral", variant: "ghost", tone: "neutral", label: "wizard.skip.later", note: "never: moving on does nothing to show" },
  { role: "primary, acknowledgement", variant: "primary", label: "wizard.skip.gotIt", note: "the exception: Got it, Done only put away what is open" },
];

/** Which icon each action wears, by its meaning in @sidevoice/ui/icons. */
const VOCABULARY: { label: MessageKey; icon: AuditIcon; after?: true; also?: string }[] = [
  { label: "wizard.continue", icon: "ArrowRightIcon", after: true, also: "Enter Sidevoice" },
  { label: "try.tryIt", icon: "TryIcon", also: "a try again: Try again, Speak again, Play again" },
  { label: "try.stop", icon: "StopIcon", also: "a try's Stop, the service's Stop" },
  { label: "hosts.start", icon: "StartIcon" },
  { label: "hosts.restart", icon: "RestartIcon", also: "Restart now, Restart to update" },
  { label: "voiceModels.download", icon: "DownloadsIcon" },
  { label: "localInstall.cta", icon: "InstallIcon", also: "Prepare this computer" },
  { label: "keys.connect", icon: "LinkIcon", also: "a key, an agent, the pairing's own; Add the key, Pair again" },
  { label: "perm.allow", icon: "AllowIcon", also: "Allow microphone" },
  { label: "hosts.devices.renameSave", icon: "SaveIcon" },
  { label: "hosts.retry", icon: "RefreshIcon", also: "Try again after a failure, Check again, Reconnect, Reload, New code" },
  { label: "hosts.addShort", icon: "AddIcon", also: "Pair a device, Connect to a machine (a new one)" },
  { label: "keys.replace", icon: "ReplaceKeyIcon" },
  { label: "agents.update", icon: "UpdateIcon" },
  { label: "voiceModels.openSettings", icon: "SettingsIcon" },
  { label: "stage.chooseConversation", icon: "ConversationsIcon" },
];

/** Each role once with its rule, a confirm row in its order, the destructive icons, and which buttons carry an icon and which. */
export const Rules: Story = {
  parameters: { catalogue: { width: 900 } },
  render: () => {
    const t = translator();
    return (
      <div className="roles-rules">
        {RULES.map(({ role, variant, tone, label, params, icon: name, iconEnd, sentence, line }) => {
          const Lead = icon(name);
          const End = icon(iconEnd);
          const button = <Button variant={variant} tone={tone}>{Lead && <Lead />}{t(label, params)}{End && <End />}</Button>;
          return <figure key={role} className="roles-rule">
            <div>{sentence ? <p className="roles-sentence">{t(sentence)} {button}</p> : button}</div>
            <figcaption><b>{role}</b><p>{line}</p></figcaption>
          </figure>;
        })}
        <figure className="roles-rule">
          <div className="roles-order"><Button variant="secondary" size="sm">{t("hosts.cancel")}</Button>
            <Button variant="danger" size="sm"><Icons.UnlinkIcon />{t("keys.disconnect")}</Button></div>
          <figcaption><b>order</b><p>Cancel first (and focused), the action last at the trailing edge. A Retry keeps the role of what it retries; in a notice it is secondary.</p></figcaption>
        </figure>
        <figure className="roles-rule roles-rule--icons">
          <ul>{DESTRUCTIVE.map(({ icon: name, means }) => {
            const Glyph = icon(name)!;
            return <li key={name}><Glyph size={16} /><code>{name}</code><span>{means}</span></li>;
          })}</ul>
          <figcaption><b>destructive icons</b><p>On the entry and on the confirm, before the label.</p></figcaption>
        </figure>
        <figure className="roles-rule">
          <figcaption><b>icons · which buttons</b><p>The icon says what the button does, so an action wears it in every role it takes,
            before its words; an arrow that goes on comes after them. Primary and tonal always, but an acknowledgement; danger and
            a retry always; a secondary or a helper only when its action is in the list below; leaving, and a link, never.</p></figcaption>
          <div className="roles-buttons">{ICON_ROLES.map(({ role, variant, tone, label, icon: name, iconEnd, note }) => {
            const Lead = icon(name);
            const End = icon(iconEnd);
            return <figure key={role + label} className="roles-specimen">
              <Button variant={variant} tone={tone} size="sm">{Lead && <Lead />}{t(label)}{End && <End />}</Button>
              <figcaption><b>{role}</b>{note}</figcaption>
            </figure>;
          })}</div>
        </figure>
        <figure className="roles-rule">
          <figcaption><b>icons · which icon</b><p>Each action and its icon, named for what it means (@sidevoice/ui/icons). A new
            action names its icon in Button.tsx first; design-system/button-icons.test.ts holds the app to it.</p></figcaption>
          <div className="roles-buttons">{VOCABULARY.map(({ label, icon: name, after, also }) => {
            const Glyph = icon(name)!;
            return <figure key={label} className="roles-specimen">
              <Button variant="secondary" size="sm">{!after && <Glyph />}{t(label)}{after && <Glyph />}</Button>
              <figcaption><b>{name}</b>{also}</figcaption>
            </figure>;
          })}</div>
        </figure>
      </div>
    );
  },
};
