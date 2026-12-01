import type { Meta, StoryObj } from "@storybook/react-vite";
import { composeStories } from "@storybook/react-vite";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Alert } from "../../components/ui/Alert";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { ChoiceCard, ListRow } from "../../components/ui/Card";
import { Chip } from "../../components/ui/Chip";
import { IconButton } from "../../components/ui/IconButton";
import { ArrowRightIcon, LinkIcon, MachinesIcon, SettingsIcon } from "../../components/ui/Icons";
import { ProgressBar } from "../../components/ui/ProgressBar";
import { Segmented } from "../../components/ui/Segmented";
import { Switch } from "../../components/ui/Switch";
import { Tabs } from "../../components/ui/Tabs";
import { OverlayPortalProvider, Tooltip } from "../../components/ui/Tooltip";
import * as RoomShellStories from "../../app/RoomShell.stories";
import * as CallStageStories from "../../features/call/CallStage.stories";
import * as SettingsDialogStories from "../../features/settings/SettingsDialog.stories";
import { BUTTON_SCREENS, openEveryRename, stubMachineDevices } from "../../features/ButtonScreens.parts";
import { translator } from "../../i18n/translator";
import type { MustardText, Palette } from "../../lib/palette";
import "./palette-options.css";

/* The open brand-palette decision (V4, operator 2026-12-01; styles/theme.css data-sv-palette, lib/palette.ts): berenjena,
 * and each candidate (mustard, petrol) twice — only its primary changed (and its tonal), or the whole palette derived from
 * it by one table of rules. Every board draws the five options side by side, each column (or row) in its own scope, light
 * only (in dark every option is berenjena). The toolbar's "Palette" puts one option on the whole catalogue instead, and its
 * "Mustard text" picks the ink on mustard's fill for every mustard column here too. Swatches: the tokens and their ratios as
 * this browser resolves them. Controls: the selected states that draw on the accent. Button screens: the primary's boards.
 * Room, Settings, Stage: real screens, the stories' own (composed), once per option. What a column opens (a tooltip, a menu)
 * draws inside it, in its scope; a modal is the page's and wears the toolbar's option. The captions are the catalogue's, not
 * the product's. */

interface Option { palette: Palette; name: string; note: string }
const OPTIONS: Option[] = [
  { palette: "berenjena", name: "Berenjena", note: "today · no scope" },
  { palette: "mustard", name: "Mustard · primary only", note: "data-sv-palette=\"mustard\" · E's primary and tonal, the rest berenjena" },
  { palette: "mustard-full", name: "Mustard · full palette", note: "data-sv-palette=\"mustard-full\" · accent the brand's mustard text #7d5300, light a softened mustard" },
  { palette: "petrol", name: "Petrol · primary only", note: "data-sv-palette=\"petrol\" · F's primary and tonal, the rest berenjena" },
  { palette: "petrol-full", name: "Petrol · full palette", note: "data-sv-palette=\"petrol-full\" · accent #1f5f74, light #9ccbd9" },
];
const TONES: { tone: MustardText; name: string }[] = [
  { tone: "noche", name: "Noche (today)" }, { tone: "umber", name: "Umber" }, { tone: "ink", name: "Ink" },
];
const scopeOf = (palette: Palette) => (palette === "berenjena" ? undefined : palette);

/* ----- Colours as this browser resolves them: a probe's computed colour, in rgb() or color(srgb …). */

