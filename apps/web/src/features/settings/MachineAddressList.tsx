import { useEffect, useId, useRef, useState } from "react";
import { Alert, Badge, Button, Field, Group, Heading, IconButton, InfoTip, Input, ListRow, Text } from "@sidevoice/ui/primitives";
import { AddIcon, DeleteIcon, EditIcon, SaveIcon } from "@sidevoice/ui/icons";
import { translator } from "../../i18n/translator";
import type { MessageKey } from "../../i18n/locales/en";
import { HostMismatchHelp } from "../pairing/HostMismatchHelp";
import "./machine-address-list.css";

/* A machine's addresses, on its page (web#592, the design picked for sidevoice-web#657 — variant 2, "icons", then plain text and no
 * status): the list this device keeps of where the machine is reached, edited in place (add, change, remove) without pairing
 * again. One quiet row per address in a Group: the address as plain text on the left ("https://" left out), an "Active" tag on
 * the one in use now (the one that answered last), Edit and Remove as two icon buttons on the right, always there. Add address
 * sits in the section's head, as Pair a device does in Paired devices; an (i) on the title says what the list is. Editing turns the
 * row into the field, in place. Remove is one press and asks nothing: the last address that works cannot be removed, and Undo puts
 * the exact entry back without proving it again. An address is kept only once the machine proves it answers there as itself
 * (operator, 2026-12-07): one that does not is refused with its reason under the field, never "Save anyway", and nothing is ever
 * kept unverified.
 *
 * The component draws the list and asks for everything else: `save`, `remove` and `restore` are the machine's (the app's actions in
 * MachineAddresses, a make-believe machine in the catalogue). Its words are the catalogue's (`addresses.…`; the proxy's
 * explanation, `pairing.hostMismatch…`, is the pairing screen's own and its component). */

/** Why a save did not end in a kept address: a refusal said under the field (nothing answering as this machine among them); the
 *  machine answering under another name, said there with its fix (`host-mismatch`: the name it signed, and the one asked); or
 *  the one choice that is the person's (use it without encryption). */
export type AddressProblem = { kind: "field"; key: MessageKey } | { kind: "hostMismatch"; host: string; address: string } | { kind: "httpPrivate" };

export interface MachineAddressListProps {
  /** Its addresses as the person edits them (no loopback). */
  addresses: string[];
  /** The one in use now: the address that answered last. */
  lastUrl?: string | null;
  /** Those it is reached by (not plain http to a private address without consent): the last of them cannot be removed. */
  usable: string[];
  /** How many are stored, hidden loopback ones included: what the cap counts. */
  count?: number;
  max?: number;
  /** The id of the section's heading, when the page names the section by it. */
  headingId?: string;
  /** Proves the machine answers at `text` and keeps it (in `replacing`'s place); rejects with an AddressProblem. */
  save: (text: string, options: { replacing: string | null; insecure?: boolean }) => Promise<{ url: string }>;
  /** Rejects with an AddressProblem (the last usable one, refused by the store too). */
  remove: (url: string) => Promise<void>;
  /** Undo: the address just removed, back where it was, as it was. */
  restore?: (url: string) => Promise<void>;
  /** The catalogue's specimens: a state to start in. */
  initial?: { editing?: string | "new"; draft?: string; problem?: AddressProblem; removed?: string; note?: MessageKey; hint?: boolean };
}

/** An address as the row says it: without "https://", which is what an address without a scheme means (the field says so); plain
 *  http keeps its "http://", so the one without encryption always says it. */
