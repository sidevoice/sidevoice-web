import "../styles/tokens.css";
import "../styles/call.css";
import "../styles/bichos.css";
import "../styles/fonts.css";
import "@sidevoice/ui/styles.css";
import "../styles/app.css";
import "./transcript-lab.css";
import { useEffect, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
// The components' words (@sidevoice/ui), registered before anything draws (i18n/translator.ts).
import "../i18n/translator";
import { Button, Heading, Radio, RadioGroup, Text } from "@sidevoice/ui/primitives";
import { MessageList } from "../features/conversation/MessageList";
import { VARIANTS_KEY } from "../lib/variants";
import type { ChatMessage, ConversationView } from "../state/room-types";

/* The transcript lab (transcript-lab.html, served by the dev server only): the real transcript on mock replies, one
 * panel to switch between the states a reply can settle into (sidevoice-web#182), in either theme and at the widths the
 * transcript has. */

const NOW = Date.now();
const LONG = "I went through the failing tests and found the cause: the fixture builds the clock before the timezone is set, so every run after midnight UTC drifts by a day. I fixed the order, added a test that pins the clock, and the whole suite passes locally. Tell me if you want it in its own commit.";
const MID = "The migration is ready. It adds the column, backfills it in batches of a thousand and drops the old index afterwards. It takes about four minutes on the biggest table.";
let n = 0;
const reply = (text: string, extra: Partial<ChatMessage> = {}, minutes = 0): ChatMessage =>
  ({ segment: `lab-${n++}`, thread: "lab", session: "call", role: "assistant", name: "Agent", text, time: NOW - 60_000 * (30 - minutes), ...extra });
/** What the person said, read by the conversation (its two ticks, as the room says of an answered message). */
const person = (text: string, minutes: number): ChatMessage => ({ ...reply(text, {}, minutes), role: "user", name: "You", delivery: "read" });
const heardOf = (text: string, chars: number) => ({ hearing: "partial" as const, heard_chars: chars, interrupted: true, audio: "interrupted", audio_reason: "user_interrupted" as const, text });

/** Words in a run of text, for a message of a known length: ~N lines at the lab's widths (the fold is at 25). */
const words = (count: number) => Array.from({ length: count }, (_, i) => ["steady", "the", "migration", "ran", "clean", "again", "tonight"][i % 7]).join(" ");
const STATES = [
  ["lengths", "Lengths (fold)"], ["never", "Never played"], ["cut", "Cut part-way"], ["whole", "Fully heard"], ["playing", "Playing (karaoke)"], ["several", "Several in a row"],
] as const;
type StateId = (typeof STATES)[number][0];

function scenario(id: StateId, at: number, settled: "playing" | "heard" | "cut"): ChatMessage[] {
  n = 0;
  switch (id) {
    case "lengths": return [
      person("Give me a short one, a medium one and a very long one.", 1),
      reply(words(Number(params.get("w5")) || 17), { hearing: "heard", heard_chars: 1 }, 2),
      reply(words(Number(params.get("w9")) || 32), { hearing: "heard", heard_chars: 1 }, 3),
      reply(words(Number(params.get("w30")) || 108), { hearing: "heard", heard_chars: 1 }, 4),
    ];
    case "never": return [
      person("Can you check why the nightly failed?", 1),
      reply(LONG, { hearing: "not_heard", heard_chars: 0, audio: "text_only", audio_reason: "voice_off" }, 2),
      person("And the migration?", 3),
      reply(MID, { hearing: "heard", heard_chars: [...MID].length }, 4),
    ];
    case "cut": return [
      person("Can you check why the nightly failed?", 1),
      reply(LONG, { ...heardOf(LONG, 118) }, 2),
    ];
    case "whole": return [
      person("Can you check why the nightly failed?", 1),
      reply(LONG, { hearing: "heard", heard_chars: [...LONG].length }, 2),
    ];
    case "playing": {
      const playing = settled === "playing";
      return [
        person("Can you check why the nightly failed?", 1),
        reply(LONG, playing ? { playback: "playing", karaoke: { from: at, to: at } }
          : settled === "heard" ? { hearing: "heard", heard_chars: [...LONG].length }
            : { ...heardOf(LONG, at) }, 2),
      ];
    }
    case "several": return [
      person("Start with the nightly, then the migration.", 1),
      reply("On it.", { hearing: "heard", heard_chars: 6 }, 2),
      reply("The nightly failed on a clock fixture.", { hearing: "not_heard", heard_chars: 0, audio: "text_only", audio_reason: "newer_turn" }, 3),
      reply(MID, { ...heardOf(MID, 71) }, 4),
      person("Skip that, just the tests.", 5),
      reply("Checking the tests now.", { hearing: "not_heard", heard_chars: 0 }, 6),
      reply("Two tests were flaky; I pinned the clock.", { hearing: "not_heard", heard_chars: 0 }, 7),
      reply(LONG, { hearing: "heard", heard_chars: [...LONG].length }, 8),
    ];
  }
}

const params = new URLSearchParams(location.search);
const WIDTHS = [["phone", 380], ["panel", 420], ["wide", 560]] as const;

/** The choices that were open here are code now: their stored values are dropped. */
for (const name of ["transcript-unheard-mark", "transcript-cut-marker"]) {
  try {
    const all = JSON.parse(localStorage.getItem(VARIANTS_KEY) || "{}");
    if (name in all) { delete all[name]; localStorage.setItem(VARIANTS_KEY, JSON.stringify(all)); }
  } catch { localStorage.removeItem(VARIANTS_KEY); }
}

/** One of the panel's switches: its name over its choices. */
const field = (name: string, children: ReactNode) => <section className="lab-field"><Heading level={2} size="sm" className="lab-field-name">{name}</Heading>{children}</section>;

function Lab() {
  const [state, setState] = useState<StateId>((params.get("state") as StateId) || "several");
  const [theme, setTheme] = useState(params.get("theme") === "dark" ? "dark" : "light");
  const [width, setWidth] = useState<number>(Number(params.get("width")) || 420);
  const [run, setRun] = useState(0);
  const [at, setAt] = useState(0);
  const [settled, setSettled] = useState<"playing" | "heard" | "cut">("playing");

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    const next = new URLSearchParams(location.search);
    next.set("state", state); next.set("theme", theme); next.set("width", String(width));
    history.replaceState(null, "", `?${next}`);
  }, [state, theme, width]);

  // The karaoke: a word at a time over the whole reply; at its end the reply settles as heard, or where "Cut now" stopped it.
  useEffect(() => {
    if (state !== "playing") return;
    setAt(0); setSettled("playing");
  }, [state, run]);
  useEffect(() => {
    if (state !== "playing" || settled !== "playing") return;
    const timer = setInterval(() => setAt((value) => {
      if (value + 3 >= LONG.length) { clearInterval(timer); setSettled("heard"); return LONG.length; }
      return value + 3;
    }), 70);
    return () => clearInterval(timer);
  }, [state, settled, run]);

  const conversation: ConversationView = { thread: "lab", messages: scenario(state, at, settled), pendingText: "", pendingCancellable: false };
  return <div className="lab">
    <aside className="lab-panel">
      <Heading level={1} size="lg">Transcript lab</Heading>
      <Text tone="muted">Replies that did not play whole (#182). Changes show live.</Text>
      {field("State", <>
        <RadioGroup<StateId> label="State" value={state} onValueChange={setState}>{STATES.map(([id, label]) => <Radio key={id} value={id}>{label}</Radio>)}</RadioGroup>
        {state === "playing" && <div className="lab-row">
          <Button variant="secondary" size="sm" onClick={() => setRun(run + 1)}>Restart</Button>
          <Button variant="secondary" size="sm" disabled={settled !== "playing"} onClick={() => setSettled("cut")}>Cut now</Button>
          <Text as="span" tone="muted">{settled === "playing" ? "playing…" : settled === "heard" ? "settled: heard" : "settled: cut"}</Text>
        </div>}
      </>)}
      {field("Theme", <RadioGroup label="Theme" value={theme} onValueChange={setTheme}>{(["light", "dark"] as const).map((value) => <Radio key={value} value={value}>{value}</Radio>)}</RadioGroup>)}
      {field("Width", <RadioGroup label="Width" value={String(width)} onValueChange={(value) => setWidth(Number(value))}>
        {WIDTHS.map(([label, px]) => <Radio key={label} value={String(px)}>{label} · {px}px</Radio>)}
      </RadioGroup>)}
    </aside>
    <main className="lab-stage"><section className="lab-transcript transcript" style={{ width }}><MessageList conversation={conversation} /></section></main>
  </div>;
}

createRoot(document.getElementById("root")!).render(<Lab />);