type Rgba = [number, number, number, number];
function parseColour(value: string): Rgba | null {
  const rgb = /^rgba?\(([^)]+)\)$/.exec(value);
  if (rgb) { const [r, g, b, a = 1] = rgb[1].split(/[\s,/]+/).filter(Boolean).map(Number.parseFloat); return [r, g, b, a]; }
  const srgb = /^color\(srgb ([^)]+)\)$/.exec(value);
  if (srgb) { const [r, g, b, a = 1] = srgb[1].split(/[\s/]+/).filter(Boolean).map(Number.parseFloat); return [r * 255, g * 255, b * 255, a]; }
  return null;
}
const hexOf = ([r, g, b]: Rgba) => "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
function contrast(a: Rgba, b: Rgba) {
  const luminance = ([r, g, bl]: Rgba) => {
    const f = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(bl);
  };
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

/** The colour `expression` (a var() with its fallback, as a component reads it) resolves to inside `host`. */
function resolved(host: HTMLElement, expression: string): Rgba | null {
  const probe = document.createElement("span");
  probe.style.color = expression;
  host.appendChild(probe);
  const value = getComputedStyle(probe).color;
  probe.remove();
  return parseColour(value);
}

/** The root's attributes the toolbar's switches set: what a measured colour can change with. */
const ROOT_SWITCHES = ["data-theme", "data-sv-palette", "data-sv-mustard-text", "data-sv-primary", "data-sv-tooltip"];

/** What `read` measures inside the element it is given: once drawn, and again whenever a toolbar switch changes the root. */
function useMeasured<T, Host extends HTMLElement = HTMLDivElement>(read: (host: HTMLElement) => T) {
  const ref = useRef<Host>(null);
  const reader = useRef(read);
  const [value, setValue] = useState<T | null>(null);
  useEffect(() => {
    let frame = 0;
    // A frame later: the toolbar's decorator sets the root's attributes in its own effect, which runs after this one.
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => { if (ref.current) setValue(reader.current(ref.current)); });
    };
    measure();
    const observer = new MutationObserver(measure);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ROOT_SWITCHES });
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, []);
  return [ref, value] as const;
}

/* ----- Swatches. */

/** [name, the fill, the ink drawn on it]. Each a var() with the fallback its component uses. */
const SWATCHES: [string, string, string][] = [
  ["primary", "var(--sv-button-primary-bg)", "var(--sv-button-primary-fg)"],
  ["tonal", "var(--sv-button-tonal-bg, var(--sv-accent-soft))", "var(--sv-button-tonal-fg, var(--sv-accent-text))"],
  ["accent", "var(--sv-accent)", "var(--sv-on-accent)"],
  ["accent hover", "var(--sv-accent-hover)", "var(--sv-on-accent)"],
  ["accent pressed", "var(--sv-accent-active)", "var(--sv-on-accent)"],
  ["accent soft", "var(--sv-accent-soft)", "var(--sv-accent-text)"],
  ["soft hover", "var(--sv-accent-soft-hover)", "var(--sv-accent-text)"],
  ["accent text", "var(--sv-bg)", "var(--sv-accent-text)"],
  ["focus ring", "var(--sv-bg)", "var(--sv-focus)"],
  ["subtle ground", "var(--sv-bg-subtle)", "var(--sv-text-muted)"],
  ["sunken ground", "var(--sv-bg-sunken)", "var(--sv-text-muted)"],
  ["border", "var(--sv-bg)", "var(--sv-border)"],
  ["boundary", "var(--sv-bg)", "var(--sv-border-strong)"],
  ["person's bubble", "var(--sv-chat-person-bg)", "var(--sv-chat-person-fg)"],
  ["tooltip (soft)", "var(--sv-tooltip-bg)", "var(--sv-tooltip-text)"],
  ["positive · stays", "var(--sv-positive-soft)", "var(--sv-positive)"],
  ["warning · stays", "var(--sv-warning-soft)", "var(--sv-warning)"],
  ["danger · stays", "var(--sv-danger-soft)", "var(--sv-danger)"],
  ["voice · stays", "var(--sv-voice)", "var(--sv-on-voice)"],
];
/** [what, the ink, its ground, the minimum (WCAG 2 AA)]. */
const PAIRS: [string, string, string, number][] = [
  ["primary text on its fill", "var(--sv-button-primary-fg)", "var(--sv-button-primary-bg)", 4.5],
  ["primary text pressed", "var(--sv-button-primary-fg)", "var(--sv-button-primary-active)", 4.5],
  ["the primary's edge on the page", "var(--sv-button-primary-edge)", "var(--sv-bg)", 3],
  ["tonal text on its fill", "var(--sv-button-tonal-fg, var(--sv-accent-text))", "var(--sv-button-tonal-bg, var(--sv-accent-soft))", 4.5],
  ["accent text on the page", "var(--sv-accent-text)", "var(--sv-bg)", 4.5],
  ["accent text on its soft fill", "var(--sv-accent-text)", "var(--sv-accent-soft)", 4.5],
  ["text on the accent", "var(--sv-on-accent)", "var(--sv-accent)", 4.5],
  ["selected line on its soft fill", "var(--sv-accent)", "var(--sv-accent-soft)", 3],
  ["focus ring on the page", "var(--sv-focus)", "var(--sv-bg)", 3],
  ["focus ring on a subtle ground", "var(--sv-focus)", "var(--sv-bg-subtle)", 3],
  ["a control's boundary", "var(--sv-border-strong)", "var(--sv-bg)", 3],
  ["the person's words", "var(--sv-chat-person-fg)", "var(--sv-chat-person-bg)", 4.5],
  ["the person's quieter words", "var(--sv-chat-person-subtle)", "var(--sv-chat-person-bg)", 4.5],
];

