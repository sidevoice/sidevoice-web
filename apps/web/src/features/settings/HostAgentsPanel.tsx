import { useEffect, useRef, useState } from "react";
import { Alert, Badge, Button, DisclosureButton, DisclosureLink, DisclosurePanel, Group, Heading, IconButton, InfoTip, Snippet, type Status, Text, Tooltip, Truncate, useDisclosure } from "@sidevoice/ui/primitives";
import { ConfirmDialog } from "@sidevoice/ui/composites";
import { cn } from "@sidevoice/ui";
import { AgentLogo, ConnectorIcon, LinkIcon, RefreshIcon, UnlinkIcon, UpdateIcon } from "@sidevoice/ui/icons";
import type { AgentManualStep, DetectedAgent, HostAgentsListing, HostAgentsState } from "../../state/room-types";
import { useRoomStore } from "../../state/room-store";
import { actionableAgent, scanFailed } from "../../services/host-agents";
import { translator, type Translate, type MessageKey } from "../../i18n/translator";
import { errorMessage, keyFor, type ErrorMessage } from "./error-message";
import { NewMark } from "../highlights/highlights";
import "./host-agents.css";
import { uiLocale } from "../../i18n/locale";
import { AgentReadiness, AgentReadinessDetails } from "./AgentReadiness";

/** A machine's failure with its agents, in words (error-message.ts): its key's sentence, else this panel's own generic
 *  line, the key behind Details. */
function translatedError(t: Translate, key: string, params?: Record<string, string | number>): ErrorMessage {
  return errorMessage({ key }, { t, generic: t("agents.error.unknown"), known: (code) => {
    // The connector's own keys come as "agents.scan-failed": said under this panel's "agents.error." prefix.
    const known = keyFor("agents.error.", code.replace(/^agents\./, ""));
    return known ? t(known, params) : null;
  } });
}

/** How long ago `value` was, in words ("2 minutes ago"), kept current as time passes. */
function useRelativeTime(value: string | number | null | undefined): string {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  if (value == null) return "";
  const at = new Date(typeof value === "number" && value < 1e12 ? value * 1000 : value).valueOf();
  if (Number.isNaN(at)) return "";
  const seconds = Math.round((at - Math.max(now, at)) / 1000);
  const words = new Intl.RelativeTimeFormat(uiLocale(), { numeric: "auto" });
  const minutes = Math.round(seconds / 60), hours = Math.round(seconds / 3600), days = Math.round(seconds / 86400);
  return seconds > -45 ? words.format(0, "second") : minutes > -45 ? words.format(minutes, "minute") : hours > -22 ? words.format(hours, "hour") : words.format(days, "day");
}

/** How to add Sidevoice to the agent by hand, or (`removing`) take it out; the list is read again meanwhile, so the row
 *  follows what was done. */
/** What doing it by hand means for an agent as it stands: connecting it, taking Sidevoice out, or replacing another
 *  "sidevoice" entry — the connector's steps for its harness. */
type ManualKind = "connect" | "update" | "disconnect" | "replace";
const REGISTRATIONS = new Set<string>(["connected", "not-connected", "foreign", "outdated", "invalid", "unknown"]);
function manualKind(agent: DetectedAgent): ManualKind {
  return agent.registration === "connected" ? "disconnect" : agent.registration === "foreign" ? "replace"
    : agent.registration === "outdated" ? "update" : "connect";
}
function manualSteps(agent: DetectedAgent, kind: ManualKind): AgentManualStep[] {
  // An update's steps where the connector gives them; else a replacement's (remove, then add), else adding.
  const steps = agent.manual?.[kind] ?? (kind === "update" ? agent.manual?.replace ?? agent.manual?.connect : undefined)
    ?? ((kind === "connect" || kind === "update") && agent.instructions ? [agent.instructions] : kind === "disconnect" && agent.removal ? [agent.removal] : []);
  return steps.filter((step) => step.command?.trim() || step.snippet?.trim());
}

