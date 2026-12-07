import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Alert, Badge, Button, Dialog, Field, Heading, Input, Pressable, Text, type Status as Status_ } from "@sidevoice/ui/primitives";
import { useVariant } from "../../lib/variants";
import { translator, type Translate } from "../../i18n/translator";
import type { MessageKey } from "../../i18n/locales/en";
import type { MachineView } from "../../state/room-types";
import {
  ADDRESS_DUPLICATE, ADDRESS_FULL, ADDRESS_INSECURE, ADDRESS_INVALID, ADDRESS_LAST, ADDRESS_LOOPBACK, ADDRESS_TOO_LONG, ADDRESS_UNPROVEN, MAX_PAIRING_URLS, PAIRING_HTTP_BLOCKED, PAIRING_HTTP_PRIVATE,
} from "../../services/device-pairing.js";

/* A machine's addresses (web#592), on its page: the list this device keeps of where the machine can be reached, which
 * the person edits in place — add, change, remove — without pairing again. The list is this app's own (nothing is
 * asked of the machine); every address is tried whenever the machine is looked for, and none is trusted before the
 * machine answers there as itself. Three layouts, the preview's VARIANTS `machineAddresses`: A rows with inline edit,
 * B a compact list with a dialog per address, C chips with one dialog for the whole list. */

export const ADDRESS_VARIANTS = ["rows", "dialog", "chips"] as const;
type Status = "reachable" | "unreachable" | "impostor" | "blocked" | "checking";
/** What is to be said of a try that did not end in a saved address, and where. */
type Problem = { kind: "field"; key: MessageKey } | { kind: "unproven" } | { kind: "httpPrivate" };

const FIELD_ERRORS: Record<string, MessageKey> = {
  [ADDRESS_INVALID]: "pairing.addressInvalid", [ADDRESS_INSECURE]: "pairing.addressInsecure", [ADDRESS_DUPLICATE]: "addresses.duplicate",
  [ADDRESS_FULL]: "addresses.full", [ADDRESS_LAST]: "addresses.lastOne", [ADDRESS_LOOPBACK]: "addresses.loopback", [ADDRESS_TOO_LONG]: "addresses.tooLong", [PAIRING_HTTP_BLOCKED]: "pairing.httpBlocked",
};
function problemOf(error: unknown): Problem {
  const code = (error as { code?: string } | null)?.code ?? "";
  if (code === ADDRESS_UNPROVEN) return { kind: "unproven" };
  if (code === PAIRING_HTTP_PRIVATE) return { kind: "httpPrivate" };
  return { kind: "field", key: FIELD_ERRORS[code] ?? "addresses.failed" };
}

const STATUS_OF: Record<Status, Status_> = { reachable: "connected", unreachable: "disconnected", impostor: "error", blocked: "attention", checking: "pending" };
const STATUS_WORDS: Record<Exclude<Status, "checking">, MessageKey> = {
  reachable: "addresses.reachable", unreachable: "addresses.unreachable", impostor: "addresses.impostor", blocked: "addresses.blocked",
};

/** The machine's addresses, what is known of each, and what the person can do to them. */
function useAddresses(machine: MachineView) {
  const fp = machine.pairingId ?? "";
  const [status, setStatus] = useState<Record<string, Status>>({});
  const [note, setNote] = useState<MessageKey | null>(null);
  const urls = machine.addresses ?? [];
  const actions = window.sidevoiceActions;
  const check = async (url: string) => {
    setStatus((current) => ({ ...current, [url]: "checking" }));
    let result: Status = "unreachable";
    setNote(null);
    try { result = (await actions?.checkMachineAddress?.(fp, url)) ?? "unreachable"; } catch { setNote("addresses.failed"); }
    setStatus((current) => ({ ...current, [url]: result }));
  };
  /** Whether it was removed: a failure is said in `note`. */
  const remove = async (url: string) => {
    setNote(null);
    try { await actions?.removeMachineAddress?.(fp, url); return true; }
    catch (error) { const problem = problemOf(error); setNote(problem.kind === "field" ? problem.key : "addresses.failed"); return false; }
  };
  const save = (text: string, options: { replacing?: string | null; insecure?: boolean; saveUnproven?: boolean }) => {
    setNote(null);
    return actions?.addMachineAddress?.(fp, text, options) ?? Promise.reject(new Error("unavailable"));
  };
  return { urls, last: machine.lastUrl ?? null, unproven: machine.unprovenUrls ?? [], status, check, remove, save, note, full: Math.max(urls.length, machine.addressCount ?? 0) >= MAX_PAIRING_URLS };
}
type Addresses = ReturnType<typeof useAddresses>;

