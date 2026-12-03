import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState, type ComponentProps, type CSSProperties, type ReactNode } from "react";
import { fn } from "storybook/test";
import tokensCss from "../styles/tokens.css?raw";
import { Button } from "./Button";
import { CopyButton } from "./CopyButton";
import { FINISHES, FINISH_ROLES, SHIPPED_TONAL_EDGE, colour, edgeOnPage, finishCss, lowestContrast, resolve, themeTokens, type Finish, type FinishRole, type FinishTheme } from "./button-finish";
import { AddIcon, ArrowRightIcon, DownloadsIcon, LinkIcon, RefreshIcon, SaveIcon, UnlinkIcon } from "../icons/Icons";

/* The one button, and its hierarchy (ds-polish/button.md). There is no default look: every call site names its role.
 * Catalogue labels are English; what the product says comes from the catalogue (`t`). */
const meta = {
  title: "Primitives/Button",
  component: Button,
  args: { children: "Continue", onClick: fn(), variant: "primary" },
  argTypes: {
    variant: { control: "inline-radio", options: ["primary", "tonal", "secondary", "ghost", "danger", "link"] },
    tone: { control: "inline-radio", options: ["accent", "neutral", "danger"] },
    size: { control: "inline-radio", options: ["sm", "md", "lg", "icon", "icon-sm"] },
  },
} satisfies Meta<typeof Button>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

function Role({ name, use, children }: { name: string; use: string; children: ReactNode }) {
  return <>
    <div><p className="catalogue-label" style={{ margin: 0 }}>{name}</p><span className="muted" style={{ fontSize: "var(--sv-font-xs)" }}>{use}</span></div>
    <div className="catalogue-row">{children}</div>
  </>;
}
const roles = { display: "grid", gridTemplateColumns: "minmax(180px, 260px) minmax(0, 1fr)", gap: "18px 24px", alignItems: "center" } as const;
/** What the catalogue's Copy details copies: a failed service's details, as JSON. */
const DETAILS = JSON.stringify({ state: "service-failed", service: "launchd", attempts: 2, limit: 3 }, null, 2);

/** The hierarchy, from loudest to quietest, with what each role is for. */
export const Hierarchy: Story = {
  render: () => (
    <div style={roles}>
      <Role name="primary" use="The region's most likely next step. One per region."><Button variant="primary">Continue</Button><Button variant="primary"><DownloadsIcon />Download</Button></Role>
      <Role name="tonal (new)" use="An affirmative action repeated per row: Connect, Install, Try it."><Button variant="tonal"><LinkIcon />Connect</Button><Button variant="tonal">Try it</Button></Role>
      <Role name="secondary" use="A supporting action beside a primary; an Alert's action. Copy details is the real copy action (Primitives/CopyButton, labelled): press it."><CopyButton labelled variant="secondary" size="md" label={"Copy details"} text={DETAILS} /><Button variant="secondary"><RefreshIcon />Retry</Button></Role>
      <Role name="ghost (tertiary)" use="Close, Back, Skip for now (neutral); inline actions (accent). Cancel is secondary."><Button variant="ghost" tone="neutral">Skip for now</Button><Button variant="ghost">Test again</Button></Role>
      <Role name="destructive entry" use="Opens the confirmation: danger text, no fill."><Button variant="ghost" tone="danger"><UnlinkIcon />Disconnect</Button><Button variant="secondary" tone="danger">Delete all data…</Button></Role>
      <Role name="danger" use="Only the confirming step of a destructive action."><Button variant="danger">Forget this machine</Button></Role>
      <Role name="link" use="Inline, inside a sentence (the crash reports notice's link to Settings was a hand-made link of its own until T20)."><p style={{ margin: 0 }}>Crash reports are on. <Button variant="link">Learn more</Button></p></Role>
    </div>
  ),
};

/** A region in use: one primary, tonal for repeated actions, a secondary Cancel; a destructive entry and its confirm. */
export const InARegion: Story = {
  render: () => (
    <div className="catalogue-stack">
      <div className="ui-card" style={{ display: "grid", gap: 12, padding: 16 }}>
        {["OpenAI", "ElevenLabs", "Deepgram"].map((name) => <div key={name} style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span>{name}</span><Button variant="tonal" size="sm"><LinkIcon />Connect</Button></div>)}
      </div>
      <div className="catalogue-row" style={{ justifyContent: "flex-end" }}>
        <Button variant="secondary">Cancel</Button><Button variant="primary">Save</Button>
      </div>
      <div className="catalogue-row">
        <Button variant="ghost" tone="danger">Forget this machine…</Button>
        <span className="muted">→</span>
        <Button variant="secondary" size="sm">Cancel</Button><Button variant="danger" size="sm">Forget</Button>
      </div>
    </div>
  ),
};