/** `steps` with commands that follow one another (and nothing else in them) joined into one, a line each. */
function groupedSteps(steps: AgentManualStep[]): AgentManualStep[] {
  const grouped: AgentManualStep[] = [];
  for (const step of steps) {
    const onlyCommand = !!step.command?.trim() && !step.snippet?.trim();
    const last = grouped[grouped.length - 1];
    if (onlyCommand && last && last.command?.trim() && !last.snippet?.trim()) last.command = last.command.trimEnd() + "\n" + step.command!.trim();
    else grouped.push(onlyCommand ? { command: step.command!.trim() } : step);
  }
  return grouped;
}

function Instructions({ agent, fp, kind, onClose }: { agent: DetectedAgent; fp: string; kind: ManualKind; onClose: () => void }) {
  const t = translator();
  const status = useRoomStore((state) => state.facts.hostAgents[fp]?.status ?? "idle");
  const steps = manualSteps(agent, kind);
  // On another machine the steps are run there, and said so; on this device, nothing to say.
  const machine = useRoomStore((state) => state.machines.find((entry) => entry.pairingId === fp) ?? null);
  const remoteName = machine && !machine.local ? machine.host || t("hosts.unnamed") : null;
  useEffect(() => {
    if (!steps.length || status === "loading") return;
    const timer = window.setInterval(() => {
      void window.sidevoiceActions?.loadHostAgents?.(fp, { rescan: true, watch: agent.id });
    }, 4000);
    return () => window.clearInterval(timer);
  }, [fp, agent.id, steps.length, status]);
  return (
    <div className="host-agent-howto">
      {!steps.length ? <Text size="sm">{t("agents.manual.none")}</Text> : <>
        {/* The connector's steps, in order, each one to copy: commands one after another are one step, one per line,
            copied at once; anything else (a file to edit, a snippet to paste) is a step of its own. */}
        {remoteName && <Text className="host-agent-where" size="sm" tone="default">{t("agents.manual.runOn", { machine: remoteName })}</Text>}
        <ol className="host-agent-steps">{groupedSteps(steps).map((step, index) => <li key={index}>
          {step.command?.trim() && <><Text className="host-agent-howto-label" size="sm">{t(step.command.includes("\n") ? "agents.manual.commands" : "agents.manual.command")}</Text><Snippet text={step.command} /></>}
          {step.snippet?.trim() && <><Text className="host-agent-howto-label" size="sm">{step.file ? t("agents.manual.file", { file: step.file }) : t("agents.manual.snippet")}</Text><Snippet text={step.snippet} /></>}
        </li>)}</ol>
        <Text size="sm" announce="polite">{t(kind === "disconnect" ? "agents.manual.removeWaiting" : kind === "replace" || kind === "update" ? "agents.manual.foreignWaiting" : "agents.manual.waiting")}</Text>
        <Button variant="ghost" tone="neutral" size="sm" onClick={onClose}>{t("agents.close")}</Button>
      </>}
    </div>
  );
}

