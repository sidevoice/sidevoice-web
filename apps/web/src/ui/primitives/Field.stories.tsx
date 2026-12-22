import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Field } from "./Field";
import { Input, Textarea } from "./Input";
import { Select } from "./Select";

/* Label, control, error and hint, with the ids and aria-describedby wired. */
const meta = {
  title: "Primitives/Field",
  component: Field,
  args: { label: "Machine name", hint: "How this machine shows in the room.", children: <Input defaultValue="Office iMac" /> },
} satisfies Meta<typeof Field>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Opens the Details of every error in the story that is still shut (only those under `[data-open-details]` where the story
 *  marks some), in every copy the page draws (light and dark). */
async function openDetails({ canvasElement }: { canvasElement: HTMLElement }) {
  await new Promise((resolve) => setTimeout(resolve, 250));
  const marked = canvasElement.querySelector("[data-open-details]") ? "[data-open-details] " : "";
  canvasElement.querySelectorAll<HTMLElement>(marked + ".ui-field-alert .ui-failure-details > .ui-disclosure[aria-expanded=\"false\"]").forEach((toggle) => toggle.click());
}

export const Playground: Story = {};
/** An error with nothing raw about it: the sentence as danger text under the control, its warning icon before it. */
export const WithError: Story = { name: "With error", args: { label: "Room address", error: "That does not look like an address.", hint: "Copy it from the room's pairing screen.", children: <Input defaultValue="sidevoice:/room" invalid /> } };
/** An error with something raw about it: a compact danger inline Alert under the control, a quiet Details at the end of its
 *  line, and no × — it goes once the field is corrected (operator, 2026-12-03). */
export const WithErrorDetails: Story = { name: "With error and Details", args: { label: "API key", error: "The provider didn't accept the key.", errorDetails: "401 invalid_api_key", hint: undefined, children: <Input defaultValue="sk-…" invalid /> } };
/** The same, its Details open: the raw text in a small sunken panel under the sentence. */
export const WithErrorDetailsOpen: Story = { ...WithErrorDetails, name: "With error and Details, open", play: openDetails };
export const WithAside: Story = { args: { label: "Interface language", aside: "(optional)", hint: undefined, children: <Select defaultValue="en" options={[{ value: "en", label: "English" }, { value: "es", label: "Español" }]} /> } };

function Inputs() {
  const [text, setText] = useState("Three rows to start with.\nIt grows as you type, up to ten, then scrolls.");
  return (
    <div className="catalogue-stack">
      <Field label="Medium input"><Input placeholder="Placeholder" /></Field>
      <Field label="Small input"><Input size="sm" placeholder="Small" /></Field>
      <Field label="Invalid"><Input invalid defaultValue="Not valid" /></Field>
      <Field label="Disabled"><Input disabled defaultValue="Can't edit" /></Field>
      <Field label="Textarea (grows from 3 to 10 rows)"><Textarea value={text} onChange={(event) => setText(event.target.value)} /></Field>
      <Field label="Invalid textarea"><Textarea invalid defaultValue="Too short" minRows={2} /></Field>
    </div>
  );
}
export const InputsAndTextarea: Story = { name: "Input and Textarea", render: () => <Inputs /> };

/* ----- A field's error, as the product says it (V8 closed on C, operator 2026-12-02): with nothing raw about it, the sentence as
 * danger text under the control; with Details, a compact danger inline Alert there, the Details' toggle quiet at the end of the
 * sentence's first line, their small sunken panel under it, and no × (operator, 2026-12-03: the error goes once the field is
 * corrected; the one exception to every Alert's ×). The words are the English catalogue's.
 * Not the errors that draw their own line rather than a Field's: ShortcutField's and the device name's in Settings. */

/** The provider's key refused (Connect a provider): the provider's words after the sentence, the raw reply behind Details. */
function ProviderKey({ open = false }: { open?: boolean }) {
  return (
    <div data-open-details={open || undefined}>
      <p className="catalogue-label">Connect a provider · its key refused, the provider's words after, the raw reply behind Details{open ? " (open)" : ""}</p>
      <Field label="API key"
        error={<>OpenAI didn't accept this key. Check you copied all of it.<span translate="no"> Incorrect API key provided: sk-bad-…0000.</span></>}
        errorDetails={"401 invalid_api_key\nIncorrect API key provided: sk-bad-…0000. You can find your API key at https://platform.openai.com/account/api-keys."}
        hint={<span style={{ display: "grid" }}><span>Kept in this browser, unencrypted.</span><span>Get a key at OpenAI</span></span>}>
        <Input type="password" defaultValue="sk-bad-key-0000" />
      </Field>
    </div>
  );
}

/** The fields that refuse what was typed, as the app draws them. */
function Specimens() {
  return (
    <div className="catalogue-stack" style={{ gap: 24 }}>
      <div>
        <p className="catalogue-label">Pair a machine · its address (no Details)</p>
        <Field label="Machine address" error="That is not an address. Write the machine's IP or name, like 192.168.1.20 or mac.example.">
          <Input defaultValue="mac example" placeholder="192.168.1.20 or https://mac.example" inputMode="url" spellCheck={false} />
        </Field>
      </div>
      <ProviderKey />
      <ProviderKey open />
      <div>
        <p className="catalogue-label">Pair a machine · its code (no Details)</p>
        <Field label="Pairing code" error="That's not a Sidevoice code. Codes start with SV1.">
          <Textarea minRows={2} defaultValue="hello, here is the code you asked for" spellCheck={false} />
        </Field>
      </div>
      <div>
        <p className="catalogue-label">A long error, with a long raw text</p>
        <Field label="Machine address"
          error="Unencrypted http:// is only for addresses on a private network. Over the internet, https is required: write this one with https://."
          errorDetails={"address-insecure\nhttp://203.0.113.24:8768 is a public address; plain http to it would carry the one-time secret unencrypted, so nothing was sent."}
          hint="The machine's IP or name, like 192.168.1.20.">
          <Input defaultValue="http://203.0.113.24:8768" inputMode="url" spellCheck={false} />
        </Field>
      </div>
    </div>
  );
}

/** Every case at a dialog's width and at a phone's (360): no Details, the provider's key with its Details shut and open, the
 *  pairing code, a long error. */
export const Errors: Story = {
  name: "Errors · dialog and phone",
  tags: ["!autodocs"],
  parameters: { catalogue: { width: 0 } },
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 330px), 1fr))", gap: 40, alignItems: "start" }}>
      {[false, true].map((phone) => (
        <section key={String(phone)} style={{ display: "grid", gap: 12, minWidth: 0 }}>
          <p className="catalogue-label" style={{ fontSize: "var(--sv-font-sm)", color: "var(--sv-text)" }}>{phone ? "Phone, 360" : "Dialog width"}</p>
          <Specimens />
        </section>
      ))}
    </div>
  ),
  play: openDetails,
};

