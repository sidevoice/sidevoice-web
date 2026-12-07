import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ComponentType } from "react";
import { Button, type ButtonVariant } from "@sidevoice/ui/primitives";
import * as Icons from "@sidevoice/ui/icons";
import { translator, type MessageKey } from "../i18n/translator";
import "./ButtonRoles.css";

/* The buttons' roles, as decided (the button roles proposal, briefs/design-system-handover-2026-11-30/button-roles-proposal.md,
 * applied 2026-12-01): each role once with its rule, drawn with the real Button, and which buttons carry an icon. Light theme, in
 * the decided colours. The rules' captions are the catalogue's, not the product's: they are not in the message catalogues. */

/** An icon of the set, by its name in @sidevoice/ui/icons. */
type AuditIcon = Extract<keyof typeof Icons, `${string}Icon`>;

const icon = (name: AuditIcon | undefined) => (name ? Icons[name] as ComponentType<{ size?: number }> : null);

const meta = {
  title: "Product/Button roles",
  tags: ["!autodocs"],
  // Light: the roles are under review here, not the colour.
  globals: { theme: "light" },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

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
