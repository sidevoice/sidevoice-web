import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { isColour, useTokens, valueAt } from "./tokens";
import "./foundations.css";

/* The foundations every component is built from: the tokens of ui/styles/tokens.css and styles/tokens.css, read from the
 * page (tokens.ts); the icons are Foundations/Icons. Nothing here is a second list: add a token and it shows. Catalogue
 * labels are English. */

const meta = {
  title: "Foundations",
  tags: ["!autodocs"],
  parameters: { layout: "fullscreen" },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** A token's resolved value in this column's theme, measured once it is on the page. */
function useValue(token: string) {
  const ref = useRef<HTMLDivElement>(null);
  const [value, setValue] = useState("");
  useEffect(() => { setValue(valueAt(ref.current, token)); }, [token]);
  return [ref, value] as const;
}

function Swatch({ token }: { token: string }) {
  const [ref, value] = useValue(token);
  return (
    <div className="fd-swatch" ref={ref}>
      <div className="fd-swatch-chip" style={{ background: `var(${token})` }} />
      <span className="fd-name" title={token}>{token.slice(5)}</span>
      <span className="fd-value" title={value}>{value}</span>
    </div>
  );
}

const COLOUR_GROUPS: [string, RegExp][] = [
  ["Surfaces", /^--sv-(bg|surface|stage-bg|scrim|input-bg|disabled)/],
  ["Text", /^--sv-(text|on-|disabled-text)/],
  ["Borders and focus", /^--sv-(border|focus|bubble-edge|button-border|hairline|field-edge)/],
  ["Accent", /^--sv-accent/],
  ["Voice", /^--sv-voice/],
  ["Status", /^--sv-(positive|warning|danger)/],
  ["Conversation states", /^--sv-state-/],
  ["Controls", /^--sv-(button|hover|pressed|highlight$|selected|switch)/],
  ["Overlays", /^--sv-tooltip/],
];

function ColourGroups() {
  const all = useTokens(/^--sv-/);
  const [colours, setColours] = useState<string[]>([]);
  const probe = useRef<HTMLDivElement>(null);
  useEffect(() => { setColours(all.filter((token) => isColour(valueAt(probe.current, token)))); }, [all]);
  const placed = new Set<string>();
  const groups = COLOUR_GROUPS.map(([title, pattern]) => {
    const tokens = colours.filter((token) => pattern.test(token) && !placed.has(token));
    tokens.forEach((token) => placed.add(token));
    return [title, tokens] as const;
  });
  const rest = colours.filter((token) => !placed.has(token));
  return (
    <div ref={probe}>
      {[...groups, ["Other", rest] as const].filter(([, tokens]) => tokens.length).map(([title, tokens]) => (
        <section className="fd-group" key={title}>
          <h3>{title}</h3>
          <div className="fd-grid">{tokens.map((token) => <Swatch key={token} token={token} />)}</div>
        </section>
      ))}
    </div>
  );
}

export const Colour: Story = { render: () => <ColourGroups /> };

/** Lengths by their size, smallest first (the page's own reading of each: a token may be a calc of others). */
function useBySize(tokens: string[]) {
  const [sorted, setSorted] = useState<[string, number][]>([]);
  useEffect(() => {
    const probe = document.body.appendChild(document.createElement("div"));
    probe.style.position = "absolute";
    const sized = tokens.map((token) => { probe.style.width = `var(${token})`; return [token, probe.getBoundingClientRect().width] as [string, number]; });
    probe.remove();
    setSorted(sized.sort((a, b) => a[1] - b[1]));
  }, [tokens]);
  return sorted;
}

function Measured({ token, size, children }: { token: string; size?: number; children: (value: string) => ReactNode }) {
  const [ref, declared] = useValue(token);
  const value = size === undefined ? declared : `${Math.round(size * 10) / 10}px`;
  return <div className="fd-row" ref={ref}><span className="fd-name">{token.slice(5)}</span><span className="fd-value">{value}</span>{children(value)}</div>;
}

const SAMPLE = "Talk to your agents while you work";

function TypeScale() {
  const sizes = useBySize(useTokens(/^--sv-font-(xs|sm|md|lg|xl|2xl|body)$/));
  const weights = useTokens(/^--sv-weight-/);
  const families = useTokens(/^--sv-font-(sans|display|mono|cjk|indic)$/);
  const words = useTokens(/^--sv-call-words/);
  return (
    <>
      <section className="fd-group"><h3>Sizes (scaled by the text-size setting)</h3><div className="fd-rows">
        {sizes.map(([token, size]) => <Measured key={token} token={token} size={size}>{() => <p className="fd-type-sample" style={{ fontSize: `var(${token})` }}>{SAMPLE}</p>}</Measured>)}
      </div></section>
      <section className="fd-group"><h3>Weights</h3><div className="fd-rows">
        {weights.map((token) => <Measured key={token} token={token}>{() => <p className="fd-type-sample" style={{ fontWeight: `var(${token})` }}>{SAMPLE}</p>}</Measured>)}
      </div></section>
      <section className="fd-group"><h3>Families</h3><div className="fd-rows">
        {families.map((token) => <Measured key={token} token={token}>{() => <p className="fd-type-sample" style={{ fontFamily: `var(${token})` }}>{SAMPLE} · 0123456789</p>}</Measured>)}
      </div></section>
      <section className="fd-group"><h3>The call's words (a size on a 680 by 660 stage, following it between the least and the most; Conversation/Call captions)</h3><div className="fd-rows">
        {words.map((token) => <Measured key={token} token={token}>{(value) => {
          const px = Number.parseFloat(value);
          return px > 4 && <p className="fd-type-sample" style={{ fontFamily: "var(--sv-font-display)", fontSize: px, fontWeight: "var(--sv-weight-medium)", lineHeight: "var(--sv-call-words-line)" }}>{SAMPLE}</p>;
        }}</Measured>)}
      </div></section>
    </>
  );
}

export const Type: Story = { render: () => <TypeScale /> };

function Spacings() {
  const spaces = useTokens(/^--sv-space-/);
  const controls = useBySize(useTokens(/^--sv-(control-|call-button|header-height)/));
  return (
    <>
      <section className="fd-group"><h3>Spacing</h3><div className="fd-rows">
        {spaces.map((token) => <Measured key={token} token={token}>{() => <div className="fd-bar" style={{ width: `var(${token})` }} />}</Measured>)}
      </div></section>
      <section className="fd-group"><h3>Control and layout sizes</h3><div className="fd-rows">
        {controls.map(([token, size]) => <Measured key={token} token={token} size={size}>{() => <div className="fd-bar" style={{ width: `var(${token})`, height: `var(${token})`, maxHeight: 48 }} />}</Measured>)}
      </div></section>
    </>
  );
}

export const Spacing: Story = { render: () => <Spacings /> };

function RadiiAndShadows() {
  const radii = useBySize(useTokens(/^--sv-radius-/));
  const shadows = useTokens(/^--sv-shadow-/);
  return (
    <>
      <section className="fd-group"><h3>Radii</h3><div className="fd-rows">
        {radii.map(([token, size]) => <Measured key={token} token={token} size={size}>{() => <div className="fd-radius" style={{ borderRadius: `var(${token})` }} />}</Measured>)}
      </div></section>
      <section className="fd-group"><h3>Shadows</h3><div className="fd-rows">
        {shadows.map((token) => <Measured key={token} token={token}>{() => <div className="fd-shadow" style={{ boxShadow: `var(${token})` }} />}</Measured>)}
      </div></section>
    </>
  );
}

export const Radii: Story = { name: "Radii and shadows", render: () => <RadiiAndShadows /> };

function Durations() {
  const durations = useTokens(/^--sv-dur-/);
  const [on, setOn] = useState(false);
  useEffect(() => { const timer = setInterval(() => setOn((value) => !value), 1600); return () => clearInterval(timer); }, []);
  return (
    <>
      <section className="fd-group"><h3>Durations, on the shared easing (--sv-ease)</h3><div className="fd-rows">
        {durations.map((token) => <Measured key={token} token={token}>{() => (
          <div className="fd-motion-track" data-on={on || undefined}><span className="fd-motion-dot" style={{ transitionDuration: `var(${token})` }} /></div>
        )}</Measured>)}
      </div></section>
      <section className="fd-group"><h3>Motion policy</h3>
        <p className="fd-type-sample">The page decides once whether its drawings may move: <code>data-motion="gpu"</code> where a GPU composites
          them, <code>"still"</code> under reduced motion or without one (lib/motion.ts). The toolbar's Motion switch sets it here; the
          <code> prefers-reduced-motion</code> media query itself is emulated from the browser's devtools (Rendering).</p>
      </section>
    </>
  );
}

export const Motion: Story = { render: () => <Durations /> };
