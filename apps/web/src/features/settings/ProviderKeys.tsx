import { useContext, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { RoomStoreContext, useRoomStore } from "../../state/room-store";
import { Alert, Badge, Button, Card, Heading, IconButton, Input, Section, type Status, statusTone, Text, VisuallyHidden } from "@sidevoice/ui/primitives";
import { CloseIcon, LinkIcon, ProviderLogo, RefreshIcon, ReplaceKeyIcon, SearchIcon, UnlinkIcon, WarningIcon } from "@sidevoice/ui/icons";
import { remoteProviders } from "../../services/voice-settings.js";
import type { CatalogView } from "../../services/model-catalogs.js";
import { translator, type Translate, type MessageKey } from "../../i18n/translator";
import { catalogueShown } from "./ModelSetup";
import { DisconnectDialog, KeyDialog, keyError, listed, PROVIDER_SAYS, readHint, reasonState, useFocusBack, type KeyState } from "./ProviderConnect";
import { errorLine } from "./error-message";

/* The remote providers, as a catalogue of connections: "Your providers" lists those with a key — the mark, the name with
 * how its key stands right after it, what it is for, and Disconnect — and "Add a provider" offers the rest as cards in a
 * grid, each with Connect, searched by name. Connect opens the key's dialog; a provider connected moves up to its
 * row, which takes the focus, and one disconnected moves back down, its Connect focused. When the provider has a
 * problem with a kept key, its row says it in words, with the one thing to do about it. */

/** Where a provider's key stands: what the host keeps, and what the provider said last about it. */
function keyState(kept: boolean | null | undefined, catalog: CatalogView | undefined): KeyState {
  if (kept === false) return "absent";
  if (kept === undefined || kept === null) return "unknown";
  return reasonState(catalog?.status.reason?.code);
}

/** What each key state means (ui/primitives/status.ts), which colours its badge and its Alert: the provider cannot be
 *  reached, or nothing is known, grey; a key the provider refused or limits, amber (the person replaces it, or waits); only
 *  a key Sidevoice cannot read, an error. */
const STATUS: Record<KeyState, Status> = {
  absent: "disconnected", connected: "connected", rejected: "attention", permission: "attention", quota: "attention",
  limited: "attention", unreachable: "disconnected", unreadable: "error", unknown: "disconnected", problem: "attention",
};

/** The one thing to do about a key's problem: another key where this one is refused or can't do the job; else asking
 *  the provider again. */
const REPLACE_FOR: ReadonlySet<KeyState> = new Set(["rejected", "permission", "unreadable"]);

/** What each known provider offers, in its own order (it lists nothing until it has a key). A provider shows only
 *  where the engine lists it: Deepgram comes from a native engine (desktop), never the browser one. */
const OFFERS: Record<string, ("stt" | "tts")[]> = { openai: ["stt", "tts"], elevenlabs: ["tts", "stt"], deepgram: ["stt", "tts"] };

/** What a provider offers, in one short line ("Transcription · Voice"): known, else from the models it lists. */
function usedFor(provider: string, catalog: CatalogView | undefined, t: Translate) {
  const caps = new Set((catalog?.models ?? []).flatMap((model) => model.capabilities));
  const offers = OFFERS[provider] ?? (["stt", "tts"] as const).filter((task) => caps.has(task));
  return offers.length ? offers.map((task) => t(`keys.use.${task}` as MessageKey)).join(" · ") : t("keys.purpose.other");
}

/** From how many providers to add a search is offered: below it, they are all in sight. */
const SEARCH_FROM = 8;

/** Text as search compares it: trimmed, any case, any accents. */
const folded = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

type Provider = { id: string; name: string; catalog: CatalogView | undefined };
type ProviderProps = { provider: string; name: string; catalog: CatalogView | undefined };
/** What the pane says, and where the focus goes, once a provider has moved between the two lists. */
type Moved = { provider: string; to: "row" | "connect"; said: string };

/** A provider with a key: its row in "Your providers". What it opens (Replace key's dialog, Disconnect's question) is
 *  its own; focus comes back to what opened it, or to the row. */
function ConnectedRow({ provider, name, catalog, inUse, onDisconnected }: ProviderProps & { inUse: string[]; onDisconnected: () => void }) {
  const t = translator();
  const store = useContext(RoomStoreContext);
  const kept = useRoomStore((state) => state.facts.providerKeys[provider]);
  const [open, setOpen] = useState<"replace" | "disconnect" | null>(null);
  const [testing, setTesting] = useState(false);
  const [note, setNote] = useState("");
  const row = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const focusBack = useFocusBack(() => (opener.current?.isConnected ? opener.current : null) ?? row.current);
  const show = (next: "replace" | "disconnect", from: HTMLElement) => { opener.current = from; setOpen(next); };
  const close = () => { setOpen(null); focusBack(); };
  const checking = useRoomStore((s) => !!s.facts.voiceCatalogue.checking);
  const state = keyState(kept, catalog);
  // A provider still unreachable while its first listing is awaited (re-read in the background) is being checked, not failing.
  const waiting = checking && state === "unreachable" && !testing;
  // The page's note of the key, read as drawn: the dialog writes it once the key is kept, after this row appears.
  const last4 = readHint(provider)?.last4 ?? null;
  const problem = state !== "connected" && state !== "unknown" && !waiting;
  // The provider's own words follow its reason; anything else there is to know (a reason this page has no words for, what
  // the engine said) is behind Details.
  const detail = catalog?.status.detail ?? "";
  const said = PROVIDER_SAYS.has(state) ? detail : "";
  const raw = said ? "" : [state === "problem" ? catalog?.status.reason?.code ?? "" : "", detail].filter(Boolean).join("\n");
  async function test() {
    setTesting(true); setNote("");
    try { await window.sidevoiceActions?.testProviderKey?.(provider); }
    catch (failure) { setTesting(false); setNote(errorLine(keyError(t, failure, name))); return; }
    setTesting(false);
    const after = reasonState(store?.getState().facts.voiceCatalogue.catalogs.find((entry) => entry.id === provider)?.status.reason?.code);
    if (after === "connected") { setNote(t("keys.tested")); row.current?.focus(); }
    else setNote(t(("keys.why." + after) as MessageKey, { provider: name, last4: last4 ?? "" }));
  }
  const pill = testing || waiting ? <Badge appearance="outline" size="sm" status="pending">{t("keys.state.checking")}</Badge>
    : <Badge appearance="outline" size="sm" status={STATUS[state]}>{t(("keys.state." + state) as MessageKey)}</Badge>;
  return (
    <div ref={row} className="provider-row" role="group" aria-label={name} data-provider={provider} data-state={state} tabIndex={-1}>
      <span className="provider-mark" aria-hidden="true"><ProviderLogo provider={provider} size={22} /></span>
      <div className="provider-row-copy">
        {/* Connected or not is all the row says (operator, 2026-11-30): what it is used for and what uses it now are not shown. */}
        <span className="provider-row-title"><Text as="strong">{name}</Text>{pill}</span>
      </div>
      <Button className="provider-row-action" variant="ghost" tone="danger" size="sm" aria-label={t("keys.disconnectNamed", { provider: name })} aria-haspopup="dialog"
        onClick={(event) => show("disconnect", event.currentTarget)}><UnlinkIcon />{t("keys.disconnect")}</Button>
      {/* What is wrong with its key: the inline Alert every other place uses, under the whole row, its action with its icon. */}
      {problem && <Alert tone={statusTone(STATUS[state]) === "danger" ? "danger" : "warning"} className="provider-row-problem" details={raw}
        action={REPLACE_FOR.has(state)
          ? <Button variant="secondary" size="sm" aria-haspopup="dialog" onClick={(event) => show("replace", event.currentTarget)}><ReplaceKeyIcon />{t("keys.replace")}</Button>
          : <Button variant="secondary" size="sm" loading={testing} aria-label={t("keys.testNamed", { provider: name })} onClick={() => void test()}><RefreshIcon />{t("keys.testAgain")}</Button>}>
        <Text className="provider-row-why">{t(("keys.why." + state) as MessageKey, { provider: name, last4: last4 ?? "" })}
          {said ? <span className="provider-key-detail" translate="no"> {said}</span> : null}</Text>
      </Alert>}
      {open === "replace" && <KeyDialog provider={provider} name={name} replacing={last4 ?? "····"}
        onDone={() => { setNote(t("keys.replaced", { provider: name })); setOpen(null); row.current?.focus(); }} onCancel={close} />}
      {open === "disconnect" && <DisconnectDialog provider={provider} name={name} last4={last4} inUse={inUse} onDone={() => { setOpen(null); onDisconnected(); }} onCancel={close} />}
      <VisuallyHidden as="p" announce="polite">{note}</VisuallyHidden>
    </div>
  );
}

/** A provider without a key: its card in "Add a provider", Connect opening the key's dialog. */
function AvailableCard({ provider, name, catalog, onConnected }: ProviderProps & { onConnected: () => void }) {
  const t = translator();
  const [open, setOpen] = useState(false);
  const connect = useRef<HTMLButtonElement>(null);
  const focusBack = useFocusBack(() => connect.current);
  return (
    <div className="provider-card" role="group" aria-label={name} data-provider={provider}>
      <span className="provider-mark" aria-hidden="true"><ProviderLogo provider={provider} size={22} /></span>
      <div className="provider-card-copy">
        <Text as="strong">{name}</Text>
        <Text as="span" className="provider-card-purpose" size="sm">{usedFor(provider, catalog, t)}</Text>
      </div>
      <Button ref={connect} id={`provider-connect-${provider}`} className="provider-card-action" variant="tonal" size="sm"
        aria-label={t("keys.connectNamed", { provider: name })} aria-haspopup="dialog" onClick={() => setOpen(true)}><LinkIcon />{t("keys.connect")}</Button>
      {open && <KeyDialog provider={provider} name={name} replacing={null} onDone={() => { setOpen(false); onConnected(); }} onCancel={() => { setOpen(false); focusBack(); }} />}
    </div>
  );
}

/** "Add a provider"'s search: filters the cards as it is typed; × or Escape clears it (Escape then stays here). How
 *  many match is said once typing pauses. */
function ProviderSearch({ query, onQuery, matches, t }: { query: string; onQuery: (query: string) => void; matches: number; t: Translate }) {
  const field = useRef<HTMLInputElement>(null);
  const [said, setSaid] = useState("");
  useEffect(() => {
    if (!query.trim()) { setSaid(""); return; }
    const timer = window.setTimeout(() => setSaid(matches === 0 ? t("keys.search.none", { query: query.trim() })
      : matches === 1 ? t("keys.search.one") : t("keys.search.many", { count: matches })), 500);
    return () => window.clearTimeout(timer);
  }, [query, matches, t]);
  const keys = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") event.preventDefault();
    if (event.key === "Escape" && query) { event.preventDefault(); event.stopPropagation(); onQuery(""); }
  };
  return <div className="provider-search">
    <Input ref={field} type="search" size="sm" value={query} aria-label={t("keys.search.label")} placeholder={t("keys.search.label")}
      autoComplete="off" spellCheck={false} onChange={(event) => onQuery(event.target.value)} onKeyDown={keys}
      leading={<SearchIcon />}
      trailing={query ? <IconButton className="provider-search-clear" size="xs" shape="circle" label={t("keys.search.clear")}
        onClick={() => { onQuery(""); field.current?.focus(); }}><CloseIcon size={14} /></IconButton> : null} />
    <VisuallyHidden as="p" announce="polite">{said}</VisuallyHidden>
  </div>;
}

