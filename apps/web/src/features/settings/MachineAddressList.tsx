import { useEffect, useId, useRef, useState } from "react";
import { Alert, Badge, Button, DropdownMenu, DropdownMenuItem, DropdownMenuSeparator, Field, Group, hasDot, Heading, IconButton, Input, ListRow, Snippet, StatusDot, statusTone, Text, type Status, type StatusTone, type TextTone } from "@sidevoice/ui/primitives";
import { AddIcon, DeleteIcon, EditIcon, MoreIcon, RefreshIcon, SaveIcon } from "@sidevoice/ui/icons";
import "./machine-address-list.css";

/* A machine's addresses, on its page (web#592, design round 2 of sidevoice-web#657): the list this device keeps of where the
 * machine is reached, edited in place — add, change, remove — without pairing again. One quiet row per address in a Group:
 * the address on the left as a chip (an outline Badge, "https://" left out), what is known of it under it (answered last, what a Check found), its
 * actions on the right. Add address sits in the section's head, as Pair a device does in Paired devices. Editing turns the
 * row into the field, in place. Remove is one press and asks nothing: the last address that works cannot be removed, and
 * Undo brings one back. An address is kept only once the machine proves it answers there as itself; one that does not is
 * refused with its reason (operator, 2026-12-07: no "Save anyway", nothing kept unverified). Three ways to show the
 * actions, the operator's A/B (design/machine-addresses-v2):
 *  - reveal  Check, Edit and Remove as small icon buttons that show while the row is pointed at or the keyboard is in it, and
 *            always on a touch screen (as the conversation rows' ⋯ does);
 *  - icons   the same three icon buttons, always shown;
 *  - menu    one ⋯ per row (the conversation rows' options button) opening Check, Edit and, after a hairline, Remove.
 * Its words are the caller's (`say`: the catalogue's English in the mock, `t("addresses.…")` in the app), so it draws no
 * words of its own. */

export const ADDRESS_LIST_VARIANTS = ["reveal", "icons", "menu"] as const;
export type AddressListVariant = (typeof ADDRESS_LIST_VARIANTS)[number];

/** What a Check found: the machine answered there as itself, nothing answered, something else answered, or this page may not ask there. */
export type AddressCheck = "reachable" | "unreachable" | "impostor" | "blocked";
export type AddressStatus = AddressCheck | "checking";

/** Every word the section says, as the app's catalogue would key it (`addresses.<word>`; cancel is `hosts.cancel`, and
 *  addressInvalid, addressInsecure and httpBlocked are the pairing form's own). */
export type AddressWord =
  | "title" | "hint" | "add" | "field" | "placeholder" | "fieldHint" | "save" | "cancel" | "answeredLast"
  | "reachable" | "unreachable" | "impostor" | "blocked" | "checking"
  | "check" | "checkNamed" | "edit" | "editNamed" | "remove" | "removeNamed" | "options"
  | "removed" | "undo" | "lastOne" | "full" | "failed"
  | "httpPrivate" | "agree" | "notThisMachine" | "hostMismatch" | "hostMismatchFix"
  | "duplicate" | "loopback" | "tooLong" | "addressInvalid" | "addressInsecure" | "httpBlocked";
export type Say = (word: AddressWord, vars?: Record<string, string | number>) => string;

/** Why a save did not end in a kept address: a refusal said under the field (nothing answered there as this machine among
 *  them); the machine answering behind a proxy that does not pass the domain on, said there with the line that fixes it
 *  (`host-mismatch`, feat/identity-host-binding); or the one choice that is the person's (use it without encryption). */
export type AddressProblem = { kind: "field"; word: AddressWord } | { kind: "hostMismatch" } | { kind: "httpPrivate" };

/** What a proxy in front of the machine needs so the machine can prove itself at the address typed (nginx): code, the same in
 *  every language. */
export const HOST_MISMATCH_FIX = "proxy_set_header Host $host;";