export function HostAgentRow({ fp, agent }: { fp: string; agent: DetectedAgent }) {
  const t = translator();
  const rowState = useRoomStore((state) => state.facts.hostAgents[fp]);
  const busy = rowState?.busy[agent.id];
  const error = rowState?.actionErrors[agent.id];
  const [open, setOpen] = useState(false);
  // Disconnecting asks first, saying what it does: Sidevoice taken out of the agent's MCP servers (the connector runs
  // `claude mcp remove`, `codex mcp remove`, or edits Cursor's mcp.json); its new sessions then have no voice tools.
  const [confirming, setConfirming] = useState(false);
  const [justConnected, setJustConnected] = useState(false);
  const previous = useRef(agent.registration);
  // What the connector can do itself; an older one says only connect "auto" | "manual".
  const can = agent.can ?? { connect: agent.connect === "auto", update: agent.connect === "auto", disconnect: true };
  const manualOnly = !can.connect;
  // A registration this app does not know (sidevoice-core#112) reads as unknown, never as Not connected: nothing to do
  // by hand, and Connect only where the connector itself says it can.
  const recognized = REGISTRATIONS.has(agent.registration);
  const readOnly = agent.registration === "foreign" || agent.registration === "invalid" || agent.registration === "unknown"
    || (!recognized && agent.can?.connect !== true);
  const isNew = !readOnly && actionableAgent(agent);
  const kind = manualKind(agent);
  const hasManualInstructions = recognized && manualSteps(agent, kind).length > 0;
  const panelId = `host-agent-howto-${fp.slice(0, 7)}-${agent.id}`;
  const readinessId = `host-agent-readiness-${fp.slice(0, 7)}-${agent.id}`;
  const [readinessOpen, setReadinessOpen] = useState(false);

  useEffect(() => { if (error) setOpen(true); }, [error]);
  useEffect(() => {
    if ((previous.current === "not-connected" || previous.current === "foreign") && agent.registration === "connected") {
      setOpen(false);
      setJustConnected(true);
    }
    previous.current = agent.registration;
  }, [agent.registration]);
  useEffect(() => {
    if (!justConnected) return;
    const timer = window.setTimeout(() => setJustConnected(false), 5000);
    return () => window.clearTimeout(timer);
  }, [justConnected]);

  const run = (action: "connect" | "disconnect") =>
    void window.sidevoiceActions?.hostAgentAction?.(fp, agent.id, action);
  const failure = error ? translatedError(t, error.key, error.params) : null;
  const connected = agent.registration === "connected";
  // Its question is about a connected agent at rest: no longer that, it is not asked any more (nor again by itself later).
  useEffect(() => { if (!connected || busy) setConfirming(false); }, [connected, busy]);
  const outdated = agent.registration === "outdated";
  const unknown = agent.registration === "unknown" || !recognized;
  // A Connect, Update or Disconnect that failed (the action the error recorded; else the row's own, from where it
  // stands). A change made but not checked afterwards did not fail: where it stands is unknown until searched again.
  const unchecked = error?.key === "agents.scan-failed-after";
  const failed = error && !unchecked ? error.action ?? (connected ? "disconnect" : "connect") : null;
  const failedKey = failed === "disconnect" ? "agents.state.disconnectFailed"
    : failed === "connect" ? (outdated ? "agents.state.updateFailed" : "agents.state.connectFailed") : null;
  // Where it stands, at a glance, as a provider's row says it: a tag beside the name, its colour the status rule's
  // (ui/primitives/status.ts) — what it is doing meanwhile (pending, as a provider's Checking…), an action that failed
  // (an error), Connected (green, with its dot), Not connected or unknown (grey), Needs attention (amber: an entry an
  // older Sidevoice made, another 'sidevoice' entry, settings that can't be read).
  const reason = agent.registration === "foreign" ? "agents.foreign" : outdated ? "agents.outdated" : agent.registration === "invalid" ? "agents.invalid" : null;
  const state: { text: string; status: Status } = busy ? { text: t(`agents.busy.${busy}` as MessageKey), status: "pending" }
    : failedKey ? { text: t(failedKey), status: "error" }
    : unchecked ? { text: t("agents.unknown"), status: "disconnected" }
    : connected ? { text: t("agents.state.connected"), status: "connected" }
    : reason ? { text: t("agents.state.attention"), status: "attention" }
    : unknown ? { text: t("agents.unknown"), status: "disconnected" }
    : { text: t("agents.state.notConnected"), status: "disconnected" };
  // Under the name, only what there is more to say: a moment of "ready" once connected, else why it needs attention
  // (short; what it means and what to do, only in its (i)) or that it is connected by hand. What went wrong is an Alert
  // under the row (as a provider's key problem): red for an action that failed, amber for a change not checked after.
  const detail: { text: string; tone: "ok" | "muted"; info?: string } | null = justConnected && connected ? { text: t("agents.justConnected", { agent: agent.label }), tone: "ok" }
    : reason ? { text: t(reason), tone: "muted", info: t(`${reason}.info` as MessageKey, { agent: agent.label, file: agent.instructions?.file ?? "" }) }
    : !connected && !unknown && manualOnly ? { text: t("agents.manualOnly"), tone: "muted" }
    : null;
  // Its question goes: the focus goes back to Disconnect (Dialog); after Remove, to the row's action as it now stands.
  const action = useRef<HTMLButtonElement>(null);
  // The hints say what each button does: Sidevoice doing it, or the person.
  const handHint = t(connected ? "agents.hint.removeByHand" : agent.registration === "foreign" ? "agents.hint.replaceByHand" : agent.registration === "outdated" ? "agents.hint.updateByHand" : "agents.hint.byHand", { agent: agent.label });
  return (
    <li className="host-agent-row" data-registration={agent.registration} data-open={open || undefined}>
      <div className="host-agent-main">
        <span className="host-agent-icon">{agent.id === "other" ? <ConnectorIcon size={16} /> : <AgentLogo logo={agent.logo} size={18} />}</span>
        {/* On a desktop the row keeps its height whether or not there is a line under the name; in a narrow list it is three
            lines, each with one job (host-agents.css). */}
        <span className="host-agent-copy">
          <span className="host-agent-title">
            <span className="host-agent-name"><Text as="strong">{agent.label}</Text>{agent.version && <span className="muted"> {agent.version}</span>}</span>
            <Badge appearance="plain" size="sm" className="host-agent-state" status={state.status} role="status">{state.text}</Badge>
            <NewMark id={`agent:${fp}:${agent.id}`} />
          </span>
          {(detail || agent.readiness) && <span className="host-agent-status-line">
            {detail && <Truncate><span className={cn("host-agent-status", detail.tone === "ok" && "host-agent-ok", detail.tone === "muted" && "muted")}>{detail.text}</span></Truncate>}
            {detail?.info && <InfoTip label={t("agents.statusInfo", { agent: agent.label })}>{detail.info}</InfoTip>}
            {agent.readiness && <AgentReadiness readiness={agent.readiness} id={readinessId} open={readinessOpen} onToggle={() => setReadinessOpen((value) => !value)} />}
          </span>}
        </span>
        {/* Every action a button on the row, each with a hint: Connect or Disconnect, which Sidevoice does itself, then doing
            it by hand (add, replace, or take Sidevoice out) — at the row's end, as a provider's buttons; in a narrow list, a
            row of their own under the words, the by-hand one under the main one when they do not fit, right over the steps
            it opens. The main one first in the markup, so the order they are seen in is the order they are tabbed in, on
            every width (host-agents.css never reorders them). */}
        <span className="host-agent-actions">
          {connected ? can.disconnect !== false && <Tooltip content={t("agents.hint.disconnect", { agent: agent.label })}>
              <Button ref={action} className="host-agent-quiet" variant="ghost" tone="danger" size="sm" loading={busy === "disconnect"} disabled={busy === "connect"} aria-label={t("agents.disconnectNamed", { agent: agent.label })}
                aria-haspopup="dialog" onClick={() => setConfirming(true)}><UnlinkIcon />{t("agents.disconnect")}</Button>
            </Tooltip>
            // An entry an older Sidevoice made reads Update, as its (i) says; the connector's connect rewrites it. A fix to
            // what it has, as a provider's Replace key: the same button, with its own mark rather than Connect's link.
            : !readOnly && (outdated ? can.update ?? can.connect : can.connect) && <Tooltip content={t(outdated ? "agents.hint.update" : "agents.hint.connect", { agent: agent.label })}>
              <Button ref={action} variant="tonal" size="sm" loading={busy === "connect"} disabled={busy === "disconnect"} aria-label={t(outdated ? "agents.updateNamed" : "agents.connectNamed", { agent: agent.label })}
                onClick={() => run("connect")}>{outdated ? <><UpdateIcon />{t("agents.update")}</> : <><LinkIcon />{t("agents.connect")}</>}</Button>
            </Tooltip>}
          {hasManualInstructions && <Tooltip content={handHint}>
            <DisclosureButton className="host-agent-quiet" disabled={!!busy} open={open} controls={panelId} onClick={() => setOpen((value) => !value)}>
              {t(agent.registration === "foreign" ? "agents.foreign.manual.toggle" : "agents.manual.toggle")}
            </DisclosureButton>
          </Tooltip>}
        </span>
      </div>
      {failure && <Alert tone={unchecked ? "warning" : "danger"} live className="host-agent-failure" failure={failure} />}
      {/* What it opens, each in the disclosure's panel under the row: why it needs attention, and the steps by hand. */}
      {agent.readiness && <DisclosurePanel id={readinessId} className="host-agent-panel" open={readinessOpen && agent.readiness.state !== "ready"}>
        <AgentReadinessDetails readiness={agent.readiness} />
      </DisclosurePanel>}
      {/* Disconnect asks first, in its question; it goes as the row stops being connected or starts something else. */}
      <ConfirmDialog open={confirming && connected && !busy} className="host-agent-dialog" title={t("agents.disconnectTitle", { agent: agent.label })}
        confirm={t("agents.disconnectYes", { agent: agent.label })} icon={<UnlinkIcon />} onCancel={() => setConfirming(false)}
        onConfirm={() => { setConfirming(false); run("disconnect"); requestAnimationFrame(() => action.current?.focus()); }}>
        <Text>{t("agents.disconnectConfirm", { agent: agent.label })}</Text>
      </ConfirmDialog>
      <DisclosurePanel id={panelId} className="host-agent-panel" open={open && recognized}>
        <Instructions agent={agent} fp={fp} kind={kind} onClose={() => setOpen(false)} />
      </DisclosurePanel>
    </li>
  );
}