function SwatchGrid() {
  const [ref, values] = useMeasured((host) => SWATCHES.map(([, fill, ink]) => [resolved(host, fill), resolved(host, ink)] as const));
  return (
    <div ref={ref} className="po-swatches">
      {SWATCHES.map(([name, fill, ink], i) => {
        const [bg, fg] = values?.[i] ?? [null, null];
        return (
          <figure key={name} className="po-swatch">
            <span className="po-chip" style={{ background: fill, color: ink }}>Aa</span>
            <figcaption><b>{name}</b><span>{bg ? hexOf(bg) : "…"} · {fg ? hexOf(fg) : "…"}</span></figcaption>
          </figure>
        );
      })}
    </div>
  );
}

function RatioList() {
  const [ref, values] = useMeasured<(number | null)[], HTMLUListElement>((host) => PAIRS.map(([, ink, ground]) => {
    const [fg, bg] = [resolved(host, ink), resolved(host, ground)];
    return fg && bg && fg[3] === 1 && bg[3] === 1 ? contrast(fg, bg) : null;
  }));
  return (
    <ul ref={ref} className="po-ratios">
      {PAIRS.map(([what, , , min], i) => {
        const ratio = values?.[i];
        const pass = ratio != null && ratio >= min;
        return <li key={what} data-pass={ratio == null ? undefined : pass}><span>{what}</span><b>{ratio == null ? "…" : `${ratio.toFixed(2)}:1`}</b><i>{min}:1</i></li>;
      })}
    </ul>
  );
}

/** Mustard's ink on its fill, each tone on its own primary (the palette and the tone set together, where the primary resolves). */
function MustardTones({ palette }: { palette: Palette }) {
  const t = translator();
  return (
    <div className="po-tones">
      {TONES.map(({ tone, name }) => (
        <div key={tone} className="po-tone" data-sv-palette={palette} data-sv-mustard-text={tone}>
          <Button variant="primary">{t("wizard.continue")}<ArrowRightIcon /></Button>
          <Ratio label={name} ink="var(--sv-button-primary-fg)" ground="var(--sv-button-primary-bg)" />
        </div>
      ))}
    </div>
  );
}

function Ratio({ label, ink, ground }: { label: string; ink: string; ground: string }) {
  const [ref, ratio] = useMeasured<number | null, HTMLSpanElement>((host) => {
    const [fg, bg] = [resolved(host, ink), resolved(host, ground)];
    return fg && bg ? contrast(fg, bg) : null;
  });
  return <span ref={ref} className="po-tone-name">{label} · {ratio == null ? "…" : `${ratio.toFixed(2)}:1`}</span>;
}

/* ----- The boards. */

/** An option's own box: its scope, its name on top, and a place inside it where what it opens draws (tooltips, menus, a
 *  select's list), so the scope reaches those too. */