export const Sizes: Story = {
  render: () => (
    <div className="catalogue-stack">
      {(["primary", "tonal", "secondary"] as const).map((variant) => <div key={variant} className="catalogue-row">
        <Button variant={variant} size="lg"><AddIcon />Large</Button>
        <Button variant={variant}><AddIcon />Medium</Button>
        <Button variant={variant} size="sm"><AddIcon />Small</Button>
        <Button variant={variant} size="sm">OK</Button>
        <Button variant={variant} size="sm">Continue<ArrowRightIcon /></Button>
      </div>)}
      <span className="muted" style={{ fontSize: "var(--sv-font-xs)" }}>48/40/32 high, radius 12/10/8 (a quarter of the height), padding 20/16/12, icons 20/18/16 with a gap of 8/8/6, and 2px less padding on the side that carries an icon — before the words (Add) or after them (Continue →). A minimum width of 96/80 at lg/md; sm keeps its words' width. Icon-only buttons: IconButton.</span>
    </div>
  ),
};

/** Busy, pressed for real: a wait under 150ms shows no spinner at all (Save); a longer one shows it from 150ms and keeps it 400ms
 *  from then, though the wait ends sooner (Connect: done at 220ms, spinner until 550ms); a long one ends with the wait (Retry).
 *  The words fade under the spinner, not away: the button keeps its width and its name. A press does nothing while it waits;
 *  once the wait is over it counts again, even while the spinner is still held for the eye. */
export const Busy: Story = {
  name: "Busy (press them)",
  render: function Render() {
    const [busy, setBusy] = useState<string | null>(null);
    const run = (id: string, ms: number) => { setBusy(id); setTimeout(() => setBusy((now) => (now === id ? null : now)), ms); };
    return (
      <div className="catalogue-stack">
        <div className="catalogue-row">
          <Button variant="primary" loading={busy === "quick"} onClick={() => run("quick", 100)}><SaveIcon />Save · 100ms</Button>
          <Button variant="tonal" loading={busy === "short"} onClick={() => run("short", 220)}><LinkIcon />Connect · 220ms</Button>
          <Button variant="secondary" loading={busy === "long"} onClick={() => run("long", 1500)}><RefreshIcon />Retry · 1.5s</Button>
        </div>
        <span className="muted" style={{ fontSize: "var(--sv-font-xs)" }}>Busy at once for assistive tech and for presses (aria-busy); the spinner only after 150ms, then 400ms at least.</span>
      </div>
    );
  },
};

export const States: Story = {
  render: () => (
    <div className="catalogue-stack">
      <div className="catalogue-row">
        <Button variant="primary" loading>Loading</Button>
        <Button variant="tonal" loading>Loading</Button>
        <Button variant="primary" disabled>Disabled</Button>
        <Button variant="secondary" disabled>Disabled</Button>
      </div>
      <div className="catalogue-row">
        <Button variant="secondary" disabled blockedBy="why-blocked" onBlocked={fn()}>Blocked by a reason</Button>
        <span id="why-blocked" className="muted">The reason, which the button reads as its description.</span>
      </div>
      <Button variant="primary" block>Block: fills its column</Button>
    </div>
  ),
};

/* Every look of the button in every interaction state, side by side: at rest, hovered, pressed, focused from the keyboard,
 * disabled (the `disabled` attribute: a fieldset that is off), blocked (aria-disabled with a reason: focusable, the same look as
 * disabled) and busy (its spinner; its own colours, not the disabled ones). Hover, press and focus are forced by storybook-addon-pseudo-states on the cells that name them, so what shows
 * is the stylesheet's own :hover, :active and :focus-visible (a press is also a hover: the press is gated on :hover:active). */
const LOOKS: { name: string; props: Pick<ComponentProps<typeof Button>, "variant" | "tone"> }[] = [
  { name: "primary", props: { variant: "primary" } },
  { name: "tonal", props: { variant: "tonal" } },
  { name: "secondary", props: { variant: "secondary" } },
  { name: "ghost", props: { variant: "ghost" } },
  { name: "ghost neutral", props: { variant: "ghost", tone: "neutral" } },
  { name: "ghost danger", props: { variant: "ghost", tone: "danger" } },
  { name: "secondary danger", props: { variant: "secondary", tone: "danger" } },
  { name: "danger", props: { variant: "danger" } },
];
const INTERACTIONS = ["rest", "hover", "press", "focus", "disabled", "blocked", "busy"] as const;