function StatusBadge({ url, list, t }: { url: string; list: Addresses; t: Translate }) {
  const status = list.status[url];
  return <>
    {list.last === url && <Badge tone="accent">{t("addresses.answeredLast")}</Badge>}
    {list.unproven.includes(url) && <Badge status="attention" title={t("addresses.unverifiedHint")}>{t("addresses.unverified")}</Badge>}
    {status ? <Badge status={STATUS_OF[status]} role="status">{status === "checking" ? t("addresses.checking") : t(STATUS_WORDS[status])}</Badge> : null}
  </>;
}

/** What went wrong with a Remove or a Check, said where the person is looking (in a dialog, inside it). */
function Note({ list, t }: { list: Addresses; t: Translate }) {
  return list.note ? <Text size="sm" tone="danger" role="alert" className="address-note">{t(list.note)}</Text> : null;
}

/** The address as the person wrote it, tried before it is kept. A failure is said under the field; one that is the person's to decide
 *  (no encryption, not proven) asks. `replacing`: the address this one takes the place of. */
function AddressEditor({ list, initial = "", replacing = null, onDone, onCancel }: { list: Addresses; initial?: string; replacing?: string | null; onDone: () => void; onCancel: () => void }) {
  const t = translator();
  const [text, setText] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const prompt = useRef<HTMLElement>(null);
  useEffect(() => { input.current?.focus(); }, []);
  useEffect(() => { if (problem && problem.kind !== "field") prompt.current?.focus(); }, [problem]);
  const run = async (options: { insecure?: boolean; saveUnproven?: boolean } = {}) => {
    if (busy || !text.trim()) return;
    setBusy(true); setProblem(null);
    try { await list.save(text, { replacing, ...options }); onDone(); }
    catch (error) { setProblem(problemOf(error)); }
    finally { setBusy(false); }
  };
  const submit = (event: FormEvent) => { event.preventDefault(); void run(); };
  return <div className="address-editor" role="group" aria-label={t(replacing ? "addresses.edit" : "addresses.add")}>
    {/* Not a form: Settings is one, and a form inside it would submit the page. */}
    <Field label={t("addresses.field")} hint={t("addresses.fieldHint")} error={problem?.kind === "field" ? t(problem.key) : undefined}>
      <Input ref={input} value={text} placeholder={t("addresses.placeholder")} inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false}
        onChange={(event) => { setText(event.target.value); setProblem(null); }}
        onKeyDown={(event) => {
          if (event.key === "Enter") submit(event);
          else if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onCancel(); }
        }} />
    </Field>
    {problem?.kind === "httpPrivate" && <Alert tone="warning" title={<Text as="span" ref={prompt} tabIndex={-1}>{t("addresses.httpPrivate")}</Text>}>
      <Button size="sm" variant="secondary" loading={busy} onClick={() => void run({ insecure: true })}>{t("addresses.agree")}</Button></Alert>}
    {problem?.kind === "unproven" && <Alert tone="warning" title={<Text as="span" ref={prompt} tabIndex={-1}>{t("addresses.unprovenAsk")}</Text>}>
      <Button size="sm" variant="secondary" loading={busy} onClick={() => void run({ saveUnproven: true })}>{t("addresses.saveAnyway")}</Button></Alert>}
    <div className="address-editor-actions">
      <Button size="sm" variant="ghost" tone="neutral" onClick={onCancel}>{t("hosts.cancel")}</Button>
      <Button size="sm" variant="primary" loading={busy} disabled={!text.trim()} onClick={() => void run()}>{t("addresses.save")}</Button>
    </div>
  </div>;
}

/** A: every address a row — the address, what is known of it, Check, Edit, Remove — and Add address as the last row. Editing a row is in the row. */
function RowsList({ list, name }: { list: Addresses; name: string }) {
  const t = translator();
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const add = useRef<HTMLButtonElement>(null);
  const done = () => { setEditing(null); requestAnimationFrame(() => add.current?.focus()); };
  return <div className="address-list" role="list" aria-label={t("addresses.title")}>
    {list.urls.map((url) => editing === url
      ? <div key={url} role="listitem" className="address-row"><AddressEditor list={list} initial={url} replacing={url} onDone={done} onCancel={done} /></div>
      : <div key={url} role="listitem" className="address-row" data-address={url}>
        <span className="address-url">{url}</span>
        <span className="address-state"><StatusBadge url={url} list={list} t={t} /></span>
        <span className="address-actions">
          <Button size="sm" variant="ghost" tone="neutral" aria-label={t("addresses.checkNamed", { address: url })} onClick={() => void list.check(url)}>{t("addresses.check")}</Button>
          <Button size="sm" variant="ghost" tone="neutral" aria-label={t("addresses.editNamed", { address: url })} onClick={() => setEditing(url)}>{t("addresses.edit")}</Button>
          <Button size="sm" variant="ghost" aria-label={t("addresses.removeNamed", { address: url })} onClick={() => void list.remove(url)}>{t("addresses.remove")}</Button>
        </span>
      </div>)}
    <div role="listitem" className="address-row address-row--add" data-machine-name={name}>
      {editing === "new" ? <AddressEditor list={list} onDone={done} onCancel={done} />
        : <Button ref={add} size="sm" variant="secondary" disabled={list.full} onClick={() => setEditing("new")}>{t("addresses.add")}</Button>}
    </div>
  </div>;
}