function Scoped({ option, className, children }: { option: Option; className: string; children: ReactNode }) {
  const [overlays, setOverlays] = useState<HTMLDivElement | null>(null);
  return (
    <section className={className} data-sv-palette={scopeOf(option.palette)}>
      <header className="po-head"><strong>{option.name}</strong><span>{option.note}</span></header>
      <div ref={setOverlays} className="po-overlays" />
      {overlays && <OverlayPortalProvider container={overlays}>{children}</OverlayPortalProvider>}
    </section>
  );
}

/** One column per option, each in its scope. */
function Columns({ draw, width }: { draw: (option: Option) => ReactNode; width?: number }) {
  return (
    <div className="po-columns" style={{ "--po-options": OPTIONS.length, ...(width ? { "--po-col": `${width}px` } : {}) } as CSSProperties}>
      {OPTIONS.map((option) => <Scoped key={option.palette} option={option} className="po-col">{draw(option)}</Scoped>)}
    </div>
  );
}

/** One row per option, each in its scope: for a whole page. */
function Rows({ draw }: { draw: (option: Option) => ReactNode }) {
  return (
    <div className="po-rows">
      {OPTIONS.map((option) => <Scoped key={option.palette} option={option} className="po-row">{draw(option)}</Scoped>)}
    </div>
  );
}

function ControlsBoard() {
  const t = translator();
  const [tab, setTab] = useState<"general" | "voice" | "call">("general");
  const [look, setLook] = useState<"system" | "light" | "dark">("light");
  const [on, setOn] = useState(true);
  const [card, setCard] = useState<"here" | "other">("here");
  const [chip, setChip] = useState(true);
  return (
    <div className="po-controls">
      <div className="po-line">
        <Button variant="primary">{t("wizard.continue")}<ArrowRightIcon /></Button>
        <Button variant="tonal"><LinkIcon />{t("keys.connect")}</Button>
        <Button variant="secondary">{t("keys.replace")}</Button>
      </div>
      <div className="po-line">
        <Button variant="ghost">{t("hosts.viewLog")}</Button>
        <Button variant="ghost" tone="neutral">{t("hosts.cancel")}</Button>
        <Button variant="link">{t("try.seeAll")}</Button>
        <Button variant="secondary" className="po-focus">Focus ring</Button>
      </div>
      <Tabs label="Tabs" value={tab} onChange={setTab} items={[{ value: "general", label: t("settings.section.general") }, { value: "voice", label: t("settings.section.voice") }, { value: "call", label: t("settings.section.call") }]} />
      <Segmented label={t("settings.appearance")} value={look} onChange={setLook}
        items={[{ value: "system", label: t("settings.appearance.system") }, { value: "light", label: t("settings.appearance.light") }, { value: "dark", label: t("settings.appearance.dark") }]} />
      <div className="po-line">
        <Switch checked={on} onChange={setOn} aria-label="On" />
        <Switch checked={!on} onChange={(next) => setOn(!next)} aria-label="Off" />
        <Chip pressed={chip} onClick={() => setChip(!chip)}>Connector</Chip>
        <Chip pressed={!chip} onClick={() => setChip(!chip)}>Voice</Chip>
        <Badge tone="accent">New</Badge>
        <Badge tone="accent" appearance="solid" count={3} />
      </div>
      <div className="po-cards">
        <ChoiceCard selected={card === "here"} onSelect={() => setCard("here")}><strong>{t("hosts.thisComputer")}</strong></ChoiceCard>
        <ChoiceCard selected={card === "other"} onSelect={() => setCard("other")}><strong>NUC</strong></ChoiceCard>
      </div>
      <div className="po-list">
        <ListRow selected lead={<MachinesIcon />} title="NUC" sub="Online" />
        <ListRow lead={<MachinesIcon />} title="Workstation" sub="Offline" />
      </div>
      <ProgressBar label="whisper-base" value={180} max={480} units="bytes" />
      <div className="po-line">
        <Badge status="connected">Connected</Badge>
        <Badge status="attention">Needs attention</Badge>
        <Badge status="error">Error</Badge>
        <Badge status="disconnected">Offline</Badge>
      </div>
      <Alert tone="accent" title={t("settings.appearance")}>{t("settings.appearance.hint")}</Alert>
      <div className="po-bubble"><span>Can you check the build?</span><small>12:04 ✓✓</small></div>
      <div className="po-line po-tips">
        <PinnedTip label={`${t("header.settings")} · soft`} />
        <PinnedTip label={`${t("header.settings")} · D`} tooltip="brand" />
      </div>
    </div>
  );
}

