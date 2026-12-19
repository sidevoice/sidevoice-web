import { afterEach, expect, test } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { AgentReadiness, AgentReadinessDetails } from "./AgentReadiness";
import { DisclosurePanel } from "@sidevoice/ui/primitives";
import { setUiLanguage, translator, UI_LANGUAGES } from "../../i18n/translator";
import type { AgentReadinessStatus } from "../../state/room-types";

/** The chip and its panel, as an agent's row draws them (HostAgentsPanel): nothing at all while ready. */
function Card({ readiness }: { readiness: AgentReadinessStatus }) {
  const [open, setOpen] = useState(false);
  if (readiness.state === "ready") return <AgentReadiness readiness={readiness} id="agent-readiness" open={open} onToggle={() => setOpen((value) => !value)} />;
  return <><AgentReadiness readiness={readiness} id="agent-readiness" open={open} onToggle={() => setOpen((value) => !value)} />
    <DisclosurePanel id="agent-readiness" open={open}><AgentReadinessDetails readiness={readiness} /></DisclosurePanel></>;
}
const show = (readiness: AgentReadinessStatus) => render(<Card readiness={readiness} />);
afterEach(() => setUiLanguage("en"));

test("ready says nothing", () => {
  const ready = show({ state: "ready", reasons: [] });
  expect(ready.container).toBeEmptyDOMElement();
  ready.unmount();
});

test("unsupported opens every reason in order; a code the web has no wording for shows its message", () => {
  show({ state: "unsupported", reasons: [
    { code: "future.one", message: "First connector message." },
    { code: "future.unavailable", message: "Try the new agent setup." },
  ] });
  const button = screen.getByRole("button", { name: "Not supported" });
  expect(button).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(button);
  const group = screen.getByRole("group", { name: "Not supported" });
  expect([...group.querySelectorAll("p")].map((p) => p.textContent)).toEqual([
    "First connector message.", "Try the new agent setup.",
  ]);
  expect(group).not.toHaveTextContent("future.unavailable");
});

test("unsupported with only an unknown reason shows the translated fallback", () => {
  show({ state: "unsupported", reasons: [{ code: "future.unsupported" }] });
  fireEvent.click(screen.getByRole("button", { name: "Not supported" }));
  expect(screen.getByRole("group", { name: "Not supported" })).toHaveTextContent(translator()("agents.readiness.unknown_reason"));
});

test("the chip opens a panel with the reason, and closes it again", () => {
  show({ state: "needs_attention", reasons: [{ code: "future.code", message: "Connector English." }] });
  const button = screen.getByRole("button", { name: "Needs attention" });
  expect(button).toHaveAttribute("aria-controls", "agent-readiness");
  expect(document.getElementById("agent-readiness")).toHaveClass("ui-disclosure-panel");
  expect(button).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(button);
  expect(button).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByRole("group", { name: "Needs attention" })).toHaveTextContent("Connector English.");
});

test("reasons render in order; a code without a message shows the translated fallback, never the code", () => {
  show({ state: "needs_attention", reasons: [
    { code: "future.secret_code", message: "Check the new agent setting." },
    { code: "future.other" },
  ] });
  fireEvent.click(screen.getByRole("button", { name: "Needs attention" }));
  const group = screen.getByRole("group", { name: "Needs attention" });
  expect([...group.querySelectorAll("p")].map((p) => p.textContent)).toEqual([
    "Check the new agent setting.", translator()("agents.readiness.unknown_reason"),
  ]);
  expect(group).not.toHaveTextContent("future.secret_code");
});

test("all eleven catalogues contain only the final readiness keys", () => {
  expect(UI_LANGUAGES).toHaveLength(11);
  const keys = ["agents.readiness.needs_attention", "agents.readiness.unsupported", "agents.readiness.unknown_reason"] as const;
  for (const language of UI_LANGUAGES) {
    const t = translator(language);
    for (const key of keys) expect(t(key), `${language}: ${key}`).not.toBe(key);
  }
  setUiLanguage("de");
  const unknown = show({ state: "needs_attention", reasons: [{ code: "future.code", message: "Use the connector's English instruction." }] });
  fireEvent.click(screen.getByRole("button", { name: "Aktion erforderlich" }));
  expect(screen.getByRole("group", { name: "Aktion erforderlich" })).toHaveTextContent("Use the connector's English instruction.");
  unknown.unmount();
});