/** Sidevoice's own entry in the connector's `mcpServers` configuration, as it goes into an agent's list of MCP servers:
 *  `"sidevoice": { "command", "args", "env" }` — the same command, arguments and environment the connector registers
 *  with Claude Code, Codex and Cursor. Else (a configuration of another shape) the configuration as it came. */
export function sidevoiceEntry(snippet: string): string {
  try {
    const entry = (JSON.parse(snippet) as { mcpServers?: { sidevoice?: unknown } }).mcpServers?.sidevoice;
    if (entry && typeof entry === "object") return `"sidevoice": ${JSON.stringify(entry, null, 2)}`;
  } catch { /* not JSON: shown as it came */ }
  return snippet;
}

/** For an agent the list does not show: one quiet link at its foot (help, it changes nothing), opening how to connect any MCP
 *  agent by hand — add Sidevoice to the agent's list of MCP servers, with its entry to paste there. The command alone is not offered:
 *  the entry holds it with its arguments and the environment it needs, which the command line leaves out. */
function OtherAgentSection({ custom }: { custom: HostAgentsListing["custom"] }) {
  const t = translator();
  const { buttonProps, panelProps } = useDisclosure({ id: "host-agent-other-howto" });
  if (!custom?.snippet) return null;
  return (
    <section className="host-agent-other">
      <DisclosureLink className="host-agent-other-link" {...buttonProps}>{t("agents.other.link")}</DisclosureLink>
      <DisclosurePanel {...panelProps}>
        <div className="host-agent-howto">
          <Text size="sm">{t("agents.other.detail")}</Text>
          <Snippet text={sidevoiceEntry(custom.snippet)} label={t("agents.other.copy")} />
        </div>
      </DisclosurePanel>
    </section>
  );
}