export const InteractionStates: Story = {
  name: "Hover, press, focus",
  parameters: { pseudo: { hover: [".is-hover"], active: [".is-press"], focusVisible: [".is-focus"] } },
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: `max-content repeat(${INTERACTIONS.length}, max-content)`, gap: "12px 16px", alignItems: "center" }}>
      <span />
      {INTERACTIONS.map((state) => <p key={state} className="catalogue-label" style={{ margin: 0 }}>{state}</p>)}
      {LOOKS.map(({ name, props }) => <div key={name} style={{ display: "contents" }}>
        <p className="catalogue-label" style={{ margin: 0 }}>{name}</p>
        {INTERACTIONS.map((state) => <span key={state}>
          <Button {...props} size="sm" className={state === "press" ? "is-hover is-press" : `is-${state}`} disabled={state === "disabled" || state === "blocked"}
            blockedBy={state === "blocked" ? "button-states-why" : undefined} loading={state === "busy"}><AddIcon />Connect</Button>
        </span>)}
      </div>)}
      <span id="button-states-why" hidden>Blocked: the reason the page shows.</span>
    </div>
  ),
};

/* ----- Finish options (T8a, catalogue only; decision for the human). The operator asked for buttons "a bit more interesting":
 * today's flat finish beside a subtle top-lit gradient and an inner highlight with a layered shadow (R1 §4.3–4.4), for the
 * raised roles, in both themes. The options are this story's own stylesheet (button-finish.ts), laid over the real tokens;
 * the product keeps today's. Hover them: each option hovers on its role's own hover fill; pressed, all press as today. Under
 * each, the lowest contrast of its text against any stop of its gradient, at rest and hovered (button-finish.test.ts holds
 * every one to 4.5:1). */
const TOKENS = themeTokens(tokensCss);
const SPECIMEN: Record<FinishRole, ReactNode> = {
  primary: <Button variant="primary"><DownloadsIcon />Download</Button>,
  tonal: <Button variant="tonal"><LinkIcon />Connect</Button>,
  secondary: <Button variant="secondary"><RefreshIcon />Retry</Button>,
  danger: <Button variant="danger"><UnlinkIcon />Forget</Button>,
};
const panel = (): CSSProperties => ({ padding: 20, borderRadius: 18, background: "var(--sv-surface)", color: "var(--sv-text)", boxShadow: "inset 0 0 0 1px var(--sv-hairline)" });
const ratio = (value: number) => `${value.toFixed(1)}:1`;

function Contrast({ theme, role, finish }: { theme: FinishTheme; role: FinishRole; finish: Finish }) {
  const edges = lowestContrast(TOKENS, theme, role, finish);
  const words = lowestContrast(TOKENS, theme, role, finish, "words");
  const style = { fontSize: "var(--sv-font-xs)", color: edges >= 4.5 ? "var(--sv-text-muted)" : "var(--sv-warning)" };
  return <span style={style}>{edges >= 4.5 ? `AA · ${ratio(edges)} at worst` : `${ratio(edges)} at the top edge · ${ratio(words)} under the words`}</span>;
}

function FinishPanel({ theme }: { theme: FinishTheme }) {
  return (
    <div data-theme={theme} data-finish-theme={theme} style={{ ...panel(), display: "grid", gridTemplateColumns: `minmax(160px, 220px) repeat(${FINISH_ROLES.length}, max-content)`, gap: "16px 20px", alignItems: "start" }}>
      <p className="catalogue-label" style={{ margin: 0 }}>{theme === "light" ? "Light" : "Grafito (dark)"}</p>
      {FINISH_ROLES.map((role) => <p key={role} className="catalogue-label" style={{ margin: 0 }}>{role}</p>)}
      {FINISHES.map((finish) => <div key={finish.id} data-finish={finish.id} style={{ display: "contents" }}>
        <div><p className="catalogue-label" style={{ margin: 0 }}>{finish.name}</p><span className="muted" style={{ fontSize: "var(--sv-font-xs)" }}>{finish.note}</span></div>
        {FINISH_ROLES.map((role) => <div key={role} style={{ display: "grid", gap: 6, justifyItems: "start" }}>
          {SPECIMEN[role]}
          <Contrast theme={theme} role={role} finish={finish.id} />
        </div>)}
      </div>)}
    </div>
  );
}