/** The dialog both B and C edit in: `open` is an address (edit it, with Check and Remove), "new", or the whole list (C). */
function AddressDialog({ list, name, open, onClose }: { list: Addresses; name: string; open: string | "new" | "all"; onClose: () => void }) {
  const t = translator();
  return <Dialog open titleId="machine-addresses-title" size="sm" title={t("addresses.dialogTitle", { machine: name })} onClose={onClose}
    footer={<Button variant="primary" onClick={onClose}>{t("addresses.done")}</Button>}>
    {open === "all" ? <><RowsList list={list} name={name} /><Note list={list} t={t} /></>
      : <>
        <AddressEditor list={list} initial={open === "new" ? "" : open} replacing={open === "new" ? null : open} onDone={onClose} onCancel={onClose} />
        {open !== "new" && <div className="address-dialog-actions">
          <StatusBadge url={open} list={list} t={t} />
          <Button size="sm" variant="ghost" tone="neutral" onClick={() => void list.check(open)}>{t("addresses.check")}</Button>
          <Button size="sm" variant="ghost" onClick={() => { void list.remove(open).then((removed) => { if (removed) onClose(); }); }}>{t("addresses.remove")}</Button>
        </div>}
        {open !== "new" && <Note list={list} t={t} />}
      </>}
  </Dialog>;
}

/** B: a compact list — each address a line with its state; a line opens its dialog (edit, Check, Remove). */
function CompactList({ list, name }: { list: Addresses; name: string }) {
  const t = translator();
  const [open, setOpen] = useState<string | "new" | null>(null);
  const prefix = useId();
  return <>
    <div className="address-list address-list--compact" role="list" aria-label={t("addresses.title")}>
      {list.urls.map((url, index) => <div key={url} role="listitem" className="address-row" data-address={url}>
        <Pressable className="address-open" aria-label={t("addresses.editNamed", { address: url })} aria-describedby={prefix + "-" + index} onClick={() => setOpen(url)}>
          <span className="address-url">{url}</span><span className="address-state" id={prefix + "-" + index}><StatusBadge url={url} list={list} t={t} /></span>
        </Pressable>
      </div>)}
    </div>
    <div><Button size="sm" variant="secondary" disabled={list.full} onClick={() => setOpen("new")}>{t("addresses.add")}</Button></div>
    {open && <AddressDialog list={list} name={name} open={open} onClose={() => setOpen(null)} />}
  </>;
}

/** C: the addresses as chips, one button to edit them all in a dialog. */
function ChipList({ list, name }: { list: Addresses; name: string }) {
  const t = translator();
  const [open, setOpen] = useState(false);
  return <>
    <ul className="address-chips" aria-label={t("addresses.title")}>
      {list.urls.map((url) => <li key={url} className="address-chip" data-address={url}><span className="address-url">{url}</span><StatusBadge url={url} list={list} t={t} /></li>)}
    </ul>
    <div><Button size="sm" variant="secondary" onClick={() => setOpen(true)}>{t("addresses.editAll")}</Button></div>
    {open && <AddressDialog list={list} name={name} open="all" onClose={() => setOpen(false)} />}
  </>;
}

/** The section of a remote machine's page: its addresses, in the layout the preview's variant picks (rows by default). */
export function MachineAddresses({ machine, name }: { machine: MachineView; name: string }) {
  const t = translator();
  const variant = useVariant("machineAddresses", ADDRESS_VARIANTS);
  const list = useAddresses(machine);
  if (!machine.pairingId || machine.local || machine.revoked) return null;
  return <section className="host-section host-addresses" aria-labelledby={"host-addresses-" + machine.id}>
    <Heading level={4} id={"host-addresses-" + machine.id}>{t("addresses.title")}</Heading>
    <Text size="sm" tone="muted" className="host-addresses-hint">{t("addresses.hint", { machine: name })}</Text>
    {variant === "rows" ? <RowsList list={list} name={name} /> : variant === "dialog" ? <CompactList list={list} name={name} /> : <ChipList list={list} name={name} />}
    {variant === "rows" && <Note list={list} t={t} />}
  </section>;
}