function scanError(t: Translate, key: string, params?: Record<string, string | number>): ErrorMessage {
  if (key === "no-connector") return { text: t("agents.noConnector") };
  if (key === "unreachable" || key === "timeout") return { text: t("agents.unreachable") };
  return translatedError(t, key, params);
}

export function HostAgentsPanel({ fp }: { fp: string | null }) {
  const t = translator();
  const listing = useRoomStore((state) => fp ? state.facts.hostAgents[fp] : undefined) as HostAgentsState | undefined;
  const value = listing?.value;
  const searchedAgo = useRelativeTime(value?.scanned_at);
  useEffect(() => {
    if (fp) void window.sidevoiceActions?.loadHostAgents?.(fp, { rescan: true });
  }, [fp]);

  if (!fp) return <Alert tone="danger" live className="host-agent-problem">{t("agents.unreachable")}</Alert>;
  // A search that failed with nothing found before: the heading stays, and why, quietly, with searching again. With a
  // list already shown (a rescan while connecting by hand blipped), the list stays and the header says it.
  // Searching again: the failed search's only way back, left in its place when its × puts it away.
  const searchAgain = <Button size="sm" variant="secondary" onClick={() => void window.sidevoiceActions?.loadHostAgents?.(fp, { rescan: true })}><RefreshIcon />{t("agents.refresh")}</Button>;
  if (listing?.status === "failed" && !value) return (
    <section className="host-agents" aria-labelledby="host-agents-title">
      <div className="host-agents-heading"><Heading level={4} id="host-agents-title" focusTarget>{t("agents.heading")}</Heading></div>
      {/* Why, with its Details, and Search again: a standing failure, not read out (it is what the panel opened on). */}
      <Alert tone="danger" className="host-agent-problem-quiet" failure={scanError(t, listing.error?.key ?? "unknown", listing.error?.params)} action={searchAgain} remains={searchAgain} />
    </section>
  );
  if (!value && (listing?.status === "loading" || !listing || listing.status === "idle")) return <Text tone="muted" announce="polite">{t("agents.scanning")}</Text>;

  // Only the agents installed on the machine; any other is connected by hand (OtherAgentSection, always below).
  const rows = (value?.agents ?? []).filter((agent) => agent.present);
  const scanning = listing?.status === "loading";
  const failed = listing?.status === "failed";
  const firstScanFailed = scanFailed(value) && (value?.agents.length ?? 0) === 0;
  return (
    <section className="host-agents" aria-labelledby="host-agents-title">
      {/* The heading, when the list was searched (in words, as time passes), and searching again as an icon. */}
      <div className="host-agents-heading">
        <Heading level={4} id="host-agents-title" focusTarget>{t("agents.heading")}</Heading>
        {/* Not a live region: it changes every minute, and with each rescan while connecting by hand. */}
        <span className="host-agents-scanned" data-failed={failed || undefined}>{scanning ? t("agents.searching") : failed ? t("agents.searchFailed") : searchedAgo ? t("agents.searchedAgo", { time: searchedAgo }) : ""}</span>
        <IconButton size="sm" label={t("agents.searchAgain")} loading={scanning}
          onClick={() => void window.sidevoiceActions?.loadHostAgents?.(fp, { rescan: true })}>
          <RefreshIcon size={16} />
        </IconButton>
      </div>
      {/* The first search failed (the connector sends no agents): nothing was ever found, so no "last scan" to show. */}
      {scanFailed(value) && <Text className="host-agents-stale" tone="muted" announce="polite">{t(firstScanFailed ? "agents.scanFailedFirst" : "agents.staleScan")}</Text>}
      {rows.length === 0 ? (firstScanFailed ? null : <Text tone="muted">{t("agents.none")}</Text>) : <Group><ul className="host-agent-rows">
        {rows.map((agent) => <HostAgentRow key={agent.id} fp={fp} agent={agent} />)}
      </ul></Group>}
      <OtherAgentSection custom={value?.custom} />
    </section>
  );
}