export interface MachineAddressListProps {
  variant: AddressListVariant;
  /** The machine's name, as its page says it. */
  machine: string;
  /** Its addresses as the person edits them (no loopback). */
  addresses: string[];
  lastUrl?: string | null;
  /** Those it is reached by (not plain http to a private address without consent): the last of them cannot be removed. */
  usable: string[];
  /** How many are stored, hidden loopback ones included: what the cap counts. */
  count?: number;
  max?: number;
  check: (url: string) => Promise<AddressCheck>;
  /** Proves the machine answers at `text` and keeps it (in `replacing`'s place); rejects with an AddressProblem. */
  save: (text: string, options: { replacing: string | null; insecure?: boolean }) => Promise<{ url: string }>;
  /** Rejects with an AddressProblem (the last usable one, refused by the store too). */
  remove: (url: string) => Promise<void>;
  /** Undo: the address just removed, back where it was. */
  restore?: (url: string) => Promise<void>;
  say: Say;
  /** The catalogue's specimens: a state to start in. */
  initial?: { status?: Record<string, AddressStatus>; editing?: string | "new"; draft?: string; problem?: AddressProblem; removed?: string; note?: AddressWord };
  /** The catalogue's specimens: the actions shown at rest, as a touch screen shows them (reveal). */
  touch?: boolean;
  /** The catalogue's specimens: this row drawn as the pointer over it draws it (reveal). */
  pointed?: string;
  /** The catalogue's specimens: this row's menu drawn open (menu). */
  menuOpen?: string;
}

/** A Check's finding as a live state (ui/primitives/status.ts): the machine, green; nothing answered, grey; something that
 *  is not this machine, red; not allowed from here, amber (the person has something to do: the app, or https). */
const STATUS_OF: Record<AddressStatus, Status> = { reachable: "connected", unreachable: "disconnected", impostor: "error", blocked: "attention", checking: "pending" };
/** A status tone as words are inked in it (neutral: the muted ink). */
const INK: Record<StatusTone, TextTone> = { positive: "positive", neutral: "muted", warning: "warning", danger: "danger" };

/** An address as its chip says it: without "https://", which is what an address without a scheme means (the field says
 *  so); plain http keeps its "http://", so the one without encryption always says it. */