/** A tooltip shown pinned, drawn inside its own box so the box's scope reaches it (the column's, and `tooltip`'s option). */
function PinnedTip({ label, tooltip }: { label: string; tooltip?: "brand" }) {
  const [portal, setPortal] = useState<HTMLSpanElement | null>(null);
  return (
    <span className="po-tip" data-sv-tooltip={tooltip}>
      <span ref={setPortal} />
      {portal && <OverlayPortalProvider container={portal}>
        <Tooltip pinned content={label}><IconButton tooltip={false} label={label}><SettingsIcon /></IconButton></Tooltip>
      </OverlayPortalProvider>}
    </span>
  );
}

const room = composeStories(RoomShellStories);
const settings = composeStories(SettingsDialogStories);
const stage = composeStories(CallStageStories);

const meta = {
  title: "Foundations/Palette options",
  tags: ["!autodocs"],
  // Light, and the toolbar's palette, primary and tooltip at their defaults, so each column's scope is the only one in play.
  globals: { theme: "light", primary: "brand", palette: "berenjena", tooltip: "soft" },
  parameters: { layout: "fullscreen" },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** The tokens each option resolves to, and the pairs that must hold, measured in this browser. */
export const Swatches: Story = {
  parameters: { catalogue: { width: 1720 } },
  render: () => <Columns width={320} draw={({ palette }) => <>
    <SwatchGrid />
    <RatioList />
    {palette.startsWith("mustard") && <MustardTones palette={palette} />}
  </>} />,
};

/** The selected states, the buttons' roles, a tooltip (soft and D), an accent alert and the person's bubble per option. */
export const Controls: Story = {
  parameters: { catalogue: { width: 2220 } },
  render: () => <Columns width={420} draw={() => <ControlsBoard />} />,
};

/** The primary's three screens (Product/Button screens), once per palette option. */
export const ButtonScreens: Story = {
  name: "Button screens",
  parameters: { catalogue: { width: 2900 } },
  render: () => (
    <div className="po-screens">
      {BUTTON_SCREENS.map(({ key, title, note, draw }) => (
        <section key={key} className="screens-row" data-screen={key}>
          <header><h3>{title}</h3><p>{note}</p></header>
          <Columns width={540} draw={({ palette }) => <div className="screens-col">{draw(`palette-${key}-${palette}`)}</div>} />
        </section>
      ))}
    </div>
  ),
  beforeEach: stubMachineDevices,
  play: ({ canvasElement }) => openEveryRename(canvasElement),
};

/** The room on a desktop, the transcript open (Product/Room/RoomShell › Transcript open), once per option. */
export const Room: Story = {
  globals: { viewport: { value: "desktop", isRotated: false } },
  parameters: { catalogue: { width: 1280 } },
  render: () => <Rows draw={() => <div className="po-screen"><room.TranscriptOpen /></div>} />,
};

/** Settings at its Call section (Product/Settings/SettingsDialog › Call): the nav's indicator, switches, choices. */
export const Settings: Story = {
  globals: { viewport: { value: "desktop", isRotated: false } },
  parameters: { catalogue: { width: 1280 } },
  render: () => <Rows draw={() => <div className="po-screen"><settings.Call /></div>} />,
};

/** The call's stage while you speak (Product/Call/CallStage › You speaking): your turn's bubble in the person's colour. */
export const Stage: Story = {
  parameters: { catalogue: { width: 3200 } },
  render: () => <Columns width={600} draw={() => <stage.YouSpeaking />} />,
};