/** One finish in a region, as a screen would wear it: rows of tonal Connect, an Alert-like Retry, Cancel + Save, a destructive
 *  entry and its confirm. */
function FinishInARegion({ theme, finish }: { theme: FinishTheme; finish: Finish }) {
  return (
    <div data-theme={theme} data-finish-theme={theme} style={panel()}><div data-finish={finish} style={{ display: "grid", gap: 12 }}>
      {["OpenAI", "ElevenLabs"].map((name) => <div key={name} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <span>{name}</span><Button variant="tonal" size="sm"><LinkIcon />Connect</Button></div>)}
      <div className="catalogue-row" style={{ justifyContent: "space-between" }}>
        <Button variant="secondary" size="sm"><RefreshIcon />Retry</Button>
        <span className="catalogue-row"><Button variant="secondary">Cancel</Button><Button variant="primary"><SaveIcon />Save</Button></span>
      </div>
      <div className="catalogue-row"><Button variant="ghost" tone="danger" size="sm"><UnlinkIcon />Forget this machine…</Button><Button variant="danger" size="sm"><UnlinkIcon />Forget</Button></div>
    </div></div>
  );
}

export const FinishOptions: StoryObj<{ finish: Finish }> = {
  name: "Finish options",
  args: { finish: "flat" },
  argTypes: { finish: { name: "In a region", control: "inline-radio", options: FINISHES.map((finish) => finish.id) } },
  parameters: { controls: { include: ["finish"] } },
  render: ({ finish }) => (
    <div className="catalogue-stack" style={{ gap: 20, maxWidth: "none" }}>
      <style>{finishCss()}</style>
      <FinishPanel theme="light" />
      <FinishPanel theme="dark" />
      <p className="catalogue-label" style={{ margin: 0 }}>In a region: {FINISHES.find((option) => option.id === finish)?.name} (the control above)</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 20 }}>
        <FinishInARegion theme="light" finish={finish} />
        <FinishInARegion theme="dark" finish={finish} />
      </div>
    </div>
  ),
};

/* ----- The tonal's edge (T8a, shipped at the middle strength; the strength is the human's to confirm): a hairline in its own
 * ink in light (the deep ochre), the accent's hue in Grafito, drawn as a ring so nothing moves, firmer by 8 points hovered.
 * Each strength with its contrast on the page; the secondary's ring is 1.55:1 in light, 1.43:1 in Grafito. */
const EDGE_STRENGTHS: Record<FinishTheme, readonly number[]> = { light: [22, 28, 36], dark: [18, 24, 32] };
function edgeColour(theme: FinishTheme, strength: number) {
  return theme === "light" ? `rgb(107 70 0 / ${strength}%)` : `color-mix(in srgb, var(--sv-accent) ${strength}%, transparent)`;
}
function edgeRatio(theme: FinishTheme, strength: number) {
  const hue = theme === "light" ? [107, 70, 0] : colour(resolve(TOKENS.dark, "var(--sv-accent)")).slice(0, 3);
  return edgeOnPage(TOKENS, theme, [hue[0], hue[1], hue[2], strength / 100]);
}

export const TonalEdge: Story = {
  name: "Tonal edge strength",
  render: () => (
    <div className="catalogue-stack" style={{ gap: 20, maxWidth: "none" }}>
      {(["light", "dark"] as const).map((theme) => <div key={theme} data-theme={theme} style={{ ...panel(), display: "grid", gridTemplateColumns: "repeat(4, max-content)", gap: "12px 28px", alignItems: "center" }}>
        <p className="catalogue-label" style={{ margin: 0 }}>{theme === "light" ? "Light" : "Grafito (dark)"}</p>
        {EDGE_STRENGTHS[theme].map((strength) => <div key={strength} style={{ display: "grid", gap: 6, justifyItems: "start",
          ["--sv-button-tonal-edge" as string]: edgeColour(theme, strength), ["--sv-button-tonal-edge-hover" as string]: edgeColour(theme, strength + 8) } as CSSProperties}>
          <Button variant="tonal"><LinkIcon />Connect</Button>
          <span style={{ fontSize: "var(--sv-font-xs)", color: "var(--sv-text-muted)" }}>{strength}%{strength === SHIPPED_TONAL_EDGE[theme] ? " (shipped)" : ""} · {ratio(edgeRatio(theme, strength))} on the page</span>
        </div>)}
      </div>)}
    </div>
  ),
};