export const shownAddress = (url: string) => url.replace(/^https:\/\//i, "");

const problemOf = (error: unknown): AddressProblem =>
  error && typeof error === "object" && "kind" in error ? error as AddressProblem : { kind: "field", word: "failed" };

export function MachineAddressList(props: MachineAddressListProps) {
  const { variant, machine, addresses, lastUrl = null, usable, count = 0, max = 16, say, initial = {}, touch = false, pointed, menuOpen } = props;
  const [status, setStatus] = useState<Record<string, AddressStatus>>(initial.status ?? {});
  const [editing, setEditing] = useState<string | "new" | null>(initial.editing ?? null);
  const [removed, setRemoved] = useState<string | null>(initial.removed ?? null);
  const [note, setNote] = useState<AddressWord | null>(initial.note ?? null);
  const headingId = useId();
  const capId = useId();
  const lastId = useId();
  const list = useRef<HTMLDivElement>(null);
  const add = useRef<HTMLButtonElement>(null);
  const full = Math.max(addresses.length, count) >= max;
  // The one address the machine would still be reached by: not removable while it is the only one. With nothing else
  // listed it has no Remove at all (Edit replaces it); beside addresses that do not work, its Remove is blocked and it says why.
  const working = addresses.filter((url) => usable.includes(url));
  const lastUsable = working.length === 1 ? working[0] : null;

  /** Focus on a row's control (`action`: its Check, Edit or Remove; in the menu variant, its ⋯), or on Add address. */
  const focus = (url: string | null, action: string) => requestAnimationFrame(() => {
    const row = url ? list.current?.querySelector<HTMLElement>(`[data-address="${CSS.escape(url)}"]`) : null;
    (row?.querySelector<HTMLElement>(`[data-action="${variant === "menu" ? "more" : action}"]`) ?? add.current)?.focus();
  });

  const check = async (url: string) => {
    setNote(null);
    setStatus((current) => ({ ...current, [url]: "checking" }));
    let found: AddressCheck = "unreachable";
    try { found = await props.check(url); } catch { /* nothing answered */ }
    setStatus((current) => ({ ...current, [url]: found }));
  };
  const remove = async (url: string) => {
    if (url === lastUsable) return;
    setNote(null);
    const at = addresses.indexOf(url);
    const next = addresses[at + 1] ?? addresses[at - 1] ?? null;
    try {
      await props.remove(url);
      setRemoved(url);
      setStatus(({ [url]: _gone, ...rest }) => rest);
      // Where the keyboard was: the same control on the row that takes its place.
      focus(next, "remove");
    } catch (error) {
      const problem = problemOf(error);
      setNote(problem.kind === "field" ? problem.word : "failed");
    }
  };
  const undo = async () => {
    if (!removed) return;
    const url = removed;
    setRemoved(null);
    try { await props.restore?.(url); focus(url, "remove"); } catch { setNote("failed"); }
  };
  const edit = (url: string | "new") => { setNote(null); setRemoved(null); setEditing(url); };
  /** The editor closed: focus back on the row it was (the address it now has), or on Add address. */
  const done = (kept: string | null) => {
    const was = editing;
    setEditing(null);
    focus(kept ?? (was === "new" ? null : was), "edit");
  };

  const editor = (replacing: string | null) => (
    <AddressEditor key={replacing ?? "new"} replacing={replacing} say={say} save={props.save}
      seeded={initial.editing === (replacing ?? "new") ? { draft: initial.draft, problem: initial.problem } : null}
      onDone={(url) => done(url)} onCancel={() => done(null)} />
  );

  return (
    <div className="address-panel">
      <div className="address-head">
        <Heading level={4} id={headingId}>{say("title")}</Heading>
        <Button ref={add} variant="secondary" size="sm" disabled={full || editing === "new"} blockedBy={full ? capId : undefined}
          onClick={() => edit("new")}><AddIcon />{say("add")}</Button>
      </div>
      <Text size="sm" tone="muted">{say("hint", { machine })}</Text>
      <Group>
        <div ref={list} role="list" aria-labelledby={headingId} className="address-list">
          {addresses.map((url) => editing === url ? <div key={url} role="listitem">{editor(url)}</div> : (
            <AddressRow key={url} url={url} variant={variant} say={say} status={status[url]} last={url === lastUrl}
              removable={addresses.length > 1} lastUsable={url === lastUsable} lastId={lastId}
              shown={touch || pointed === url} menuOpen={menuOpen === url}
              onCheck={() => void check(url)} onEdit={() => edit(url)} onRemove={() => void remove(url)} />
          ))}
          {editing === "new" && <div role="listitem">{editor(null)}</div>}
        </div>
      </Group>
      {full && <Text size="sm" tone="muted" id={capId}>{say("full")}</Text>}
      {/* Always there (empty until a Remove), so what went is said as it goes. */}
      <Text size="sm" tone="muted" announce="polite">
        {removed && <>{say("removed", { address: shownAddress(removed) })} <Button variant="link" onClick={() => void undo()}>{say("undo")}</Button></>}
      </Text>
      {note && <Text size="sm" tone="danger" announce="assertive">{say(note)}</Text>}
    </div>
  );
}

/** One address: the address, what is known of it, and its actions in the variant's way. */
function AddressRow({ url, variant, say, status, last, removable, lastUsable, lastId, shown, menuOpen, onCheck, onEdit, onRemove }: {
  url: string; variant: AddressListVariant; say: Say; status?: AddressStatus; last: boolean;
  /** Whether it has a Remove at all: not the only address there is. */
  removable: boolean;
  /** The last address the machine is reached by: its Remove is there, but blocked, and the row says why (`lastId`). */
  lastUsable: boolean; lastId: string; shown: boolean; menuOpen: boolean;
  onCheck: () => void; onEdit: () => void; onRemove: () => void;
}) {
  const blocked = removable && lastUsable;
  const meaning = status ? STATUS_OF[status] : null;
  // https is what an address without a scheme means (the field says so): only plain http says its own.
  const chip = shownAddress(url);
  const named = { address: chip };
  const actions = variant === "menu"
    ? <DropdownMenu align="end" label={say("options", named)} defaultOpen={menuOpen}
      trigger={<IconButton size="sm" data-action="more" label={say("options", named)}><MoreIcon /></IconButton>}>
      <DropdownMenuItem icon={<RefreshIcon />} onSelect={onCheck}>{say("check")}</DropdownMenuItem>
      {/* Once the menu has put focus back on its trigger: the row is the field by then, which takes it. */}
      <DropdownMenuItem icon={<EditIcon />} onSelect={() => requestAnimationFrame(onEdit)}>{say("edit")}</DropdownMenuItem>
      {removable && <><DropdownMenuSeparator /><DropdownMenuItem danger icon={<DeleteIcon />} disabled={blocked} onSelect={onRemove}>{say("remove")}</DropdownMenuItem></>}
    </DropdownMenu>
    : <>
      <IconButton size="sm" data-action="check" label={say("checkNamed", named)} loading={status === "checking"} onClick={onCheck}><RefreshIcon /></IconButton>
      <IconButton size="sm" data-action="edit" label={say("editNamed", named)} onClick={onEdit}><EditIcon /></IconButton>
      {removable && <IconButton size="sm" tone="danger" data-action="remove" label={say("removeNamed", named)} disabled={blocked} blockedBy={blocked ? lastId : undefined}
        onClick={onRemove}><DeleteIcon /></IconButton>}
    </>;
  return (
    <ListRow role="listitem" size="compact" className="address-row" data-address={url} data-variant={variant} data-shown={shown || undefined}
      title={<span className="address-title">
        <Badge appearance="outline" tone="neutral" className="address-chip">{chip}</Badge>
        {last && <Text as="span" size="sm" tone="muted">{say("answeredLast")}</Text>}
        {/* What a Check found, quietly beside the chip: a dot and a word in its tone. Always there (empty until a Check), so it
            is said as it changes. */}
        <Text as="span" size="sm" tone={meaning ? INK[statusTone(meaning)] : undefined} announce="polite" className="address-status">
          {meaning && hasDot(meaning) && <StatusDot kind={meaning} />}{status && say(status)}
        </Text>
      </span>}
      sub={blocked ? <Text as="span" size="sm" tone="muted" id={lastId} className="address-note">{say("lastOne")}</Text> : undefined}
      trail={<span className="address-actions">{actions}</span>} />
  );
}

/** The address as the person writes it, tried before it is kept: in a row's place (`replacing`), or as a new last row. A
 *  refusal is said under the field once Save is pressed (a proxy that does not pass the domain on, with the line that fixes
 *  it, to copy); the one choice that is the person's (no encryption) is asked in a warning with its one action. Enter saves
 *  and Escape puts the row back (Settings is a form: this is not one). */
function AddressEditor({ replacing, say, save, seeded, onDone, onCancel }: {
  replacing: string | null; say: Say; save: MachineAddressListProps["save"];
  seeded: { draft?: string; problem?: AddressProblem } | null; onDone: (url: string) => void; onCancel: () => void;
}) {
  const [text, setText] = useState(seeded?.draft ?? replacing ?? "");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<AddressProblem | null>(seeded?.problem ?? null);
  const input = useRef<HTMLInputElement>(null);
  // A specimen drawn in its state takes no focus: a board of them would scroll to the last.
  useEffect(() => { if (!seeded) input.current?.focus(); }, [seeded]);
  const run = async (options: { insecure?: boolean } = {}) => {
    if (busy || !text.trim()) return;
    setBusy(true);
    setProblem(null);
    try { const kept = await save(text, { replacing, ...options }); onDone(kept.url); }
    catch (error) { setProblem(problemOf(error)); }
    finally { setBusy(false); }
  };
  const error = problem?.kind === "field" ? say(problem.word) : problem?.kind === "hostMismatch" ? say("hostMismatch") : undefined;
  return (
    <div className="address-editor" role="group" aria-label={replacing ? say("editNamed", { address: shownAddress(replacing) }) : say("add")}>
      {/* Refused, the reason takes the hint's place: a proxy's line to copy follows its sentence at once. */}
      <Field label={say("field")} hint={error ? undefined : say("fieldHint")} error={error}>
        <Input ref={input} value={text} placeholder={say("placeholder")} inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false}
          onChange={(event) => { setText(event.target.value); setProblem(null); }}
          onKeyDown={(event) => {
            if (event.key === "Enter") { event.preventDefault(); void run(); }
            else if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onCancel(); }
          }} />
      </Field>
      {problem?.kind === "hostMismatch" && <Snippet text={HOST_MISMATCH_FIX} label={say("hostMismatchFix")} />}
      {/* Asked, its answer is the way on: Save would only ask again, so it waits until the question goes (answered, put away, or
          the address changed). */}
      {problem?.kind === "httpPrivate" && <Alert tone="warning" live onDismiss={() => setProblem(null)}
        action={<Button size="sm" variant="secondary" loading={busy} onClick={() => void run({ insecure: true })}>{say("agree")}</Button>}>{say("httpPrivate")}</Alert>}
      <div className="address-editor-actions">
        <Button size="sm" variant="secondary" onClick={onCancel}>{say("cancel")}</Button>
        {problem?.kind !== "httpPrivate" && <Button size="sm" variant="primary" loading={busy} disabled={!text.trim()} onClick={() => void run()}><SaveIcon />{say("save")}</Button>}
      </div>
    </div>
  );
}