export function ProviderKeys() {
  const t = translator();
  const inApp = useRoomStore((state) => state.facts.inApp);
  const catalogue = useRoomStore((state) => state.facts.voiceCatalogue);
  // Reading the catalogue again: its failure's only way back, left in its place when the alert's × puts it away.
  const catalogueRetry = <Button variant="secondary" id="provider-keys-retry" size="sm" onClick={() => void window.sidevoiceActions?.loadVoiceCatalogue()}><RefreshIcon />{t("voice.retry")}</Button>;
  const keys = useRoomStore((state) => state.facts.providerKeys);
  const settings = useRoomStore((state) => state.facts.voiceDraft ?? state.facts.voiceSettings);
  const [query, setQuery] = useState("");
  const [moved, setMoved] = useState<Moved | null>(null);
  const pane = useRef<HTMLDivElement>(null);
  const providers: Provider[] = remoteProviders(catalogue.catalogs).map((provider) =>
    ({ id: provider.id, name: provider.name, catalog: catalogue.catalogs.find((catalog) => catalog.id === provider.id) }));
  const uses = (provider: string) => [settings?.stt.catalog === provider ? t("settings.section.transcription") : "", settings?.tts.catalog === provider ? t("settings.section.voice") : ""].filter(Boolean);
  const yours = providers.filter((provider) => keys[provider.id] === true);
  const rest = providers.filter((provider) => keys[provider.id] !== true);
  const searchable = rest.length >= SEARCH_FROM;
  // A search taken away (fewer to add than SEARCH_FROM) takes its filter with it.
  const wanted = searchable ? folded(query) : "";
  const matches = (provider: Provider) => folded(`${provider.name} ${usedFor(provider.id, provider.catalog, t)}`).includes(wanted);
  const shown = wanted ? rest.filter(matches) : rest;
  // Nothing to add matches, but one already connected does: said, rather than "no match" under its row.
  const connectedMatch = wanted && !shown.length ? yours.find(matches) : undefined;
  // Moved between the lists: once drawn where it now is, its row (connected) or its Connect (disconnected) takes the focus.
  useEffect(() => {
    if (!moved) return;
    const target = moved.to === "row" ? pane.current?.querySelector<HTMLElement>(`.provider-row[data-provider='${moved.provider}']`)
      : document.getElementById(`provider-connect-${moved.provider}`);
    target?.focus();
  }, [moved]);
  const disconnected = (provider: Provider) => {
    // Its card must be there to take the focus: a search that would hide it is cleared.
    if (wanted && !matches(provider)) setQuery("");
    setMoved({ provider: provider.id, to: "connect", said: t("keys.disconnected", { provider: provider.name }) });
  };
  return (
    <Section id="providers" title={t("keys.title")}>
      <div ref={pane} className="providers">
        {/* Where the keys are kept, in a line: the keychain in the app; this browser, unencrypted, on the web. */}
        <Text id="provider-keys-where" className="provider-keys-where" size="sm" role="note" data-where={inApp ? "app" : "browser"}>
          {!inApp && <WarningIcon size={14} />}{inApp ? t("keys.inApp") : t("keys.browserShort")}
        </Text>
        {/* The providers are the engine's remote catalogues: while they load, or when they could not be read, it says so
            rather than listing none. */}
        {!catalogueShown(catalogue) && (catalogue.state === "loading" || catalogue.state === "idle") ? <Text tone="muted" announce="polite" id="provider-keys-loading">{t("keys.loading")}</Text> : null}
        {catalogue.state === "failed" ? (
          <div id="provider-keys-failed" role="alert"><Alert tone="danger" title={catalogue.error} details={catalogue.details} action={catalogueRetry} remains={catalogueRetry} /></div>
        ) : null}
        {catalogueShown(catalogue) && !providers.length ? <Text tone="muted" id="provider-keys-none">{t("keys.none")}</Text> : null}
        {catalogueShown(catalogue) && providers.length > 0 && <Card padded={false} className="providers-card" role="region" aria-labelledby="providers-yours">
          <header className="providers-card-head"><Heading level={3} size="md" id="providers-yours">{t("keys.section.yours")}</Heading></header>
          {yours.length ? <div className="provider-rows">
            {yours.map((provider) => <ConnectedRow key={provider.id} provider={provider.id} name={provider.name} catalog={provider.catalog} inUse={uses(provider.id)} onDisconnected={() => disconnected(provider)} />)}
          </div> : <Text className="providers-card-note" tone="muted" id="providers-yours-none">{t("keys.section.yoursNone")}</Text>}
        </Card>}
        {catalogueShown(catalogue) && providers.length > 0 && <Card padded={false} className="providers-card" role="region" aria-labelledby="providers-add">
          <header className="providers-card-head">
            <Heading level={3} size="md" id="providers-add">{t("keys.section.add")}</Heading>
            {searchable && <ProviderSearch query={query} onQuery={setQuery} matches={shown.length} t={t} />}
          </header>
          {!rest.length ? <Text className="providers-card-note" tone="muted">{t("keys.section.allConnected")}</Text>
            : !shown.length ? <Text className="providers-card-note" tone="muted">{connectedMatch ? t("keys.search.connected", { provider: connectedMatch.name }) : t("keys.search.none", { query: query.trim() })}</Text>
            : <div className="provider-grid">
                {shown.map((provider) => <AvailableCard key={provider.id} provider={provider.id} name={provider.name} catalog={provider.catalog}
                  onConnected={() => setMoved({ provider: provider.id, to: "row", said: t("keys.connected", { provider: provider.name }) })} />)}
              </div>}
        </Card>}
        <VisuallyHidden as="p" announce="polite">{moved?.said ?? ""}</VisuallyHidden>
      </div>
    </Section>
  );
}