export const shownAddress = (url: string) => url.replace(/^https:\/\//i, "");

const problemOf = (error: unknown): AddressProblem =>
  error && typeof error === "object" && "kind" in error ? error as AddressProblem : { kind: "field", key: "addresses.failed" };

export function MachineAddressList(props: MachineAddressListProps) {
  const t = translator();
  const { addresses, lastUrl = null, usable, count = 0, max = 16, initial = {} } = props;
  const [editing, setEditing] = useState<string | "new" | null>(initial.editing ?? null);
  const [removed, setRemoved] = useState<string | null>(initial.removed ?? null);
  const [note, setNote] = useState<MessageKey | null>(initial.note ?? null);
  const ownHeading = useId();
  const headingId = props.headingId ?? ownHeading;
  const capId = useId();
  const lastId = useId();
  const list = useRef<HTMLDivElement>(null);
  const add = useRef<HTMLButtonElement>(null);
  const full = Math.max(addresses.length, count) >= max;
  // The one address the machine would still be reached by: not removable while it is the only one. With nothing else
  // listed it has no Remove at all (Edit replaces it); beside addresses that do not work, its Remove is blocked and it says why.
  const working = addresses.filter((url) => usable.includes(url));
  const lastUsable = working.length === 1 ? working[0] : null;

  /** Focus on a row's control (`action`: its Edit or Remove), or on Add address. */
  const focus = (url: string | null, action: "edit" | "remove") => requestAnimationFrame(() => {
    const row = url ? list.current?.querySelector<HTMLElement>(`[data-address="${CSS.escape(url)}"]`) : null;
    (row?.querySelector<HTMLElement>(`[data-action="${action}"]`) ?? add.current)?.focus();
  });

  const remove = async (url: string) => {
    if (url === lastUsable) return;
    setNote(null);
    const at = addresses.indexOf(url);
    const next = addresses[at + 1] ?? addresses[at - 1] ?? null;
    try {
      await props.remove(url);
      setRemoved(url);
      // Where the keyboard was: the same control on the row that takes its place.
      focus(next, "remove");
    } catch (error) {
      const problem = problemOf(error);
      setNote(problem.kind === "field" ? problem.key : "addresses.failed");
    }
  };
  const undo = async () => {
    if (!removed) return;
    const url = removed;
    setRemoved(null);
    try { await props.restore?.(url); focus(url, "remove"); } catch { setNote("addresses.failed"); }
  };
  const edit = (url: string | "new") => { setNote(null); setRemoved(null); setEditing(url); };
  /** The editor closed: focus back on the row it was (the address it now has), or on Add address. */
  const done = (kept: string | null) => {
    const was = editing;
    setEditing(null);
    focus(kept ?? (was === "new" ? null : was), "edit");
  };

  const editor = (replacing: string | null) => (
    <AddressEditor key={replacing ?? "new"} replacing={replacing} save={props.save}
      seeded={initial.editing === (replacing ?? "new") ? { draft: initial.draft, problem: initial.problem } : null}
      onDone={(url) => done(url)} onCancel={() => done(null)} />
  );

  return (
    <div className="address-panel">
      <div className="address-head">
        <div className="address-heading">
          <Heading level={4} id={headingId}>{t("addresses.title")}</Heading>
          <InfoTip label={t("addresses.about")} pinned={initial.hint}>{t("addresses.hint")}</InfoTip>
        </div>
        <Button ref={add} variant="secondary" size="sm" disabled={full || editing === "new"} blockedBy={full ? capId : undefined}
          onClick={() => edit("new")}><AddIcon />{t("addresses.add")}</Button>
      </div>
      {/* No card with nothing in it: its edges alone would read as a double rule. */}
      {(addresses.length > 0 || editing === "new") && <Group>
        <div ref={list} role="list" aria-labelledby={headingId} className="address-list">
          {addresses.map((url) => editing === url ? <div key={url} role="listitem">{editor(url)}</div> : (
            <AddressRow key={url} url={url} active={url === lastUrl}
              removable={addresses.length > 1} lastUsable={url === lastUsable} lastId={lastId}
              onEdit={() => edit(url)} onRemove={() => void remove(url)} />
          ))}
          {editing === "new" && <div role="listitem">{editor(null)}</div>}
        </div>
      </Group>}
      {full && <Text size="sm" tone="muted" id={capId}>{t("addresses.full")}</Text>}
      {/* Always there (empty until a Remove), so what went is said as it goes. */}
      <Text size="sm" tone="muted" announce="polite">
        {removed && <>{t("addresses.removed", { address: shownAddress(removed) })} <Button variant="link" onClick={() => void undo()}>{t("addresses.undo")}</Button></>}
      </Text>
      {note && <Text size="sm" tone="danger" announce="assertive">{t(note)}</Text>}
    </div>
  );
}

/** One address: the address as plain text, an "Active" tag when it is the one in use, and Edit and Remove as icon buttons at its end. */
function AddressRow({ url, active, removable, lastUsable, lastId, onEdit, onRemove }: {
  url: string;
  /** The address in use now (the one that answered last). */
  active: boolean;
  /** Whether it has a Remove at all: not the only address there is. */
  removable: boolean;
  /** The last address the machine is reached by: its Remove is there, but blocked, and the row says why (`lastId`). */
  lastUsable: boolean; lastId: string;
  onEdit: () => void; onRemove: () => void;
}) {
  const t = translator();
  const blocked = removable && lastUsable;
  // https is what an address without a scheme means (the field says so): only plain http says its own.
  const shown = shownAddress(url);
  const named = { address: shown };
  return (
    <ListRow role="listitem" size="compact" className="address-row" data-address={url}
      title={<span className="address-title">
        <Text as="code" truncate className="address-text">{shown}</Text>
        {active && <Badge appearance="outline" size="sm" status="connected">{t("addresses.active")}</Badge>}
      </span>}
      sub={blocked ? <Text as="span" size="sm" tone="muted" id={lastId} className="address-note">{t("addresses.lastOne")}</Text> : undefined}
      trail={<span className="address-actions">
        <IconButton size="sm" data-action="edit" label={t("addresses.editNamed", named)} onClick={onEdit}><EditIcon /></IconButton>
        {removable && <IconButton size="sm" tone="danger" data-action="remove" label={t("addresses.removeNamed", named)} disabled={blocked} blockedBy={blocked ? lastId : undefined}
          onClick={onRemove}><DeleteIcon /></IconButton>}
      </span>} />
  );
}

/** The address as the person writes it, tried before it is kept: in a row's place (`replacing`), or as a new last row. A
 *  refusal is said under the field once Save is pressed (nothing answered as this machine; the machine behind a proxy that does
 *  not pass the name on, with the line that fixes it, to copy); the one choice that is the person's (no encryption) is asked in a
 *  warning with its one action. Enter saves and Escape puts the row back (Settings is a form: this is not one). */
function AddressEditor({ replacing, save, seeded, onDone, onCancel }: {
  replacing: string | null; save: MachineAddressListProps["save"];
  seeded: { draft?: string; problem?: AddressProblem } | null; onDone: (url: string) => void; onCancel: () => void;
}) {
  const t = translator();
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
  const error = problem?.kind === "field" ? t(problem.key)
    : problem?.kind === "hostMismatch" ? t("pairing.hostMismatch", { host: problem.host, address: problem.address }) : undefined;
  return (
    <div className="address-editor" role="group" aria-label={replacing ? t("addresses.editNamed", { address: shownAddress(replacing) }) : t("addresses.add")}>
      {/* Refused, the reason takes the hint's place: a proxy's fix follows its sentence at once. */}
      <Field label={t("addresses.field")} hint={error ? undefined : t("addresses.fieldHint")} error={error}>
        <Input ref={input} value={text} placeholder={t("addresses.placeholder")} inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false}
          onChange={(event) => { setText(event.target.value); setProblem(null); }}
          onKeyDown={(event) => {
            if (event.key === "Enter") { event.preventDefault(); void run(); }
            else if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onCancel(); }
          }} />
      </Field>
      {problem?.kind === "hostMismatch" && <Text as="div" size="sm" tone="default" className="address-explain"><HostMismatchHelp /></Text>}
      {/* Asked, its answer is the way on: Save would only ask again, so it waits until the question goes (answered, put away, or
          the address changed). */}
      {problem?.kind === "httpPrivate" && <Alert tone="warning" live onDismiss={() => setProblem(null)}
        action={<Button size="sm" variant="secondary" loading={busy} onClick={() => void run({ insecure: true })}>{t("addresses.agree")}</Button>}>{t("addresses.httpPrivate")}</Alert>}
      <div className="address-editor-actions">
        <Button size="sm" variant="secondary" onClick={onCancel}>{t("hosts.cancel")}</Button>
        {problem?.kind !== "httpPrivate" && <Button size="sm" variant="primary" loading={busy} disabled={!text.trim()} onClick={() => void run()}><SaveIcon />{t("addresses.save")}</Button>}
      </div>
    </div>
  );
}
